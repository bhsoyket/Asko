import { Alert } from './alert';
import { Button } from './button';

export function Loading() {
  return <p className="p-6 text-slate-600">Loading…</p>;
}

export function Problem({ error, retry }: { error: Error; retry: () => void }) {
  return (
    <main className="mx-auto max-w-md p-6">
      <Alert>
        {error.message}
        <Button className="mt-2 flex" onClick={retry}>
          Try again
        </Button>
      </Alert>
    </main>
  );
}
