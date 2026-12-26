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

export async function getCurrentProfile(): Promise<Profile | null> {
  if (!getPublicSupabaseEnv().isConfigured) {
    return null;
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single<Profile>();

  return profile ?? null;
}

export async function getAcademySettings(): Promise<AcademySettings> {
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
}

export async function requireRole(expectedRole: UserRole): Promise<AuthContext> {
  if (!getPublicSupabaseEnv().isConfigured) {
    redirect('/login?error=config');
  }

  const profile = await getCurrentProfile();

  if (!profile) {
    redirect('/login');
  }

  if (!profile.is_active) {
    redirect('/deactivated');
  }

  if (profile.role !== expectedRole) {
    redirect(profile.role === 'admin' ? '/admin' : '/staff');
  }

  const settings = await getAcademySettings();
  return { profile, settings };
}
