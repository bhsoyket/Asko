'use client';

import { Check, Copy } from 'lucide-react';
import { useRef, useState } from 'react';
import { API_URL } from '@/lib/config';
import { useCurrentBot } from '@/lib/queries';
import { Button } from './ui/button';

const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)\b/.test(API_URL);

export function EmbedCode() {
  const { id } = useCurrentBot();
  const code = `<script src="${API_URL}/asko-widget.js" data-bot-id="${id}" async></script>`;
  const [copied, setCopied] = useState(false);
  const block = useRef<HTMLElement>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2_000);
    } catch {
      // The browser does not allow it. Selected text can be copied by hand.
      if (block.current) getSelection()?.selectAllChildren(block.current);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="font-semibold">Add the chat to your website</h2>
        <p className="text-slate-600">
          Paste this code before <code>&lt;/body&gt;</code> on every page that
          should show the chat.
        </p>
      </div>
      <pre className="rounded-xl bg-slate-900 p-4 text-sm wrap-anywhere whitespace-pre-wrap text-slate-100">
        <code ref={block}>{code}</code>
      </pre>
      <div>
        <Button onClick={() => void copy()}>
          {copied ? (
            <Check className="size-4" aria-hidden />
          ) : (
            <Copy className="size-4" aria-hidden />
          )}
          {copied ? 'Copied' : 'Copy code'}
        </Button>
        <span role="status" className="sr-only">
          {copied && 'Copied'}
        </span>
      </div>
      <p className="text-sm text-slate-600">
        The bot&apos;s name, colour and welcome message come from Bot settings.
        Visitors see a change there after they reload the page.
      </p>
      {isLocal && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
          This code only works on this computer for now, because Asko itself
          runs here. Once Asko is on a server, this page shows the code with its
          address.
        </p>
      )}
    </div>
  );
}
