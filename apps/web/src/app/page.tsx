import { ApiStatus } from '@/components/api-status';

export default function Home() {
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-4 p-10">
      <h1 className="text-3xl font-semibold">Asko</h1>
      <p>The dashboard arrives in step 4 of the roadmap.</p>
      <ApiStatus />
    </main>
  );
}
