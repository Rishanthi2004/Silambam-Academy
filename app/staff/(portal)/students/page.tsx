import React, { Suspense } from 'react';
import { requireRole } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { StudentsManager } from '@/components/StudentsManager';
import { PageSkeleton } from '@/components/ui/LoadingCards';
import type { Student } from '@/types/database';

async function StaffStudentsContent() {
  const supabase = await createClient();

  const [{ profile }, studentsRes] = await Promise.all([
    requireRole('staff'),
    supabase
      .from('students')
      .select('*')
      .order('created_at', { ascending: false }),
  ]);

  return (
    <StudentsManager
      initialStudents={(studentsRes.data ?? []) as Student[]}
      currentUserId={profile.id}
      role="staff"
    />
  );
}

export default function StaffStudentsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <StaffStudentsContent />
    </Suspense>
  );
}
