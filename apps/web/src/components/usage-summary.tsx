'use client';

import { useUsage } from '@/lib/queries';

const numbers = new Intl.NumberFormat('en');

/** What all bots of this account have used this month. */
export function UsageSummary() {
  const { data } = useUsage();
  // The bots below matter more than this, so a failure here stays quiet.
  if (!data) return null;
  const renewsOn = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(data.renewsOn));

  return (
    <section
      aria-labelledby="usage-title"
      className="mt-8 rounded-2xl border border-slate-200 bg-white p-4"
    >
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 id="usage-title" className="font-semibold">
          Used this month
        </h2>
        <p className="text-sm text-slate-600">Starts again on {renewsOn}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Meter
          label="Messages"
          hint="Questions to all your bots, also your own in the test chat."
          usedUp="Your bots do not answer until then."
          {...data.messages}
        />
        <Meter
          label="New knowledge"
          hint="Chunks read from sources. Reading a source again counts again."
          usedUp="You cannot add or update sources until then."
          {...data.chunks}
        />
      </div>
    </section>
  );
}

function Meter({
  label,
  hint,
  usedUp,
  used,
  limit,
}: {
  label: string;
  hint: string;
  usedUp: string;
  used: number;
  limit: number;
}) {
  const share = Math.min(used / limit, 1);
  const color =
    share === 1 ? 'bg-red-700' : share >= 0.8 ? 'bg-amber-600' : 'bg-blue-700';
  return (
    <div>
      <p className="flex justify-between gap-2 text-sm">
        <span className="font-medium">{label}</span>
        <span>
          {numbers.format(used)} of {numbers.format(limit)}
        </span>
      </p>
      <div
        aria-hidden
        className="my-1.5 h-2 overflow-hidden rounded-full bg-slate-200"
      >
        <div
          className={`h-full rounded-full ${color}`}
          style={{ width: `${share * 100}%` }}
        />
      </div>
      {share === 1 ? (
        <p className="text-sm text-red-800">Used up. {usedUp}</p>
      ) : share >= 0.8 ? (
        <p className="text-sm text-amber-800">Almost used up. {hint}</p>
      ) : (
        <p className="text-sm text-slate-600">{hint}</p>
      )}
    </div>
  );
}
