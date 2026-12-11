import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Bot } from '@asko/shared';
import { eq } from 'drizzle-orm';
import { Client } from 'pg';
import type { AiService } from '../src/ai/ai.service.js';
import type { Env } from '../src/config/env.js';
import { createDb, type Db } from '../src/db/client.js';
import { runMigrations } from '../src/db/migrate.js';
import { bots, knowledgeChunks, sources } from '../src/db/schema.js';
import { detectSourceType } from '../src/ingestion/detect-type.js';
import { parseToChunks } from '../src/ingestion/parsers/index.js';

const FILES = join(import.meta.dirname, 'knowledge');

/** A database of its own, so that a test never touches the sources of the dashboard. */
export async function openEvalDb(env: Env): Promise<Db> {
  const url = new URL(env.DATABASE_URL);
  url.pathname = '/postgres';
  const admin = new Client({ connectionString: url.href });
  await admin.connect();
  const { rowCount } = await admin.query(
    "SELECT 1 FROM pg_database WHERE datname = 'asko_eval'",
  );
  if (!rowCount) await admin.query('CREATE DATABASE asko_eval');
  await admin.end();

  url.pathname = '/asko_eval';
  const db = createDb(url.href);
  await runMigrations(db);
  return db;
}

/** Brings the test shop up to date. Only files that changed are embedded again. */
export async function loadKnowledge(
  db: Db,
  env: Env,
  ai: AiService,
): Promise<Bot> {
  const [saved] = await db.select().from(bots).limit(1);
  const bot = saved ?? (await db.insert(bots).values({}).returning())[0]!;
  const botId = bot.id;

  for (const file of await readdir(FILES)) {
    const fileName = file.normalize('NFC');
    const data = await readFile(join(FILES, file));
    const sourceType = await detectSourceType(fileName, data);
    const chunks = await parseToChunks(
      { fileName, sourceType, fileUrl: null },
      data,
      ai,
    );
    const old = await db
      .select({
        content: knowledgeChunks.content,
        model: knowledgeChunks.embeddingModel,
      })
      .from(knowledgeChunks)
      .innerJoin(sources, eq(sources.id, knowledgeChunks.sourceId))
      .where(eq(sources.fileName, fileName))
      .orderBy(knowledgeChunks.id);
    const embeddingModel = env.GEMINI_EMBEDDING_MODEL;
    const isCurrent =
      old.length === chunks.length &&
      old.every(
        (row, i) =>
          row.content === chunks[i]?.content && row.model === embeddingModel,
      );
    if (isCurrent) continue;

    console.log(`Embedding ${fileName}: ${chunks.length} chunks`);
    const vectors = await ai.embedDocuments(
      chunks.map((chunk) => chunk.content),
      fileName,
    );
    await db.delete(sources).where(eq(sources.fileName, fileName));
    const [source] = await db
      .insert(sources)
      .values({
        botId,
        fileName,
        sourceType,
        storageKey: 'eval',
        status: 'ready',
        chunkCount: chunks.length,
      })
      .returning();
    await db.insert(knowledgeChunks).values(
      chunks.map(({ content, images }, i) => ({
        botId,
        sourceId: source!.id,
        content,
        images,
        embedding: vectors[i]!,
        embeddingModel,
      })),
    );
  }
  return { ...bot, createdAt: bot.createdAt.toISOString() };
}
