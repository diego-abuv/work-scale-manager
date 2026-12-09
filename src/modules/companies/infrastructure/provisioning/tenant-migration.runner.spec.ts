import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TenantSchema } from '../../../../shared/tenant/tenant-schema.js';
import {
  TenantMigrationChecksumMismatchError,
  TenantMigrationLedgerMismatchError,
  TenantMigrationsNotFoundError,
  TenantMigrationNotTransactionalError,
} from '../../../../shared/tenant/tenant.errors.js';
import {
  type MigrationClient,
  type MigrationClientFactory,
  TenantMigrationRunner,
} from './tenant-migration.runner.js';

const COMPANY_ID = 'c03843c5-1913-429f-9c46-574ecf64737f';
const SCHEMA_NAME = 'tenant_c03843c51913429f9c46574ecf64737f';
const MIGRATION_A = '20260101000000_init';
const MIGRATION_B = '20260102000000_second';
const SQL_A = 'CREATE TABLE "A" ("id" UUID NOT NULL);';
const SQL_B = 'CREATE TABLE "B" ("id" UUID NOT NULL);';

function checksum(sql: string): string {
  return createHash('sha256').update(sql).digest('hex');
}

interface FakeClientOptions {
  applied?: Array<{ migration_name: string; checksum: string }>;
  failOnSql?: string;
}

function createFakeClient(options: FakeClientOptions = {}): {
  client: MigrationClient;
  queries: Array<{ sql: string; values: unknown[] | undefined }>;
  ended: () => boolean;
} {
  const queries: Array<{ sql: string; values: unknown[] | undefined }> = [];
  let ended = false;

  const client: MigrationClient = {
    connect: vi.fn(() => Promise.resolve(undefined)),
    query: vi.fn((sql: string, values?: unknown[]) => {
      queries.push({ sql, values });

      if (options.failOnSql !== undefined && sql.includes(options.failOnSql)) {
        return Promise.reject(new Error('database failure'));
      }

      if (sql.includes('SELECT "migration_name"')) {
        return Promise.resolve({ rows: options.applied ?? [] });
      }

      return Promise.resolve({ rows: [] });
    }),
    end: vi.fn(() => {
      ended = true;
      return Promise.resolve(undefined);
    }),
  };

  return { client, queries, ended: () => ended };
}

describe('TenantMigrationRunner', () => {
  let migrationsDir: string;

  beforeEach(async () => {
    migrationsDir = await mkdtemp(join(tmpdir(), 'tenant-migrations-'));
  });

  afterEach(async () => {
    await rm(migrationsDir, { recursive: true, force: true });
    vi.restoreAllMocks();
  });

  async function writeMigration(name: string, sql: string): Promise<void> {
    await mkdir(join(migrationsDir, name), { recursive: true });
    await writeFile(join(migrationsDir, name, 'migration.sql'), sql, 'utf8');
  }

  function createRunner(
    client: MigrationClient,
    factory?: MigrationClientFactory,
  ): TenantMigrationRunner {
    return new TenantMigrationRunner({
      connectionString: 'postgresql://localhost:5432/workscale',
      migrationsDir,
      clientFactory:
        factory ??
        (() => {
          return client;
        }),
    });
  }

  it('applies pending migrations in order inside one transaction', async () => {
    await writeMigration(MIGRATION_B, SQL_B);
    await writeMigration(MIGRATION_A, SQL_A);
    const { client, queries, ended } = createFakeClient();
    const runner = createRunner(client);

    await runner.run(TenantSchema.fromCompanyId(COMPANY_ID));

    const executedSql = queries.map((entry) => entry.sql);
    expect(executedSql[0]).toBe('BEGIN');
    expect(executedSql[1]).toContain('pg_advisory_xact_lock');
    expect(queries[1]?.values).toEqual([SCHEMA_NAME]);
    expect(executedSql[2]).toBe(`CREATE SCHEMA IF NOT EXISTS "${SCHEMA_NAME}"`);
    expect(executedSql[3]).toBe(
      `SET LOCAL search_path TO "${SCHEMA_NAME}", pg_catalog`,
    );
    expect(executedSql[4]).toContain('CREATE TABLE IF NOT EXISTS');
    expect(executedSql).toContain(SQL_A);
    expect(executedSql).toContain(SQL_B);
    expect(executedSql.indexOf(SQL_A)).toBeLessThan(executedSql.indexOf(SQL_B));
    expect(executedSql.at(-1)).toBe('COMMIT');

    const firstInsert = queries.find(
      (entry) =>
        entry.sql.includes('INSERT INTO "_tenant_migrations"') &&
        entry.values?.[0] === MIGRATION_A,
    );
    expect(firstInsert?.values).toEqual([
      MIGRATION_A,
      checksum(SQL_A),
      expect.any(Number),
    ]);
    expect(ended()).toBe(true);
  });

  it('skips migrations already applied with matching checksums', async () => {
    await writeMigration(MIGRATION_A, SQL_A);
    const { client, queries } = createFakeClient({
      applied: [{ migration_name: MIGRATION_A, checksum: checksum(SQL_A) }],
    });
    const runner = createRunner(client);

    await runner.run(TenantSchema.fromCompanyId(COMPANY_ID));

    expect(queries.some((entry) => entry.sql === SQL_A)).toBe(false);
    expect(queries.some((entry) => entry.sql.includes('INSERT INTO'))).toBe(
      false,
    );
  });

  it('rejects a checksum mismatch', async () => {
    await writeMigration(MIGRATION_A, SQL_A);
    const { client, queries } = createFakeClient({
      applied: [{ migration_name: MIGRATION_A, checksum: 'different' }],
    });
    const runner = createRunner(client);

    await expect(
      runner.run(TenantSchema.fromCompanyId(COMPANY_ID)),
    ).rejects.toThrow(TenantMigrationChecksumMismatchError);
    expect(queries.some((entry) => entry.sql === SQL_A)).toBe(false);
    expect(queries.at(-1)?.sql).toBe('ROLLBACK');
  });

  it('rejects ledger entries without a matching migration file', async () => {
    await writeMigration(MIGRATION_A, SQL_A);
    const { client } = createFakeClient({
      applied: [
        { migration_name: MIGRATION_A, checksum: checksum(SQL_A) },
        { migration_name: '20250101000000_unknown', checksum: 'abc' },
      ],
    });
    const runner = createRunner(client);

    await expect(
      runner.run(TenantSchema.fromCompanyId(COMPANY_ID)),
    ).rejects.toThrow(TenantMigrationLedgerMismatchError);
  });

  it('rejects a pending migration before an applied one', async () => {
    await writeMigration(MIGRATION_A, SQL_A);
    await writeMigration(MIGRATION_B, SQL_B);
    const { client } = createFakeClient({
      applied: [{ migration_name: MIGRATION_B, checksum: checksum(SQL_B) }],
    });
    const runner = createRunner(client);

    await expect(
      runner.run(TenantSchema.fromCompanyId(COMPANY_ID)),
    ).rejects.toThrow(TenantMigrationLedgerMismatchError);
  });

  it.each([
    ['CREATE INDEX CONCURRENTLY idx ON t (id)', 'CREATE INDEX CONCURRENTLY'],
    ['VACUUM;', 'VACUUM'],
    ['CREATE DATABASE other;', 'CREATE DATABASE'],
    ['BEGIN;', 'BEGIN'],
    ['COMMIT;', 'COMMIT'],
    ['ROLLBACK;', 'ROLLBACK'],
  ])('rejects non-transactional migration %j', async (sql) => {
    await writeMigration(MIGRATION_A, sql);
    const { client, queries } = createFakeClient();
    const runner = createRunner(client);

    await expect(
      runner.run(TenantSchema.fromCompanyId(COMPANY_ID)),
    ).rejects.toThrow(TenantMigrationNotTransactionalError);
    expect(queries).toHaveLength(0);
  });

  it('ignores forbidden words inside comments and string literals', async () => {
    await writeMigration(
      MIGRATION_A,
      `-- VACUUM\nINSERT INTO "x" VALUES ('BEGIN');`,
    );
    const { client, queries } = createFakeClient();
    const runner = createRunner(client);

    await expect(
      runner.run(TenantSchema.fromCompanyId(COMPANY_ID)),
    ).resolves.toBeUndefined();
    expect(queries.some((entry) => entry.sql.includes('INSERT INTO "x"'))).toBe(
      true,
    );
  });

  it('rolls back and closes the client when a migration fails', async () => {
    await writeMigration(MIGRATION_A, SQL_A);
    const { client, queries, ended } = createFakeClient({
      failOnSql: SQL_A,
    });
    const runner = createRunner(client);

    await expect(
      runner.run(TenantSchema.fromCompanyId(COMPANY_ID)),
    ).rejects.toThrow('database failure');
    expect(queries.at(-1)?.sql).toBe('ROLLBACK');
    expect(ended()).toBe(true);
  });

  it('rejects an empty migrations directory', async () => {
    const { client } = createFakeClient();
    const runner = createRunner(client);

    await expect(
      runner.run(TenantSchema.fromCompanyId(COMPANY_ID)),
    ).rejects.toThrow(TenantMigrationsNotFoundError);
  });

  it('rejects a missing migrations directory', async () => {
    await rm(migrationsDir, { recursive: true, force: true });
    const { client } = createFakeClient();
    const runner = createRunner(client);

    await expect(
      runner.run(TenantSchema.fromCompanyId(COMPANY_ID)),
    ).rejects.toThrow(TenantMigrationsNotFoundError);
  });

  it('ignores non-directory entries', async () => {
    await writeFile(join(migrationsDir, 'migration_lock.toml'), '', 'utf8');
    const { client } = createFakeClient();
    const runner = createRunner(client);

    await expect(
      runner.run(TenantSchema.fromCompanyId(COMPANY_ID)),
    ).rejects.toThrow(TenantMigrationsNotFoundError);
  });

  it('uses the connection string from the options', async () => {
    await writeMigration(MIGRATION_A, SQL_A);
    const { client } = createFakeClient();
    const factory = vi.fn(() => client);
    const runner = createRunner(client, factory);

    await runner.run(TenantSchema.fromCompanyId(COMPANY_ID));

    expect(factory).toHaveBeenCalledWith(
      'postgresql://localhost:5432/workscale',
    );
  });
});
