import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AiService } from '../src/ai/ai.service.js';
import { AppModule } from '../src/app.module.js';
import { ENV, type Env } from '../src/config/env.js';
import { configureApp } from '../src/configure-app.js';
import { FakeAi } from './fake-ai.js';
import { testEnv } from './test-env.js';

export async function createTestApp(
  overrides: { ai?: FakeAi; env?: Partial<Env> } = {},
): Promise<NestExpressApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(ENV)
    .useValue({ ...testEnv, ...overrides.env })
    .overrideProvider(AiService)
    .useValue(overrides.ai ?? new FakeAi())
    .compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>();
  configureApp(app);
  return app.init();
}
