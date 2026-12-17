import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

const hasValidUrl =
  Boolean(supabaseUrl) &&
  !supabaseUrl.includes('your-project-ref') &&
  /^https?:\/\//i.test(supabaseUrl);

const hasValidKey =
  Boolean(supabaseAnonKey) && !supabaseAnonKey.includes('your-supabase-anon-key');

export const isSupabaseConfigured = hasValidUrl && hasValidKey;

export const supabaseConfigError = isSupabaseConfigured
  ? null
  : 'Supabase environment variables are missing or using placeholder values. Copy .env.example to .env and add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.';

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

/**
 * Verifies Supabase client configuration and Auth endpoint reachability.
 * Safe to run in Phase 1 before database tables are migrated.
 *
 * @returns {Promise<{ ok: boolean, status: 'connected' | 'unconfigured' | 'error', message: string }>}
 */
export async function checkSupabaseConnection() {
  if (!isSupabaseConfigured || !supabase) {
    return {
      ok: false,
      status: 'unconfigured',
      message: supabaseConfigError,
    };
  }

  try {
    const { error } = await supabase.auth.getSession();
    if (error) {
      return {
        ok: false,
        status: 'error',
        message: error.message,
      };
    }

    return {
      ok: true,
      status: 'connected',
      message: 'Supabase client initialized and Auth service is reachable.',
    };
  } catch (err) {
    return {
      ok: false,
      status: 'error',
      message: err instanceof Error ? err.message : 'Unable to reach Supabase.',
    };
  }
}
