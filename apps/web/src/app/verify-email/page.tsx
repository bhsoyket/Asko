import type { Metadata } from 'next';
import { VerifyEmailForm } from '@/components/verify-email-form';

export const metadata: Metadata = { title: 'Confirm your email | Asko' };

export default function Page() {
  return <VerifyEmailForm />;
}
