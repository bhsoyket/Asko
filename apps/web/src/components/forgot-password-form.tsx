'use client';

import { forgotPasswordSchema } from '@asko/shared';
import { useMutation } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { api } from '@/lib/api';
import { AuthCard } from './auth-card';
import { EmailField } from './email-field';
import { Alert } from './ui/alert';
import { Button } from './ui/button';
import { linkClass } from './ui/link-class';

export function ForgotPasswordForm() {
  const ask = useMutation({
    mutationFn: (email: string) => api.forgotPassword(email),
  });
  const [email, setEmail] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const parsed = forgotPasswordSchema.safeParse({ email });

  return (
    <AuthCard
      title="Reset your password"
      onSubmit={() => {
        setSubmitted(true);
        if (parsed.success) ask.mutate(parsed.data.email);
      }}
    >
      {ask.isSuccess ? (
        <div role="status" className="flex flex-col gap-2 text-slate-700">
          <p className="break-words">
            If there is an account for {ask.variables}, an email with a link is
            on its way.
          </p>
          <p>The link works for 1 hour. Look in the spam folder too.</p>
        </div>
      ) : (
        <>
          <p className="text-slate-700">
            We send a link to your email. With it you can choose a new password.
          </p>
          <EmailField
            value={email}
            wrong={submitted && !parsed.success}
            onChange={setEmail}
          />
          {ask.error && <Alert>{ask.error.message}</Alert>}
          <Button type="submit" variant="primary" disabled={ask.isPending}>
            Send the link
          </Button>
        </>
      )}
      <p className="text-center text-sm">
        <Link href="/login" className={linkClass}>
          Back to log in
        </Link>
      </p>
    </AuthCard>
  );
}
