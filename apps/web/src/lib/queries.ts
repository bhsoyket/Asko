import { DEFAULT_BOT_ID } from '@asko/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './api';

/** Phase 1 has one bot. A bot switcher would replace this constant. */
export const BOT_ID = DEFAULT_BOT_ID;

const botKey = ['bot', BOT_ID];
const sourcesKey = ['sources', BOT_ID];

export function useBot() {
  return useQuery({ queryKey: botKey, queryFn: () => api.getBot(BOT_ID) });
}

export function useUpdateBot() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (changes: Parameters<typeof api.updateBot>[1]) =>
      api.updateBot(BOT_ID, changes),
    onSuccess: (bot) => client.setQueryData(botKey, bot),
  });
}

export function useSources() {
  return useQuery({
    queryKey: sourcesKey,
    queryFn: () => api.listSources(BOT_ID),
    refetchInterval: (query) =>
      query.state.data?.some((s) => s.status === 'processing') ? 2_000 : false,
  });
}

/** Runs a change to the sources, then reloads the list whether it worked or not. */
export function useSourceMutation<T>(change: (input: T) => Promise<void>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSettled: () => client.invalidateQueries({ queryKey: sourcesKey }),
  });
}

export function useOnline(): boolean {
  const { isSuccess, isError } = useQuery({
    queryKey: ['health'],
    queryFn: async () => {
      await api.health();
      return true;
    },
    refetchInterval: 15_000,
    retry: false,
  });
  return isSuccess && !isError;
}
