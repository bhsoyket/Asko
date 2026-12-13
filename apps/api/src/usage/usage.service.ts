import type { Usage } from '@asko/shared';
import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import { ENV, type Env } from '../config/env.js';
import type { Db } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { bots, usage, users } from '../db/schema.js';
import { currentMonth, dayAndMonth, firstDayAfter } from './month.js';

type Kind = 'messages' | 'chunks';

/**
 * An account may not use the AI now. The message is for the owner. The widget shows
 * visitors a text of its own.
 */
export class UsageRefusedError extends HttpException {}

class QuotaUsedUpError extends UsageRefusedError {
  constructor(message: string) {
    super(message, HttpStatus.PAYMENT_REQUIRED);
  }
}

/** Otherwise anyone could get a new quota with an invented address. */
class EmailNotVerifiedError extends UsageRefusedError {
  constructor() {
    super(
      'Confirm your email address first. The link is in the email from Asko.',
      HttpStatus.FORBIDDEN,
    );
  }
}

/** Counts what each account uses in a month, and stops it at the limit. */
@Injectable()
export class UsageService {
  private readonly limits: Readonly<Record<Kind, number>>;
  private readonly requireVerifiedEmail: boolean;

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ENV) env: Env,
  ) {
    this.requireVerifiedEmail = env.REQUIRE_EMAIL_VERIFICATION;
    this.limits = {
      messages: env.MONTHLY_MESSAGES,
      chunks: env.MONTHLY_CHUNKS,
    };
  }

  async get(userId: string): Promise<Usage> {
    const month = currentMonth();
    const used = await this.used(userId, month);
    return {
      messages: { used: used.messages, limit: this.limits.messages },
      chunks: { used: used.chunks, limit: this.limits.chunks },
      renewsOn: firstDayAfter(month),
    };
  }

  /**
   * Counts this for the owner of the bot, or throws UsageRefusedError. Call it before
   * the work that costs money. The function it returns takes the count back.
   */
  async take(
    botId: string,
    kind: Kind,
    amount = 1,
  ): Promise<() => Promise<void>> {
    const userId = await this.ownerOf(botId);
    // Only the default bot has no owner, until someone creates the first account.
    if (!userId) return async () => {};
    const month = currentMonth();
    const limit = this.limits[kind];
    const column = usage[kind];
    // The limit is part of the update, so two requests cannot both take the last one.
    const taken =
      amount <= limit &&
      (await this.db
        .insert(usage)
        .values({ userId, month, [kind]: amount })
        .onConflictDoUpdate({
          target: [usage.userId, usage.month],
          set: { [kind]: sql`${column} + ${amount}` },
          setWhere: sql`${column} + ${amount} <= ${limit}`,
        })
        .returning({ month: usage.month }));
    if (!taken || taken.length === 0) {
      const used = (await this.used(userId, month))[kind];
      throw this.usedUp(kind, month, Math.max(limit - used, 0), amount);
    }
    return async () => {
      await this.db
        .update(usage)
        .set({ [kind]: sql`greatest(${column} - ${amount}, 0)` })
        .where(and(eq(usage.userId, userId), eq(usage.month, month)));
    };
  }

  /** For work that costs something before it is known how much to take. */
  async assertLeft(botId: string, kind: Kind): Promise<void> {
    const userId = await this.ownerOf(botId);
    if (!userId) return;
    const month = currentMonth();
    const used = (await this.used(userId, month))[kind];
    if (used >= this.limits[kind]) throw this.usedUp(kind, month, 0, 1);
  }

  private usedUp(
    kind: Kind,
    month: string,
    left: number,
    amount: number,
  ): QuotaUsedUpError {
    const renewal = dayAndMonth(firstDayAfter(month));
    if (kind === 'messages') {
      return new QuotaUsedUpError(
        `The messages for this month are used up. The bot answers again from ${renewal}.`,
      );
    }
    return new QuotaUsedUpError(
      left === 0
        ? `The limit for new knowledge is reached for this month. You can add more from ${renewal}.`
        : `This has ${amount} chunks, but only ${left} are left for this month. You can add more from ${renewal}.`,
    );
  }

  private async used(
    userId: string,
    month: string,
  ): Promise<Record<Kind, number>> {
    const [row] = await this.db
      .select({ messages: usage.messages, chunks: usage.chunks })
      .from(usage)
      .where(and(eq(usage.userId, userId), eq(usage.month, month)));
    return row ?? { messages: 0, chunks: 0 };
  }

  private async ownerOf(botId: string): Promise<string | undefined> {
    const [row] = await this.db
      .select({ id: users.id, verifiedAt: users.emailVerifiedAt })
      .from(bots)
      .innerJoin(users, eq(users.id, bots.ownerId))
      .where(eq(bots.id, botId));
    if (row && this.requireVerifiedEmail && !row.verifiedAt) {
      throw new EmailNotVerifiedError();
    }
    return row?.id;
  }
}
