import React, { Suspense } from 'react';
import { requireRole } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { getServiceRoleKey } from '@/lib/supabase/env';
import { StaffManager } from '@/components/StaffManager';
import { PageSkeleton } from '@/components/ui/LoadingCards';
import type { Profile } from '@/types/database';

async function AdminStaffContent() {
  await requireRole('admin');
  const supabase = await createClient();

  const [profilesRes, attendanceRes] = await Promise.all([
    supabase
      .from('profiles')
      .select('*')
      .order('role', { ascending: true })
      .order('created_at', { ascending: false }),
    supabase.from('attendance').select('marked_by'),
  ]);

  const countMap = new Map<string, number>();
  for (const row of attendanceRes.data ?? []) {
    countMap.set(row.marked_by, (countMap.get(row.marked_by) ?? 0) + 1);
  }

  const enriched = ((profilesRes.data ?? []) as Profile[]).map((p) => ({
    ...p,
    marked_count: countMap.get(p.id) ?? 0,
  }));

  return (
    <StaffManager
      initialProfiles={enriched}
      serviceKeyConfigured={Boolean(getServiceRoleKey())}
    />
  );
}

export default function AdminStaffPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminStaffContent />
    </Suspense>
  );
}
