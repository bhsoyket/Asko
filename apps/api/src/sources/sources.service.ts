import { randomUUID } from 'node:crypto';
import type { CreateTextSource, CreateUrlSource, Source } from '@asko/shared';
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
import { websiteName } from '../crawler/website-name.js';
import { detectSourceType } from '../ingestion/detect-type.js';
import { IngestionError } from '../ingestion/ingestion-error.js';
import {
  type IngestionJob,
  IngestionService,
} from '../ingestion/ingestion.service.js';
import { UsageService } from '../usage/usage.service.js';
import { storageKey } from '../storage/keys.js';
import { StorageService } from '../storage/storage.service.js';

export interface UploadedFile {
  originalname: string;
  buffer: Buffer;
}

type StoredFile = Pick<
  IngestionJob,
  'fileName' | 'sourceType' | 'storageKey' | 'fileUrl'
>;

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
    private readonly usage: UsageService,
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

  /** Storage keeps the address, so the website can be read again later. */
  async createFromUrl(botId: string, body: CreateUrlSource): Promise<Source> {
    await this.bots.get(botId);
    await this.usage.assertLeft(botId, 'chunks');
    const key = storageKey(botId, 'files');
    await this.storage.put(botId, key, Buffer.from(JSON.stringify(body)));
    return this.insert(botId, {
      fileName: websiteName(body.url),
      sourceType: 'url',
      storageKey: key,
      fileUrl: null,
    });
  }

  async create(botId: string, file: UploadedFile): Promise<Source> {
    await this.bots.get(botId);
    await this.usage.assertLeft(botId, 'chunks');
    return this.insert(botId, await this.store(botId, file));
  }

  private async insert(botId: string, stored: StoredFile): Promise<Source> {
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
    await this.usage.assertLeft(botId, 'chunks');
    const stored = await this.store(botId, file);
    const row = await this.startUpdate(botId, sourceId);
    if (!row) {
      await this.storage.delete(botId, stored.storageKey);
      throw stillProcessing();
    }
    this.ingestion.enqueue({
      sourceId,
      botId,
      ...stored,
      previousStorageKey: row.storageKey,
    });
    return this.toSource(row);
  }

  /** Reads a website again. Its old content stays in use until that has worked. */
  async refresh(botId: string, sourceId: string): Promise<Source> {
    const { sourceType } = await this.find(botId, sourceId);
    if (sourceType !== 'url') {
      throw new BadRequestException('Only a website can be read again.');
    }
    await this.usage.assertLeft(botId, 'chunks');
    const row = await this.startUpdate(botId, sourceId);
    if (!row) throw stillProcessing();
    const { fileName, storageKey: key, fileUrl } = row;
    this.ingestion.enqueue({
      sourceId,
      botId,
      fileName,
      sourceType,
      storageKey: key,
      fileUrl,
    });
    return this.toSource(row);
  }

  /** Nothing is returned when the source is already being processed. */
  private async startUpdate(botId: string, sourceId: string) {
    // The status check is part of the update, so two updates cannot both start.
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
    return row;
  }

  /** The chunks go with the row, through the foreign key. */
  async remove(botId: string, sourceId: string): Promise<void> {
    const [row] = await this.db
      .delete(sources)
      .where(and(eq(sources.id, sourceId), eq(sources.botId, botId)))
      .returning({ storageKey: sources.storageKey });
    if (!row) throw new NotFoundException('Source not found');
    await this.storage.delete(botId, row.storageKey);
  }

  private async find(botId: string, sourceId: string) {
    const [row] = await this.db
      .select({ sourceType: sources.sourceType })
      .from(sources)
      .where(and(eq(sources.id, sourceId), eq(sources.botId, botId)));
    if (!row) throw new NotFoundException('Source not found');
    return row;
  }

  private async store(botId: string, file: UploadedFile): Promise<StoredFile> {
    const fileName = file.originalname.normalize('NFC').slice(-255);
    try {
      const sourceType = await detectSourceType(fileName, file.buffer);
      const id = randomUUID();
      if (sourceType === 'image') {
        const key = imageStorageKey(botId, id);
        await this.storage.put(
          botId,
          key,
          await normalizeImage(file.buffer, MAX_IMAGE_SIZE),
        );
        const fileUrl = imagePath(botId, id);
        return { fileName, sourceType, storageKey: key, fileUrl };
      }
      const key = storageKey(botId, 'files', id);
      await this.storage.put(botId, key, file.buffer);
      return { fileName, sourceType, storageKey: key, fileUrl: null };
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

function stillProcessing(): ConflictException {
  return new ConflictException('This source is still being processed.');
}
