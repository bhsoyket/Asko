import {
  randomBytes,
  scrypt,
  type ScryptOptions,
  timingSafeEqual,
} from 'node:crypto';

/** 32 MB and about 0.1 seconds for each guess, as OWASP recommends for scrypt. */
const COST = { N: 2 ** 15, r: 8, p: 3 };
const KEY_LENGTH = 32;

/** The settings are part of the result, so they can be raised later. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt, COST);
  const { N, r, p } = COST;
  return ['scrypt', N, r, p, salt.toString('hex'), key.toString('hex')].join(
    '$',
  );
}

/**
 * Without a stored hash it still does the work, so the time it takes does not
 * tell whether an account exists.
 */
export async function verifyPassword(
  password: string,
  stored: string | undefined,
): Promise<boolean> {
  if (!stored) {
    await hashPassword(password);
    return false;
  }
  const [, N, r, p, salt, key] = stored.split('$');
  const expected = Buffer.from(key!, 'hex');
  const actual = await derive(password, Buffer.from(salt!, 'hex'), {
    N: Number(N),
    r: Number(r),
    p: Number(p),
  });
  return timingSafeEqual(actual, expected);
}

function derive(
  password: string,
  salt: Buffer,
  { N, r, p }: typeof COST,
): Promise<Buffer> {
  const options: ScryptOptions = { N, r, p, maxmem: 256 * N * r };
  return new Promise((resolve, reject) => {
    // The same Bangla text can be typed as different characters.
    scrypt(
      password.normalize('NFC'),
      salt,
      KEY_LENGTH,
      options,
      (error, key) => (error ? reject(error) : resolve(key)),
    );
  });
}
