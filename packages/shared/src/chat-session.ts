import type { ChatMessage, ChatRequest } from './chat.js';
import { readChatEvents } from './chat-stream.js';
import { Store } from './store.js';

export interface SessionMessage extends ChatMessage {
  id: string;
  /** Base64, as a chat request takes it. */
  image?: string | undefined;
  streaming?: boolean;
  error?: string | undefined;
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
}

const HISTORY_SENT = 10;

/** One conversation. The dashboard and the widget show it, each in its own way. */
export class ChatSession extends Store<readonly SessionMessage[]> {
  private running: AbortController | undefined;
  private lastId = 0;

  constructor(private readonly options: ChatSessionOptions) {
    super(options.messages ?? []);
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

  /** For what was said in a call, so that a typed question can follow on from it. */
  add(role: SessionMessage['role'], content: string): void {
    const text = content.trim();
    if (!text) return;
    this.set([...this.get(), { id: this.nextId(), role, content: text }]);
  }

  clear(): void {
    this.running?.abort();
    this.set([]);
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
        { botId, message: text, image, history: toHistory(earlier) },
        controller.signal,
      );
      for await (const event of readChatEvents(body)) {
        if (controller.signal.aborted) return;
        if (event.type === 'token') {
          update((m) => ({ ...m, content: m.content + event.text }));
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
