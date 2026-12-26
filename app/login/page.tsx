import { Suspense } from 'react';
import { LoginForm } from '@/components/LoginForm';

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh bg-[#f8faf9] flex items-center justify-center p-6">
          <div className="h-96 w-full max-w-md rounded-2xl border border-[#e2e8e4] bg-white animate-pulse" />
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
