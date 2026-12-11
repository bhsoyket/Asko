import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { afterEach, expect, it } from 'vitest';
import { createTestApp } from '../../test/create-test-app.js';

const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0)) await cleanup();
});

async function setup(content?: string) {
  const dir = await mkdtemp(join(tmpdir(), 'asko-widget-'));
  cleanups.push(() => rm(dir, { recursive: true }));
  const WIDGET_FILE = join(dir, 'asko-widget.js');
  if (content !== undefined) await writeFile(WIDGET_FILE, content);
  const app = await createTestApp({ env: { WIDGET_FILE } });
  cleanups.push(() => app.close());
  return request(app.getHttpServer());
}

it('serves the built widget to any site', async () => {
  const http = await setup('console.log("চ্যাট")');
  const res = await http
    .get('/asko-widget.js')
    .set('Origin', 'https://shop.example');
  expect(res.status).toBe(200);
  expect(res.text).toBe('console.log("চ্যাট")');
  expect(res.headers['content-type']).toBe('text/javascript; charset=utf-8');
  expect(res.headers['access-control-allow-origin']).toBe('*');
  expect(res.headers['cache-control']).toBe('public, max-age=300');
});

it('says what to do when the widget has not been built', async () => {
  const res = await (await setup()).get('/asko-widget.js');
  expect(res.status).toBe(404);
  expect(JSON.stringify(res.body)).toContain('pnpm build:widget');
});
