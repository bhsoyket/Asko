'use client';

import { createTextSourceSchema } from '@asko/shared';
import { useState } from 'react';
import { api } from '@/lib/api';
import { BOT_ID, useSourceMutation } from '@/lib/queries';
import { Alert } from '../ui/alert';
import { Button } from '../ui/button';
import { Dialog } from '../ui/dialog';
import { Field } from '../ui/field';

const limits = { title: 200, text: 200_000 };

export function PasteTextDialog({ onClose }: { onClose: () => void }) {
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const add = useSourceMutation((body: { title: string; text: string }) =>
    api.addText(BOT_ID, body),
  );
  const valid = createTextSourceSchema.safeParse({ title, text }).success;

  return (
    <Dialog title="Paste text" onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          add.mutate({ title, text }, { onSuccess: onClose });
        }}
      >
        <Field label="Title">
          <input
            className="input"
            value={title}
            maxLength={limits.title}
            placeholder="Delivery information"
            onChange={(event) => setTitle(event.target.value)}
          />
        </Field>
        <Field label="Text">
          <textarea
            className="input min-h-48"
            value={text}
            maxLength={limits.text}
            onChange={(event) => setText(event.target.value)}
          />
        </Field>
        {add.error && <Alert>{add.error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button
            type="submit"
            variant="primary"
            disabled={!valid || add.isPending}
          >
            Add text
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
