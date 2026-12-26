import type { Bot, BotPreview, DemoBot } from '@asko/shared';
import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import { ENV, type Env } from '../config/env.js';
import type { Db } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { sources } from '../db/schema.js';
import { BotsService } from './bots.service.js';

/** The example bots on the home page, which visitors may look into and try out. */
@Injectable()
export class DemoBots {
  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(DB) private readonly db: Db,
    private readonly bots: BotsService,
  ) {}

  isDemo(botId: string): boolean {
    return this.env.DEMO_BOT_IDS.includes(botId.toLowerCase());
  }

  /**
   * The bot as a visitor tries it: its look and voice may change, never its
   * instructions. Its saved settings stay as they are.
   */
  withPreview(bot: Bot, preview: BotPreview | undefined): Bot {
    if (!preview) return bot;
    if (!this.isDemo(bot.id)) {
      throw new ForbiddenException(
        'Only the example bots can be tried with other settings.',
      );
    }
    return { ...bot, ...preview };
  }

  async describe(botId: string): Promise<DemoBot> {
    if (!this.isDemo(botId)) throw new NotFoundException('Not found');
    const bot = await this.bots.get(botId);
    const files = await this.db
      .select({ fileName: sources.fileName })
      .from(sources)
      .where(eq(sources.botId, bot.id))
      .orderBy(asc(sources.createdAt));
    return {
      id: bot.id,
      name: bot.name,
      themeColor: bot.themeColor,
      welcomeMessage: bot.welcomeMessage,
      voice: bot.voice,
      sources: files.map((f) => f.fileName),
    };
  }
}
