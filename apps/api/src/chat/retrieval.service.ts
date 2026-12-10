import type { ChunkImage } from '@asko/shared';
import { Inject, Injectable } from '@nestjs/common';
import { cosineDistance, eq } from 'drizzle-orm';
import { AiService } from '../ai/ai.service.js';
import type { Db } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { knowledgeChunks } from '../db/schema.js';

const MAX_CHUNKS = 6;
/**
 * In early tests, relevant chunks scored 0.73 to 0.85 and unrelated ones 0.52 to 0.65.
 * Kept low on purpose: the prompt handles a weak match, but nothing can bring back
 * a chunk that was dropped. To be tuned on real questions in roadmap step 8.
 */
const MIN_SIMILARITY = 0.6;

export interface RetrievedChunk {
  content: string;
  images: ChunkImage[];
}

@Injectable()
export class RetrievalService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly ai: AiService,
  ) {}

  /** The chunks of this bot closest to the query, best first. */
  async search(botId: string, query: string): Promise<RetrievedChunk[]> {
    const vector = await this.ai.embedQuery(query.normalize('NFC'));
    const distance = cosineDistance(knowledgeChunks.embedding, vector);
    const rows = await this.db
      .select({
        content: knowledgeChunks.content,
        images: knowledgeChunks.images,
        distance: distance.mapWith(Number),
      })
      .from(knowledgeChunks)
      .where(eq(knowledgeChunks.botId, botId))
      .orderBy(distance)
      .limit(MAX_CHUNKS);
    return rows
      .filter((row) => 1 - row.distance >= MIN_SIMILARITY)
      .map(({ content, images }) => ({ content, images }));
  }
}
