import type {
  Bot,
  BotSummary,
  ConversationFilter,
  CreateBot,
  Lead,
  LeadStatus,
  Login,
  ResetPassword,
  User,
} from '@asko/shared';
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { createContext, useContext } from 'react';
import { api } from './api';

export const sessionKey = ['session'];
const botsKey = ['bots'];
const sourcesKey = (botId: string) => ['sources', botId];

/** The bot whose page is open. */
export const CurrentBot = createContext<Bot | undefined>(undefined);

export function useCurrentBot(): Bot {
  const bot = useContext(CurrentBot);
  if (!bot) throw new Error('useCurrentBot needs <CurrentBot>');
  return bot;
}

/** `null` means that nobody is logged in. */
export function useSession() {
  return useQuery({
    queryKey: sessionKey,
    queryFn: () => api.session(),
    // The email can be confirmed in another tab, or on a phone.
    staleTime: (query) =>
      query.state.data?.emailVerified === false ? 0 : 60_000,
  });
}

export function useEnter(mode: 'login' | 'signup') {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (account: Login) =>
      mode === 'login' ? api.logIn(account) : api.signUp(account),
    onSuccess: (user: User) => startFresh(client, user),
  });
}

export function useResetPassword() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: ResetPassword) => api.resetPassword(body),
    onSuccess: (user) => startFresh(client, user),
  });
}

export function useVerifyEmail() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (token: string) => api.verifyEmail(token),
    onSuccess: () => client.invalidateQueries({ queryKey: sessionKey }),
  });
}

export function useLogOut() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api.logOut(),
    onSuccess: () => startFresh(client, null),
  });
}

/** Nothing of one user may stay on the screen for the next one. */
function startFresh(
  client: ReturnType<typeof useQueryClient>,
  user: User | null,
) {
  client.removeQueries({ predicate: (q) => q.queryKey[0] !== sessionKey[0] });
  client.setQueryData(sessionKey, user);
}

export function useBots() {
  return useQuery({ queryKey: botsKey, queryFn: () => api.listBots() });
}

/** Visitors use messages all the time, so it is read again on every visit. */
export function useBotSites() {
  const { id } = useCurrentBot();
  return useQuery({
    queryKey: ['sites', id],
    queryFn: () => api.listSites(id),
  });
}

export function useUsage() {
  return useQuery({ queryKey: ['usage'], queryFn: () => api.usage() });
}

export function useCreateBot() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateBot) => api.createBot(body),
    onSuccess: (bot) =>
      client.setQueryData<BotSummary[]>(botsKey, (bots) => [
        ...(bots ?? []),
        { ...bot, sourceCount: 0 },
      ]),
  });
}

/** The page of a bot that is gone from the list goes back to the list by itself. */
export function useDeleteBot() {
  const client = useQueryClient();
  const { id } = useCurrentBot();
  return useMutation({
    mutationFn: () => api.deleteBot(id),
    onSuccess: () =>
      client.setQueryData<BotSummary[]>(botsKey, (bots) =>
        bots?.filter((bot) => bot.id !== id),
      ),
  });
}

function putBot(client: ReturnType<typeof useQueryClient>, bot: Bot) {
  client.setQueryData<BotSummary[]>(botsKey, (bots) =>
    bots?.map((b) => (b.id === bot.id ? { ...b, ...bot } : b)),
  );
}

export function useUpdateBot() {
  const client = useQueryClient();
  const { id } = useCurrentBot();
  return useMutation({
    mutationFn: (changes: Parameters<typeof api.updateBot>[1]) =>
      api.updateBot(id, changes),
    onSuccess: (bot) => putBot(client, bot),
  });
}

/** The old secret stops working at once, so the shop must change it too. */
export function useNewOrderApiSecret() {
  const client = useQueryClient();
  const { id } = useCurrentBot();
  return useMutation({
    mutationFn: () => api.newOrderApiSecret(id),
    onSuccess: (bot) => putBot(client, bot),
  });
}

const inboxKey = (botId: string) => ['inbox', botId];

export function useConversations(filter: ConversationFilter) {
  const { id } = useCurrentBot();
  return useInfiniteQuery({
    queryKey: [...inboxKey(id), 'list', filter],
    queryFn: ({ pageParam }) => api.listConversations(id, filter, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.next ?? undefined,
    refetchInterval: 30_000,
  });
}

export function useConversation(conversationId: string | undefined) {
  const { id } = useCurrentBot();
  return useQuery({
    queryKey: [...inboxKey(id), 'messages', conversationId],
    queryFn: () => api.conversation(id, conversationId ?? ''),
    enabled: conversationId !== undefined,
  });
}

export function useDeleteConversation() {
  const client = useQueryClient();
  const { id } = useCurrentBot();
  return useMutation({
    mutationFn: (conversationId: string) =>
      api.deleteConversation(id, conversationId),
    onSettled: () => client.invalidateQueries({ queryKey: inboxKey(id) }),
  });
}

export function useInsights() {
  const { id } = useCurrentBot();
  return useQuery({
    queryKey: [...inboxKey(id), 'insights'],
    queryFn: () => api.insights(id),
  });
}

const leadsKey = (botId: string) => ['leads', botId];

/** New orders come in while the page is open. */
export function useLeads() {
  const { id } = useCurrentBot();
  return useQuery({
    queryKey: leadsKey(id),
    queryFn: () => api.listLeads(id),
    refetchInterval: 30_000,
  });
}

export function useSetLeadStatus() {
  const client = useQueryClient();
  const { id } = useCurrentBot();
  return useMutation({
    mutationFn: ({ leadId, status }: { leadId: string; status: LeadStatus }) =>
      api.setLeadStatus(id, leadId, status),
    onSuccess: (lead) =>
      client.setQueryData<Lead[]>(leadsKey(id), (leads) =>
        leads?.map((l) => (l.id === lead.id ? lead : l)),
      ),
  });
}

export function useDeleteLead() {
  const client = useQueryClient();
  const { id } = useCurrentBot();
  return useMutation({
    mutationFn: (leadId: string) => api.deleteLead(id, leadId),
    onSuccess: (_, leadId) =>
      client.setQueryData<Lead[]>(leadsKey(id), (leads) =>
        leads?.filter((l) => l.id !== leadId),
      ),
  });
}

export function useSources() {
  const { id } = useCurrentBot();
  return useQuery({
    queryKey: sourcesKey(id),
    queryFn: () => api.listSources(id),
    refetchInterval: (query) =>
      query.state.data?.some((s) => s.status === 'processing') ? 2_000 : false,
  });
}

/** Runs a change to the sources, then reloads the list whether it worked or not. */
export function useSourceMutation<T>(
  change: (botId: string, input: T) => Promise<void>,
) {
  const client = useQueryClient();
  const { id } = useCurrentBot();
  return useMutation({
    mutationFn: (input: T) => change(id, input),
    onSettled: () => client.invalidateQueries({ queryKey: sourcesKey(id) }),
  });
}
