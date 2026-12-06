import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = ((import.meta.env.VITE_SUPABASE_URL as string | undefined) || '')
  .trim()
  .replace(/\/+$/, '');
const supabaseAnonKey = ((import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || '').trim();

const isSecretKeyMistake =
  supabaseAnonKey.startsWith('sb_secret_') ||
  supabaseAnonKey.toLowerCase().includes('service_role');

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    !isSecretKeyMistake &&
    /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(supabaseUrl)
);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: false, // Keep auth token out of persistent browser storage
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    })
  : null;
