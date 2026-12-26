import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mountWidget, readPreview } from './mount';

const botId = '00000000-0000-4000-8000-000000000001';
const apiUrl = 'https://api.test';
const bot = {
  id: botId,
  name: 'জুতার দোকান',
  themeColor: '#facc15',
  welcomeMessage: 'কী জানতে চান?',
};
const fetchMock =
  vi.fn<(url: string, init?: { body?: string }) => Promise<Response>>();

function respond(answer: () => Response, info: object = bot) {
  fetchMock.mockImplementation(async (url) =>
    url.endsWith('/public') ? Response.json(info) : answer(),
  );
}

const events = (...list: object[]) =>
  new Response(list.map((e) => `data: ${JSON.stringify(e)}\n\n`).join(''));

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  respond(() =>
    events({ type: 'token', text: '**1450** টাকা' }, { type: 'done' }),
  );
});

afterEach(() => {
  document.querySelector('[data-asko-bot]')?.remove();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

async function open() {
  const host = await mountWidget({ botId, apiUrl });
  const root = host?.shadowRoot;
  if (!root) throw new Error('Not mounted');
  const find = (selector: string) => {
    const element = root.querySelector<HTMLElement>(selector);
    if (!element) throw new Error(`${selector} is missing`);
    return element;
  };
  find('.bubble').click();
  await vi.waitFor(() => find('.window'));
  return { root, find };
}

async function ask(
  find: Awaited<ReturnType<typeof open>>['find'],
  text: string,
) {
  const input = find('textarea');
  Object.assign(input, { value: text });
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await vi.waitFor(() =>
    expect(find('.primary').hasAttribute('disabled')).toBe(false),
  );
  find('.primary').click();
}

it('chats inside a shadow root, in the language of the welcome message', async () => {
  const { root, find } = await open();
  expect(document.querySelector('button')).toBeNull();
  expect(find('h2').textContent).toBe(bot.name);
  expect(find('.bot').textContent).toBe(bot.welcomeMessage);
  expect(find('textarea').getAttribute('placeholder')).toBe('আপনার মেসেজ লিখুন');

  await ask(find, 'দাম কত?');
  await vi.waitFor(() =>
    expect(root.querySelectorAll('.bot')[1]?.innerHTML).toBe(
      '<p><strong>1450</strong> টাকা</p>',
    ),
  );
  const [url, init] = fetchMock.mock.calls.at(-1) ?? [];
  expect(url).toBe('https://api.test/api/chat-stream');
  expect(JSON.parse(init?.body ?? '')).toEqual({
    botId,
    message: 'দাম কত?',
    history: [],
    conversationId: expect.stringMatching(/^[\da-f-]{36}$/),
  });
});

it('keeps the chat on the next page of the site', async () => {
  const first = await open();
  await ask(first.find, 'দাম কত?');
  await vi.waitFor(() => expect(sessionStorage.length).toBe(1));
  document.querySelector('[data-asko-bot]')?.remove();

  const second = await open();
  expect(second.root.querySelectorAll('.message')).toHaveLength(3);
  second.find('header button').click();
  await vi.waitFor(() =>
    expect(second.root.querySelectorAll('.message')).toHaveLength(1),
  );
  expect(sessionStorage.length).toBe(0);
});

it('explains a failed answer and asks again', async () => {
  respond(() => events({ type: 'error', code: 'busy' }), {
    ...bot,
    welcomeMessage: 'Hello',
  });
  const { root, find } = await open();
  await ask(find, 'price?');
  await vi.waitFor(() =>
    expect(find('.alert').textContent).toContain('We are very busy'),
  );
  respond(() => events({ type: 'token', text: 'ok' }, { type: 'done' }));
  find('.alert button').click();
  await vi.waitFor(() =>
    expect(root.querySelectorAll('.bot')[1]?.textContent).toBe('ok'),
  );
  expect(root.querySelector('.alert')).toBeNull();
});

it.each([
  [429, 'অল্প সময়ে অনেক মেসেজ এসেছে'],
  [402, 'আমাদের সাথে সরাসরি যোগাযোগ করুন'],
])(
  'tells a visitor why a message was refused with %i',
  async (status, text) => {
    respond(() => new Response('{}', { status }));
    const { find } = await open();
    await ask(find, 'দাম কত?');
    await vi.waitFor(() =>
      expect(find('.alert').textContent.normalize('NFC')).toContain(
        text.normalize('NFC'),
      ),
    );
  },
);

it('shows nothing for an unknown bot, and only one widget on a page', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  fetchMock.mockImplementation(async () => new Response('', { status: 404 }));
  expect(await mountWidget({ botId, apiUrl })).toBeUndefined();
  expect(document.querySelector('[data-asko-bot]')).toBeNull();
  expect(log).toHaveBeenCalled();

  respond(() => events());
  await Promise.all([
    mountWidget({ botId, apiUrl }),
    mountWidget({ botId, apiUrl }),
  ]);
  expect(document.querySelectorAll('[data-asko-bot]')).toHaveLength(1);
});

it('says in the console why a website that is not listed shows no chat', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  fetchMock.mockImplementation(async () => new Response('{}', { status: 403 }));
  expect(await mountWidget({ botId, apiUrl })).toBeUndefined();
  expect(String(log.mock.calls[0]?.[0])).toContain('list of websites');
});

it('reads the settings to try from data-preview, and drops broken ones', () => {
  expect(
    readPreview(
      JSON.stringify({
        name: ' নতুন নাম ',
        themeColor: 'red;}',
        voice: 'Puck',
        systemPrompt: 'Talk like a pirate.',
        other: 'x',
      }),
    ),
  ).toEqual({ name: 'নতুন নাম', voice: 'Puck' });
  expect(readPreview('not json')).toBeUndefined();
  expect(readPreview(undefined)).toBeUndefined();
});
