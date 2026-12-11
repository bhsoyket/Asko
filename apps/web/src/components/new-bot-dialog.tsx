'use client';

import { createBotSchema } from '@asko/shared';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useCreateBot } from '@/lib/queries';
import { Alert } from './ui/alert';
import { Button } from './ui/button';
import { Dialog } from './ui/dialog';
import { Field } from './ui/field';

export function NewBotDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const create = useCreateBot();
  const [name, setName] = useState('');
  const parsed = createBotSchema.safeParse({ name });
  // Still true while the new bot's page opens, so a second click adds no second bot.
  const busy = create.isPending || create.isSuccess;

  return (
    <Dialog title="Add a new bot" onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!parsed.success || busy) return;
          create.mutate(parsed.data, {
            onSuccess: (bot) => router.push(`/bots/${bot.id}`),
          });
        }}
      >
        <Field
          label="Bot name"
          hint="Your visitors see this name. You can change it later."
        >
          <input
            className="input"
            value={name}
            maxLength={100}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        {create.error && <Alert>{create.error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button
            type="submit"
            variant="primary"
            disabled={!parsed.success || busy}
          >
            Add bot
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
