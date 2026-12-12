import { randomUUID } from 'node:crypto';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { testEnv } from '../../test/test-env.js';
import { parseEnv } from '../config/env.js';
import { assertBotKey, botFolder, storageKey } from './keys.js';
import { StorageService } from './storage.service.js';

const botA = randomUUID();
const botB = randomUUID();

describe('storage keys', () => {
  it("puts every file in its bot's own folder", () => {
    expect(storageKey(botA, 'files')).toMatch(
      new RegExp(`^bots/${botA}/files/[0-9a-f-]{36}$`),
    );
    const id = randomUUID();
    expect(storageKey(botA, 'images', id)).toBe(`bots/${botA}/images/${id}`);
    expect(botFolder(botA)).toBe(`bots/${botA}/`);
  });

  it('refuses ids that could climb out of the folder', () => {
    expect(() => storageKey('../x', 'files')).toThrow(/UUID/);
    expect(() => storageKey(botA, 'files', '../../etc')).toThrow(/UUID/);
  });

  it("accepts only keys in the bot's own folder", () => {
    expect(() => assertBotKey(botA, storageKey(botA, 'files'))).not.toThrow();
    for (const key of [
      storageKey(botB, 'files'),
      `${botA}/${randomUUID()}`,
      `images/${botA}/${randomUUID()}`,
      `bots/${botA}/other/${randomUUID()}`,
      `bots/${botA}/files/${randomUUID()}/../../${botB}`,
    ]) {
      expect(() => assertBotKey(botA, key)).toThrow(/folder of bot/);
    }
  });
});

describe('StorageService on disk', () => {
  let dir: string;
  let storage: StorageService;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'asko-storage-'));
    storage = new StorageService({ ...testEnv, UPLOAD_DIR: dir });
  });

  afterEach(() => rm(dir, { recursive: true, force: true }));

  it('keeps one bot from reading, writing or deleting the files of another', async () => {
    const key = storageKey(botA, 'files');
    await storage.put(botA, key, Buffer.from('a'));

    await expect(storage.find(botB, key)).rejects.toThrow(/folder of bot/);
    await expect(storage.put(botB, key, Buffer.from('b'))).rejects.toThrow();
    await expect(storage.delete(botB, key)).rejects.toThrow();
    expect((await storage.get(botA, key)).toString()).toBe('a');
  });

  it('deletes the whole folder of a bot, and nothing of another', async () => {
    const image = storageKey(botA, 'images');
    const file = storageKey(botA, 'files');
    const kept = storageKey(botB, 'files');
    for (const [bot, key] of [
      [botA, image],
      [botA, file],
      [botB, kept],
    ] as const) {
      await storage.put(bot, key, Buffer.from(key));
    }

    await storage.deleteBot(botA);

    expect(await storage.find(botA, image)).toBeUndefined();
    expect(await storage.find(botA, file)).toBeUndefined();
    expect(await storage.find(botB, kept)).toBeDefined();
    expect(await readdir(join(dir, 'bots'))).toEqual([botB]);
  });

  it('finds nothing for a file that is not there', async () => {
    expect(await storage.find(botA, storageKey(botA, 'files'))).toBeUndefined();
    await expect(storage.get(botA, storageKey(botA, 'files'))).rejects.toThrow(
      /missing/,
    );
  });
});

describe('R2 settings', () => {
  const base = {
    DATABASE_URL: 'postgresql://u:p@localhost:5433/db',
    GEMINI_API_KEY: 'key',
  };
  const r2 = {
    R2_ENDPOINT: 'https://account.r2.cloudflarestorage.com',
    R2_BUCKET: 'asko',
    R2_ACCESS_KEY_ID: 'id',
    R2_SECRET_ACCESS_KEY: 'secret',
  };

  it('uses the disk when none is given', () => {
    expect(parseEnv(base).R2).toBeUndefined();
  });

  it('uses R2 when all are given', () => {
    expect(parseEnv({ ...base, ...r2 }).R2).toEqual({
      endpoint: r2.R2_ENDPOINT,
      bucket: 'asko',
      accessKeyId: 'id',
      secretAccessKey: 'secret',
    });
  });

  it('refuses a part of them', () => {
    expect(() =>
      parseEnv({ ...base, ...r2, R2_SECRET_ACCESS_KEY: '' }),
    ).toThrow(/or none/);
  });

  it('needs R2 on a real server, where the disk does not last', () => {
    const server = {
      ...base,
      API_PUBLIC_URL: 'https://api.example.com',
      RESEND_API_KEY: 'key',
    };
    expect(() => parseEnv(server)).toThrow(/keep uploads/);
    expect(parseEnv({ ...server, ...r2 }).R2).toBeDefined();
  });
});
