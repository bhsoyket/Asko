import type {
  BotPreview,
  CallTurn,
  ChatRequest,
  CreateLead,
  CreateLeadResponse,
  PublicBot,
  VoiceSearchResponse,
  VoiceSession,
  VoiceToolResponse,
} from '@asko/shared/browser';

export class HttpError extends Error {
  constructor(readonly status: number) {
    super(`HTTP ${status}`);
  }
}

export interface Api {
  getBot: () => Promise<PublicBot>;
  chat: (
    request: ChatRequest,
    signal: AbortSignal,
  ) => Promise<ReadableStream<Uint8Array>>;
  transcribe: (audio: string, signal: AbortSignal) => Promise<string>;
  startCall: () => Promise<VoiceSession>;
  searchForCall: (callToken: string, query: string) => Promise<string[]>;
  /** Any other tool Gemini called during a call, such as the order form. */
  runCallTool: (
    callToken: string,
    name: string,
    args: Record<string, unknown>,
  ) => Promise<VoiceToolResponse>;
  saveCallTurn: (turn: CallTurn) => Promise<void>;
  /** Gives the code the customer is told, such as OR-1001. */
  sendLead: (lead: DistributiveOmit<CreateLead, 'botId'>) => Promise<string>;
  rate: (
    conversationId: string,
    messageId: number,
    value: 1 | -1 | 0,
  ) => Promise<void>;
}

type DistributiveOmit<T, K extends keyof T> = T extends unknown
  ? Omit<T, K>
  : never;

export function createApi(
  apiUrl: string,
  botId: string,
  preview?: BotPreview,
): Api {
  // Sent with every answer and call, because the server keeps nothing of it.
  const withPreview = preview ? { preview } : {};
  async function request(path: string, init?: RequestInit): Promise<Response> {
    const res = await fetch(`${apiUrl}/api${path}`, init);
    if (!res.ok) throw new HttpError(res.status);
    return res;
  }
  const post = (path: string, body: unknown, signal: AbortSignal) =>
    request(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    });

  return {
    async getBot() {
      const bot: PublicBot = await (
        await request(`/bots/${encodeURIComponent(botId)}/public`)
      ).json();
      return bot;
    },
    async chat(body, signal) {
      const res = await post(
        '/chat-stream',
        { ...body, ...withPreview },
        signal,
      );
      if (!res.body) throw new Error('No answer');
      return res.body;
    },
    async transcribe(audio, signal) {
      const res = await post('/transcribe', { botId, audio }, signal);
      const { text }: { text: string } = await res.json();
      return text;
    },
    async startCall() {
      const res = await post(
        '/voice/session',
        { botId, ...withPreview },
        AbortSignal.timeout(15_000),
      );
      const session: VoiceSession = await res.json();
      return session;
    },
    async searchForCall(callToken, query) {
      const res = await post(
        '/voice/search',
        { callToken, query },
        AbortSignal.timeout(10_000),
      );
      const { results }: VoiceSearchResponse = await res.json();
      return results;
    },
    async runCallTool(callToken, name, args) {
      const res = await post(
        '/voice/tool',
        { callToken, name, args },
        AbortSignal.timeout(15_000),
      );
      const result: VoiceToolResponse = await res.json();
      return result;
    },
    async saveCallTurn(turn) {
      await post('/voice/turn', turn, AbortSignal.timeout(10_000));
    },
    async sendLead(lead) {
      const res = await post(
        '/leads',
        { ...lead, botId },
        AbortSignal.timeout(15_000),
      );
      const { code }: CreateLeadResponse = await res.json();
      return code;
    },
    async rate(conversationId, messageId, value) {
      await post(
        '/feedback',
        { conversationId, messageId, value },
        AbortSignal.timeout(10_000),
      );
    },
  };
}
