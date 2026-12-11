'use client';

import type { Bot } from '@asko/shared';
import { useState } from 'react';
import { useDeleteBot } from '@/lib/queries';
import { Alert } from './ui/alert';
import { Button } from './ui/button';
import { Dialog } from './ui/dialog';

export function DeleteBot({ bot }: { bot: Bot }) {
  const remove = useDeleteBot();
  const [asking, setAsking] = useState(false);

  function close() {
    setAsking(false);
    remove.reset();
  }

  return (
    <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
      <p className="text-sm text-slate-600">
        Deletes its sources too, and removes the chat from your website.
      </p>
      <Button onClick={() => setAsking(true)}>Delete this bot</Button>
      {asking && (
        <Dialog title="Delete this bot?" onClose={close}>
          <p className="mb-5 break-words text-slate-700">
            “{bot.name}” and all its sources will be deleted, and the chat
            disappears from every website that uses it. This cannot be undone.
          </p>
          {remove.error && (
            <div className="mb-4">
              <Alert>{remove.error.message}</Alert>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button onClick={close}>Cancel</Button>
            <Button
              variant="danger"
              disabled={remove.isPending}
              onClick={() => remove.mutate()}
            >
              Delete bot
            </Button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
