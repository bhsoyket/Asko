'use client';

import { INSIGHT_DAYS, type Insights } from '@asko/shared';
import { useState } from 'react';
import { useInsights } from '@/lib/queries';
import { Alert } from '../ui/alert';

const SERIES = '#257de0';

/** What visitors asked in the last 30 days, and what the bot could not answer. */
export function InsightsPanel() {
  const insights = useInsights();
  if (insights.error) return <Alert>{insights.error.message}</Alert>;
  if (!insights.data) return <p className="text-slate-600">Loading…</p>;
  const data = insights.data;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
      <p className="text-slate-600">
        The last {INSIGHT_DAYS} days, in Bangladesh time. Chats from the
        playground are left out.
      </p>
      <Tiles data={data} />
      <div className="grid gap-4 xl:grid-cols-2">
        <ChartCard
          title="Questions each day"
          bars={data.daily.map((d) => ({
            label: new Date(`${d.date}T00:00:00`).toLocaleDateString(
              undefined,
              { day: 'numeric', month: 'short' },
            ),
            value: d.questions,
            detail:
              d.unanswered > 0 ? `${d.unanswered} not answered` : undefined,
          }))}
          labelEvery={7}
        />
        <ChartCard
          title="Questions by hour of the day"
          bars={data.hours.map((value, hour) => ({
            label: `${String(hour).padStart(2, '0')}:00`,
            value,
          }))}
          labelEvery={6}
        />
      </div>
      <section className="rounded-2xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-4 py-3">
          <h2 className="font-semibold">Questions the bot could not answer</h2>
          <p className="text-sm text-slate-600">
            Your sources do not say these. Add the answers as a source, and the
            bot knows them from then on.
          </p>
        </div>
        {data.unansweredQuestions.length === 0 ? (
          <p className="p-4 text-sm text-slate-600">
            None. Every question had an answer in your sources.
          </p>
        ) : (
          <ul>
            {data.unansweredQuestions.map((q) => (
              <li
                key={`${q.conversationId}-${q.createdAt}`}
                className="flex gap-3 border-b border-slate-100 px-4 py-2 text-sm last:border-0"
              >
                <span className="flex-1">{q.question}</span>
                <span className="whitespace-nowrap text-slate-600">
                  {new Date(q.createdAt).toLocaleDateString(undefined, {
                    day: 'numeric',
                    month: 'short',
                  })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Tiles({ data }: { data: Insights }) {
  const rated = data.liked + data.disliked;
  const tiles = [
    { label: 'Chats', value: data.conversations },
    { label: 'Questions', value: data.questions },
    { label: 'Calls', value: data.calls },
    {
      label: 'Not answered',
      value: data.unanswered,
      note:
        data.questions > 0
          ? `${Math.round((data.unanswered / data.questions) * 100)}% of answers`
          : undefined,
    },
    {
      label: 'Helpful',
      value: rated > 0 ? `${Math.round((data.liked / rated) * 100)}%` : '–',
      note: `${data.liked} 👍 · ${data.disliked} 👎`,
    },
    { label: 'Orders', value: data.orders },
    ...(data.bookings > 0 ? [{ label: 'Bookings', value: data.bookings }] : []),
    { label: 'Want contact', value: data.contacts },
  ];
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
      {tiles.map(({ label, value, note }) => (
        <div
          key={label}
          className="rounded-2xl border border-slate-200 bg-white px-4 py-3"
        >
          <dt className="text-sm text-slate-600">{label}</dt>
          <dd className="text-2xl font-semibold text-slate-900 tabular-nums">
            {value}
          </dd>
          {note && <dd className="text-xs text-slate-600">{note}</dd>}
        </div>
      ))}
    </dl>
  );
}

interface Bar {
  label: string;
  value: number;
  detail?: string | undefined;
}

const WIDTH = 600;
const HEIGHT = 180;
const AXIS = 22;
const GAP = 2;

/** One series of bars, with a tooltip on hover and the numbers as a table. */
function ChartCard({
  title,
  bars,
  labelEvery,
}: {
  title: string;
  bars: Bar[];
  labelEvery: number;
}) {
  const [hover, setHover] = useState<number>();
  const [asTable, setAsTable] = useState(false);
  const max = Math.max(1, ...bars.map((b) => b.value));
  const top = niceTop(max);
  const step = WIDTH / bars.length;
  const plot = HEIGHT - AXIS;
  const shown = hover === undefined ? undefined : bars[hover];

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4">
      <div className="mb-2 flex items-center gap-2">
        <h2 className="flex-1 font-semibold">{title}</h2>
        <button
          type="button"
          aria-pressed={asTable}
          onClick={() => setAsTable(!asTable)}
          className="rounded-lg px-2 py-1 text-sm text-blue-800 hover:bg-slate-100"
        >
          {asTable ? 'Show chart' : 'Show table'}
        </button>
      </div>
      {asTable ? (
        <div className="max-h-56 overflow-y-auto">
          <table className="w-full text-sm">
            <tbody>
              {bars.map((b) => (
                <tr key={b.label} className="border-b border-slate-100">
                  <td className="py-1 text-slate-600">{b.label}</td>
                  <td className="py-1 text-right tabular-nums">{b.value}</td>
                  <td className="py-1 pl-3 text-slate-600">{b.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative">
          <svg
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            className="w-full"
            role="img"
            aria-label={`${title}. Highest: ${max}.`}
            onMouseLeave={() => setHover(undefined)}
          >
            {[0, 0.5, 1].map((f) => (
              <g key={f}>
                <line
                  x1={0}
                  x2={WIDTH}
                  y1={plot - plot * f}
                  y2={plot - plot * f}
                  stroke="#e2e8f0"
                  strokeWidth={1}
                />
                {f > 0 && Number.isInteger(top * f) && (
                  <text
                    x={0}
                    y={plot - plot * f + 12}
                    fontSize={11}
                    fill="#64748b"
                  >
                    {top * f}
                  </text>
                )}
              </g>
            ))}
            {bars.map((b, i) => {
              const h = (b.value / top) * plot;
              const x = i * step + GAP / 2;
              const w = Math.max(1, step - GAP);
              return (
                <g key={b.label}>
                  {b.value > 0 && (
                    <path
                      d={roundedTop(x, plot - h, w, h, Math.min(4, w / 2, h))}
                      fill={SERIES}
                      opacity={hover === undefined || hover === i ? 1 : 0.55}
                    />
                  )}
                  {i % labelEvery === 0 && (
                    <text x={x} y={HEIGHT - 6} fontSize={11} fill="#64748b">
                      {b.label}
                    </text>
                  )}
                  {/* Taller and wider than the bar, so small bars are easy to point at. */}
                  <rect
                    x={i * step}
                    y={0}
                    width={step}
                    height={plot}
                    fill="transparent"
                    onMouseEnter={() => setHover(i)}
                  />
                </g>
              );
            })}
          </svg>
          {shown && hover !== undefined && (
            <div
              className="pointer-events-none absolute top-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm shadow-md"
              style={{
                left: `${((hover + 0.5) / bars.length) * 100}%`,
                transform: `translateX(${hover > bars.length / 2 ? '-105%' : '5%'})`,
              }}
            >
              <p className="text-slate-600">{shown.label}</p>
              <p className="font-semibold tabular-nums">
                {shown.value} {shown.value === 1 ? 'question' : 'questions'}
              </p>
              {shown.detail && <p className="text-slate-600">{shown.detail}</p>}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/** A round number at or above the highest bar, for the top grid line. */
function niceTop(max: number): number {
  const magnitude = 10 ** Math.floor(Math.log10(max));
  for (const m of [1, 2, 5, 10]) {
    if (m * magnitude >= max) return m * magnitude;
  }
  return max;
}

function roundedTop(x: number, y: number, w: number, h: number, r: number) {
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}
