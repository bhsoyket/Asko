'use client';

import { ChevronLeft } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useCurrentBot } from '@/lib/queries';
import { DeleteBot } from './delete-bot';
import { EmbedCode } from './embed-code';
import { ChatsPanel } from './inbox/chats-panel';
import { InsightsPanel } from './inbox/insights-panel';
import { OrdersPanel } from './inbox/orders-panel';
import { OrderApi } from './order-api';
import { SettingsForm } from './settings-form';
import { SourcesPanel } from './sources/sources-panel';
import { TopBar } from './top-bar';
import { TryWidget } from './try-widget';

const tabs = [
  { id: 'sources', label: 'Sources' },
  { id: 'settings', label: 'Bot settings' },
  { id: 'embed', label: 'Embed code' },
] as const;
type TabId = (typeof tabs)[number]['id'];

const views = [
  { id: 'setup', label: 'Setup' },
  { id: 'chats', label: 'Chats' },
  { id: 'orders', label: 'Orders' },
  { id: 'insights', label: 'Insights' },
] as const;
type ViewId = (typeof views)[number]['id'];

export function Workspace({ email }: { email: string }) {
  const bot = useCurrentBot();
  const [tab, setTab] = useState<TabId>('sources');
  const [view, setView] = useState<ViewId>('setup');
  const [chatId, setChatId] = useState<string>();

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
      <nav
        aria-label="Bot"
        className="flex gap-1 overflow-x-auto px-4 pb-3 lg:px-6"
      >
        {views.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-current={view === id ? 'page' : undefined}
            onClick={() => setView(id)}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap ${
              view === id
                ? 'bg-slate-900 text-white'
                : 'text-slate-700 hover:bg-slate-200'
            }`}
          >
            {label}
          </button>
        ))}
      </nav>
      {view !== 'setup' && (
        <main className="flex min-h-0 flex-1 flex-col px-4 pb-4 lg:px-6 lg:pb-6">
          {view === 'chats' && <ChatsPanel key={chatId} initialId={chatId} />}
          {view === 'orders' && (
            <OrdersPanel
              onOpenChat={(id) => {
                setChatId(id);
                setView('chats');
              }}
            />
          )}
          {view === 'insights' && <InsightsPanel />}
        </main>
      )}
      {/* Stays mounted, so unsaved settings survive. */}
      <main
        hidden={view !== 'setup'}
        className="flex min-h-0 flex-1 flex-col px-4 pb-4 lg:px-6 lg:pb-6"
      >
        <section className="mx-auto flex min-h-0 w-full max-w-4xl flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white">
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
            <OrderApi bot={bot} />
            <DeleteBot bot={bot} />
          </Panel>
          <Panel id="embed" active={tab}>
            <EmbedCode />
          </Panel>
        </section>
      </main>
      <TryWidget bot={bot} showHint={view === 'setup'} />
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
