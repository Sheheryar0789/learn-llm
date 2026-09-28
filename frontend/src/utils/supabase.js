import { createClient } from '@supabase/supabase-js';

// Environment variables or fallback to project configuration
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://yihfnjkwvmzhbdaxukfv.supabase.co';
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_f3mz0wb55YemkdR-rFRUeg_bv-SMSUC';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storage: window.localStorage
  }
});

/**
 * Initiates Google OAuth redirect.
 * Uses window.location.origin as the redirect target.
 */
export async function signInWithGoogle(customRedirect) {
  // Dynamic redirect resolver:
  // 1. Explicit parameter if supplied
  // 2. VITE_REDIRECT_URL or VITE_SITE_URL if configured
  // 3. Current browser window location origin (e.g. Codespace, Vercel, localhost)
  let redirectTo = customRedirect || import.meta.env.VITE_REDIRECT_URL || import.meta.env.VITE_SITE_URL;
  if (!redirectTo && typeof window !== 'undefined') {
    redirectTo = window.location.origin;
  }

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      queryParams: {
        access_type: 'offline',
        prompt: 'consent'
      }
    }
  });

  if (error) {
    throw error;
  }
  return data;
}

/**
 * Signs in with email and password.
 */
export async function signInWithEmail(email, password) {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password
  });

  if (error) {
    throw error;
  }
  return data;
}

/**
 * Signs up a new user with email, password, and full name.
 */
export async function signUpWithEmail(email, password, fullName = '') {
  const { data, error } = await supabase.auth.signUp({
    email: email.trim(),
    password,
    options: {
      data: {
        full_name: fullName.trim() || email.split('@')[0]
      }
    }
  });

  if (error) {
    throw error;
  }
  return data;
}

/**
 * Signs out the current user and clears session storage.
 */
export async function signOutUser() {
  try {
    await supabase.auth.signOut();
  } catch (e) {
    console.warn('Supabase sign out error:', e);
  }
  localStorage.removeItem('sensei_profile');
}

/**
 * Retrieves the current session if one exists.
 */
export async function getSession() {
  const { data, error } = await supabase.auth.getSession();
  if (error) return null;
  return data.session;
}

/**
 * Triggers password reset email via Supabase Auth.
 */
export async function resetPasswordForEmail(email) {
  const redirectTo = window.location.origin;
  const { data, error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo
  });
  if (error) throw error;
  return data;
}
