'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { useLogOut } from '@/lib/queries';
import { Button } from './ui/button';
import { VerifyEmailNotice } from './verify-email-notice';

export function TopBar({
  email,
  children,
}: {
  email: string;
  children?: ReactNode;
}) {
  const logOut = useLogOut();
  return (
    <>
      <header className="flex items-center gap-3 px-4 pt-3 pb-2 lg:px-6">
        <Link href="/" className="text-xl font-semibold tracking-tight">
          Asko
        </Link>
        <div className="flex min-w-0 flex-1 items-center gap-2">{children}</div>
        <p className="hidden truncate text-sm text-slate-600 sm:block">
          {email}
        </p>
        <Button
          variant="ghost"
          disabled={logOut.isPending}
          onClick={() => logOut.mutate()}
        >
          Log out
        </Button>
      </header>
      <VerifyEmailNotice />
    </>
  );
}
