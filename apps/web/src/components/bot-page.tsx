'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { CurrentBot, useBots } from '@/lib/queries';
import { Loading, Problem } from './ui/page-state';
import { Workspace } from './workspace';

/** Goes to the list when there is no such bot, for example after deleting it. */
export function BotPage({ botId, email }: { botId: string; email: string }) {
  const router = useRouter();
  const bots = useBots();
  const bot = bots.data?.find(({ id }) => id === botId);
  const missing = bots.isSuccess && !bots.isFetching && !bot;

  useEffect(() => {
    if (missing) router.replace('/');
  }, [missing, router]);

  if (bot) {
    return (
      <CurrentBot value={bot}>
        <Workspace key={bot.id} email={email} />
      </CurrentBot>
    );
  }
  if (bots.error) {
    return <Problem error={bots.error} retry={() => bots.refetch()} />;
  }
  return <Loading />;
}
