import { readFileSync } from 'node:fs';
import type { ConnectionOptions } from 'node:tls';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.js';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/**
 * A database on this computer is reached without TLS. Any other is reached only over
 * TLS, and only when its certificate was signed by the authority in `caFile`: TLS
 * without that check would let whoever sits on the way pretend to be the database.
 */
export function tlsFor(
  url: URL,
  caFile: string | undefined,
): ConnectionOptions | false {
  if (LOCAL_HOSTS.has(url.hostname)) return false;
  if (!caFile) {
    throw new Error(
      `The database at ${url.hostname} needs DATABASE_CA_CERT, the certificate of the authority that signed its own.`,
    );
  }
  return { ca: readFileSync(caFile, 'utf8') };
}

export function createDb(connectionString: string, caFile?: string) {
  const url = new URL(connectionString);
  const ssl = tlsFor(url, caFile);
  // pg lets these settings in the address replace `ssl` below, and drop the check.
  const sslParams = Array.from(url.searchParams.keys()).filter((name) =>
    name.startsWith('ssl'),
  );
  for (const name of sslParams) url.searchParams.delete(name);
  const pool = new Pool({ connectionString: url.href, ssl });
  return Object.assign(drizzle(pool, { schema }), {
    close: () => pool.end(),
  });
}

export type Db = ReturnType<typeof createDb>;
