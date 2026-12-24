'use client';

import {
  allowedSitesSchema,
  type Bot,
  LIVE_VOICE_LABELS,
  LIVE_VOICES,
  MAX_ALLOWED_SITES,
  updateBotSchema,
} from '@asko/shared';
import { useState } from 'react';
import { useUpdateBot } from '@/lib/queries';
import { Alert } from './ui/alert';
import { Button } from './ui/button';
import { Field } from './ui/field';

const FIELDS = [
  'name',
  'systemPrompt',
  'welcomeMessage',
  'themeColor',
  'whatsapp',
  'orderApiUrl',
  'voice',
] as const;
type Values = Pick<Bot, (typeof FIELDS)[number]> & {
  /** One website on each line, as the owner types them. */
  sites: string;
};

const ERRORS: Partial<Record<(typeof FIELDS)[number], string>> = {
  themeColor: 'Use a colour like #2563EB.',
  whatsapp: 'Write the number with its country code, such as +8801712345678.',
  orderApiUrl: 'Write an address that starts with https://.',
};
const EMPTY = 'This cannot be empty.';

const toLines = (sites: readonly string[]) => sites.join('\n');
const fromLines = (text: string) =>
  text
    .split(/[\n,]/)
    .map((site) => site.trim())
    .filter(Boolean);

export function SettingsForm({ bot }: { bot: Bot }) {
  const [edits, setEdits] = useState<Partial<Values>>({});
  const update = useUpdateBot();

  const values: Values = { ...bot, sites: toLines(bot.allowedSites), ...edits };
  const changes: Record<string, unknown> = Object.fromEntries(
    FIELDS.filter((f) => values[f] !== bot[f]).map((f) => [f, values[f]]),
  );
  const sites = allowedSitesSchema.safeParse(fromLines(values.sites));
  if (!sites.success || toLines(sites.data) !== toLines(bot.allowedSites)) {
    changes.allowedSites = fromLines(values.sites);
  }
  const dirty = Object.keys(changes).length > 0;
  const parsed = updateBotSchema.safeParse(changes);
  const issues = dirty && !parsed.success ? parsed.error.issues : [];
  const errorFor = (field: (typeof FIELDS)[number]) =>
    issues.some((issue) => issue.path[0] === field)
      ? (ERRORS[field] ?? EMPTY)
      : undefined;
  const set = (field: keyof Values) => (value: string) => {
    update.reset();
    setEdits((all) => ({ ...all, [field]: value }));
  };

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (parsed.success) {
          update.mutate(parsed.data, { onSuccess: () => setEdits({}) });
        }
      }}
    >
      <Field label="Bot name" error={errorFor('name')}>
        <input
          className="input"
          value={values.name}
          maxLength={100}
          onChange={(event) => set('name')(event.target.value)}
        />
      </Field>
      <Field
        label="Welcome message"
        hint="The first message a visitor sees."
        error={errorFor('welcomeMessage')}
      >
        <textarea
          className="input min-h-20"
          value={values.welcomeMessage}
          maxLength={500}
          onChange={(event) => set('welcomeMessage')(event.target.value)}
        />
      </Field>
      <Field
        label="Instructions"
        hint="Tone and style. Facts such as prices belong in your sources, not here."
        error={errorFor('systemPrompt')}
      >
        <textarea
          className="input min-h-40"
          value={values.systemPrompt}
          maxLength={10_000}
          onChange={(event) => set('systemPrompt')(event.target.value)}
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
              : bot.themeColor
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
      <Field
        label="Websites (optional)"
        hint={`One on each line, such as shop.com. Then the chat works only there, and on its subdomains such as www.shop.com. Empty means every website. Up to ${MAX_ALLOWED_SITES}.`}
        error={sites.success ? undefined : sites.error.issues[0]?.message}
      >
        <textarea
          className="input min-h-20"
          value={values.sites}
          placeholder="shop.com"
          spellCheck={false}
          onChange={(event) => set('sites')(event.target.value)}
        />
      </Field>
      <Field
        label="Voice on calls"
        hint="Every call with this bot uses this voice. It speaks Bangla and English."
      >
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
      <Field
        label="WhatsApp number (optional)"
        hint="When a visitor wants to talk to a person, the bot gives a button that opens WhatsApp with this number. Empty means the bot takes their phone number instead and lists it under Orders."
        error={errorFor('whatsapp')}
      >
        <input
          className="input"
          type="tel"
          value={values.whatsapp}
          placeholder="+8801712345678"
          maxLength={25}
          onChange={(event) => set('whatsapp')(event.target.value)}
        />
      </Field>
      <Field
        label="Order and stock API (optional)"
        hint="Your own address that answers questions about stock and order status. Without it, the bot says it does not know such things right now. How it works is shown below."
        error={errorFor('orderApiUrl')}
      >
        <input
          className="input"
          type="url"
          value={values.orderApiUrl}
          placeholder="https://shop.com/asko"
          spellCheck={false}
          maxLength={500}
          onChange={(event) => set('orderApiUrl')(event.target.value)}
        />
      </Field>
      {update.error && <Alert>{update.error.message}</Alert>}
      <div className="flex items-center gap-3">
        <Button
          type="submit"
          variant="primary"
          disabled={!parsed.success || update.isPending}
        >
          Save changes
        </Button>
        {dirty && (
          <Button variant="ghost" onClick={() => setEdits({})}>
            Discard
          </Button>
        )}
        <p role="status" className="text-sm text-slate-600">
          {update.isSuccess && !dirty
            ? 'Saved'
            : dirty
              ? 'Unsaved changes'
              : ''}
        </p>
      </div>
    </form>
  );
}
