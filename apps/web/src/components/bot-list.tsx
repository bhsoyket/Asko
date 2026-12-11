'use client';

import type { BotSummary } from '@asko/shared';
import { Plus } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useBots } from '@/lib/queries';
import { BotAvatar } from './bot-avatar';
import { NewBotDialog } from './new-bot-dialog';
import { TopBar } from './top-bar';
import { UsageSummary } from './usage-summary';
import { Loading, Problem } from './ui/page-state';

export function BotList({ email }: { email: string }) {
  const bots = useBots();
  const [adding, setAdding] = useState(false);

  return (
    <>
      <TopBar email={email} />
      {bots.data ? (
        <main className="mx-auto w-full max-w-5xl px-4 py-6 lg:px-6">
          <h1 className="mb-4 text-2xl font-semibold">Your bots</h1>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {bots.data.map((bot) => (
              <BotCard key={bot.id} bot={bot} />
            ))}
            <li>
              <button
                type="button"
                onClick={() => setAdding(true)}
                className="flex size-full min-h-32 items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 font-medium text-slate-700 transition-colors hover:border-blue-700 hover:text-blue-800"
              >
                <Plus className="size-5" aria-hidden />
                Add new bot
              </button>
            </li>
          </ul>
          <UsageSummary />
        </main>
      ) : bots.error ? (
        <Problem error={bots.error} retry={() => bots.refetch()} />
      ) : (
        <Loading />
      )}
      {adding && <NewBotDialog onClose={() => setAdding(false)} />}
    </>
  );
}

function BotCard({ bot }: { bot: BotSummary }) {
  return (
    <li>
      <Link
        href={`/bots/${bot.id}`}
        className="flex size-full min-h-32 flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 transition-colors hover:border-blue-700"
      >
        <span className="flex items-center gap-3">
          <BotAvatar bot={bot} />
          <span className="line-clamp-2 min-w-0 font-semibold break-words">
            {bot.name}
          </span>
        </span>
        <span className="text-sm text-slate-600">
          {bot.sourceCount === 0
            ? 'No sources yet'
            : `${bot.sourceCount} ${bot.sourceCount === 1 ? 'source' : 'sources'}`}
        </span>
      </Link>
    </li>
  );
}
