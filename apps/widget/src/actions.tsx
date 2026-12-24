import type { ChatAction } from '@asko/shared/browser';
import { useState } from 'preact/hooks';
import type { Api } from './api';
import { Icon } from './icons';
import type { Texts } from './texts';

type SendLead = Api['sendLead'];
type Form = Exclude<ChatAction, { kind: 'whatsapp' }>;

/**
 * What the visitor typed about themselves, for each chat. A changed order comes as a
 * new form, and the name and phone should not have to be typed again.
 */
const drafts = new Map<string, Record<string, string>>();
const REMEMBERED = new Set(['name', 'phone', 'email', 'address']);

/** What the bot asked to show under its answer: a form or a button. */
export function Action({
  action,
  done,
  code,
  replaced,
  texts,
  conversationId,
  sendLead,
  onDone,
}: {
  action: ChatAction;
  done: boolean;
  code?: string | undefined;
  replaced?: boolean | undefined;
  texts: Texts;
  conversationId: string;
  sendLead: SendLead;
  onDone: (code: string) => void;
}) {
  if (action.kind === 'whatsapp') {
    const digits = action.number.replace(/\D/g, '');
    return (
      <a
        class="whatsapp"
        href={`https://wa.me/${digits}`}
        target="_blank"
        rel="noopener noreferrer"
      >
        <Icon name="chat" />
        {texts.whatsapp}
      </a>
    );
  }
  if (done) {
    return (
      <div class="lead-done" role="status">
        <Icon name="check" />
        <div>
          <p>
            {action.kind === 'order'
              ? texts.orderSent
              : action.kind === 'booking'
                ? texts.bookingSent
                : texts.contactSent}
          </p>
          {code && (
            <p>
              {texts.yourCode} <strong class="code">{code}</strong>
              <br />
              <small>{texts.codeHint}</small>
            </p>
          )}
        </div>
      </div>
    );
  }
  if (replaced) return <p class="lead-replaced">{texts.replaced}</p>;
  return (
    <LeadForm
      action={action}
      texts={texts}
      conversationId={conversationId}
      sendLead={sendLead}
      onDone={onDone}
    />
  );
}

/** Today in the visitor's own time zone, as a date input wants it. */
function today(): string {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return now.toISOString().slice(0, 10);
}

const TITLES = {
  order: 'orderTitle',
  booking: 'bookingTitle',
  contact: 'contactTitle',
} as const;
const SEND = {
  order: 'sendOrder',
  booking: 'sendBooking',
  contact: 'sendContact',
} as const;

function LeadForm({
  action,
  texts,
  conversationId,
  sendLead,
  onDone,
}: {
  action: Form;
  texts: Texts;
  conversationId: string;
  sendLead: SendLead;
  onDone: (code: string) => void;
}) {
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(false);
  const draft = drafts.get(conversationId) ?? {};
  const remember = (name: string, value: string) => {
    if (!REMEMBERED.has(name)) return;
    drafts.set(conversationId, {
      ...drafts.get(conversationId),
      [name]: value,
    });
  };

  async function submit(form: HTMLFormElement) {
    const data = new FormData(form);
    const field = (name: string) => {
      const value = data.get(name);
      return typeof value === 'string' ? value.trim() : '';
    };
    setSending(true);
    setFailed(false);
    try {
      const common = {
        conversationId,
        name: field('name'),
        phone: field('phone'),
        email: field('email'),
        note: field('note'),
      };
      const code = await sendLead(
        action.kind === 'order'
          ? {
              ...common,
              kind: 'order',
              address: field('address'),
              product: field('product'),
              quantity: Number.parseInt(field('quantity'), 10) || 1,
              details: field('details'),
            }
          : action.kind === 'booking'
            ? {
                ...common,
                kind: 'booking',
                item: field('item'),
                date: field('date'),
                details: field('details'),
              }
            : { ...common, kind: 'contact' },
      );
      onDone(code);
    } catch {
      setFailed(true);
    } finally {
      setSending(false);
    }
  }

  return (
    <form
      class="lead-form"
      onSubmit={(event) => {
        event.preventDefault();
        void submit(event.currentTarget);
      }}
      onInput={({ target }) => {
        if (
          target instanceof HTMLInputElement ||
          target instanceof HTMLTextAreaElement
        ) {
          remember(target.name, target.value);
        }
      }}
    >
      <strong>{texts[TITLES[action.kind]]}</strong>
      {action.kind === 'contact' && <p>{texts.contactIntro}</p>}
      {action.kind === 'order' && (
        <>
          <div class="row">
            <Field
              label={texts.product}
              name="product"
              value={action.product}
              required
              maxLength={200}
            />
            <Field
              label={texts.quantity}
              name="quantity"
              type="number"
              value={String(action.quantity ?? 1)}
              min={1}
              max={999}
              required
            />
          </div>
          <Field
            label={texts.details}
            name="details"
            value={action.details ?? ''}
            maxLength={200}
          />
        </>
      )}
      {action.kind === 'booking' && (
        <>
          <Field
            label={texts.bookingItem}
            name="item"
            value={action.item}
            required
            maxLength={200}
          />
          <Field
            label={texts.date}
            name="date"
            type="date"
            value={action.date ?? ''}
            min={today()}
            required
          />
          <Field
            label={texts.bookingDetails}
            name="details"
            value={action.details ?? ''}
            maxLength={200}
          />
        </>
      )}
      <Field
        label={texts.name}
        name="name"
        value={draft.name}
        autoComplete="name"
        required
        maxLength={100}
      />
      <Field
        label={texts.phone}
        name="phone"
        value={draft.phone}
        type="tel"
        autoComplete="tel"
        required
        pattern="\+?[\d\s\-]{6,25}"
      />
      <Field
        label={texts.email}
        name="email"
        value={draft.email}
        type="email"
        autoComplete="email"
        maxLength={254}
      />
      {action.kind === 'order' && (
        <Field
          label={texts.address}
          name="address"
          value={draft.address}
          autoComplete="street-address"
          multiline
          required
          minLength={5}
          maxLength={500}
        />
      )}
      <Field
        label={action.kind === 'contact' ? texts.message : texts.note}
        name="note"
        multiline
        maxLength={1000}
      />
      {failed && (
        <p class="form-error" role="alert">
          {texts.formFailed}
        </p>
      )}
      <button type="submit" class="primary" disabled={sending}>
        {sending ? texts.sending : texts[SEND[action.kind]]}
      </button>
    </form>
  );
}

interface FieldProps {
  label: string;
  name: string;
  value?: string | undefined;
  multiline?: boolean;
  type?: 'text' | 'tel' | 'email' | 'number' | 'date';
  autoComplete?: string;
  required?: boolean;
  pattern?: string;
  min?: number | string;
  max?: number;
  minLength?: number;
  maxLength?: number;
}

function Field({
  label,
  name,
  value,
  multiline,
  type = 'text',
  autoComplete,
  required,
  pattern,
  min,
  max,
  minLength,
  maxLength,
}: FieldProps) {
  const limits = { name, required, minLength, maxLength, autoComplete };
  return (
    <label>
      <span>{label}</span>
      {multiline ? (
        <textarea rows={2} defaultValue={value} {...limits} />
      ) : type === 'number' || type === 'date' ? (
        <input
          type={type}
          defaultValue={value}
          min={min}
          max={max}
          {...limits}
        />
      ) : (
        <input
          type={type}
          list={undefined}
          defaultValue={value}
          pattern={pattern}
          {...limits}
        />
      )}
    </label>
  );
}
