import type { ChunkImage } from '@asko/shared';
import { Inject, Injectable } from '@nestjs/common';
import { and, cosineDistance, eq, sql } from 'drizzle-orm';
import { AiService } from '../ai/ai.service.js';
import type { Db } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { knowledgeChunks } from '../db/schema.js';

const MAX_CHUNKS = 6;
/** A size such as "2XL" also looks like a code, so room is left for similar chunks. */
const MAX_CODE_CHUNKS = 3;
const MAX_CODES = 5;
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

const columns = {
  id: knowledgeChunks.id,
  content: knowledgeChunks.content,
  images: knowledgeChunks.images,
};

@Injectable()
export class RetrievalService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly ai: AiService,
  ) {}

  /** The chunks of this bot that fit the query best, best first. */
  async search(botId: string, query: string): Promise<RetrievedChunk[]> {
    const text = query.normalize('NFC');
    const vector = await this.ai.embedQuery(text);
    const [exact, similar] = await Promise.all([
      this.withCode(botId, findCodes(text), vector),
      this.closest(botId, vector),
    ]);
    const chunks = new Map(
      [...exact, ...similar].map(({ id, content, images }) => [
        id,
        { content, images },
      ]),
    );
    return [...chunks.values()].slice(0, MAX_CHUNKS);
  }

  private async closest(botId: string, vector: number[]) {
    const distance = cosineDistance(knowledgeChunks.embedding, vector);
    const rows = await this.db
      .select({ ...columns, distance: distance.mapWith(Number) })
      .from(knowledgeChunks)
      .where(eq(knowledgeChunks.botId, botId))
      .orderBy(distance)
      .limit(MAX_CHUNKS);
    return rows.filter((row) => 1 - row.distance >= MIN_SIMILARITY);
  }

  /** To a vector, SB-068 and SB-086 are almost the same, so codes are matched as text. */
  private async withCode(botId: string, codes: string[], vector: number[]) {
    if (codes.length === 0) return [];
    const pattern = `(^|[^[:alnum:]])(${codes.map(escapeRegex).join('|')})([^[:alnum:]]|$)`;
    return this.db
      .select(columns)
      .from(knowledgeChunks)
      .where(
        and(
          eq(knowledgeChunks.botId, botId),
          sql`${knowledgeChunks.content} ~* ${pattern}`,
        ),
      )
      .orderBy(cosineDistance(knowledgeChunks.embedding, vector))
      .limit(MAX_CODE_CHUNKS);
  }
}

/** Product codes such as "SB-068" or "A54", and long numbers such as a barcode. */
export function findCodes(query: string): string[] {
  const words = query.match(/[a-z0-9]+(?:[-_/.][a-z0-9]+)*/gi) ?? [];
  return words
    .filter((word) => /\d/.test(word) && /[a-z]|\d{5}/i.test(word))
    .slice(0, MAX_CODES);
}

function escapeRegex(text: string): string {
  return text.replace(/[^a-z0-9]/gi, '\\$&');
}
