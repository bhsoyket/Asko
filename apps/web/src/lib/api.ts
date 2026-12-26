import {
  type Bot,
  botSchema,
  type BotSite,
  botSiteSchema,
  type BotSummary,
  botSummarySchema,
  type ConversationFilter,
  type ConversationPage,
  conversationPageSchema,
  type CreateBot,
  type CreateTextSource,
  type CreateUrlSource,
  type DemoBot,
  demoBotSchema,
  type Insights,
  insightsSchema,
  type Lead,
  type LeadKind,
  leadSchema,
  type LeadStatus,
  type Login,
  type ResetPassword,
  sessionSchema,
  type SignUp,
  type Source,
  sourceSchema,
  type StoredMessage,
  storedMessageSchema,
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

export const api = {
  /** The settings of an example bot on the home page. Needs no login. */
  async demoBot(botId: string): Promise<DemoBot> {
    const res = await request(`/bots/${botId}/demo-settings`);
    return demoBotSchema.parse(await res.json());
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
  async newOrderApiSecret(botId: string): Promise<Bot> {
    const res = await request(`/bots/${botId}/order-api-secret`, {
      method: 'POST',
    });
    return botSchema.parse(await res.json());
  },
  async listConversations(
    botId: string,
    filter: ConversationFilter,
    before?: string,
  ): Promise<ConversationPage> {
    const query = new URLSearchParams({ filter });
    if (before) query.set('before', before);
    const res = await request(`/bots/${botId}/conversations?${query}`);
    return conversationPageSchema.parse(await res.json());
  },
  async conversation(
    botId: string,
    conversationId: string,
  ): Promise<StoredMessage[]> {
    const res = await request(`/bots/${botId}/conversations/${conversationId}`);
    return storedMessageSchema.array().parse(await res.json());
  },
  async deleteConversation(botId: string, conversationId: string) {
    await request(`/bots/${botId}/conversations/${conversationId}`, {
      method: 'DELETE',
    });
  },
  async insights(botId: string): Promise<Insights> {
    const res = await request(`/bots/${botId}/insights`);
    return insightsSchema.parse(await res.json());
  },
  async listLeads(botId: string, kind?: LeadKind): Promise<Lead[]> {
    const res = await request(
      `/bots/${botId}/leads${kind ? `?kind=${kind}` : ''}`,
    );
    return leadSchema.array().parse(await res.json());
  },
  /** A spreadsheet of every order and contact, for Excel or Google Sheets. */
  async leadsCsv(botId: string): Promise<Blob> {
    return (await request(`/bots/${botId}/leads.csv`)).blob();
  },
  async setLeadStatus(botId: string, leadId: string, status: LeadStatus) {
    const res = await request(
      `/bots/${botId}/leads/${leadId}`,
      json('PATCH', { status }),
    );
    return leadSchema.parse(await res.json());
  },
  async deleteLead(botId: string, leadId: string): Promise<void> {
    await request(`/bots/${botId}/leads/${leadId}`, { method: 'DELETE' });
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
};
