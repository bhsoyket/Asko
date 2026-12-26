import { z } from 'zod';
import { botIdSchema, botPreviewSchema } from './bots.js';
import { chatActionSchema } from './inbox.js';

/** POST /api/voice/session: starts a call with a bot. */
export const voiceSessionRequestSchema = z.strictObject({
  botId: botIdSchema,
  /** Settings to try on an example bot, for this call only. */
  preview: botPreviewSchema.optional(),
});
export type VoiceSessionRequest = z.infer<typeof voiceSessionRequestSchema>;

/**
 * The browser talks to Gemini Live itself, with a token that is good for one call.
 * The bot's rules are locked inside the token, so the browser cannot change them.
 */
export const voiceSessionSchema = z.object({
  /** For Gemini's `BidiGenerateContentConstrained` WebSocket. */
  liveToken: z.string(),
  model: z.string(),
  /** Lets the browser search the bot's documents during this call only. */
  callToken: z.string(),
  /** ISO time. Gemini ends the call then. */
  endsAt: z.string(),
});
export type VoiceSession = z.infer<typeof voiceSessionSchema>;

/** POST /api/voice/search: Gemini asked for the shop's documents. */
export const voiceSearchRequestSchema = z.strictObject({
  callToken: z.string().min(1).max(500),
  query: z.string().trim().min(1).max(500),
});
export type VoiceSearchRequest = z.infer<typeof voiceSearchRequestSchema>;

/** POST /api/voice/tool: any other tool that Gemini called during the call. */
export const voiceToolRequestSchema = z.strictObject({
  callToken: z.string().min(1).max(500),
  name: z.string().min(1).max(64),
  args: z.record(z.string(), z.unknown()).default({}),
});
export type VoiceToolRequest = z.input<typeof voiceToolRequestSchema>;

export const voiceToolResponseSchema = z.object({
  /** Goes back to Gemini as the function's result. */
  response: z.record(z.string(), z.unknown()),
  action: chatActionSchema.optional(),
  unanswered: z.boolean().optional(),
});
export type VoiceToolResponse = z.infer<typeof voiceToolResponseSchema>;

/** What the documents say, best match first. Empty when nothing came close. */
export const voiceSearchResponseSchema = z.object({
  results: z.array(z.string()),
});
export type VoiceSearchResponse = z.infer<typeof voiceSearchResponseSchema>;
