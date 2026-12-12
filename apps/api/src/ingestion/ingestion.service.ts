import { createUrlSourceSchema, type SourceType } from '@asko/shared';
import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { and, eq, ne, sql } from 'drizzle-orm';
import { AiService } from '../ai/ai.service.js';
import { QuotaExhaustedError } from '../ai/retry.js';
import { ENV, type Env } from '../config/env.js';
import { CrawlerService } from '../crawler/crawler.service.js';
import { websiteName } from '../crawler/website-name.js';
import type { Db } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { knowledgeChunks, sources } from '../db/schema.js';
import { StorageService } from '../storage/storage.service.js';
import { UsageRefusedError, UsageService } from '../usage/usage.service.js';
import { IngestionError } from './ingestion-error.js';
import { type Chunk, parseToChunks } from './parsers/index.js';

export interface IngestionJob {
  sourceId: string;
  botId: string;
  fileName: string;
  sourceType: SourceType;
  storageKey: string;
  /** The public address of an image. Documents have none. */
  fileUrl: string | null;
  /** The file this one replaces. Deleted only after the new content is live. */
  previousStorageKey?: string;
}

const INSERT_BATCH_SIZE = 500;

/** A failed replace still has its old chunks, so the source stays usable. */
const statusAfterFailure = sql<
  'ready' | 'failed'
>`case when ${sources.chunkCount} > 0 then 'ready' else 'failed' end`;

/**
 * Runs jobs one at a time in this process. Phase 2 moves them to a real queue,
 * which is also what running more than one API server would need.
 */
@Injectable()
export class IngestionService
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(IngestionService.name);
  private queue: Promise<void> = Promise.resolve();
  private stopping = false;

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ENV) private readonly env: Env,
    private readonly ai: AiService,
    private readonly storage: StorageService,
    private readonly crawler: CrawlerService,
    private readonly usage: UsageService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.assertEmbeddingModel();
  }

  /**
   * Settles jobs that a stopped server left unfinished. Call it only once the port
   * is ours: before that, another running server may still be working on them.
   */
  async recoverInterrupted(): Promise<void> {
    await this.db
      .update(sources)
      .set({
        status: statusAfterFailure,
        errorMessage: 'Processing was interrupted. Please add it again.',
      })
      .where(eq(sources.status, 'processing'));
  }

  /** Jobs still waiting are picked up as interrupted on the next start. */
  onApplicationShutdown(): void {
    this.stopping = true;
  }

  enqueue(job: IngestionJob): void {
    this.queue = this.queue.then(() => this.run(job));
  }

  /** Resolves when every job queued so far has finished. */
  whenIdle(): Promise<void> {
    return this.queue;
  }

  private async run(job: IngestionJob): Promise<void> {
    if (this.stopping) return;
    let giveBack: (() => Promise<void>) | undefined;
    try {
      // Reading a photo or a scanned page costs something too.
      await this.usage.assertLeft(job.botId, 'chunks');
      const data = await this.storage.get(job.botId, job.storageKey);
      const { fileName, chunks } =
        job.sourceType === 'url'
          ? await this.readWebsite(data)
          : {
              fileName: job.fileName,
              chunks: await parseToChunks(job, data, this.ai),
            };
      giveBack = await this.usage.take(job.botId, 'chunks', chunks.length);
      const vectors = await this.ai.embedDocuments(
        chunks.map((chunk) => chunk.content),
        fileName,
      );
      const saved = await this.save({ ...job, fileName }, chunks, vectors);
      // Not saved means the source was deleted while it was being processed.
      const unused = saved ? job.previousStorageKey : job.storageKey;
      if (unused) await this.storage.delete(job.botId, unused);
    } catch (error) {
      // On shutdown the database is closing. The next start cleans up instead.
      if (!this.stopping) await this.fail(job, error, giveBack);
    }
  }

  private async readWebsite(data: Buffer) {
    const source = createUrlSourceSchema.parse(JSON.parse(data.toString()));
    const website = await this.crawler.read(source);
    return {
      fileName: websiteName(source.url, website),
      chunks: website.chunks,
    };
  }

  /** Swaps old chunks for new ones in one transaction, so a chat never sees a mix. */
  private save(
    job: IngestionJob,
    chunks: Chunk[],
    vectors: number[][],
  ): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const updated = await tx
        .update(sources)
        .set({
          fileName: job.fileName,
          sourceType: job.sourceType,
          storageKey: job.storageKey,
          fileUrl: job.fileUrl,
          chunkCount: chunks.length,
          status: 'ready',
          errorMessage: null,
        })
        .where(this.isSource(job))
        .returning({ id: sources.id });
      if (updated.length === 0) return false;

      await tx
        .delete(knowledgeChunks)
        .where(
          and(
            eq(knowledgeChunks.sourceId, job.sourceId),
            eq(knowledgeChunks.botId, job.botId),
          ),
        );
      const rows = chunks.map(({ content, images }, i) => ({
        botId: job.botId,
        sourceId: job.sourceId,
        content,
        images,
        embedding: vectors[i]!,
        embeddingModel: this.env.GEMINI_EMBEDDING_MODEL,
      }));
      for (let i = 0; i < rows.length; i += INSERT_BATCH_SIZE) {
        await tx
          .insert(knowledgeChunks)
          .values(rows.slice(i, i + INSERT_BATCH_SIZE));
      }
      return true;
    });
  }

  private async fail(
    job: IngestionJob,
    error: unknown,
    giveBack?: () => Promise<void>,
  ): Promise<void> {
    this.logger.error(`Source ${job.sourceId} failed`, error);
    try {
      await this.db
        .update(sources)
        .set({ status: statusAfterFailure, errorMessage: userMessage(error) })
        .where(this.isSource(job));
      // A first upload keeps its file with the failed source until that is deleted.
      if (job.previousStorageKey) {
        await this.storage.delete(job.botId, job.storageKey);
      }
      await giveBack?.();
    } catch (cleanupError) {
      // The queue has to go on. The next start marks the source as interrupted.
      this.logger.error(`Could not record the failure`, cleanupError);
    }
  }

  private isSource(job: IngestionJob) {
    return and(eq(sources.id, job.sourceId), eq(sources.botId, job.botId));
  }

  /** Vectors from two models cannot be compared, and Postgres would not complain. */
  private async assertEmbeddingModel(): Promise<void> {
    const model = this.env.GEMINI_EMBEDDING_MODEL;
    const [other] = await this.db
      .select({ model: knowledgeChunks.embeddingModel })
      .from(knowledgeChunks)
      .where(ne(knowledgeChunks.embeddingModel, model))
      .limit(1);
    if (other) {
      throw new Error(
        `GEMINI_EMBEDDING_MODEL is ${model}, but the database has chunks from ${other.model}. ` +
          'See "Embedding মডেল বদলানো" in docs/architecture.md.',
      );
    }
  }
}

function userMessage(error: unknown): string {
  if (error instanceof IngestionError || error instanceof UsageRefusedError) {
    return error.message;
  }
  if (error instanceof QuotaExhaustedError) {
    return 'The daily AI quota is used up. Please try again tomorrow.';
  }
  return 'Processing failed. Please try again.';
}
