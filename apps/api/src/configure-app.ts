import type { INestApplication } from '@nestjs/common';
import type { Env } from './config/env.js';

/** Shared by main.ts and the HTTP tests so both run the same setup. */
export function configureApp(app: INestApplication, env: Env): void {
  app.setGlobalPrefix('api');
  app.enableCors({ origin: [env.WEB_ORIGIN] });
  app.enableShutdownHooks();
}
