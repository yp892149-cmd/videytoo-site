import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let cachedAdminClient: SupabaseClient | null = null;
let cachedSignature = '';

export function getServerSupabaseConfig(): {
  url: string;
  serviceRoleKey: string;
  anonKey: string;
  configured: boolean;
} {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const anonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
  const configured = Boolean(
    url &&
      serviceRoleKey &&
      /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url)
  );
  return { url, serviceRoleKey, anonKey, configured };
}

export function getSupabaseAdminClient(): SupabaseClient | null {
  const { url, serviceRoleKey, configured } = getServerSupabaseConfig();
  if (!configured) return null;

  const signature = `${url}|${serviceRoleKey.slice(0, 12)}|${serviceRoleKey.length}`;
  if (!cachedAdminClient || cachedSignature !== signature) {
    cachedAdminClient = createClient(url, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
    cachedSignature = signature;
  }
  return cachedAdminClient;
}

export function isMissingTableError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  const msg = (error.message || '').toLowerCase();
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('could not find the table') ||
    msg.includes('schema cache')
  );
}

export async function inspectSupabaseAdminState(): Promise<{
  configured: boolean;
  schemaReady: boolean;
  adminCount: number;
  connectionError?: string;
}> {
  const client = getSupabaseAdminClient();
  if (!client) {
    return { configured: false, schemaReady: false, adminCount: 0 };
  }

  // Do NOT use head: true here — some PostgREST versions return 204 instead of PGRST205 on HEAD
  const { count, error } = await client
    .from('admin_profiles')
    .select('user_id', { count: 'exact' })
    .limit(1);

  if (error) {
    if (isMissingTableError(error)) {
      return {
        configured: true,
        schemaReady: false,
        adminCount: 0,
        connectionError: 'Tabel public.admin_profiles belum dibuat di Supabase.',
      };
    }
    return {
      configured: true,
      schemaReady: false,
      adminCount: 0,
      connectionError: error.message || 'Gagal terhubung ke database Supabase.',
    };
  }

  const { error: videosErr } = await client.from('videos').select('id').limit(1);
  if (videosErr && isMissingTableError(videosErr)) {
    return {
      configured: true,
      schemaReady: false,
      adminCount: count || 0,
      connectionError: 'Tabel public.videos belum dibuat di Supabase.',
    };
  }

  return {
    configured: true,
    schemaReady: true,
    adminCount: count || 0,
  };
}
