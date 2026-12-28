import { cache } from 'react';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getPublicSupabaseEnv } from '@/lib/supabase/env';
import type { AcademySettings, Profile, UserRole } from '@/types/database';

export interface AuthContext {
  profile: Profile;
  settings: AcademySettings;
}

const DEFAULT_SETTINGS: AcademySettings = {
  id: 1,
  academy_name: 'Silambam Academy',
  branch_name: 'Main Training Ground',
  session_timing: '6:00 AM - 7:30 AM & 5:30 PM - 7:00 PM',
  contact_phone: '',
  contact_email: '',
  updated_by: null,
  updated_at: new Date().toISOString(),
};

export const getCurrentProfile = cache(async (): Promise<Profile | null> => {
  if (!getPublicSupabaseEnv().isConfigured) {
    return null;
  }

  const supabase = await createClient();
  const { data: claimsData, error } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;

  if (error || !userId) return null;

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .single<Profile>();

  return profile ?? null;
});

export const getAcademySettings = cache(async (): Promise<AcademySettings> => {
  if (!getPublicSupabaseEnv().isConfigured) {
    return DEFAULT_SETTINGS;
  }

  const supabase = await createClient();
  const { data } = await supabase
    .from('academy_settings')
    .select('*')
    .eq('id', 1)
    .single<AcademySettings>();

  return data ?? DEFAULT_SETTINGS;
});

export const requireRole = cache(
  async (expectedRole: UserRole): Promise<AuthContext> => {
    if (!getPublicSupabaseEnv().isConfigured) {
      redirect('/login?error=config');
    }

    const [profile, settings] = await Promise.all([
      getCurrentProfile(),
      getAcademySettings(),
    ]);

    if (!profile) {
      redirect('/login');
    }

    if (!profile.is_active) {
      redirect('/deactivated');
    }

    if (profile.role !== expectedRole) {
      redirect(profile.role === 'admin' ? '/admin' : '/staff');
    }

    return { profile, settings };
  }
);
