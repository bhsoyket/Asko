import type {
  ChatRequest,
  PublicBot,
  VoiceSearchResponse,
  VoiceSession,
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
}

export function createApi(apiUrl: string, botId: string): Api {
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
      const res = await post('/chat-stream', body, signal);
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
        { botId },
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
  };
}
