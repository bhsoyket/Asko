import { StandardSchemaValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Request } from 'express';
import { ENV, type Env } from './config/env.js';
import { WIDGET_PATH } from './widget/widget.controller.js';

/** Called by the widget, which runs on customers' own sites. */
const PUBLIC_PATHS = [
  /^\/asko-widget\.js$/,
  /^\/api\/bots\/[^/]+\/public$/,
  /^\/api\/(chat-stream|transcribe)$/,
  /^\/api\/images\//,
];

/** Shared by main.ts and the HTTP tests so both run the same setup. */
export function configureApp(app: NestExpressApplication): void {
  const env = app.get<Env>(ENV);
  app.setGlobalPrefix('api', { exclude: [WIDGET_PATH] });
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  app.enableCors(
    (
      req: Request,
      done: (
        error: Error | null,
        options: { origin: string | string[] },
      ) => void,
    ) => {
      const isPublic = PUBLIC_PATHS.some((path) => path.test(req.path));
      done(null, { origin: isPublic ? '*' : [env.WEB_ORIGIN] });
    },
  );
  // Pasted text can be 200,000 characters, and Bangla takes 3 bytes for each.
  app.useBodyParser('json', { limit: '2mb' });
  app.enableShutdownHooks();
}
