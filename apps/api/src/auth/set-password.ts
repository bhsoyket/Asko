// Run with `pnpm user:password you@example.com`. For when the reset by email does not work.
import { createInterface } from 'node:readline/promises';
import { loginSchema, newPasswordSchema } from '@asko/shared';
import { loadDatabaseEnv } from '../config/env.js';
import { createDb } from '../db/client.js';
import { AuthService } from './auth.service.js';

const email = loginSchema.shape.email.safeParse(process.argv[2]);
if (!email.success) {
  console.error('Usage: pnpm user:password you@example.com');
  process.exit(1);
}
const input = createInterface({ input: process.stdin, output: process.stdout });
const password = newPasswordSchema.safeParse(
  await input.question('New password: '),
);
input.close();
if (!password.success) {
  console.error(password.error.issues[0]?.message);
  process.exit(1);
}

const { DATABASE_URL, DATABASE_CA_CERT } = loadDatabaseEnv();
const db = createDb(DATABASE_URL, DATABASE_CA_CERT);
try {
  const found = await new AuthService(db).setPassword(
    email.data,
    password.data,
  );
  console.log(
    found
      ? 'The password is changed. Log in with the new one.'
      : 'There is no account with this email.',
  );
  if (!found) process.exitCode = 1;
} finally {
  await db.close();
}
