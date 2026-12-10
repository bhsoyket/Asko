// Run with `pnpm db:migrate`: applies pending migrations, then the seed.
import { loadDatabaseUrl } from '../config/env.js';
import { createDb } from './client.js';
import { runMigrations } from './migrate.js';
import { seedDefaultBot } from './seed.js';

const db = createDb(loadDatabaseUrl());
try {
  await runMigrations(db);
  await seedDefaultBot(db);
  console.log('Database is up to date.');
} finally {
  await db.close();
}
