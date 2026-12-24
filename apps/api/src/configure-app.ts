import { StandardSchemaValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import { ENV, type Env } from './config/env.js';
import { WIDGET_PATH } from './widget/widget.controller.js';

/** Called by the widget, which runs on customers' own sites. */
const PUBLIC_PATHS = [
  /^\/asko-widget\.js$/,
  /^\/api\/bots\/[^/]+\/public$/,
  /^\/api\/(chat-stream|transcribe|leads|feedback|voice\/(session|search|tool|turn))$/,
  /^\/api\/images\//,
];

function isPublic(req: Request): boolean {
  return PUBLIC_PATHS.some((path) => path.test(req.path));
}

/** Shared by main.ts and the HTTP tests so both run the same setup. */
export function configureApp(app: NestExpressApplication): void {
  const env = app.get<Env>(ENV);
  const webOrigin = new URL(env.WEB_ORIGIN).origin;
  // Makes req.ip the visitor's address when there is a proxy in front.
  app.set('trust proxy', env.TRUST_PROXY_HOPS);
  app.setGlobalPrefix('api', { exclude: [WIDGET_PATH] });
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  app.enableCors(
    (
      req: Request,
      done: (
        error: Error | null,
        options: { origin: string | string[]; credentials: boolean },
      ) => void,
    ) => {
      const open = isPublic(req);
      done(null, { origin: open ? '*' : [webOrigin], credentials: !open });
    },
  );
  // The browser sends the login cookie from any page on the same domain, and some
  // requests without asking CORS first. So only our own dashboard may change things.
  app.use((req: Request, res: Response, next: NextFunction) => {
    const { origin } = req.headers;
    const changes = !['GET', 'HEAD', 'OPTIONS'].includes(req.method);
    if (changes && origin && origin !== webOrigin && !isPublic(req)) {
      res.status(403).json({
        statusCode: 403,
        message: 'This request did not come from the Asko dashboard.',
      });
      return;
    }
    next();
  });
  // Pasted text can be 200,000 characters, and Bangla takes 3 bytes for each.
  app.useBodyParser('json', { limit: '2mb' });
  app.enableShutdownHooks();
}
