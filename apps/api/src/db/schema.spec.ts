import { and, cosineDistance, eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { testEnv } from '../../test/test-env.js';
import { createDb } from './client.js';
import {
  bots,
  EMBEDDING_DIMENSIONS,
  knowledgeChunks,
  sources,
} from './schema.js';

const db = createDb(testEnv.DATABASE_URL);

/** A unit vector at the given angle, padded to the real dimension. */
function vectorAt(degrees: number): number[] {
  const radians = (degrees * Math.PI) / 180;
  const v = Array.from({ length: EMBEDDING_DIMENSIONS }, () => 0);
  v[0] = Math.cos(radians);
  v[1] = Math.sin(radians);
  return v;
}

async function createSource() {
  const [bot] = await db.insert(bots).values({}).returning();
  const [source] = await db
    .insert(sources)
    .values({
      botId: bot!.id,
      fileName: 'products.csv',
      sourceType: 'csv',
      storageKey: 'test',
    })
    .returning();
  return source!;
}

function chunk(
  source: { id: string; botId: string },
  content: string,
  degrees: number,
) {
  return {
    botId: source.botId,
    sourceId: source.id,
    content,
    embedding: vectorAt(degrees),
    embeddingModel: testEnv.GEMINI_EMBEDDING_MODEL,
  };
}

describe('database schema', () => {
  beforeEach(() => db.delete(bots));
  afterAll(() => db.close());

  it('starts a source as processing and a chunk without images', async () => {
    const source = await createSource();
    const [row] = await db
      .insert(knowledgeChunks)
      .values(chunk(source, 'Cotton Panjabi', 0))
      .returning();
    expect(source.status).toBe('processing');
    expect(row!.images).toEqual([]);
  });

  it('finds the nearest chunks of one bot only', async () => {
    const mine = await createSource();
    const theirs = await createSource();
    await db
      .insert(knowledgeChunks)
      .values([
        chunk(mine, 'Silk Saree', 80),
        chunk(mine, 'সুতির পাঞ্জাবি', 10),
        chunk(theirs, 'Other shop', 0),
      ]);
    const rows = await db
      .select({ content: knowledgeChunks.content })
      .from(knowledgeChunks)
      .where(eq(knowledgeChunks.botId, mine.botId))
      .orderBy(cosineDistance(knowledgeChunks.embedding, vectorAt(0)));
    expect(rows.map((r) => r.content)).toEqual(['সুতির পাঞ্জাবি', 'Silk Saree']);
  });

  it("refuses a chunk that points at another bot's source", async () => {
    const mine = await createSource();
    const theirs = await createSource();
    await expect(
      db
        .insert(knowledgeChunks)
        .values(chunk({ id: theirs.id, botId: mine.botId }, 'leak', 0)),
    ).rejects.toMatchObject({
      cause: { constraint: 'knowledge_chunks_source_fk' },
    });
  });

  it('deletes the chunks together with their source, and no others', async () => {
    const gone = await createSource();
    const kept = await createSource();
    await db
      .insert(knowledgeChunks)
      .values([chunk(gone, 'gone', 0), chunk(kept, 'kept', 0)]);
    await db
      .delete(sources)
      .where(and(eq(sources.id, gone.id), eq(sources.botId, gone.botId)));
    const rows = await db.select().from(knowledgeChunks);
    expect(rows.map((r) => r.content)).toEqual(['kept']);
  });
});
