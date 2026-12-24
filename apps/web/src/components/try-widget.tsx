'use client';

import type { Bot } from '@asko/shared';
import { ArrowRight, MessageCircleQuestion, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { API_URL } from '@/lib/config';
import { useSources } from '@/lib/queries';

const HIDE_HINT = 'asko-try-hint-hidden';

/**
 * The real widget, in the corner of the page, as visitors get it: calls, order forms
 * and all. Its chats count as tests, so they stay out of the insights.
 */
export function TryWidget({ bot, showHint }: { bot: Bot; showHint: boolean }) {
  // A changed name, colour or welcome message shows after loading it again.
  const version = `${bot.id}|${bot.name}|${bot.themeColor}|${bot.welcomeMessage}`;
  useEffect(() => {
    const script = document.createElement('script');
    script.src = `${API_URL}/asko-widget.js`;
    script.dataset.botId = bot.id;
    script.async = true;
    document.body.append(script);
    return () => {
      script.remove();
      document.querySelectorAll('[data-asko-bot]').forEach((e) => e.remove());
    };
  }, [version]);

  return showHint ? <Hint /> : null;
}

/** The widget's own bubble, inside its shadow root. */
function openChat() {
  const bubble = document
    .querySelector('[data-asko-bot]')
    ?.shadowRoot?.querySelector('.bubble');
  if (bubble instanceof HTMLElement) bubble.click();
}

/** Points at the chat bubble. Closed, it shrinks to a label beside it. */
function Hint() {
  const [hidden, setHidden] = useState(true);
  const sources = useSources();
  useEffect(() => setHidden(localStorage.getItem(HIDE_HINT) === '1'), []);
  const noKnowledge =
    sources.data && !sources.data.some((source) => source.chunkCount > 0);
  if (hidden && !noKnowledge) {
    return (
      <button
        type="button"
        onClick={openChat}
        className="fixed right-[88px] bottom-8 z-40 flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 shadow-md hover:bg-slate-50"
      >
        Try your bot
        <ArrowRight className="size-4" aria-hidden />
      </button>
    );
  }

  return (
    <aside
      aria-label="Try your bot"
      className="fixed right-5 bottom-[92px] z-40 w-72 rounded-2xl border border-slate-200 bg-white p-4 shadow-lg"
    >
      <div className="flex items-start gap-3">
        <MessageCircleQuestion
          className="mt-0.5 size-5 shrink-0 text-blue-700"
          aria-hidden
        />
        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={openChat}
            className="font-semibold text-blue-800 hover:underline"
          >
            Try your bot
          </button>
          {noKnowledge ? (
            <p className="text-sm text-amber-900">
              Add a source first. The bot knows only what your sources say.
            </p>
          ) : (
            <p className="text-sm text-slate-600">
              Open the chat below. It works exactly as on your website: typing,
              voice, calls and order forms. These test chats are left out of
              Insights.
            </p>
          )}
        </div>
        {!noKnowledge && (
          <button
            type="button"
            aria-label="Close"
            onClick={() => {
              localStorage.setItem(HIDE_HINT, '1');
              setHidden(true);
            }}
            className="rounded p-0.5 text-slate-500 hover:bg-slate-100"
          >
            <X className="size-4" aria-hidden />
          </button>
        )}
      </div>
      {/* Points down at the bubble. */}
      <span
        aria-hidden
        className="absolute right-5 -bottom-2 size-4 rotate-45 border-r border-b border-slate-200 bg-white"
      />
    </aside>
  );
}
