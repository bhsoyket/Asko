import type { Bot, PublicBot, UpdateBot } from '@asko/shared';
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { bots } from '../db/schema.js';

@Injectable()
export class BotsService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async list(ownerId: string): Promise<Bot[]> {
    const rows = await this.db
      .select()
      .from(bots)
      .where(eq(bots.ownerId, ownerId))
      .orderBy(asc(bots.createdAt), asc(bots.id));
    return rows.map(toBot);
  }

  async get(id: string): Promise<Bot> {
    const [row] = await this.db.select().from(bots).where(eq(bots.id, id));
    return toBot(row);
  }

  async getPublic(id: string): Promise<PublicBot> {
    const { name, themeColor, welcomeMessage } = await this.get(id);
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
}

function toBot(row: typeof bots.$inferSelect | undefined): Bot {
  if (!row) throw new NotFoundException('Bot not found');
  return {
    id: row.id,
    name: row.name,
    systemPrompt: row.systemPrompt,
    themeColor: row.themeColor,
    welcomeMessage: row.welcomeMessage,
    createdAt: row.createdAt.toISOString(),
  };
}
