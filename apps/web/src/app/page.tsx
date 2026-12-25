'use client';

import { BotList } from '@/components/bot-list';
import { Landing } from '@/components/landing';
import { Loading, Problem } from '@/components/ui/page-state';
import { useSession } from '@/lib/queries';

/** Your bots when logged in, the landing page with the example bots otherwise. */
export default function Home() {
  const session = useSession();
  if (session.data) {
    return <BotList key={session.data.id} email={session.data.email} />;
  }
  if (session.data === null) return <Landing />;
  if (session.error) {
    return <Problem error={session.error} retry={() => session.refetch()} />;
  }
  return <Loading />;
}
