'use client';

import {
  ArrowRight,
  Inbox,
  Languages,
  MessageCircle,
  PhoneCall,
  Plus,
  Settings2,
  ShoppingBag,
  UserRound,
  FileText,
} from 'lucide-react';
import Link from 'next/link';
import type { BotPreview } from '@asko/shared';
import { useEffect, useState } from 'react';
import { DEMO_BOTS, type DemoBot } from '@/lib/demo-bots';
import { openChat, useWidget } from '@/lib/use-widget';
import { BotAvatar } from './bot-avatar';
import { DemoSettings } from './demo-settings';
import { buttonClass } from './ui/button';

const FEATURES = [
  {
    icon: FileText,
    title: 'Answers from your own material',
    text: 'Upload files, price lists, photos or your website. The bot answers only from them, and says so when it does not know.',
  },
  {
    icon: Languages,
    title: 'Bangla and English',
    text: 'Customers write the way they talk, in Bangla, English or a mix, even with spelling mistakes.',
  },
  {
    icon: PhoneCall,
    title: 'Voice calls',
    text: 'A customer can call the bot from your website and talk to it, in a voice you choose.',
  },
  {
    icon: ShoppingBag,
    title: 'Orders and bookings',
    text: 'The bot takes orders, appointments and bookings in the chat, gives the customer a code and checks the status later.',
  },
  {
    icon: UserRound,
    title: 'A person when needed',
    text: 'When the bot cannot help, the customer reaches you on WhatsApp or leaves a number for you to call.',
  },
  {
    icon: Inbox,
    title: 'Inbox and insights',
    text: 'Read every chat, see the questions the bot could not answer and fill the gaps.',
  },
];

const STEPS = [
  {
    title: 'Create a bot',
    text: 'Give it a name, a colour and a welcome message.',
  },
  {
    title: 'Add what it should know',
    text: 'Files, links, photos or plain text. It reads them in a minute.',
  },
  {
    title: 'Put it on your website',
    text: 'Paste one line of code. The chat appears in the corner.',
  },
];

/** The home page for visitors who are not logged in. */
export function Landing() {
  // `times` opens the chat again when the same bot is picked once more.
  const [picked, setPicked] = useState({ id: null as string | null, times: 0 });
  const botId = picked.id;
  // Settings a visitor tries on each example bot. They live only in this page.
  const [previews, setPreviews] = useState<Record<string, BotPreview>>({});
  const [editing, setEditing] = useState<string | null>(null);
  useWidget(botId, botId ?? '', botId ? previews[botId] : undefined);
  // After useWidget, so a bot picked instead of another opens its own chat.
  useEffect(() => {
    if (picked.id) openChat();
  }, [picked]);

  const tryBot = (id: string) => setPicked((p) => ({ id, times: p.times + 1 }));
  const setPreview = (id: string, preview: BotPreview | undefined) => {
    setPreviews(({ [id]: _old, ...rest }) =>
      preview ? { ...rest, [id]: preview } : rest,
    );
    tryBot(id);
  };

  return (
    <div className="min-h-screen bg-white">
      <header className="mx-auto flex w-full max-w-6xl items-center gap-3 px-4 py-4 lg:px-6">
        <Link href="/" className="text-xl font-semibold tracking-tight">
          Asko
        </Link>
        <nav className="ml-6 hidden flex-1 gap-6 text-sm text-slate-600 sm:flex">
          <a href="#demos" className="hover:text-slate-900">
            Demos
          </a>
          <a href="#features" className="hover:text-slate-900">
            Features
          </a>
          <a href="#how" className="hover:text-slate-900">
            How it works
          </a>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <Link href="/login" className={buttonClass('ghost')}>
            Log in
          </Link>
          <Link href="/signup" className={buttonClass('primary')}>
            Sign up
          </Link>
        </div>
      </header>

      <main>
        <section className="mx-auto max-w-6xl px-4 pt-14 pb-16 text-center lg:px-6">
          <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-blue-50 px-3 py-1 text-sm font-medium text-blue-800">
            <MessageCircle className="size-4" aria-hidden />
            AI customer support for your website
          </p>
          <h1 className="mx-auto max-w-3xl text-4xl leading-tight font-semibold tracking-tight sm:text-5xl">
            A chatbot that knows your business and answers customers day and
            night
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg text-slate-600">
            Give Asko your price lists, files and website. It answers in Bangla
            and English, takes orders and bookings, talks on calls and hands
            over to you when needed.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link
              href="/signup"
              className={buttonClass('primary', 'min-h-11 px-5 text-base')}
            >
              Create your bot
              <ArrowRight className="size-4" aria-hidden />
            </Link>
            <a
              href="#demos"
              className={buttonClass('secondary', 'min-h-11 px-5 text-base')}
            >
              Try a demo
            </a>
          </div>
        </section>

        <section id="demos" className="scroll-mt-4 bg-slate-100 py-16">
          <div className="mx-auto max-w-6xl px-4 lg:px-6">
            <h2 className="text-2xl font-semibold sm:text-3xl">
              Chat with an example bot
            </h2>
            <p className="mt-2 max-w-2xl text-slate-600">
              These bots work exactly as they would on a website: typing, voice,
              calls and order forms. Pick one and ask it anything.
            </p>
            <ul className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {DEMO_BOTS.map((bot) => (
                <DemoCard
                  key={bot.id}
                  bot={bot}
                  active={bot.id === botId}
                  edited={bot.id in previews}
                  onTry={() => tryBot(bot.id)}
                  onSettings={() => setEditing(bot.id)}
                />
              ))}
              <li className="md:col-span-2 lg:col-span-3">
                <Link
                  href="/signup"
                  className="flex size-full min-h-24 flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-slate-300 p-6 text-center text-slate-700 transition-colors hover:border-blue-700 hover:text-blue-800"
                >
                  <Plus className="size-6" aria-hidden />
                  <span className="font-semibold">Create your own bot</span>
                  <span className="text-sm text-slate-600">
                    Sign up free, or log in if you have an account.
                  </span>
                </Link>
              </li>
            </ul>
          </div>
        </section>

        <section
          id="features"
          className="mx-auto max-w-6xl scroll-mt-4 px-4 py-16 lg:px-6"
        >
          <h2 className="text-2xl font-semibold sm:text-3xl">
            Everything a support desk does
          </h2>
          <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <li
                key={title}
                className="rounded-2xl border border-slate-200 p-5"
              >
                <Icon className="size-6 text-blue-700" aria-hidden />
                <h3 className="mt-3 font-semibold">{title}</h3>
                <p className="mt-1 text-sm text-slate-600">{text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section id="how" className="scroll-mt-4 bg-slate-100 py-16">
          <div className="mx-auto max-w-6xl px-4 lg:px-6">
            <h2 className="text-2xl font-semibold sm:text-3xl">
              Ready in three steps
            </h2>
            <ol className="mt-8 grid gap-6 md:grid-cols-3">
              {STEPS.map((step, i) => (
                <li key={step.title} className="rounded-2xl bg-white p-5">
                  <span className="grid size-8 place-items-center rounded-full bg-blue-700 text-sm font-semibold text-white">
                    {i + 1}
                  </span>
                  <h3 className="mt-3 font-semibold">{step.title}</h3>
                  <p className="mt-1 text-sm text-slate-600">{step.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-16 text-center lg:px-6">
          <h2 className="text-2xl font-semibold sm:text-3xl">
            Let your customers get answers now
          </h2>
          <p className="mt-2 text-slate-600">Free to start.</p>
          <Link
            href="/signup"
            className={buttonClass('primary', 'mt-6 min-h-11 px-5 text-base')}
          >
            Create your bot
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </section>
      </main>

      <footer className="border-t border-slate-200 py-6 text-center text-sm text-slate-500">
        Asko · AI customer support chatbot
      </footer>

      {editing && (
        <DemoSettings
          botId={editing}
          sampleInstructions={
            DEMO_BOTS.find((bot) => bot.id === editing)?.sampleInstructions
          }
          preview={previews[editing]}
          onTry={(preview) => setPreview(editing, preview)}
          onReset={() => setPreview(editing, undefined)}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function DemoCard({
  bot,
  active,
  edited,
  onTry,
  onSettings,
}: {
  bot: DemoBot;
  active: boolean;
  /** The visitor is trying other settings on it. */
  edited: boolean;
  onTry: () => void;
  onSettings: () => void;
}) {
  return (
    <li
      className={`flex flex-col gap-4 rounded-2xl border bg-white p-5 ${active ? 'border-blue-700 ring-2 ring-blue-700/20' : 'border-slate-200'}`}
    >
      <div className="flex items-center gap-3">
        <BotAvatar bot={bot} />
        <div className="min-w-0">
          <h3 className="font-semibold">{bot.name}</h3>
          <p className="text-sm text-slate-500">
            {bot.kind}
            {edited && (
              <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">
                Your settings
              </span>
            )}
          </p>
        </div>
      </div>
      <p className="text-sm text-slate-600">{bot.about}</p>
      <div>
        <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
          Try asking
        </p>
        <ul className="mt-2 flex flex-wrap gap-2">
          {bot.questions.map((q) => (
            <li
              key={q}
              className="rounded-full bg-slate-100 px-3 py-1 text-sm text-slate-700"
            >
              {q}
            </li>
          ))}
        </ul>
      </div>
      <div className="mt-auto flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onTry}
          className={buttonClass('primary')}
        >
          <MessageCircle className="size-4" aria-hidden />
          {active ? 'Open the chat' : 'Chat with this bot'}
        </button>
        <button
          type="button"
          onClick={onSettings}
          className={buttonClass('secondary')}
        >
          <Settings2 className="size-4" aria-hidden />
          Settings
        </button>
        <a
          href={`/bots/${bot.id}/demo`}
          target="_blank"
          rel="noreferrer"
          className="text-sm font-medium text-blue-800 hover:underline"
        >
          See it on a sample website
        </a>
      </div>
    </li>
  );
}
