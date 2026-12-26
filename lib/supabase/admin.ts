import { createClient as createSupabaseAdmin } from '@supabase/supabase-js';
import { getPublicSupabaseEnv, getServiceRoleKey } from './env';

export function createAdminClient() {
  if (typeof window !== 'undefined') {
    throw new Error('createAdminClient must never be called in browser code.');
  }

  const { url } = getPublicSupabaseEnv();
  const serviceRoleKey = getServiceRoleKey();

  if (!url || !serviceRoleKey) {
    throw new Error(
      'Server Supabase configuration missing. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.'
    );
  }

  return createSupabaseAdmin(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
