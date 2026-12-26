'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  UserPlus,
  Edit3,
  UserCheck,
  UserX,
  ClipboardList,
  Search,
  Mail,
  Phone,
  Shield,
  Users,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { formatDateTime, formatDisplayDate } from '@/lib/date';
import {
  validateStaffCreateInput,
  validateStaffUpdateInput,
} from '@/lib/validation';
import { Modal } from '@/components/ui/Modal';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { StatusBadge } from '@/components/ui/StatusBadge';
import type { AttendanceStatus, Profile, Student } from '@/types/database';

interface StaffMemberWithCount extends Profile {
  marked_count: number;
}

interface MarkedAttendanceRow {
  id: string;
  attendance_date: string;
  status: AttendanceStatus;
  updated_at: string;
  student_code: string;
  student_name: string;
}

interface StaffManagerProps {
  initialProfiles: StaffMemberWithCount[];
  serviceKeyConfigured: boolean;
}

export function StaffManager({
  initialProfiles,
  serviceKeyConfigured,
}: StaffManagerProps) {
  const router = useRouter();
  const [profiles, setProfiles] = useState<StaffMemberWithCount[]>(initialProfiles);
  const [searchQuery, setSearchQuery] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  // Create / Edit modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffMemberWithCount | null>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Toggle active dialog
  const [confirmTarget, setConfirmTarget] = useState<StaffMemberWithCount | null>(
    null
  );
  const [toggling, setToggling] = useState(false);

  // Staff attendance activity modal
  const [activityStaff, setActivityStaff] =
    useState<StaffMemberWithCount | null>(null);
  const [activityRows, setActivityRows] = useState<MarkedAttendanceRow[]>([]);
  const [loadingActivity, setLoadingActivity] = useState(false);

  const staffOnly = useMemo(
    () => profiles.filter((p) => p.role === 'staff'),
    [profiles]
  );

  const filteredProfiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return profiles;
    return profiles.filter(
      (p) =>
        p.full_name.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q) ||
        p.phone.toLowerCase().includes(q)
    );
  }, [profiles, searchQuery]);

  function openAddModal() {
    setEditingStaff(null);
    setFullName('');
    setEmail('');
    setPhone('');
    setPassword('');
    setFormErrors({});
    setSubmitError(null);
    setFormOpen(true);
  }

  function openEditModal(member: StaffMemberWithCount) {
    setEditingStaff(member);
    setFullName(member.full_name);
    setEmail(member.email);
    setPhone(member.phone ?? '');
    setPassword('');
    setFormErrors({});
    setSubmitError(null);
    setFormOpen(true);
  }

  async function handleSaveStaff(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError(null);

    if (editingStaff) {
      const validation = validateStaffUpdateInput({
        full_name: fullName,
        phone,
        password: password || undefined,
      });
      if (!validation.valid) {
        setFormErrors(validation.errors);
        return;
      }

      setFormErrors({});
      setSaving(true);
      try {
        const res = await fetch(`/api/admin/staff/${editingStaff.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            full_name: fullName.trim(),
            phone: phone.trim(),
            ...(password ? { password } : {}),
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json.error || 'Failed to update staff account.');
        }

        setProfiles((prev) =>
          prev.map((item) =>
            item.id === editingStaff.id
              ? { ...json.profile, marked_count: item.marked_count }
              : item
          )
        );
        setToast(`Updated staff details for ${json.profile.full_name}.`);
        setFormOpen(false);
        router.refresh();
      } catch (err) {
        setSubmitError(
          err instanceof Error ? err.message : 'Unable to update staff.'
        );
      } finally {
        setSaving(false);
      }
    } else {
      const validation = validateStaffCreateInput({
        full_name: fullName,
        email,
        phone,
        password,
      });
      if (!validation.valid) {
        setFormErrors(validation.errors);
        return;
      }

      setFormErrors({});
      setSaving(true);
      try {
        const res = await fetch('/api/admin/staff', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            full_name: fullName.trim(),
            email: email.trim().toLowerCase(),
            phone: phone.trim(),
            password,
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json.error || 'Failed to create staff account.');
        }

        setProfiles((prev) => [
          { ...json.profile, marked_count: 0 },
          ...prev,
        ]);
        setToast(`Created staff account for ${json.profile.full_name}.`);
        setFormOpen(false);
        router.refresh();
      } catch (err) {
        setSubmitError(
          err instanceof Error ? err.message : 'Unable to create staff account.'
        );
      } finally {
        setSaving(false);
      }
    }
  }

  async function handleConfirmStatusToggle() {
    if (!confirmTarget) return;
    setToggling(true);
    const nextActive = !confirmTarget.is_active;

    try {
      const res = await fetch(`/api/admin/staff/${confirmTarget.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: nextActive }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Failed to change staff status.');
      }

      setProfiles((prev) =>
        prev.map((item) =>
          item.id === confirmTarget.id
            ? { ...json.profile, marked_count: item.marked_count }
            : item
        )
      );
      setToast(
        `${json.profile.full_name} is now ${
          json.profile.is_active ? 'Active' : 'Inactive'
        }.`
      );
      setConfirmTarget(null);
      router.refresh();
    } catch (err) {
      setToast(
        err instanceof Error ? err.message : 'Unable to update staff status.'
      );
      setConfirmTarget(null);
    } finally {
      setToggling(false);
    }
  }

  async function openActivityModal(member: StaffMemberWithCount) {
    setActivityStaff(member);
    setActivityRows([]);
    setLoadingActivity(true);

    try {
      const supabase = createClient();
      const { data } = await supabase
        .from('attendance')
        .select(
          'id, attendance_date, status, updated_at, student:students(student_code, full_name)'
        )
        .eq('marked_by', member.id)
        .order('updated_at', { ascending: false })
        .limit(50);

      const rows = (data ?? []) as Array<{
        id: string;
        attendance_date: string;
        status: string;
        updated_at: string;
        student: unknown;
      }>;
      const mapped: MarkedAttendanceRow[] = rows.map((row) => {
        const studentObj = row.student as Pick<
          Student,
          'student_code' | 'full_name'
        > | null;
        return {
          id: row.id,
          attendance_date: row.attendance_date,
          status: row.status as AttendanceStatus,
          updated_at: row.updated_at,
          student_code: studentObj?.student_code ?? '—',
          student_name: studentObj?.full_name ?? 'Student',
        };
      });
      setActivityRows(mapped);
    } finally {
      setLoadingActivity(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0F172A] tracking-tight">
            Staff Management
          </h1>
          <p className="mt-0.5 text-sm text-[#64748B]">
            {staffOnly.filter((s) => s.is_active).length} active staff •{' '}
            {staffOnly.length} total staff accounts
          </p>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex min-h-[46px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#0A244D] px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#12366D]"
        >
          <UserPlus className="h-4.5 w-4.5" />
          <span>Add Staff Account</span>
        </button>
      </div>

      {!serviceKeyConfigured ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs sm:text-sm text-amber-900">
          <p className="font-semibold">Server Service Role Key Not Set</p>
          <p className="mt-0.5">
            Set <code className="font-mono bg-amber-100 px-1 rounded">SUPABASE_SERVICE_ROLE_KEY</code>{' '}
            in your environment variables so Admin can create and update Staff login credentials.
          </p>
        </div>
      ) : null}

      {toast ? (
        <div
          role="status"
          className="rounded-xl border border-[#BAE6FD] bg-[#F0F7FF] px-4 py-3 text-sm font-medium text-[#0A244D]"
        >
          {toast}
        </div>
      ) : null}

      {/* Search */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-3.5 sm:p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4.5 w-4.5 text-[#64748B]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search staff by name, email, or phone..."
            className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] pl-10 pr-3.5 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0A244D] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0A244D]/15"
          />
        </div>
      </div>

      {/* Staff Cards & Table */}
      {filteredProfiles.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#E2E8F0] bg-white p-8 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F0F7FF] text-[#0A244D]">
            <Users className="h-6 w-6" />
          </div>
          <p className="text-base font-semibold text-[#0F172A]">No matching accounts</p>
          <p className="mt-1 text-sm text-[#64748B]">
            Add a Staff account so instructors can mark daily attendance.
          </p>
        </div>
      ) : (
        <>
          <div className="grid gap-3 md:hidden">
            {filteredProfiles.map((member) => {
              const isStaff = member.role === 'staff';
              return (
                <article
                  key={member.id}
                  className="rounded-2xl border border-[#E2E8F0] bg-white p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <StatusBadge
                          label={isStaff ? 'Staff' : 'Admin'}
                          variant={isStaff ? 'gray' : 'green'}
                        />
                        <StatusBadge
                          label={member.is_active ? 'Active' : 'Inactive'}
                          variant={member.is_active ? 'green' : 'red'}
                        />
                      </div>
                      <h3 className="mt-1.5 text-base font-bold text-[#0F172A] truncate">
                        {member.full_name}
                      </h3>
                    </div>
                    <span className="text-xs font-semibold text-[#0A244D] bg-[#F0F7FF] border border-[#E0F2FE] px-2.5 py-1 rounded-lg shrink-0">
                      {member.marked_count} marked
                    </span>
                  </div>

                  <div className="space-y-1 text-xs text-[#64748B]">
                    <p className="flex items-center gap-1.5 truncate">
                      <Mail className="h-3.5 w-3.5 text-[#0A244D] shrink-0" />
                      <span className="truncate">{member.email}</span>
                    </p>
                    {member.phone ? (
                      <p className="flex items-center gap-1.5">
                        <Phone className="h-3.5 w-3.5 text-[#0A244D] shrink-0" />
                        <span>{member.phone}</span>
                      </p>
                    ) : null}
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => openActivityModal(member)}
                      className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F1F5F9]"
                    >
                      <ClipboardList className="h-3.5 w-3.5" />
                      <span>Activity</span>
                    </button>
                    {isStaff ? (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditModal(member)}
                          className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F1F5F9]"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmTarget(member)}
                          className={`inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border px-2 text-xs font-semibold ${
                            member.is_active
                              ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                              : 'border-[#BAE6FD] bg-[#F0F7FF] text-[#0A244D] hover:bg-[#E0F2FE]'
                          }`}
                        >
                          {member.is_active ? (
                            <>
                              <UserX className="h-3.5 w-3.5" />
                              <span>Disable</span>
                            </>
                          ) : (
                            <>
                              <UserCheck className="h-3.5 w-3.5" />
                              <span>Enable</span>
                            </>
                          )}
                        </button>
                      </>
                    ) : (
                      <div className="col-span-2 flex items-center justify-end text-xs text-[#64748B] gap-1">
                        <Shield className="h-3.5 w-3.5 text-[#0A244D]" />
                        <span>Primary Admin</span>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          <div className="hidden md:block rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                    <th className="px-4 py-3.5">Name</th>
                    <th className="px-4 py-3.5">Email</th>
                    <th className="px-4 py-3.5">Phone</th>
                    <th className="px-4 py-3.5">Role</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-4 py-3.5">Attendance Marked</th>
                    <th className="px-4 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9] text-sm">
                  {filteredProfiles.map((member) => {
                    const isStaff = member.role === 'staff';
                    return (
                      <tr key={member.id} className="hover:bg-[#F8FAFC]/70">
                        <td className="px-4 py-3.5 font-semibold text-[#0F172A]">
                          {member.full_name}
                        </td>
                        <td className="px-4 py-3.5 text-[#334155]">
                          {member.email}
                        </td>
                        <td className="px-4 py-3.5 text-[#64748B]">
                          {member.phone || '—'}
                        </td>
                        <td className="px-4 py-3.5">
                          <StatusBadge
                            label={isStaff ? 'Staff' : 'Admin'}
                            variant={isStaff ? 'gray' : 'green'}
                          />
                        </td>
                        <td className="px-4 py-3.5">
                          <StatusBadge
                            label={member.is_active ? 'Active' : 'Inactive'}
                            variant={member.is_active ? 'green' : 'red'}
                          />
                        </td>
                        <td className="px-4 py-3.5 font-semibold text-[#0A244D]">
                          {member.marked_count} records
                        </td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openActivityModal(member)}
                              className="rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9]"
                            >
                              View Marked
                            </button>
                            {isStaff ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(member)}
                                  className="rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9]"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmTarget(member)}
                                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                                    member.is_active
                                      ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                                      : 'border-[#BAE6FD] bg-[#F0F7FF] text-[#0A244D] hover:bg-[#E0F2FE]'
                                  }`}
                                >
                                  {member.is_active ? 'Deactivate' : 'Activate'}
                                </button>
                              </>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Create / Edit Staff Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingStaff ? 'Edit Staff Account' : 'Create Staff Account'}
        subtitle={
          editingStaff
            ? `Email: ${editingStaff.email}`
            : 'Role is securely locked to Staff (cannot create Admin accounts)'
        }
      >
        <form onSubmit={handleSaveStaff} className="space-y-4">
          {submitError ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              {submitError}
            </div>
          ) : null}

          <div>
            <label className="block text-sm font-medium text-[#0F172A] mb-1.5">
              Full Name <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Aravind Master"
              className="w-full min-h-[46px] rounded-xl border border-[#E2E8F0] px-3.5 text-sm text-[#0F172A] focus:border-[#0A244D] focus:outline-none focus:ring-2 focus:ring-[#0A244D]/15"
            />
            {formErrors.full_name ? (
              <p className="mt-1 text-xs text-red-600">{formErrors.full_name}</p>
            ) : null}
          </div>

          {!editingStaff ? (
            <div>
              <label className="block text-sm font-medium text-[#0F172A] mb-1.5">
                Login Email <span className="text-red-600">*</span>
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="staff@academy.com"
                className="w-full min-h-[46px] rounded-xl border border-[#E2E8F0] px-3.5 text-sm text-[#0F172A] focus:border-[#0A244D] focus:outline-none focus:ring-2 focus:ring-[#0A244D]/15"
              />
              {formErrors.email ? (
                <p className="mt-1 text-xs text-red-600">{formErrors.email}</p>
              ) : null}
            </div>
          ) : null}

          <div>
            <label className="block text-sm font-medium text-[#0F172A] mb-1.5">
              Phone Number
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Optional contact number"
              className="w-full min-h-[46px] rounded-xl border border-[#E2E8F0] px-3.5 text-sm text-[#0F172A] focus:border-[#0A244D] focus:outline-none focus:ring-2 focus:ring-[#0A244D]/15"
            />
            {formErrors.phone ? (
              <p className="mt-1 text-xs text-red-600">{formErrors.phone}</p>
            ) : null}
          </div>

          <div>
            <label className="block text-sm font-medium text-[#0F172A] mb-1.5">
              {editingStaff ? 'New Password (optional)' : 'Initial Password'}{' '}
              {!editingStaff ? <span className="text-red-600">*</span> : null}
            </label>
            <input
              type="password"
              required={!editingStaff}
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={
                editingStaff
                  ? 'Leave blank to keep existing password'
                  : 'Minimum 8 characters'
              }
              className="w-full min-h-[46px] rounded-xl border border-[#E2E8F0] px-3.5 text-sm text-[#0F172A] focus:border-[#0A244D] focus:outline-none focus:ring-2 focus:ring-[#0A244D]/15"
            />
            {formErrors.password ? (
              <p className="mt-1 text-xs text-red-600">{formErrors.password}</p>
            ) : null}
          </div>

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              disabled={saving}
              className="min-h-[46px] rounded-xl border border-[#E2E8F0] bg-white px-4 py-2.5 text-sm font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[46px] rounded-xl bg-[#0A244D] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#12366D] disabled:opacity-60"
            >
              {saving
                ? 'Saving...'
                : editingStaff
                ? 'Save Changes'
                : 'Create Staff Account'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Staff Attendance Activity Modal */}
      <Modal
        open={Boolean(activityStaff)}
        onClose={() => setActivityStaff(null)}
        title={
          activityStaff
            ? `Attendance Marked by ${activityStaff.full_name}`
            : 'Marked Attendance'
        }
        subtitle="Most recent 50 attendance entries recorded by this user"
        maxWidthClass="max-w-xl"
      >
        {loadingActivity ? (
          <div className="space-y-2.5">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-14 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] animate-pulse"
              />
            ))}
          </div>
        ) : activityRows.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#E2E8F0] bg-[#F8FAFC] p-6 text-center text-sm text-[#64748B]">
            No attendance records have been marked by {activityStaff?.full_name} yet.
          </div>
        ) : (
          <div className="divide-y divide-[#F1F5F9]">
            {activityRows.map((row) => (
              <div
                key={row.id}
                className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#0F172A] truncate">
                    {row.student_name}{' '}
                    <span className="font-mono text-xs font-normal text-[#64748B]">
                      ({row.student_code})
                    </span>
                  </p>
                  <p className="text-xs text-[#64748B]">
                    {formatDisplayDate(row.attendance_date)} • Updated{' '}
                    {formatDateTime(row.updated_at)}
                  </p>
                </div>
                <StatusBadge
                  label={row.status}
                  variant={row.status === 'Present' ? 'green' : 'red'}
                />
              </div>
            ))}
          </div>
        )}
      </Modal>

      {/* Activate / Deactivate Confirmation */}
      <ConfirmDialog
        open={Boolean(confirmTarget)}
        onClose={() => setConfirmTarget(null)}
        onConfirm={handleConfirmStatusToggle}
        loading={toggling}
        tone={confirmTarget?.is_active ? 'danger' : 'primary'}
        title={
          confirmTarget?.is_active
            ? 'Deactivate Staff Account?'
            : 'Activate Staff Account?'
        }
        description={
          confirmTarget?.is_active
            ? `Deactivating ${confirmTarget.full_name} immediately blocks their portal access while keeping all past attendance records they marked.`
            : `Reactivating ${confirmTarget?.full_name} restores their ability to sign in and mark student attendance.`
        }
        confirmLabel={
          confirmTarget?.is_active ? 'Deactivate Staff' : 'Activate Staff'
        }
      />
    </div>
  );
}
