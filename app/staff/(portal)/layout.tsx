import React, { Suspense } from 'react';
import { requireRole } from '@/lib/auth';
import { AppShell } from '@/components/AppShell';
import { PageSkeleton } from '@/components/ui/LoadingCards';

async function StaffPortalGuard({ children }: { children: React.ReactNode }) {
  const { profile, settings } = await requireRole('staff');
  return (
    <AppShell profile={profile} settings={settings}>
      {children}
    </AppShell>
  );
}

export default function StaffPortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh bg-[#f8faf9] p-4 sm:p-8">
          <div className="mx-auto max-w-7xl">
            <PageSkeleton />
          </div>
        </div>
      }
    >
      <StaffPortalGuard>{children}</StaffPortalGuard>
    </Suspense>
  );
}
