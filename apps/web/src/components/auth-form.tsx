'use client';

import { loginSchema, signUpSchema } from '@asko/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useEnter, useSession } from '@/lib/queries';
import { AuthCard } from './auth-card';
import { EmailField } from './email-field';
import { PasswordField } from './password-field';
import { Alert } from './ui/alert';
import { Button } from './ui/button';
import { linkClass } from './ui/link-class';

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
  const [submitted, setSubmitted] = useState(false);

  const loggedIn = Boolean(session.data);
  useEffect(() => {
    if (loggedIn) router.replace('/');
  }, [loggedIn, router]);

  const schema = mode === 'login' ? loginSchema : signUpSchema;
  const parsed = schema.safeParse({ email, password });
  const wrong = (field: string) =>
    submitted &&
    parsed.error?.issues.some(({ path }) => path[0] === field) === true;
  const text = texts[mode];

  return (
    <AuthCard
      title={text.title}
      onSubmit={() => {
        setSubmitted(true);
        if (parsed.success) enter.mutate(parsed.data);
      }}
    >
      <EmailField value={email} wrong={wrong('email')} onChange={setEmail} />
      <PasswordField
        isNew={mode === 'signup'}
        value={password}
        wrong={wrong('password')}
        onChange={setPassword}
      />
      {enter.error && <Alert>{enter.error.message}</Alert>}
      <Button type="submit" variant="primary" disabled={enter.isPending}>
        {text.title}
      </Button>
      {mode === 'login' && (
        <p className="text-center text-sm">
          <Link href="/forgot-password" className={linkClass}>
            Forgot your password?
          </Link>
        </p>
      )}
      <p className="text-center text-sm text-slate-600">
        {text.other}{' '}
        <Link href={text.otherPath} className={linkClass}>
          {text.otherLink}
        </Link>
      </p>
    </AuthCard>
  );
}
