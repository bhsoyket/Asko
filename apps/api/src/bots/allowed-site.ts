import { type Bot, isAllowedSite } from '@asko/shared';
import { ForbiddenException } from '@nestjs/common';
import type { Env } from '../config/env.js';

/**
 * Browsers name the page that sends a request, and its scripts cannot change that. A
 * request without the name, which only comes from outside a browser, is refused when
 * the bot has a list. The dashboard's test chat and demo page are always allowed.
 */
export function assertAllowedSite(
  bot: Pick<Bot, 'allowedSites'>,
  origin: string | undefined,
  env: Pick<Env, 'WEB_ORIGIN'>,
): void {
  if (bot.allowedSites.length === 0) return;
  if (origin && origin === new URL(env.WEB_ORIGIN).origin) return;
  if (origin && isAllowedSite(bot.allowedSites, origin)) return;
  throw new ForbiddenException(
    'This website is not in the list of websites in Bot settings.',
  );
}
