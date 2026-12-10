import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { ENV } from '../src/config/env.js';
import { configureApp } from '../src/configure-app.js';
import { testEnv } from './test-env.js';

export async function createTestApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(ENV)
    .useValue(testEnv)
    .compile();
  const app = moduleRef.createNestApplication();
  configureApp(app);
  return app.init();
}
