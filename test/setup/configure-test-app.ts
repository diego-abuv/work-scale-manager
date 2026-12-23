import type { INestApplication } from '@nestjs/common';
import type { TestingModule } from '@nestjs/testing';
import { createGlobalValidationPipe } from '../../src/shared/http/validation-pipe.js';

export async function configureTestApp(
  moduleFixture: TestingModule,
): Promise<INestApplication> {
  const app = moduleFixture.createNestApplication();
  app.useGlobalPipes(createGlobalValidationPipe());
  await app.init();

  return app;
}
