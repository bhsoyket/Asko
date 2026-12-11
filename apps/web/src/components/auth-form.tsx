'use client';

import { loginSchema, MIN_PASSWORD_LENGTH, signUpSchema } from '@asko/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useEnter, useSession } from '@/lib/queries';
import { Alert } from './ui/alert';
import { Button } from './ui/button';
import { Field } from './ui/field';

const texts = {
  login: {
    title: 'Log in',
    other: 'No account yet?',
    otherLink: 'Create one',
    otherPath: '/signup',
  },
  signup: {
    title: 'Create an account',
    other: 'Already have an account?',
    otherLink: 'Log in',
    otherPath: '/login',
  },
} as const;

export function AuthForm({ mode }: { mode: 'login' | 'signup' }) {
  const router = useRouter();
  const session = useSession();
  const enter = useEnter(mode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const loggedIn = Boolean(session.data);
  useEffect(() => {
    if (loggedIn) router.replace('/');
  }, [loggedIn, router]);

  const schema = mode === 'login' ? loginSchema : signUpSchema;
  const parsed = schema.safeParse({ email, password });
  const wrong = (field: string) =>
    submitted && parsed.error?.issues.some(({ path }) => path[0] === field);
  const text = texts[mode];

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
          setSubmitted(true);
          if (parsed.success) enter.mutate(parsed.data);
        }}
      >
        <h1 className="text-lg font-semibold">{text.title}</h1>
        <Field
          label="Email"
          error={
            wrong('email')
              ? 'Enter an email address, such as you@example.com.'
              : undefined
          }
        >
          <input
            className="input"
            type="email"
            autoComplete="email"
            value={email}
            maxLength={254}
            onChange={(event) => setEmail(event.target.value)}
          />
        </Field>
        <Field
          label="Password"
          {...(mode === 'signup' && {
            hint: `At least ${MIN_PASSWORD_LENGTH} characters.`,
          })}
          error={
            wrong('password')
              ? mode === 'login'
                ? 'Enter your password.'
                : `Use at least ${MIN_PASSWORD_LENGTH} characters.`
              : undefined
          }
        >
          <input
            className="input"
            type={visible ? 'text' : 'password'}
            autoComplete={
              mode === 'login' ? 'current-password' : 'new-password'
            }
            value={password}
            maxLength={200}
            onChange={(event) => setPassword(event.target.value)}
          />
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-blue-700"
            checked={visible}
            onChange={(event) => setVisible(event.target.checked)}
          />
          Show password
        </label>
        {enter.error && <Alert>{enter.error.message}</Alert>}
        <Button type="submit" variant="primary" disabled={enter.isPending}>
          {text.title}
        </Button>
        <p className="text-center text-sm text-slate-600">
          {text.other}{' '}
          <Link
            href={text.otherPath}
            className="font-medium text-blue-800 underline"
          >
            {text.otherLink}
          </Link>
        </p>
      </form>
    </main>
  );
}
