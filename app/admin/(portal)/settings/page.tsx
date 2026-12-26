import React, { Suspense } from 'react';
import { requireRole } from '@/lib/auth';
import { AdminSettingsForm } from '@/components/AdminSettingsForm';
import { PageSkeleton } from '@/components/ui/LoadingCards';

async function AdminSettingsContent() {
  const { profile, settings } = await requireRole('admin');
  return <AdminSettingsForm initialSettings={settings} adminProfile={profile} />;
}

export default function AdminSettingsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminSettingsContent />
    </Suspense>
  );
}
