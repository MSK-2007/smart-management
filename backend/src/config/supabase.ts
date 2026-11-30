import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { env } from './env.js';

let _supabaseAdminInstance: SupabaseClient | null = null;

/**
 * Returns the privileged Supabase Admin client for secure server-side operations.
 * Bypasses RLS when needed for administrative verification and user creation.
 */
export function getSupabaseAdmin(): SupabaseClient {
  if (!_supabaseAdminInstance) {
    _supabaseAdminInstance = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }
  return _supabaseAdminInstance;
}

export const supabaseAdmin = getSupabaseAdmin();

/**
 * Returns a scoped Supabase client authenticated on behalf of a specific user token.
 * Respects RLS policies defined in PostgreSQL.
 */
export function getSupabaseUserClient(accessToken: string): SupabaseClient {
  return createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  });
}
