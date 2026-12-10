import { z } from 'zod';
import { botIdSchema } from './bots.js';

export const chatMessageSchema = z.strictObject({
  role: z.enum(['user', 'assistant']),
  content: z.string().trim().min(1).max(10_000),
});
export type ChatMessage = z.infer<typeof chatMessageSchema>;

export const chatRequestSchema = z.strictObject({
  botId: botIdSchema,
  message: z.string().trim().min(1).max(2_000),
  /** Earlier messages, oldest first. The server uses only the last few. */
  history: z.array(chatMessageSchema).max(100).default([]),
});
export type ChatRequest = z.infer<typeof chatRequestSchema>;

/**
 * Server-sent events from POST /api/chat-stream. Every stream ends with `done`
 * or `error`. `busy` means trying again in a minute can help.
 */
export const chatEventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('token'), text: z.string() }),
  z.object({ type: z.literal('done') }),
  z.object({ type: z.literal('error'), code: z.enum(['busy', 'failed']) }),
]);
export type ChatEvent = z.infer<typeof chatEventSchema>;
