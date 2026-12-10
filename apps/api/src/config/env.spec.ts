import { describe, expect, it } from 'vitest';
import { parseEnv } from './env.js';

const DATABASE_URL = 'postgresql://u:p@localhost:5433/db';

describe('parseEnv', () => {
  it('applies defaults', () => {
    expect(parseEnv({ DATABASE_URL })).toEqual({
      DATABASE_URL,
      API_PORT: 4000,
      WEB_ORIGIN: 'http://localhost:3000',
    });
  });

  it('names the invalid variable', () => {
    expect(() => parseEnv({ DATABASE_URL, API_PORT: 'abc' })).toThrow(
      /API_PORT/,
    );
  });

  it('requires a database', () => {
    expect(() => parseEnv({})).toThrow(/DATABASE_URL/);
  });
});
