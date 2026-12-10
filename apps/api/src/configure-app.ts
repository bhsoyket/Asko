import {
  type INestApplication,
  StandardSchemaValidationPipe,
} from '@nestjs/common';
import type { Request } from 'express';
import { ENV, type Env } from './config/env.js';

/** Called by the widget, which runs on customers' own sites. */
const PUBLIC_PATHS = [/^\/api\/bots\/[^/]+\/public$/];

/** Shared by main.ts and the HTTP tests so both run the same setup. */
export function configureApp(app: INestApplication): void {
  const env = app.get<Env>(ENV);
  app.setGlobalPrefix('api');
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
  app.enableShutdownHooks();
}
