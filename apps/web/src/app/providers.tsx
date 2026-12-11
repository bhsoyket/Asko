'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

let browserClient: QueryClient | undefined;

function getQueryClient() {
  // A server render gets its own client, so requests never share data.
  if (typeof window === 'undefined') return new QueryClient();
  browserClient ??= new QueryClient({
    defaultOptions: { queries: { retry: 1 } },
  });
  return browserClient;
}

export function Providers({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={getQueryClient()}>
      {children}
    </QueryClientProvider>
  );
}
