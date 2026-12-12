import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { createGlobalValidationPipe } from '../src/shared/http/validation-pipe.js';
import { PrismaService } from '../src/infra/prisma/prisma.service.js';
import { dropTenantSchemas } from './setup/tenant-schemas.js';
import { Server } from 'http';

const ADMIN_KEY = 'test-admin-key-1234';

describe('Companies (e2e)', () => {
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

  describe('GET /health', () => {
    it('retorna status ok', () => {
      return request(httpServer)
        .get('/health')
        .expect(200)
        .expect((res) => {
          expect((res.body as { status: string }).status).toBe('ok');
        });
    });
  });

  describe('POST /companies', () => {
    it('cria uma empresa', () => {
      return request(httpServer)
        .post('/companies')
        .set('x-admin-key', ADMIN_KEY)
        .send({ name: 'ACME', slug: 'acme' })
        .expect(201)
        .expect((res) => {
          expect((res.body as { slug: string }).slug).toBe('acme');
          expect((res.body as { id: string }).id).toBeDefined();
          expect((res.body as { status: string }).status).toBe('ACTIVE');
          expect(
            (res.body as { provisionedAt: string | null }).provisionedAt,
          ).not.toBeNull();
        });
    });

    it('descarta campo extra fora do DTO', () => {
      return request(httpServer)
        .post('/companies')
        .set('x-admin-key', ADMIN_KEY)
        .send({ name: 'ACME', slug: 'acme', status: 'FAILED', extra: true })
        .expect(201)
        .expect((res) => {
          expect((res.body as { status: string }).status).toBe('ACTIVE');
          expect(res.body).not.toHaveProperty('extra');
        });
    });

    it('rejeita payload invalido (name vazio)', () => {
      return request(httpServer)
        .post('/companies')
        .set('x-admin-key', ADMIN_KEY)
        .send({ name: '', slug: 'acme' })
        .expect(400);
    });

    it('rejeita payload invalido (slug vazio)', () => {
      return request(httpServer)
        .post('/companies')
        .set('x-admin-key', ADMIN_KEY)
        .send({ name: 'ACME', slug: '' })
        .expect(400);
    });

    it('rejeita payload invalido (name muito curto)', () => {
      return request(httpServer)
        .post('/companies')
        .set('x-admin-key', ADMIN_KEY)
        .send({ name: 'A', slug: 'acme' })
        .expect(400);
    });

    it('rejeita slug duplicado', () => {
      return request(httpServer)
        .post('/companies')
        .set('x-admin-key', ADMIN_KEY)
        .send({ name: 'ACME', slug: 'acme' })
        .expect(201)
        .then(() => {
          return request(httpServer)
            .post('/companies')
            .set('x-admin-key', ADMIN_KEY)
            .send({ name: 'ACME 2', slug: 'acme' })
            .expect(409);
        });
    });

    it('normaliza nome e slug', () => {
      return request(httpServer)
        .post('/companies')
        .set('x-admin-key', ADMIN_KEY)
        .send({ name: '  ACME Upper  ', slug: '  ACME-UPPER  ' })
        .expect(201)
        .expect((res) => {
          expect((res.body as { name: string }).name).toBe('ACME Upper');
          expect((res.body as { slug: string }).slug).toBe('acme-upper');
        });
    });

    it('rejeita slug fora do padrao kebab-case', () => {
      return request(httpServer)
        .post('/companies')
        .set('x-admin-key', ADMIN_KEY)
        .send({ name: 'ACME', slug: 'ACME Corp' })
        .expect(400);
    });
  });

  describe('POST /companies/:id/provision', () => {
    it('retorna 404 quando a empresa nao existe', () => {
      return request(httpServer)
        .post('/companies/c03843c5-1913-429f-9c46-574ecf64737f/provision')
        .set('x-admin-key', ADMIN_KEY)
        .expect(404);
    });

    it('retorna 400 para UUID invalido', () => {
      return request(httpServer)
        .post('/companies/not-a-uuid/provision')
        .set('x-admin-key', ADMIN_KEY)
        .expect(400);
    });

    it('reprovisiona uma empresa ativa de forma idempotente', () => {
      return request(httpServer)
        .post('/companies')
        .set('x-admin-key', ADMIN_KEY)
        .send({ name: 'Provision Retry', slug: 'provision-retry' })
        .expect(201)
        .then((res) => {
          const id = (res.body as { id: string }).id;
          return request(httpServer)
            .post(`/companies/${id}/provision`)
            .set('x-admin-key', ADMIN_KEY)
            .expect(200)
            .expect((retry) => {
              expect((retry.body as { status: string }).status).toBe('ACTIVE');
            });
        });
    });
  });

  describe('GET /companies', () => {
    it('lista empresas', () => {
      return request(httpServer)
        .get('/companies')
        .set('x-admin-key', ADMIN_KEY)
        .expect(200)
        .expect((res) => {
          expect(Array.isArray(res.body)).toBe(true);
        });
    });
  });

  describe('GET /companies/:id', () => {
    it('retorna 404 quando nao existe', () => {
      return request(httpServer)
        .get('/companies/c03843c5-1913-429f-9c46-574ecf64737f')
        .set('x-admin-key', ADMIN_KEY)
        .expect(404);
    });

    it('retorna 400 para UUID invalido', () => {
      return request(httpServer)
        .get('/companies/not-a-uuid')
        .set('x-admin-key', ADMIN_KEY)
        .expect(400);
    });

    it('retorna empresa quando existe', () => {
      return request(httpServer)
        .post('/companies')
        .set('x-admin-key', ADMIN_KEY)
        .send({ name: 'FindById Test', slug: 'findbyid-test' })
        .expect(201)
        .then((res) => {
          const id = (res.body as { id: string }).id;
          return request(httpServer)
            .get(`/companies/${id}`)
            .set('x-admin-key', ADMIN_KEY)
            .expect(200)
            .expect((res) => {
              expect((res.body as { slug: string }).slug).toBe('findbyid-test');
            });
        });
    });
  });

  describe('GET /companies/slug/:slug', () => {
    it('retorna 404 quando nao existe', () => {
      return request(httpServer)
        .get('/companies/slug/nao-existe')
        .set('x-admin-key', ADMIN_KEY)
        .expect(404);
    });

    it('retorna empresa quando existe', () => {
      return request(httpServer)
        .post('/companies')
        .set('x-admin-key', ADMIN_KEY)
        .send({ name: 'FindBySlug Test', slug: 'findbyslug-test' })
        .expect(201)
        .then(() => {
          return request(httpServer)
            .get('/companies/slug/findbyslug-test')
            .set('x-admin-key', ADMIN_KEY)
            .expect(200)
            .expect((res) => {
              expect((res.body as { slug: string }).slug).toBe(
                'findbyslug-test',
              );
            });
        });
    });
  });

  describe('PATCH /companies/:id', () => {
    it('atualiza empresa (nome e slug)', () => {
      return request(httpServer)
        .post('/companies')
        .set('x-admin-key', ADMIN_KEY)
        .send({ name: 'Original', slug: 'original' })
        .expect(201)
        .then((res) => {
          const id = (res.body as { id: string }).id;
          return request(httpServer)
            .patch(`/companies/${id}`)
            .set('x-admin-key', ADMIN_KEY)
            .send({ name: 'Updated', slug: 'updated' })
            .expect(200)
            .expect((res) => {
              expect((res.body as { name: string }).name).toBe('Updated');
              expect((res.body as { slug: string }).slug).toBe('updated');
            });
        });
    });

    it('atualiza parcialmente apenas nome', () => {
      return request(httpServer)
        .post('/companies')
        .set('x-admin-key', ADMIN_KEY)
        .send({ name: 'Partial', slug: 'partial' })
        .expect(201)
        .then((res) => {
          const id = (res.body as { id: string }).id;
          return request(httpServer)
            .patch(`/companies/${id}`)
            .set('x-admin-key', ADMIN_KEY)
            .send({ name: 'Only Name' })
            .expect(200)
            .expect((res) => {
              expect((res.body as { name: string }).name).toBe('Only Name');
              expect((res.body as { slug: string }).slug).toBe('partial');
            });
        });
    });

    it('atualiza parcialmente apenas slug', () => {
      return request(httpServer)
        .post('/companies')
        .set('x-admin-key', ADMIN_KEY)
        .send({ name: 'Partial', slug: 'partial-slug' })
        .expect(201)
        .then((res) => {
          const id = (res.body as { id: string }).id;
          return request(httpServer)
            .patch(`/companies/${id}`)
            .set('x-admin-key', ADMIN_KEY)
            .send({ slug: 'new-slug' })
            .expect(200)
            .expect((res) => {
              expect((res.body as { name: string }).name).toBe('Partial');
              expect((res.body as { slug: string }).slug).toBe('new-slug');
            });
        });
    });

    it('retorna 404 quando empresa nao existe', () => {
      return request(httpServer)
        .patch('/companies/c03843c5-1913-429f-9c46-574ecf64737f')
        .set('x-admin-key', ADMIN_KEY)
        .send({ name: 'Updated' })
        .expect(404);
    });

    it('retorna 400 para UUID invalido', () => {
      return request(httpServer)
        .patch('/companies/not-a-uuid')
        .set('x-admin-key', ADMIN_KEY)
        .send({ name: 'Updated' })
        .expect(400);
    });

    it('retorna 400 para payload invalido (nome vazio)', () => {
      return request(httpServer)
        .post('/companies')
        .set('x-admin-key', ADMIN_KEY)
        .send({ name: 'Valid', slug: 'valid-slug' })
        .expect(201)
        .then((res) => {
          const id = (res.body as { id: string }).id;
          return request(httpServer)
            .patch(`/companies/${id}`)
            .set('x-admin-key', ADMIN_KEY)
            .send({ name: '' })
            .expect(400);
        });
    });

    it('retorna 400 para update vazio', () => {
      return request(httpServer)
        .post('/companies')
        .set('x-admin-key', ADMIN_KEY)
        .send({ name: 'Empty Update', slug: 'empty-update' })
        .expect(201)
        .then((res) => {
          const id = (res.body as { id: string }).id;
          return request(httpServer)
            .patch(`/companies/${id}`)
            .set('x-admin-key', ADMIN_KEY)
            .send({})
            .expect(400);
        });
    });

    it('retorna 409 para slug duplicado', () => {
      return request(httpServer)
        .post('/companies')
        .set('x-admin-key', ADMIN_KEY)
        .send({ name: 'First', slug: 'first-slug' })
        .expect(201)
        .then(() => {
          return request(httpServer)
            .post('/companies')
            .set('x-admin-key', ADMIN_KEY)
            .send({ name: 'Second', slug: 'second-slug' })
            .expect(201)
            .then((res) => {
              const id = (res.body as { id: string }).id;
              return request(httpServer)
                .patch(`/companies/${id}`)
                .set('x-admin-key', ADMIN_KEY)
                .send({ slug: 'first-slug' })
                .expect(409);
            });
        });
    });
  });

  describe('DELETE /companies/:id', () => {
    it('exclui empresa', () => {
      return request(httpServer)
        .post('/companies')
        .set('x-admin-key', ADMIN_KEY)
        .send({ name: 'ToDelete', slug: 'to-delete' })
        .expect(201)
        .then((res) => {
          const id = (res.body as { id: string }).id;
          return request(httpServer)
            .delete(`/companies/${id}`)
            .set('x-admin-key', ADMIN_KEY)
            .expect(200);
        });
    });

    it('retorna 404 quando empresa nao existe', () => {
      return request(httpServer)
        .delete('/companies/c03843c5-1913-429f-9c46-574ecf64737f')
        .set('x-admin-key', ADMIN_KEY)
        .expect(404);
    });

    it('retorna 400 para UUID invalido', () => {
      return request(httpServer)
        .delete('/companies/not-a-uuid')
        .set('x-admin-key', ADMIN_KEY)
        .expect(400);
    });
  });

  describe('PUT /companies/:id (removido)', () => {
    it('retorna 404 por nao existir', () => {
      return request(httpServer)
        .put('/companies/c03843c5-1913-429f-9c46-574ecf64737f')
        .send({ name: 'ACME', slug: 'acme' })
        .expect(404);
    });
  });
});
