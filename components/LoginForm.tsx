'use client';

import React, { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Eye, EyeOff, Lock, Mail, AlertCircle, ShieldCheck } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { getPublicSupabaseEnv } from '@/lib/supabase/env';
import { SilambamLogo } from '@/components/SilambamLogo';

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const roleHint = searchParams.get('role');
  const nextPath = searchParams.get('next');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const { isConfigured, hasValidUrl } = getPublicSupabaseEnv();
    if (!isConfigured) {
      setError(
        !hasValidUrl
          ? 'NEXT_PUBLIC_SUPABASE_URL in .env.local must be a valid https://...supabase.co Project URL.'
          : 'Supabase environment variables are not configured in .env.local yet.'
      );
      return;
    }

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !password) {
      setError('Please enter both your email address and password.');
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });

      if (signInError || !data.user) {
        setError(signInError?.message || 'Invalid email or password.');
        setLoading(false);
        return;
      }

      const { data: profileData, error: profileError } = await supabase
        .from('profiles')
        .select('role, is_active')
        .eq('id', data.user.id)
        .single();

      const profile = profileData as { role: 'admin' | 'staff'; is_active: boolean } | null;

      if (profileError || !profile) {
        await supabase.auth.signOut();
        setError(
          'Your user profile is not set up in the database yet. Ask your Administrator to check the profiles table.'
        );
        setLoading(false);
        return;
      }

      if (!profile.is_active) {
        await supabase.auth.signOut();
        setError(
          'Your account has been deactivated by the Administrator. Please contact your Academy Admin.'
        );
        setLoading(false);
        return;
      }

      const defaultDest = profile.role === 'admin' ? '/admin' : '/staff';
      const safeDest =
        nextPath &&
        ((profile.role === 'admin' && nextPath.startsWith('/admin')) ||
          (profile.role === 'staff' && nextPath.startsWith('/staff')))
          ? nextPath
          : defaultDest;

      router.push(safeDest);
      router.refresh();
    } catch {
      setError('Unable to sign in right now. Please check your connection and try again.');
      setLoading(false);
    }
  }

  return (
    <div className="min-h-dvh bg-[#F8FAFC] flex flex-col justify-center px-4 py-8 sm:px-6">
      <div className="mx-auto w-full max-w-md">
        <div className="rounded-2xl border border-[#E2E8F0] bg-white shadow-xs overflow-hidden">
          <div className="h-1.5 w-full bg-gradient-to-r from-[#0A244D] via-[#EA580C] to-[#F59E0B]" />
          <div className="p-6 sm:p-8">
          <div className="flex flex-col items-center text-center mb-6">
            <SilambamLogo className="h-16 w-16 mb-3" />
            <h1 className="text-xl sm:text-2xl font-bold text-[#0F172A] tracking-tight">
              Silambam Attendance
            </h1>
            <p className="mt-1 text-sm text-[#64748B]">
              {roleHint === 'admin'
                ? 'Administrator Portal Sign In'
                : roleHint === 'staff'
                ? 'Instructor & Staff Portal Sign In'
                : 'Sign in with your Admin or Staff account'}
            </p>
          </div>

          {error ? (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800"
            >
              <AlertCircle className="h-4.5 w-4.5 shrink-0 mt-0.5 text-red-600" />
              <span>{error}</span>
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="email"
                className="block text-sm font-medium text-[#0F172A] mb-1.5"
              >
                Email Address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4.5 w-4.5 text-[#64748B]" />
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="instructor@academy.com"
                  className="w-full min-h-[46px] rounded-xl border border-[#E2E8F0] bg-white pl-10 pr-3.5 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0A244D] focus:outline-none focus:ring-2 focus:ring-[#0A244D]/15"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-sm font-medium text-[#0F172A] mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4.5 w-4.5 text-[#64748B]" />
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full min-h-[46px] rounded-xl border border-[#E2E8F0] bg-white pl-10 pr-11 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0A244D] focus:outline-none focus:ring-2 focus:ring-[#0A244D]/15"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F1F5F9]"
                >
                  {showPassword ? (
                    <EyeOff className="h-4.5 w-4.5" />
                  ) : (
                    <Eye className="h-4.5 w-4.5" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[48px] rounded-xl bg-[#0A244D] px-4 py-3 text-sm font-semibold text-white shadow-xs hover:bg-[#12366D] focus:outline-none focus:ring-2 focus:ring-[#0A244D]/30 disabled:opacity-60"
            >
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          <div className="mt-6 flex items-center justify-center gap-2 rounded-xl bg-[#F0F7FF] border border-[#E0F2FE] px-3 py-2.5 text-xs text-[#0A244D]">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>Role-protected access for Academy Admin &amp; Staff</span>
          </div>
          </div>
        </div>
      </div>
    </div>
  );
}
