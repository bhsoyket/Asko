import type { ChunkImage } from '@asko/shared';
import { Inject, Injectable } from '@nestjs/common';
import { and, cosineDistance, eq, sql } from 'drizzle-orm';
import { AiService } from '../ai/ai.service.js';
import { ENV, type Env } from '../config/env.js';
import type { Db } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { knowledgeChunks, sources } from '../db/schema.js';
import { publicImageUrl } from '../images/image-url.js';
import { productName } from '../images/product-name.js';

/** These are always passed on. Enough when the answer is in a document. */
const MAIN_CHUNKS = 6;
/** "Which sarees do you have?" needs many rows. Each is short, so more of them fit. */
const MAX_CHUNKS = 20;
const MAX_CHARACTERS = 6_000;
/** A size such as "2XL" also looks like a code, so room is left for similar chunks. */
const MAX_CODE_CHUNKS = 3;
const MAX_CODES = 5;
/** Photos that are followed up by name, and the chunks added for each. */
const MAX_PHOTO_NAMES = 2;
const MAX_CHUNKS_PER_NAME = 3;
/**
 * No limit separates useful chunks (0.63 and up) from useless ones (up to 0.71), as
 * `pnpm eval search` showed. So this one only keeps out what has nothing to do with the
 * question. The prompt handles a weak match, but nothing brings back a dropped chunk.
 */
const MIN_SIMILARITY = 0.5;

export interface RetrievedChunk {
  content: string;
  images: ChunkImage[];
}

const columns = {
  id: knowledgeChunks.id,
  content: knowledgeChunks.content,
  images: knowledgeChunks.images,
  fileName: sources.fileName,
  sourceType: sources.sourceType,
};

type Row = Pick<
  typeof knowledgeChunks.$inferSelect,
  'id' | 'content' | 'images'
> &
  Pick<typeof sources.$inferSelect, 'fileName' | 'sourceType'>;

@Injectable()
export class RetrievalService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ENV) private readonly env: Env,
    private readonly ai: AiService,
  ) {}

  /** The chunks of this bot that fit the query best, best first. */
  async search(botId: string, query: string): Promise<RetrievedChunk[]> {
    const rows = await this.find(botId, query);
    return rows.map((row) => this.toChunk(row));
  }

  /**
   * A photo finds the shop's photo of the same product, but the price is often in a
   * spreadsheet that knows only the name. So the names of those photos are searched too.
   */
  async searchByPhoto(
    botId: string,
    description: string,
  ): Promise<RetrievedChunk[]> {
    const rows = await this.find(botId, description);
    const names = rows
      .filter((row) => row.sourceType === 'image')
      .map((row) => productName(row.fileName))
      .filter((name) => name !== undefined);
    const related = await Promise.all(
      [...new Set(names)]
        .slice(0, MAX_PHOTO_NAMES)
        .map(async (name) =>
          (await this.find(botId, name)).slice(0, MAX_CHUNKS_PER_NAME),
        ),
    );
    return unique([...rows, ...related.flat()]).map((row) => this.toChunk(row));
  }

  private async find(botId: string, query: string): Promise<Row[]> {
    const text = query.normalize('NFC');
    const vector = await this.ai.embedQuery(text);
    const [exact, similar] = await Promise.all([
      this.withCode(botId, findCodes(text), vector),
      this.closest(botId, vector),
    ]);
    return withinLimits(unique([...exact, ...similar]));
  }

  private toChunk({ content, images }: Row): RetrievedChunk {
    return {
      content,
      images: images.map(({ url, caption }) => ({
        url: publicImageUrl(url, this.env.API_PUBLIC_URL),
        caption,
      })),
    };
  }

  private async closest(botId: string, vector: number[]) {
    const distance = cosineDistance(knowledgeChunks.embedding, vector);
    const rows = await this.db
      .select({ ...columns, distance: distance.mapWith(Number) })
      .from(knowledgeChunks)
      .innerJoin(sources, eq(sources.id, knowledgeChunks.sourceId))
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
      .innerJoin(sources, eq(sources.id, knowledgeChunks.sourceId))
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

function unique(rows: Row[]): Row[] {
  return [...new Map(rows.map((row) => [row.id, row])).values()];
}

function withinLimits(rows: Row[]): Row[] {
  let characters = 0;
  return rows.slice(0, MAX_CHUNKS).filter((row, i) => {
    characters += row.content.length;
    return i < MAIN_CHUNKS || characters <= MAX_CHARACTERS;
  });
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
