import { randomUUID } from 'node:crypto';

/**
 * Every bot has its own folder, and nothing is stored outside one:
 *
 *   bots/<botId>/files/<id>    documents, pasted text, website addresses
 *   bots/<botId>/images/<id>   photos, which answers on customers' sites show
 *
 * Keys are built here from UUIDs, never from a user's file name.
 */
export type FileKind = 'files' | 'images';

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const KEY = new RegExp(`^bots/(${UUID})/(files|images)/(${UUID})$`, 'i');

export const botFolder = (botId: string) => `bots/${checkedId(botId)}/`;

export const storageKey = (
  botId: string,
  kind: FileKind,
  id: string = randomUUID(),
) => `${botFolder(botId)}${kind}/${checkedId(id)}`;

/**
 * Throws unless the key is a file in this bot's own folder. Storage checks it on
 * every call, so a wrong key in the database cannot reach another bot's files.
 */
export function assertBotKey(botId: string, key: string): void {
  const match = KEY.exec(key);
  if (!match || match[1] !== botId) {
    throw new Error(`Storage key is not in the folder of bot ${botId}`);
  }
}

function checkedId(id: string): string {
  if (!new RegExp(`^${UUID}$`, 'i').test(id)) {
    throw new Error('Storage ids are UUIDs');
  }
  return id;
}
