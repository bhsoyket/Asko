// Run with `pnpm db:migrate`: applies pending migrations, then the seed.
import { loadDatabaseEnv } from '../config/env.js';
import { createDb } from './client.js';
import { runMigrations } from './migrate.js';
import { seedDefaultBot } from './seed.js';

const { DATABASE_URL, DATABASE_CA_CERT } = loadDatabaseEnv();
const db = createDb(DATABASE_URL, DATABASE_CA_CERT);
try {
  await runMigrations(db);
  await seedDefaultBot(db);
  console.log('Database is up to date.');
} finally {
  await db.close();
}
