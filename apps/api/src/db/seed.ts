import { DEFAULT_BOT_ID } from '@asko/shared';
import type { Db } from './client.js';
import { bots, users } from './schema.js';

/**
 * Safe to run repeatedly: an existing default bot keeps its settings. Once there are
 * accounts it is not made again. Its owner may have deleted it, and the next account
 * would get the id that is still in the old owner's website.
 */
export async function seedDefaultBot(db: Db): Promise<void> {
  if ((await db.$count(users)) > 0) return;
  await db.insert(bots).values({ id: DEFAULT_BOT_ID }).onConflictDoNothing();
}
