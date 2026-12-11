'use client';

import { newPasswordSchema } from '@asko/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useResetPassword } from '@/lib/queries';
import { useLinkToken } from '@/lib/use-link-token';
import { AuthCard } from './auth-card';
import { PasswordField } from './password-field';
import { Alert } from './ui/alert';
import { Button } from './ui/button';
import { linkClass } from './ui/link-class';

export function ResetPasswordForm() {
  const router = useRouter();
  const token = useLinkToken();
  const reset = useResetPassword();
  const [password, setPassword] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const valid = newPasswordSchema.safeParse(password).success;

  return (
    <AuthCard
      title="Choose a new password"
      onSubmit={() => {
        setSubmitted(true);
        if (!token || !valid) return;
        reset.mutate(
          { token, password },
          { onSuccess: () => router.replace('/') },
        );
      }}
    >
      <PasswordField
        isNew
        value={password}
        wrong={submitted && !valid}
        onChange={setPassword}
      />
      {token === '' && (
        <Alert>This link is not complete. Open it from the email again.</Alert>
      )}
      {reset.error && <Alert>{reset.error.message}</Alert>}
      <Button
        type="submit"
        variant="primary"
        disabled={!token || reset.isPending || reset.isSuccess}
      >
        Save and log in
      </Button>
      <p className="text-center text-sm">
        <Link href="/forgot-password" className={linkClass}>
          Send me a new link
        </Link>
      </p>
    </AuthCard>
  );
}
