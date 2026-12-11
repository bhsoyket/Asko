import { randomUUID } from 'node:crypto';
import type { CreateTextSource, Source } from '@asko/shared';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, desc, eq, ne } from 'drizzle-orm';
import { ENV, type Env } from '../config/env.js';
import {
  imagePath,
  imageStorageKey,
  publicImageUrl,
} from '../images/image-url.js';
import { normalizeImage } from '../images/normalize-image.js';
import { BotsService } from '../bots/bots.service.js';
import type { Db } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { sources } from '../db/schema.js';
import { detectSourceType } from '../ingestion/detect-type.js';
import { IngestionError } from '../ingestion/ingestion-error.js';
import { IngestionService } from '../ingestion/ingestion.service.js';
import { StorageService } from '../storage/storage.service.js';

export interface UploadedFile {
  originalname: string;
  buffer: Buffer;
}

/** Large enough to look sharp on a phone held upright. */
const MAX_IMAGE_SIZE = 1600;

@Injectable()
export class SourcesService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ENV) private readonly env: Env,
    private readonly bots: BotsService,
    private readonly ingestion: IngestionService,
    private readonly storage: StorageService,
  ) {}

  async list(botId: string): Promise<Source[]> {
    await this.bots.get(botId);
    const rows = await this.db
      .select()
      .from(sources)
      .where(eq(sources.botId, botId))
      .orderBy(desc(sources.createdAt), desc(sources.id));
    return rows.map((row) => this.toSource(row));
  }

  /** Pasted text is stored as a .txt file, so it can be replaced like any other. */
  createFromText(botId: string, body: CreateTextSource): Promise<Source> {
    return this.create(botId, {
      originalname: `${body.title}.txt`,
      buffer: Buffer.from(body.text, 'utf8'),
    });
  }

  async create(botId: string, file: UploadedFile): Promise<Source> {
    await this.bots.get(botId);
    const stored = await this.store(botId, file);
    const [row] = await this.db
      .insert(sources)
      .values({ botId, ...stored })
      .returning();
    this.ingestion.enqueue({ sourceId: row!.id, botId, ...stored });
    return this.toSource(row!);
  }

  /** The old content keeps answering questions until the new file is ready. */
  async replace(
    botId: string,
    sourceId: string,
    file: UploadedFile,
  ): Promise<Source> {
    await this.find(botId, sourceId);
    const stored = await this.store(botId, file);
    // The status check is part of the update, so two replaces cannot both start.
    const [row] = await this.db
      .update(sources)
      .set({ status: 'processing', errorMessage: null })
      .where(
        and(
          eq(sources.id, sourceId),
          eq(sources.botId, botId),
          ne(sources.status, 'processing'),
        ),
      )
      .returning();
    if (!row) {
      await this.storage.delete(stored.storageKey);
      throw new ConflictException('This source is still being processed.');
    }
    this.ingestion.enqueue({
      sourceId,
      botId,
      ...stored,
      previousStorageKey: row.storageKey,
    });
    return this.toSource(row);
  }

  /** The chunks go with the row, through the foreign key. */
  async remove(botId: string, sourceId: string): Promise<void> {
    const [row] = await this.db
      .delete(sources)
      .where(and(eq(sources.id, sourceId), eq(sources.botId, botId)))
      .returning({ storageKey: sources.storageKey });
    if (!row) throw new NotFoundException('Source not found');
    await this.storage.delete(row.storageKey);
  }

  private async find(botId: string, sourceId: string): Promise<void> {
    const [row] = await this.db
      .select({ id: sources.id })
      .from(sources)
      .where(and(eq(sources.id, sourceId), eq(sources.botId, botId)));
    if (!row) throw new NotFoundException('Source not found');
  }

  private async store(botId: string, file: UploadedFile) {
    const fileName = file.originalname.normalize('NFC').slice(-255);
    try {
      const sourceType = await detectSourceType(fileName, file.buffer);
      const id = randomUUID();
      if (sourceType === 'image') {
        const storageKey = imageStorageKey(botId, id);
        await this.storage.put(
          storageKey,
          await normalizeImage(file.buffer, MAX_IMAGE_SIZE),
        );
        const fileUrl = imagePath(botId, id);
        return { fileName, sourceType, storageKey, fileUrl };
      }
      const storageKey = `${botId}/${id}`;
      await this.storage.put(storageKey, file.buffer);
      return { fileName, sourceType, storageKey, fileUrl: null };
    } catch (error) {
      if (error instanceof IngestionError) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }
  }

  private toSource(row: typeof sources.$inferSelect): Source {
    return {
      id: row.id,
      fileName: row.fileName,
      sourceType: row.sourceType,
      fileUrl:
        row.fileUrl && publicImageUrl(row.fileUrl, this.env.API_PUBLIC_URL),
      chunkCount: row.chunkCount,
      status: row.status,
      errorMessage: row.errorMessage,
      createdAt: row.createdAt.toISOString(),
    };
  }
}
