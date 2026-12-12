'use client';

import { type BotSite, isAllowedSite, MAX_ALLOWED_SITES } from '@asko/shared';
import { Plus } from 'lucide-react';
import { useBotSites, useCurrentBot, useUpdateBot } from '@/lib/queries';
import { Alert } from './ui/alert';
import { Button } from './ui/button';

const ago = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
const UNITS = [
  ['year', 365 * 24 * 60],
  ['month', 30 * 24 * 60],
  ['day', 24 * 60],
  ['hour', 60],
  ['minute', 1],
] as const;

function timeAgo(date: string): string {
  const minutes = (Date.now() - new Date(date).getTime()) / 60_000;
  for (const [unit, size] of UNITS) {
    if (minutes >= size) return ago.format(-Math.floor(minutes / size), unit);
  }
  return 'just now';
}

/** Where visitors used this bot. The owner's own test chat is not counted. */
export function BotSites() {
  const bot = useCurrentBot();
  const sites = useBotSites();
  const update = useUpdateBot();
  const full = bot.allowedSites.length >= MAX_ALLOWED_SITES;

  return (
    <section
      aria-labelledby="sites-title"
      className="border-t border-slate-200 pt-4"
    >
      <h2 id="sites-title" className="font-semibold">
        Where your chat is used
      </h2>
      <p className="mb-3 text-slate-600">
        Websites that sent messages to this bot, and websites that the list in
        Bot settings stopped. Your own test chat is not counted.
      </p>
      {sites.error && <Alert>{sites.error.message}</Alert>}
      {sites.data?.length === 0 && (
        <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
          No website has used this bot yet.
        </p>
      )}
      {update.error && <Alert>{update.error.message}</Alert>}
      <ul className="flex flex-col gap-2">
        {sites.data?.map((site) => (
          <SiteRow
            key={site.host}
            site={site}
            allowedSites={bot.allowedSites}
            canAdd={!full && !update.isPending}
            onAdd={() =>
              update.mutate({ allowedSites: [...bot.allowedSites, site.host] })
            }
          />
        ))}
      </ul>
      {bot.allowedSites.length === 0 && Boolean(sites.data?.length) && (
        <p className="mt-2 text-sm text-slate-600">
          The chat works on every website now. Adding the first one to the list
          turns the list on, and then the chat works only on the websites in it.
        </p>
      )}
    </section>
  );
}

function SiteRow({
  site,
  allowedSites,
  canAdd,
  onAdd,
}: {
  site: BotSite;
  allowedSites: readonly string[];
  canAdd: boolean;
  onAdd: () => void;
}) {
  const listed =
    site.host !== '' &&
    allowedSites.length > 0 &&
    isAllowedSite(allowedSites, `https://${site.host}`);
  const blockedLast =
    site.refusedAt !== null &&
    (site.lastMessageAt === null || site.refusedAt > site.lastMessageAt);

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-slate-200 p-3">
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium" title={site.host}>
          {site.host || 'Without a website'}
        </p>
        <p className="text-sm text-slate-600">
          {site.host === '' && 'From an app or a script, not a web page. '}
          {site.messages > 0 &&
            `${site.messages} ${site.messages === 1 ? 'message' : 'messages'}, the last ${timeAgo(site.lastMessageAt!)}. `}
          {site.refusedAt && (
            <span className={blockedLast ? 'text-red-800' : undefined}>
              Stopped by your list {timeAgo(site.refusedAt)}.
            </span>
          )}
        </p>
      </div>
      {listed ? (
        <span className="text-sm font-medium text-green-800">In your list</span>
      ) : (
        site.host !== '' && (
          <Button disabled={!canAdd} onClick={onAdd}>
            <Plus className="size-4" aria-hidden />
            Add to the list
          </Button>
        )
      )}
    </li>
  );
}
