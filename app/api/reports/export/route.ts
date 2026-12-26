import { NextResponse, connection, type NextRequest } from 'next/server';
import ExcelJS from 'exceljs';
import { createClient } from '@/lib/supabase/server';
import { getPublicSupabaseEnv } from '@/lib/supabase/env';
import { getMonthDateRange, formatDateTime, formatDisplayDate } from '@/lib/date';
import type { Profile, Student } from '@/types/database';

export async function GET(request: NextRequest) {
  await connection();

  if (!getPublicSupabaseEnv().isConfigured) {
    return NextResponse.json(
      { error: 'Supabase environment variables are not configured.' },
      { status: 503 }
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, role, is_active')
    .eq('id', user.id)
    .single<Pick<Profile, 'id' | 'role' | 'is_active'>>();

  if (!profile || !profile.is_active) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { searchParams } = request.nextUrl;
  const type = searchParams.get('type') ?? 'daily';

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Silambam Attendance Management System';
  workbook.created = new Date();

  let filename = 'silambam-attendance-report.xlsx';

  if (type === 'daily') {
    const date = searchParams.get('date') ?? '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return NextResponse.json({ error: 'Invalid date' }, { status: 400 });
    }

    const { data, error } = await supabase
      .from('attendance')
      .select(
        'attendance_date, status, updated_at, student:students(student_code, full_name, contact_number), marker:profiles!attendance_marked_by_fkey(full_name)'
      )
      .eq('attendance_date', date)
      .order('updated_at', { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const sheet = workbook.addWorksheet('Daily Attendance');
    sheet.columns = [
      { header: 'Student ID', key: 'student_code', width: 16 },
      { header: 'Student Name', key: 'full_name', width: 26 },
      { header: 'Contact', key: 'contact', width: 18 },
      { header: 'Date', key: 'date', width: 16 },
      { header: 'Status', key: 'status', width: 14 },
      { header: 'Marked By', key: 'marked_by', width: 22 },
      { header: 'Last Updated', key: 'updated_at', width: 24 },
    ];

    for (const row of data ?? []) {
      const student = row.student as unknown as Pick<
        Student,
        'student_code' | 'full_name' | 'contact_number'
      > | null;
      const marker = row.marker as unknown as { full_name?: string } | null;

      sheet.addRow({
        student_code: student?.student_code ?? '—',
        full_name: student?.full_name ?? '—',
        contact: student?.contact_number ?? '—',
        date: formatDisplayDate(row.attendance_date),
        status: row.status,
        marked_by: marker?.full_name ?? 'Staff',
        updated_at: formatDateTime(row.updated_at),
      });
    }

    styleHeaderRow(sheet);
    filename = `silambam-daily-attendance-${date}.xlsx`;
  } else if (type === 'monthly') {
    const year = Number(searchParams.get('year'));
    const month = Number(searchParams.get('month'));
    if (
      !Number.isInteger(year) ||
      year < 2000 ||
      year > 2100 ||
      !Number.isInteger(month) ||
      month < 1 ||
      month > 12
    ) {
      return NextResponse.json({ error: 'Invalid month or year' }, { status: 400 });
    }

    const { startDate, endDate } = getMonthDateRange(year, month);

    const [studentsRes, attendanceRes] = await Promise.all([
      supabase
        .from('students')
        .select('id, student_code, full_name, status')
        .order('full_name', { ascending: true }),
      supabase
        .from('attendance')
        .select('student_id, status')
        .gte('attendance_date', startDate)
        .lte('attendance_date', endDate),
    ]);

    if (studentsRes.error || attendanceRes.error) {
      return NextResponse.json(
        { error: studentsRes.error?.message || attendanceRes.error?.message },
        { status: 500 }
      );
    }

    const counts = new Map<string, { present: number; absent: number }>();
    for (const row of attendanceRes.data ?? []) {
      const entry = counts.get(row.student_id) ?? { present: 0, absent: 0 };
      if (row.status === 'Present') entry.present += 1;
      else if (row.status === 'Absent') entry.absent += 1;
      counts.set(row.student_id, entry);
    }

    const sheet = workbook.addWorksheet('Monthly Summary');
    sheet.columns = [
      { header: 'Student ID', key: 'student_code', width: 16 },
      { header: 'Student Name', key: 'full_name', width: 26 },
      { header: 'Student Status', key: 'student_status', width: 16 },
      { header: 'Present Days', key: 'present', width: 15 },
      { header: 'Absent Days', key: 'absent', width: 15 },
      { header: 'Total Marked', key: 'total', width: 15 },
      { header: 'Attendance %', key: 'percentage', width: 16 },
    ];

    for (const student of studentsRes.data ?? []) {
      const stat = counts.get(student.id) ?? { present: 0, absent: 0 };
      const total = stat.present + stat.absent;
      const pct = total > 0 ? Math.round((stat.present / total) * 100) : 0;
      if (student.status === 'Inactive' && total === 0) continue;

      sheet.addRow({
        student_code: student.student_code,
        full_name: student.full_name,
        student_status: student.status,
        present: stat.present,
        absent: stat.absent,
        total,
        percentage: `${pct}%`,
      });
    }

    styleHeaderRow(sheet);
    filename = `silambam-monthly-report-${year}-${String(month).padStart(2, '0')}.xlsx`;
  } else if (type === 'student') {
    const studentId = searchParams.get('studentId') ?? '';
    if (!studentId) {
      return NextResponse.json({ error: 'Student ID required' }, { status: 400 });
    }

    const [studentRes, historyRes] = await Promise.all([
      supabase
        .from('students')
        .select('student_code, full_name, status')
        .eq('id', studentId)
        .single<Pick<Student, 'student_code' | 'full_name' | 'status'>>(),
      supabase
        .from('attendance')
        .select(
          'attendance_date, status, updated_at, marker:profiles!attendance_marked_by_fkey(full_name)'
        )
        .eq('student_id', studentId)
        .order('attendance_date', { ascending: false }),
    ]);

    if (studentRes.error || !studentRes.data) {
      return NextResponse.json({ error: 'Student not found' }, { status: 404 });
    }

    const sheet = workbook.addWorksheet('Student History');
    sheet.columns = [
      { header: 'Student ID', key: 'student_code', width: 16 },
      { header: 'Student Name', key: 'full_name', width: 24 },
      { header: 'Date', key: 'date', width: 16 },
      { header: 'Status', key: 'status', width: 14 },
      { header: 'Marked By', key: 'marked_by', width: 22 },
      { header: 'Last Updated', key: 'updated_at', width: 24 },
    ];

    for (const row of historyRes.data ?? []) {
      const marker = row.marker as unknown as { full_name?: string } | null;
      sheet.addRow({
        student_code: studentRes.data.student_code,
        full_name: studentRes.data.full_name,
        date: formatDisplayDate(row.attendance_date),
        status: row.status,
        marked_by: marker?.full_name ?? 'Staff',
        updated_at: formatDateTime(row.updated_at),
      });
    }

    styleHeaderRow(sheet);
    filename = `silambam-student-${studentRes.data.student_code}-history.xlsx`;
  } else {
    return NextResponse.json({ error: 'Invalid report type' }, { status: 400 });
  }

  const buffer = await workbook.xlsx.writeBuffer();

  return new NextResponse(Buffer.from(buffer), {
    status: 200,
    headers: {
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  });
}

function styleHeaderRow(sheet: ExcelJS.Worksheet) {
  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF0A244D' },
  };
  headerRow.alignment = { vertical: 'middle' };
  headerRow.height = 24;
}
