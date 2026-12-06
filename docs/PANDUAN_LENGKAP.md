# Panduan Lengkap Instalasi, Supabase, Deployment Vercel & Google AdSense — VIDEYTOO

## 1. Arsitektur & Mode Backend

VIDEYTOO mendukung **dua mode operasional penuh**:

1. **Mode Supabase (Direkomendasikan untuk produksi di Vercel)**
   - Aktif otomatis ketika `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` diisi di environment variables.
   - Menggunakan Supabase Authentication (khusus admin), PostgreSQL Database dengan Row Level Security (RLS), dan Supabase Storage untuk file video & thumbnail.
2. **Mode Server Mandiri (Aktif langsung tanpa konfigurasi eksternal)**
   - Menggunakan Express (`server.ts`), database SQLite (`data/videytoo.db`), penyimpanan file lokal (`storage/videos/` & `storage/thumbnails/`), serta streaming **HTTP 206 Partial Content** (byte-range).

---

## 2. Panduan Instalasi Lokal

1. Pastikan **Node.js v20+** terpasang.
2. Instal dependensi:
   ```bash
   npm install
   ```
3. Salin file `.env.example` menjadi `.env`:
   ```bash
   cp .env.example .env
   ```
4. Jalankan server pengembangan (port 3000):
   ```bash
   npm run dev
   ```
5. Buka `http://localhost:3000`.
6. Buka `/admin` untuk mengaktifkan akun admin pertama kali (jika menggunakan Mode Server Mandiri dan `ADMIN_EMAIL`/`ADMIN_PASSWORD` belum diisi di `.env`).

---

## 3. Konfigurasi Supabase (Database, Storage, RLS & Admin)

1. Buat proyek baru di [supabase.com](https://supabase.com).
2. Buka **SQL Editor** lalu jalankan 3 file berikut **secara berurutan**:
   - `supabase/schema.sql` — membuat tabel `categories`, `videos`, `video_views`, `site_settings`, `advertisements`, `admin_profiles`, `contact_messages`, trigger, indeks, dan RPC `increment_video_view`.
   - `supabase/rls.sql` — mengaktifkan Row Level Security agar pengunjung hanya bisa membaca video `published` dan hanya admin terotorisasi yang bisa menulis/menghapus.
   - `supabase/storage.sql` — membuat bucket `videos` dan `thumbnails` beserta batas ukuran/MIME dan aturan akses admin.
3. Buat akun admin di **Authentication → Users → Add User** (Email + Password kuat). **Jangan pernah** menaruh password admin di source code.
4. Salin **User UID** akun tersebut, lalu jalankan perintah ini di **SQL Editor**:
   ```sql
   INSERT INTO public.admin_profiles (user_id, email, role)
   VALUES ('GANTI-DENGAN-UUID-ADMIN', 'admin@domain-anda.com', 'admin');
   ```
5. Matikan pendaftaran publik di **Authentication → Providers → Email** (atau nonaktifkan "Allow new users to sign up") agar hanya admin yang bisa login.
6. Ambil **Project URL** dan **anon public key** dari **Project Settings → API**, lalu masukkan ke `.env` (atau Vercel Environment Variables):
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - **PENTING**: Jangan pernah menaruh `service_role` key pada variabel berawalan `VITE_` atau di kode frontend.

---

## 4. Menghubungkan ke GitHub

```bash
git init
git add .
git commit -m "Rilis awal platform streaming VIDEYTOO"
git branch -M main
git remote add origin https://github.com/USERNAME/videytoo.git
git push -u origin main
```

Pastikan `.env`, `data/*.db*`, dan `node_modules` tidak ikut terunggah (sudah tercakup di `.gitignore`).

---

## 5. Deployment ke Vercel

1. Masuk ke [vercel.com](https://vercel.com) menggunakan akun GitHub.
2. Klik **Add New → Project** dan pilih repository `videytoo`.
3. Konfigurasi build (otomatis terdeteksi dari `vercel.json`):
   - **Framework Preset**: Vite
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
4. Tambahkan **Environment Variables**:
   - `VITE_SUPABASE_URL` = URL proyek Supabase Anda
   - `VITE_SUPABASE_ANON_KEY` = Anon public key Supabase Anda
   - `VITE_ADSENSE_PUBLISHER_ID` = *(opsional, isi setelah AdSense disetujui, format `ca-pub-xxxxxxxxxxxxxxxx`)*
5. Klik **Deploy**. File `vercel.json` sudah menyertakan rewrite SPA agar URL `/watch/ID-VIDEO` dapat dibuka langsung dari WhatsApp, Telegram, atau Facebook tanpa error 404.

---

## 6. Memasang Domain Sendiri

1. Di dashboard proyek Vercel, buka **Settings → Domains**.
2. Masukkan domain Anda (misalnya `videytoo.id` dan `www.videytoo.id`).
3. Tambahkan DNS record di registrar domain Anda (Niagahoster, Rumahweb, Cloudflare, Namecheap, dll.):
   - Apex domain (`@`): **A Record** → `76.76.21.21`
   - Subdomain (`www`): **CNAME Record** → `cname.vercel-dns.com`
4. Tunggu propagasi DNS (biasanya 5–60 menit). Vercel menerbitkan sertifikat **SSL/HTTPS** secara otomatis.

---

## 7. Integrasi Resmi Google AdSense

> **Penting**: Iklan tidak akan tayang sebelum situs Anda memiliki konten orisinal, domain aktif, dan **disetujui secara resmi oleh tim Google AdSense**. Jangan pernah memasang skrip klik otomatis atau mengklik iklan Anda sendiri.

1. Pastikan halaman **Tentang Kami** (`/tentang`), **Kebijakan Privasi** (`/privasi`), **Ketentuan Layanan** (`/ketentuan`), dan **Hubungi Kami** (`/kontak`) sudah terisi lengkap.
2. Daftarkan domain Anda di [adsense.google.com](https://adsense.google.com).
3. Perbarui file `public/ads.txt` dengan baris resmi dari Google AdSense:
   ```txt
   google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0
   ```
4. Setelah akun **disetujui** oleh Google:
   - Buat unit iklan responsif di dashboard AdSense untuk masing-masing penempatan (`home_banner`, `home_infeed`, `watch_below_player`, `watch_sidebar`, `trending_banner`).
   - Buka `/admin` → menu **Iklan & AdSense**.
   - Masukkan **Publisher ID** (`ca-pub-...`), isi **Ad Slot ID** (angka), centang konfirmasi bahwa akun AdSense sudah disetujui, lalu aktifkan penayangan iklan.
   - Skrip resmi Google AdSense hanya dimuat apabila Publisher ID valid dan status persetujuan aktif.
