import type { ComponentProps } from 'react';

const variants = {
  primary: 'bg-blue-700 text-white hover:bg-blue-800',
  secondary:
    'border border-slate-300 bg-white text-slate-800 hover:bg-slate-100',
  danger: 'bg-red-700 text-white hover:bg-red-800',
  ghost: 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
};

/** For a link that looks like a button. */
export const buttonClass = (
  variant: keyof typeof variants = 'secondary',
  className = '',
) =>
  `inline-flex min-h-9 items-center justify-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${className}`;

export function Button({
  variant,
  className,
  ...props
}: ComponentProps<'button'> & { variant?: keyof typeof variants }) {
  return (
    <button
      type="button"
      {...props}
      className={buttonClass(variant, className)}
    />
  );
}
