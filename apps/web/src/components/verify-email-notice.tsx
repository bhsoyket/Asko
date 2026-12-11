'use client';

import { useMutation } from '@tanstack/react-query';
import { MailWarning } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/queries';
import { Button } from './ui/button';

/** On every page of the dashboard until the email is confirmed. */
export function VerifyEmailNotice() {
  const { data: user } = useSession();
  const resend = useMutation({ mutationFn: () => api.resendVerification() });
  if (!user || user.emailVerified) return null;

  return (
    <section
      aria-label="Confirm your email"
      className="mx-4 mb-2 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950 lg:mx-6"
    >
      <MailWarning className="size-5 shrink-0" aria-hidden />
      <div className="min-w-48 flex-1 break-words">
        <p>
          <strong className="font-semibold">Confirm your email.</strong> Open
          the link that we sent to {user.email}. Until then your bots do not
          answer, and you cannot add sources.
        </p>
        <p role="status">
          {resend.isSuccess && 'Sent again. Look in the spam folder too.'}
          {resend.error?.message}
        </p>
      </div>
      <Button disabled={resend.isPending} onClick={() => resend.mutate()}>
        Send again
      </Button>
    </section>
  );
}
