import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { ENV, type Env } from './config/env.js';
import { configureApp } from './configure-app.js';

const app = await NestFactory.create(AppModule);
configureApp(app);

const { API_PORT } = app.get<Env>(ENV);
// The admin API has no login in Phase 1, so it must not be reachable from the network.
await app.listen(API_PORT, '127.0.0.1');
new Logger('Bootstrap').log(`API ready on http://localhost:${API_PORT}/api`);
