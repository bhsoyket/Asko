import { render } from 'preact';
import { expect, it, vi } from 'vitest';
import { Action } from './actions';
import { textsFor } from './texts';

const texts = textsFor('আসসালামু আলাইকুম');
const conversationId = '00000000-0000-4000-8000-0000000000aa';

function fill(root: HTMLElement, name: string, value: string) {
  const field = root.querySelector<HTMLInputElement | HTMLTextAreaElement>(
    `[name="${name}"]`,
  );
  if (!field) throw new Error(`No field ${name}`);
  field.value = value;
}

it('sends an order with the product filled in, then says thank you', async () => {
  const root = document.createElement('div');
  const sendLead = vi.fn(async () => 'BK-1001');
  const onDone = vi.fn();
  render(
    <Action
      action={{
        kind: 'order',
        product: 'পেশোয়ারি চপ্পল',
        quantity: 2,
        details: '৪২, কালো',
      }}
      done={false}
      texts={texts}
      conversationId={conversationId}
      sendLead={sendLead}
      onDone={onDone}
    />,
    root,
  );
  expect(root.querySelector<HTMLInputElement>('[name="product"]')?.value).toBe(
    'পেশোয়ারি চপ্পল',
  );
  fill(root, 'name', ' রহিম ');
  fill(root, 'phone', '01712345678');
  fill(root, 'address', 'মিরপুর ১০, ঢাকা');
  root.querySelector('form')?.dispatchEvent(new Event('submit'));
  await vi.waitFor(() => expect(onDone).toHaveBeenCalledWith('BK-1001'));
  expect(sendLead).toHaveBeenCalledWith({
    kind: 'order',
    conversationId,
    name: 'রহিম',
    phone: '01712345678',
    email: '',
    address: 'মিরপুর ১০, ঢাকা',
    product: 'পেশোয়ারি চপ্পল',
    quantity: 2,
    details: '৪২, কালো',
    note: '',
  });

  render(
    <Action
      action={{ kind: 'order', product: 'x' }}
      done
      code="BK-1001"
      texts={texts}
      conversationId={conversationId}
      sendLead={sendLead}
      onDone={onDone}
    />,
    root,
  );
  expect(root.textContent).toContain(texts.orderSent);
  expect(root.querySelector('.code')?.textContent).toBe('BK-1001');
});

it('books a day, and a new form keeps the name and phone typed before', async () => {
  const root = document.createElement('div');
  const sendLead = vi.fn(async () => 'OR-1001');
  const bookingId = '00000000-0000-4000-8000-0000000000bb';
  const show = (action: Parameters<typeof Action>[0]['action']) =>
    render(
      <Action
        action={action}
        done={false}
        texts={texts}
        conversationId={bookingId}
        sendLead={sendLead}
        onDone={vi.fn()}
      />,
      root,
    );
  show({ kind: 'booking', item: 'ডা. কামরুল হাসান (কার্ডিওলজি)' });
  const name = root.querySelector<HTMLInputElement>('[name="name"]')!;
  name.value = 'করিম';
  name.dispatchEvent(new Event('input', { bubbles: true }));
  render(null, root);
  show({
    kind: 'booking',
    item: 'ডা. কামরুল হাসান (কার্ডিওলজি)',
    date: '2099-01-02',
    details: 'সন্ধ্যা',
  });
  expect(root.querySelector<HTMLInputElement>('[name="name"]')?.value).toBe(
    'করিম',
  );
  expect(root.querySelector('[name="address"]')).toBeNull();
  fill(root, 'phone', '01712345678');
  root.querySelector('form')?.dispatchEvent(new Event('submit'));
  await vi.waitFor(() => expect(sendLead).toHaveBeenCalled());
  expect(sendLead).toHaveBeenCalledWith({
    kind: 'booking',
    conversationId: bookingId,
    name: 'করিম',
    phone: '01712345678',
    email: '',
    item: 'ডা. কামরুল হাসান (কার্ডিওলজি)',
    date: '2099-01-02',
    details: 'সন্ধ্যা',
    note: '',
  });

  render(
    <Action
      action={{ kind: 'order', product: 'x' }}
      done={false}
      replaced
      texts={texts}
      conversationId={bookingId}
      sendLead={sendLead}
      onDone={vi.fn()}
    />,
    root,
  );
  expect(root.querySelector('form')).toBeNull();
  expect(root.textContent).toBe(texts.replaced);
});

it('keeps the form when sending fails, and links WhatsApp by its digits', async () => {
  const root = document.createElement('div');
  const onDone = vi.fn();
  render(
    <Action
      action={{ kind: 'contact' }}
      done={false}
      texts={texts}
      conversationId={conversationId}
      sendLead={async () => {
        throw new Error('down');
      }}
      onDone={onDone}
    />,
    root,
  );
  expect(root.querySelector('[name="address"]')).toBeNull();
  root.querySelector('form')?.dispatchEvent(new Event('submit'));
  await vi.waitFor(() =>
    expect(root.querySelector('[role="alert"]')?.textContent).toBe(
      texts.formFailed,
    ),
  );
  expect(onDone).not.toHaveBeenCalled();

  render(
    <Action
      action={{ kind: 'whatsapp', number: '+880 1712-345678' }}
      done={false}
      texts={texts}
      conversationId={conversationId}
      sendLead={vi.fn()}
      onDone={onDone}
    />,
    root,
  );
  expect(root.querySelector('a')?.getAttribute('href')).toBe(
    'https://wa.me/8801712345678',
  );
});
