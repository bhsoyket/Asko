'use client';

import { useState } from 'react';
import { useBot } from '@/lib/queries';
import { EmbedCode } from './embed-code';
import { Playground } from './playground/playground';
import { SettingsForm } from './settings-form';
import { SourcesPanel } from './sources/sources-panel';
import { Alert } from './ui/alert';
import { Button } from './ui/button';

const tabs = [
  { id: 'sources', label: 'Sources' },
  { id: 'settings', label: 'Bot settings' },
  { id: 'embed', label: 'Embed code' },
] as const;
type TabId = (typeof tabs)[number]['id'];

export function Workspace() {
  const bot = useBot();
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
      <header className="flex items-baseline gap-3 px-4 pt-4 pb-3 lg:px-6">
        <h1 className="text-xl font-semibold tracking-tight">Asko</h1>
        {bot.data && <p className="truncate text-slate-600">{bot.data.name}</p>}
      </header>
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
            {bot.data ? (
              <SettingsForm bot={bot.data} />
            ) : (
              <p className="text-slate-600">
                {bot.error ? bot.error.message : 'Loading settings…'}
              </p>
            )}
          </Panel>
          <Panel id="embed" active={tab}>
            <EmbedCode />
          </Panel>
        </section>
        <div className="h-[80dvh] min-h-0 min-w-0 lg:h-auto">
          {bot.data ? (
            <Playground bot={bot.data} />
          ) : bot.error ? (
            <Alert>
              {bot.error.message}
              <Button className="mt-2 flex" onClick={() => bot.refetch()}>
                Try again
              </Button>
            </Alert>
          ) : (
            <p className="p-4 text-slate-600">Loading chat…</p>
          )}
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
