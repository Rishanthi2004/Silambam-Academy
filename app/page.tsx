import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getCurrentProfile } from '@/lib/auth';
import { PageSkeleton } from '@/components/ui/LoadingCards';

async function RootRedirect(): Promise<React.ReactNode> {
  const profile = await getCurrentProfile();

  if (profile) {
    if (!profile.is_active) {
      redirect('/deactivated');
    }
    redirect(profile.role === 'admin' ? '/admin' : '/staff');
  }

  redirect('/login');
  return null;
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh flex items-center justify-center bg-[#f8faf9] p-6">
          <div className="w-full max-w-md">
            <PageSkeleton />
          </div>
        </div>
      }
    >
      <RootRedirect />
    </Suspense>
  );
}
