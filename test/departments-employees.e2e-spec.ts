import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import bcrypt from 'bcrypt';
import { Server } from 'http';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/infra/prisma/prisma.service.js';
import { TenantPrismaService } from '../src/infra/prisma/tenant-prisma.service.js';
import { TenantContext } from '../src/shared/tenant/tenant.context.js';
import { configureTestApp } from './setup/configure-test-app.js';
import { dropTenantSchemas } from './setup/tenant-schemas.js';

const ADMIN_KEY = 'test-admin-key-1234';

describe('Departments and employees (e2e)', () => {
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

  async function setupAdmin() {
    const company = await request(httpServer)
      .post('/companies')
      .set('x-admin-key', ADMIN_KEY)
      .send({ name: 'Acme', slug: 'acme' })
      .expect(201);
    const companyId = (company.body as { id: string }).id;
    const passwordHash = await bcrypt.hash('Secret123!', 10);
    await TenantContext.run({ companyId }, async () => {
      await tenantPrisma.client.user.create({
        data: { email: 'admin@acme.com', passwordHash, role: 'ADMIN' },
      });
    });
    const login = await request(httpServer)
      .post('/auth/login')
      .send({ companyId, email: 'admin@acme.com', password: 'Secret123!' })
      .expect(200);
    return {
      companyId,
      token: (login.body as { accessToken: string }).accessToken,
    };
  }

  it('manages departments and employees with uniqueness and CPF validation', async () => {
    const { token } = await setupAdmin();
    const auth = { Authorization: `Bearer ${token}` };

    const department = await request(httpServer)
      .post('/departments')
      .set(auth)
      .send({ name: 'Production' })
      .expect(201);
    const departmentId = (department.body as { id: string }).id;

    await request(httpServer)
      .post('/departments')
      .set(auth)
      .send({ name: 'production' })
      .expect(409);

    const employee = await request(httpServer)
      .post('/employees')
      .set(auth)
      .send({
        name: 'Ana Silva',
        email: 'ana@acme.com',
        document: '529.982.247-25',
        hireDate: '2026-01-10',
        departmentId,
      })
      .expect(201);
    expect(employee.body).toMatchObject({
      document: '52998224725',
      isActive: true,
    });
    const employeeId = (employee.body as { id: string }).id;

    await request(httpServer)
      .post('/employees')
      .set(auth)
      .send({
        name: 'Ana Clone',
        email: 'clone@acme.com',
        document: '52998224725',
        hireDate: '2026-01-10',
        departmentId,
      })
      .expect(409);

    await request(httpServer)
      .post('/employees')
      .set(auth)
      .send({
        name: 'Bad Cpf',
        email: 'bad@acme.com',
        document: '111.111.111-11',
        hireDate: '2026-01-10',
        departmentId,
      })
      .expect(400);

    const list = await request(httpServer)
      .get('/employees?search=ana&page=1&limit=10')
      .set(auth)
      .expect(200);
    expect(list.body).toMatchObject({ total: 1, page: 1, limit: 10 });

    await request(httpServer)
      .patch(`/departments/${departmentId}/deactivate`)
      .set(auth)
      .expect(200);
    await request(httpServer)
      .post('/employees')
      .set(auth)
      .send({
        name: 'Bia',
        email: 'bia@acme.com',
        document: '390.533.447-05',
        hireDate: '2026-01-10',
        departmentId,
      })
      .expect(400);
    await request(httpServer)
      .patch(`/departments/${departmentId}/reactivate`)
      .set(auth)
      .expect(200);

    const deactivated = await request(httpServer)
      .patch(`/employees/${employeeId}/deactivate`)
      .set(auth)
      .send({ terminationDate: '2026-06-01' })
      .expect(200);
    expect(deactivated.body).toMatchObject({ isActive: false });
    await request(httpServer)
      .patch(`/employees/${employeeId}/reactivate`)
      .set(auth)
      .expect(200);
  });

  it('requires employee link for EMPLOYEE users and scopes /employees/me', async () => {
    const { companyId, token } = await setupAdmin();
    const auth = { Authorization: `Bearer ${token}` };

    await request(httpServer)
      .post('/auth/users')
      .set(auth)
      .send({ email: 'ana@acme.com', password: 'Secret123!', role: 'EMPLOYEE' })
      .expect(400);

    await request(httpServer).get('/employees/me').set(auth).expect(404);

    const department = await request(httpServer)
      .post('/departments')
      .set(auth)
      .send({ name: 'Production' })
      .expect(201);
    const employee = await request(httpServer)
      .post('/employees')
      .set(auth)
      .send({
        name: 'Ana Silva',
        email: 'ana@acme.com',
        document: '529.982.247-25',
        hireDate: '2026-01-10',
        departmentId: (department.body as { id: string }).id,
      })
      .expect(201);
    const employeeId = (employee.body as { id: string }).id;

    await request(httpServer)
      .post('/auth/users')
      .set(auth)
      .send({
        email: 'ana@acme.com',
        password: 'Secret123!',
        role: 'EMPLOYEE',
        employeeId,
      })
      .expect(201);

    const login = await request(httpServer)
      .post('/auth/login')
      .send({ companyId, email: 'ana@acme.com', password: 'Secret123!' })
      .expect(200);
    const employeeAuth = {
      Authorization: `Bearer ${(login.body as { accessToken: string }).accessToken}`,
    };

    const me = await request(httpServer)
      .get('/employees/me')
      .set(employeeAuth)
      .expect(200);
    expect(me.body).toMatchObject({ id: employeeId, name: 'Ana Silva' });

    await request(httpServer).get('/employees').set(employeeAuth).expect(403);
    await request(httpServer)
      .get(`/employees/${employeeId}`)
      .set(employeeAuth)
      .expect(403);
    await request(httpServer).get('/departments').set(employeeAuth).expect(403);
  });
});
