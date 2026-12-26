'use client';

import {
  type BotPreview,
  botPreviewSchema,
  type DemoBot,
  LIVE_VOICE_LABELS,
  LIVE_VOICES,
} from '@asko/shared';
import { useQuery } from '@tanstack/react-query';
import { FileText, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { api } from '@/lib/api';
import { Button } from './ui/button';
import { Dialog } from './ui/dialog';
import { Field } from './ui/field';
import { Loading, Problem } from './ui/page-state';

type Values = Required<{ [K in keyof BotPreview]: string }>;

const KEYS = [
  'name',
  'themeColor',
  'welcomeMessage',
  'voice',
] as const satisfies readonly (keyof Values)[];

const savedValues = (bot: DemoBot): Values => ({
  name: bot.name,
  themeColor: bot.themeColor,
  welcomeMessage: bot.welcomeMessage,
  voice: bot.voice,
});

/**
 * The settings of an example bot, to look at and to change for a try. What the
 * visitor changes lives only in this page: the bot itself stays as it is.
 */
export function DemoSettings({
  botId,
  sampleInstructions,
  preview,
  onTry,
  onReset,
  onClose,
}: {
  botId: string;
  /** Shown in place of the bot's own instructions, which stay private. */
  sampleInstructions: string | undefined;
  /** What the visitor tried last, if anything. */
  preview: BotPreview | undefined;
  onTry: (preview: BotPreview) => void;
  onReset: () => void;
  onClose: () => void;
}) {
  const bot = useQuery({
    queryKey: ['demo-bot', botId],
    queryFn: () => api.demoBot(botId),
    staleTime: 60_000,
  });

  return (
    <Dialog title="Bot settings" onClose={onClose} wide>
      {bot.data ? (
        <Form
          bot={bot.data}
          sampleInstructions={sampleInstructions}
          preview={preview}
          onTry={onTry}
          onReset={onReset}
          onClose={onClose}
        />
      ) : bot.error ? (
        <Problem error={bot.error} retry={() => bot.refetch()} />
      ) : (
        <Loading />
      )}
    </Dialog>
  );
}

function Form({
  bot,
  sampleInstructions,
  preview,
  onTry,
  onReset,
  onClose,
}: {
  bot: DemoBot;
  sampleInstructions: string | undefined;
  preview: BotPreview | undefined;
  onTry: (preview: BotPreview) => void;
  onReset: () => void;
  onClose: () => void;
}) {
  const saved = savedValues(bot);
  const [values, setValues] = useState<Values>({ ...saved, ...preview });
  const set = (key: keyof Values) => (value: string) =>
    setValues((v) => ({ ...v, [key]: value }));
  const parsed = botPreviewSchema.safeParse(values);
  const errorFor = (key: keyof Values) =>
    parsed.success
      ? undefined
      : parsed.error.issues.find((issue) => issue.path[0] === key)?.message;
  const changed = KEYS.some((key) => values[key] !== saved[key]);

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!parsed.success) return;
        // Only what differs, so the rest keeps following the bot.
        const tried: BotPreview = {};
        for (const key of KEYS) {
          if (parsed.data[key] !== saved[key]) {
            Object.assign(tried, { [key]: parsed.data[key] });
          }
        }
        if (Object.keys(tried).length === 0) onReset();
        else onTry(tried);
        onClose();
      }}
    >
      <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
        This is how the owner set up this bot. Change the name, colour, welcome
        message or voice and press <strong>Try with these settings</strong>: the
        chat in the corner then uses your changes. Nothing is saved, and the bot
        stays as it is for everyone else.
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" error={errorFor('name')}>
          <input
            className="input"
            value={values.name}
            maxLength={100}
            onChange={(event) => set('name')(event.target.value)}
          />
        </Field>
        <Field label="Voice on calls">
          <select
            className="input"
            value={values.voice}
            onChange={(event) => set('voice')(event.target.value)}
          >
            {LIVE_VOICES.map((voice) => (
              <option key={voice} value={voice}>
                {LIVE_VOICE_LABELS[voice]}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <Field label="Welcome message" error={errorFor('welcomeMessage')}>
        <textarea
          className="input min-h-16"
          value={values.welcomeMessage}
          maxLength={500}
          onChange={(event) => set('welcomeMessage')(event.target.value)}
        />
      </Field>

      <Field
        label="Instructions"
        hint="A short sample. The bot's own instructions are private, and in this demo they cannot be changed. In your own bot you write them yourself."
      >
        <textarea
          className="input min-h-28 cursor-default bg-slate-50 text-sm text-slate-600"
          value={sampleInstructions ?? ''}
          readOnly
        />
      </Field>

      <div className="flex items-end gap-2">
        <input
          type="color"
          aria-label="Pick a theme colour"
          className="h-10 w-14 cursor-pointer rounded-lg border border-slate-300 bg-white p-1"
          value={
            /^#[0-9a-f]{6}$/i.test(values.themeColor)
              ? values.themeColor
              : saved.themeColor
          }
          onChange={(event) =>
            set('themeColor')(event.target.value.toUpperCase())
          }
        />
        <Field label="Theme colour" error={errorFor('themeColor')}>
          <input
            className="input w-32"
            value={values.themeColor}
            maxLength={7}
            onChange={(event) => set('themeColor')(event.target.value)}
          />
        </Field>
      </div>

      <div>
        <p className="text-sm font-medium">What it knows</p>
        <p className="text-sm text-slate-600">
          The files it answers from. In your own bot you add these yourself.
        </p>
        <ul className="mt-2 flex flex-wrap gap-2">
          {bot.sources.map((name) => (
            <li
              key={name}
              className="flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-sm text-slate-700"
            >
              <FileText className="size-3.5" aria-hidden />
              {name}
            </li>
          ))}
        </ul>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-4">
        <Button
          variant="ghost"
          className="mr-auto"
          disabled={!changed && !preview}
          onClick={() => {
            setValues(saved);
            onReset();
          }}
        >
          <RotateCcw className="size-4" aria-hidden />
          Reset
        </Button>
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
        <Button type="submit" variant="primary" disabled={!parsed.success}>
          Try with these settings
        </Button>
      </div>
    </form>
  );
}
