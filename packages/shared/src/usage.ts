import { z } from 'zod';

const countSchema = z.object({
  used: z.int().nonnegative(),
  limit: z.int().positive(),
});

/** What an account has used this month, with all its bots together. */
export const usageSchema = z.object({
  /** Questions to the bots, and voice recordings that the AI wrote down. */
  messages: countSchema,
  /** Pieces of knowledge that were read from sources. */
  chunks: countSchema,
  /** The first day of the next month, when both start at zero again. */
  renewsOn: z.iso.date(),
});
export type Usage = z.infer<typeof usageSchema>;
