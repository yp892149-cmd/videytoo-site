import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type {
  Advertisement,
  AuthStatus,
  BootstrapPayload,
  Category,
  ContactMessage,
  DashboardStats,
  SiteSettings,
  VideoItem,
  VideoStatus,
} from '../types';

// In-memory Bearer token (never persisted to localStorage or sessionStorage)
let memoryAdminToken: string | null = null;

export function setAdminToken(token: string | null): void {
  memoryAdminToken = token;
}

export function getAdminToken(): string | null {
  return memoryAdminToken;
}

export function getBackendMode(): 'supabase' | 'local' {
  return isSupabaseConfigured && supabase ? 'supabase' : 'local';
}

const DEFAULT_SETTINGS: SiteSettings = {
  site_name: 'VIDEYTOO',
  site_tagline: 'Platform berbagi dan streaming video modern berbahasa Indonesia.',
  adsense_publisher_id: (import.meta.env.VITE_ADSENSE_PUBLISHER_ID as string | undefined) || '',
  adsense_approved: 'false',
  adsense_enabled: 'false',
  contact_email: 'halo@videytoo.id',
  max_upload_mb: '500',
  footer_text: 'VIDEYTOO. Seluruh hak cipta dilindungi.',
};

async function apiJson<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (memoryAdminToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${memoryAdminToken}`);
  }
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...init, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      typeof (data as { error?: string }).error === 'string'
        ? (data as { error: string }).error
        : `Permintaan gagal (${res.status})`;
    throw new Error(message);
  }
  return data as T;
}

function getClientViewerHash(): string {
  const day = new Date().toISOString().slice(0, 10);
  const raw = `${navigator.userAgent}|${screen.width}x${screen.height}|${day}`;
  let h = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `v-${(h >>> 0).toString(16)}-${day}`;
}

function slugifyClient(title: string): string {
  const base = title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const rand = crypto.getRandomValues(new Uint8Array(4));
  const hex = Array.from(rand, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${base || 'video'}-${hex}`;
}

function mapSupabaseVideo(raw: Record<string, unknown>): VideoItem {
  const cat = raw.categories as { id: string; name: string; slug: string } | null | undefined;
  return {
    id: String(raw.id),
    slug: String(raw.slug),
    title: String(raw.title),
    description: String(raw.description || ''),
    category_id: raw.category_id ? String(raw.category_id) : null,
    category: cat ? { id: cat.id, name: cat.name, slug: cat.slug } : null,
    video_path: String(raw.video_path || ''),
    video_url: String(raw.video_url || ''),
    thumbnail_path: String(raw.thumbnail_path || ''),
    thumbnail_url: String(raw.thumbnail_url || ''),
    duration_seconds: Number(raw.duration_seconds || 0),
    file_size_bytes: Number(raw.file_size_bytes || 0),
    mime_type: String(raw.mime_type || 'video/mp4'),
    view_count: Number(raw.view_count || 0),
    is_featured: Boolean(raw.is_featured),
    status: raw.status === 'draft' ? 'draft' : 'published',
    created_at: String(raw.created_at || ''),
    updated_at: String(raw.updated_at || ''),
  };
}

// =============================================================================
// BOOTSTRAP & SETTINGS
// =============================================================================

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const VIDEO_EXT_TO_MIME: Record<string, string> = {
  mp4: 'video/mp4',
  webm: 'video/webm',
  ogg: 'video/ogg',
  ogv: 'video/ogg',
  mov: 'video/quicktime',
  mkv: 'video/x-matroska',
};

function normalizeImageMime(mime: string, ext: string): string {
  const lower = mime.toLowerCase();
  if (lower === 'image/jpg') return 'image/jpeg';
  if (lower === 'image/jpeg' || lower === 'image/png' || lower === 'image/webp') return lower;
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  return 'image/jpeg';
}

function normalizeVideoMime(mime: string, ext: string): string {
  const lower = mime.toLowerCase();
  if (Object.values(VIDEO_EXT_TO_MIME).includes(lower)) return lower;
  return VIDEO_EXT_TO_MIME[ext] || 'video/mp4';
}

function formatSupabaseErrorMessage(
  err: { code?: string; message?: string } | null | undefined,
  fallback: string
): string {
  if (!err) return fallback;
  const msg = (err.message || '').toLowerCase();
  if (err.code === '42501' || msg.includes('row-level security') || msg.includes('permission denied')) {
    return 'Permintaan ditolak oleh kebijakan keamanan (RLS). Pastikan Anda masuk sebagai admin yang terotorisasi.';
  }
  if (err.code === '23505' || msg.includes('duplicate key')) {
    return 'Data dengan nama atau tautan serupa sudah ada.';
  }
  if (msg.includes('jwt expired') || msg.includes('session')) {
    return 'Sesi admin telah berakhir. Silakan login kembali.';
  }
  return err.message || fallback;
}

export async function fetchBootstrap(): Promise<BootstrapPayload> {
  if (supabase) {
    const [catsRes, adsRes, setRes, vidCatsRes] = await Promise.all([
      supabase.from('categories').select('*').order('sort_order', { ascending: true }),
      supabase.from('advertisements').select('*').order('placement', { ascending: true }),
      supabase.from('site_settings').select('key, value'),
      supabase.from('videos').select('category_id').eq('status', 'published'),
    ]);
    const settings: SiteSettings = { ...DEFAULT_SETTINGS };
    for (const row of setRes.data || []) {
      settings[row.key] = row.value;
    }
    const counts = new Map<string, number>();
    for (const row of vidCatsRes.data || []) {
      if (row.category_id) {
        const cid = String(row.category_id);
        counts.set(cid, (counts.get(cid) || 0) + 1);
      }
    }
    const categories = ((catsRes.data || []) as Category[]).map((c) => ({
      ...c,
      video_count: counts.get(c.id) || 0,
    }));
    return {
      mode: 'supabase',
      categories,
      advertisements: (adsRes.data || []) as Advertisement[],
      settings,
      maxUploadMb: Number(settings.max_upload_mb) || 500,
    };
  }
  const data = await apiJson<Omit<BootstrapPayload, 'mode'>>('/api/bootstrap');
  return {
    ...data,
    settings: { ...DEFAULT_SETTINGS, ...data.settings },
    mode: 'local',
  };
}

// =============================================================================
// ADMIN AUTHENTICATION
// =============================================================================

function isSupabaseMissingTableMessage(msg: string | undefined): boolean {
  const lower = (msg || '').toLowerCase();
  return (
    lower.includes('does not exist') ||
    lower.includes('could not find the table') ||
    lower.includes('schema cache')
  );
}

export async function fetchAuthStatus(): Promise<AuthStatus> {
  if (supabase) {
    const { data, error: userErr } = await supabase.auth.getUser();
    if (!userErr && data.user) {
      const { data: profile, error: profileErr } = await supabase
        .from('admin_profiles')
        .select('email, role')
        .eq('user_id', data.user.id)
        .maybeSingle();

      if (profileErr && isSupabaseMissingTableMessage(profileErr.message)) {
        return {
          mode: 'supabase',
          needsSetup: false,
          envConfigured: true,
          supabaseConfigured: true,
          supabaseSchemaReady: false,
          supabaseError:
            'Tabel database Supabase (admin_profiles) belum dibuat. Jalankan supabase/schema.sql, rls.sql, dan storage.sql di SQL Editor Supabase.',
          authenticated: false,
          admin: null,
        };
      }

      if (profile) {
        const { data: sessionData } = await supabase.auth.getSession();
        setAdminToken(sessionData.session?.access_token || null);
        return {
          mode: 'supabase',
          needsSetup: false,
          envConfigured: true,
          supabaseConfigured: true,
          supabaseSchemaReady: true,
          supabaseError: null,
          authenticated: true,
          admin: { email: profile.email, role: profile.role },
        };
      }

      // Authenticated user is not an authorized admin -> clear session
      await supabase.auth.signOut();
      setAdminToken(null);
    }

    try {
      const serverStatus = await apiJson<AuthStatus>('/api/auth/status');
      return {
        ...serverStatus,
        mode: 'supabase',
        authenticated: false,
        admin: null,
      };
    } catch {
      return {
        mode: 'supabase',
        needsSetup: false,
        envConfigured: true,
        supabaseConfigured: true,
        supabaseSchemaReady: true,
        authenticated: false,
        admin: null,
      };
    }
  }
  const res = await apiJson<Omit<AuthStatus, 'mode'>>('/api/auth/status');
  return { ...res, mode: 'local' };
}

export async function setupFirstAdmin(email: string, password: string): Promise<{ email: string }> {
  const res = await apiJson<{
    mode?: 'supabase' | 'local';
    token?: string;
    admin: { email: string; role?: string };
  }>('/api/auth/setup', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });

  if (supabase || res.mode === 'supabase') {
    if (!supabase) {
      throw new Error('Konfigurasi Supabase frontend (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY) tidak ditemukan.');
    }
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data.user) {
      throw new Error(
        error?.message
          ? `Akun admin dibuat, tetapi login otomatis gagal: ${error.message}`
          : 'Akun admin berhasil dibuat. Silakan login menggunakan formulir Masuk Admin.'
      );
    }
    setAdminToken(data.session?.access_token || null);
    return { email: res.admin.email };
  }

  if (res.token) {
    setAdminToken(res.token);
  }
  return res.admin;
}

export async function loginAdmin(email: string, password: string): Promise<{ email: string }> {
  if (supabase) {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data.user) {
      const msg = (error?.message || '').toLowerCase();
      if (msg.includes('not confirmed')) {
        throw new Error('Email admin belum terkonfirmasi di Supabase Authentication.');
      }
      if (msg.includes('invalid login credentials')) {
        throw new Error('Email atau kata sandi admin salah.');
      }
      if (msg.includes('fetch') || msg.includes('network')) {
        throw new Error('Gagal terhubung ke server Supabase. Periksa konfigurasi URL dan koneksi internet.');
      }
      throw new Error(error?.message || 'Email atau kata sandi admin salah.');
    }

    const { data: profile, error: profileErr } = await supabase
      .from('admin_profiles')
      .select('email, role')
      .eq('user_id', data.user.id)
      .maybeSingle();

    if (profileErr) {
      await supabase.auth.signOut();
      if (isSupabaseMissingTableMessage(profileErr.message)) {
        throw new Error(
          'Tabel public.admin_profiles belum dibuat di Supabase. Jalankan skrip SQL di SQL Editor Supabase terlebih dahulu.'
        );
      }
      throw new Error(`Gagal memverifikasi profil admin: ${profileErr.message}`);
    }

    if (!profile) {
      await supabase.auth.signOut();
      throw new Error('Permintaan tidak memiliki izin: akun ini tidak terdaftar sebagai admin VIDEYTOO.');
    }
    setAdminToken(data.session?.access_token || null);
    return { email: profile.email };
  }
  const res = await apiJson<{ token: string; admin: { email: string } }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  setAdminToken(res.token);
  return res.admin;
}

export async function logoutAdmin(): Promise<void> {
  if (supabase) {
    await supabase.auth.signOut();
    setAdminToken(null);
    return;
  }
  try {
    await apiJson('/api/auth/logout', { method: 'POST' });
  } finally {
    setAdminToken(null);
  }
}

// =============================================================================
// VIDEOS
// =============================================================================

export interface VideoQuery {
  q?: string;
  category?: string;
  sort?: 'latest' | 'popular' | 'trending' | 'oldest' | 'duration' | 'title';
  featured?: boolean;
  includeDrafts?: boolean;
  status?: VideoStatus | 'all';
  limit?: number;
}

export async function fetchVideos(query: VideoQuery = {}): Promise<VideoItem[]> {
  if (supabase) {
    let resolvedCategoryId: string | null = null;
    if (query.category && query.category !== 'all') {
      if (UUID_RE.test(query.category)) {
        resolvedCategoryId = query.category;
      } else {
        const { data: catRow, error: catErr } = await supabase
          .from('categories')
          .select('id')
          .eq('slug', query.category)
          .maybeSingle();
        if (catErr) {
          throw new Error(formatSupabaseErrorMessage(catErr, 'Gagal memfilter kategori video.'));
        }
        if (!catRow) return [];
        resolvedCategoryId = String(catRow.id);
      }
    }

    let req = supabase
      .from('videos')
      .select('*, categories(id, name, slug)');

    if (!query.includeDrafts) {
      req = req.eq('status', 'published');
    } else if (query.status === 'published' || query.status === 'draft') {
      req = req.eq('status', query.status);
    }
    if (query.featured) req = req.eq('is_featured', true);
    if (resolvedCategoryId) {
      req = req.eq('category_id', resolvedCategoryId);
    }
    if (query.q?.trim()) {
      const safeQ = query.q.trim().replace(/[,%()]/g, ' ');
      req = req.or(`title.ilike.%${safeQ}%,description.ilike.%${safeQ}%`);
    }

    if (query.sort === 'popular' || query.sort === 'trending') {
      req = req.order('view_count', { ascending: false });
    } else if (query.sort === 'duration') {
      req = req.order('duration_seconds', { ascending: false });
    } else if (query.sort === 'title') {
      req = req.order('title', { ascending: true });
    } else {
      req = req.order('created_at', { ascending: false });
    }

    const { data, error } = await req.limit(query.limit || 50);
    if (error) throw new Error(formatSupabaseErrorMessage(error, 'Gagal memuat daftar video.'));
    return (data || []).map((row) => mapSupabaseVideo(row as Record<string, unknown>));
  }

  const params = new URLSearchParams();
  if (query.q?.trim()) params.set('q', query.q.trim());
  if (query.category && query.category !== 'all') params.set('category', query.category);
  if (query.sort) params.set('sort', query.sort);
  if (query.featured) params.set('featured', 'true');
  if (query.includeDrafts) params.set('includeDrafts', 'true');
  if (query.status && query.status !== 'all') params.set('status', query.status);
  if (query.limit) params.set('limit', String(query.limit));

  const qs = params.toString();
  const data = await apiJson<{ videos: VideoItem[] }>(`/api/videos${qs ? `?${qs}` : ''}`);
  return data.videos;
}

export async function fetchVideoDetail(
  idOrSlug: string
): Promise<{ video: VideoItem; recommendations: VideoItem[] }> {
  if (supabase) {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrSlug);
    const { data, error } = await supabase
      .from('videos')
      .select('*, categories(id, name, slug)')
      .eq(isUuid ? 'id' : 'slug', idOrSlug)
      .maybeSingle();

    if (error || !data) throw new Error('Video tidak ditemukan atau telah dihapus.');
    const video = mapSupabaseVideo(data as Record<string, unknown>);
    const { data: recs } = await supabase
      .from('videos')
      .select('*, categories(id, name, slug)')
      .eq('status', 'published')
      .neq('id', video.id)
      .order('view_count', { ascending: false })
      .limit(8);

    return {
      video,
      recommendations: (recs || []).map((r) => mapSupabaseVideo(r as Record<string, unknown>)),
    };
  }
  return apiJson<{ video: VideoItem; recommendations: VideoItem[] }>(
    `/api/videos/${encodeURIComponent(idOrSlug)}`
  );
}

export async function trackVideoView(
  videoIdOrSlug: string
): Promise<{ counted: boolean; view_count: number }> {
  if (supabase) {
    const { data, error } = await supabase.rpc('increment_video_view', {
      p_video_id: videoIdOrSlug,
      p_viewer_hash: getClientViewerHash(),
      p_referrer: document.referrer || 'direct',
    });
    if (error) {
      return { counted: false, view_count: 0 };
    }
    const first = Array.isArray(data) ? data[0] : data;
    return {
      counted: Boolean(first?.counted),
      view_count: Number(first?.new_view_count || 0),
    };
  }
  return apiJson<{ counted: boolean; view_count: number }>(
    `/api/videos/${encodeURIComponent(videoIdOrSlug)}/view`,
    {
      method: 'POST',
      body: JSON.stringify({ referrer: document.referrer || 'direct' }),
    }
  );
}

export interface UploadVideoPayload {
  videoFile: File;
  thumbnailFile?: File | null;
  title: string;
  description: string;
  category_id: string;
  duration_seconds: number;
  is_featured: boolean;
  status: VideoStatus;
  onProgress?: (percent: number, loadedBytes: number, totalBytes: number) => void;
}

export async function uploadVideo(payload: UploadVideoPayload): Promise<VideoItem> {
  if (supabase) {
    const { data: authData } = await supabase.auth.getUser();
    if (!authData.user) {
      throw new Error('Sesi admin tidak aktif. Silakan masuk kembali sebagai admin.');
    }

    const slug = slugifyClient(payload.title);
    const rawVExt = payload.videoFile.name.split('.').pop()?.toLowerCase() || 'mp4';
    const vExt = rawVExt in VIDEO_EXT_TO_MIME ? rawVExt : 'mp4';
    const videoMime = normalizeVideoMime(payload.videoFile.type, vExt);
    const videoPath = `${slug}.${vExt}`;

    payload.onProgress?.(12, Math.round(payload.videoFile.size * 0.12), payload.videoFile.size);
    const { error: vErr } = await supabase.storage
      .from('videos')
      .upload(videoPath, payload.videoFile, {
        cacheControl: '3600',
        contentType: videoMime,
        upsert: false,
      });
    if (vErr) {
      throw new Error(`Gagal mengunggah video: ${formatSupabaseErrorMessage(vErr, vErr.message)}`);
    }
    payload.onProgress?.(72, Math.round(payload.videoFile.size * 0.72), payload.videoFile.size);

    const videoUrl = supabase.storage.from('videos').getPublicUrl(videoPath).data.publicUrl;
    let thumbPath = '';
    let thumbUrl = '';

    if (payload.thumbnailFile) {
      const rawTExt = payload.thumbnailFile.name.split('.').pop()?.toLowerCase() || 'jpg';
      const tExt = ['jpg', 'jpeg', 'png', 'webp'].includes(rawTExt) ? rawTExt : 'jpg';
      const thumbMime = normalizeImageMime(payload.thumbnailFile.type, tExt);
      thumbPath = `${slug}.${tExt}`;
      const { error: tErr } = await supabase.storage
        .from('thumbnails')
        .upload(thumbPath, payload.thumbnailFile, {
          cacheControl: '3600',
          contentType: thumbMime,
          upsert: false,
        });
      if (tErr) {
        await supabase.storage.from('videos').remove([videoPath]).catch(() => {});
        throw new Error(`Gagal mengunggah thumbnail: ${formatSupabaseErrorMessage(tErr, tErr.message)}`);
      }
      thumbUrl = supabase.storage.from('thumbnails').getPublicUrl(thumbPath).data.publicUrl;
    }

    payload.onProgress?.(88, Math.round(payload.videoFile.size * 0.88), payload.videoFile.size);

    if (payload.is_featured) {
      await supabase.from('videos').update({ is_featured: false }).eq('is_featured', true);
    }

    const { data, error } = await supabase
      .from('videos')
      .insert({
        slug,
        title: payload.title.trim(),
        description: payload.description.trim(),
        category_id: payload.category_id || null,
        video_path: videoPath,
        video_url: videoUrl,
        thumbnail_path: thumbPath,
        thumbnail_url: thumbUrl,
        duration_seconds: Math.max(0, Math.round(payload.duration_seconds)),
        file_size_bytes: payload.videoFile.size,
        mime_type: videoMime,
        is_featured: payload.is_featured,
        status: payload.status,
      })
      .select('*, categories(id, name, slug)')
      .single();

    if (error || !data) {
      await supabase.storage.from('videos').remove([videoPath]).catch(() => {});
      if (thumbPath) {
        await supabase.storage.from('thumbnails').remove([thumbPath]).catch(() => {});
      }
      throw new Error(formatSupabaseErrorMessage(error, 'Gagal menyimpan metadata video ke database.'));
    }
    payload.onProgress?.(100, payload.videoFile.size, payload.videoFile.size);
    return mapSupabaseVideo(data as Record<string, unknown>);
  }

  // Real XMLHttpRequest multipart upload with live byte-level progress tracking
  return new Promise<VideoItem>((resolve, reject) => {
    const form = new FormData();
    form.append('video', payload.videoFile);
    if (payload.thumbnailFile) form.append('thumbnail', payload.thumbnailFile);
    form.append('title', payload.title.trim());
    form.append('description', payload.description.trim());
    form.append('category_id', payload.category_id || '');
    form.append('duration_seconds', String(Math.max(0, Math.round(payload.duration_seconds))));
    form.append('is_featured', String(payload.is_featured));
    form.append('status', payload.status);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/videos', true);
    if (memoryAdminToken) {
      xhr.setRequestHeader('Authorization', `Bearer ${memoryAdminToken}`);
    }

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable) {
        const pct = Math.min(99, Math.round((evt.loaded / evt.total) * 100));
        payload.onProgress?.(pct, evt.loaded, evt.total);
      }
    };

    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText || '{}') as { video?: VideoItem; error?: string };
        if (xhr.status >= 200 && xhr.status < 300 && parsed.video) {
          payload.onProgress?.(100, payload.videoFile.size, payload.videoFile.size);
          resolve(parsed.video);
        } else {
          reject(new Error(parsed.error || `Gagal mengunggah video (${xhr.status}).`));
        }
      } catch {
        reject(new Error('Respons server tidak valid saat mengunggah video.'));
      }
    };

    xhr.onerror = () => reject(new Error('Koneksi terputus saat mengunggah video.'));
    xhr.onabort = () => reject(new Error('Unggahan video dibatalkan.'));
    xhr.send(form);
  });
}

export async function updateVideo(
  id: string,
  patch: {
    title: string;
    description: string;
    category_id: string | null;
    is_featured: boolean;
    status: VideoStatus;
    thumbnailFile?: File | null;
  }
): Promise<VideoItem> {
  if (supabase) {
    const updates: Record<string, unknown> = {
      title: patch.title.trim(),
      description: patch.description.trim(),
      category_id: patch.category_id || null,
      is_featured: patch.is_featured,
      status: patch.status,
    };

    if (patch.thumbnailFile) {
      const rawExt = patch.thumbnailFile.name.split('.').pop()?.toLowerCase() || 'jpg';
      const ext = ['jpg', 'jpeg', 'png', 'webp'].includes(rawExt) ? rawExt : 'jpg';
      const thumbMime = normalizeImageMime(patch.thumbnailFile.type, ext);
      const path = `${id}-${Date.now()}.${ext}`;
      const { error: tErr } = await supabase.storage
        .from('thumbnails')
        .upload(path, patch.thumbnailFile, { contentType: thumbMime, upsert: true });
      if (tErr) {
        throw new Error(`Gagal memperbarui thumbnail: ${formatSupabaseErrorMessage(tErr, tErr.message)}`);
      }
      updates.thumbnail_path = path;
      updates.thumbnail_url = supabase.storage.from('thumbnails').getPublicUrl(path).data.publicUrl;
    }

    if (patch.is_featured) {
      await supabase.from('videos').update({ is_featured: false }).neq('id', id);
    }

    const { data, error } = await supabase
      .from('videos')
      .update(updates)
      .eq('id', id)
      .select('*, categories(id, name, slug)')
      .single();
    if (error || !data) {
      throw new Error(formatSupabaseErrorMessage(error, 'Gagal memperbarui video.'));
    }
    return mapSupabaseVideo(data as Record<string, unknown>);
  }

  if (patch.thumbnailFile) {
    const form = new FormData();
    form.append('title', patch.title.trim());
    form.append('description', patch.description.trim());
    form.append('category_id', patch.category_id || '');
    form.append('is_featured', String(patch.is_featured));
    form.append('status', patch.status);
    form.append('thumbnail', patch.thumbnailFile);
    const data = await apiJson<{ video: VideoItem }>(`/api/videos/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: form,
    });
    return data.video;
  }

  const data = await apiJson<{ video: VideoItem }>(`/api/videos/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
  return data.video;
}

export async function deleteVideo(video: VideoItem): Promise<void> {
  if (supabase) {
    const { error } = await supabase.from('videos').delete().eq('id', video.id);
    if (error) throw new Error(error.message);
    if (video.video_path) await supabase.storage.from('videos').remove([video.video_path]);
    if (video.thumbnail_path) await supabase.storage.from('thumbnails').remove([video.thumbnail_path]);
    return;
  }
  await apiJson(`/api/videos/${encodeURIComponent(video.id)}`, { method: 'DELETE' });
}

// =============================================================================
// CATEGORIES, ADS, SETTINGS, STATS & CONTACT
// =============================================================================

export async function createCategory(name: string, description: string): Promise<Category> {
  if (supabase) {
    const slug = name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    if (!slug) throw new Error('Nama kategori tidak valid.');
    const { data, error } = await supabase
      .from('categories')
      .insert({ name: name.trim(), slug, description: description.trim() })
      .select('*')
      .single();
    if (error || !data) {
      throw new Error(formatSupabaseErrorMessage(error, 'Gagal menambah kategori.'));
    }
    return data as Category;
  }
  const res = await apiJson<{ category: Category }>('/api/categories', {
    method: 'POST',
    body: JSON.stringify({ name, description }),
  });
  return res.category;
}

export async function deleteCategory(id: string): Promise<void> {
  if (supabase) {
    const { error } = await supabase.from('categories').delete().eq('id', id);
    if (error) throw new Error(formatSupabaseErrorMessage(error, 'Gagal menghapus kategori.'));
    return;
  }
  await apiJson(`/api/categories/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function updateAdvertisement(
  id: string,
  patch: Partial<Pick<Advertisement, 'ad_slot_id' | 'format' | 'is_active'>>
): Promise<Advertisement> {
  if (supabase) {
    const { data, error } = await supabase
      .from('advertisements')
      .update(patch)
      .eq('id', id)
      .select('*')
      .single();
    if (error || !data) {
      throw new Error(formatSupabaseErrorMessage(error, 'Gagal menyimpan slot iklan.'));
    }
    return data as Advertisement;
  }
  const res = await apiJson<{ advertisement: Advertisement }>(`/api/ads/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
  return res.advertisement;
}

export async function updateSettings(patch: Partial<SiteSettings>): Promise<SiteSettings> {
  if (supabase) {
    const rows = Object.entries(patch).map(([key, value]) => ({ key, value: String(value ?? '') }));
    const { error } = await supabase.from('site_settings').upsert(rows, { onConflict: 'key' });
    if (error) throw new Error(formatSupabaseErrorMessage(error, 'Gagal menyimpan pengaturan.'));
    const boot = await fetchBootstrap();
    return boot.settings;
  }
  const res = await apiJson<{ settings: SiteSettings }>('/api/settings', {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
  return { ...DEFAULT_SETTINGS, ...res.settings };
}

export async function fetchDashboardStats(): Promise<DashboardStats> {
  if (supabase) {
    const allVideos = await fetchVideos({ includeDrafts: true, limit: 100 });
    const totalViews = allVideos.reduce((acc, v) => acc + v.view_count, 0);
    const totalBytes = allVideos.reduce((acc, v) => acc + v.file_size_bytes, 0);
    const published = allVideos.filter((v) => v.status === 'published').length;
    const sevenDaysAgo = new Date(Date.now() - 6 * 86400000).toISOString();
    const { data: viewLogs } = await supabase
      .from('video_views')
      .select('viewed_at')
      .gte('viewed_at', sevenDaysAgo);
    const countMap = new Map<string, number>();
    for (const row of viewLogs || []) {
      const day = String(row.viewed_at).slice(0, 10);
      countMap.set(day, (countMap.get(day) || 0) + 1);
    }
    const last7Days: Array<{ day: string; count: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setUTCDate(d.getUTCDate() - i);
      const k = d.toISOString().slice(0, 10);
      last7Days.push({ day: k, count: countMap.get(k) || 0 });
    }
    const { count: unread } = await supabase
      .from('contact_messages')
      .select('*', { count: 'exact', head: true })
      .eq('is_read', false);

    const topVideos = [...allVideos].sort((a, b) => b.view_count - a.view_count).slice(0, 5);
    const catMap = new Map<string, { name: string; video_count: number; total_views: number }>();
    for (const v of allVideos) {
      const cname = v.category?.name || 'Tanpa Kategori';
      const entry = catMap.get(cname) || { name: cname, video_count: 0, total_views: 0 };
      entry.video_count += 1;
      entry.total_views += v.view_count;
      catMap.set(cname, entry);
    }

    return {
      totals: {
        total_videos: allVideos.length,
        published_videos: published,
        draft_videos: allVideos.length - published,
        total_views: totalViews,
        total_storage_bytes: totalBytes,
        unread_messages: unread || 0,
      },
      last7Days,
      topVideos,
      categoryBreakdown: Array.from(catMap.values()).sort((a, b) => b.total_views - a.total_views),
    };
  }
  return apiJson<DashboardStats>('/api/stats');
}

export async function submitContactMessage(payload: {
  name: string;
  email: string;
  subject: string;
  message: string;
}): Promise<{ ok: boolean; message: string }> {
  if (supabase) {
    const { error } = await supabase.from('contact_messages').insert(payload);
    if (error) throw new Error(error.message);
    return {
      ok: true,
      message: 'Pesan Anda berhasil dikirim. Terima kasih telah menghubungi VIDEYTOO.',
    };
  }
  return apiJson<{ ok: boolean; message: string }>('/api/contact', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchAdminMessages(): Promise<ContactMessage[]> {
  if (supabase) {
    const { data, error } = await supabase
      .from('contact_messages')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    return (data || []) as ContactMessage[];
  }
  const res = await apiJson<{ messages: ContactMessage[] }>('/api/admin/messages');
  return res.messages;
}

export async function markMessageRead(id: string): Promise<void> {
  if (supabase) {
    const { error } = await supabase.from('contact_messages').update({ is_read: true }).eq('id', id);
    if (error) throw new Error(formatSupabaseErrorMessage(error, 'Gagal memperbarui status pesan.'));
    return;
  }
  await apiJson(`/api/admin/messages/${encodeURIComponent(id)}/read`, { method: 'PATCH' });
}

export async function deleteAdminMessage(id: string): Promise<void> {
  if (supabase) {
    const { error } = await supabase.from('contact_messages').delete().eq('id', id);
    if (error) throw new Error(formatSupabaseErrorMessage(error, 'Gagal menghapus pesan.'));
    return;
  }
  await apiJson(`/api/admin/messages/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function fetchSqlTemplate(kind: 'schema' | 'rls' | 'storage'): Promise<string> {
  try {
    const res = await apiJson<{ content: string }>(`/api/admin/sql/${kind}`);
    return res.content;
  } catch {
    return `-- Silakan buka berkas /supabase/${kind}.sql langsung di repository source code Anda.`;
  }
}
