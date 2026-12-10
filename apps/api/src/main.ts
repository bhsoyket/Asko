import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { loadEnv } from './config/env.js';
import { configureApp } from './configure-app.js';

const env = loadEnv();
const app = await NestFactory.create(AppModule);
configureApp(app, env);

// The admin API has no login in Phase 1, so it must not be reachable from the network.
await app.listen(env.API_PORT, '127.0.0.1');
new Logger('Bootstrap').log(
  `API ready on http://localhost:${env.API_PORT}/api`,
);
