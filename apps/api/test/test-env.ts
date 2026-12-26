import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Env } from '../src/config/env.js';

export const testEnv: Env = {
  DATABASE_URL: 'postgresql://asko:asko@localhost:5433/asko_test',
  DATABASE_CA_CERT: join(import.meta.dirname, '../certs/supabase-ca.crt'),
  GEMINI_API_KEY: 'not-a-real-key',
  GEMINI_CHAT_MODEL: 'test-chat',
  GEMINI_EMBEDDING_MODEL: 'test-embedding',
  GEMINI_LIVE_MODEL: 'test-live',
  UPLOAD_DIR: join(tmpdir(), 'asko-test-uploads'),
  WIDGET_FILE: join(tmpdir(), 'asko-test-widget.js'),
  CRAWL_ALLOWED_HOSTS: [],
  R2: undefined,
  MAX_UPLOAD_MB: 1,
  MONTHLY_MESSAGES: 100,
  MONTHLY_CHUNKS: 10_000,
  MAX_BOTS: 3,
  DEMO_BOT_IDS: ['00000000-0000-4000-8000-000000000001'],
  TRUST_PROXY_HOPS: 1,
  API_PORT: 4000,
  API_HOST: '127.0.0.1',
  API_PUBLIC_URL: 'http://api.test',
  WEB_ORIGIN: 'http://web.test',
  REQUIRE_EMAIL_VERIFICATION: true,
  RESEND_API_KEY: '',
  MAIL_FROM: 'Asko <asko@test>',
};
