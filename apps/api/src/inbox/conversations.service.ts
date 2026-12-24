import {
  type ConversationFilter,
  type ConversationPage,
  type ConversationSummary,
  type FeedbackRequest,
  INSIGHT_DAYS,
  type Insights,
  type MessageChannel,
  type StoredMessage,
} from '@asko/shared';
import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { and, asc, eq, type SQL, sql } from 'drizzle-orm';
import { ENV, type Env } from '../config/env.js';
import type { Db } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { conversations, leads, messages } from '../db/schema.js';

const PAGE_SIZE = 30;
const MAX_UNANSWERED_SHOWN = 20;
/** Days and hours are counted in the shops' own time. */
const TIME_ZONE = 'Asia/Dhaka';

export interface NewMessage {
  role: 'user' | 'assistant';
  content: string;
  channel: MessageChannel;
  hasPhoto?: boolean;
  unanswered?: boolean;
}

/** Keeps what visitors and the bot said, for the owner to read and count. */
@Injectable()
export class ConversationsService {
  private readonly logger = new Logger(ConversationsService.name);
  private readonly dashboard: string;

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ENV) env: Env,
  ) {
    this.dashboard = new URL(env.WEB_ORIGIN).origin;
  }

  /**
   * Starts the conversation, or finds it again. False when the id belongs to another
   * bot: then nothing is kept, and the visitor's chat still works.
   */
  async open(
    botId: string,
    conversationId: string,
    origin: string | undefined,
  ): Promise<boolean> {
    const [row] = await this.db
      .insert(conversations)
      .values({
        id: conversationId,
        botId,
        site: hostOf(origin),
        test: origin === this.dashboard,
      })
      .onConflictDoUpdate({
        target: conversations.id,
        set: { lastMessageAt: sql`now()` },
        setWhere: eq(conversations.botId, botId),
      })
      .returning({ id: conversations.id });
    return row !== undefined;
  }

  /** Returns the id of the message. Never fails the chat: then it returns nothing. */
  async add(
    botId: string,
    conversationId: string,
    message: NewMessage,
  ): Promise<number | undefined> {
    try {
      return await this.db.transaction(async (tx) => {
        const [row] = await tx
          .insert(messages)
          .values({ botId, conversationId, ...message })
          .returning({ id: messages.id });
        await tx
          .update(conversations)
          .set({
            messageCount: sql`${conversations.messageCount} + 1`,
            lastMessageAt: sql`now()`,
          })
          .where(eq(conversations.id, conversationId));
        return row?.id;
      });
    } catch (error) {
      this.logger.error(
        `Could not keep a message of conversation ${conversationId}`,
        error,
      );
      return undefined;
    }
  }

  /** Only the visitor who has the conversation's id can rate its answers. */
  async feedback({
    conversationId,
    messageId,
    value,
  }: FeedbackRequest): Promise<void> {
    const updated = await this.db
      .update(messages)
      .set({ feedback: value === 0 ? null : value })
      .where(
        and(
          eq(messages.id, messageId),
          eq(messages.conversationId, conversationId),
          eq(messages.role, 'assistant'),
        ),
      )
      .returning({ id: messages.id });
    if (updated.length === 0) throw new NotFoundException('Message not found');
  }

  async list(
    botId: string,
    filter: ConversationFilter,
    before?: string,
  ): Promise<ConversationPage> {
    const cursor = parseCursor(before);
    const filters = {
      all: undefined,
      unanswered: has(sql`m.unanswered`),
      disliked: has(sql`m.feedback = -1`),
      calls: has(sql`m.channel = 'call'`),
    };
    const rows = await this.db
      .select({
        id: conversations.id,
        site: conversations.site,
        test: conversations.test,
        messageCount: conversations.messageCount,
        startedAt: conversations.startedAt,
        lastMessageAt: conversations.lastMessageAt,
        preview: sql<
          string | null
        >`(select m.content from ${messages} m where m.conversation_id = conversations.id and m.role = 'user' order by m.id limit 1)`,
        hasCall: sql<boolean>`${has(sql`m.channel = 'call'`)}`,
        unanswered: sql<number>`(select count(*)::int from ${messages} m where m.conversation_id = conversations.id and m.unanswered)`,
        disliked: sql<number>`(select count(*)::int from ${messages} m where m.conversation_id = conversations.id and m.feedback = -1)`,
      })
      .from(conversations)
      .where(
        and(
          eq(conversations.botId, botId),
          // An empty conversation is one whose first answer failed.
          sql`${conversations.messageCount} > 0`,
          filters[filter],
          cursor &&
            sql`(${conversations.lastMessageAt}, ${conversations.id}) < (${cursor.at}, ${cursor.id})`,
        ),
      )
      .orderBy(
        sql`${conversations.lastMessageAt} desc`,
        sql`${conversations.id} desc`,
      )
      .limit(PAGE_SIZE + 1);
    const page = rows.slice(0, PAGE_SIZE);
    const last = page.at(-1);
    return {
      conversations: page.map((row): ConversationSummary => ({
        ...row,
        preview: row.preview ?? '',
        startedAt: row.startedAt.toISOString(),
        lastMessageAt: row.lastMessageAt.toISOString(),
      })),
      next:
        rows.length > PAGE_SIZE && last
          ? `${last.lastMessageAt.toISOString()}_${last.id}`
          : null,
    };
  }

  async messages(
    botId: string,
    conversationId: string,
  ): Promise<StoredMessage[]> {
    await this.find(botId, conversationId);
    const rows = await this.db
      .select()
      .from(messages)
      .where(eq(messages.conversationId, conversationId))
      .orderBy(asc(messages.id));
    return rows.map((row) => ({
      id: row.id,
      role: row.role,
      content: row.content,
      channel: row.channel,
      hasPhoto: row.hasPhoto,
      unanswered: row.unanswered,
      feedback: row.feedback === 1 || row.feedback === -1 ? row.feedback : null,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  async remove(botId: string, conversationId: string): Promise<void> {
    await this.find(botId, conversationId);
    await this.db
      .delete(conversations)
      .where(eq(conversations.id, conversationId));
  }

  /** The last INSIGHT_DAYS days. The owner's own test chats are left out. */
  async insights(botId: string): Promise<Insights> {
    const since = sql`now() - make_interval(days => ${INSIGHT_DAYS})`;
    const real = sql`${messages.conversationId} in (select c.id from ${conversations} c where c.bot_id = ${botId} and not c.test)`;
    const recent = and(
      eq(messages.botId, botId),
      sql`${messages.createdAt} >= ${since}`,
      real,
    );
    const localTime = sql`(${messages.createdAt} at time zone ${TIME_ZONE})`;

    const [[totals], [leadTotals], daily, hours, unanswered] =
      await Promise.all([
        this.db
          .select({
            conversations: sql<number>`count(distinct ${messages.conversationId})::int`,
            questions: sql<number>`(count(*) filter (where ${messages.role} = 'user'))::int`,
            calls: sql<number>`(count(distinct ${messages.conversationId}) filter (where ${messages.channel} = 'call'))::int`,
            unanswered: sql<number>`(count(*) filter (where ${messages.unanswered}))::int`,
            liked: sql<number>`(count(*) filter (where ${messages.feedback} = 1))::int`,
            disliked: sql<number>`(count(*) filter (where ${messages.feedback} = -1))::int`,
          })
          .from(messages)
          .where(recent),
        this.db
          .select({
            orders: sql<number>`(count(*) filter (where ${leads.kind} = 'order'))::int`,
            bookings: sql<number>`(count(*) filter (where ${leads.kind} = 'booking'))::int`,
            contacts: sql<number>`(count(*) filter (where ${leads.kind} = 'contact'))::int`,
          })
          .from(leads)
          .where(
            and(
              eq(leads.botId, botId),
              sql`${leads.createdAt} >= ${since}`,
              sql`(${leads.conversationId} is null or ${leads.conversationId} not in (select c.id from ${conversations} c where c.bot_id = ${botId} and c.test))`,
            ),
          ),
        this.db
          .select({
            date: sql<string>`to_char(${localTime}, 'YYYY-MM-DD')`,
            questions: sql<number>`(count(*) filter (where ${messages.role} = 'user'))::int`,
            unanswered: sql<number>`(count(*) filter (where ${messages.unanswered}))::int`,
          })
          .from(messages)
          .where(recent)
          .groupBy(sql`1`),
        this.db
          .select({
            hour: sql<number>`extract(hour from ${localTime})::int`,
            questions: sql<number>`count(*)::int`,
          })
          .from(messages)
          .where(and(recent, eq(messages.role, 'user')))
          .groupBy(sql`1`),
        this.db
          .select({
            conversationId: messages.conversationId,
            createdAt: messages.createdAt,
            question: sql<
              string | null
            >`(select q.content from ${messages} q where q.conversation_id = messages.conversation_id and q.role = 'user' and q.id < messages.id order by q.id desc limit 1)`,
          })
          .from(messages)
          .where(and(recent, eq(messages.unanswered, true)))
          .orderBy(sql`${messages.id} desc`)
          .limit(MAX_UNANSWERED_SHOWN),
      ]);

    const byDate = new Map(daily.map((day) => [day.date, day]));
    const byHour = new Map(hours.map((h) => [h.hour, h.questions]));
    return {
      conversations: totals?.conversations ?? 0,
      questions: totals?.questions ?? 0,
      calls: totals?.calls ?? 0,
      unanswered: totals?.unanswered ?? 0,
      liked: totals?.liked ?? 0,
      disliked: totals?.disliked ?? 0,
      orders: leadTotals?.orders ?? 0,
      bookings: leadTotals?.bookings ?? 0,
      contacts: leadTotals?.contacts ?? 0,
      daily: lastDays(INSIGHT_DAYS).map((date) => ({
        date,
        questions: byDate.get(date)?.questions ?? 0,
        unanswered: byDate.get(date)?.unanswered ?? 0,
      })),
      hours: Array.from({ length: 24 }, (_, hour) => byHour.get(hour) ?? 0),
      unansweredQuestions: unanswered.map((row) => ({
        conversationId: row.conversationId,
        question: row.question ?? '',
        createdAt: row.createdAt.toISOString(),
      })),
    };
  }

  /** Throws 404 for a conversation of another bot. */
  async find(botId: string, conversationId: string): Promise<void> {
    const [row] = await this.db
      .select({ id: conversations.id })
      .from(conversations)
      .where(
        and(
          eq(conversations.id, conversationId),
          eq(conversations.botId, botId),
        ),
      );
    if (!row) throw new NotFoundException('Conversation not found');
  }

  /** True when the conversation exists and belongs to this bot. */
  async belongsTo(botId: string, conversationId: string): Promise<boolean> {
    try {
      await this.find(botId, conversationId);
      return true;
    } catch {
      return false;
    }
  }
}

/**
 * The conversation has a message that fits `condition`, about its message `m`. The outer
 * table is named in full: drizzle would write only "id", which means m.id in here.
 */
function has(condition: SQL): SQL {
  return sql`exists (select 1 from ${messages} m where m.conversation_id = conversations.id and ${condition})`;
}

function hostOf(origin: string | undefined): string {
  if (!origin) return '';
  try {
    return new URL(origin).hostname.slice(0, 253);
  } catch {
    return '';
  }
}

function parseCursor(
  before: string | undefined,
): { at: Date; id: string } | undefined {
  const match = /^(.+)_([0-9a-f-]{36})$/i.exec(before ?? '');
  if (!match) return undefined;
  const at = new Date(match[1]!);
  return Number.isNaN(at.getTime()) ? undefined : { at, id: match[2]! };
}

/** The dates of the last `days` days in Bangladesh, oldest first. */
function lastDays(days: number): string[] {
  const format = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE });
  const today = Date.now();
  return Array.from({ length: days }, (_, i) =>
    format.format(today - (days - 1 - i) * 86_400_000),
  );
}
