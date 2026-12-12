import {
  type Bot,
  botSchema,
  type BotSite,
  botSiteSchema,
  type BotSummary,
  botSummarySchema,
  type ChatRequest,
  type CreateBot,
  type CreateTextSource,
  type CreateUrlSource,
  healthResponseSchema,
  type Login,
  type ResetPassword,
  sessionSchema,
  type SignUp,
  type Source,
  sourceSchema,
  type TranscribeRequest,
  transcribeResponseSchema,
  type UpdateBot,
  type Usage,
  usageSchema,
  type User,
} from '@asko/shared';
import { DASHBOARD_API_URL } from './config';

/** The message is written by the API for the user, so it can be shown as it is. */
export class ApiError extends Error {
  constructor(
    message: string,
    /** Missing when the server could not be reached. */
    readonly status?: number,
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}

async function request(path: string, init?: RequestInit): Promise<Response> {
  let res: Response;
  try {
    // The login is a cookie, and the API may run on another port or subdomain.
    res = await fetch(`${DASHBOARD_API_URL}/api${path}`, {
      credentials: 'include',
      ...init,
    });
  } catch (cause) {
    if (init?.signal?.aborted) throw cause;
    throw new ApiError(
      'The server cannot be reached. Is it running?',
      undefined,
      { cause },
    );
  }
  if (!res.ok) throw new ApiError(await errorMessage(res), res.status);
  return res;
}

async function errorMessage(res: Response): Promise<string> {
  const body: unknown = await res.json().catch(() => null);
  if (
    // 503 is ours: it says that the AI is busy.
    (res.status < 500 || res.status === 503) &&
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

async function enter(
  path: 'login' | 'signup' | 'reset-password',
  body: Login | ResetPassword,
): Promise<User> {
  const res = await request(`/auth/${path}`, json('POST', body));
  const { user } = sessionSchema.parse(await res.json());
  if (!user) throw new ApiError('Something went wrong. Please try again.');
  return user;
}

/** For the calls that the widget makes too. They are open to every website. */
const asVisitor = { credentials: 'omit' } as const;

export const api = {
  async health(): Promise<void> {
    healthResponseSchema.parse(await (await request('/health')).json());
  },
  async session(): Promise<User | null> {
    const res = await request('/auth/session');
    return sessionSchema.parse(await res.json()).user;
  },
  signUp: (body: SignUp) => enter('signup', body),
  logIn: (body: Login) => enter('login', body),
  async verifyEmail(token: string): Promise<void> {
    await request('/auth/verify-email', json('POST', { token }));
  },
  async resendVerification(): Promise<void> {
    await request('/auth/resend-verification', { method: 'POST' });
  },
  async forgotPassword(email: string): Promise<void> {
    await request('/auth/forgot-password', json('POST', { email }));
  },
  resetPassword: (body: ResetPassword) => enter('reset-password', body),
  async logOut(): Promise<void> {
    await request('/auth/logout', { method: 'POST' });
  },
  async usage(): Promise<Usage> {
    return usageSchema.parse(await (await request('/usage')).json());
  },
  async listBots(): Promise<BotSummary[]> {
    const res = await request('/bots');
    return botSummarySchema.array().parse(await res.json());
  },
  async createBot(body: CreateBot): Promise<Bot> {
    const res = await request('/bots', json('POST', body));
    return botSchema.parse(await res.json());
  },
  async updateBot(botId: string, changes: UpdateBot): Promise<Bot> {
    const res = await request(`/bots/${botId}`, json('PATCH', changes));
    return botSchema.parse(await res.json());
  },
  async listSites(botId: string): Promise<BotSite[]> {
    const res = await request(`/bots/${botId}/sites`);
    return botSiteSchema.array().parse(await res.json());
  },
  async deleteBot(botId: string): Promise<void> {
    await request(`/bots/${botId}`, { method: 'DELETE' });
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
    const res = await request('/transcribe', {
      ...json('POST', body),
      ...asVisitor,
      signal,
    });
    return transcribeResponseSchema.parse(await res.json()).text;
  },
  async chat(
    body: ChatRequest,
    signal: AbortSignal,
  ): Promise<ReadableStream<Uint8Array>> {
    const res = await request('/chat-stream', {
      ...json('POST', body),
      ...asVisitor,
      signal,
    });
    if (!res.body) throw new ApiError('The answer could not be read.');
    return res.body;
  },
};
