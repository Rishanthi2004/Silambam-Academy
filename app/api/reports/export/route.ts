import { NextResponse, connection, type NextRequest } from 'next/server';
import ExcelJS from 'exceljs';
import { createClient } from '@/lib/supabase/server';
import { getPublicSupabaseEnv } from '@/lib/supabase/env';
import { getMonthDateRange, formatDateTime, formatDisplayDate } from '@/lib/date';
import {
  buildDailyWordBuffer,
  buildMonthlyWordBuffer,
  buildStudentWordBuffer,
} from '@/lib/word-export';
import type { Profile, Student } from '@/types/database';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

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

  const [{ data: profile }, { data: settingsRow }] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, role, is_active')
      .eq('id', user.id)
      .single<Pick<Profile, 'id' | 'role' | 'is_active'>>(),
    supabase
      .from('academy_settings')
      .select('academy_name')
      .eq('id', 1)
      .single<{ academy_name: string }>(),
  ]);

  if (!profile || !profile.is_active) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const academyName = settingsRow?.academy_name?.trim() || 'Phoenix Silambam Academy';
  const { searchParams } = request.nextUrl;
  const type = searchParams.get('type') ?? 'daily';
  const format = searchParams.get('format') === 'docx' ? 'docx' : 'xlsx';
  const layout = searchParams.get('layout') === 'sheet' ? 'sheet' : 'standard';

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

    if (format === 'docx') {
      const sorted = [...(data ?? [])].sort((a, b) => {
        const nameA = ((a.student as unknown as { full_name?: string } | null)?.full_name ?? '').toLowerCase();
        const nameB = ((b.student as unknown as { full_name?: string } | null)?.full_name ?? '').toLowerCase();
        return nameA.localeCompare(nameB);
      });

      const docBuffer = await buildDailyWordBuffer({
        academyName,
        date,
        rows: sorted.map((row) => ({
          studentName: ((row.student as unknown as { full_name?: string } | null)?.full_name ?? '—'),
          attendanceDate: row.attendance_date,
          status: row.status,
        })),
      });

      return new NextResponse(new Uint8Array(docBuffer), {
        status: 200,
        headers: {
          'Content-Type':
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'Content-Disposition': `attachment; filename="silambam-daily-sheet-${date}.docx"`,
          'Cache-Control': 'no-store',
        },
      });
    }

    if (layout === 'sheet') {
      const sheet = workbook.addWorksheet('Daily White Sheet', {
        views: [{ showGridLines: true }],
        pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
      });

      const titleRow = sheet.addRow([`Attendance Sheet — ${formatDisplayDate(date)}`]);
      sheet.mergeCells('A1:D1');
      styleWhiteTitleRow(titleRow);

      const headerRow = sheet.addRow(['S.No', 'Student Name', 'Date', 'Present / Absent']);
      styleWhiteHeaderRow(headerRow);

      sheet.getColumn(1).width = 8;
      sheet.getColumn(2).width = 30;
      sheet.getColumn(3).width = 18;
      sheet.getColumn(4).width = 20;

      const sorted = [...(data ?? [])].sort((a, b) => {
        const nameA = ((a.student as unknown as { full_name?: string } | null)?.full_name ?? '').toLowerCase();
        const nameB = ((b.student as unknown as { full_name?: string } | null)?.full_name ?? '').toLowerCase();
        return nameA.localeCompare(nameB);
      });

      sorted.forEach((row, index) => {
        const student = row.student as unknown as Pick<Student, 'full_name'> | null;
        const added = sheet.addRow([
          index + 1,
          student?.full_name ?? '—',
          formatDisplayDate(row.attendance_date),
          row.status,
        ]);
        styleWhiteDataRow(added, [1, 3, 4]);
      });

      filename = `silambam-daily-sheet-${date}.xlsx`;
    } else {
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
    }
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
        .select('student_id, attendance_date, status')
        .gte('attendance_date', startDate)
        .lte('attendance_date', endDate),
    ]);

    if (studentsRes.error || attendanceRes.error) {
      return NextResponse.json(
        { error: studentsRes.error?.message || attendanceRes.error?.message },
        { status: 500 }
      );
    }

    if (format === 'docx') {
      const daysInMonth = new Date(year, month, 0).getDate();
      const byStudentDay = new Map<string, Map<number, string>>();
      const counts = new Map<string, { present: number; absent: number }>();

      for (const row of attendanceRes.data ?? []) {
        const dayNum = Number(row.attendance_date.split('-')[2]);
        const dayMap = byStudentDay.get(row.student_id) ?? new Map<number, string>();
        dayMap.set(dayNum, row.status === 'Present' ? 'P' : 'A');
        byStudentDay.set(row.student_id, dayMap);

        const entry = counts.get(row.student_id) ?? { present: 0, absent: 0 };
        if (row.status === 'Present') entry.present += 1;
        else if (row.status === 'Absent') entry.absent += 1;
        counts.set(row.student_id, entry);
      }

      const wordRows: Array<{
        studentName: string;
        dayStatuses: string[];
        present: number;
        absent: number;
      }> = [];

      for (const student of studentsRes.data ?? []) {
        const stat = counts.get(student.id) ?? { present: 0, absent: 0 };
        const total = stat.present + stat.absent;
        if (student.status === 'Inactive' && total === 0) continue;

        const dayMap = byStudentDay.get(student.id);
        const dayStatuses: string[] = [];
        for (let d = 1; d <= daysInMonth; d += 1) {
          dayStatuses.push(dayMap?.get(d) ?? '');
        }
        wordRows.push({
          studentName: student.full_name,
          dayStatuses,
          present: stat.present,
          absent: stat.absent,
        });
      }

      const docBuffer = await buildMonthlyWordBuffer({
        academyName,
        year,
        month,
        daysInMonth,
        rows: wordRows,
      });

      const mm = String(month).padStart(2, '0');
      return new NextResponse(new Uint8Array(docBuffer), {
        status: 200,
        headers: {
          'Content-Type':
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'Content-Disposition': `attachment; filename="silambam-monthly-sheet-${year}-${mm}.docx"`,
          'Cache-Control': 'no-store',
        },
      });
    }

    if (layout === 'sheet') {
      const daysInMonth = new Date(year, month, 0).getDate();
      const byStudentDay = new Map<string, Map<number, string>>();
      const counts = new Map<string, { present: number; absent: number }>();

      for (const row of attendanceRes.data ?? []) {
        const dayNum = Number(row.attendance_date.split('-')[2]);
        const dayMap = byStudentDay.get(row.student_id) ?? new Map<number, string>();
        dayMap.set(dayNum, row.status === 'Present' ? 'P' : 'A');
        byStudentDay.set(row.student_id, dayMap);

        const entry = counts.get(row.student_id) ?? { present: 0, absent: 0 };
        if (row.status === 'Present') entry.present += 1;
        else if (row.status === 'Absent') entry.absent += 1;
        counts.set(row.student_id, entry);
      }

      const sheet = workbook.addWorksheet('Monthly White Sheet', {
        views: [{ showGridLines: true }],
        pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
      });

      const totalCols = 2 + daysInMonth + 2;
      const monthLabel = `${MONTH_NAMES[month - 1]} ${year}`;
      const titleRow = sheet.addRow([`Monthly Attendance Sheet — ${monthLabel} (P = Present, A = Absent)`]);
      sheet.mergeCells(1, 1, 1, totalCols);
      styleWhiteTitleRow(titleRow);

      const headers: Array<string | number> = ['S.No', 'Student Name'];
      for (let d = 1; d <= daysInMonth; d += 1) {
        headers.push(String(d).padStart(2, '0'));
      }
      headers.push('Present', 'Absent');

      const headerRow = sheet.addRow(headers);
      styleWhiteHeaderRow(headerRow);

      sheet.getColumn(1).width = 6;
      sheet.getColumn(2).width = 24;
      for (let c = 3; c <= 2 + daysInMonth; c += 1) {
        sheet.getColumn(c).width = 4.2;
      }
      sheet.getColumn(totalCols - 1).width = 9;
      sheet.getColumn(totalCols).width = 9;

      const centerCols: number[] = [1];
      for (let c = 3; c <= totalCols; c += 1) centerCols.push(c);

      let serial = 1;
      for (const student of studentsRes.data ?? []) {
        const stat = counts.get(student.id) ?? { present: 0, absent: 0 };
        const total = stat.present + stat.absent;
        if (student.status === 'Inactive' && total === 0) continue;

        const dayMap = byStudentDay.get(student.id);
        const rowValues: Array<string | number> = [serial, student.full_name];
        for (let d = 1; d <= daysInMonth; d += 1) {
          rowValues.push(dayMap?.get(d) ?? '');
        }
        rowValues.push(stat.present, stat.absent);

        const added = sheet.addRow(rowValues);
        styleWhiteDataRow(added, centerCols);
        serial += 1;
      }

      filename = `silambam-monthly-sheet-${year}-${String(month).padStart(2, '0')}.xlsx`;
    } else {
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
    }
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

    if (format === 'docx') {
      const docBuffer = await buildStudentWordBuffer({
        academyName,
        studentName: studentRes.data.full_name,
        studentCode: studentRes.data.student_code,
        rows: (historyRes.data ?? []).map((row) => ({
          attendanceDate: row.attendance_date,
          status: row.status,
        })),
      });

      return new NextResponse(new Uint8Array(docBuffer), {
        status: 200,
        headers: {
          'Content-Type':
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'Content-Disposition': `attachment; filename="silambam-student-${studentRes.data.student_code}-sheet.docx"`,
          'Cache-Control': 'no-store',
        },
      });
    }

    if (layout === 'sheet') {
      const sheet = workbook.addWorksheet('Student White Sheet', {
        views: [{ showGridLines: true }],
        pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
      });

      const titleRow = sheet.addRow([
        `Attendance Sheet — ${studentRes.data.full_name} (${studentRes.data.student_code})`,
      ]);
      sheet.mergeCells('A1:D1');
      styleWhiteTitleRow(titleRow);

      const headerRow = sheet.addRow(['S.No', 'Student Name', 'Date', 'Present / Absent']);
      styleWhiteHeaderRow(headerRow);

      sheet.getColumn(1).width = 8;
      sheet.getColumn(2).width = 28;
      sheet.getColumn(3).width = 18;
      sheet.getColumn(4).width = 20;

      (historyRes.data ?? []).forEach((row, index) => {
        const added = sheet.addRow([
          index + 1,
          studentRes.data.full_name,
          formatDisplayDate(row.attendance_date),
          row.status,
        ]);
        styleWhiteDataRow(added, [1, 3, 4]);
      });

      filename = `silambam-student-${studentRes.data.student_code}-sheet.xlsx`;
    } else {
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
    }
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

const WHITE_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFFFFFFF' },
};

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
};

function styleWhiteTitleRow(row: ExcelJS.Row) {
  row.height = 26;
  row.eachCell((cell) => {
    cell.font = { bold: true, size: 12, color: { argb: 'FF0F172A' } };
    cell.fill = WHITE_FILL;
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
  });
}

function styleWhiteHeaderRow(row: ExcelJS.Row) {
  row.height = 22;
  row.eachCell((cell, colNumber) => {
    cell.font = { bold: true, size: 10, color: { argb: 'FF0F172A' } };
    cell.fill = WHITE_FILL;
    cell.border = {
      ...THIN_BORDER,
      bottom: { style: 'medium', color: { argb: 'FF334155' } },
    };
    cell.alignment = {
      vertical: 'middle',
      horizontal: colNumber === 2 ? 'left' : 'center',
    };
  });
}

function styleWhiteDataRow(row: ExcelJS.Row, centerCols: number[]) {
  row.height = 20;
  row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
    cell.font = { size: 10, color: { argb: 'FF0F172A' } };
    cell.fill = WHITE_FILL;
    cell.border = THIN_BORDER;
    cell.alignment = {
      vertical: 'middle',
      horizontal: centerCols.includes(colNumber) ? 'center' : 'left',
    };
  });
}
