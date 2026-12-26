import { Suspense } from 'react';
import { LoginForm } from '@/components/LoginForm';

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh bg-[#F8FAFC] flex items-center justify-center p-6">
          <div className="h-96 w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white animate-pulse" />
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
