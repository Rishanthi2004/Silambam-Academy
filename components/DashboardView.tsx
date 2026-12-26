import React from 'react';
import Link from 'next/link';
import {
  Users,
  UserCheck,
  UserX,
  Percent,
  CheckSquare,
  UserPlus,
  Clock,
  ArrowRight,
} from 'lucide-react';
import { formatDateTime, formatDisplayDate } from '@/lib/date';
import { StatusBadge } from '@/components/ui/StatusBadge';
import type { DashboardMetrics } from '@/lib/queries/dashboard';
import type { UserRole } from '@/types/database';

interface DashboardViewProps {
  role: UserRole;
  userName: string;
  metrics: DashboardMetrics;
}

export function DashboardView({ role, userName, metrics }: DashboardViewProps) {
  const isAdmin = role === 'admin';
  const basePath = isAdmin ? '/admin' : '/staff';

  return (
    <div className="space-y-6">
      {/* Header & Quick Actions */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0f1f17] tracking-tight">
            {isAdmin ? 'Admin Dashboard' : 'Staff Dashboard'}
          </h1>
          <p className="mt-0.5 text-sm text-[#52665b]">
            Welcome, {userName} • Today ({formatDisplayDate(metrics.todayDate)})
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:flex sm:items-center">
          <Link
            href={`${basePath}/attendance`}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#14532d] px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#166534]"
          >
            <CheckSquare className="h-4.5 w-4.5 shrink-0" />
            <span>{isAdmin ? 'Quick Mark Attendance' : 'Mark Attendance'}</span>
          </Link>
          <Link
            href={`${basePath}/students?add=1`}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-[#14532d]/25 bg-[#f0fdf4] px-4 py-2.5 text-sm font-semibold text-[#14532d] hover:bg-[#dcfce7]"
          >
            <UserPlus className="h-4.5 w-4.5 shrink-0" />
            <span>{isAdmin ? 'Quick Add Student' : 'Add Student'}</span>
          </Link>
        </div>
      </div>

      {/* KPI Grid */}
      <section aria-label="Attendance summary">
        <div
          className={`grid grid-cols-2 gap-3 sm:gap-4 ${
            isAdmin ? 'lg:grid-cols-5' : 'lg:grid-cols-4'
          }`}
        >
          <StatCard
            title="Total Students"
            value={metrics.totalStudents}
            subtitle={`${metrics.activeStudents} active`}
            icon={Users}
          />

          {isAdmin ? (
            <StatCard
              title="Active Students"
              value={metrics.activeStudents}
              subtitle={`${Math.max(0, metrics.totalStudents - metrics.activeStudents)} inactive`}
              icon={UserCheck}
              tone="green"
            />
          ) : null}

          <StatCard
            title="Today's Present"
            value={metrics.todayPresent}
            subtitle={`of ${metrics.todayMarked} marked`}
            icon={UserCheck}
            tone="green"
          />

          <StatCard
            title="Today's Absent"
            value={metrics.todayAbsent}
            subtitle={`of ${metrics.todayMarked} marked`}
            icon={UserX}
            tone="red"
          />

          <StatCard
            title="Attendance %"
            value={`${metrics.attendancePercentage}%`}
            subtitle={
              metrics.todayMarked > 0
                ? `${metrics.todayMarked}/${metrics.activeStudents} active marked`
                : 'Not marked today'
            }
            icon={Percent}
            tone="green"
            className={isAdmin ? 'col-span-2 lg:col-span-1' : ''}
          />
        </div>
      </section>

      {/* Activity & Recent Students */}
      <div className={`grid gap-5 ${isAdmin ? 'lg:grid-cols-12' : 'grid-cols-1'}`}>
        {/* Recent Attendance Activity */}
        <section
          className={`rounded-2xl border border-[#e2e8e4] bg-white p-4 sm:p-5 ${
            isAdmin ? 'lg:col-span-7' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <Clock className="h-4.5 w-4.5 text-[#14532d]" />
              <h2 className="text-base font-semibold text-[#0f1f17]">
                Recent Attendance Activity
              </h2>
            </div>
            <Link
              href={`${basePath}/reports`}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#14532d] hover:underline"
            >
              <span>View Reports</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {metrics.recentAttendance.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#e2e8e4] bg-[#f8faf9] p-6 text-center">
              <p className="text-sm font-medium text-[#0f1f17]">
                No attendance records yet
              </p>
              <p className="mt-1 text-xs text-[#52665b]">
                Mark today&apos;s attendance to see live updates here.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#f1f5f3]">
              {metrics.recentAttendance.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0f1f17] truncate">
                      {item.student?.full_name ?? 'Student'}{' '}
                      <span className="font-mono text-xs font-normal text-[#52665b]">
                        ({item.student?.student_code ?? '—'})
                      </span>
                    </p>
                    <p className="mt-0.5 text-xs text-[#52665b] truncate">
                      {formatDisplayDate(item.attendance_date)}
                      {isAdmin && item.marker
                        ? ` • Marked by ${item.marker.full_name}`
                        : ''}
                      {' • '}
                      {formatDateTime(item.updated_at)}
                    </p>
                  </div>
                  <StatusBadge
                    label={item.status}
                    variant={item.status === 'Present' ? 'green' : 'red'}
                  />
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Recently Added Students (Admin Dashboard) */}
        {isAdmin ? (
          <section className="rounded-2xl border border-[#e2e8e4] bg-white p-4 sm:p-5 lg:col-span-5">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2">
                <Users className="h-4.5 w-4.5 text-[#14532d]" />
                <h2 className="text-base font-semibold text-[#0f1f17]">
                  Recently Added Students
                </h2>
              </div>
              <Link
                href="/admin/students"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#14532d] hover:underline"
              >
                <span>All Students</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {metrics.recentStudents.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#e2e8e4] bg-[#f8faf9] p-6 text-center">
                <p className="text-sm font-medium text-[#0f1f17]">
                  No students added yet
                </p>
                <p className="mt-1 text-xs text-[#52665b]">
                  Add your first student to start tracking attendance.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#f1f5f3]">
                {metrics.recentStudents.map((student) => (
                  <div
                    key={student.id}
                    className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0f1f17] truncate">
                        {student.full_name}
                      </p>
                      <p className="mt-0.5 text-xs text-[#52665b] truncate">
                        <span className="font-mono">{student.student_code}</span> • Joined{' '}
                        {formatDisplayDate(student.joining_date)}
                      </p>
                    </div>
                    <StatusBadge
                      label={student.status}
                      variant={student.status === 'Active' ? 'green' : 'gray'}
                    />
                  </div>
                ))}
              </div>
            )}
          </section>
        ) : null}
      </div>
    </div>
  );
}

function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  tone = 'neutral',
  className = '',
}: {
  title: string;
  value: string | number;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  tone?: 'neutral' | 'green' | 'red';
  className?: string;
}) {
  const iconTone =
    tone === 'green'
      ? 'bg-[#dcfce7] text-[#14532d]'
      : tone === 'red'
      ? 'bg-red-50 text-red-700'
      : 'bg-[#f1f5f3] text-[#374a40]';

  return (
    <div
      className={`rounded-2xl border border-[#e2e8e4] bg-white p-4 flex flex-col justify-between gap-2 ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[#52665b] truncate">{title}</span>
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${iconTone}`}
        >
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <div>
        <p className="text-2xl font-bold text-[#0f1f17] tracking-tight">{value}</p>
        <p className="mt-0.5 text-xs text-[#52665b] truncate">{subtitle}</p>
      </div>
    </div>
  );
}
