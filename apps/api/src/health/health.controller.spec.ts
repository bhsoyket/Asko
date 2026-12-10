import { healthResponseSchema } from '@asko/shared';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../app.module.js';
import { parseEnv } from '../config/env.js';
import { configureApp } from '../configure-app.js';

describe('GET /api/health', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    configureApp(app, parseEnv({ WEB_ORIGIN: 'http://web.test' }));
    await app.init();
  });

  afterAll(() => app.close());

  it('matches the shared contract', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/health')
      .expect(200);
    expect(healthResponseSchema.parse(res.body)).toEqual({ status: 'ok' });
  });

  it('allows the dashboard origin and no other', async () => {
    const server = app.getHttpServer();
    const ok = await request(server)
      .get('/api/health')
      .set('Origin', 'http://web.test');
    const other = await request(server)
      .get('/api/health')
      .set('Origin', 'http://evil.test');
    expect(ok.headers['access-control-allow-origin']).toBe('http://web.test');
    expect(other.headers['access-control-allow-origin']).toBeUndefined();
  });
});
