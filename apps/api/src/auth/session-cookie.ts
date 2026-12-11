import type { Request, Response } from 'express';
import type { Env } from '../config/env.js';

const NAME = 'asko_session';

export function readSessionToken(req: Request): string | undefined {
  for (const pair of req.headers.cookie?.split(';') ?? []) {
    const [name, value] = pair.trim().split('=');
    if (name === NAME && value) return value;
  }
  return undefined;
}

export function setSessionCookie(
  res: Response,
  env: Env,
  session: { token: string; expiresAt: Date },
): void {
  res.cookie(NAME, session.token, {
    ...options(env),
    expires: session.expiresAt,
  });
}

export function clearSessionCookie(res: Response, env: Env): void {
  res.clearCookie(NAME, options(env));
}

/**
 * Scripts cannot read it, and other websites cannot send it along. The dashboard and
 * the API therefore need addresses on the same domain, such as app. and api.asko.com.
 */
function options(env: Env) {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.API_PUBLIC_URL.startsWith('https:'),
    path: '/',
  } as const;
}
