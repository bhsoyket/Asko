import { createHash, randomBytes } from 'node:crypto';
import { DEFAULT_BOT_ID, type User } from '@asko/shared';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gt, isNull, lt } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { bots, sessions, users } from '../db/schema.js';
import { hashPassword, verifyPassword } from './password.js';

const DAY = 24 * 60 * 60 * 1000;
const SESSION_DAYS = 30;

export interface NewSession {
  token: string;
  expiresAt: Date;
}

@Injectable()
export class AuthService {
  constructor(@Inject(DB) private readonly db: Db) {}

  /** Every new user gets a bot. Returns nothing when the email is taken. */
  async signUp(email: string, password: string): Promise<User | undefined> {
    const passwordHash = await hashPassword(password);
    return this.db.transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values({ email, passwordHash })
        .onConflictDoNothing()
        .returning({ id: users.id, email: users.email });
      if (!user) return undefined;

      // The bot from before there were accounts goes to the first one.
      const claimed = await tx
        .update(bots)
        .set({ ownerId: user.id })
        .where(and(eq(bots.id, DEFAULT_BOT_ID), isNull(bots.ownerId)))
        .returning({ id: bots.id });
      if (claimed.length === 0) {
        await tx.insert(bots).values({ ownerId: user.id });
      }
      return user;
    });
  }

  async logIn(email: string, password: string): Promise<User | undefined> {
    const [row] = await this.db
      .select()
      .from(users)
      .where(eq(users.email, email));
    const correct = await verifyPassword(password, row?.passwordHash);
    return row && correct ? { id: row.id, email: row.email } : undefined;
  }

  async startSession(userId: string): Promise<NewSession> {
    await this.db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
    const token = randomBytes(32).toString('base64url');
    const expiresAt = newExpiry();
    await this.db
      .insert(sessions)
      .values({ tokenHash: hashToken(token), userId, expiresAt });
    return { token, expiresAt };
  }

  /** `renewed` is set when the cookie has to live longer too. */
  async findSession(
    token: string,
  ): Promise<{ user: User; renewed?: NewSession } | undefined> {
    const tokenHash = hashToken(token);
    const [row] = await this.db
      .select({
        id: users.id,
        email: users.email,
        expiresAt: sessions.expiresAt,
      })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(
        and(
          eq(sessions.tokenHash, tokenHash),
          gt(sessions.expiresAt, new Date()),
        ),
      );
    if (!row) return undefined;
    const user = { id: row.id, email: row.email };
    // Someone who keeps using Asko stays logged in.
    const left = row.expiresAt.getTime() - Date.now();
    if (left > (SESSION_DAYS / 2) * DAY) return { user };
    const expiresAt = newExpiry();
    await this.db
      .update(sessions)
      .set({ expiresAt })
      .where(eq(sessions.tokenHash, tokenHash));
    return { user, renewed: { token, expiresAt } };
  }

  async endSession(token: string): Promise<void> {
    await this.db
      .delete(sessions)
      .where(eq(sessions.tokenHash, hashToken(token)));
  }

  async ownsBot(userId: string, botId: string): Promise<boolean> {
    const rows = await this.db
      .select({ id: bots.id })
      .from(bots)
      .where(and(eq(bots.id, botId), eq(bots.ownerId, userId)));
    return rows.length > 0;
  }

  /** Also logs the user out everywhere. Returns false when there is no such user. */
  async setPassword(email: string, password: string): Promise<boolean> {
    const passwordHash = await hashPassword(password);
    return this.db.transaction(async (tx) => {
      const [user] = await tx
        .update(users)
        .set({ passwordHash })
        .where(eq(users.email, email))
        .returning({ id: users.id });
      if (!user) return false;
      await tx.delete(sessions).where(eq(sessions.userId, user.id));
      return true;
    });
  }
}

function newExpiry(): Date {
  return new Date(Date.now() + SESSION_DAYS * DAY);
}

/** Only the hash is stored, so a leaked database does not let anyone in. */
function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
