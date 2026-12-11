import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { Inject, Injectable } from '@nestjs/common';
import { ENV, type Env } from '../config/env.js';

/** Local disk for now. R2 or S3 replaces this class in Phase 2. */
@Injectable()
export class StorageService {
  constructor(@Inject(ENV) private readonly env: Env) {}

  async put(key: string, data: Buffer): Promise<void> {
    const path = this.path(key);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, data);
  }

  get(key: string): Promise<Buffer> {
    return readFile(this.path(key));
  }

  async find(key: string): Promise<Buffer | undefined> {
    try {
      return await this.get(key);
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

  /** Deleting a file that is already gone is not an error. */
  async delete(key: string): Promise<void> {
    await rm(this.path(key), { force: true });
  }

  /** Keys are built by the server from UUIDs, never from a user's file name. */
  private path(key: string): string {
    return join(this.env.UPLOAD_DIR, key);
  }
}
