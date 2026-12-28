import { createClient } from '@/lib/supabase/server';
import { getTodayDateString } from '@/lib/date';
import type { AttendanceWithDetails, Student } from '@/types/database';

export type RecentStudentItem = Pick<
  Student,
  'id' | 'student_code' | 'full_name' | 'joining_date' | 'status'
>;

export interface DashboardMetrics {
  todayDate: string;
  totalStudents: number;
  activeStudents: number;
  todayPresent: number;
  todayAbsent: number;
  todayMarked: number;
  attendancePercentage: number;
  recentAttendance: AttendanceWithDetails[];
  recentStudents: RecentStudentItem[];
}

export async function fetchDashboardMetrics(): Promise<DashboardMetrics> {
  const supabase = await createClient();
  const todayDate = getTodayDateString();

  const [
    totalStudentsRes,
    activeStudentsRes,
    todayAttendanceRes,
    recentAttendanceRes,
    recentStudentsRes,
  ] = await Promise.all([
    supabase.from('students').select('id', { count: 'exact', head: true }),
    supabase
      .from('students')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'Active'),
    supabase
      .from('attendance')
      .select('status')
      .eq('attendance_date', todayDate),
    supabase
      .from('attendance')
      .select(
        'id, student_id, attendance_date, status, marked_by, created_at, updated_at, student:students(id, student_code, full_name, status, contact_number), marker:profiles!attendance_marked_by_fkey(id, full_name, role)'
      )
      .order('updated_at', { ascending: false })
      .limit(8),
    supabase
      .from('students')
      .select('id, student_code, full_name, joining_date, status')
      .order('created_at', { ascending: false })
      .limit(6),
  ]);

  const totalStudents = totalStudentsRes.count ?? 0;
  const activeStudents = activeStudentsRes.count ?? 0;
  const todayRows = todayAttendanceRes.data ?? [];

  const todayPresent = todayRows.filter((r) => r.status === 'Present').length;
  const todayAbsent = todayRows.filter((r) => r.status === 'Absent').length;
  const todayMarked = todayPresent + todayAbsent;
  const attendancePercentage =
    todayMarked > 0 ? Math.round((todayPresent / todayMarked) * 100) : 0;

  return {
    todayDate,
    totalStudents,
    activeStudents,
    todayPresent,
    todayAbsent,
    todayMarked,
    attendancePercentage,
    recentAttendance: (recentAttendanceRes.data ?? []) as unknown as AttendanceWithDetails[],
    recentStudents: (recentStudentsRes.data ?? []) as RecentStudentItem[],
  };
}
