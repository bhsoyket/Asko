'use client';

import type { Bot } from '@asko/shared';
import { Eye, EyeOff, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { useNewOrderApiSecret } from '@/lib/queries';
import { Alert } from './ui/alert';
import { Button } from './ui/button';

const REQUESTS = `// Stock
{ "type": "stock", "product": "Peshawari Chappal", "size": "42", "colour": "black" }

// Status of an order, booking or test report (orderId is whichever number the customer gave)
{ "type": "order_status", "orderId": "1042", "phone": "01712345678" }`;

const VERIFY = `import { createHmac, timingSafeEqual } from 'node:crypto';

// rawBody: the request body exactly as it arrived, before JSON.parse
function fromAsko(rawBody, header, secret) {
  const expected = 'sha256=' +
    createHmac('sha256', secret).update(rawBody).digest('hex');
  return header?.length === expected.length &&
    timingSafeEqual(Buffer.from(header), Buffer.from(expected));
}`;

/** The secret for the shop's API, and how to build that API. */
export function OrderApi({ bot }: { bot: Bot }) {
  const [shown, setShown] = useState(false);
  const rotate = useNewOrderApiSecret();

  return (
    <section className="mt-8 flex flex-col gap-3 border-t border-slate-200 pt-6">
      <div>
        <h2 className="font-semibold">Order and stock API</h2>
        <p className="text-sm text-slate-600">
          When a visitor asks whether something is in stock, or where their
          order is, the bot can ask your own system. Without an API the bot says
          it does not know this right now and offers to have someone contact
          them.
        </p>
      </div>

      {bot.orderApiUrl && bot.orderApiSecret ? (
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">Secret</span>
          <div className="flex flex-wrap items-center gap-2">
            <code className="min-w-0 flex-1 rounded-lg bg-slate-100 px-3 py-2 text-sm break-all">
              {shown ? bot.orderApiSecret : '•'.repeat(32)}
            </code>
            <Button onClick={() => setShown(!shown)}>
              {shown ? (
                <EyeOff className="size-4" aria-hidden />
              ) : (
                <Eye className="size-4" aria-hidden />
              )}
              {shown ? 'Hide' : 'Show'}
            </Button>
            <Button
              disabled={rotate.isPending}
              onClick={() => {
                if (
                  confirm(
                    'Make a new secret? The old one stops working at once, so change it in your system too.',
                  )
                ) {
                  rotate.mutate();
                }
              }}
            >
              <RefreshCw className="size-4" aria-hidden />
              New secret
            </Button>
          </div>
          {rotate.error && <Alert>{rotate.error.message}</Alert>}
          <p className="text-sm text-slate-600">
            Keep it on your server only. It proves that a request comes from
            Asko.
          </p>
        </div>
      ) : (
        <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
          Write your API&apos;s address above and save. Then a secret shows
          here.
        </p>
      )}

      <details className="rounded-lg border border-slate-200 p-3 text-sm">
        <summary className="cursor-pointer font-medium">
          How to build the API
        </summary>
        <div className="mt-3 flex flex-col gap-3 text-slate-700">
          <p>
            Asko sends a <code>POST</code> with a JSON body to your address. It
            must start with <code>https://</code>. Only the fields the visitor
            gave are sent:
          </p>
          <Code>{REQUESTS}</Code>
          <p>Two headers come with it:</p>
          <ul className="list-disc pl-5">
            <li>
              <code>x-asko-bot</code>: the id of this bot.
            </li>
            <li>
              <code>x-asko-signature</code>: <code>sha256=</code> and the
              HMAC-SHA256 of the body, in hex, made with the secret. Refuse a
              request whose signature does not match.
            </li>
          </ul>
          <Code>{VERIFY}</Code>
          <p>
            Answer with status 200 and a short text the bot can read out, in any
            language:
          </p>
          <Code>{`{ "answer": "Size 42 in black: 3 left. Size 43: sold out." }`}</Code>
          <p>
            Plain text works too. Answer within 8 seconds and in under 64 KB.
            Any other status, a redirect or no answer in time, and the bot says
            it does not know right now. The bot words the answer for the visitor
            itself, so it need not be polished.
          </p>
        </div>
      </details>
    </section>
  );
}

function Code({ children }: { children: string }) {
  return (
    <pre className="overflow-x-auto rounded-lg bg-slate-900 p-3 text-xs text-slate-100">
      <code>{children}</code>
    </pre>
  );
}
