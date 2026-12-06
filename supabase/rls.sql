-- =============================================================================
-- VIDEYTOO - Row Level Security (RLS) Policies
-- Jalankan file ini di Supabase Dashboard -> SQL Editor (Langkah 2 dari 3)
-- =============================================================================

ALTER TABLE public.admin_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.videos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.video_views ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.advertisements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;

-- 1. admin_profiles: Hanya admin bisa melihat profil dirinya sendiri
DROP POLICY IF EXISTS "Admin dapat membaca profil sendiri" ON public.admin_profiles;
CREATE POLICY "Admin dapat membaca profil sendiri"
  ON public.admin_profiles FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

-- 2. categories: Publik boleh baca; hanya admin boleh tambah/ubah/hapus
DROP POLICY IF EXISTS "Publik dapat membaca kategori" ON public.categories;
CREATE POLICY "Publik dapat membaca kategori"
  ON public.categories FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Admin mengelola kategori" ON public.categories;
CREATE POLICY "Admin mengelola kategori"
  ON public.categories FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 3. videos: Pengunjung hanya bisa baca video berstatus 'published'; admin akses penuh
DROP POLICY IF EXISTS "Publik hanya membaca video terbit" ON public.videos;
CREATE POLICY "Publik hanya membaca video terbit"
  ON public.videos FOR SELECT
  TO anon, authenticated
  USING (status = 'published' OR public.is_admin());

DROP POLICY IF EXISTS "Admin mengunggah video" ON public.videos;
CREATE POLICY "Admin mengunggah video"
  ON public.videos FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admin mengubah video" ON public.videos;
CREATE POLICY "Admin mengubah video"
  ON public.videos FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admin menghapus video" ON public.videos;
CREATE POLICY "Admin menghapus video"
  ON public.videos FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- 4. video_views: Hanya admin boleh membaca log; insert dilakukan lewat RPC increment_video_view
DROP POLICY IF EXISTS "Admin membaca log penayangan" ON public.video_views;
CREATE POLICY "Admin membaca log penayangan"
  ON public.video_views FOR SELECT
  TO authenticated
  USING (public.is_admin());

REVOKE ALL ON FUNCTION public.increment_video_view(UUID, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.increment_video_view(UUID, TEXT, TEXT) TO anon, authenticated;

-- 5. site_settings: Publik boleh baca pengaturan publik; hanya admin boleh ubah
DROP POLICY IF EXISTS "Publik membaca pengaturan situs" ON public.site_settings;
CREATE POLICY "Publik membaca pengaturan situs"
  ON public.site_settings FOR SELECT
  TO anon, authenticated
  USING (left(key, 1) <> '_' OR public.is_admin());

DROP POLICY IF EXISTS "Admin mengelola pengaturan situs" ON public.site_settings;
CREATE POLICY "Admin mengelola pengaturan situs"
  ON public.site_settings FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 6. advertisements: Publik membaca konfigurasi slot iklan; hanya admin boleh ubah
DROP POLICY IF EXISTS "Publik membaca slot iklan" ON public.advertisements;
CREATE POLICY "Publik membaca slot iklan"
  ON public.advertisements FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Admin mengelola slot iklan" ON public.advertisements;
CREATE POLICY "Admin mengelola slot iklan"
  ON public.advertisements FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 7. contact_messages: Publik boleh kirim pesan baru; hanya admin boleh baca/ubah/hapus
DROP POLICY IF EXISTS "Publik dapat mengirim pesan kontak" ON public.contact_messages;
CREATE POLICY "Publik dapat mengirim pesan kontak"
  ON public.contact_messages FOR INSERT
  TO anon, authenticated
  WITH CHECK (is_read = false);

DROP POLICY IF EXISTS "Admin mengelola pesan kontak" ON public.contact_messages;
CREATE POLICY "Admin mengelola pesan kontak"
  ON public.contact_messages FOR SELECT
  TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "Admin memperbarui pesan kontak" ON public.contact_messages;
CREATE POLICY "Admin memperbarui pesan kontak"
  ON public.contact_messages FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admin menghapus pesan kontak" ON public.contact_messages;
CREATE POLICY "Admin menghapus pesan kontak"
  ON public.contact_messages FOR DELETE
  TO authenticated
  USING (public.is_admin());
