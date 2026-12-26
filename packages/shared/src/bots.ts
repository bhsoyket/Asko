import { z } from 'zod';

/** Created by the database seed. The first account gets it. */
export const DEFAULT_BOT_ID = '00000000-0000-4000-8000-000000000001';

export const botIdSchema = z.uuid();

/** Voices of Gemini Live that a bot can speak with on calls. */
export const LIVE_VOICES = [
  'Kore',
  'Aoede',
  'Leda',
  'Zephyr',
  'Charon',
  'Orus',
  'Puck',
  'Fenrir',
] as const;
export type LiveVoice = (typeof LIVE_VOICES)[number];
export const LIVE_VOICE_LABELS: Record<LiveVoice, string> = {
  Kore: 'Kore (woman, firm)',
  Aoede: 'Aoede (woman, light)',
  Leda: 'Leda (woman, young)',
  Zephyr: 'Zephyr (woman, bright)',
  Charon: 'Charon (man, calm)',
  Orus: 'Orus (man, firm)',
  Puck: 'Puck (man, cheerful)',
  Fenrir: 'Fenrir (man, lively)',
};
const liveVoiceSchema = z.enum(LIVE_VOICES);

export const botSchema = z.object({
  id: botIdSchema,
  name: z.string(),
  systemPrompt: z.string(),
  themeColor: z.string(),
  welcomeMessage: z.string(),
  /** Websites that may show the chat. Empty means every website. */
  allowedSites: z.array(z.string()),
  /** Given to a customer who wants to talk to a person. Empty means none. */
  whatsapp: z.string(),
  /** The owner's server for order status and stock. Empty means none. */
  orderApiUrl: z.string(),
  /** Signs the requests to orderApiUrl. Only the owner sees it. */
  orderApiSecret: z.string(),
  voice: z.string(),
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

/** A website where the chat was used or tried. */
export const botSiteSchema = z.object({
  /** Empty for requests that named no website, such as from an app or a script. */
  host: z.string(),
  messages: z.int().nonnegative(),
  lastMessageAt: z.iso.datetime().nullable(),
  /** The last time the list of websites stopped it. */
  refusedAt: z.iso.datetime().nullable(),
});
export type BotSite = z.infer<typeof botSiteSchema>;

export const MAX_ALLOWED_SITES = 20;

/** "https://www.shop.com/about" and "shop.com" both become a host name. */
const siteSchema = z
  .string()
  .trim()
  .min(1)
  .max(253)
  .transform((site, ctx) => {
    try {
      const withScheme = /^[a-z][a-z\d+.-]*:\/\//i.test(site)
        ? site
        : `https://${site}`;
      const { hostname, protocol } = new URL(withScheme);
      if (/^https?:$/.test(protocol) && hostname.includes('.')) return hostname;
      if (hostname === 'localhost') return hostname;
    } catch {
      // Reported below.
    }
    ctx.addIssue({
      code: 'custom',
      message: `“${site}” is not a website address. Write it like shop.com.`,
    });
    return z.NEVER;
  });

export const allowedSitesSchema = z
  .array(siteSchema)
  .max(MAX_ALLOWED_SITES, `Add up to ${MAX_ALLOWED_SITES} websites.`)
  .transform((sites) => [...new Set(sites)]);

/** A page on `origin` may use the bot. Pages on subdomains of a listed site too. */
export function isAllowedSite(allowedSites: readonly string[], origin: string) {
  if (allowedSites.length === 0) return true;
  let host: string;
  try {
    host = new URL(origin).hostname;
  } catch {
    return false;
  }
  return allowedSites.some(
    (site) => host === site || host.endsWith(`.${site}`),
  );
}

const botSettingsSchema = z.strictObject({
  name: botNameSchema,
  systemPrompt: z.string().trim().min(1).max(10_000),
  // The widget puts this into CSS, so only a plain hex colour is accepted.
  themeColor: z.string().regex(/^#[0-9a-f]{6}$/i, 'Use a colour like #2563EB'),
  welcomeMessage: z.string().trim().min(1).max(500),
  allowedSites: allowedSitesSchema,
  whatsapp: z.union([
    z.literal(''),
    z
      .string()
      .trim()
      .transform((number) => number.replace(/[\s-]/g, ''))
      .pipe(
        z
          .string()
          .regex(
            /^\+?\d{8,15}$/,
            'Write the WhatsApp number with the country code, such as +8801712345678.',
          ),
      ),
  ]),
  orderApiUrl: z.union([
    z.literal(''),
    z.url({ protocol: /^https$/, error: 'Use an https:// address.' }).max(500),
  ]),
  voice: liveVoiceSchema,
});

export const updateBotSchema = botSettingsSchema
  .partial()
  .refine((body) => Object.keys(body).length > 0, 'Nothing to update');
export type UpdateBot = z.infer<typeof updateBotSchema>;

/**
 * Settings a visitor tries on one of the example bots on the home page. They go
 * with each chat or call and are never saved.
 */
export const botPreviewSchema = botSettingsSchema
  .pick({
    name: true,
    systemPrompt: true,
    themeColor: true,
    welcomeMessage: true,
    voice: true,
  })
  .partial();
export type BotPreview = z.infer<typeof botPreviewSchema>;

/** GET /api/demo-bots/:botId: what the settings of an example bot look like. */
export const demoBotSchema = z.object({
  id: z.string(),
  name: z.string(),
  systemPrompt: z.string(),
  themeColor: z.string(),
  welcomeMessage: z.string(),
  voice: z.string(),
  /** The files and links it knows. Visitors cannot change these. */
  sources: z.array(z.string()),
});
export type DemoBot = z.infer<typeof demoBotSchema>;
