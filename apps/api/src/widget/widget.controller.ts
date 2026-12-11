import { readFile } from 'node:fs/promises';
import {
  Controller,
  Get,
  Header,
  Inject,
  NotFoundException,
} from '@nestjs/common';
import { Public } from '../auth/auth.guard.js';
import { ENV, type Env } from '../config/env.js';

export const WIDGET_PATH = 'asko-widget.js';

/**
 * Serves the widget from the same address as the API, because the widget takes
 * the API's address from its own script tag.
 */
@Public()
@Controller()
export class WidgetController {
  constructor(@Inject(ENV) private readonly env: Env) {}

  @Get(WIDGET_PATH)
  @Header('Content-Type', 'text/javascript; charset=utf-8')
  // Short, so that customers' sites get a new version soon.
  @Header('Cache-Control', 'public, max-age=300')
  @Header('X-Content-Type-Options', 'nosniff')
  async get(): Promise<string> {
    try {
      return await readFile(this.env.WIDGET_FILE, 'utf8');
    } catch (cause) {
      throw new NotFoundException(
        'The widget is not built. Run `pnpm build:widget`.',
        { cause },
      );
    }
  }
}
