import { cosineDistance, eq } from 'drizzle-orm';
import type { AiService } from '../src/ai/ai.service.js';
import type { RetrievalService } from '../src/chat/retrieval.service.js';
import type { Db } from '../src/db/client.js';
import { knowledgeChunks } from '../src/db/schema.js';
import type { Question } from './questions.js';

/**
 * Does search find what the answer needs? Uses only embeddings, which have a
 * much larger free quota than answers.
 */
export async function checkRetrieval(
  questions: Question[],
  botId: string,
  db: Db,
  ai: AiService,
  retrieval: RetrievalService,
): Promise<void> {
  const needed: number[] = [];
  const bestUnrelated: number[] = [];
  let found = 0;

  for (const { ask, alone = ask, needs } of questions) {
    const vector = await ai.embedQuery(alone);
    const distance = cosineDistance(knowledgeChunks.embedding, vector);
    const ranked = await db
      .select({
        content: knowledgeChunks.content,
        distance: distance.mapWith(Number),
      })
      .from(knowledgeChunks)
      .where(eq(knowledgeChunks.botId, botId))
      .orderBy(distance);
    const places = needs.map((text) => {
      const rank = ranked.findIndex((row) => row.content.includes(text));
      const row = ranked[rank];
      if (!row) throw new Error(`No chunk contains "${text}"`);
      return { text, rank: rank + 1, similarity: 1 - row.distance };
    });
    needed.push(...places.map((p) => p.similarity));
    const top = 1 - (ranked[0]?.distance ?? 1);
    if (needs.length === 0) bestUnrelated.push(top);

    const chunks = await retrieval.search(botId, alone);
    const missing = needs.filter(
      (text) => !chunks.some((chunk) => chunk.content.includes(text)),
    );
    if (missing.length === 0) found++;
    const detail =
      places
        .map((p) => `${p.text} #${p.rank} ${p.similarity.toFixed(2)}`)
        .join(', ') || `best match ${top.toFixed(2)}`;
    console.log(
      `${missing.length === 0 ? '✓' : '✗'} ${alone}\n    ${chunks.length} chunks; ${detail}`,
    );
  }
  const sorted = needed.toSorted((a, b) => a - b).map((s) => s.toFixed(2));
  console.log(`\nFound everything for ${found} of ${questions.length}`);
  console.log(
    `Lowest similarity of needed chunks: ${sorted.slice(0, 8).join(' ')}`,
  );
  console.log(
    `Best match when there is no answer: ${bestUnrelated.map((s) => s.toFixed(2)).join(' ')}`,
  );
}
