import type { ReactNode } from 'react';

/** Wraps exactly one form control, which the label then belongs to. */
export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string | undefined;
  children: ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-sm font-medium">{label}</span>
      {hint && <span className="text-sm text-slate-600">{hint}</span>}
      {children}
      {error && <span className="text-sm text-red-800">{error}</span>}
    </label>
  );
}
