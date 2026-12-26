'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Save, ShieldCheck, CheckCircle2, AlertCircle } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import type { AcademySettings, Profile } from '@/types/database';

interface AdminSettingsFormProps {
  initialSettings: AcademySettings;
  adminProfile: Profile;
}

export function AdminSettingsForm({
  initialSettings,
  adminProfile,
}: AdminSettingsFormProps) {
  const router = useRouter();
  const [academyName, setAcademyName] = useState(initialSettings.academy_name);
  const [branchName, setBranchName] = useState(initialSettings.branch_name);
  const [sessionTiming, setSessionTiming] = useState(
    initialSettings.session_timing
  );
  const [contactPhone, setContactPhone] = useState(
    initialSettings.contact_phone
  );
  const [contactEmail, setContactEmail] = useState(
    initialSettings.contact_email
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaved(false);

    if (academyName.trim().length < 2) {
      setError('Academy name must be at least 2 characters.');
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const { error: updateErr } = await supabase
        .from('academy_settings')
        .update({
          academy_name: academyName.trim(),
          branch_name: branchName.trim() || 'Main Training Ground',
          session_timing: sessionTiming.trim(),
          contact_phone: contactPhone.trim(),
          contact_email: contactEmail.trim(),
          updated_by: adminProfile.id,
        })
        .eq('id', 1);

      if (updateErr) throw new Error(updateErr.message);

      setSaved(true);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to save system settings.'
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#0F172A] tracking-tight">
          System Settings
        </h1>
        <p className="mt-0.5 text-sm text-[#64748B]">
          Configure your Silambam Academy details shown across Admin and Staff portals.
        </p>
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

      {saved ? (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-[#BAE6FD] bg-[#F0F7FF] p-3.5 text-sm font-medium text-[#0A244D]"
        >
          <CheckCircle2 className="h-4.5 w-4.5 shrink-0 mt-0.5 text-[#0A244D]" />
          <span>Academy settings saved successfully.</span>
        </div>
      ) : null}

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:p-6 space-y-4"
      >
        <div>
          <label className="block text-sm font-medium text-[#0F172A] mb-1.5">
            Academy Name <span className="text-red-600">*</span>
          </label>
          <input
            type="text"
            required
            value={academyName}
            onChange={(e) => setAcademyName(e.target.value)}
            className="w-full min-h-[46px] rounded-xl border border-[#E2E8F0] px-3.5 text-sm text-[#0F172A] focus:border-[#0A244D] focus:outline-none focus:ring-2 focus:ring-[#0A244D]/15"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-[#0F172A] mb-1.5">
            Training Ground / Branch Name
          </label>
          <input
            type="text"
            value={branchName}
            onChange={(e) => setBranchName(e.target.value)}
            className="w-full min-h-[46px] rounded-xl border border-[#E2E8F0] px-3.5 text-sm text-[#0F172A] focus:border-[#0A244D] focus:outline-none focus:ring-2 focus:ring-[#0A244D]/15"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-[#0F172A] mb-1.5">
            Daily Class Timings
          </label>
          <input
            type="text"
            value={sessionTiming}
            onChange={(e) => setSessionTiming(e.target.value)}
            placeholder="e.g. 6:00 AM - 7:30 AM & 5:30 PM - 7:00 PM"
            className="w-full min-h-[46px] rounded-xl border border-[#E2E8F0] px-3.5 text-sm text-[#0F172A] focus:border-[#0A244D] focus:outline-none focus:ring-2 focus:ring-[#0A244D]/15"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-medium text-[#0F172A] mb-1.5">
              Academy Contact Phone
            </label>
            <input
              type="tel"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              placeholder="Optional phone number"
              className="w-full min-h-[46px] rounded-xl border border-[#E2E8F0] px-3.5 text-sm text-[#0F172A] focus:border-[#0A244D] focus:outline-none focus:ring-2 focus:ring-[#0A244D]/15"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[#0F172A] mb-1.5">
              Academy Contact Email
            </label>
            <input
              type="email"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              placeholder="Optional email address"
              className="w-full min-h-[46px] rounded-xl border border-[#E2E8F0] px-3.5 text-sm text-[#0F172A] focus:border-[#0A244D] focus:outline-none focus:ring-2 focus:ring-[#0A244D]/15"
            />
          </div>
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-[46px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#0A244D] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#12366D] disabled:opacity-60"
          >
            <Save className="h-4.5 w-4.5" />
            <span>{saving ? 'Saving...' : 'Save Settings'}</span>
          </button>
        </div>
      </form>

      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:p-5 flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E0F2FE] text-[#0A244D]">
          <ShieldCheck className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[#0F172A]">
            Signed in as Administrator ({adminProfile.full_name})
          </p>
          <p className="mt-0.5 text-xs text-[#64748B] break-all">
            {adminProfile.email} • Row Level Security &amp; server-side role checks
            protect all Admin routes and Staff credential operations.
          </p>
        </div>
      </div>
    </div>
  );
}
