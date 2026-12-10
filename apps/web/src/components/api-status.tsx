'use client';

import { healthResponseSchema } from '@asko/shared';
import { useEffect, useState } from 'react';
import { API_URL } from '@/lib/config';

type Status = 'checking' | 'online' | 'offline';

const label: Record<Status, string> = {
  checking: 'Checking API…',
  online: 'API online',
  offline: 'API offline',
};

export function ApiStatus() {
  const [status, setStatus] = useState<Status>('checking');

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${API_URL}/api/health`, { signal: controller.signal })
      .then(async (res) => healthResponseSchema.parse(await res.json()))
      .then(() => setStatus('online'))
      .catch(() => {
        if (!controller.signal.aborted) setStatus('offline');
      });
    return () => controller.abort();
  }, []);

  return <p role="status">{label[status]}</p>;
}
