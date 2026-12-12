import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  NoSuchKey,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { Inject, Injectable } from '@nestjs/common';
import { ENV, type Env } from '../config/env.js';
import { assertBotKey, botFolder } from './keys.js';

/** Where the bytes go. Keys reach it already checked. */
export interface Store {
  put(key: string, data: Buffer): Promise<void>;
  /** Undefined when there is no such file. */
  find(key: string): Promise<Buffer | undefined>;
  /** Deleting a file that is already gone is not an error. */
  delete(key: string): Promise<void>;
  deleteFolder(prefix: string): Promise<void>;
}

/**
 * Files of one bot only: each call names the bot, and a key outside that bot's
 * folder throws before anything is read or written.
 */
@Injectable()
export class StorageService {
  private readonly store: Store;

  constructor(@Inject(ENV) env: Env) {
    this.store = env.R2 ? new R2Store(env.R2) : new DiskStore(env.UPLOAD_DIR);
  }

  async put(botId: string, key: string, data: Buffer): Promise<void> {
    assertBotKey(botId, key);
    return await this.store.put(key, data);
  }

  async get(botId: string, key: string): Promise<Buffer> {
    const data = await this.find(botId, key);
    if (!data) throw new Error(`Stored file is missing: ${key}`);
    return data;
  }

  async find(botId: string, key: string): Promise<Buffer | undefined> {
    assertBotKey(botId, key);
    return await this.store.find(key);
  }

  async delete(botId: string, key: string): Promise<void> {
    assertBotKey(botId, key);
    return await this.store.delete(key);
  }

  /** Everything the bot ever stored, including files that lost their row. */
  deleteBot(botId: string): Promise<void> {
    return this.store.deleteFolder(botFolder(botId));
  }
}

/** For development and tests. */
export class DiskStore implements Store {
  constructor(private readonly root: string) {}

  async put(key: string, data: Buffer): Promise<void> {
    const path = join(this.root, key);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, data);
  }

  async find(key: string): Promise<Buffer | undefined> {
    try {
      return await readFile(join(this.root, key));
    } catch (error) {
      if (
        error instanceof Error &&
        'code' in error &&
        error.code === 'ENOENT'
      ) {
        return undefined;
      }
      throw error;
    }
  }

  async delete(key: string): Promise<void> {
    await rm(join(this.root, key), { force: true });
  }

  async deleteFolder(prefix: string): Promise<void> {
    await rm(join(this.root, prefix), { recursive: true, force: true });
  }
}

export type R2Config = NonNullable<Env['R2']>;

/** Cloudflare R2, through its S3 API. The bucket stays private: the API serves images. */
export class R2Store implements Store {
  private readonly s3: S3Client;
  private readonly bucket: string;

  constructor(config: R2Config) {
    this.bucket = config.bucket;
    this.s3 = new S3Client({
      region: 'auto',
      endpoint: config.endpoint,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
  }

  async put(key: string, data: Buffer): Promise<void> {
    await this.s3.send(
      new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: data }),
    );
  }

  async find(key: string): Promise<Buffer | undefined> {
    try {
      const { Body } = await this.s3.send(
        new GetObjectCommand({ Bucket: this.bucket, Key: key }),
      );
      return Body ? Buffer.from(await Body.transformToByteArray()) : undefined;
    } catch (error) {
      if (error instanceof NoSuchKey) return undefined;
      throw error;
    }
  }

  async delete(key: string): Promise<void> {
    await this.s3.send(
      new DeleteObjectCommand({ Bucket: this.bucket, Key: key }),
    );
  }

  async deleteFolder(prefix: string): Promise<void> {
    let ContinuationToken: string | undefined;
    do {
      const page = await this.s3.send(
        new ListObjectsV2Command({
          Bucket: this.bucket,
          Prefix: prefix,
          ContinuationToken,
        }),
      );
      const Objects = (page.Contents ?? []).flatMap(({ Key }) =>
        Key ? [{ Key }] : [],
      );
      if (Objects.length > 0) {
        await this.s3.send(
          new DeleteObjectsCommand({
            Bucket: this.bucket,
            Delete: { Objects, Quiet: true },
          }),
        );
      }
      ContinuationToken = page.NextContinuationToken;
    } while (ContinuationToken);
  }
}
