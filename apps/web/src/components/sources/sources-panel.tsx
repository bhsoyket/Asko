'use client';

import type { Source } from '@asko/shared';
import { ClipboardType, Globe } from 'lucide-react';
import { useState } from 'react';
import { api } from '@/lib/api';
import { useSourceMutation, useSources } from '@/lib/queries';
import { Alert } from '../ui/alert';
import { Button } from '../ui/button';
import { Dialog } from '../ui/dialog';
import { AddWebsiteDialog } from './add-website-dialog';
import { Dropzone } from './dropzone';
import { PasteTextDialog } from './paste-text-dialog';
import { SourceCard } from './source-card';

interface Upload {
  file: File;
  /** The source to replace. A new one is created without it. */
  replace?: Source;
}

// macOS gives Bangla file names in a different Unicode form than the API stores.
const sameName = (a: string, b: string) =>
  a.normalize('NFC') === b.normalize('NFC');

export function SourcesPanel() {
  const sources = useSources();
  const [pasting, setPasting] = useState(false);
  const [addingWebsite, setAddingWebsite] = useState(false);
  const [deleting, setDeleting] = useState<Source>();
  const [duplicates, setDuplicates] = useState<Required<Upload>[]>([]);
  const [errors, setErrors] = useState<{ id: string; text: string }[]>([]);

  const upload = useSourceMutation((botId, { file, replace }: Upload) =>
    replace
      ? api.replaceFile(botId, replace.id, file)
      : api.uploadFile(botId, file),
  );
  const refresh = useSourceMutation((botId, source: Source) =>
    api.refreshSource(botId, source.id),
  );
  const remove = useSourceMutation((botId, source: Source) =>
    api.deleteSource(botId, source.id),
  );

  const showError = (name: string, error: unknown) => {
    const reason = error instanceof Error ? error.message : 'Unknown error';
    setErrors((all) => [
      ...all,
      { id: crypto.randomUUID(), text: `${name}: ${reason}` },
    ]);
  };

  async function start(uploads: Upload[]) {
    // One at a time, so that many large files do not fill the server's memory.
    for (const item of uploads) {
      try {
        await upload.mutateAsync(item);
      } catch (error) {
        showError(item.file.name, error);
      }
    }
  }

  function addFiles(files: File[]) {
    const existing = files.map((file) => ({
      file,
      replace: sources.data?.find((s) => sameName(s.fileName, file.name)),
    }));
    setDuplicates((all) => [
      ...all,
      ...existing.filter((u): u is Required<Upload> => u.replace !== undefined),
    ]);
    void start(
      existing.filter((u) => !u.replace).map(({ file }) => ({ file })),
    );
  }

  const [duplicate] = duplicates;
  const resolveDuplicate = (item?: Upload) => {
    setDuplicates((all) => all.slice(1));
    if (item) void start([item]);
  };

  return (
    <div className="flex flex-col gap-4">
      <Dropzone onFiles={addFiles} />
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">
          Sources{sources.data ? ` (${sources.data.length})` : ''}
        </h2>
        <div className="flex flex-wrap justify-end gap-2">
          <Button onClick={() => setAddingWebsite(true)}>
            <Globe className="size-4" aria-hidden />
            Add website
          </Button>
          <Button onClick={() => setPasting(true)}>
            <ClipboardType className="size-4" aria-hidden />
            Paste text
          </Button>
        </div>
      </div>

      {errors.map(({ id, text }) => (
        <Alert
          key={id}
          onDismiss={() => setErrors((all) => all.filter((e) => e.id !== id))}
        >
          {text}
        </Alert>
      ))}

      {sources.error && !sources.data && <Alert>{sources.error.message}</Alert>}
      {sources.isPending && <p className="text-slate-600">Loading sources…</p>}
      {sources.data?.length === 0 && (
        <p className="rounded-xl bg-slate-50 p-4 text-slate-700">
          Nothing here yet. Add your website, price list, return policy or
          delivery information, then ask about it in the test chat.
        </p>
      )}
      <ul className="flex flex-col gap-2">
        {sources.data?.map((source) => (
          <SourceCard
            key={source.id}
            source={source}
            onReplace={(file) => start([{ file, replace: source }])}
            onRefresh={() =>
              refresh.mutate(source, {
                onError: (error) => showError(source.fileName, error),
              })
            }
            onDelete={() => setDeleting(source)}
          />
        ))}
      </ul>

      {pasting && <PasteTextDialog onClose={() => setPasting(false)} />}

      {addingWebsite && (
        <AddWebsiteDialog onClose={() => setAddingWebsite(false)} />
      )}

      {deleting && (
        <Dialog
          title="Delete this source?"
          onClose={() => setDeleting(undefined)}
        >
          <p className="mb-5 break-words text-slate-700">
            The bot will no longer know anything from “{deleting.fileName}”.
            This cannot be undone.
          </p>
          <div className="flex justify-end gap-2">
            <Button onClick={() => setDeleting(undefined)}>Cancel</Button>
            <Button
              variant="danger"
              disabled={remove.isPending}
              onClick={() =>
                remove.mutate(deleting, {
                  onError: (error) => showError(deleting.fileName, error),
                  onSettled: () => setDeleting(undefined),
                })
              }
            >
              Delete
            </Button>
          </div>
        </Dialog>
      )}

      {duplicate && (
        <Dialog
          // A new dialog for each file, so focus moves to it again.
          key={duplicates.length}
          title="This file already exists"
          onClose={() => resolveDuplicate()}
        >
          <p className="mb-5 break-words text-slate-700">
            “{duplicate.replace.fileName}” is already a source. Replace it with
            the new version, or keep both? With both, the bot may mix old and
            new information.
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button onClick={() => resolveDuplicate()}>Cancel</Button>
            <Button onClick={() => resolveDuplicate({ file: duplicate.file })}>
              Keep both
            </Button>
            <Button
              variant="primary"
              onClick={() => resolveDuplicate(duplicate)}
            >
              Replace
            </Button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
