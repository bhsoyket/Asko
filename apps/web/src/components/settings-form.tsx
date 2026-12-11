'use client';

import { type Bot, updateBotSchema } from '@asko/shared';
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
] as const;
type Values = Pick<Bot, (typeof FIELDS)[number]>;

export function SettingsForm({ bot }: { bot: Bot }) {
  const [edits, setEdits] = useState<Partial<Values>>({});
  const update = useUpdateBot();

  const values: Values = { ...bot, ...edits };
  const changes = Object.fromEntries(
    FIELDS.filter((f) => values[f] !== bot[f]).map((f) => [f, values[f]]),
  );
  const dirty = Object.keys(changes).length > 0;
  const parsed = updateBotSchema.safeParse(changes);
  const issues = dirty && !parsed.success ? parsed.error.issues : [];
  const errorFor = (field: keyof Values) =>
    issues.some((issue) => issue.path[0] === field)
      ? field === 'themeColor'
        ? 'Use a colour like #2563EB.'
        : 'This cannot be empty.'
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
