import { z } from 'zod';

/** Created by the database seed. The first account gets it. */
export const DEFAULT_BOT_ID = '00000000-0000-4000-8000-000000000001';

export const botIdSchema = z.uuid();

export const botSchema = z.object({
  id: botIdSchema,
  name: z.string(),
  systemPrompt: z.string(),
  themeColor: z.string(),
  welcomeMessage: z.string(),
  createdAt: z.iso.datetime(),
});
export type Bot = z.infer<typeof botSchema>;

/** A bot in the list of the user's own bots. */
export const botSummarySchema = botSchema.extend({
  sourceCount: z.int().nonnegative(),
});
export type BotSummary = z.infer<typeof botSummarySchema>;

/** What the widget may see. Anyone can read this, so the system prompt stays out. */
export const publicBotSchema = botSchema.pick({
  id: true,
  name: true,
  themeColor: true,
  welcomeMessage: true,
});
export type PublicBot = z.infer<typeof publicBotSchema>;

const botNameSchema = z.string().trim().min(1).max(100);

export const createBotSchema = z.strictObject({ name: botNameSchema });
export type CreateBot = z.infer<typeof createBotSchema>;

export const updateBotSchema = z
  .strictObject({
    name: botNameSchema,
    systemPrompt: z.string().trim().min(1).max(10_000),
    // The widget puts this into CSS, so only a plain hex colour is accepted.
    themeColor: z
      .string()
      .regex(/^#[0-9a-f]{6}$/i, 'Use a colour like #2563EB'),
    welcomeMessage: z.string().trim().min(1).max(500),
  })
  .partial()
  .refine((body) => Object.keys(body).length > 0, 'Nothing to update');
export type UpdateBot = z.infer<typeof updateBotSchema>;
