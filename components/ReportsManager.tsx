'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Calendar,
  Download,
  FileSpreadsheet,
  Search,
  User,
  BarChart3,
  AlertCircle,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  formatDateTime,
  formatDisplayDate,
  getMonthDateRange,
  getTodayDateString,
} from '@/lib/date';
import { downloadCsv } from '@/lib/export';
import { StatusBadge } from '@/components/ui/StatusBadge';
import type { AttendanceStatus, Student } from '@/types/database';

type ReportTab = 'daily' | 'monthly' | 'student';

interface DailyReportRow {
  id: string;
  student_id: string;
  student_code: string;
  student_name: string;
  contact_number: string;
  attendance_date: string;
  status: AttendanceStatus;
  marked_by_name: string;
  updated_at: string;
}

interface StudentHistoryRow {
  id: string;
  attendance_date: string;
  status: AttendanceStatus;
  marked_by_name: string;
  updated_at: string;
}

type ReportStudentItem = Pick<Student, 'id' | 'student_code' | 'full_name' | 'status'>;

interface ReportsManagerProps {
  students: ReportStudentItem[];
  initialDate: string;
  initialDailyRows: DailyReportRow[];
}

const MONTHS = [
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

export function ReportsManager({
  students,
  initialDate,
  initialDailyRows,
}: ReportsManagerProps) {
  const searchParams = useSearchParams();
  const today = getTodayDateString();
  const [todayYear, todayMonth] = today.split('-').map(Number);

  const [activeTab, setActiveTab] = useState<ReportTab>(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam === 'monthly' || tabParam === 'student') return tabParam;
    return 'daily';
  });

  // Daily state
  const [dailyDate, setDailyDate] = useState(initialDate);
  const [dailyRows, setDailyRows] = useState<DailyReportRow[]>(initialDailyRows);
  const [dailySearch, setDailySearch] = useState('');
  const [dailyStatusFilter, setDailyStatusFilter] = useState<'All' | AttendanceStatus>('All');
  const [loadingDaily, setLoadingDaily] = useState(false);

  // Monthly state
  const [selectedYear, setSelectedYear] = useState(todayYear);
  const [selectedMonth, setSelectedMonth] = useState(todayMonth);
  const [monthlySearch, setMonthlySearch] = useState('');
  const [monthlyCounts, setMonthlyCounts] = useState<
    Record<string, { present: number; absent: number }>
  >({});
  const [loadingMonthly, setLoadingMonthly] = useState(false);

  // Student history state
  const [selectedStudentId, setSelectedStudentId] = useState<string>(() => {
    const paramId = searchParams.get('studentId');
    if (paramId && students.some((s) => s.id === paramId)) return paramId;
    return students[0]?.id ?? '';
  });
  const [studentHistory, setStudentHistory] = useState<StudentHistoryRow[]>([]);
  const [loadingStudent, setLoadingStudent] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [exportingExcel, setExportingExcel] = useState(false);

  const fetchDailyReport = useCallback(async (dateStr: string) => {
    setLoadingDaily(true);
    setError(null);
    try {
      const supabase = createClient();
      const { data, error: fetchError } = await supabase
        .from('attendance')
        .select(
          'id, student_id, attendance_date, status, updated_at, student:students(student_code, full_name, contact_number), marker:profiles!attendance_marked_by_fkey(full_name)'
        )
        .eq('attendance_date', dateStr)
        .order('updated_at', { ascending: false });

      if (fetchError) throw new Error(fetchError.message);

      const rows = (data ?? []) as Array<{
        id: string;
        student_id: string;
        attendance_date: string;
        status: string;
        updated_at: string;
        student: unknown;
        marker: unknown;
      }>;
      const mapped: DailyReportRow[] = rows.map((row) => {
        const studentObj = row.student as Pick<
          Student,
          'student_code' | 'full_name' | 'contact_number'
        > | null;
        const markerObj = row.marker as { full_name?: string } | null;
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
      setDailyRows(mapped);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load daily report.'
      );
    } finally {
      setLoadingDaily(false);
    }
  }, []);

  const fetchMonthlyReport = useCallback(async (year: number, month: number) => {
    setLoadingMonthly(true);
    setError(null);
    try {
      const { startDate, endDate } = getMonthDateRange(year, month);
      const supabase = createClient();
      const { data, error: fetchError } = await supabase
        .from('attendance')
        .select('student_id, status')
        .gte('attendance_date', startDate)
        .lte('attendance_date', endDate);

      if (fetchError) throw new Error(fetchError.message);

      const counts: Record<string, { present: number; absent: number }> = {};
      for (const row of data ?? []) {
        if (!counts[row.student_id]) {
          counts[row.student_id] = { present: 0, absent: 0 };
        }
        if (row.status === 'Present') counts[row.student_id].present += 1;
        else if (row.status === 'Absent') counts[row.student_id].absent += 1;
      }
      setMonthlyCounts(counts);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load monthly report.'
      );
    } finally {
      setLoadingMonthly(false);
    }
  }, []);

  const fetchStudentHistory = useCallback(async (studentId: string) => {
    if (!studentId) {
      setStudentHistory([]);
      return;
    }
    setLoadingStudent(true);
    setError(null);
    try {
      const supabase = createClient();
      const { data, error: fetchError } = await supabase
        .from('attendance')
        .select(
          'id, attendance_date, status, updated_at, marker:profiles!attendance_marked_by_fkey(full_name)'
        )
        .eq('student_id', studentId)
        .order('attendance_date', { ascending: false });

      if (fetchError) throw new Error(fetchError.message);

      const rows = (data ?? []) as Array<{
        id: string;
        attendance_date: string;
        status: string;
        updated_at: string;
        marker: unknown;
      }>;
      const mapped: StudentHistoryRow[] = rows.map((row) => {
        const markerObj = row.marker as { full_name?: string } | null;
        return {
          id: row.id,
          attendance_date: row.attendance_date,
          status: row.status as AttendanceStatus,
          marked_by_name: markerObj?.full_name ?? 'Staff',
          updated_at: row.updated_at,
        };
      });
      setStudentHistory(mapped);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load student history.'
      );
    } finally {
      setLoadingStudent(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    if (activeTab === 'monthly') {
      Promise.resolve().then(() => {
        if (active) void fetchMonthlyReport(selectedYear, selectedMonth);
      });
    } else if (activeTab === 'student' && selectedStudentId) {
      Promise.resolve().then(() => {
        if (active) void fetchStudentHistory(selectedStudentId);
      });
    }
    return () => {
      active = false;
    };
  }, [
    activeTab,
    selectedYear,
    selectedMonth,
    selectedStudentId,
    fetchMonthlyReport,
    fetchStudentHistory,
  ]);

  // Filtered daily rows & summary
  const filteredDailyRows = useMemo(() => {
    const q = dailySearch.trim().toLowerCase();
    return dailyRows.filter((row) => {
      if (dailyStatusFilter !== 'All' && row.status !== dailyStatusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        row.student_name.toLowerCase().includes(q) ||
        row.student_code.toLowerCase().includes(q)
      );
    });
  }, [dailyRows, dailySearch, dailyStatusFilter]);

  const dailySummary = useMemo(() => {
    const present = dailyRows.filter((r) => r.status === 'Present').length;
    const absent = dailyRows.filter((r) => r.status === 'Absent').length;
    const total = present + absent;
    const pct = total > 0 ? Math.round((present / total) * 100) : 0;
    return { total, present, absent, pct };
  }, [dailyRows]);

  // Monthly computed rows
  const monthlyRows = useMemo(() => {
    const q = monthlySearch.trim().toLowerCase();
    return students
      .map((student) => {
        const stat = monthlyCounts[student.id] ?? { present: 0, absent: 0 };
        const total = stat.present + stat.absent;
        const pct = total > 0 ? Math.round((stat.present / total) * 100) : 0;
        return {
          student,
          present: stat.present,
          absent: stat.absent,
          total,
          pct,
        };
      })
      .filter((item) => {
        if (item.student.status === 'Inactive' && item.total === 0) return false;
        if (!q) return true;
        return (
          item.student.full_name.toLowerCase().includes(q) ||
          item.student.student_code.toLowerCase().includes(q)
        );
      });
  }, [students, monthlyCounts, monthlySearch]);

  const monthlyTotals = useMemo(() => {
    let present = 0;
    let absent = 0;
    for (const row of monthlyRows) {
      present += row.present;
      absent += row.absent;
    }
    const total = present + absent;
    const pct = total > 0 ? Math.round((present / total) * 100) : 0;
    return { present, absent, total, pct };
  }, [monthlyRows]);

  // Student history summary
  const selectedStudent = useMemo(
    () => students.find((s) => s.id === selectedStudentId) ?? null,
    [students, selectedStudentId]
  );

  const studentSummary = useMemo(() => {
    const present = studentHistory.filter((r) => r.status === 'Present').length;
    const absent = studentHistory.filter((r) => r.status === 'Absent').length;
    const total = present + absent;
    const pct = total > 0 ? Math.round((present / total) * 100) : 0;
    return { present, absent, total, pct };
  }, [studentHistory]);

  function handleExportCsv() {
    if (activeTab === 'daily') {
      downloadCsv(
        `silambam-daily-attendance-${dailyDate}.csv`,
        [
          'Student ID',
          'Student Name',
          'Contact Number',
          'Date',
          'Status',
          'Marked By',
          'Last Updated',
        ],
        filteredDailyRows.map((r) => [
          r.student_code,
          r.student_name,
          r.contact_number,
          r.attendance_date,
          r.status,
          r.marked_by_name,
          formatDateTime(r.updated_at),
        ])
      );
    } else if (activeTab === 'monthly') {
      downloadCsv(
        `silambam-monthly-report-${selectedYear}-${String(selectedMonth).padStart(2, '0')}.csv`,
        [
          'Student ID',
          'Student Name',
          'Student Status',
          'Present Days',
          'Absent Days',
          'Total Marked',
          'Attendance %',
        ],
        monthlyRows.map((r) => [
          r.student.student_code,
          r.student.full_name,
          r.student.status,
          r.present,
          r.absent,
          r.total,
          `${r.pct}%`,
        ])
      );
    } else if (selectedStudent) {
      downloadCsv(
        `silambam-student-${selectedStudent.student_code}-history.csv`,
        ['Student ID', 'Student Name', 'Date', 'Status', 'Marked By', 'Last Updated'],
        studentHistory.map((r) => [
          selectedStudent.student_code,
          selectedStudent.full_name,
          r.attendance_date,
          r.status,
          r.marked_by_name,
          formatDateTime(r.updated_at),
        ])
      );
    }
  }

  async function handleExportExcel() {
    setExportingExcel(true);
    setError(null);
    try {
      const params = new URLSearchParams({ type: activeTab });
      if (activeTab === 'daily') {
        params.set('date', dailyDate);
      } else if (activeTab === 'monthly') {
        params.set('year', String(selectedYear));
        params.set('month', String(selectedMonth));
      } else if (activeTab === 'student') {
        if (!selectedStudentId) return;
        params.set('studentId', selectedStudentId);
      }

      const res = await fetch(`/api/reports/export?${params.toString()}`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Failed to export Excel report.');
      }

      const blob = await res.blob();
      const disposition = res.headers.get('Content-Disposition') ?? '';
      const match = disposition.match(/filename="([^"]+)"/);
      const filename = match?.[1] ?? `silambam-${activeTab}-report.xlsx`;

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to export Excel file.'
      );
    } finally {
      setExportingExcel(false);
    }
  }

  const yearOptions = useMemo(() => {
    const years: number[] = [];
    for (let y = todayYear; y >= todayYear - 4; y -= 1) {
      years.push(y);
    }
    return years;
  }, [todayYear]);

  return (
    <div className="space-y-5">
      {/* Header & Exports */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0F172A] tracking-tight">
            Attendance Reports
          </h1>
          <p className="mt-0.5 text-sm text-[#64748B]">
            Daily logs, monthly summaries, and individual student attendance history.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
          >
            <Download className="h-4 w-4 text-[#0A244D]" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={exportingExcel}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0A244D] px-3.5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#12366D] disabled:opacity-60"
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>{exportingExcel ? 'Exporting...' : 'Excel (.xlsx)'}</span>
          </button>
        </div>
      </div>

      {/* Report Tabs */}
      <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-[#E2E8F0] bg-white p-1.5">
        {[
          { id: 'daily', label: 'Daily Report', icon: Calendar },
          { id: 'monthly', label: 'Monthly Report', icon: BarChart3 },
          { id: 'student', label: 'Student History', icon: User },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as ReportTab)}
              className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs sm:text-sm font-semibold ${
                active
                  ? 'bg-[#0A244D] text-white shadow-xs'
                  : 'text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0 hidden sm:inline" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {error ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800"
        >
          <AlertCircle className="h-4.5 w-4.5 shrink-0 mt-0.5 text-red-600" />
          <span>{error}</span>
        </div>
      ) : null}

      {/* DAILY REPORT */}
      {activeTab === 'daily' ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="sm:w-48">
                <label className="block text-xs font-medium text-[#64748B] mb-1">
                  Select Date
                </label>
                <input
                  type="date"
                  max={today}
                  value={dailyDate}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (!val) return;
                    setDailyDate(val);
                    fetchDailyReport(val);
                  }}
                  className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-sm font-medium text-[#0F172A] focus:border-[#0A244D] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex-1">
                <label className="block text-xs font-medium text-[#64748B] mb-1">
                  Search Student
                </label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]" />
                  <input
                    type="search"
                    value={dailySearch}
                    onChange={(e) => setDailySearch(e.target.value)}
                    placeholder="Name or Student ID..."
                    className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] pl-9 pr-3 text-sm text-[#0F172A] focus:border-[#0A244D] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="sm:w-44">
                <label className="block text-xs font-medium text-[#64748B] mb-1">
                  Status
                </label>
                <select
                  value={dailyStatusFilter}
                  onChange={(e) =>
                    setDailyStatusFilter(
                      e.target.value as 'All' | AttendanceStatus
                    )
                  }
                  className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-sm font-medium text-[#0F172A] focus:border-[#0A244D] focus:bg-white focus:outline-none"
                >
                  <option value="All">All Marked</option>
                  <option value="Present">Present Only</option>
                  <option value="Absent">Absent Only</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2 pt-1">
              <MetricBox label="Marked" value={dailySummary.total} />
              <MetricBox label="Present" value={dailySummary.present} tone="green" />
              <MetricBox label="Absent" value={dailySummary.absent} tone="red" />
              <MetricBox label="Rate" value={`${dailySummary.pct}%`} tone="green" />
            </div>
          </div>

          {loadingDaily ? (
            <div className="h-48 rounded-2xl border border-[#E2E8F0] bg-white animate-pulse" />
          ) : filteredDailyRows.length === 0 ? (
            <EmptyReport
              title="No attendance records for this date"
              description={`No attendance was recorded on ${formatDisplayDate(dailyDate)}.`}
            />
          ) : (
            <>
              <div className="grid gap-2.5 md:hidden">
                {filteredDailyRows.map((row) => (
                  <div
                    key={row.id}
                    className="rounded-2xl border border-[#E2E8F0] bg-white p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <span className="font-mono text-xs font-semibold text-[#0A244D]">
                        {row.student_code}
                      </span>
                      <p className="text-sm font-bold text-[#0F172A] truncate">
                        {row.student_name}
                      </p>
                      <p className="text-xs text-[#64748B] truncate">
                        Marked by {row.marked_by_name} • {formatDateTime(row.updated_at)}
                      </p>
                    </div>
                    <StatusBadge
                      label={row.status}
                      variant={row.status === 'Present' ? 'green' : 'red'}
                    />
                  </div>
                ))}
              </div>

              <div className="hidden md:block rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                        <th className="px-4 py-3.5">Student ID</th>
                        <th className="px-4 py-3.5">Student Name</th>
                        <th className="px-4 py-3.5">Contact</th>
                        <th className="px-4 py-3.5">Status</th>
                        <th className="px-4 py-3.5">Marked By</th>
                        <th className="px-4 py-3.5">Updated At</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9] text-sm">
                      {filteredDailyRows.map((row) => (
                        <tr key={row.id} className="hover:bg-[#F8FAFC]/70">
                          <td className="px-4 py-3 font-mono text-xs font-semibold text-[#0A244D]">
                            {row.student_code}
                          </td>
                          <td className="px-4 py-3 font-semibold text-[#0F172A]">
                            {row.student_name}
                          </td>
                          <td className="px-4 py-3 text-[#64748B]">
                            {row.contact_number}
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge
                              label={row.status}
                              variant={row.status === 'Present' ? 'green' : 'red'}
                            />
                          </td>
                          <td className="px-4 py-3 text-[#334155]">
                            {row.marked_by_name}
                          </td>
                          <td className="px-4 py-3 text-[#64748B] whitespace-nowrap">
                            {formatDateTime(row.updated_at)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      ) : null}

      {/* MONTHLY REPORT */}
      {activeTab === 'monthly' ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-3.5 sm:p-4 space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">
                  Month
                </label>
                <select
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(Number(e.target.value))}
                  className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-sm font-medium text-[#0F172A] focus:border-[#0A244D] focus:bg-white focus:outline-none"
                >
                  {MONTHS.map((name, idx) => (
                    <option key={name} value={idx + 1}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">
                  Year
                </label>
                <select
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(Number(e.target.value))}
                  className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-sm font-medium text-[#0F172A] focus:border-[#0A244D] focus:bg-white focus:outline-none"
                >
                  {yearOptions.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">
                  Search Student
                </label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]" />
                  <input
                    type="search"
                    value={monthlySearch}
                    onChange={(e) => setMonthlySearch(e.target.value)}
                    placeholder="Name or ID..."
                    className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] pl-9 pr-3 text-sm text-[#0F172A] focus:border-[#0A244D] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2 pt-1">
              <MetricBox label="Sessions" value={monthlyTotals.total} />
              <MetricBox label="Present" value={monthlyTotals.present} tone="green" />
              <MetricBox label="Absent" value={monthlyTotals.absent} tone="red" />
              <MetricBox label="Avg %" value={`${monthlyTotals.pct}%`} tone="green" />
            </div>
          </div>

          {loadingMonthly ? (
            <div className="h-48 rounded-2xl border border-[#E2E8F0] bg-white animate-pulse" />
          ) : monthlyRows.length === 0 ? (
            <EmptyReport
              title="No monthly data available"
              description="Add students and mark attendance to generate monthly reports."
            />
          ) : (
            <>
              <div className="grid gap-2.5 md:hidden">
                {monthlyRows.map((row) => (
                  <div
                    key={row.student.id}
                    className="rounded-2xl border border-[#E2E8F0] bg-white p-3.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-mono text-xs font-semibold text-[#0A244D]">
                          {row.student.student_code}
                        </span>
                        <p className="text-sm font-bold text-[#0F172A] truncate">
                          {row.student.full_name}
                        </p>
                      </div>
                      <StatusBadge
                        label={`${row.pct}%`}
                        variant={row.pct >= 75 ? 'green' : row.total === 0 ? 'gray' : 'amber'}
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <div className="rounded-lg bg-[#F0F7FF] px-2.5 py-1.5 text-[#0A244D] font-semibold">
                        Present: {row.present}
                      </div>
                      <div className="rounded-lg bg-red-50 px-2.5 py-1.5 text-red-700 font-semibold">
                        Absent: {row.absent}
                      </div>
                      <div className="rounded-lg bg-[#F8FAFC] px-2.5 py-1.5 text-[#334155] font-semibold">
                        Total: {row.total}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden md:block rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                        <th className="px-4 py-3.5">Student ID</th>
                        <th className="px-4 py-3.5">Student Name</th>
                        <th className="px-4 py-3.5">Status</th>
                        <th className="px-4 py-3.5">Present Days</th>
                        <th className="px-4 py-3.5">Absent Days</th>
                        <th className="px-4 py-3.5">Total Marked</th>
                        <th className="px-4 py-3.5">Attendance %</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9] text-sm">
                      {monthlyRows.map((row) => (
                        <tr key={row.student.id} className="hover:bg-[#F8FAFC]/70">
                          <td className="px-4 py-3 font-mono text-xs font-semibold text-[#0A244D]">
                            {row.student.student_code}
                          </td>
                          <td className="px-4 py-3 font-semibold text-[#0F172A]">
                            {row.student.full_name}
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge
                              label={row.student.status}
                              variant={row.student.status === 'Active' ? 'green' : 'gray'}
                            />
                          </td>
                          <td className="px-4 py-3 font-semibold text-[#0A244D]">
                            {row.present}
                          </td>
                          <td className="px-4 py-3 font-semibold text-red-700">
                            {row.absent}
                          </td>
                          <td className="px-4 py-3 text-[#334155]">{row.total}</td>
                          <td className="px-4 py-3">
                            <StatusBadge
                              label={`${row.pct}%`}
                              variant={
                                row.pct >= 75
                                  ? 'green'
                                  : row.total === 0
                                  ? 'gray'
                                  : 'amber'
                              }
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      ) : null}

      {/* INDIVIDUAL STUDENT HISTORY */}
      {activeTab === 'student' ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-3.5 sm:p-4 space-y-3">
            <div>
              <label
                htmlFor="student-select"
                className="block text-xs font-medium text-[#64748B] mb-1"
              >
                Select Student
              </label>
              <select
                id="student-select"
                value={selectedStudentId}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className="w-full min-h-[46px] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-sm font-medium text-[#0F172A] focus:border-[#0A244D] focus:bg-white focus:outline-none"
              >
                {students.length === 0 ? (
                  <option value="">No students available</option>
                ) : (
                  students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.student_code} — {s.full_name} ({s.status})
                    </option>
                  ))
                )}
              </select>
            </div>

            {selectedStudent ? (
              <div className="grid grid-cols-4 gap-2 pt-1">
                <MetricBox label="Total Days" value={studentSummary.total} />
                <MetricBox label="Present" value={studentSummary.present} tone="green" />
                <MetricBox label="Absent" value={studentSummary.absent} tone="red" />
                <MetricBox label="Rate" value={`${studentSummary.pct}%`} tone="green" />
              </div>
            ) : null}
          </div>

          {loadingStudent ? (
            <div className="h-48 rounded-2xl border border-[#E2E8F0] bg-white animate-pulse" />
          ) : !selectedStudent || studentHistory.length === 0 ? (
            <EmptyReport
              title="No attendance history yet"
              description={
                selectedStudent
                  ? `No attendance has been marked for ${selectedStudent.full_name} yet.`
                  : 'Select a student to view their date-wise attendance history.'
              }
            />
          ) : (
            <>
              <div className="grid gap-2.5 md:hidden">
                {studentHistory.map((row) => (
                  <div
                    key={row.id}
                    className="rounded-2xl border border-[#E2E8F0] bg-white p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#0F172A]">
                        {formatDisplayDate(row.attendance_date)}
                      </p>
                      <p className="text-xs text-[#64748B] truncate">
                        Marked by {row.marked_by_name} • {formatDateTime(row.updated_at)}
                      </p>
                    </div>
                    <StatusBadge
                      label={row.status}
                      variant={row.status === 'Present' ? 'green' : 'red'}
                    />
                  </div>
                ))}
              </div>

              <div className="hidden md:block rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                        <th className="px-4 py-3.5">Date</th>
                        <th className="px-4 py-3.5">Status</th>
                        <th className="px-4 py-3.5">Marked By</th>
                        <th className="px-4 py-3.5">Last Updated</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9] text-sm">
                      {studentHistory.map((row) => (
                        <tr key={row.id} className="hover:bg-[#F8FAFC]/70">
                          <td className="px-4 py-3 font-semibold text-[#0F172A]">
                            {formatDisplayDate(row.attendance_date)}
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge
                              label={row.status}
                              variant={row.status === 'Present' ? 'green' : 'red'}
                            />
                          </td>
                          <td className="px-4 py-3 text-[#334155]">
                            {row.marked_by_name}
                          </td>
                          <td className="px-4 py-3 text-[#64748B]">
                            {formatDateTime(row.updated_at)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}

function MetricBox({
  label,
  value,
  tone = 'neutral',
}: {
  label: string;
  value: string | number;
  tone?: 'neutral' | 'green' | 'red';
}) {
  const styles =
    tone === 'green'
      ? 'bg-[#F0F7FF] border-[#E0F2FE] text-[#0A244D]'
      : tone === 'red'
      ? 'bg-red-50 border-red-200 text-red-700'
      : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#0F172A]';

  return (
    <div className={`rounded-xl border px-2 py-2 text-center ${styles}`}>
      <p className="text-[11px] font-medium opacity-80">{label}</p>
      <p className="text-sm sm:text-base font-bold leading-tight mt-0.5">{value}</p>
    </div>
  );
}

function EmptyReport({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-[#E2E8F0] bg-white p-8 text-center">
      <p className="text-base font-semibold text-[#0F172A]">{title}</p>
      <p className="mt-1 text-sm text-[#64748B]">{description}</p>
    </div>
  );
}
