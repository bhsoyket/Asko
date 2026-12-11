import type { Metadata } from 'next';
import { ResetPasswordForm } from '@/components/reset-password-form';

export const metadata: Metadata = { title: 'Choose a new password | Asko' };

export default function Page() {
  return <ResetPasswordForm />;
}
