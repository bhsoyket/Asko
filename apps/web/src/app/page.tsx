'use client';

import { BotList } from '@/components/bot-list';
import { LoggedIn } from '@/components/logged-in';

export default function Home() {
  return (
    <LoggedIn>
      {(user) => <BotList key={user.id} email={user.email} />}
    </LoggedIn>
  );
}
