import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AuthService } from '../src/auth/auth.service.js';
import { eq } from 'drizzle-orm';
import type { Db } from '../src/db/client.js';
import { DB } from '../src/db/db.module.js';
import { bots, users } from '../src/db/schema.js';

export const origin = 'http://web.test';

/** Bots first, because they point at their owner. Sources and sessions follow. */
export async function clearDatabase(db: Db): Promise<void> {
  await db.delete(bots);
  await db.delete(users);
}

/**
 * Creates an account with a confirmed email and returns an HTTP client that is logged in. The first account
 * owns the default bot, when that has been seeded.
 */
export async function logIn(app: INestApplication, email = 'owner@shop.test') {
  const auth = app.get(AuthService);
  const user = await auth.signUp(email, 'a good password');
  await app
    .get<Db>(DB)
    .update(users)
    .set({ emailVerifiedAt: new Date() })
    .where(eq(users.id, user!.id));
  const { token } = await auth.startSession(user!.id);
  return request
    .agent(app.getHttpServer())
    .set('Cookie', `asko_session=${token}`);
}
