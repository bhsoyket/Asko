'use client';

import type { ConversationFilter, StoredMessage } from '@asko/shared';
import {
  Camera,
  CircleHelp,
  Phone,
  ThumbsDown,
  ThumbsUp,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import {
  useConversation,
  useConversations,
  useDeleteConversation,
} from '@/lib/queries';
import { Markdown } from './markdown';
import { Alert } from '../ui/alert';
import { Button } from '../ui/button';

const FILTERS: { id: ConversationFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'unanswered', label: 'Not answered' },
  { id: 'disliked', label: 'Disliked' },
  { id: 'calls', label: 'Calls' },
];

const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });

/** Every chat that visitors had with the bot, newest first. */
export function ChatsPanel({
  initialId,
}: {
  /** A chat to open at once, such as the one an order came from. */
  initialId?: string | undefined;
}) {
  const [filter, setFilter] = useState<ConversationFilter>('all');
  const [openId, setOpenId] = useState(initialId);
  const list = useConversations(filter);
  const conversations = list.data?.pages.flatMap((p) => p.conversations) ?? [];
  const open = conversations.find((c) => c.id === openId);

  return (
    <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[2fr_3fr]">
      <section className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div
          role="group"
          aria-label="Show"
          className="flex flex-wrap gap-1 border-b border-slate-200 p-2"
        >
          {FILTERS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={filter === id}
              onClick={() => {
                setFilter(id);
                setOpenId(undefined);
              }}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
                filter === id
                  ? 'bg-blue-50 text-blue-800'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {list.error && (
            <div className="p-3">
              <Alert>{list.error.message}</Alert>
            </div>
          )}
          {list.isPending && <p className="p-4 text-slate-600">Loading…</p>}
          {list.isSuccess && conversations.length === 0 && (
            <p className="p-4 text-slate-600">
              {filter === 'all'
                ? 'No chats yet. They show here once visitors use the chat on your website.'
                : 'No chats of this kind.'}
            </p>
          )}
          <ul>
            {conversations.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  aria-current={c.id === openId}
                  onClick={() => setOpenId(c.id)}
                  className={`flex w-full flex-col gap-1 border-b border-slate-100 px-4 py-3 text-left hover:bg-slate-50 ${
                    c.id === openId ? 'bg-blue-50' : ''
                  }`}
                >
                  <span className="line-clamp-2 text-sm font-medium text-slate-900">
                    {c.preview || '—'}
                  </span>
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                    <span>{when(c.lastMessageAt)}</span>
                    <span>{c.messageCount} messages</span>
                    {c.site && <span>{c.site}</span>}
                    {c.test && <span>Playground</span>}
                    {c.hasCall && (
                      <span className="flex items-center gap-1">
                        <Phone className="size-3" aria-hidden /> Call
                      </span>
                    )}
                    {c.unanswered > 0 && (
                      <span className="flex items-center gap-1 text-amber-900">
                        <CircleHelp className="size-3" aria-hidden />
                        {c.unanswered} not answered
                      </span>
                    )}
                    {c.disliked > 0 && (
                      <span className="flex items-center gap-1 text-red-900">
                        <ThumbsDown className="size-3" aria-hidden />
                        {c.disliked}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {list.hasNextPage && (
            <div className="p-3">
              <Button
                disabled={list.isFetchingNextPage}
                onClick={() => void list.fetchNextPage()}
              >
                Show older chats
              </Button>
            </div>
          )}
        </div>
      </section>
      <section className="flex min-h-[60dvh] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white lg:min-h-0">
        {openId ? (
          <Transcript
            key={openId}
            id={openId}
            title={
              open
                ? `${when(open.startedAt)}${open.site ? ` · ${open.site}` : ''}`
                : 'Chat'
            }
            onDeleted={() => setOpenId(undefined)}
          />
        ) : (
          <p className="m-auto p-6 text-slate-600">Pick a chat to read it.</p>
        )}
      </section>
    </div>
  );
}

function Transcript({
  id,
  title,
  onDeleted,
}: {
  id: string;
  title: string;
  onDeleted: () => void;
}) {
  const messages = useConversation(id);
  const remove = useDeleteConversation();
  return (
    <>
      <div className="flex items-center gap-2 border-b border-slate-200 px-4 py-2">
        <h2 className="flex-1 text-sm font-medium text-slate-700">{title}</h2>
        <Button
          variant="ghost"
          disabled={remove.isPending}
          onClick={() => {
            if (confirm('Delete this chat? It cannot be brought back.')) {
              remove.mutate(id, { onSuccess: onDeleted });
            }
          }}
        >
          <Trash2 className="size-4" aria-hidden />
          Delete
        </Button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
        {remove.error && <Alert>{remove.error.message}</Alert>}
        {messages.error && <Alert>{messages.error.message}</Alert>}
        {messages.data?.map((m) => (
          <Line key={m.id} message={m} />
        ))}
      </div>
    </>
  );
}

function Line({ message }: { message: StoredMessage }) {
  const user = message.role === 'user';
  return (
    <div
      className={`flex flex-col gap-1 ${user ? 'items-end' : 'items-start'}`}
    >
      <div
        className={`max-w-[85%] rounded-2xl px-4 py-2 text-sm break-words ${
          user ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-900'
        }`}
      >
        {user ? (
          <p className="whitespace-pre-wrap">{message.content}</p>
        ) : (
          <Markdown>{message.content}</Markdown>
        )}
      </div>
      <p className="flex items-center gap-2 text-xs text-slate-600">
        {new Date(message.createdAt).toLocaleTimeString(undefined, {
          hour: 'numeric',
          minute: '2-digit',
        })}
        {message.channel === 'call' && (
          <span className="flex items-center gap-1">
            <Phone className="size-3" aria-hidden /> Call
          </span>
        )}
        {message.hasPhoto && (
          <span className="flex items-center gap-1">
            <Camera className="size-3" aria-hidden /> Photo
          </span>
        )}
        {message.unanswered && (
          <span className="flex items-center gap-1 text-amber-900">
            <CircleHelp className="size-3" aria-hidden /> Not in your sources
          </span>
        )}
        {message.feedback === 1 && (
          <span className="flex items-center gap-1 text-green-800">
            <ThumbsUp className="size-3" aria-hidden /> Liked
          </span>
        )}
        {message.feedback === -1 && (
          <span className="flex items-center gap-1 text-red-900">
            <ThumbsDown className="size-3" aria-hidden /> Disliked
          </span>
        )}
      </p>
    </div>
  );
}
