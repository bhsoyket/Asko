import { healthResponseSchema } from '@asko/shared';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp } from '../../test/create-test-app.js';
import { testEnv } from '../../test/test-env.js';

describe('GET /api/health', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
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
      .set('Origin', testEnv.WEB_ORIGIN);
    const other = await request(server)
      .get('/api/health')
      .set('Origin', 'http://evil.test');
    expect(ok.headers['access-control-allow-origin']).toBe(testEnv.WEB_ORIGIN);
    expect(other.headers['access-control-allow-origin']).toBeUndefined();
  });
});
