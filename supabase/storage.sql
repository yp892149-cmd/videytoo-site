-- =============================================================================
-- VIDEYTOO - Supabase Storage Buckets & Security Policies
-- Jalankan file ini di Supabase Dashboard -> SQL Editor (Langkah 3 dari 3)
-- =============================================================================

-- Bucket untuk file video (maks 500 MB per file - sesuaikan dengan paket Supabase Anda)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'videos',
  'videos',
  true,
  524288000,
  ARRAY['video/mp4', 'video/webm', 'video/ogg', 'video/quicktime', 'video/x-matroska']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Bucket untuk gambar thumbnail (maks 10 MB per file)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'thumbnails',
  'thumbnails',
  true,
  10485760,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Kebijakan baca publik untuk streaming video & memuat thumbnail
DROP POLICY IF EXISTS "Publik dapat memutar video" ON storage.objects;
CREATE POLICY "Publik dapat memutar video"
  ON storage.objects FOR SELECT
  TO anon, authenticated
  USING (bucket_id IN ('videos', 'thumbnails'));

-- Hanya admin terotorisasi yang dapat mengunggah file
DROP POLICY IF EXISTS "Admin dapat mengunggah media" ON storage.objects;
CREATE POLICY "Admin dapat mengunggah media"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id IN ('videos', 'thumbnails') AND public.is_admin());

-- Hanya admin terotorisasi yang dapat memperbarui file
DROP POLICY IF EXISTS "Admin dapat memperbarui media" ON storage.objects;
CREATE POLICY "Admin dapat memperbarui media"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id IN ('videos', 'thumbnails') AND public.is_admin())
  WITH CHECK (bucket_id IN ('videos', 'thumbnails') AND public.is_admin());

-- Hanya admin terotorisasi yang dapat menghapus file
DROP POLICY IF EXISTS "Admin dapat menghapus media" ON storage.objects;
CREATE POLICY "Admin dapat menghapus media"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id IN ('videos', 'thumbnails') AND public.is_admin());
