import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { Server } from 'http';
import request from 'supertest';
import { createGlobalValidationPipe } from '../src/shared/http/validation-pipe.js';

const COMPANY_ID = 'c03843c5-1913-429f-9c46-574ecf64737f';

describe('Auth rate limit (e2e)', () => {
  let app: INestApplication;
  let httpServer: Server;
  const previous = {
    login: process.env.AUTH_LOGIN_RATE_LIMIT,
    refresh: process.env.AUTH_REFRESH_RATE_LIMIT,
  };

  beforeAll(async () => {
    process.env.AUTH_LOGIN_RATE_LIMIT = '3';
    process.env.AUTH_REFRESH_RATE_LIMIT = '2';
    const { AppModule } = await import('../src/app.module.js');

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(createGlobalValidationPipe());
    await app.init();
    httpServer = app.getHttpServer() as Server;
  });

  afterAll(async () => {
    await app.close();
    process.env.AUTH_LOGIN_RATE_LIMIT = previous.login;
    process.env.AUTH_REFRESH_RATE_LIMIT = previous.refresh;
  });

  it('returns 429 after the login limit for the same IP', async () => {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      await request(httpServer)
        .post('/auth/login')
        .send({
          companyId: COMPANY_ID,
          email: 'ana@acme.com',
          password: 'Secret123!',
        })
        .expect(401);
    }

    await request(httpServer)
      .post('/auth/login')
      .send({
        companyId: COMPANY_ID,
        email: 'ana@acme.com',
        password: 'Secret123!',
      })
      .expect(429);
  });

  it('returns 429 after the refresh limit and does not limit other routes', async () => {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      await request(httpServer)
        .post('/auth/refresh')
        .send({ companyId: COMPANY_ID, refreshToken: 'unknown-token' })
        .expect(401);
    }

    await request(httpServer)
      .post('/auth/refresh')
      .send({ companyId: COMPANY_ID, refreshToken: 'unknown-token' })
      .expect(429);

    await request(httpServer).get('/health').expect(200);
  });
});
