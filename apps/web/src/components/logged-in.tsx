'use client';

import type { User } from '@asko/shared';
import { useRouter } from 'next/navigation';
import { type ReactNode, useEffect } from 'react';
import { useSession } from '@/lib/queries';
import { Loading, Problem } from './ui/page-state';

/** Shows the page to someone who is logged in, and the login page to others. */
export function LoggedIn({
  children,
}: {
  children: (user: User) => ReactNode;
}) {
  const router = useRouter();
  const session = useSession();
  const loggedOut = session.data === null;

  useEffect(() => {
    if (loggedOut) router.replace('/login');
  }, [loggedOut, router]);

  if (session.data) return children(session.data);
  if (session.error) {
    return <Problem error={session.error} retry={() => session.refetch()} />;
  }
  return <Loading />;
}
