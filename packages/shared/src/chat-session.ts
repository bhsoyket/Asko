import type { ChatMessage, ChatRequest } from './chat.js';
import type { ChatAction } from './inbox.js';
import { readChatEvents } from './chat-stream.js';
import { Store } from './store.js';

export interface SessionMessage extends ChatMessage {
  id: string;
  /** Base64, as a chat request takes it. */
  image?: string | undefined;
  streaming?: boolean;
  error?: string | undefined;
  /** Forms or buttons under an answer, such as the order form. */
  actions?: ChatAction[] | undefined;
  /** The form was sent, so it shows a thank-you in its place. */
  actionDone?: boolean | undefined;
  /** What the visitor was told after sending the form, such as OR-1001. */
  actionCode?: string | undefined;
  /** A newer form of the same kind took its place before it was sent. */
  actionReplaced?: boolean | undefined;
  /** The id the server kept the answer under, for 👍 and 👎. */
  savedId?: number | undefined;
  feedback?: 1 | -1 | undefined;
}

export interface ChatSessionOptions {
  botId: string;
  /** Sends the question and returns the stream of the answer. */
  open: (
    request: ChatRequest,
    signal: AbortSignal,
  ) => Promise<ReadableStream<Uint8Array>>;
  /** The text a visitor sees for an error. `cause` is there when `open` threw it. */
  describeError: (code: 'busy' | 'failed', cause?: unknown) => string;
  messages?: SessionMessage[];
  /** Continues a conversation that the server keeps. A new one starts otherwise. */
  conversationId?: string | undefined;
  /** Sends 👍 (1), 👎 (-1) or takes it back (0). */
  rate?: (
    conversationId: string,
    messageId: number,
    value: 1 | -1 | 0,
  ) => Promise<void>;
}

const HISTORY_SENT = 10;

/** One conversation. The dashboard and the widget show it, each in its own way. */
export class ChatSession extends Store<readonly SessionMessage[]> {
  private running: AbortController | undefined;
  private lastId = 0;
  private conversation: string;

  constructor(private readonly options: ChatSessionOptions) {
    super(options.messages ?? []);
    this.conversation = options.conversationId ?? newConversationId();
  }

  /** Sent with every question, so the owner can read the chat. */
  get conversationId(): string {
    return this.conversation;
  }

  get streaming(): boolean {
    return this.get().at(-1)?.streaming === true;
  }

  send(text: string, image?: string): Promise<void> {
    return this.run(this.get(), text, image);
  }

  /** Asks the last question again in place of the failed answer. */
  async retry(): Promise<void> {
    const messages = this.get();
    const index = messages.findLastIndex((m) => m.role === 'user');
    const question = messages[index];
    if (!question) return;
    await this.run(messages.slice(0, index), question.content, question.image);
  }

  /** Keeps what has arrived so far. */
  stop(): void {
    this.running?.abort();
    this.set(
      this.get()
        .filter((m) => !m.streaming || m.content)
        .map((m) => ({ ...m, streaming: false })),
    );
  }

  /** A form under its own message, such as when the visitor taps "Order" on a picture. */
  showAction(action: ChatAction): void {
    const id = this.nextId();
    this.set([
      ...retireForms(this.get(), action, id),
      { id, role: 'assistant', content: '', actions: [action] },
    ]);
  }

  /** The form under this message was sent, and the server gave it this code. */
  markActionDone(id: string, code?: string): void {
    this.update(id, (m) => ({ ...m, actionDone: true, actionCode: code }));
  }

  /** Shown at once, and taken back if the server did not take it. */
  async rate(id: string, value: 1 | -1): Promise<void> {
    const message = this.get().find((m) => m.id === id);
    if (!message?.savedId || !this.options.rate) return;
    const next = message.feedback === value ? undefined : value;
    this.update(id, (m) => ({ ...m, feedback: next }));
    try {
      await this.options.rate(this.conversation, message.savedId, next ?? 0);
    } catch {
      this.update(id, (m) => ({ ...m, feedback: message.feedback }));
    }
  }

  /** For what was said in a call, so that a typed question can follow on from it. */
  add(role: SessionMessage['role'], content: string): void {
    const text = content.trim();
    if (!text) return;
    this.set([...this.get(), { id: this.nextId(), role, content: text }]);
  }

  clear(): void {
    this.running?.abort();
    this.conversation = newConversationId();
    this.set([]);
  }

  private update(id: string, change: (m: SessionMessage) => SessionMessage) {
    this.set(this.get().map((m) => (m.id === id ? change(m) : m)));
  }

  private async run(
    earlier: readonly SessionMessage[],
    text: string,
    image: string | undefined,
  ): Promise<void> {
    this.running?.abort();
    const controller = new AbortController();
    this.running = controller;

    const answerId = this.nextId();
    this.set([
      ...earlier,
      { id: this.nextId(), role: 'user', content: text, image },
      { id: answerId, role: 'assistant', content: '', streaming: true },
    ]);
    const update = (change: (message: SessionMessage) => SessionMessage) =>
      this.set(this.get().map((m) => (m.id === answerId ? change(m) : m)));
    const finish = (error?: string) =>
      update((m) => ({ ...m, streaming: false, error }));

    const { botId, open, describeError } = this.options;
    try {
      const body = await open(
        {
          botId,
          message: text,
          image,
          history: toHistory(earlier),
          conversationId: this.conversation,
        },
        controller.signal,
      );
      for await (const event of readChatEvents(body)) {
        if (controller.signal.aborted) return;
        if (event.type === 'token') {
          update((m) => ({ ...m, content: m.content + event.text }));
        } else if (event.type === 'action') {
          this.set(retireForms(this.get(), event.action, answerId));
          update((m) => ({
            ...m,
            actions: [...(m.actions ?? []), event.action],
          }));
        } else if (event.type === 'saved') {
          update((m) => ({ ...m, savedId: event.id }));
        } else {
          finish(
            event.type === 'error' ? describeError(event.code) : undefined,
          );
        }
      }
    } catch (cause) {
      if (!controller.signal.aborted) finish(describeError('failed', cause));
    }
  }

  /** Not crypto.randomUUID, which browsers leave out on pages without HTTPS. */
  private nextId(): string {
    const taken = new Set(this.get().map((m) => m.id));
    do this.lastId++;
    while (taken.has(String(this.lastId)));
    return String(this.lastId);
  }
}

function toHistory(messages: readonly SessionMessage[]): ChatMessage[] {
  return messages
    .filter((m) => (m.content.trim() || m.image) && !m.error)
    .slice(-HISTORY_SENT)
    .map(({ role, content, image }) => ({
      role,
      // The photo itself is not sent again. The answer to it says what it showed.
      content: `${image ? '[Photo] ' : ''}${content}`.slice(0, 10_000).trim(),
    }));
}

/** A v4 UUID. crypto.randomUUID is missing on pages without HTTPS, this is not. */
/**
 * A changed order or booking comes as a new form. The older one of the same kind,
 * if not yet sent, steps back, so only one can be sent.
 */
function retireForms(
  messages: readonly SessionMessage[],
  action: ChatAction,
  keepId: string,
): SessionMessage[] {
  if (action.kind !== 'order' && action.kind !== 'booking')
    return [...messages];
  return messages.map((m) =>
    m.id !== keepId &&
    !m.actionDone &&
    !m.actionReplaced &&
    m.actions?.some((a) => a.kind === action.kind)
      ? { ...m, actionReplaced: true }
      : m,
  );
}

export function newConversationId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
