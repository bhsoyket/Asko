import { z } from 'zod';

export const MIN_PASSWORD_LENGTH = 8;

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .pipe(z.email('Enter an email address, such as you@example.com.'));

/** The same for every login, so a wrong password never says which rule it breaks. */
export const loginSchema = z.strictObject({
  email: emailSchema,
  password: z.string().min(1).max(200),
});
export type Login = z.infer<typeof loginSchema>;

export const newPasswordSchema = z
  .string()
  .min(
    MIN_PASSWORD_LENGTH,
    `Use at least ${MIN_PASSWORD_LENGTH} characters for the password.`,
  )
  .max(200);

export const signUpSchema = z.strictObject({
  email: emailSchema,
  password: newPasswordSchema,
});
export type SignUp = z.infer<typeof signUpSchema>;

/** The secret part of a link in an email. */
const emailTokenSchema = z.string().regex(/^[\w-]{43}$/);

export const verifyEmailSchema = z.strictObject({ token: emailTokenSchema });
export type VerifyEmail = z.infer<typeof verifyEmailSchema>;

export const forgotPasswordSchema = z.strictObject({ email: emailSchema });
export type ForgotPassword = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z.strictObject({
  token: emailTokenSchema,
  password: newPasswordSchema,
});
export type ResetPassword = z.infer<typeof resetPasswordSchema>;

export const userSchema = z.object({
  id: z.uuid(),
  email: z.string(),
  /**
   * Until then the bots neither answer nor read sources. Always true when the server
   * does not require it.
   */
  emailVerified: z.boolean(),
});
export type User = z.infer<typeof userSchema>;

/** `user` is null when nobody is logged in. */
export const sessionSchema = z.object({ user: userSchema.nullable() });
export type Session = z.infer<typeof sessionSchema>;
