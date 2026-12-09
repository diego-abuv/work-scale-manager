import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Client } from 'pg';
import {
  TenantMigrationChecksumMismatchError,
  TenantMigrationLedgerMismatchError,
  TenantMigrationsNotFoundError,
  TenantMigrationNotTransactionalError,
} from '../../../../shared/tenant/tenant.errors.js';
import { TenantSchema } from '../../../../shared/tenant/tenant-schema.js';

export interface MigrationClient {
  connect(): Promise<unknown>;
  query(
    sql: string,
    values?: unknown[],
  ): Promise<{ rows: Array<Record<string, unknown>> }>;
  end(): Promise<unknown>;
}

export type MigrationClientFactory = (
  connectionString: string,
) => MigrationClient;

export interface TenantMigrationRunnerOptions {
  connectionString: string;
  migrationsDir: string;
  clientFactory?: MigrationClientFactory;
}

interface MigrationFile {
  name: string;
  sql: string;
  checksum: string;
}

const FORBIDDEN_STATEMENTS: Array<{ statement: string; pattern: RegExp }> = [
  {
    statement: 'CREATE INDEX CONCURRENTLY',
    pattern: /\bCREATE\s+(?:UNIQUE\s+)?INDEX\s+CONCURRENTLY\b/,
  },
  { statement: 'VACUUM', pattern: /\bVACUUM\b/ },
  { statement: 'CREATE DATABASE', pattern: /\bCREATE\s+DATABASE\b/ },
  { statement: 'BEGIN', pattern: /\bBEGIN\b/ },
  { statement: 'COMMIT', pattern: /\bCOMMIT\b/ },
  { statement: 'ROLLBACK', pattern: /\bROLLBACK\b/ },
];

const CREATE_LEDGER_SQL = `CREATE TABLE IF NOT EXISTS "_tenant_migrations" (
  "migration_name" TEXT PRIMARY KEY,
  "checksum" TEXT NOT NULL,
  "applied_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "execution_ms" INTEGER NOT NULL
)`;

function quoteIdentifier(identifier: string): string {
  return `"${identifier.replaceAll('"', '""')}"`;
}

function stripCommentsAndStrings(sql: string): string {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/--[^\n]*/g, ' ')
    .replace(/'(?:''|[^'])*'/g, "''");
}

function checksum(sql: string): string {
  return createHash('sha256').update(sql).digest('hex');
}

export class TenantMigrationRunner {
  private readonly connectionString: string;
  private readonly migrationsDir: string;
  private readonly clientFactory: MigrationClientFactory;

  constructor(options: TenantMigrationRunnerOptions) {
    this.connectionString = options.connectionString;
    this.migrationsDir = options.migrationsDir;
    this.clientFactory =
      options.clientFactory ??
      ((connectionString) => new Client({ connectionString }));
  }

  async run(schema: TenantSchema): Promise<void> {
    const migrations = await this.loadMigrations();
    const client = this.clientFactory(this.connectionString);

    try {
      await client.connect();
      await client.query('BEGIN');

      try {
        await this.provision(client, schema, migrations);
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw error;
      }
    } finally {
      await client.end();
    }
  }

  private async provision(
    client: MigrationClient,
    schema: TenantSchema,
    migrations: MigrationFile[],
  ): Promise<void> {
    const schemaName = quoteIdentifier(schema.name);

    await client.query(
      'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
      [schema.name],
    );
    await client.query(`CREATE SCHEMA IF NOT EXISTS ${schemaName}`);
    await client.query(`SET LOCAL search_path TO ${schemaName}, pg_catalog`);
    await client.query(CREATE_LEDGER_SQL);

    const applied = await this.loadLedger(client);
    this.validateLedger(applied, migrations);

    for (const migration of migrations) {
      if (applied.has(migration.name)) continue;

      const startedAt = Date.now();
      await client.query(migration.sql);
      const executionMs = Date.now() - startedAt;

      await client.query(
        'INSERT INTO "_tenant_migrations" ("migration_name", "checksum", "execution_ms") VALUES ($1, $2, $3)',
        [migration.name, migration.checksum, executionMs],
      );
    }
  }

  private async loadMigrations(): Promise<MigrationFile[]> {
    const entries = await readdir(this.migrationsDir, {
      withFileTypes: true,
    }).catch(() => []);

    const migrations: MigrationFile[] = [];

    for (const entry of entries) {
      if (!entry.isDirectory()) continue;

      const sql = await readFile(
        join(this.migrationsDir, entry.name, 'migration.sql'),
        'utf8',
      );
      this.assertTransactional(entry.name, sql);
      migrations.push({
        name: entry.name,
        sql,
        checksum: checksum(sql),
      });
    }

    migrations.sort((left, right) => left.name.localeCompare(right.name));

    if (migrations.length === 0) {
      throw new TenantMigrationsNotFoundError();
    }

    return migrations;
  }

  private assertTransactional(migrationName: string, sql: string): void {
    const sanitized = stripCommentsAndStrings(sql).toUpperCase();

    for (const { statement, pattern } of FORBIDDEN_STATEMENTS) {
      if (pattern.test(sanitized)) {
        throw new TenantMigrationNotTransactionalError(
          migrationName,
          statement,
        );
      }
    }
  }

  private async loadLedger(
    client: MigrationClient,
  ): Promise<Map<string, string>> {
    const result = await client.query(
      'SELECT "migration_name", "checksum" FROM "_tenant_migrations" ORDER BY "migration_name"',
    );

    return new Map(
      result.rows.map((row) => [
        String(row.migration_name),
        String(row.checksum),
      ]),
    );
  }

  private validateLedger(
    applied: Map<string, string>,
    migrations: MigrationFile[],
  ): void {
    const files = new Map(
      migrations.map((migration) => [migration.name, migration]),
    );

    for (const [name, appliedChecksum] of applied) {
      const migration = files.get(name);

      if (!migration) {
        throw new TenantMigrationLedgerMismatchError(
          `Tenant migration ${name} is recorded in the ledger but has no file`,
        );
      }

      if (migration.checksum !== appliedChecksum) {
        throw new TenantMigrationChecksumMismatchError(name);
      }
    }

    for (const migration of migrations) {
      if (applied.has(migration.name)) continue;

      const hasLaterAppliedMigration = migrations.some(
        (candidate) =>
          candidate.name > migration.name && applied.has(candidate.name),
      );

      if (hasLaterAppliedMigration) {
        throw new TenantMigrationLedgerMismatchError(
          `Tenant migration ${migration.name} is pending but later migrations are already applied`,
        );
      }
    }
  }
}
