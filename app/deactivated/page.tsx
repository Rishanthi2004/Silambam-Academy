'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldAlert, LogOut } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { SilambamLogo } from '@/components/SilambamLogo';

export default function DeactivatedPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleSignOut() {
    setLoading(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
    } finally {
      router.push('/login');
      router.refresh();
    }
  }

  return (
    <div className="min-h-dvh bg-[#f8faf9] flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-md rounded-2xl border border-[#e2e8e4] bg-white p-6 text-center shadow-xs sm:p-8">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 border border-amber-200 text-amber-700">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <div className="flex items-center justify-center gap-2 mb-2">
          <SilambamLogo className="h-6 w-6" />
          <h1 className="text-lg font-bold text-[#0f1f17]">Account Deactivated</h1>
        </div>
        <p className="text-sm text-[#52665b] leading-relaxed mb-6">
          Your staff account is currently inactive. Please contact your Silambam
          Academy Administrator to reactivate your access.
        </p>
        <button
          type="button"
          onClick={handleSignOut}
          disabled={loading}
          className="inline-flex w-full min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#14532d] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#166534] disabled:opacity-60"
        >
          <LogOut className="h-4 w-4" />
          <span>{loading ? 'Signing out...' : 'Sign Out'}</span>
        </button>
      </div>
    </div>
  );
}
