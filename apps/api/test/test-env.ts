import type { Env } from '../src/config/env.js';

export const testEnv: Env = {
  DATABASE_URL: 'postgresql://asko:asko@localhost:5433/asko_test',
  API_PORT: 4000,
  WEB_ORIGIN: 'http://web.test',
};
