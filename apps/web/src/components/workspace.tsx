'use client';

import { ChevronLeft } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useCurrentBot } from '@/lib/queries';
import { DeleteBot } from './delete-bot';
import { EmbedCode } from './embed-code';
import { Playground } from './playground/playground';
import { SettingsForm } from './settings-form';
import { SourcesPanel } from './sources/sources-panel';
import { TopBar } from './top-bar';

const tabs = [
  { id: 'sources', label: 'Sources' },
  { id: 'settings', label: 'Bot settings' },
  { id: 'embed', label: 'Embed code' },
] as const;
type TabId = (typeof tabs)[number]['id'];

export function Workspace({ email }: { email: string }) {
  const bot = useCurrentBot();
  const [tab, setTab] = useState<TabId>('sources');

  function moveFocus(event: React.KeyboardEvent, index: number) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    const next = step && tabs[(index + step + tabs.length) % tabs.length];
    if (!next) return;
    setTab(next.id);
    document.getElementById(`tab-${next.id}`)?.focus();
  }

  return (
    <div className="flex min-h-dvh flex-col lg:h-dvh">
      <TopBar email={email}>
        <Link
          href="/"
          className="flex min-h-9 shrink-0 items-center gap-1 rounded-lg pr-2 text-sm font-medium text-blue-800 hover:bg-slate-200"
        >
          <ChevronLeft className="size-4" aria-hidden />
          All bots
        </Link>
        <h1 className="truncate font-medium text-slate-700">{bot.name}</h1>
      </TopBar>
      <main className="grid min-h-0 flex-1 gap-4 px-4 pb-4 lg:grid-cols-[45fr_55fr] lg:px-6 lg:pb-6">
        <section className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div
            role="tablist"
            aria-label="Bot configuration"
            className="flex gap-1 border-b border-slate-200 px-3"
          >
            {tabs.map(({ id, label }, index) => (
              <button
                key={id}
                id={`tab-${id}`}
                type="button"
                role="tab"
                aria-selected={tab === id}
                aria-controls={`panel-${id}`}
                tabIndex={tab === id ? 0 : -1}
                onClick={() => setTab(id)}
                onKeyDown={(event) => moveFocus(event, index)}
                className={`-mb-px border-b-2 px-3 py-3 text-sm font-medium transition-colors ${
                  tab === id
                    ? 'border-blue-700 text-blue-800'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {/* All panels stay mounted, so unsaved settings survive a tab change. */}
          <Panel id="sources" active={tab}>
            <SourcesPanel />
          </Panel>
          <Panel id="settings" active={tab}>
            <SettingsForm bot={bot} />
            <DeleteBot bot={bot} />
          </Panel>
          <Panel id="embed" active={tab}>
            <EmbedCode />
          </Panel>
        </section>
        <div className="h-[80dvh] min-h-0 min-w-0 lg:h-auto">
          <Playground bot={bot} />
        </div>
      </main>
    </div>
  );
}

function Panel({
  id,
  active,
  children,
}: {
  id: TabId;
  active: TabId;
  children: React.ReactNode;
}) {
  return (
    <div
      id={`panel-${id}`}
      role="tabpanel"
      aria-labelledby={`tab-${id}`}
      hidden={active !== id}
      className="min-h-0 flex-1 overflow-y-auto p-4"
    >
      {children}
    </div>
  );
}
