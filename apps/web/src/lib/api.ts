import {
  type Bot,
  botSchema,
  type ChatRequest,
  type CreateTextSource,
  type CreateUrlSource,
  healthResponseSchema,
  type Source,
  sourceSchema,
  type TranscribeRequest,
  transcribeResponseSchema,
  type UpdateBot,
} from '@asko/shared';
import { API_URL } from './config';

/** The message is written by the API for the user, so it can be shown as it is. */
export class ApiError extends Error {}

async function request(path: string, init?: RequestInit): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api${path}`, init);
  } catch (cause) {
    if (init?.signal?.aborted) throw cause;
    throw new ApiError('The server cannot be reached. Is it running?', {
      cause,
    });
  }
  if (!res.ok) throw new ApiError(await errorMessage(res));
  return res;
}

async function errorMessage(res: Response): Promise<string> {
  const body: unknown = await res.json().catch(() => null);
  if (
    res.status < 500 &&
    body &&
    typeof body === 'object' &&
    'message' in body
  ) {
    const { message } = body;
    if (Array.isArray(message)) return message.join('. ');
    if (typeof message === 'string') return message;
  }
  return 'Something went wrong. Please try again.';
}

function json(method: string, body: unknown): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  };
}

function form(method: string, file: File): RequestInit {
  const body = new FormData();
  body.append('file', file);
  return { method, body };
}

export const api = {
  async health(): Promise<void> {
    healthResponseSchema.parse(await (await request('/health')).json());
  },
  async getBot(botId: string): Promise<Bot> {
    return botSchema.parse(await (await request(`/bots/${botId}`)).json());
  },
  async updateBot(botId: string, changes: UpdateBot): Promise<Bot> {
    const res = await request(`/bots/${botId}`, json('PATCH', changes));
    return botSchema.parse(await res.json());
  },
  async listSources(botId: string): Promise<Source[]> {
    const res = await request(`/bots/${botId}/sources`);
    return sourceSchema.array().parse(await res.json());
  },
  async uploadFile(botId: string, file: File): Promise<void> {
    await request(`/bots/${botId}/sources/files`, form('POST', file));
  },
  async replaceFile(botId: string, sourceId: string, file: File) {
    await request(`/bots/${botId}/sources/${sourceId}/file`, form('PUT', file));
  },
  async addText(botId: string, body: CreateTextSource): Promise<void> {
    await request(`/bots/${botId}/sources/text`, json('POST', body));
  },
  async addUrl(botId: string, body: CreateUrlSource): Promise<void> {
    await request(`/bots/${botId}/sources/url`, json('POST', body));
  },
  async refreshSource(botId: string, sourceId: string): Promise<void> {
    await request(`/bots/${botId}/sources/${sourceId}/refresh`, {
      method: 'POST',
    });
  },
  async deleteSource(botId: string, sourceId: string): Promise<void> {
    await request(`/bots/${botId}/sources/${sourceId}`, { method: 'DELETE' });
  },
  async transcribe(
    body: TranscribeRequest,
    signal: AbortSignal,
  ): Promise<string> {
    const res = await request('/transcribe', { ...json('POST', body), signal });
    return transcribeResponseSchema.parse(await res.json()).text;
  },
  async chat(
    body: ChatRequest,
    signal: AbortSignal,
  ): Promise<ReadableStream<Uint8Array>> {
    const res = await request('/chat-stream', {
      ...json('POST', body),
      signal,
    });
    if (!res.body) throw new ApiError('The answer could not be read.');
    return res.body;
  },
};
