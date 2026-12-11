import { z } from 'zod';
import { botIdSchema } from './bots.js';

export const transcribeRequestSchema = z.strictObject({
  botId: botIdSchema,
  /** A recording of up to 1 MB as base64. See recordSpeech. */
  audio: z.base64().min(1).max(1_400_000),
});
export type TranscribeRequest = z.infer<typeof transcribeRequestSchema>;

/** The text is empty when nobody spoke. */
export const transcribeResponseSchema = z.object({ text: z.string() });
