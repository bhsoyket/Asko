'use client';

import type { Source, SourceType } from '@asko/shared';
import { LoaderCircle, RefreshCw, Trash2 } from 'lucide-react';
import { useRef } from 'react';
import { ACCEPT } from './dropzone';

const badges: Record<SourceType, string> = {
  pdf: 'PDF',
  docx: 'DOCX',
  excel: 'XLSX',
  csv: 'CSV',
  image: 'IMG',
  text: 'TXT',
  url: 'URL',
};

export function SourceCard({
  source,
  onReplace,
  onRefresh,
  onDelete,
}: {
  source: Source;
  onReplace: (file: File) => void;
  /** Reads a website again. */
  onRefresh: () => void;
  onDelete: () => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const processing = source.status === 'processing';
  const isWebsite = source.sourceType === 'url';

  return (
    <li className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-3">
      {source.fileUrl ? (
        // eslint-disable-next-line next/no-img-element
        <img
          src={source.fileUrl}
          alt=""
          loading="lazy"
          className="size-12 shrink-0 rounded-md bg-slate-100 object-cover"
        />
      ) : (
        <span className="mt-0.5 w-12 shrink-0 rounded-md bg-slate-100 py-1 text-center text-xs font-semibold text-slate-700">
          {badges[source.sourceType]}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium" title={source.fileName}>
          {source.fileName}
        </p>
        <Status source={source} />
      </div>
      <input
        ref={fileInput}
        type="file"
        accept={ACCEPT}
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onReplace(file);
          event.target.value = '';
        }}
      />
      <IconButton
        label={`${isWebsite ? 'Read again' : 'Replace'} ${source.fileName}`}
        title={isWebsite ? 'Read again' : 'Replace with a new file'}
        disabled={processing}
        onClick={isWebsite ? onRefresh : () => fileInput.current?.click()}
      >
        <RefreshCw className="size-4" aria-hidden />
      </IconButton>
      <IconButton
        label={`Delete ${source.fileName}`}
        title="Delete"
        onClick={onDelete}
      >
        <Trash2 className="size-4" aria-hidden />
      </IconButton>
    </li>
  );
}

function Status({ source }: { source: Source }) {
  const chunks = `${source.chunkCount} ${source.chunkCount === 1 ? 'chunk' : 'chunks'}`;
  if (source.status === 'processing') {
    return (
      <p className="flex items-center gap-1.5 text-sm text-slate-600">
        <LoaderCircle className="size-3.5 animate-spin" aria-hidden />
        {source.chunkCount > 0
          ? 'Updating… the old content stays in use until this is done'
          : 'Processing…'}
      </p>
    );
  }
  if (source.status === 'failed') {
    return <p className="text-sm text-red-800">{source.errorMessage}</p>;
  }
  return (
    <>
      <p className="text-sm text-slate-600">Ready · {chunks}</p>
      {source.errorMessage && (
        <p className="text-sm text-amber-800">
          The update failed, so the old content is still in use.{' '}
          {source.errorMessage}
        </p>
      )}
    </>
  );
}

function IconButton({
  label,
  ...props
}: React.ComponentProps<'button'> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      className="grid size-9 shrink-0 place-items-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40"
      {...props}
    />
  );
}
