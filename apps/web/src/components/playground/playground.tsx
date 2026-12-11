'use client';

import type { Bot } from '@asko/shared';
import { RotateCcw } from 'lucide-react';
import { useLayoutEffect, useRef } from 'react';
import { textColorOn } from '@/lib/color';
import { useOnline, useSources } from '@/lib/queries';
import { useChat } from '@/lib/use-chat';
import { Button } from '../ui/button';
import { ChatInput } from './chat-input';
import { MessageBubble } from './message-bubble';

export function Playground({ bot }: { bot: Bot }) {
  const chat = useChat(bot.id);
  const online = useOnline();
  const sources = useSources();
  const list = useRef<HTMLDivElement>(null);
  const followEnd = useRef(true);

  // Follows the answer, unless the reader has scrolled up.
  useLayoutEffect(() => {
    const element = list.current;
    if (element && followEnd.current) element.scrollTop = element.scrollHeight;
  }, [chat.messages]);

  const noKnowledge =
    sources.data && !sources.data.some((source) => source.chunkCount > 0);

  return (
    <section
      aria-label="Test chat"
      className="flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white"
    >
      <header className="flex items-center gap-3 border-b border-slate-200 px-4 py-3">
        <span
          aria-hidden
          className="grid size-10 shrink-0 place-items-center rounded-full text-lg font-semibold"
          style={{
            background: bot.themeColor,
            color: textColorOn(bot.themeColor),
          }}
        >
          {[...new Intl.Segmenter('bn').segment(bot.name)][0]?.segment}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-semibold">{bot.name}</h2>
          <p className="flex items-center gap-1.5 text-sm text-slate-600">
            <span
              aria-hidden
              className={`size-2 rounded-full ${online ? 'bg-green-600' : 'bg-slate-400'}`}
            />
            {online ? 'Online' : 'Offline'}
          </p>
        </div>
        <Button
          variant="ghost"
          onClick={chat.clear}
          disabled={chat.messages.length === 0}
        >
          <RotateCcw className="size-4" aria-hidden />
          Clear chat
        </Button>
      </header>

      <div
        ref={list}
        role="log"
        aria-label="Messages"
        // Scrolling by keyboard needs the list to take focus.
        tabIndex={0}
        onScroll={(event) => {
          const { scrollHeight, scrollTop, clientHeight } = event.currentTarget;
          followEnd.current = scrollHeight - scrollTop - clientHeight < 48;
        }}
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-4"
      >
        <MessageBubble
          themeColor={bot.themeColor}
          message={{
            id: 'welcome',
            role: 'assistant',
            content: bot.welcomeMessage,
          }}
        />
        {chat.messages.map((message, i) => (
          <MessageBubble
            key={message.id}
            message={message}
            themeColor={bot.themeColor}
            onRetry={i === chat.messages.length - 1 ? chat.retry : undefined}
          />
        ))}
      </div>

      <footer className="border-t border-slate-200 p-3">
        {noKnowledge && (
          <p className="mb-2 px-1 text-sm text-slate-600">
            The bot has no sources yet, so it can only greet you.
          </p>
        )}
        <ChatInput
          botId={bot.id}
          streaming={chat.streaming}
          onStop={chat.stop}
          onSend={(text, image) => {
            followEnd.current = true;
            chat.send(text, image);
          }}
        />
      </footer>
    </section>
  );
}
