'use client';

import Link from 'next/link';
import { useVerifyEmail } from '@/lib/queries';
import { useLinkToken } from '@/lib/use-link-token';
import { AuthCard } from './auth-card';
import { Alert } from './ui/alert';
import { Button, buttonClass } from './ui/button';

/** Has a button, because some mail programs open every link to check it. */
export function VerifyEmailForm() {
  const token = useLinkToken();
  const verify = useVerifyEmail();

  if (verify.isSuccess) {
    return (
      <AuthCard title="Your email is confirmed" onSubmit={() => {}}>
        <p role="status" className="text-slate-700">
          Your bots can answer now, and you can add sources.
        </p>
        <Link href="/" className={buttonClass('primary')}>
          Go to your bots
        </Link>
      </AuthCard>
    );
  }
  return (
    <AuthCard
      title="Confirm your email"
      onSubmit={() => token && verify.mutate(token)}
    >
      {token === '' && (
        <Alert>This link is not complete. Open it from the email again.</Alert>
      )}
      {verify.error && <Alert>{verify.error.message}</Alert>}
      {verify.error ? (
        <Link href="/" className={buttonClass()}>
          Go to Asko
        </Link>
      ) : (
        <Button
          type="submit"
          variant="primary"
          disabled={!token || verify.isPending}
        >
          Confirm my email
        </Button>
      )}
    </AuthCard>
  );
}
