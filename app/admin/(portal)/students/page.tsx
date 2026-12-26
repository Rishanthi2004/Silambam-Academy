import React, { Suspense } from 'react';
import { requireRole } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { StudentsManager } from '@/components/StudentsManager';
import { PageSkeleton } from '@/components/ui/LoadingCards';
import type { Student } from '@/types/database';

async function AdminStudentsContent() {
  const { profile } = await requireRole('admin');
  const supabase = await createClient();

  const { data } = await supabase
    .from('students')
    .select('*')
    .order('created_at', { ascending: false });

  return (
    <StudentsManager
      initialStudents={(data ?? []) as Student[]}
      currentUserId={profile.id}
      role="admin"
    />
  );
}

export default function AdminStudentsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminStudentsContent />
    </Suspense>
  );
}
