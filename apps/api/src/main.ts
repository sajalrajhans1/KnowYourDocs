import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { type NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { AppConfig } from './config/app-config.service';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: false });
  const config = app.get(AppConfig);

  app.setGlobalPrefix('api');
  app.use(helmet());
  // Documents can be up to 500k characters.
  app.useBodyParser('json', { limit: '2mb' });
  app.enableCors({
    origin: config.get('WEB_ORIGIN'),
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    allowedHeaders: ['Authorization', 'Content-Type'],
  });
  app.enableShutdownHooks();

  const port = config.get('API_PORT');
  await app.listen(port);
  new Logger('Bootstrap').log(`API listening on http://localhost:${port}/api`);
}

bootstrap().catch((error: unknown) => {
  // Config errors are already human-readable; print them without a stack trace.
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
