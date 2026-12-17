import { isSupabaseConfigured, supabase, supabaseConfigError } from '@/services/supabase';

/**
 * Fetches the active staff profile row for an authenticated Supabase user.
 *
 * @param {string} userId
 * @returns {Promise<object>}
 */
export async function fetchStaffProfile(userId) {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error(supabaseConfigError || 'Supabase is not configured.');
  }

  const { data, error } = await supabase
    .from('staff')
    .select('id, email, full_name, role, gate_id, is_active, created_at')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  if (!data) {
    throw new Error(
      'This account is not registered as authorized event staff. Contact an administrator.'
    );
  }

  if (!data.is_active) {
    throw new Error('This staff account has been deactivated.');
  }

  return data;
}

/**
 * Authenticates a staff member using Supabase email/password auth and verifies active staff role.
 *
 * @param {{ email: string, password: string }} credentials
 */
export async function signInStaff({ email, password }) {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error(supabaseConfigError || 'Supabase is not configured.');
  }

  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail || !password) {
    throw new Error('Please enter both email and password.');
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email: normalizedEmail,
    password,
  });

  if (error) {
    throw new Error(error.message);
  }

  if (!data?.user) {
    throw new Error('Authentication succeeded without a valid user session.');
  }

  try {
    const staff = await fetchStaffProfile(data.user.id);
    return { session: data.session, user: data.user, staff };
  } catch (staffError) {
    await supabase.auth.signOut();
    throw staffError;
  }
}

/**
 * Signs out the current staff session.
 */
export async function signOutStaff() {
  if (!supabase) return;
  const { error } = await supabase.auth.signOut();
  if (error) {
    throw new Error(error.message);
  }
}

/**
 * Retrieves current Supabase session and verifies active staff profile.
 */
export async function getActiveSessionStaff() {
  if (!isSupabaseConfigured || !supabase) {
    return { session: null, user: null, staff: null };
  }

  const { data, error } = await supabase.auth.getSession();
  if (error) {
    throw new Error(error.message);
  }

  const session = data?.session ?? null;
  if (!session?.user) {
    return { session: null, user: null, staff: null };
  }

  const staff = await fetchStaffProfile(session.user.id);
  return { session, user: session.user, staff };
}
