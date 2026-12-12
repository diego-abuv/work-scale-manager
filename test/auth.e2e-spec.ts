import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import bcrypt from 'bcrypt';
import { Server } from 'http';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/infra/prisma/prisma.service.js';
import { TenantPrismaService } from '../src/infra/prisma/tenant-prisma.service.js';
import { TenantContext } from '../src/shared/tenant/tenant.context.js';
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
  const response = await request(httpServer)
    .post('/auth/login')
    .send({ companyId, email, password })
    .expect(200);

  return (response.body as { accessToken: string }).accessToken;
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

    app = moduleFixture.createNestApplication();
    await app.init();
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
    await seedUser(tenantPrisma, companyId, 'ana@acme.com', 'secret123', 'HR');

    const token = await login(
      httpServer,
      companyId,
      'ana@acme.com',
      'secret123',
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
    await seedUser(tenantPrisma, companyId, 'ana@acme.com', 'secret123', 'HR');

    await request(httpServer)
      .post('/auth/login')
      .send({ companyId, email: 'ana@acme.com', password: 'wrong-password' })
      .expect(401);

    await request(httpServer)
      .post('/auth/login')
      .send({ companyId, email: 'nobody@acme.com', password: 'secret123' })
      .expect(401);
  });

  it('rejects a login with an invalid company id', async () => {
    await request(httpServer)
      .post('/auth/login')
      .send({
        companyId: 'not-a-uuid',
        email: 'ana@acme.com',
        password: 'secret123',
      })
      .expect(400);
  });

  it('rejects /auth/me without a token', async () => {
    await request(httpServer).get('/auth/me').expect(401);
  });

  it('isolates tenants: a token from one company does not see the other', async () => {
    const firstId = await createCompany(httpServer, 'first-tenant');
    const secondId = await createCompany(httpServer, 'second-tenant');
    await seedUser(tenantPrisma, firstId, 'ana@acme.com', 'secret123', 'ADMIN');
    await seedUser(
      tenantPrisma,
      secondId,
      'ana@acme.com',
      'secret123',
      'ADMIN',
    );

    const firstToken = await login(
      httpServer,
      firstId,
      'ana@acme.com',
      'secret123',
    );
    const secondToken = await login(
      httpServer,
      secondId,
      'ana@acme.com',
      'secret123',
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
      'secret123',
      'ADMIN',
    );
    const adminToken = await login(
      httpServer,
      companyId,
      'admin@acme.com',
      'secret123',
    );

    const created = await request(httpServer)
      .post('/auth/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ email: 'bia@acme.com', password: 'secret123', role: 'EMPLOYEE' })
      .expect(201);

    expect((created.body as { email: string }).email).toBe('bia@acme.com');
    expect(created.body as { passwordHash?: string }).not.toHaveProperty(
      'passwordHash',
    );

    const token = await login(
      httpServer,
      companyId,
      'bia@acme.com',
      'secret123',
    );
    expect(token).toBeTruthy();
  });

  it('forbids user creation for HR and for unauthenticated requests', async () => {
    const companyId = await createCompany(httpServer, 'acme');
    await seedUser(tenantPrisma, companyId, 'ana@acme.com', 'secret123', 'HR');
    const hrToken = await login(
      httpServer,
      companyId,
      'ana@acme.com',
      'secret123',
    );

    await request(httpServer)
      .post('/auth/users')
      .set('Authorization', `Bearer ${hrToken}`)
      .send({ email: 'bia@acme.com', password: 'secret123', role: 'EMPLOYEE' })
      .expect(403);

    await request(httpServer)
      .post('/auth/users')
      .send({ email: 'bia@acme.com', password: 'secret123', role: 'EMPLOYEE' })
      .expect(401);
  });

  it('rejects a duplicated email in the same tenant with 409', async () => {
    const companyId = await createCompany(httpServer, 'acme');
    await seedUser(
      tenantPrisma,
      companyId,
      'admin@acme.com',
      'secret123',
      'ADMIN',
    );
    const adminToken = await login(
      httpServer,
      companyId,
      'admin@acme.com',
      'secret123',
    );

    await request(httpServer)
      .post('/auth/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ email: 'admin@acme.com', password: 'secret123', role: 'HR' })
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
});
