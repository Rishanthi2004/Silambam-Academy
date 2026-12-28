import React, { Suspense } from 'react';
import { requireRole } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { getTodayDateString } from '@/lib/date';
import { ReportsManager } from '@/components/ReportsManager';
import { PageSkeleton } from '@/components/ui/LoadingCards';
import type { AttendanceStatus, Student } from '@/types/database';

type ReportStudentItem = Pick<Student, 'id' | 'student_code' | 'full_name' | 'status'>;

async function StaffReportsContent() {
  const supabase = await createClient();
  const today = getTodayDateString();

  const [, studentsRes, dailyRes] = await Promise.all([
    requireRole('staff'),
    supabase
      .from('students')
      .select('id, student_code, full_name, status')
      .order('full_name', { ascending: true }),
    supabase
      .from('attendance')
      .select(
        'id, student_id, attendance_date, status, updated_at, student:students(student_code, full_name, contact_number), marker:profiles!attendance_marked_by_fkey(full_name)'
      )
      .eq('attendance_date', today)
      .order('updated_at', { ascending: false }),
  ]);

  const initialDailyRows = (dailyRes.data ?? []).map((row) => {
    const studentObj = row.student as unknown as Pick<
      Student,
      'student_code' | 'full_name' | 'contact_number'
    > | null;
    const markerObj = row.marker as unknown as { full_name?: string } | null;
    return {
      id: row.id,
      student_id: row.student_id,
      student_code: studentObj?.student_code ?? '—',
      student_name: studentObj?.full_name ?? 'Student',
      contact_number: studentObj?.contact_number ?? '—',
      attendance_date: row.attendance_date,
      status: row.status as AttendanceStatus,
      marked_by_name: markerObj?.full_name ?? 'Staff',
      updated_at: row.updated_at,
    };
  });

  return (
    <ReportsManager
      students={(studentsRes.data ?? []) as ReportStudentItem[]}
      initialDate={today}
      initialDailyRows={initialDailyRows}
    />
  );
}

export default function StaffReportsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <StaffReportsContent />
    </Suspense>
  );
}
