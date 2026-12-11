'use client';

import { createUrlSourceSchema, MAX_CRAWL_PAGES } from '@asko/shared';
import { useState } from 'react';
import { api } from '@/lib/api';
import { useSourceMutation } from '@/lib/queries';
import { Alert } from '../ui/alert';
import { Button } from '../ui/button';
import { Dialog } from '../ui/dialog';
import { Field } from '../ui/field';

export function AddWebsiteDialog({ onClose }: { onClose: () => void }) {
  const [url, setUrl] = useState('');
  const [wholeSite, setWholeSite] = useState(true);
  const add = useSourceMutation(
    (botId, body: { url: string; wholeSite: boolean }) =>
      api.addUrl(botId, body),
  );
  const valid = createUrlSourceSchema.safeParse({ url, wholeSite }).success;

  return (
    <Dialog title="Add website" onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          add.mutate({ url, wholeSite }, { onSuccess: onClose });
        }}
      >
        <Field label="Website address">
          <input
            className="input"
            inputMode="url"
            autoCapitalize="none"
            autoComplete="url"
            spellCheck={false}
            value={url}
            maxLength={2000}
            placeholder="example.com"
            onChange={(event) => setUrl(event.target.value)}
          />
        </Field>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium">What to read</legend>
          <Choice
            label="The whole website"
            hint={`Follows the links to the other pages, up to ${MAX_CRAWL_PAGES} pages.`}
            checked={wholeSite}
            onChange={() => setWholeSite(true)}
          />
          <Choice
            label="Only this page"
            checked={!wholeSite}
            onChange={() => setWholeSite(false)}
          />
        </fieldset>
        <p className="text-sm text-slate-600">
          When the website changes, press its Read again button, so that the bot
          learns the new text.
        </p>
        {add.error && <Alert>{add.error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button
            type="submit"
            variant="primary"
            disabled={!valid || add.isPending}
          >
            Add website
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function Choice({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <label className="flex items-start gap-2">
      <input
        type="radio"
        name="scope"
        className="mt-1 size-4 accent-blue-600"
        checked={checked}
        onChange={onChange}
      />
      <span>
        {label}
        {hint && <span className="block text-sm text-slate-600">{hint}</span>}
      </span>
    </label>
  );
}
