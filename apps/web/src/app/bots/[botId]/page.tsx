'use client';

import { use } from 'react';
import { BotPage } from '@/components/bot-page';
import { LoggedIn } from '@/components/logged-in';

export default function Page({ params }: PageProps<'/bots/[botId]'>) {
  const { botId } = use(params);
  return (
    <LoggedIn>
      {(user) => <BotPage key={user.id} botId={botId} email={user.email} />}
    </LoggedIn>
  );
}
