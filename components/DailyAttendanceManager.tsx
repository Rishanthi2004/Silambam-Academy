'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Calendar,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Save,
  Search,
  Users,
  X,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { formatDisplayDate, getTodayDateString, shiftDate } from '@/lib/date';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import type { AttendanceStatus, Student } from '@/types/database';

interface AttendanceRowInfo {
  status: AttendanceStatus;
  markedByName: string;
  updatedAt: string;
}

type ActiveStudentItem = Pick<Student, 'id' | 'student_code' | 'full_name' | 'status'>;

interface DailyAttendanceManagerProps {
  activeStudents: ActiveStudentItem[];
  initialDate: string;
  initialRecords: Record<string, AttendanceRowInfo>;
  currentUserId: string;
  currentUserName: string;
}

export function DailyAttendanceManager({
  activeStudents,
  initialDate,
  initialRecords,
  currentUserId,
  currentUserName,
}: DailyAttendanceManagerProps) {
  const router = useRouter();
  const today = getTodayDateString();

  const [selectedDate, setSelectedDate] = useState(initialDate);
  const [searchQuery, setSearchQuery] = useState('');
  const [savedRecords, setSavedRecords] =
    useState<Record<string, AttendanceRowInfo>>(initialRecords);
  const [draftStatuses, setDraftStatuses] = useState<
    Record<string, AttendanceStatus>
  >(() => {
    const map: Record<string, AttendanceStatus> = {};
    Object.entries(initialRecords).forEach(([studentId, info]) => {
      map[studentId] = info.status;
    });
    return map;
  });

  const [loadingDate, setLoadingDate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [confirmMarkAllOpen, setConfirmMarkAllOpen] = useState(false);

  const loadDateAttendance = useCallback(async (dateStr: string) => {
    setLoadingDate(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const supabase = createClient();
      const { data, error: fetchError } = await supabase
        .from('attendance')
        .select(
          'student_id, status, updated_at, marker:profiles!attendance_marked_by_fkey(full_name)'
        )
        .eq('attendance_date', dateStr);

      if (fetchError) {
        throw new Error(fetchError.message);
      }

      const nextSaved: Record<string, AttendanceRowInfo> = {};
      const nextDraft: Record<string, AttendanceStatus> = {};

      for (const row of data ?? []) {
        const markerObj = row.marker as unknown as { full_name?: string } | null;
        nextSaved[row.student_id] = {
          status: row.status as AttendanceStatus,
          markedByName: markerObj?.full_name ?? 'Staff',
          updatedAt: row.updated_at,
        };
        nextDraft[row.student_id] = row.status as AttendanceStatus;
      }

      setSavedRecords(nextSaved);
      setDraftStatuses(nextDraft);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load attendance for this date.'
      );
    } finally {
      setLoadingDate(false);
    }
  }, []);

  useEffect(() => {
    if (!successMsg) return;
    const t = setTimeout(() => setSuccessMsg(null), 4000);
    return () => clearTimeout(t);
  }, [successMsg]);

  function handleDateChange(newDate: string) {
    if (!newDate) return;
    setSelectedDate(newDate);
    loadDateAttendance(newDate);
  }

  function setStudentStatus(studentId: string, status: AttendanceStatus) {
    setDraftStatuses((prev) => ({ ...prev, [studentId]: status }));
    setSuccessMsg(null);
  }

  function applyMarkAllPresent() {
    setDraftStatuses((prev) => {
      const next = { ...prev };
      for (const student of activeStudents) {
        next[student.id] = 'Present';
      }
      return next;
    });
    setConfirmMarkAllOpen(false);
    setSuccessMsg(null);
  }

  function handleMarkAllClick() {
    const hasExistingAbsent = activeStudents.some(
      (s) => draftStatuses[s.id] === 'Absent'
    );
    if (hasExistingAbsent) {
      setConfirmMarkAllOpen(true);
    } else {
      applyMarkAllPresent();
    }
  }

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return activeStudents;
    return activeStudents.filter(
      (s) =>
        s.full_name.toLowerCase().includes(q) ||
        s.student_code.toLowerCase().includes(q)
    );
  }, [activeStudents, searchQuery]);

  const summary = useMemo(() => {
    let present = 0;
    let absent = 0;
    for (const student of activeStudents) {
      const status = draftStatuses[student.id];
      if (status === 'Present') present += 1;
      else if (status === 'Absent') absent += 1;
    }
    const marked = present + absent;
    const unmarked = activeStudents.length - marked;
    const percentage = marked > 0 ? Math.round((present / marked) * 100) : 0;
    return {
      total: activeStudents.length,
      present,
      absent,
      marked,
      unmarked,
      percentage,
    };
  }, [activeStudents, draftStatuses]);

  const hasUnsavedChanges = useMemo(() => {
    for (const student of activeStudents) {
      const draft = draftStatuses[student.id];
      const saved = savedRecords[student.id]?.status;
      if (draft && draft !== saved) return true;
    }
    return false;
  }, [activeStudents, draftStatuses, savedRecords]);

  async function handleSaveAttendance() {
    const rowsToUpsert = activeStudents
      .filter((s) => draftStatuses[s.id] === 'Present' || draftStatuses[s.id] === 'Absent')
      .map((s) => ({
        student_id: s.id,
        attendance_date: selectedDate,
        status: draftStatuses[s.id],
        marked_by: currentUserId,
      }));

    if (rowsToUpsert.length === 0) {
      setError('Mark at least one student as Present or Absent before saving.');
      return;
    }

    setSaving(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const supabase = createClient();
      const { data, error: upsertError } = await supabase
        .from('attendance')
        .upsert(rowsToUpsert, { onConflict: 'student_id,attendance_date' })
        .select('student_id, status, updated_at');

      if (upsertError) {
        throw new Error(upsertError.message);
      }

      const updatedSaved: Record<string, AttendanceRowInfo> = { ...savedRecords };
      for (const row of data ?? []) {
        updatedSaved[row.student_id] = {
          status: row.status as AttendanceStatus,
          markedByName: currentUserName,
          updatedAt: row.updated_at,
        };
      }
      setSavedRecords(updatedSaved);
      setSuccessMsg(
        `Saved attendance for ${rowsToUpsert.length} student${
          rowsToUpsert.length === 1 ? '' : 's'
        } on ${formatDisplayDate(selectedDate)}.`
      );
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to save attendance.'
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-3 pb-24 sm:pb-6">
      {/* Compact Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-2xl font-bold text-[#0F172A] tracking-tight truncate">
            Daily Attendance
          </h1>
          <p className="hidden sm:block mt-0.5 text-sm text-[#64748B]">
            Tap Present or Absent for each student, then tap Save Attendance.
          </p>
        </div>

        <button
          type="button"
          onClick={handleMarkAllClick}
          disabled={activeStudents.length === 0 || loadingDate}
          className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#0A244D]/25 bg-[#F0F7FF] px-3 py-2 text-xs sm:text-sm font-semibold text-[#0A244D] hover:bg-[#E0F2FE] disabled:opacity-50"
        >
          <CheckCheck className="h-4 w-4" />
          <span>Mark All Present</span>
        </button>
      </div>

      {/* Compact Date, Search & Summary */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-3 sm:p-4 space-y-2.5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          {/* Date Stepper */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleDateChange(shiftDate(selectedDate, -1))}
              aria-label="Previous day"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] hover:bg-[#F1F5F9]"
            >
              <ChevronLeft className="h-4.5 w-4.5" />
            </button>

            <div className="relative flex-1 sm:w-44">
              <Calendar className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#0A244D]" />
              <input
                type="date"
                max={today}
                value={selectedDate}
                onChange={(e) => handleDateChange(e.target.value)}
                aria-label="Attendance date"
                className="w-full min-h-[40px] rounded-xl border border-[#E2E8F0] bg-white pl-9 pr-2.5 text-xs sm:text-sm font-semibold text-[#0F172A] focus:border-[#0A244D] focus:outline-none focus:ring-2 focus:ring-[#0A244D]/15"
              />
            </div>

            <button
              type="button"
              onClick={() => handleDateChange(shiftDate(selectedDate, 1))}
              disabled={selectedDate >= today}
              aria-label="Next day"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] hover:bg-[#F1F5F9] disabled:opacity-40"
            >
              <ChevronRight className="h-4.5 w-4.5" />
            </button>
          </div>

          {/* Search */}
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name or ID..."
              className="w-full min-h-[40px] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] pl-9 pr-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0A244D] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0A244D]/15"
            />
          </div>
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-4 gap-1.5">
          <SummaryPill label="Active" value={summary.total} tone="neutral" />
          <SummaryPill label="Present" value={summary.present} tone="green" />
          <SummaryPill label="Absent" value={summary.absent} tone="red" />
          <SummaryPill label="Rate" value={`${summary.percentage}%`} tone="navy" />
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs sm:text-sm text-red-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
          <span>{error}</span>
        </div>
      ) : null}

      {successMsg ? (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-[#BAE6FD] bg-[#F0F7FF] px-3 py-2.5 text-xs sm:text-sm font-medium text-[#0A244D]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-[#0A244D]" />
          <span>{successMsg}</span>
        </div>
      ) : null}

      {/* Compact Student Attendance List */}
      {loadingDate ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white divide-y divide-[#F1F5F9] overflow-hidden">
          {[1, 2, 3, 4, 5].map((item) => (
            <div key={item} className="h-14 px-3 py-2.5 animate-pulse bg-[#F8FAFC]/60" />
          ))}
        </div>
      ) : activeStudents.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#E2E8F0] bg-white p-8 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F0F7FF] text-[#0A244D]">
            <Users className="h-6 w-6" />
          </div>
          <h2 className="text-base font-semibold text-[#0F172A]">
            No active students found
          </h2>
          <p className="mt-1 text-sm text-[#64748B]">
            Add active students in Student Management before marking attendance.
          </p>
        </div>
      ) : filteredStudents.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#E2E8F0] bg-white p-6 text-center text-sm text-[#64748B]">
          No active students match &ldquo;{searchQuery}&rdquo;.
        </div>
      ) : (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white divide-y divide-[#F1F5F9] overflow-hidden">
          {filteredStudents.map((student) => {
            const status = draftStatuses[student.id];
            const savedInfo = savedRecords[student.id];
            const isUnsaved = Boolean(status && status !== savedInfo?.status);

            return (
              <div
                key={student.id}
                className={`flex items-center justify-between gap-2 px-3 py-2.5 sm:px-4 ${
                  status === 'Present'
                    ? 'bg-emerald-50/45'
                    : status === 'Absent'
                    ? 'bg-red-50/40'
                    : 'bg-white'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm sm:text-base font-semibold text-[#0F172A] truncate">
                    {student.full_name}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#64748B] truncate">
                    <span className="font-mono font-semibold text-[#0A244D]">
                      {student.student_code}
                    </span>
                    {isUnsaved ? (
                      <span className="ml-1.5 font-semibold text-amber-700">
                        • Unsaved
                      </span>
                    ) : savedInfo ? (
                      <span className="ml-1.5">
                        • {savedInfo.markedByName}
                      </span>
                    ) : null}
                  </p>
                </div>

                {/* Compact, Easy-to-Tap Present / Absent Buttons */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setStudentStatus(student.id, 'Present')}
                    aria-pressed={status === 'Present'}
                    className={`inline-flex min-h-[42px] items-center justify-center gap-1 rounded-xl border px-2.5 sm:px-3.5 text-xs sm:text-sm font-semibold ${
                      status === 'Present'
                        ? 'border-emerald-700 bg-emerald-700 text-white shadow-xs'
                        : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] hover:bg-emerald-50 hover:border-emerald-200'
                    }`}
                  >
                    <Check className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                    <span>Present</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setStudentStatus(student.id, 'Absent')}
                    aria-pressed={status === 'Absent'}
                    className={`inline-flex min-h-[42px] items-center justify-center gap-1 rounded-xl border px-2.5 sm:px-3.5 text-xs sm:text-sm font-semibold ${
                      status === 'Absent'
                        ? 'border-red-600 bg-red-600 text-white shadow-xs'
                        : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] hover:bg-red-50 hover:border-red-200'
                    }`}
                  >
                    <X className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                    <span>Absent</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Sticky Save Bar (positioned above mobile bottom nav on < lg) */}
      {activeStudents.length > 0 ? (
        <div className="fixed bottom-16 inset-x-0 z-20 border-t border-[#E2E8F0] bg-white/95 backdrop-blur px-3 py-2.5 lg:static lg:border lg:rounded-2xl lg:px-4 lg:py-3.5 lg:mt-4">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-semibold text-[#0F172A] truncate">
                {summary.marked} of {summary.total} marked
                {hasUnsavedChanges ? ' • Unsaved changes' : ''}
              </p>
              <p className="text-[11px] text-[#64748B] truncate">
                {formatDisplayDate(selectedDate)} ({summary.present}P / {summary.absent}A)
              </p>
            </div>

            <button
              type="button"
              onClick={handleSaveAttendance}
              disabled={saving || summary.marked === 0}
              className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#0A244D] px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#12366D] disabled:opacity-50"
            >
              <Save className="h-4.5 w-4.5" />
              <span>{saving ? 'Saving...' : 'Save Attendance'}</span>
            </button>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={confirmMarkAllOpen}
        onClose={() => setConfirmMarkAllOpen(false)}
        onConfirm={applyMarkAllPresent}
        tone="primary"
        title="Mark All Students Present?"
        description="Some students are currently marked Absent for this date. Marking all present will set every active student to Present until you save."
        confirmLabel="Mark All Present"
      />
    </div>
  );
}

function SummaryPill({
  label,
  value,
  tone,
}: {
  label: string;
  value: string | number;
  tone: 'neutral' | 'green' | 'red' | 'navy';
}) {
  const styles =
    tone === 'green'
      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
      : tone === 'red'
      ? 'bg-red-50 border-red-200 text-red-700'
      : tone === 'navy'
      ? 'bg-[#F0F7FF] border-[#BAE6FD] text-[#0A244D]'
      : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#0F172A]';

  return (
    <div className={`rounded-xl border px-1.5 py-1.5 text-center ${styles}`}>
      <p className="text-[10px] sm:text-[11px] font-medium opacity-80">{label}</p>
      <p className="text-xs sm:text-base font-bold leading-tight">{value}</p>
    </div>
  );
}
