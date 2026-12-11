'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { CurrentBot, useBots, useSession } from '@/lib/queries';
import { Alert } from './ui/alert';
import { Button } from './ui/button';
import { Workspace } from './workspace';

/** Shows the workspace to someone who is logged in, and the login page to others. */
export function Dashboard() {
  const router = useRouter();
  const session = useSession();
  const loggedOut = session.data === null;

  useEffect(() => {
    if (loggedOut) router.replace('/login');
  }, [loggedOut, router]);

  if (session.data) return <OwnBot key={session.data.id} user={session.data} />;
  if (session.error) {
    return <Problem error={session.error} retry={() => session.refetch()} />;
  }
  return <Loading />;
}

function OwnBot({ user }: { user: { email: string } }) {
  const bots = useBots();
  const bot = bots.data?.[0];
  if (bot) {
    return (
      <CurrentBot value={bot}>
        <Workspace email={user.email} />
      </CurrentBot>
    );
  }
  if (bots.isPending) return <Loading />;
  return (
    <Problem
      error={bots.error ?? new Error('This account has no bot.')}
      retry={() => bots.refetch()}
    />
  );
}

function Loading() {
  return <p className="p-6 text-slate-600">Loading…</p>;
}

function Problem({ error, retry }: { error: Error; retry: () => void }) {
  return (
    <main className="mx-auto max-w-md p-6">
      <Alert>
        {error.message}
        <Button className="mt-2 flex" onClick={retry}>
          Try again
        </Button>
      </Alert>
    </main>
  );
}
