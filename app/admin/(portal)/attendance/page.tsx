import React, { Suspense } from 'react';
import { requireRole } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { getTodayDateString } from '@/lib/date';
import { DailyAttendanceManager } from '@/components/DailyAttendanceManager';
import { PageSkeleton } from '@/components/ui/LoadingCards';
import type { AttendanceStatus, Student } from '@/types/database';

type ActiveStudentItem = Pick<Student, 'id' | 'student_code' | 'full_name' | 'status'>;

async function AttendancePageLoader({ role }: { role: 'admin' | 'staff' }) {
  const supabase = await createClient();
  const today = getTodayDateString();

  const [{ profile }, studentsRes, attendanceRes] = await Promise.all([
    requireRole(role),
    supabase
      .from('students')
      .select('id, student_code, full_name, status')
      .eq('status', 'Active')
      .order('full_name', { ascending: true }),
    supabase
      .from('attendance')
      .select(
        'student_id, status, updated_at, marker:profiles!attendance_marked_by_fkey(full_name)'
      )
      .eq('attendance_date', today),
  ]);

  const initialRecords: Record<
    string,
    { status: AttendanceStatus; markedByName: string; updatedAt: string }
  > = {};

  for (const row of attendanceRes.data ?? []) {
    const markerObj = row.marker as unknown as { full_name?: string } | null;
    initialRecords[row.student_id] = {
      status: row.status as AttendanceStatus,
      markedByName: markerObj?.full_name ?? 'Staff',
      updatedAt: row.updated_at,
    };
  }

  return (
    <DailyAttendanceManager
      activeStudents={(studentsRes.data ?? []) as ActiveStudentItem[]}
      initialDate={today}
      initialRecords={initialRecords}
      currentUserId={profile.id}
      currentUserName={profile.full_name}
    />
  );
}

export default function AdminAttendancePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AttendancePageLoader role="admin" />
    </Suspense>
  );
}
