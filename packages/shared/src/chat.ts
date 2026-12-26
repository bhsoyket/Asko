import { z } from 'zod';
import { botIdSchema, botPreviewSchema } from './bots.js';
import { chatActionSchema, conversationIdSchema } from './inbox.js';

export const chatMessageSchema = z.strictObject({
  role: z.enum(['user', 'assistant']),
  content: z.string().trim().min(1).max(10_000),
});
export type ChatMessage = z.infer<typeof chatMessageSchema>;

export const chatRequestSchema = z
  .strictObject({
    botId: botIdSchema,
    /** Can be empty when there is an image. */
    message: z.string().trim().max(2_000),
    /** A photo of up to 1 MB as base64. See prepareChatImage. */
    image: z.base64().min(1).max(1_400_000).optional(),
    /** Earlier messages, oldest first. The server uses only the last few. */
    history: z.array(chatMessageSchema).max(100).default([]),
    /** Keeps the chat for the owner to read. Left out, nothing is kept. */
    conversationId: conversationIdSchema.optional(),
    /** Settings to try on an example bot, for this answer only. */
    preview: botPreviewSchema.optional(),
  })
  .refine((request) => request.message || request.image, {
    message: 'Write a message or add an image.',
    path: ['message'],
  });
export type ChatRequest = z.infer<typeof chatRequestSchema>;

/**
 * Server-sent events from POST /api/chat-stream. Every stream ends with `done`
 * or `error`. `busy` means a limit was reached, so trying again later can help.
 */
export const chatEventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('token'), text: z.string() }),
  /** Something to show under the answer, such as an order form. */
  z.object({ type: z.literal('action'), action: chatActionSchema }),
  /** The answer was kept, with this id for 👍 and 👎. */
  z.object({ type: z.literal('saved'), id: z.int() }),
  z.object({ type: z.literal('done') }),
  z.object({ type: z.literal('error'), code: z.enum(['busy', 'failed']) }),
]);
export type ChatEvent = z.infer<typeof chatEventSchema>;
