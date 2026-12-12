// Run with `pnpm storage:move`, after `pnpm db:migrate`. Copies the files of every
// source from the old places on this computer's disk (UPLOAD_DIR) to their bot's
// folder in the storage in use: R2 when it is configured, the same disk otherwise.
// Old files are left where they are; delete them by hand once the bots work.
import { sources } from '../db/schema.js';
import { loadEnv } from '../config/env.js';
import { createDb } from '../db/client.js';
import { DiskStore, StorageService } from './storage.service.js';

const env = loadEnv();
const db = createDb(env.DATABASE_URL, env.DATABASE_CA_CERT);
const oldDisk = new DiskStore(env.UPLOAD_DIR);
const storage = new StorageService(env);
console.log(
  `Copying to ${env.R2 ? `R2 bucket ${env.R2.bucket}` : env.UPLOAD_DIR}`,
);

/** Where 0007_storage_folders found each file. */
function oldKey(key: string): string | undefined {
  const [, botId, kind, id] = key.split('/');
  if (kind === 'images') return `images/${botId}/${id}`;
  if (kind === 'files') return `${botId}/${id}`;
  return undefined;
}

const counts = { copied: 0, there: 0, missing: 0 };
try {
  const rows = await db
    .select({ botId: sources.botId, key: sources.storageKey })
    .from(sources);
  for (const { botId, key } of rows) {
    if (await storage.find(botId, key)) {
      counts.there += 1;
      continue;
    }
    const from = oldKey(key);
    const data = from && (await oldDisk.find(from));
    if (!data) {
      counts.missing += 1;
      console.warn(`Not found on disk: ${from ?? key}`);
      continue;
    }
    await storage.put(botId, key, data);
    counts.copied += 1;
  }
  console.log(
    `Copied ${counts.copied}, already there ${counts.there}, missing ${counts.missing}.`,
  );
  if (counts.missing > 0) process.exitCode = 1;
} finally {
  await db.close();
}
