import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';

/** Injection token for the validated environment. */
export const ENV = Symbol('ENV');

/** Relative paths in .env are relative to apps/api, wherever the process starts. */
const APP_ROOT = resolve(import.meta.dirname, '../..');

const databaseEnvSchema = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
});

const envSchema = databaseEnvSchema.extend({
  GEMINI_API_KEY: z.string().trim().min(1),
  GEMINI_CHAT_MODEL: z.string().min(1).default('gemini-3.5-flash-lite'),
  GEMINI_EMBEDDING_MODEL: z.string().min(1).default('gemini-embedding-2'),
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
  MAX_UPLOAD_MB: z.coerce.number().positive().default(20),
  API_PORT: z.coerce.number().int().positive().default(4000),
  /** Where visitors' browsers reach this API. Image links start with it. */
  API_PUBLIC_URL: z.url().default('http://localhost:4000'),
  WEB_ORIGIN: z.url().default('http://localhost:3000'),
});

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
export function loadDatabaseUrl(): string {
  readEnvFile();
  return parse(databaseEnvSchema, process.env).DATABASE_URL;
}
