import type { Bot, BotSite } from '@asko/shared';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { desc, eq, type SQL, sql } from 'drizzle-orm';
import { ENV, type Env } from '../config/env.js';
import type { Db } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { botSites } from '../db/schema.js';
import { assertAllowedSite } from './allowed-site.js';

/** Invented names could fill the table otherwise. */
const MAX_SITES = 200;
/** A refusal is written at most this often for one website. */
const REFUSAL_EVERY_MS = 60_000;
const MAX_REFUSALS_KEPT = 10_000;

/** Checks the list of websites, and remembers where the chat is used. */
@Injectable()
export class SiteGuard {
  private readonly logger = new Logger(SiteGuard.name);
  private readonly dashboard: string;
  private readonly lastRefusal = new Map<string, number>();

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ENV) private readonly env: Env,
  ) {
    this.dashboard = new URL(env.WEB_ORIGIN).origin;
  }

  /** Throws when the list of websites does not allow `origin`. */
  async check(bot: Pick<Bot, 'id' | 'allowedSites'>, origin?: string) {
    try {
      assertAllowedSite(bot, origin, this.env);
    } catch (error) {
      await this.noteRefusal(bot.id, origin);
      throw error;
    }
  }

  /** For a message that is answered. The owner's own test chat is left out. */
  async countMessage(botId: string, origin?: string): Promise<void> {
    if (origin === this.dashboard) return;
    await this.write(botId, origin, {
      messages: sql`${botSites.messages} + 1`,
      lastMessageAt: sql`now()`,
    });
  }

  async list(botId: string): Promise<BotSite[]> {
    const rows = await this.db
      .select()
      .from(botSites)
      .where(eq(botSites.botId, botId))
      .orderBy(
        desc(sql`greatest(${botSites.lastMessageAt}, ${botSites.refusedAt})`),
      );
    return rows.map((row) => ({
      host: row.host,
      messages: row.messages,
      lastMessageAt: row.lastMessageAt?.toISOString() ?? null,
      refusedAt: row.refusedAt?.toISOString() ?? null,
    }));
  }

  private async noteRefusal(botId: string, origin?: string): Promise<void> {
    const key = `${botId} ${origin}`;
    const now = Date.now();
    if (now - (this.lastRefusal.get(key) ?? 0) < REFUSAL_EVERY_MS) return;
    if (this.lastRefusal.size >= MAX_REFUSALS_KEPT) this.lastRefusal.clear();
    this.lastRefusal.set(key, now);
    await this.write(botId, origin, { refusedAt: sql`now()` });
  }

  /** Never fails the request: this is only a note for the owner. */
  private async write(
    botId: string,
    origin: string | undefined,
    changes: Partial<Record<'messages' | 'lastMessageAt' | 'refusedAt', SQL>>,
  ): Promise<void> {
    const host = hostOf(origin);
    if (host === undefined) return;
    try {
      const updated = await this.db
        .update(botSites)
        .set(changes)
        .where(sql`${botSites.botId} = ${botId} and ${botSites.host} = ${host}`)
        .returning({ host: botSites.host });
      if (updated.length > 0) return;
      if (
        (await this.db.$count(botSites, eq(botSites.botId, botId))) >= MAX_SITES
      ) {
        return;
      }
      await this.db
        .insert(botSites)
        .values({
          botId,
          host,
          messages: changes.messages ? 1 : 0,
          lastMessageAt: changes.lastMessageAt ? new Date() : null,
          refusedAt: changes.refusedAt ? new Date() : null,
        })
        .onConflictDoUpdate({
          target: [botSites.botId, botSites.host],
          set: changes,
        });
    } catch (error) {
      this.logger.error(`Could not note a website of bot ${botId}`, error);
    }
  }
}

/** Empty for no website, undefined for something that is not one. */
function hostOf(origin: string | undefined): string | undefined {
  if (!origin) return '';
  try {
    return new URL(origin).hostname.slice(0, 253);
  } catch {
    return undefined;
  }
}
