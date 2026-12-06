-- =============================================================================
-- VIDEYTOO - Supabase PostgreSQL Schema
-- Jalankan file ini di Supabase Dashboard -> SQL Editor (Langkah 1 dari 3)
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Tabel profil admin terotorisasi (terhubung dengan Supabase Auth)
CREATE TABLE IF NOT EXISTS public.admin_profiles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'super_admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 1. Tabel categories
CREATE TABLE IF NOT EXISTS public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Tabel videos (Hanya menyimpan metadata & path Storage; file biner di Supabase Storage)
CREATE TABLE IF NOT EXISTS public.videos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 3 AND 160),
  description TEXT NOT NULL DEFAULT '',
  category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
  video_path TEXT NOT NULL,
  video_url TEXT NOT NULL,
  thumbnail_path TEXT NOT NULL DEFAULT '',
  thumbnail_url TEXT NOT NULL DEFAULT '',
  duration_seconds INTEGER NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  file_size_bytes BIGINT NOT NULL DEFAULT 0 CHECK (file_size_bytes >= 0),
  mime_type TEXT NOT NULL DEFAULT 'video/mp4',
  view_count BIGINT NOT NULL DEFAULT 0 CHECK (view_count >= 0),
  is_featured BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'draft')),
  uploaded_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_videos_status_created ON public.videos (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_videos_status_views ON public.videos (status, view_count DESC);
CREATE INDEX IF NOT EXISTS idx_videos_category_id ON public.videos (category_id);
CREATE INDEX IF NOT EXISTS idx_videos_slug ON public.videos (slug);

-- 3. Tabel video_views (Statistik penayangan terdeduplikasi)
CREATE TABLE IF NOT EXISTS public.video_views (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  video_id UUID NOT NULL REFERENCES public.videos(id) ON DELETE CASCADE,
  viewer_hash TEXT NOT NULL,
  referrer TEXT NOT NULL DEFAULT '',
  viewed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_video_views_dedup ON public.video_views (video_id, viewer_hash, viewed_at DESC);
CREATE INDEX IF NOT EXISTS idx_video_views_date ON public.video_views (viewed_at DESC);

-- 4. Tabel site_settings (Pengaturan situs & konfigurasi Google AdSense)
CREATE TABLE IF NOT EXISTS public.site_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Tabel advertisements (Slot iklan Google AdSense)
CREATE TABLE IF NOT EXISTS public.advertisements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  placement TEXT NOT NULL UNIQUE CHECK (placement IN (
    'home_banner',
    'home_infeed',
    'watch_below_player',
    'watch_sidebar',
    'trending_banner'
  )),
  ad_slot_id TEXT NOT NULL DEFAULT '',
  format TEXT NOT NULL DEFAULT 'auto' CHECK (format IN ('auto', 'horizontal', 'rectangle', 'fluid')),
  is_active BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Tabel tambahan pesan kontak pengunjung
CREATE TABLE IF NOT EXISTS public.contact_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 2 AND 100),
  email TEXT NOT NULL CHECK (char_length(email) <= 160),
  subject TEXT NOT NULL CHECK (char_length(subject) BETWEEN 3 AND 160),
  message TEXT NOT NULL CHECK (char_length(message) BETWEEN 10 AND 3000),
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Trigger otomatis memperbarui kolom updated_at
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_videos_updated_at ON public.videos;
CREATE TRIGGER trg_videos_updated_at
  BEFORE UPDATE ON public.videos
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_site_settings_updated_at ON public.site_settings;
CREATE TRIGGER trg_site_settings_updated_at
  BEFORE UPDATE ON public.site_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_advertisements_updated_at ON public.advertisements;
CREATE TRIGGER trg_advertisements_updated_at
  BEFORE UPDATE ON public.advertisements
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Helper fungsi cek apakah pengguna saat ini adalah admin terotorisasi
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.admin_profiles
    WHERE user_id = auth.uid() AND role IN ('admin', 'super_admin')
  );
$$;

-- RPC aman untuk mencatat penayangan video tanpa membuka akses UPDATE tabel videos ke publik
CREATE OR REPLACE FUNCTION public.increment_video_view(
  p_video_id UUID,
  p_viewer_hash TEXT,
  p_referrer TEXT DEFAULT ''
)
RETURNS TABLE(counted BOOLEAN, new_view_count BIGINT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_exists BOOLEAN;
  v_count BIGINT;
  v_status TEXT;
BEGIN
  SELECT status, view_count INTO v_status, v_count
  FROM public.videos
  WHERE id = p_video_id;

  IF NOT FOUND OR v_status <> 'published' THEN
    RETURN QUERY SELECT false, COALESCE(v_count, 0);
    RETURN;
  END IF;

  SELECT EXISTS(
    SELECT 1 FROM public.video_views
    WHERE video_id = p_video_id
      AND viewer_hash = left(COALESCE(p_viewer_hash, ''), 64)
      AND viewed_at >= now() - interval '6 hours'
  ) INTO v_exists;

  IF NOT v_exists THEN
    INSERT INTO public.video_views (video_id, viewer_hash, referrer)
    VALUES (p_video_id, left(COALESCE(p_viewer_hash, ''), 64), left(COALESCE(p_referrer, ''), 240));

    UPDATE public.videos
    SET view_count = view_count + 1
    WHERE id = p_video_id AND status = 'published'
    RETURNING view_count INTO v_count;

    RETURN QUERY SELECT true, COALESCE(v_count, 0);
  ELSE
    RETURN QUERY SELECT false, COALESCE(v_count, 0);
  END IF;
END;
$$;

-- Seed awal kategori, pengaturan dasar, dan 5 posisi slot iklan
INSERT INTO public.categories (name, slug, description, sort_order) VALUES
  ('Dokumenter', 'dokumenter', 'Film pendek dokumenter, alam, dan lanskap Nusantara.', 1),
  ('Sinematografi', 'sinematografi', 'Eksplorasi visual, drone aerial, dan grading warna.', 2),
  ('Teknologi', 'teknologi', 'Tutorial editing, kamera, studio, dan perangkat kreatif.', 3),
  ('Musik & Audio', 'musik-audio', 'Produksi musik, desain suara, dan sesi studio.', 4),
  ('Gaya Hidup', 'gaya-hidup', 'Kuliner, kopi spesialti, perjalanan, dan budaya urban.', 5),
  ('Edukasi', 'edukasi', 'Wawasan mendalam, panduan praktis, dan materi belajar.', 6)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.site_settings (key, value) VALUES
  ('site_name', 'VIDEYTOO'),
  ('site_tagline', 'Platform berbagi dan streaming video modern berbahasa Indonesia.'),
  ('adsense_publisher_id', ''),
  ('adsense_approved', 'false'),
  ('adsense_enabled', 'false'),
  ('contact_email', 'halo@videytoo.id'),
  ('max_upload_mb', '500'),
  ('footer_text', 'VIDEYTOO. Seluruh hak cipta dilindungi.')
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.advertisements (name, placement, ad_slot_id, format, is_active) VALUES
  ('Banner Utama Beranda', 'home_banner', '', 'horizontal', true),
  ('Slot In-Feed Daftar Video', 'home_infeed', '', 'fluid', true),
  ('Banner Bawah Pemutar Video', 'watch_below_player', '', 'horizontal', true),
  ('Slot Sidebar Pemutar Video', 'watch_sidebar', '', 'rectangle', true),
  ('Banner Halaman Trending', 'trending_banner', '', 'horizontal', true)
ON CONFLICT (placement) DO NOTHING;

-- Setelah membuat user admin di Supabase Authentication -> Users, daftarkan UID-nya:
-- INSERT INTO public.admin_profiles (user_id, email, role)
-- VALUES ('PASTE-UUID-USER-ADMIN-DI-SINI', 'admin@domain-anda.com', 'admin');
