import { describe, expect, it } from 'vitest';
import { parseEnv } from './env.js';

const required = {
  DATABASE_URL: 'postgresql://u:p@localhost:5433/db',
  GEMINI_API_KEY: 'key',
};

describe('parseEnv', () => {
  it('applies defaults', () => {
    expect(parseEnv(required)).toMatchObject({
      ...required,
      API_PORT: 4000,
      WEB_ORIGIN: 'http://localhost:3000',
    });
  });

  it('names the invalid variable', () => {
    expect(() => parseEnv({ ...required, API_PORT: 'abc' })).toThrow(
      /API_PORT/,
    );
  });

  it('rejects an empty Gemini key, as in a fresh copy of .env.example', () => {
    expect(() => parseEnv({ ...required, GEMINI_API_KEY: '' })).toThrow(
      /GEMINI_API_KEY/,
    );
  });

  it('needs a way to send emails on a real server', () => {
    const server = {
      ...required,
      API_PUBLIC_URL: 'https://api.test',
      R2_ENDPOINT: 'https://account.r2.cloudflarestorage.com',
      R2_BUCKET: 'asko',
      R2_ACCESS_KEY_ID: 'id',
      R2_SECRET_ACCESS_KEY: 'secret',
    };
    expect(() => parseEnv(server)).toThrow(/RESEND_API_KEY/);
    expect(() => parseEnv({ ...server, RESEND_API_KEY: 're_1' })).not.toThrow();
  });

  it('requires a database', () => {
    expect(() => parseEnv({})).toThrow(/DATABASE_URL/);
  });
});
