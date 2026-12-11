import { createHash, randomBytes } from 'node:crypto';
import { DEFAULT_BOT_ID, type User } from '@asko/shared';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gt, isNull, lt, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { bots, emailTokens, sessions, users } from '../db/schema.js';
import { hashPassword, verifyPassword } from './password.js';

const DAY = 24 * 60 * 60 * 1000;
const SESSION_DAYS = 30;

const LINK_LIFETIME = { verify: 3 * DAY, reset: DAY / 24 } as const;
type Purpose = keyof typeof LINK_LIFETIME;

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
        .returning();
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
      return toUser(user);
    });
  }

  async logIn(email: string, password: string): Promise<User | undefined> {
    const [row] = await this.db
      .select()
      .from(users)
      .where(eq(users.email, email));
    const correct = await verifyPassword(password, row?.passwordHash);
    return row && correct ? toUser(row) : undefined;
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
      .select({ user: users, expiresAt: sessions.expiresAt })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(
        and(
          eq(sessions.tokenHash, tokenHash),
          gt(sessions.expiresAt, new Date()),
        ),
      );
    if (!row) return undefined;
    const user = toUser(row.user);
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

  async findByEmail(email: string): Promise<User | undefined> {
    const [row] = await this.db
      .select()
      .from(users)
      .where(eq(users.email, email));
    return row && toUser(row);
  }

  /** Returns the secret for a link in an email. */
  async createEmailToken(userId: string, purpose: Purpose): Promise<string> {
    await this.db
      .delete(emailTokens)
      .where(lt(emailTokens.expiresAt, new Date()));
    const token = randomBytes(32).toString('base64url');
    await this.db.insert(emailTokens).values({
      tokenHash: hashToken(token),
      userId,
      purpose,
      expiresAt: new Date(Date.now() + LINK_LIFETIME[purpose]),
    });
    return token;
  }

  /** Returns false when the link is too old or was used already. */
  async verifyEmail(token: string): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const userId = await useToken(tx, token, 'verify');
      if (!userId) return false;
      await tx
        .update(users)
        .set({ emailVerifiedAt: new Date() })
        .where(eq(users.id, userId));
      return true;
    });
  }

  /** Logs the user out everywhere. Returns nothing when the link does not work. */
  async resetPassword(
    token: string,
    password: string,
  ): Promise<User | undefined> {
    // Hashing is slow on purpose, so it must not run for an invented link.
    const open = await this.db.$count(emailTokens, isOpen(token, 'reset'));
    if (open === 0) return undefined;
    const passwordHash = await hashPassword(password);
    return this.db.transaction(async (tx) => {
      const userId = await useToken(tx, token, 'reset');
      if (!userId) return undefined;
      const [user] = await tx
        .update(users)
        // The link came by email, so the address is the user's own.
        .set({
          passwordHash,
          emailVerifiedAt: sql`coalesce(${users.emailVerifiedAt}, now())`,
        })
        .where(eq(users.id, userId))
        .returning();
      await tx.delete(sessions).where(eq(sessions.userId, userId));
      await tx.delete(emailTokens).where(eq(emailTokens.userId, userId));
      return user && toUser(user);
    });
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
      // A reset link that is still open could change it again.
      await tx.delete(emailTokens).where(eq(emailTokens.userId, user.id));
      return true;
    });
  }
}

function toUser(row: typeof users.$inferSelect): User {
  return {
    id: row.id,
    email: row.email,
    emailVerified: row.emailVerifiedAt !== null,
  };
}

function isOpen(token: string, purpose: Purpose) {
  return and(
    eq(emailTokens.tokenHash, hashToken(token)),
    eq(emailTokens.purpose, purpose),
    gt(emailTokens.expiresAt, new Date()),
  );
}

/** Deletes the token, so that of two requests with one link only one succeeds. */
async function useToken(
  tx: Pick<Db, 'delete'>,
  token: string,
  purpose: Purpose,
): Promise<string | undefined> {
  const [row] = await tx
    .delete(emailTokens)
    .where(isOpen(token, purpose))
    .returning({ userId: emailTokens.userId });
  return row?.userId;
}

function newExpiry(): Date {
  return new Date(Date.now() + SESSION_DAYS * DAY);
}

/** Only the hash is stored, so a leaked database does not let anyone in. */
function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
