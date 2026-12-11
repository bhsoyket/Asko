import type { ReactNode } from 'react';

/** The frame of the pages for people who are not logged in. */
export function AuthCard({
  title,
  onSubmit,
  children,
}: {
  title: string;
  onSubmit: () => void;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center px-4 py-10">
      <p className="mb-6 text-center text-2xl font-semibold tracking-tight">
        Asko
      </p>
      <form
        noValidate
        className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
      >
        <h1 className="text-lg font-semibold">{title}</h1>
        {children}
      </form>
    </main>
  );
}
