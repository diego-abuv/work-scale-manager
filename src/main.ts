import { NestFactory } from '@nestjs/core';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { createGlobalValidationPipe } from './shared/http/validation-pipe.js';
import { LoggerService } from './shared/logger/logger.service.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
  });
  app.useLogger(app.get(LoggerService));
  app.useGlobalPipes(createGlobalValidationPipe());
  const trustProxy = process.env.TRUST_PROXY === 'true' ? true : false;
  app.set('trust proxy', trustProxy);

  const config = new DocumentBuilder()
    .setTitle('Work Scale Manager')
    .setDescription('Work schedule and shift management API')
    .setVersion('1.0')
    .addBearerAuth()
    .addApiKey(
      { type: 'apiKey', name: 'x-admin-key', in: 'header' },
      'admin-api-key',
    )
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
