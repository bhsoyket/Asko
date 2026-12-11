'use client';

import { UPLOAD_TYPES } from '@asko/shared';
import { FileUp } from 'lucide-react';
import { useState } from 'react';

export const ACCEPT = Object.keys(UPLOAD_TYPES).join(',');

export function Dropzone({ onFiles }: { onFiles: (files: File[]) => void }) {
  const [over, setOver] = useState(false);

  return (
    <label
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        onFiles([...event.dataTransfer.files]);
      }}
      className={`flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 border-dashed px-4 py-7 text-center transition-colors focus-within:border-blue-600 focus-within:bg-blue-50 ${
        over
          ? 'border-blue-600 bg-blue-50'
          : 'border-slate-300 bg-slate-50 hover:border-slate-400'
      }`}
    >
      <FileUp className="mb-1 size-6 text-slate-500" aria-hidden />
      <span className="font-medium">Drop files here, or click to choose</span>
      <span className="text-sm text-slate-600">
        PDF, Word (.docx), Excel (.xlsx), CSV, text (.txt) or images (JPG, PNG,
        WebP)
      </span>
      <span className="text-sm text-slate-600">
        Name a product photo after the product, so the bot knows what it is.
      </span>
      <input
        type="file"
        multiple
        accept={ACCEPT}
        className="sr-only"
        onChange={(event) => {
          onFiles([...(event.target.files ?? [])]);
          // Lets the same file be chosen again.
          event.target.value = '';
        }}
      />
    </label>
  );
}
