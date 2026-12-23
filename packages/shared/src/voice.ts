import { z } from 'zod';
import { botIdSchema } from './bots.js';

/** POST /api/voice/session: starts a call with a bot. */
export const voiceSessionRequestSchema = z.strictObject({ botId: botIdSchema });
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

/** What the documents say, best match first. Empty when nothing came close. */
export const voiceSearchResponseSchema = z.object({
  results: z.array(z.string()),
});
export type VoiceSearchResponse = z.infer<typeof voiceSearchResponseSchema>;
