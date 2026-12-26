import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';

/** Injection token for the validated environment. */
export const ENV = Symbol('ENV');

/** Relative paths in .env are relative to apps/api, wherever the process starts. */
const APP_ROOT = resolve(import.meta.dirname, '../..');

const databaseEnvSchema = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  /**
   * The authority that signed the database's certificate, for a database on another
   * computer. The default is Supabase's. Not used for localhost.
   */
  DATABASE_CA_CERT: z
    .string()
    .default('./certs/supabase-ca.crt')
    .transform((file) => resolve(APP_ROOT, file)),
});

export type DatabaseEnv = z.infer<typeof databaseEnvSchema>;

const envSchema = databaseEnvSchema
  .extend({
    GEMINI_API_KEY: z.string().trim().min(1),
    GEMINI_CHAT_MODEL: z.string().min(1).default('gemini-3.5-flash-lite'),
    GEMINI_EMBEDDING_MODEL: z.string().min(1).default('gemini-embedding-2'),
    /** For calls in the widget. It needs a model that supports the Live API. */
    GEMINI_LIVE_MODEL: z
      .string()
      .min(1)
      .default('gemini-3.1-flash-live-preview'),
    UPLOAD_DIR: z
      .string()
      .default('./uploads')
      .transform((dir) => resolve(APP_ROOT, dir)),
    /** The built widget, which customers' sites load from this API. */
    WIDGET_FILE: z
      .string()
      .default('../widget/dist/asko-widget.js')
      .transform((file) => resolve(APP_ROOT, file)),
    /**
     * Hosts that the website reader may open although they are not on the public
     * internet. Only for trying it on localhost: leave it empty on a real server.
     */
    CRAWL_ALLOWED_HOSTS: z
      .string()
      .default('')
      .transform((hosts) =>
        hosts
          .split(',')
          .map((host) => host.trim().toLowerCase())
          .filter(Boolean),
      ),
    /**
     * Cloudflare R2, for uploads on a real server. All four, or none: without them,
     * uploads go to UPLOAD_DIR on this computer's disk.
     */
    R2_ENDPOINT: z
      .union([z.literal(''), z.url({ protocol: /^https$/ })])
      .default(''),
    R2_BUCKET: z.string().trim().default(''),
    R2_ACCESS_KEY_ID: z.string().trim().default(''),
    R2_SECRET_ACCESS_KEY: z.string().trim().default(''),
    MAX_UPLOAD_MB: z.coerce.number().positive().default(20),
    /** For one account, with all its bots together. */
    MONTHLY_MESSAGES: z.coerce.number().int().positive().default(2_000),
    /** Pieces of knowledge. A product is about one, a page of text a few. */
    MONTHLY_CHUNKS: z.coerce.number().int().positive().default(10_000),
    MAX_BOTS: z.coerce.number().int().positive().default(20),
    /**
     * The example bots on the home page, separated by commas. Anyone may read their
     * settings, and try other settings on them for a chat that is not saved.
     */
    DEMO_BOT_IDS: z
      .string()
      .default(
        '00000000-0000-4000-8000-000000000001,34e16940-48b7-4055-b3c4-12a677a00908,193fc70e-ed7c-4820-9e8a-e810390d6238',
      )
      .transform((ids) =>
        ids
          .split(',')
          .map((id) => id.trim().toLowerCase())
          .filter(Boolean),
      ),
    /**
     * How many proxies stand in front of the API. Too low, and every visitor seems to
     * have the proxy's address and shares one limit. Too high, and a visitor can invent
     * an address.
     */
    TRUST_PROXY_HOPS: z.coerce.number().int().nonnegative().default(0),
    API_PORT: z.coerce.number().int().positive().default(4000),
    /**
     * 127.0.0.1: only this computer reaches the API. On a host such as Render, whose
     * proxy with HTTPS stands in front, 0.0.0.0.
     */
    API_HOST: z.string().trim().min(1).default('127.0.0.1'),
    /** Where visitors' browsers reach this API. Image links start with it. */
    API_PUBLIC_URL: z.url().default('http://localhost:4000'),
    WEB_ORIGIN: z.url().default('http://localhost:3000'),
    /**
     * false lets a new account use its bots before it confirms its email, for trying
     * Asko out. Anyone can then get a new monthly quota with an invented address.
     */
    REQUIRE_EMAIL_VERIFICATION: z.stringbool().default(true),
    /** Without it, emails are written to the log instead of being sent. */
    RESEND_API_KEY: z.string().trim().default(''),
    /** Resend sends only from a domain that was verified there. */
    MAIL_FROM: z.string().trim().min(1).default('Asko <onboarding@resend.dev>'),
  })
  // The log would hold links that open accounts, and nobody would get their email.
  .refine(
    (env) => env.RESEND_API_KEY || !env.API_PUBLIC_URL.startsWith('https:'),
    {
      message: 'Needed on a real server, to send emails.',
      path: ['RESEND_API_KEY'],
    },
  )
  .refine((env) => r2Parts(env).every(Boolean) || !r2Parts(env).some(Boolean), {
    message:
      'Give all of R2_ENDPOINT, R2_BUCKET, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY, or none.',
    path: ['R2_ENDPOINT'],
  })
  // A server's own disk is gone when it restarts or moves, and every file with it.
  .refine(
    (env) => env.R2_ENDPOINT || !env.API_PUBLIC_URL.startsWith('https:'),
    {
      message: 'Needed on a real server, to keep uploads.',
      path: ['R2_ENDPOINT'],
    },
  )
  .transform(
    ({
      R2_ENDPOINT,
      R2_BUCKET,
      R2_ACCESS_KEY_ID,
      R2_SECRET_ACCESS_KEY,
      ...env
    }) => ({
      ...env,
      R2: R2_ENDPOINT
        ? {
            endpoint: R2_ENDPOINT,
            bucket: R2_BUCKET,
            accessKeyId: R2_ACCESS_KEY_ID,
            secretAccessKey: R2_SECRET_ACCESS_KEY,
          }
        : undefined,
    }),
  );

function r2Parts(env: {
  R2_ENDPOINT: string;
  R2_BUCKET: string;
  R2_ACCESS_KEY_ID: string;
  R2_SECRET_ACCESS_KEY: string;
}) {
  return [
    env.R2_ENDPOINT,
    env.R2_BUCKET,
    env.R2_ACCESS_KEY_ID,
    env.R2_SECRET_ACCESS_KEY,
  ];
}

export type Env = z.infer<typeof envSchema>;

function parse<T extends z.ZodType>(
  schema: T,
  source: NodeJS.ProcessEnv,
): z.infer<T> {
  const result = schema.safeParse(source);
  if (!result.success) {
    throw new Error(
      `Invalid environment variables:\n${z.prettifyError(result.error)}`,
    );
  }
  return result.data;
}

export function parseEnv(source: NodeJS.ProcessEnv): Env {
  return parse(envSchema, source);
}

/** Reads apps/api/.env when present. Real environment variables win over it. */
function readEnvFile(): void {
  const file = resolve(APP_ROOT, '.env');
  if (existsSync(file)) process.loadEnvFile(file);
}

export function loadEnv(): Env {
  readEnvFile();
  return parseEnv(process.env);
}

/** For migrations, which must run without the rest of the configuration. */
export function loadDatabaseEnv(): DatabaseEnv {
  readEnvFile();
  return parse(databaseEnvSchema, process.env);
}
