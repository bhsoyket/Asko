import { z } from 'zod';
import { botIdSchema } from './bots.js';

/** Chosen by the widget: a random UUID that only the visitor knows. */
export const conversationIdSchema = z.uuid();

export const messageChannelSchema = z.enum(['text', 'call']);
export type MessageChannel = z.infer<typeof messageChannelSchema>;

export const leadKindSchema = z.enum(['order', 'booking', 'contact']);
export type LeadKind = z.infer<typeof leadKindSchema>;

export const leadStatusSchema = z.enum([
  'new',
  'in_progress',
  'done',
  'cancelled',
]);
export type LeadStatus = z.infer<typeof leadStatusSchema>;

/** What the bot asks the widget to show under its answer. */
export const chatActionSchema = z.discriminatedUnion('kind', [
  /** A form for name, phone and address, with the product filled in. */
  z.object({
    kind: z.literal('order'),
    product: z.string(),
    quantity: z.int().positive().optional(),
    /** Size, colour or other choice. */
    details: z.string().optional(),
  }),
  /** A form for name, phone and a day: a doctor, a table, a room, a service. */
  z.object({
    kind: z.literal('booking'),
    item: z.string(),
    /** YYYY-MM-DD, when the customer said a day. */
    date: z.string().optional(),
    details: z.string().optional(),
  }),
  /** A form to leave a phone number, for a person to call back. */
  z.object({ kind: z.literal('contact') }),
  /** A button that opens a chat with the shop on WhatsApp. */
  z.object({ kind: z.literal('whatsapp'), number: z.string() }),
]);
export type ChatAction = z.infer<typeof chatActionSchema>;

const nameSchema = z.string().trim().min(1, 'Write your name.').max(100);
const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+?[\d\s-]{6,25}$/, 'Write a phone number, such as 01712345678.');
const emailSchema = z.union([
  z.literal(''),
  z.email('Write an email address, or leave it empty.').max(254),
]);
const noteSchema = z.string().trim().max(1_000).default('');
const detailsSchema = z.string().trim().max(200).default('');

/** Each kind counts on its own, so its codes tell what they are for. */
const CODE_PREFIXES = {
  order: 'OR',
  booking: 'BK',
  contact: 'CB',
} as const satisfies Record<LeadKind, string>;

/** What the customer is told after sending a form, such as BK-1001. */
export const leadCode = (kind: LeadKind, number: number) =>
  `${CODE_PREFIXES[kind]}-${number}`;

/** The kind and number in a code such as "BK-1001", "bk 1001" or "BK1001". */
export function parseLeadCode(
  code: string,
): { kind: LeadKind; number: number } | undefined {
  const match = /^\s*([a-z]{2})\s*-?\s*(\d{4,9})\s*$/i.exec(code);
  const kind = leadKindSchema.options.find(
    (k) => CODE_PREFIXES[k] === match?.[1]?.toUpperCase(),
  );
  return kind && match ? { kind, number: Number(match[2]) } : undefined;
}

/** POST /api/leads, from the forms in the widget. */
export const createLeadSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('order'),
    botId: botIdSchema,
    conversationId: conversationIdSchema.optional(),
    name: nameSchema,
    phone: phoneSchema,
    email: emailSchema.default(''),
    address: z.string().trim().min(5, 'Write the delivery address.').max(500),
    product: z.string().trim().min(1, 'Write what you want.').max(200),
    quantity: z.int().min(1).max(999).default(1),
    details: detailsSchema,
    note: noteSchema,
  }),
  z.strictObject({
    kind: z.literal('booking'),
    botId: botIdSchema,
    conversationId: conversationIdSchema.optional(),
    name: nameSchema,
    phone: phoneSchema,
    email: emailSchema.default(''),
    item: z.string().trim().min(1, 'Write what to book.').max(200),
    date: z.iso.date('Pick a day.'),
    details: detailsSchema,
    note: noteSchema,
  }),
  z.strictObject({
    kind: z.literal('contact'),
    botId: botIdSchema,
    conversationId: conversationIdSchema.optional(),
    name: nameSchema,
    phone: phoneSchema,
    email: emailSchema.default(''),
    note: noteSchema,
  }),
]);
export type CreateLead = z.input<typeof createLeadSchema>;

export const createLeadResponseSchema = z.object({
  ok: z.literal(true),
  /** Such as OR-1001 or BK-1001. */
  code: z.string(),
});
export type CreateLeadResponse = z.infer<typeof createLeadResponseSchema>;

/** POST /api/feedback: 👍 is 1, 👎 is -1, and 0 takes it back. */
export const feedbackRequestSchema = z.strictObject({
  conversationId: conversationIdSchema,
  messageId: z.int().positive(),
  value: z.union([z.literal(1), z.literal(-1), z.literal(0)]),
});
export type FeedbackRequest = z.infer<typeof feedbackRequestSchema>;

/** POST /api/voice/turn: one turn of a call, kept with the chat. */
export const callTurnSchema = z.strictObject({
  callToken: z.string().min(1).max(500),
  conversationId: conversationIdSchema,
  role: z.enum(['user', 'assistant']),
  content: z.string().trim().min(1).max(10_000),
  unanswered: z.boolean().default(false),
});
export type CallTurn = z.input<typeof callTurnSchema>;

// The dashboard

export const conversationSummarySchema = z.object({
  id: conversationIdSchema,
  site: z.string(),
  test: z.boolean(),
  messageCount: z.int().nonnegative(),
  startedAt: z.iso.datetime(),
  lastMessageAt: z.iso.datetime(),
  /** The visitor's first message. */
  preview: z.string(),
  hasCall: z.boolean(),
  unanswered: z.int().nonnegative(),
  disliked: z.int().nonnegative(),
});
export type ConversationSummary = z.infer<typeof conversationSummarySchema>;

export const conversationFilterSchema = z
  .enum(['all', 'unanswered', 'disliked', 'calls'])
  .default('all');
export type ConversationFilter = z.infer<typeof conversationFilterSchema>;

export const conversationPageSchema = z.object({
  conversations: z.array(conversationSummarySchema),
  /** Pass it as `before` for the next page. Null on the last page. */
  next: z.string().nullable(),
});
export type ConversationPage = z.infer<typeof conversationPageSchema>;

export const storedMessageSchema = z.object({
  id: z.int(),
  role: z.enum(['user', 'assistant']),
  content: z.string(),
  channel: messageChannelSchema,
  hasPhoto: z.boolean(),
  unanswered: z.boolean(),
  feedback: z.union([z.literal(1), z.literal(-1)]).nullable(),
  createdAt: z.iso.datetime(),
});
export type StoredMessage = z.infer<typeof storedMessageSchema>;

export const leadSchema = z.object({
  id: z.uuid(),
  kind: leadKindSchema,
  /** Such as OR-1001 or BK-1001. */
  code: z.string(),
  status: leadStatusSchema,
  name: z.string(),
  phone: z.string(),
  email: z.string(),
  address: z.string(),
  product: z.string(),
  quantity: z.int().nullable(),
  details: z.string(),
  date: z.string(),
  note: z.string(),
  conversationId: conversationIdSchema.nullable(),
  createdAt: z.iso.datetime(),
});
export type Lead = z.infer<typeof leadSchema>;

export const updateLeadSchema = z.strictObject({ status: leadStatusSchema });
export type UpdateLead = z.infer<typeof updateLeadSchema>;

export const INSIGHT_DAYS = 30;

export const insightsSchema = z.object({
  conversations: z.int(),
  questions: z.int(),
  calls: z.int(),
  unanswered: z.int(),
  liked: z.int(),
  disliked: z.int(),
  orders: z.int(),
  bookings: z.int(),
  contacts: z.int(),
  /** One entry for each of the last INSIGHT_DAYS days, oldest first. */
  daily: z.array(
    z.object({ date: z.string(), questions: z.int(), unanswered: z.int() }),
  ),
  /** Questions in each hour of the day, Bangladesh time, 0 to 23. */
  hours: z.array(z.int()).length(24),
  /** The latest questions that the documents could not answer. */
  unansweredQuestions: z.array(
    z.object({
      conversationId: conversationIdSchema,
      question: z.string(),
      createdAt: z.iso.datetime(),
    }),
  ),
});
export type Insights = z.infer<typeof insightsSchema>;
