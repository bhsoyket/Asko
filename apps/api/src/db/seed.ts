import { DEFAULT_BOT_ID } from '@asko/shared';
import type { Db } from './client.js';
import { bots } from './schema.js';

/** Safe to run repeatedly: an existing default bot keeps its settings. */
export async function seedDefaultBot(db: Db): Promise<void> {
  await db.insert(bots).values({ id: DEFAULT_BOT_ID }).onConflictDoNothing();
}
