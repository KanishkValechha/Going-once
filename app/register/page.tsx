import type { Metadata } from 'next';
import { Suspense } from 'react';
import { RegisterScreen } from '@/components/registration/RegisterScreen';
import { Spinner } from '@/components/ui/spinner';

export const metadata: Metadata = {
  title: 'Player registration — Going Once',
  description: 'Fill in your details to register for the tournament.',
};

export default function RegisterPage() {
  return (
    <Suspense fallback={<Spinner className="min-h-screen" />}>
      <RegisterScreen />
    </Suspense>
  );
}
