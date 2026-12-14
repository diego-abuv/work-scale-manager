import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { Client } from 'pg';
import request from 'supertest';
import { Server } from 'http';
import { AppModule } from '../src/app.module.js';
import { createGlobalValidationPipe } from '../src/shared/http/validation-pipe.js';
import { PrismaService } from '../src/infra/prisma/prisma.service.js';
import { TenantSchema } from '../src/shared/tenant/tenant-schema.js';
import { dropTenantSchemas } from './setup/tenant-schemas.js';

const ADMIN_KEY = 'test-admin-key-1234';
const MIGRATIONS_DIR = join(process.cwd(), 'prisma/tenant/migrations');

function quoteIdentifier(identifier: string): string {
  return `"${identifier.replaceAll('"', '""')}"`;
}

async function migrationCount(): Promise<number> {
  const entries = await readdir(MIGRATIONS_DIR, { withFileTypes: true });
  return entries.filter((entry) => entry.isDirectory()).length;
}

describe('Tenant provisioning (e2e)', () => {
  let app: INestApplication;
  let httpServer: Server;
  let prisma: PrismaService;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(createGlobalValidationPipe());
    await app.init();
    httpServer = app.getHttpServer() as Server;
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await dropTenantSchemas();
    await app.close();
  });

  beforeEach(async () => {
    await dropTenantSchemas();
    await prisma.company.deleteMany();
  });

  it('creates the tenant schema, tables and migration ledger', async () => {
    const response = await request(httpServer)
      .post('/companies')
      .set('x-admin-key', ADMIN_KEY)
      .send({ name: 'Provisioned', slug: 'provisioned' })
      .expect(201);

    const body = response.body as {
      id: string;
      status: string;
      provisionedAt: string | null;
    };
    expect(body.status).toBe('ACTIVE');
    expect(body.provisionedAt).not.toBeNull();

    const schema = TenantSchema.fromCompanyId(body.id).name;
    const client = new Client({ connectionString: process.env.DATABASE_URL });
    await client.connect();

    try {
      const namespace = await client.query(
        'SELECT 1 FROM pg_namespace WHERE nspname = $1',
        [schema],
      );
      expect(namespace.rowCount).toBe(1);

      const tables = await client.query<{ table_name: string }>(
        'SELECT table_name FROM information_schema.tables WHERE table_schema = $1 ORDER BY table_name',
        [schema],
      );
      expect(tables.rows.map((row) => row.table_name)).toEqual([
        'Department',
        'Employee',
        'RefreshToken',
        'Shift',
        'ShiftSwap',
        'User',
        'WorkSchedule',
        '_tenant_migrations',
      ]);

      const ledger = await client.query<{
        migration_name: string;
        checksum: string;
        execution_ms: number;
      }>(
        `SELECT "migration_name", "checksum", "execution_ms" FROM ${quoteIdentifier(schema)}."_tenant_migrations" ORDER BY "migration_name"`,
      );
      expect(ledger.rowCount).toBe(await migrationCount());
      expect(ledger.rows[0]?.migration_name).toMatch(/^\d{14}_/);
      expect(ledger.rows[0]?.checksum).toMatch(/^[a-f0-9]{64}$/);
      expect(ledger.rows[0]?.execution_ms).toBeGreaterThanOrEqual(0);
    } finally {
      await client.end();
    }
  });

  it('is idempotent when provisioning is requested again', async () => {
    const response = await request(httpServer)
      .post('/companies')
      .set('x-admin-key', ADMIN_KEY)
      .send({ name: 'Idempotent', slug: 'idempotent' })
      .expect(201);
    const id = (response.body as { id: string }).id;
    const schema = TenantSchema.fromCompanyId(id).name;

    const client = new Client({ connectionString: process.env.DATABASE_URL });
    await client.connect();

    try {
      const before = await client.query(
        `SELECT count(*)::int AS count FROM ${quoteIdentifier(schema)}."_tenant_migrations"`,
      );

      await request(httpServer)
        .post(`/companies/${id}/provision`)
        .set('x-admin-key', ADMIN_KEY)
        .expect(200)
        .expect((retry) => {
          expect((retry.body as { status: string }).status).toBe('ACTIVE');
        });

      const after = await client.query(
        `SELECT count(*)::int AS count FROM ${quoteIdentifier(schema)}."_tenant_migrations"`,
      );
      expect((after.rows[0] as { count: number }).count).toBe(
        (before.rows[0] as { count: number }).count,
      );
    } finally {
      await client.end();
    }
  });

  it('creates isolated schemas for different companies', async () => {
    const first = await request(httpServer)
      .post('/companies')
      .set('x-admin-key', ADMIN_KEY)
      .send({ name: 'First Tenant', slug: 'first-tenant' })
      .expect(201);
    const second = await request(httpServer)
      .post('/companies')
      .set('x-admin-key', ADMIN_KEY)
      .send({ name: 'Second Tenant', slug: 'second-tenant' })
      .expect(201);

    const firstSchema = TenantSchema.fromCompanyId(
      (first.body as { id: string }).id,
    ).name;
    const secondSchema = TenantSchema.fromCompanyId(
      (second.body as { id: string }).id,
    ).name;

    expect(firstSchema).not.toBe(secondSchema);
  });

  it('applies a new migration to an already provisioned tenant', async () => {
    const response = await request(httpServer)
      .post('/companies')
      .set('x-admin-key', ADMIN_KEY)
      .send({ name: 'Existing Tenant', slug: 'existing-tenant' })
      .expect(201);
    const id = (response.body as { id: string }).id;
    const schema = TenantSchema.fromCompanyId(id).name;

    const client = new Client({ connectionString: process.env.DATABASE_URL });
    await client.connect();

    try {
      await client.query(
        `ALTER TABLE ${quoteIdentifier(schema)}."User" DROP COLUMN "isActive"`,
      );
      await client.query(
        `DELETE FROM ${quoteIdentifier(schema)}."_tenant_migrations" WHERE "migration_name" LIKE '%_add_user_is_active'`,
      );

      await request(httpServer)
        .post(`/companies/${id}/provision`)
        .set('x-admin-key', ADMIN_KEY)
        .expect(200)
        .expect((retry) => {
          expect((retry.body as { status: string }).status).toBe('ACTIVE');
        });

      const columns = await client.query<{ column_name: string }>(
        `SELECT column_name FROM information_schema.columns WHERE table_schema = $1 AND table_name = 'User' AND column_name = 'isActive'`,
        [schema],
      );
      expect(columns.rowCount).toBe(1);

      const ledger = await client.query(
        `SELECT count(*)::int AS count FROM ${quoteIdentifier(schema)}."_tenant_migrations" WHERE "migration_name" LIKE '%_add_user_is_active'`,
      );
      expect((ledger.rows[0] as { count: number }).count).toBe(1);
    } finally {
      await client.end();
    }
  });
});
