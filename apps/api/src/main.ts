import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { ENV, type Env } from './config/env.js';
import { configureApp } from './configure-app.js';
import { IngestionService } from './ingestion/ingestion.service.js';

const app = await NestFactory.create<NestExpressApplication>(AppModule);
configureApp(app);

const { API_PORT, API_HOST } = app.get<Env>(ENV);
await app.listen(API_PORT, API_HOST);
await app.get(IngestionService).recoverInterrupted();
new Logger('Bootstrap').log(`API ready on http://localhost:${API_PORT}/api`);
