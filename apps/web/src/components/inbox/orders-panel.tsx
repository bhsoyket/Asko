'use client';

import type { Lead, LeadKind, LeadStatus } from '@asko/shared';
import { Download, MessagesSquare, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { api } from '@/lib/api';
import {
  useCurrentBot,
  useDeleteLead,
  useLeads,
  useSetLeadStatus,
} from '@/lib/queries';
import { Alert } from '../ui/alert';
import { Button } from '../ui/button';
import { Dialog } from '../ui/dialog';

const STATUSES: { id: LeadStatus; label: string }[] = [
  { id: 'new', label: 'New' },
  { id: 'in_progress', label: 'In progress' },
  { id: 'done', label: 'Done' },
  { id: 'cancelled', label: 'Cancelled' },
];

const STATUS_CLASS: Record<LeadStatus, string> = {
  new: 'border-blue-300 bg-blue-50 text-blue-900',
  in_progress: 'border-amber-300 bg-amber-50 text-amber-950',
  done: 'border-green-300 bg-green-50 text-green-900',
  cancelled: 'border-slate-300 bg-slate-50 text-slate-600',
};

const SECTIONS: { kind: LeadKind; title: string; empty: string }[] = [
  {
    kind: 'order',
    title: 'Orders',
    empty:
      'No orders yet. When a visitor wants to buy, the bot shows a form for name, phone and address, and the order shows here.',
  },
  {
    kind: 'booking',
    title: 'Bookings',
    empty:
      'No bookings yet. When a visitor wants an appointment, a bed or a table, the bot shows a form for name, phone and the day.',
  },
  {
    kind: 'contact',
    title: 'Want to be contacted',
    empty:
      'Nobody yet. When a visitor asks for a person and no WhatsApp number is set, the bot takes their number and it shows here.',
  },
];

const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });

const day = (date: string) =>
  date
    ? new Date(`${date}T00:00:00`).toLocaleDateString(undefined, {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : '';

/** Orders, bookings and call-back requests that visitors left in the chat. */
export function OrdersPanel({
  onOpenChat,
}: {
  onOpenChat: (conversationId: string) => void;
}) {
  const { id } = useCurrentBot();
  const leads = useLeads();
  const [openId, setOpenId] = useState<string>();
  const [downloadError, setDownloadError] = useState<string>();
  const open = leads.data?.find((l) => l.id === openId);

  async function download() {
    setDownloadError(undefined);
    try {
      const blob = await api.leadsCsv(id);
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `asko-orders-${new Date().toISOString().slice(0, 10)}.csv`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
    } catch (error) {
      setDownloadError(
        error instanceof Error ? error.message : 'It could not be downloaded.',
      );
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
      <div className="flex flex-wrap items-center gap-3">
        <p className="flex-1 text-slate-600">
          You also get an email for each one, and new ones show here by
          themselves. Click a row to see everything.
        </p>
        <Button onClick={() => void download()}>
          <Download className="size-4" aria-hidden />
          Download all (CSV)
        </Button>
      </div>
      {downloadError && <Alert>{downloadError}</Alert>}
      {leads.error && <Alert>{leads.error.message}</Alert>}
      {leads.isPending && <p className="text-slate-600">Loading…</p>}
      {leads.data &&
        SECTIONS.map(({ kind, title, empty }) => {
          const rows = leads.data.filter((l) => l.kind === kind);
          // A shop without bookings need not see an empty list of them.
          if (kind === 'booking' && rows.length === 0) return null;
          return (
            <section
              key={kind}
              className="rounded-2xl border border-slate-200 bg-white"
            >
              <h2 className="border-b border-slate-200 px-4 py-3 font-semibold">
                {title}{' '}
                <span className="font-normal text-slate-600">
                  ({rows.length})
                </span>
              </h2>
              {rows.length === 0 ? (
                <p className="p-4 text-sm text-slate-600">{empty}</p>
              ) : (
                <div className="overflow-x-auto">
                  <LeadTable kind={kind} leads={rows} onOpen={setOpenId} />
                </div>
              )}
            </section>
          );
        })}
      {open && (
        <LeadDetails
          lead={open}
          onClose={() => setOpenId(undefined)}
          onOpenChat={onOpenChat}
        />
      )}
    </div>
  );
}

/** What was ordered or booked, in one line. */
function itemOf(lead: Lead): string {
  if (lead.kind === 'contact') return '';
  return [lead.product, lead.details].filter(Boolean).join(' · ');
}

function LeadTable({
  kind,
  leads,
  onOpen,
}: {
  kind: LeadKind;
  leads: Lead[];
  onOpen: (id: string) => void;
}) {
  const setStatus = useSetLeadStatus();
  const error = setStatus.error;
  const head = 'px-4 py-2 font-medium';
  return (
    <>
      {error && (
        <div className="p-3">
          <Alert>{error.message}</Alert>
        </div>
      )}
      <table className="w-full min-w-[760px] text-left text-sm">
        <thead className="text-slate-600">
          <tr className="border-b border-slate-200">
            <th className={head}>No.</th>
            <th className={head}>When</th>
            <th className={head}>Customer</th>
            {kind === 'order' && <th className={head}>Product</th>}
            {kind === 'order' && <th className={`${head} text-right`}>Qty</th>}
            {kind === 'booking' && <th className={head}>For</th>}
            {kind === 'booking' && <th className={head}>Day</th>}
            {kind === 'contact' && <th className={head}>Message</th>}
            <th className={head}>Status</th>
          </tr>
        </thead>
        <tbody>
          {leads.map((lead) => (
            <tr
              key={lead.id}
              onClick={({ target }) => {
                // The status menu, the links and the button work on their own.
                if (
                  target instanceof Element &&
                  !target.closest('select, a, button')
                ) {
                  onOpen(lead.id);
                }
              }}
              className="cursor-pointer border-b border-slate-100 align-top hover:bg-slate-50"
            >
              <td className="px-4 py-3 font-mono font-medium whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => onOpen(lead.id)}
                  className="text-blue-800 underline"
                  aria-label={`Details of ${lead.code}`}
                >
                  {lead.code}
                </button>
              </td>
              <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                {when(lead.createdAt)}
              </td>
              <td className="px-4 py-3">
                <p className="font-medium">{lead.name}</p>
                <a
                  href={`tel:${lead.phone.replace(/[\s-]/g, '')}`}
                  className="text-blue-800 underline"
                >
                  {lead.phone}
                </a>
              </td>
              {kind !== 'contact' && (
                <td className="max-w-64 px-4 py-3">{itemOf(lead)}</td>
              )}
              {kind === 'order' && (
                <td className="px-4 py-3 text-right font-medium tabular-nums">
                  {lead.quantity ?? 1}
                </td>
              )}
              {kind === 'booking' && (
                <td className="px-4 py-3 whitespace-nowrap">
                  {day(lead.date)}
                </td>
              )}
              {kind === 'contact' && (
                <td className="max-w-64 truncate px-4 py-3 text-slate-700">
                  {lead.note}
                </td>
              )}
              <td className="px-4 py-3">
                <StatusSelect
                  lead={lead}
                  disabled={setStatus.isPending}
                  onChange={(status) =>
                    setStatus.mutate({ leadId: lead.id, status })
                  }
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function StatusSelect({
  lead,
  disabled,
  onChange,
}: {
  lead: Lead;
  disabled: boolean;
  onChange: (status: LeadStatus) => void;
}) {
  return (
    <select
      aria-label={`Status of ${lead.code}`}
      value={lead.status}
      disabled={disabled}
      onChange={(event) => {
        const status = STATUSES.find((s) => s.id === event.target.value)?.id;
        if (status) onChange(status);
      }}
      className={`rounded-lg border px-2 py-1 text-sm font-medium ${STATUS_CLASS[lead.status]}`}
    >
      {STATUSES.map(({ id, label }) => (
        <option key={id} value={id}>
          {label}
        </option>
      ))}
    </select>
  );
}

const KIND_TITLE: Record<LeadKind, string> = {
  order: 'Order',
  booking: 'Booking',
  contact: 'Wants to be contacted',
};

function LeadDetails({
  lead,
  onClose,
  onOpenChat,
}: {
  lead: Lead;
  onClose: () => void;
  onOpenChat: (conversationId: string) => void;
}) {
  const setStatus = useSetLeadStatus();
  const remove = useDeleteLead();
  const { conversationId } = lead;
  const rows: [string, React.ReactNode][] = [
    ['Received', when(lead.createdAt)],
    ['Name', lead.name],
    [
      'Phone',
      <a
        key="phone"
        href={`tel:${lead.phone.replace(/[\s-]/g, '')}`}
        className="text-blue-800 underline"
      >
        {lead.phone}
      </a>,
    ],
    ['Email', lead.email],
    [lead.kind === 'booking' ? 'For' : 'Product', lead.product],
    ['Quantity', lead.kind === 'order' ? String(lead.quantity ?? 1) : ''],
    [lead.kind === 'booking' ? 'Wishes' : 'Size, colour', lead.details],
    ['Day', day(lead.date)],
    ['Address', lead.address],
    ['Note', lead.note],
  ];
  return (
    <Dialog title={`${KIND_TITLE[lead.kind]} ${lead.code}`} onClose={onClose}>
      <dl className="grid grid-cols-[7rem_1fr] gap-x-3 gap-y-2 text-sm">
        {rows
          .filter(([, value]) => value)
          .map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-slate-600">{label}</dt>
              <dd className="break-words whitespace-pre-wrap">{value}</dd>
            </div>
          ))}
        <dt className="self-center text-slate-600">Status</dt>
        <dd>
          <StatusSelect
            lead={lead}
            disabled={setStatus.isPending}
            onChange={(status) => setStatus.mutate({ leadId: lead.id, status })}
          />
        </dd>
      </dl>
      {(setStatus.error ?? remove.error) && (
        <div className="mt-3">
          <Alert>{(setStatus.error ?? remove.error)?.message}</Alert>
        </div>
      )}
      <div className="mt-5 flex flex-wrap items-center gap-2">
        {conversationId && (
          <Button
            onClick={() => {
              onClose();
              onOpenChat(conversationId);
            }}
          >
            <MessagesSquare className="size-4" aria-hidden />
            Open the chat
          </Button>
        )}
        <Button
          variant="ghost"
          disabled={remove.isPending}
          onClick={() => {
            if (confirm(`Delete ${lead.code}? It cannot be undone.`)) {
              remove.mutate(lead.id, { onSuccess: onClose });
            }
          }}
        >
          <Trash2 className="size-4" aria-hidden />
          Delete
        </Button>
        <Button variant="primary" className="ml-auto" onClick={onClose}>
          Close
        </Button>
      </div>
    </Dialog>
  );
}
