import type {
  Bot,
  BotSummary,
  CreateBot,
  PublicBot,
  UpdateBot,
} from '@asko/shared';
import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { asc, count, eq } from 'drizzle-orm';
import { ENV, type Env } from '../config/env.js';
import type { Db } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { bots, sources, users } from '../db/schema.js';
import { assertAllowedSite } from './allowed-site.js';
import { StorageService } from '../storage/storage.service.js';

/** Does not name Asko, unlike the default: the owner has given the bot a name. */
const WELCOME_MESSAGE = 'হ্যালো! কীভাবে আপনাকে সাহায্য করতে পারি?';

@Injectable()
export class BotsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ENV) private readonly env: Env,
    private readonly storage: StorageService,
  ) {}

  async list(ownerId: string): Promise<BotSummary[]> {
    const rows = await this.db
      .select({ bot: bots, sourceCount: count(sources.id) })
      .from(bots)
      .leftJoin(sources, eq(sources.botId, bots.id))
      .where(eq(bots.ownerId, ownerId))
      .groupBy(bots.id)
      .orderBy(asc(bots.createdAt), asc(bots.id));
    return rows.map(({ bot, sourceCount }) => ({
      ...toBot(bot),
      sourceCount,
    }));
  }

  async create(ownerId: string, { name }: CreateBot): Promise<Bot> {
    return this.db.transaction(async (tx) => {
      // One at a time for each account, so that two requests cannot pass the limit.
      await tx.select().from(users).where(eq(users.id, ownerId)).for('update');
      if (
        (await tx.$count(bots, eq(bots.ownerId, ownerId))) >= this.env.MAX_BOTS
      ) {
        throw new ConflictException(
          `You can have up to ${this.env.MAX_BOTS} bots. Delete one to add another.`,
        );
      }
      const [row] = await tx
        .insert(bots)
        .values({ ownerId, name, welcomeMessage: WELCOME_MESSAGE })
        .returning();
      return toBot(row);
    });
  }

  async get(id: string): Promise<Bot> {
    const [row] = await this.db.select().from(bots).where(eq(bots.id, id));
    return toBot(row);
  }

  async getPublic(id: string, origin?: string): Promise<PublicBot> {
    const bot = await this.get(id);
    assertAllowedSite(bot, origin, this.env);
    const { name, themeColor, welcomeMessage } = bot;
    return { id, name, themeColor, welcomeMessage };
  }

  async update(id: string, changes: UpdateBot): Promise<Bot> {
    const [row] = await this.db
      .update(bots)
      .set(changes)
      .where(eq(bots.id, id))
      .returning();
    return toBot(row);
  }

  /** Takes its sources, chunks and files with it. */
  async remove(id: string): Promise<void> {
    const files = await this.db.transaction(async (tx) => {
      const deleted = await tx
        .delete(sources)
        .where(eq(sources.botId, id))
        .returning({ storageKey: sources.storageKey });
      await tx.delete(bots).where(eq(bots.id, id));
      return deleted;
    });
    for (const { storageKey } of files) await this.storage.delete(storageKey);
  }
}

function toBot(row: typeof bots.$inferSelect | undefined): Bot {
  if (!row) throw new NotFoundException('Bot not found');
  return {
    id: row.id,
    name: row.name,
    systemPrompt: row.systemPrompt,
    themeColor: row.themeColor,
    welcomeMessage: row.welcomeMessage,
    allowedSites: row.allowedSites,
    createdAt: row.createdAt.toISOString(),
  };
}
