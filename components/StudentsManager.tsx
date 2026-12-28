'use client';

import React, { useMemo, useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Search,
  UserPlus,
  Edit3,
  Eye,
  UserX,
  UserCheck,
  Phone,
  Calendar,
  MapPin,
  Users,
  FileBarChart2,
  Trash2,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { getTodayDateString, formatDisplayDate } from '@/lib/date';
import { validateStudentInput, type StudentFormInput } from '@/lib/validation';
import { Modal } from '@/components/ui/Modal';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { StatusBadge } from '@/components/ui/StatusBadge';
import type { Student, StudentGender, StudentStatus, UserRole } from '@/types/database';

interface StudentsManagerProps {
  initialStudents: Student[];
  currentUserId: string;
  role: UserRole;
}

const EMPTY_FORM = (): StudentFormInput => ({
  full_name: '',
  parent_name: '',
  contact_number: '',
  age: '',
  gender: 'Male',
  joining_date: getTodayDateString(),
  address: '',
  status: 'Active',
});

export function StudentsManager({
  initialStudents,
  currentUserId,
  role,
}: StudentsManagerProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const basePath = role === 'admin' ? '/admin' : '/staff';

  const [students, setStudents] = useState<Student[]>(initialStudents);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | StudentStatus>('All');

  const [formOpen, setFormOpen] = useState(() => searchParams.get('add') === '1');
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [form, setForm] = useState<StudentFormInput>(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [viewingStudent, setViewingStudent] = useState<Student | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<Student | null>(null);
  const [togglingStatus, setTogglingStatus] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Student | null>(null);
  const [deletingStudent, setDeletingStudent] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const counts = useMemo(() => {
    const active = students.filter((s) => s.status === 'Active').length;
    const inactive = students.length - active;
    return { all: students.length, active, inactive };
  }, [students]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students.filter((student) => {
      if (statusFilter !== 'All' && student.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        student.full_name.toLowerCase().includes(q) ||
        student.student_code.toLowerCase().includes(q) ||
        student.parent_name.toLowerCase().includes(q) ||
        student.contact_number.toLowerCase().includes(q)
      );
    });
  }, [students, searchQuery, statusFilter]);

  function openAddModal() {
    setEditingStudent(null);
    setForm(EMPTY_FORM());
    setFormErrors({});
    setSubmitError(null);
    setFormOpen(true);
  }

  function openEditModal(student: Student) {
    setEditingStudent(student);
    setForm({
      full_name: student.full_name,
      parent_name: student.parent_name,
      contact_number: student.contact_number,
      age: String(student.age),
      gender: student.gender,
      joining_date: student.joining_date,
      address: student.address,
      status: student.status,
    });
    setFormErrors({});
    setSubmitError(null);
    setFormOpen(true);
  }

  async function handleSaveStudent(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError(null);

    const validation = validateStudentInput(form);
    if (!validation.valid) {
      setFormErrors(validation.errors);
      return;
    }

    setFormErrors({});
    setSaving(true);

    try {
      const supabase = createClient();
      const payload = {
        full_name: form.full_name.trim(),
        parent_name: form.parent_name.trim(),
        contact_number: form.contact_number.trim(),
        age: Number(form.age),
        gender: form.gender,
        joining_date: form.joining_date,
        address: form.address.trim(),
        status: form.status,
      };

      if (editingStudent) {
        const { data: updatedData, error } = await supabase
          .from('students')
          .update(payload)
          .eq('id', editingStudent.id)
          .select('*')
          .single();

        const data = updatedData as Student | null;
        if (error || !data) {
          throw new Error(error?.message || 'Could not update student.');
        }

        setStudents((prev) =>
          prev.map((item) => (item.id === data.id ? data : item))
        );
        setToast(`Updated ${data.full_name} (${data.student_code}).`);
      } else {
        const { data: insertedData, error } = await supabase
          .from('students')
          .insert({
            ...payload,
            student_code: '',
            created_by: currentUserId,
          })
          .select('*')
          .single();

        const data = insertedData as Student | null;
        if (error || !data) {
          throw new Error(error?.message || 'Could not add student.');
        }

        setStudents((prev) => [data, ...prev]);
        setToast(`Added ${data.full_name} (${data.student_code}).`);
      }

      setFormOpen(false);
      router.refresh();
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to save student.'
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmStatusToggle() {
    if (!confirmTarget) return;
    setTogglingStatus(true);
    const nextStatus: StudentStatus =
      confirmTarget.status === 'Active' ? 'Inactive' : 'Active';

    try {
      const supabase = createClient();
      const { data: updatedData, error } = await supabase
        .from('students')
        .update({ status: nextStatus })
        .eq('id', confirmTarget.id)
        .select('*')
        .single();

      const data = updatedData as Student | null;
      if (error || !data) {
        throw new Error(error?.message || 'Failed to update student status.');
      }

      setStudents((prev) =>
        prev.map((item) => (item.id === data.id ? data : item))
      );
      if (viewingStudent?.id === data.id) {
        setViewingStudent(data);
      }
      setToast(`${data.full_name} marked ${data.status}.`);
      setConfirmTarget(null);
      router.refresh();
    } catch (err) {
      setToast(
        err instanceof Error ? err.message : 'Unable to update student status.'
      );
      setConfirmTarget(null);
    } finally {
      setTogglingStatus(false);
    }
  }

  async function handleConfirmDeleteStudent() {
    if (!deleteTarget) return;
    setDeletingStudent(true);

    try {
      const res = await fetch(`/api/students/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || 'Failed to delete student.');
      }

      setStudents((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      if (viewingStudent?.id === deleteTarget.id) {
        setViewingStudent(null);
      }
      setToast(
        `Deleted ${deleteTarget.full_name} (${deleteTarget.student_code}).`
      );
      setDeleteTarget(null);
      router.refresh();
    } catch (err) {
      setToast(
        err instanceof Error ? err.message : 'Unable to delete student.'
      );
      setDeleteTarget(null);
    } finally {
      setDeletingStudent(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0F172A] tracking-tight">
            Student Management
          </h1>
          <p className="mt-0.5 text-sm text-[#64748B]">
            {counts.active} active • {counts.inactive} inactive • {counts.all} total
          </p>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex min-h-[46px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#0A244D] px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#12366D]"
        >
          <UserPlus className="h-4.5 w-4.5" />
          <span>Add Student</span>
        </button>
      </div>

      {toast ? (
        <div
          role="status"
          className="rounded-xl border border-[#BAE6FD] bg-[#F0F7FF] px-4 py-3 text-sm font-medium text-[#0A244D]"
        >
          {toast}
        </div>
      ) : null}

      {/* Search & Status Filters */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4.5 w-4.5 text-[#64748B]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by student name, ID, parent, or phone..."
              className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] pl-10 pr-3.5 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0A244D] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0A244D]/15"
            />
          </div>

          <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#F1F5F9] p-1 sm:w-auto shrink-0">
            {(['All', 'Active', 'Inactive'] as const).map((tab) => {
              const active = statusFilter === tab;
              const count =
                tab === 'All'
                  ? counts.all
                  : tab === 'Active'
                  ? counts.active
                  : counts.inactive;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
                    active
                      ? 'bg-white text-[#0A244D] shadow-xs'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  {tab} ({count})
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Empty State */}
      {filteredStudents.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#E2E8F0] bg-white p-8 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F0F7FF] text-[#0A244D]">
            <Users className="h-6 w-6" />
          </div>
          <h2 className="text-base font-semibold text-[#0F172A]">
            {students.length === 0 ? 'No students enrolled yet' : 'No matching students'}
          </h2>
          <p className="mt-1 text-sm text-[#64748B]">
            {students.length === 0
              ? 'Add your first Silambam student to begin taking attendance.'
              : 'Try changing your search text or status filter.'}
          </p>
          {students.length === 0 ? (
            <button
              type="button"
              onClick={openAddModal}
              className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0A244D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#12366D]"
            >
              <UserPlus className="h-4 w-4" />
              <span>Add First Student</span>
            </button>
          ) : null}
        </div>
      ) : (
        <>
          {/* Mobile Cards View */}
          <div className="grid gap-3 md:hidden">
            {filteredStudents.map((student) => (
              <article
                key={student.id}
                className="rounded-2xl border border-[#E2E8F0] bg-white p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-semibold text-[#0A244D] bg-[#F0F7FF] border border-[#E0F2FE] px-2 py-0.5 rounded-md">
                        {student.student_code}
                      </span>
                      <StatusBadge
                        label={student.status}
                        variant={student.status === 'Active' ? 'green' : 'gray'}
                      />
                    </div>
                    <h3 className="mt-1.5 text-base font-bold text-[#0F172A] truncate">
                      {student.full_name}
                    </h3>
                    <p className="text-xs text-[#64748B] truncate">
                      Parent: {student.parent_name} • Age {student.age} ({student.gender})
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs text-[#64748B] border-t border-[#F1F5F9] pt-2.5">
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5 text-[#0A244D]" />
                    {student.contact_number}
                  </span>
                  <span>Joined {formatDisplayDate(student.joining_date)}</span>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setViewingStudent(student)}
                    className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F1F5F9]"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>View</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(student)}
                    className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F1F5F9]"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmTarget(student)}
                    className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-semibold ${
                      student.status === 'Active'
                        ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                        : 'border-[#BAE6FD] bg-[#F0F7FF] text-[#0A244D] hover:bg-[#E0F2FE]'
                    }`}
                  >
                    {student.status === 'Active' ? (
                      <>
                        <UserX className="h-3.5 w-3.5" />
                        <span>Deactivate</span>
                      </>
                    ) : (
                      <>
                        <UserCheck className="h-3.5 w-3.5" />
                        <span>Activate</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(student)}
                    className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </article>
            ))}
          </div>

          {/* Desktop Table View */}
          <div className="hidden md:block rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                    <th className="px-3 py-3">Student ID</th>
                    <th className="px-3 py-3">Student Name</th>
                    <th className="px-3 py-3">Parent / Guardian</th>
                    <th className="px-3 py-3">Contact</th>
                    <th className="px-3 py-3 hidden xl:table-cell">Age / Gender</th>
                    <th className="px-3 py-3 hidden xl:table-cell">Joining Date</th>
                    <th className="px-3 py-3">Status</th>
                    <th className="px-3 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9] text-sm">
                  {filteredStudents.map((student) => (
                    <tr key={student.id} className="hover:bg-[#F8FAFC]/70">
                      <td className="px-3 py-3 font-mono text-xs font-semibold text-[#0A244D] whitespace-nowrap">
                        {student.student_code}
                      </td>
                      <td className="px-3 py-3 font-semibold text-[#0F172A]">
                        {student.full_name}
                      </td>
                      <td className="px-3 py-3 text-[#334155]">
                        {student.parent_name}
                      </td>
                      <td className="px-3 py-3 text-[#334155] whitespace-nowrap">
                        {student.contact_number}
                      </td>
                      <td className="px-3 py-3 text-[#334155] whitespace-nowrap hidden xl:table-cell">
                        {student.age} yrs • {student.gender}
                      </td>
                      <td className="px-3 py-3 text-[#64748B] whitespace-nowrap hidden xl:table-cell">
                        {formatDisplayDate(student.joining_date)}
                      </td>
                      <td className="px-3 py-3">
                        <StatusBadge
                          label={student.status}
                          variant={student.status === 'Active' ? 'green' : 'gray'}
                        />
                      </td>
                      <td className="px-3 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setViewingStudent(student)}
                            className="rounded-lg border border-[#E2E8F0] px-2 py-1 text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9]"
                          >
                            Details
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(student)}
                            className="rounded-lg border border-[#E2E8F0] px-2 py-1 text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9]"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmTarget(student)}
                            className={`rounded-lg border px-2 py-1 text-xs font-medium ${
                              student.status === 'Active'
                                ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                                : 'border-[#BAE6FD] bg-[#F0F7FF] text-[#0A244D] hover:bg-[#E0F2FE]'
                            }`}
                          >
                            {student.status === 'Active' ? 'Deactivate' : 'Activate'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(student)}
                            className="rounded-lg border border-red-200 bg-red-50 px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-100"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Add / Edit Student Modal (Single-column mobile-friendly layout) */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingStudent ? 'Edit Student' : 'Add New Student'}
        subtitle={
          editingStudent
            ? `Student ID: ${editingStudent.student_code}`
            : 'Student ID (SLM-XXXX) will be generated automatically'
        }
      >
        <form onSubmit={handleSaveStudent} className="space-y-4">
          {submitError ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              {submitError}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4">
            <Field label="Student Name" error={formErrors.full_name} required>
              <input
                type="text"
                required
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                placeholder="e.g. Karthik Raja"
                className={inputClass(Boolean(formErrors.full_name))}
              />
            </Field>

            <Field label="Parent / Guardian Name" error={formErrors.parent_name} required>
              <input
                type="text"
                required
                value={form.parent_name}
                onChange={(e) => setForm({ ...form, parent_name: e.target.value })}
                placeholder="e.g. Murugan S"
                className={inputClass(Boolean(formErrors.parent_name))}
              />
            </Field>

            <Field label="Contact Number" error={formErrors.contact_number} required>
              <input
                type="tel"
                required
                value={form.contact_number}
                onChange={(e) => setForm({ ...form, contact_number: e.target.value })}
                placeholder="e.g. 9876543210"
                className={inputClass(Boolean(formErrors.contact_number))}
              />
            </Field>

            <Field label="Age" error={formErrors.age} required>
              <input
                type="number"
                min={3}
                max={100}
                required
                value={form.age}
                onChange={(e) => setForm({ ...form, age: e.target.value })}
                placeholder="e.g. 12"
                className={inputClass(Boolean(formErrors.age))}
              />
            </Field>

            <Field label="Gender" error={formErrors.gender} required>
              <select
                value={form.gender}
                onChange={(e) =>
                  setForm({ ...form, gender: e.target.value as StudentGender })
                }
                className={inputClass(Boolean(formErrors.gender))}
              >
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </Field>

            <Field label="Joining Date" error={formErrors.joining_date} required>
              <input
                type="date"
                required
                value={form.joining_date}
                onChange={(e) => setForm({ ...form, joining_date: e.target.value })}
                className={inputClass(Boolean(formErrors.joining_date))}
              />
            </Field>

            <Field label="Address" error={formErrors.address}>
              <textarea
                rows={3}
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                placeholder="Residential address (optional)"
                className={`${inputClass(Boolean(formErrors.address))} min-h-[84px] py-2.5`}
              />
            </Field>

            {editingStudent ? (
              <Field label="Student Status" error={formErrors.status} required>
                <select
                  value={form.status}
                  onChange={(e) =>
                    setForm({ ...form, status: e.target.value as StudentStatus })
                  }
                  className={inputClass(Boolean(formErrors.status))}
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </Field>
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
                : editingStudent
                ? 'Save Changes'
                : 'Add Student'}
            </button>
          </div>
        </form>
      </Modal>

      {/* View Student Details Modal */}
      <Modal
        open={Boolean(viewingStudent)}
        onClose={() => setViewingStudent(null)}
        title={viewingStudent?.full_name ?? 'Student Details'}
        subtitle={
          viewingStudent
            ? `Student ID: ${viewingStudent.student_code}`
            : undefined
        }
      >
        {viewingStudent ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3.5">
              <span className="text-xs font-medium text-[#64748B]">
                Current Status
              </span>
              <StatusBadge
                label={viewingStudent.status}
                variant={viewingStudent.status === 'Active' ? 'green' : 'gray'}
              />
            </div>

            <dl className="grid grid-cols-1 gap-3 text-sm">
              <DetailRow label="Parent / Guardian" value={viewingStudent.parent_name} />
              <DetailRow
                label="Contact Number"
                value={viewingStudent.contact_number}
                icon={Phone}
              />
              <DetailRow
                label="Age & Gender"
                value={`${viewingStudent.age} years • ${viewingStudent.gender}`}
              />
              <DetailRow
                label="Joining Date"
                value={formatDisplayDate(viewingStudent.joining_date)}
                icon={Calendar}
              />
              <DetailRow
                label="Address"
                value={viewingStudent.address || '—'}
                icon={MapPin}
              />
            </dl>

            <div className="flex flex-col gap-2 pt-2 sm:flex-row">
              <Link
                href={`${basePath}/reports?tab=student&studentId=${viewingStudent.id}`}
                onClick={() => setViewingStudent(null)}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-[#0A244D]/25 bg-[#F0F7FF] px-4 py-2.5 text-sm font-semibold text-[#0A244D] hover:bg-[#E0F2FE]"
              >
                <FileBarChart2 className="h-4 w-4" />
                <span>Attendance History</span>
              </Link>
              <button
                type="button"
                onClick={() => {
                  const target = viewingStudent;
                  setViewingStudent(null);
                  openEditModal(target);
                }}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#0A244D] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#12366D]"
              >
                <Edit3 className="h-4 w-4" />
                <span>Edit Student</span>
              </button>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Deactivate / Activate Confirmation */}
      <ConfirmDialog
        open={Boolean(confirmTarget)}
        onClose={() => setConfirmTarget(null)}
        onConfirm={handleConfirmStatusToggle}
        loading={togglingStatus}
        tone={confirmTarget?.status === 'Active' ? 'danger' : 'primary'}
        title={
          confirmTarget?.status === 'Active'
            ? 'Deactivate Student?'
            : 'Reactivate Student?'
        }
        description={
          confirmTarget?.status === 'Active'
            ? `Deactivating ${confirmTarget.full_name} (${confirmTarget.student_code}) removes them from daily attendance lists while keeping all past attendance history intact.`
            : `Reactivating ${confirmTarget?.full_name} (${confirmTarget?.student_code}) will include them in daily attendance marking again.`
        }
        confirmLabel={
          confirmTarget?.status === 'Active'
            ? 'Deactivate Student'
            : 'Activate Student'
        }
      />
      {/* Delete Student Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDeleteStudent}
        loading={deletingStudent}
        tone="danger"
        title="Delete Student Permanently?"
        description={
          deleteTarget
            ? `This will permanently delete ${deleteTarget.full_name} (${deleteTarget.student_code}) and all of their attendance history. If you want to keep attendance records, choose Deactivate instead.`
            : ''
        }
        confirmLabel="Delete Student"
      />
    </div>
  );
}

function Field({
  label,
  required,
  error,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="block text-sm font-medium text-[#0F172A] mb-1.5">
        {label}
        {required ? <span className="text-red-600 ml-0.5">*</span> : null}
      </label>
      {children}
      {error ? <p className="mt-1 text-xs text-red-600">{error}</p> : null}
    </div>
  );
}

function inputClass(hasError: boolean) {
  return `w-full min-h-[46px] rounded-xl border bg-white px-3.5 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 ${
    hasError
      ? 'border-red-400 focus:border-red-500 focus:ring-red-200'
      : 'border-[#E2E8F0] focus:border-[#0A244D] focus:ring-[#0A244D]/15'
  }`;
}

function DetailRow({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon?: React.ComponentType<{ className?: string }>;
}) {
  return (
    <div className="rounded-xl border border-[#F1F5F9] bg-[#F8FAFC] px-3.5 py-2.5">
      <dt className="text-xs font-medium text-[#64748B]">{label}</dt>
      <dd className="mt-0.5 flex items-start gap-1.5 font-medium text-[#0F172A] break-words">
        {Icon ? <Icon className="h-4 w-4 text-[#0A244D] shrink-0 mt-0.5" /> : null}
        <span>{value}</span>
      </dd>
    </div>
  );
}
