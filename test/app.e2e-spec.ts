import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/infra/prisma/prisma.service.js';
import { Server } from 'http';
import { randomUUID } from 'crypto';
import { Prisma } from '../src/generated/prisma-global/index.js';

function createPrismaMock() {
  const companies = new Map<
    string,
    {
      id: string;
      name: string;
      slug: string;
      createdAt: Date;
      updatedAt: Date;
    }
  >();

  function now(): Date {
    return new Date();
  }

  function createP2002Error(
    message: string,
  ): Prisma.PrismaClientKnownRequestError {
    return new Prisma.PrismaClientKnownRequestError(message, {
      code: 'P2002',
      clientVersion: '7.10.1',
      meta: { target: ['slug'] },
    });
  }

  function createP2025Error(
    message: string,
  ): Prisma.PrismaClientKnownRequestError {
    return new Prisma.PrismaClientKnownRequestError(message, {
      code: 'P2025',
      clientVersion: '7.10.1',
    });
  }

  const mock = {
    company: {
      findMany: () => Array.from(companies.values()),

      findUnique: ({ where }: { where: { id?: string; slug?: string } }) => {
        if (where.id) {
          return companies.get(where.id) ?? null;
        }
        if (where.slug) {
          return (
            Array.from(companies.values()).find((c) => c.slug === where.slug) ??
            null
          );
        }
        return null;
      },

      findFirst: ({ where }: { where: { slug: string } }) => {
        return (
          Array.from(companies.values()).find((c) => c.slug === where.slug) ??
          null
        );
      },

      create: ({ data }: { data: { name: string; slug: string } }) => {
        if (Array.from(companies.values()).some((c) => c.slug === data.slug)) {
          throw createP2002Error('Unique constraint failed on slug');
        }
        const id = randomUUID();
        const company = {
          id,
          name: data.name,
          slug: data.slug,
          createdAt: now(),
          updatedAt: now(),
        };
        companies.set(id, company);
        return company;
      },

      update: ({
        where,
        data,
      }: {
        where: { id: string };
        data: { name?: string; slug?: string };
      }) => {
        const existing = companies.get(where.id);
        if (!existing) {
          throw createP2025Error('Record not found');
        }
        if (data.slug && data.slug !== existing.slug) {
          const slugTaken = Array.from(companies.values()).some(
            (c) => c.slug === data.slug && c.id !== where.id,
          );
          if (slugTaken) {
            throw createP2002Error('Unique constraint failed on slug');
          }
        }
        const updated = {
          ...existing,
          name: data.name ?? existing.name,
          slug: data.slug ?? existing.slug,
          updatedAt: now(),
        };
        companies.set(where.id, updated);
        return updated;
      },

      delete: ({ where }: { where: { id: string } }) => {
        if (!companies.has(where.id)) {
          throw createP2025Error('Record not found');
        }
        companies.delete(where.id);
        return { id: where.id };
      },
    },
    reset: () => {
      companies.clear();
    },
  };

  return mock;
}

describe('Companies (e2e)', () => {
  let app: INestApplication;
  let httpServer: Server;
  const prismaMock = createPrismaMock();

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();
    httpServer = app.getHttpServer() as Server;
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    prismaMock.reset();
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
        .send({ name: 'ACME', slug: 'acme' })
        .expect(201)
        .expect((res) => {
          expect((res.body as { slug: string }).slug).toBe('acme');
          expect((res.body as { id: string }).id).toBeDefined();
        });
    });

    it('rejeita payload invalido (name vazio)', () => {
      return request(httpServer)
        .post('/companies')
        .send({ name: '', slug: 'acme' })
        .expect(400);
    });

    it('rejeita payload invalido (slug vazio)', () => {
      return request(httpServer)
        .post('/companies')
        .send({ name: 'ACME', slug: '' })
        .expect(400);
    });

    it('rejeita payload invalido (name muito curto)', () => {
      return request(httpServer)
        .post('/companies')
        .send({ name: 'A', slug: 'acme' })
        .expect(400);
    });

    it('rejeita slug duplicado', () => {
      return request(httpServer)
        .post('/companies')
        .send({ name: 'ACME', slug: 'acme' })
        .expect(201)
        .then(() => {
          return request(httpServer)
            .post('/companies')
            .send({ name: 'ACME 2', slug: 'acme' })
            .expect(409);
        });
    });
  });

  describe('GET /companies', () => {
    it('lista empresas', () => {
      return request(httpServer)
        .get('/companies')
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
        .expect(404);
    });

    it('retorna 400 para UUID invalido', () => {
      return request(httpServer).get('/companies/not-a-uuid').expect(400);
    });

    it('retorna empresa quando existe', () => {
      return request(httpServer)
        .post('/companies')
        .send({ name: 'FindById Test', slug: 'findbyid-test' })
        .expect(201)
        .then((res) => {
          const id = (res.body as { id: string }).id;
          return request(httpServer)
            .get(`/companies/${id}`)
            .expect(200)
            .expect((res) => {
              expect((res.body as { slug: string }).slug).toBe('findbyid-test');
            });
        });
    });
  });

  describe('GET /companies/slug/:slug', () => {
    it('retorna 404 quando nao existe', () => {
      return request(httpServer).get('/companies/slug/nao-existe').expect(404);
    });

    it('retorna empresa quando existe', () => {
      return request(httpServer)
        .post('/companies')
        .send({ name: 'FindBySlug Test', slug: 'findbyslug-test' })
        .expect(201)
        .then(() => {
          return request(httpServer)
            .get('/companies/slug/findbyslug-test')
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
        .send({ name: 'Original', slug: 'original' })
        .expect(201)
        .then((res) => {
          const id = (res.body as { id: string }).id;
          return request(httpServer)
            .patch(`/companies/${id}`)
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
        .send({ name: 'Partial', slug: 'partial' })
        .expect(201)
        .then((res) => {
          const id = (res.body as { id: string }).id;
          return request(httpServer)
            .patch(`/companies/${id}`)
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
        .send({ name: 'Partial', slug: 'partial-slug' })
        .expect(201)
        .then((res) => {
          const id = (res.body as { id: string }).id;
          return request(httpServer)
            .patch(`/companies/${id}`)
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
        .send({ name: 'Updated' })
        .expect(404);
    });

    it('retorna 400 para UUID invalido', () => {
      return request(httpServer)
        .patch('/companies/not-a-uuid')
        .send({ name: 'Updated' })
        .expect(400);
    });

    it('retorna 400 para payload invalido (nome vazio)', () => {
      return request(httpServer)
        .post('/companies')
        .send({ name: 'Valid', slug: 'valid-slug' })
        .expect(201)
        .then((res) => {
          const id = (res.body as { id: string }).id;
          return request(httpServer)
            .patch(`/companies/${id}`)
            .send({ name: '' })
            .expect(400);
        });
    });

    it('retorna 409 para slug duplicado', () => {
      return request(httpServer)
        .post('/companies')
        .send({ name: 'First', slug: 'first-slug' })
        .expect(201)
        .then(() => {
          return request(httpServer)
            .post('/companies')
            .send({ name: 'Second', slug: 'second-slug' })
            .expect(201)
            .then((res) => {
              const id = (res.body as { id: string }).id;
              return request(httpServer)
                .patch(`/companies/${id}`)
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
        .send({ name: 'ToDelete', slug: 'to-delete' })
        .expect(201)
        .then((res) => {
          const id = (res.body as { id: string }).id;
          return request(httpServer).delete(`/companies/${id}`).expect(200);
        });
    });

    it('retorna 404 quando empresa nao existe', () => {
      return request(httpServer)
        .delete('/companies/c03843c5-1913-429f-9c46-574ecf64737f')
        .expect(404);
    });

    it('retorna 400 para UUID invalido', () => {
      return request(httpServer).delete('/companies/not-a-uuid').expect(400);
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
