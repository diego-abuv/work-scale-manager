import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import bcrypt from 'bcrypt';
import { createHash } from 'node:crypto';
import { Client } from 'pg';
import { Server } from 'http';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/infra/prisma/prisma.service.js';
import { SeedAdminUseCase } from '../src/modules/auth/application/use-cases/seed-admin.use-case.js';
import { TenantPrismaService } from '../src/infra/prisma/tenant-prisma.service.js';
import { TenantContext } from '../src/shared/tenant/tenant.context.js';
import { configureTestApp } from './setup/configure-test-app.js';
import { dropTenantSchemas } from './setup/tenant-schemas.js';

const ADMIN_KEY = 'test-admin-key-1234';

async function createCompany(
  httpServer: Server,
  slug: string,
): Promise<string> {
  const response = await request(httpServer)
    .post('/companies')
    .set('x-admin-key', ADMIN_KEY)
    .send({ name: slug, slug })
    .expect(201);

  return (response.body as { id: string }).id;
}

async function seedUser(
  tenantPrisma: TenantPrismaService,
  companyId: string,
  email: string,
  password: string,
  role: 'ADMIN' | 'HR' | 'EMPLOYEE',
): Promise<void> {
  const passwordHash = await bcrypt.hash(password, 10);

  await TenantContext.run({ companyId }, async () => {
    await tenantPrisma.client.user.create({
      data: { email, passwordHash, role },
    });
  });
}

async function login(
  httpServer: Server,
  companyId: string,
  email: string,
  password: string,
): Promise<string> {
  const tokens = await loginTokens(httpServer, companyId, email, password);

  return tokens.accessToken;
}

async function loginTokens(
  httpServer: Server,
  companyId: string,
  email: string,
  password: string,
): Promise<{ accessToken: string; refreshToken: string }> {
  const response = await request(httpServer)
    .post('/auth/login')
    .send({ companyId, email, password })
    .expect(200);

  expect(response.body).not.toHaveProperty('user');

  return response.body as { accessToken: string; refreshToken: string };
}

describe('Auth (e2e)', () => {
  let app: INestApplication;
  let httpServer: Server;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = await configureTestApp(moduleFixture);
    httpServer = app.getHttpServer() as Server;
    prisma = app.get(PrismaService);
    tenantPrisma = app.get(TenantPrismaService);
  });

  afterAll(async () => {
    await dropTenantSchemas();
    await app.close();
  });

  beforeEach(async () => {
    await dropTenantSchemas();
    await prisma.company.deleteMany();
  });

  it('logs in and resolves the tenant in /auth/me', async () => {
    const companyId = await createCompany(httpServer, 'acme');
    await seedUser(tenantPrisma, companyId, 'ana@acme.com', 'Secret123!', 'HR');

    const token = await login(
      httpServer,
      companyId,
      'ana@acme.com',
      'Secret123!',
    );

    const me = await request(httpServer)
      .get('/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(me.body).toMatchObject({
      companyId,
      email: 'ana@acme.com',
      role: 'HR',
    });
  });

  it('rejects a wrong password and an unknown email with 401', async () => {
    const companyId = await createCompany(httpServer, 'acme');
    await seedUser(tenantPrisma, companyId, 'ana@acme.com', 'Secret123!', 'HR');

    await request(httpServer)
      .post('/auth/login')
      .send({ companyId, email: 'ana@acme.com', password: 'wrong-password' })
      .expect(401);

    await request(httpServer)
      .post('/auth/login')
      .send({ companyId, email: 'nobody@acme.com', password: 'Secret123!' })
      .expect(401);
  });

  it('rejects login with generic 401 when the tenant schema is outdated', async () => {
    const companyId = await createCompany(httpServer, 'acme');
    await seedUser(tenantPrisma, companyId, 'ana@acme.com', 'Secret123!', 'HR');

    const schema = `tenant_${companyId.replaceAll('-', '')}`;
    const client = new Client({ connectionString: process.env.DATABASE_URL });
    await client.connect();

    try {
      await client.query(
        `ALTER TABLE "${schema}"."User" DROP COLUMN "isActive"`,
      );
      await client.query(`DROP TABLE "${schema}"."RefreshToken"`);
    } finally {
      await client.end();
    }

    const response = await request(httpServer)
      .post('/auth/login')
      .send({ companyId, email: 'ana@acme.com', password: 'Secret123!' })
      .expect(401);

    expect(response.body).not.toHaveProperty('accessToken');
  });

  it('rejects a login with an invalid company id', async () => {
    await request(httpServer)
      .post('/auth/login')
      .send({
        companyId: 'not-a-uuid',
        email: 'ana@acme.com',
        password: 'Secret123!',
      })
      .expect(400);
  });

  it('rejects /auth/me without a token', async () => {
    await request(httpServer).get('/auth/me').expect(401);
  });

  it('isolates tenants: a token from one company does not see the other', async () => {
    const firstId = await createCompany(httpServer, 'first-tenant');
    const secondId = await createCompany(httpServer, 'second-tenant');
    await seedUser(
      tenantPrisma,
      firstId,
      'ana@acme.com',
      'Secret123!',
      'ADMIN',
    );
    await seedUser(
      tenantPrisma,
      secondId,
      'ana@acme.com',
      'Secret123!',
      'ADMIN',
    );

    const firstToken = await login(
      httpServer,
      firstId,
      'ana@acme.com',
      'Secret123!',
    );
    const secondToken = await login(
      httpServer,
      secondId,
      'ana@acme.com',
      'Secret123!',
    );

    const firstMe = await request(httpServer)
      .get('/auth/me')
      .set('Authorization', `Bearer ${firstToken}`)
      .expect(200);
    const secondMe = await request(httpServer)
      .get('/auth/me')
      .set('Authorization', `Bearer ${secondToken}`)
      .expect(200);

    expect((firstMe.body as { companyId: string }).companyId).toBe(firstId);
    expect((secondMe.body as { companyId: string }).companyId).toBe(secondId);
  });

  it('lets an ADMIN create users, and the new user can log in', async () => {
    const companyId = await createCompany(httpServer, 'acme');
    await seedUser(
      tenantPrisma,
      companyId,
      'admin@acme.com',
      'Secret123!',
      'ADMIN',
    );
    const adminToken = await login(
      httpServer,
      companyId,
      'admin@acme.com',
      'Secret123!',
    );

    const created = await request(httpServer)
      .post('/auth/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ email: 'bia@acme.com', password: 'Secret123!', role: 'EMPLOYEE' })
      .expect(201);

    expect((created.body as { email: string }).email).toBe('bia@acme.com');
    expect(created.body as { passwordHash?: string }).not.toHaveProperty(
      'passwordHash',
    );

    const token = await login(
      httpServer,
      companyId,
      'bia@acme.com',
      'Secret123!',
    );
    expect(token).toBeTruthy();
  });

  it('rejects creating a user with a weak password with 400', async () => {
    const companyId = await createCompany(httpServer, 'acme');
    await seedUser(
      tenantPrisma,
      companyId,
      'admin@acme.com',
      'Secret123!',
      'ADMIN',
    );
    const adminToken = await login(
      httpServer,
      companyId,
      'admin@acme.com',
      'Secret123!',
    );

    const response = await request(httpServer)
      .post('/auth/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ email: 'bia@acme.com', password: 'weak', role: 'EMPLOYEE' })
      .expect(400);

    expect(JSON.stringify(response.body)).toContain(
      'password must have at least 8 characters',
    );
    expect(JSON.stringify(response.body)).toContain(
      'password must contain an uppercase letter',
    );
  });

  it.each(['PENDING', 'FAILED'] as const)(
    'rejects login for a %s company with a generic 401',
    async (status) => {
      const company = await prisma.company.create({
        data: {
          name: 'Not Active',
          slug: `not-active-${status.toLowerCase()}`,
          status,
        },
      });

      const response = await request(httpServer)
        .post('/auth/login')
        .send({
          companyId: company.id,
          email: 'ana@acme.com',
          password: 'Secret123!',
        })
        .expect(401);

      expect(response.body).toMatchObject({
        message: 'Invalid email or password',
      });
      expect(response.body).not.toHaveProperty('accessToken');
    },
  );

  it('lets ADMIN and HR list users, but not EMPLOYEE', async () => {
    const companyId = await createCompany(httpServer, 'acme');
    await seedUser(
      tenantPrisma,
      companyId,
      'admin@acme.com',
      'Secret123!',
      'ADMIN',
    );
    await seedUser(tenantPrisma, companyId, 'hr@acme.com', 'Secret123!', 'HR');
    await seedUser(
      tenantPrisma,
      companyId,
      'emp@acme.com',
      'Secret123!',
      'EMPLOYEE',
    );

    const adminToken = await login(
      httpServer,
      companyId,
      'admin@acme.com',
      'Secret123!',
    );
    const list = await request(httpServer)
      .get('/auth/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const users = list.body as Array<Record<string, unknown>>;
    expect(users).toHaveLength(3);
    expect(users.map((user) => user.email).sort()).toEqual([
      'admin@acme.com',
      'emp@acme.com',
      'hr@acme.com',
    ]);
    for (const user of users) {
      expect(user).not.toHaveProperty('passwordHash');
      expect(user.isActive).toBe(true);
    }

    const hrToken = await login(
      httpServer,
      companyId,
      'hr@acme.com',
      'Secret123!',
    );
    await request(httpServer)
      .get('/auth/users')
      .set('Authorization', `Bearer ${hrToken}`)
      .expect(200);

    const empToken = await login(
      httpServer,
      companyId,
      'emp@acme.com',
      'Secret123!',
    );
    await request(httpServer)
      .get('/auth/users')
      .set('Authorization', `Bearer ${empToken}`)
      .expect(403);

    await request(httpServer).get('/auth/users').expect(401);
  });

  it('blocks and unblocks a user, denying login and refresh while blocked', async () => {
    const companyId = await createCompany(httpServer, 'acme');
    await seedUser(
      tenantPrisma,
      companyId,
      'admin@acme.com',
      'Secret123!',
      'ADMIN',
    );
    await seedUser(tenantPrisma, companyId, 'ana@acme.com', 'Secret123!', 'HR');
    const adminToken = await login(
      httpServer,
      companyId,
      'admin@acme.com',
      'Secret123!',
    );
    const anaTokens = await loginTokens(
      httpServer,
      companyId,
      'ana@acme.com',
      'Secret123!',
    );

    const list = await request(httpServer)
      .get('/auth/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const users = list.body as Array<{ id: string; email: string }>;
    const ana = users.find((user) => user.email === 'ana@acme.com');
    const admin = users.find((user) => user.email === 'admin@acme.com');
    expect(ana).toBeTruthy();
    expect(admin).toBeTruthy();

    const blocked = await request(httpServer)
      .patch(`/auth/users/${ana?.id}/block`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect((blocked.body as { isActive: boolean }).isActive).toBe(false);

    await request(httpServer)
      .patch(`/auth/users/${ana?.id}/block`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    await request(httpServer)
      .post('/auth/login')
      .send({ companyId, email: 'ana@acme.com', password: 'Secret123!' })
      .expect(401);

    await request(httpServer)
      .post('/auth/refresh')
      .send({ companyId, refreshToken: anaTokens.refreshToken })
      .expect(401);

    await request(httpServer)
      .patch(`/auth/users/${admin?.id}/block`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400);

    await request(httpServer)
      .patch('/auth/users/c03843c5-1913-429f-9c46-574ecf64737f/block')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(404);

    const unblocked = await request(httpServer)
      .patch(`/auth/users/${ana?.id}/unblock`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect((unblocked.body as { isActive: boolean }).isActive).toBe(true);

    await login(httpServer, companyId, 'ana@acme.com', 'Secret123!');
  });

  it('lets an ADMIN delete a user, removing refresh tokens with it', async () => {
    const companyId = await createCompany(httpServer, 'acme');
    await seedUser(
      tenantPrisma,
      companyId,
      'admin@acme.com',
      'Secret123!',
      'ADMIN',
    );
    await seedUser(tenantPrisma, companyId, 'ana@acme.com', 'Secret123!', 'HR');
    const adminToken = await login(
      httpServer,
      companyId,
      'admin@acme.com',
      'Secret123!',
    );
    const anaTokens = await loginTokens(
      httpServer,
      companyId,
      'ana@acme.com',
      'Secret123!',
    );

    const list = await request(httpServer)
      .get('/auth/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const users = list.body as Array<{ id: string; email: string }>;
    const ana = users.find((user) => user.email === 'ana@acme.com');
    const admin = users.find((user) => user.email === 'admin@acme.com');

    await request(httpServer)
      .delete(`/auth/users/${admin?.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400);

    await request(httpServer)
      .delete('/auth/users/c03843c5-1913-429f-9c46-574ecf64737f')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(404);

    await request(httpServer)
      .delete(`/auth/users/${ana?.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(204);

    await request(httpServer)
      .post('/auth/login')
      .send({ companyId, email: 'ana@acme.com', password: 'Secret123!' })
      .expect(401);

    await request(httpServer)
      .post('/auth/refresh')
      .send({ companyId, refreshToken: anaTokens.refreshToken })
      .expect(401);

    const after = await request(httpServer)
      .get('/auth/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(after.body as unknown[]).toHaveLength(1);
  });

  it('lets a user change their own password, revoking refresh tokens', async () => {
    const companyId = await createCompany(httpServer, 'acme');
    await seedUser(
      tenantPrisma,
      companyId,
      'ana@acme.com',
      'Secret123!',
      'EMPLOYEE',
    );
    const tokens = await loginTokens(
      httpServer,
      companyId,
      'ana@acme.com',
      'Secret123!',
    );

    await request(httpServer)
      .patch('/auth/me/password')
      .set('Authorization', `Bearer ${tokens.accessToken}`)
      .send({
        currentPassword: 'wrong-password',
        newPassword: 'New-secret123!',
      })
      .expect(401);

    await request(httpServer)
      .patch('/auth/me/password')
      .set('Authorization', `Bearer ${tokens.accessToken}`)
      .send({ currentPassword: 'Secret123!', newPassword: 'short' })
      .expect(400);

    await request(httpServer)
      .patch('/auth/me/password')
      .set('Authorization', `Bearer ${tokens.accessToken}`)
      .send({ currentPassword: 'Secret123!', newPassword: 'New-secret123!' })
      .expect(204);

    await request(httpServer)
      .post('/auth/refresh')
      .send({ companyId, refreshToken: tokens.refreshToken })
      .expect(401);

    await request(httpServer)
      .post('/auth/login')
      .send({ companyId, email: 'ana@acme.com', password: 'Secret123!' })
      .expect(401);

    await login(httpServer, companyId, 'ana@acme.com', 'New-secret123!');
  });

  it('rejects access tokens of blocked and deleted users immediately', async () => {
    const companyId = await createCompany(httpServer, 'acme');
    await seedUser(
      tenantPrisma,
      companyId,
      'admin@acme.com',
      'Secret123!',
      'ADMIN',
    );
    await seedUser(tenantPrisma, companyId, 'ana@acme.com', 'Secret123!', 'HR');
    await seedUser(tenantPrisma, companyId, 'bia@acme.com', 'Secret123!', 'HR');
    const adminToken = await login(
      httpServer,
      companyId,
      'admin@acme.com',
      'Secret123!',
    );
    const anaToken = await login(
      httpServer,
      companyId,
      'ana@acme.com',
      'Secret123!',
    );
    const biaToken = await login(
      httpServer,
      companyId,
      'bia@acme.com',
      'Secret123!',
    );

    const list = await request(httpServer)
      .get('/auth/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const users = list.body as Array<{ id: string; email: string }>;
    const ana = users.find((user) => user.email === 'ana@acme.com');
    const bia = users.find((user) => user.email === 'bia@acme.com');

    await request(httpServer)
      .get('/auth/me')
      .set('Authorization', `Bearer ${anaToken}`)
      .expect(200);

    await request(httpServer)
      .patch(`/auth/users/${ana?.id}/block`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    await request(httpServer)
      .get('/auth/me')
      .set('Authorization', `Bearer ${anaToken}`)
      .expect(401);

    await request(httpServer)
      .delete(`/auth/users/${bia?.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(204);

    await request(httpServer)
      .get('/auth/me')
      .set('Authorization', `Bearer ${biaToken}`)
      .expect(401);
  });

  it('forbids user creation for HR and for unauthenticated requests', async () => {
    const companyId = await createCompany(httpServer, 'acme');
    await seedUser(tenantPrisma, companyId, 'ana@acme.com', 'Secret123!', 'HR');
    const hrToken = await login(
      httpServer,
      companyId,
      'ana@acme.com',
      'Secret123!',
    );

    await request(httpServer)
      .post('/auth/users')
      .set('Authorization', `Bearer ${hrToken}`)
      .send({ email: 'bia@acme.com', password: 'Secret123!', role: 'EMPLOYEE' })
      .expect(403);

    await request(httpServer)
      .post('/auth/users')
      .send({ email: 'bia@acme.com', password: 'Secret123!', role: 'EMPLOYEE' })
      .expect(401);
  });

  it('rejects a duplicated email in the same tenant with 409', async () => {
    const companyId = await createCompany(httpServer, 'acme');
    await seedUser(
      tenantPrisma,
      companyId,
      'admin@acme.com',
      'Secret123!',
      'ADMIN',
    );
    const adminToken = await login(
      httpServer,
      companyId,
      'admin@acme.com',
      'Secret123!',
    );

    await request(httpServer)
      .post('/auth/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ email: 'admin@acme.com', password: 'Secret123!', role: 'HR' })
      .expect(409);
  });

  it('protects global companies routes with the admin key', async () => {
    await request(httpServer).get('/companies').expect(403);
    await request(httpServer)
      .post('/companies')
      .send({ name: 'ACME', slug: 'acme' })
      .expect(403);

    await request(httpServer)
      .get('/companies')
      .set('x-admin-key', ADMIN_KEY)
      .expect(200);
  });

  it('returns a refresh token on login and rotates it on refresh', async () => {
    const companyId = await createCompany(httpServer, 'acme');
    await seedUser(tenantPrisma, companyId, 'ana@acme.com', 'Secret123!', 'HR');
    const tokens = await loginTokens(
      httpServer,
      companyId,
      'ana@acme.com',
      'Secret123!',
    );
    expect(tokens.refreshToken).toBeTruthy();

    const rotated = await request(httpServer)
      .post('/auth/refresh')
      .send({ companyId, refreshToken: tokens.refreshToken })
      .expect(200);
    const rotatedBody = rotated.body as {
      accessToken: string;
      refreshToken: string;
    };
    expect(rotatedBody.accessToken).toBeTruthy();
    expect(rotatedBody.refreshToken).toBeTruthy();
    expect(rotatedBody.refreshToken).not.toBe(tokens.refreshToken);
    expect(rotated.body).not.toHaveProperty('user');

    await request(httpServer)
      .get('/auth/me')
      .set('Authorization', `Bearer ${rotatedBody.accessToken}`)
      .expect(200);

    await request(httpServer)
      .post('/auth/refresh')
      .send({ companyId, refreshToken: tokens.refreshToken })
      .expect(401);

    await request(httpServer)
      .post('/auth/refresh')
      .send({ companyId, refreshToken: rotatedBody.refreshToken })
      .expect(401);
  });

  it('rejects an unknown or expired refresh token with 401', async () => {
    const companyId = await createCompany(httpServer, 'acme');
    await seedUser(tenantPrisma, companyId, 'ana@acme.com', 'Secret123!', 'HR');

    await request(httpServer)
      .post('/auth/refresh')
      .send({ companyId, refreshToken: 'not-a-real-token' })
      .expect(401);

    const expiredToken = 'expired-refresh-token';
    const expiredHash = createHash('sha256').update(expiredToken).digest('hex');
    await TenantContext.run({ companyId }, async () => {
      const user = await tenantPrisma.client.user.findUniqueOrThrow({
        where: { email: 'ana@acme.com' },
      });
      await tenantPrisma.client.refreshToken.create({
        data: {
          tokenHash: expiredHash,
          userId: user.id,
          expiresAt: new Date(Date.now() - 1000),
        },
      });
    });

    await request(httpServer)
      .post('/auth/refresh')
      .send({ companyId, refreshToken: expiredToken })
      .expect(401);
  });

  it('revokes the refresh token on logout', async () => {
    const companyId = await createCompany(httpServer, 'acme');
    await seedUser(tenantPrisma, companyId, 'ana@acme.com', 'Secret123!', 'HR');
    const tokens = await loginTokens(
      httpServer,
      companyId,
      'ana@acme.com',
      'Secret123!',
    );

    await request(httpServer)
      .post('/auth/logout')
      .set('Authorization', `Bearer ${tokens.accessToken}`)
      .send({ refreshToken: tokens.refreshToken })
      .expect(204);

    await request(httpServer)
      .post('/auth/refresh')
      .send({ companyId, refreshToken: tokens.refreshToken })
      .expect(401);

    await request(httpServer)
      .get('/auth/me')
      .set('Authorization', `Bearer ${tokens.accessToken}`)
      .expect(200);
  });

  it('requires authentication to log out', async () => {
    await request(httpServer)
      .post('/auth/logout')
      .send({ refreshToken: 'any-token' })
      .expect(401);
  });

  it('seeds the first admin and is idempotent', async () => {
    const companyId = await createCompany(httpServer, 'acme');
    const seedAdmin = app.get(SeedAdminUseCase);

    const first = await seedAdmin.execute({
      companyId,
      email: 'admin@acme.com',
      password: 'Secret123!',
    });
    expect(first.created).toBe(true);
    expect(first.user.role).toBe('ADMIN');

    const token = await login(
      httpServer,
      companyId,
      'admin@acme.com',
      'Secret123!',
    );
    expect(token).toBeTruthy();

    const second = await seedAdmin.execute({
      companyId,
      email: 'admin@acme.com',
      password: 'Secret123!',
    });
    expect(second.created).toBe(false);
    expect(second.user.id).toBe(first.user.id);

    const users = await TenantContext.run({ companyId }, async () =>
      tenantPrisma.client.user.findMany({
        where: { email: 'admin@acme.com' },
      }),
    );
    expect(users).toHaveLength(1);
  });
});
