import type { INestApplication } from '@nestjs/common';
import { loadEnv } from './config/env';
import { createValidationPipe } from './common/errors/validation';

/** Shared app setup used by main.ts and the e2e tests, so tests run the real configuration. */
export function configureApp(app: INestApplication): void {
  const env = loadEnv();
  app.useGlobalPipes(createValidationPipe());
  app.enableCors({ origin: env.CORS_ORIGINS, credentials: false });
  const http = app.getHttpAdapter().getInstance();
  http.disable('x-powered-by');
  http.set('trust proxy', 1);
}
