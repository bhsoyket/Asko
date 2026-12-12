import type { ChunkImage, SourceStatus, SourceType } from '@asko/shared';
import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
  vector,
} from 'drizzle-orm/pg-core';

/** Changing this means a migration and re-embedding every chunk. */
export const EMBEDDING_DIMENSIONS = 768;

const createdAt = () =>
  timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    email: varchar('email', { length: 254 }).notNull().unique(),
    passwordHash: text('password_hash').notNull(),
    /** Empty until the link in the email was used. */
    emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [check('users_email_check', sql`${t.email} = lower(${t.email})`)],
);

export const sessions = pgTable(
  'sessions',
  {
    /** SHA-256 of the token in the cookie. The token itself is not stored. */
    tokenHash: text('token_hash').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('sessions_user_id_idx').on(t.userId)],
);

/** A link that was sent by email. It is deleted when it is used. */
export const emailTokens = pgTable(
  'email_tokens',
  {
    /** SHA-256 of the token in the link. The token itself is not stored. */
    tokenHash: text('token_hash').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    purpose: varchar('purpose', { length: 20 })
      .$type<'verify' | 'reset'>()
      .notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    index('email_tokens_user_id_idx').on(t.userId),
    check(
      'email_tokens_purpose_check',
      sql`${t.purpose} in ('verify', 'reset')`,
    ),
  ],
);

/** Where the chat of a bot is used. Only the website, nothing about the visitor. */
export const botSites = pgTable(
  'bot_sites',
  {
    botId: uuid('bot_id')
      .notNull()
      .references(() => bots.id, { onDelete: 'cascade' }),
    /** Empty when the request named no website. */
    host: varchar('host', { length: 253 }).notNull(),
    messages: integer('messages').notNull().default(0),
    lastMessageAt: timestamp('last_message_at', { withTimezone: true }),
    refusedAt: timestamp('refused_at', { withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.botId, t.host] })],
);

/** One row for each month in which an account used something. */
export const usage = pgTable(
  'usage',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** Such as 2026-12. */
    month: varchar('month', { length: 7 }).notNull(),
    messages: integer('messages').notNull().default(0),
    chunks: integer('chunks').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.userId, t.month] })],
);

export const bots = pgTable(
  'bots',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** Empty only for the default bot, until the first account gets it. */
    ownerId: uuid('owner_id').references(() => users.id),
    name: varchar('name', { length: 100 }).notNull().default('Asko Assistant'),
    systemPrompt: text('system_prompt')
      .notNull()
      .default(
        'তুমি একজন সহায়ক কাস্টমার সাপোর্ট অ্যাসিস্ট্যান্ট। দেওয়া তথ্যের বাইরে কোনো উত্তর দেবে না। কনটেক্সটে Image URL থাকলে Markdown ফরম্যাটে দেখাবে।',
      ),
    themeColor: varchar('theme_color', { length: 20 })
      .notNull()
      .default('#2563EB'),
    welcomeMessage: text('welcome_message')
      .notNull()
      .default('হ্যালো! আমি Asko। কীভাবে আপনাকে সাহায্য করতে পারি?'),
    /** Host names, such as shop.com. Empty means every website. */
    allowedSites: text('allowed_sites')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    createdAt: createdAt(),
  },
  (t) => [index('bots_owner_id_idx').on(t.ownerId)],
);

export const sources = pgTable(
  'sources',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    botId: uuid('bot_id')
      .notNull()
      .references(() => bots.id, { onDelete: 'cascade' }),
    fileName: varchar('file_name', { length: 255 }).notNull(),
    sourceType: varchar('source_type', { length: 50 })
      .$type<SourceType>()
      .notNull(),
    fileUrl: text('file_url'),
    /** Where the original file lives in storage. Never sent to clients. */
    storageKey: text('storage_key').notNull(),
    chunkCount: integer('chunk_count').notNull().default(0),
    status: varchar('status', { length: 50 })
      .$type<SourceStatus>()
      .notNull()
      .default('processing'),
    errorMessage: text('error_message'),
    createdAt: createdAt(),
  },
  (t) => [
    index('sources_bot_id_idx').on(t.botId),
    // Target of the composite foreign key on knowledge_chunks.
    unique('sources_id_bot_id_key').on(t.id, t.botId),
    check(
      'sources_status_check',
      sql`${t.status} in ('processing', 'ready', 'failed')`,
    ),
    check(
      'sources_source_type_check',
      sql`${t.sourceType} in ('pdf', 'docx', 'excel', 'csv', 'image', 'text', 'url')`,
    ),
  ],
);

export const knowledgeChunks = pgTable(
  'knowledge_chunks',
  {
    id: serial('id').primaryKey(),
    botId: uuid('bot_id').notNull(),
    sourceId: uuid('source_id').notNull(),
    content: text('content').notNull(),
    images: jsonb('images')
      .$type<ChunkImage[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    embedding: vector('embedding', {
      dimensions: EMBEDDING_DIMENSIONS,
    }).notNull(),
    embeddingModel: text('embedding_model').notNull(),
  },
  (t) => [
    // Both columns together: a chunk can never point at another bot's source.
    foreignKey({
      name: 'knowledge_chunks_source_fk',
      columns: [t.sourceId, t.botId],
      foreignColumns: [sources.id, sources.botId],
    }).onDelete('cascade'),
    index('knowledge_chunks_bot_id_idx').on(t.botId),
    index('knowledge_chunks_source_id_idx').on(t.sourceId),
    index('knowledge_chunks_embedding_idx').using(
      'hnsw',
      t.embedding.op('vector_cosine_ops'),
    ),
  ],
);
