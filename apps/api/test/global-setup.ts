import { Client } from 'pg';
import { createDb } from '../src/db/client.js';
import { runMigrations } from '../src/db/migrate.js';
import { testEnv } from './test-env.js';

/** Recreates asko_test each run, so every run also proves the migrations work from empty. */
export default async function setup() {
  const adminUrl = new URL(testEnv.DATABASE_URL);
  adminUrl.pathname = '/postgres';
  const admin = new Client({ connectionString: adminUrl.href });
  try {
    await admin.connect();
  } catch (cause) {
    throw new Error(
      'Tests need the database. Start it with: docker compose up -d',
      { cause },
    );
  }
  await admin.query('DROP DATABASE IF EXISTS asko_test WITH (FORCE)');
  await admin.query('CREATE DATABASE asko_test');
  await admin.end();

  const db = createDb(testEnv.DATABASE_URL);
  await runMigrations(db);
  await db.close();
}
