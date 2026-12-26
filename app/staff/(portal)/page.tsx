import React, { Suspense } from 'react';
import { requireRole } from '@/lib/auth';
import { fetchDashboardMetrics } from '@/lib/queries/dashboard';
import { DashboardView } from '@/components/DashboardView';
import { PageSkeleton } from '@/components/ui/LoadingCards';

async function StaffDashboardContent() {
  const [{ profile }, metrics] = await Promise.all([
    requireRole('staff'),
    fetchDashboardMetrics(),
  ]);

  return (
    <DashboardView
      role="staff"
      userName={profile.full_name}
      metrics={metrics}
    />
  );
}

export default function StaffDashboardPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <StaffDashboardContent />
    </Suspense>
  );
}
