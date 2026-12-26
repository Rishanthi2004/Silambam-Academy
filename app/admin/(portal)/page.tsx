import React, { Suspense } from 'react';
import { requireRole } from '@/lib/auth';
import { fetchDashboardMetrics } from '@/lib/queries/dashboard';
import { DashboardView } from '@/components/DashboardView';
import { PageSkeleton } from '@/components/ui/LoadingCards';

async function AdminDashboardContent() {
  const [{ profile }, metrics] = await Promise.all([
    requireRole('admin'),
    fetchDashboardMetrics(),
  ]);

  return (
    <DashboardView
      role="admin"
      userName={profile.full_name}
      metrics={metrics}
    />
  );
}

export default function AdminDashboardPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminDashboardContent />
    </Suspense>
  );
}
