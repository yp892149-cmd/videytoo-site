import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const ROOT_DIR = path.resolve(process.cwd());
export const DATA_DIR = path.join(ROOT_DIR, 'data');
export const STORAGE_DIR = path.join(ROOT_DIR, 'storage');
export const VIDEOS_DIR = path.join(STORAGE_DIR, 'videos');
export const THUMBNAILS_DIR = path.join(STORAGE_DIR, 'thumbnails');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(VIDEOS_DIR, { recursive: true });
fs.mkdirSync(THUMBNAILS_DIR, { recursive: true });

const dbPath = path.join(DATA_DIR, 'videytoo.db');
export const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Core 5 tables mirroring the Supabase schema (/supabase/schema.sql)
// plus local admin auth, sessions, and contact messages tables.
db.exec(`
  CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    slug TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS videos (
    id TEXT PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
    video_path TEXT NOT NULL,
    video_url TEXT NOT NULL,
    thumbnail_path TEXT NOT NULL DEFAULT '',
    thumbnail_url TEXT NOT NULL DEFAULT '',
    duration_seconds INTEGER NOT NULL DEFAULT 0,
    file_size_bytes INTEGER NOT NULL DEFAULT 0,
    mime_type TEXT NOT NULL DEFAULT 'video/mp4',
    view_count INTEGER NOT NULL DEFAULT 0,
    is_featured INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'draft')),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_videos_status_created ON videos(status, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_videos_status_views ON videos(status, view_count DESC);
  CREATE INDEX IF NOT EXISTS idx_videos_category ON videos(category_id);
  CREATE INDEX IF NOT EXISTS idx_videos_slug ON videos(slug);

  CREATE TABLE IF NOT EXISTS video_views (
    id TEXT PRIMARY KEY,
    video_id TEXT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
    viewer_hash TEXT NOT NULL,
    referrer TEXT NOT NULL DEFAULT '',
    viewed_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_video_views_video_day ON video_views(video_id, viewer_hash, viewed_at);
  CREATE INDEX IF NOT EXISTS idx_video_views_viewed_at ON video_views(viewed_at);

  CREATE TABLE IF NOT EXISTS site_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS advertisements (
    id TEXT PRIMARY KEY,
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
    is_active INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS admin_users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'admin',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS admin_sessions (
    token_hash TEXT PRIMARY KEY,
    admin_email TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS contact_messages (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    subject TEXT NOT NULL,
    message TEXT NOT NULL,
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

function getFileSizeSafe(filePath: string): number {
  try {
    return fs.statSync(filePath).size;
  } catch {
    return 0;
  }
}

export function seedInitialData(): void {
  const catCount = (db.prepare('SELECT COUNT(*) as c FROM categories').get() as { c: number }).c;
  if (catCount === 0) {
    const insertCat = db.prepare(
      'INSERT INTO categories (id, name, slug, description, sort_order) VALUES (?, ?, ?, ?, ?)'
    );
    const categories = [
      ['cat-dokumenter', 'Dokumenter', 'dokumenter', 'Film pendek dokumenter, alam, dan lanskap Nusantara.', 1],
      ['cat-sinema', 'Sinematografi', 'sinematografi', 'Eksplorasi visual, drone aerial, dan grading warna.', 2],
      ['cat-teknologi', 'Teknologi', 'teknologi', 'Tutorial editing, kamera, studio, dan perangkat kreatif.', 3],
      ['cat-musik', 'Musik & Audio', 'musik-audio', 'Produksi musik, desain suara, dan sesi studio.', 4],
      ['cat-gaya-hidup', 'Gaya Hidup', 'gaya-hidup', 'Kuliner, kopi spesialti, perjalanan, dan budaya urban.', 5],
      ['cat-edukasi', 'Edukasi', 'edukasi', 'Wawasan mendalam, panduan praktis, dan materi belajar.', 6],
    ] as const;
    const tx = db.transaction(() => {
      for (const row of categories) insertCat.run(...row);
    });
    tx();
  }

  const settingCount = (db.prepare('SELECT COUNT(*) as c FROM site_settings').get() as { c: number }).c;
  if (settingCount === 0) {
    const insertSetting = db.prepare('INSERT OR IGNORE INTO site_settings (key, value) VALUES (?, ?)');
    const defaults: Array<[string, string]> = [
      ['site_name', 'VIDEYTOO'],
      ['site_tagline', 'Platform berbagi dan streaming video modern berbahasa Indonesia.'],
      ['adsense_publisher_id', process.env.VITE_ADSENSE_PUBLISHER_ID?.trim() || ''],
      ['adsense_approved', 'false'],
      ['adsense_enabled', 'false'],
      ['contact_email', 'halo@videytoo.id'],
      ['max_upload_mb', String(Number(process.env.MAX_UPLOAD_MB) || 500)],
      ['footer_text', 'VIDEYTOO. Seluruh hak cipta dilindungi.'],
    ];
    const tx = db.transaction(() => {
      for (const [k, v] of defaults) insertSetting.run(k, v);
    });
    tx();
  }

  const adCount = (db.prepare('SELECT COUNT(*) as c FROM advertisements').get() as { c: number }).c;
  if (adCount === 0) {
    const insertAd = db.prepare(
      'INSERT INTO advertisements (id, name, placement, ad_slot_id, format, is_active) VALUES (?, ?, ?, ?, ?, ?)'
    );
    const placements = [
      ['ad-home-banner', 'Banner Utama Beranda', 'home_banner', '', 'horizontal', 1],
      ['ad-home-infeed', 'Slot In-Feed Daftar Video', 'home_infeed', '', 'fluid', 1],
      ['ad-watch-below', 'Banner Bawah Pemutar Video', 'watch_below_player', '', 'horizontal', 1],
      ['ad-watch-sidebar', 'Slot Sidebar Pemutar Video', 'watch_sidebar', '', 'rectangle', 1],
      ['ad-trending-banner', 'Banner Halaman Trending', 'trending_banner', '', 'horizontal', 1],
    ] as const;
    const tx = db.transaction(() => {
      for (const row of placements) insertAd.run(...row);
    });
    tx();
  }

  // Only seed initial playable MP4 showcase files once on a brand-new database
  // so that if an admin deletes all videos, the true empty state is preserved.
  const seededFlag = db
    .prepare("SELECT value FROM site_settings WHERE key = '_initial_media_seeded'")
    .get() as { value: string } | undefined;

  if (!seededFlag) {
    const sampleReels = [
      {
        id: 'vid-jakarta-01',
        slug: 'jakarta-blue-hour-aerial',
        title: 'Jakarta Saat Blue Hour: Lanskap Ibu Kota dari Udara',
        description:
          'Rekaman udara sinematik kawasan pusat bisnis Jakarta pada transisi senja menuju malam. Menampilkan arsitektur menara kaca, jejak cahaya lalu lintas, dan atmosfer langit biru keunguan dengan format streaming adaptif HTML5.',
        category_id: 'cat-sinema',
        video_file: 'jakarta-blue-hour.mp4',
        thumb_file: 'jakarta-blue-hour.jpg',
        duration: 10,
        views: 1842,
        is_featured: 1,
        daysAgo: 1,
      },
      {
        id: 'vid-bromo-02',
        slug: 'fajar-kaldera-gunung-bromo',
        title: 'Menyambut Fajar di Kaldera Gunung Bromo',
        description:
          'Dokumentasi singkat lautan kabut pagi yang menyelimuti kaldera pasir vulkanik Gunung Bromo, Jawa Timur. Direkam menjelang matahari terbit dengan gradasi warna indigo dan violet alami.',
        category_id: 'cat-dokumenter',
        video_file: 'bromo-fajar.mp4',
        thumb_file: 'bromo-fajar.jpg',
        duration: 10,
        views: 2640,
        is_featured: 0,
        daysAgo: 2,
      },
      {
        id: 'vid-audio-03',
        slug: 'di-balik-desain-suara-film',
        title: 'Di Balik Layar Desain Suara & Scoring Film Modern',
        description:
          'Mengintip sesi produksi audio malam hari menggunakan synthesizer analog dan ruang akustik minimalis. Membahas bagaimana tekstur harmoni sederhana membangun ketegangan emosional pada sebuah adegan.',
        category_id: 'cat-musik',
        video_file: 'desain-suara-film.mp4',
        thumb_file: 'desain-suara-film.jpg',
        duration: 9,
        views: 985,
        is_featured: 0,
        daysAgo: 3,
      },
      {
        id: 'vid-grading-04',
        slug: 'alur-kerja-color-grading-studio',
        title: 'Alur Kerja Color Grading Minimalis untuk Konten 4K',
        description:
          'Panduan visual penataan meja editing, kalibrasi monitor ultrawide, dan pembacaan waveform agar warna video tetap konsisten di layar ponsel, tablet, hingga monitor desktop.',
        category_id: 'cat-teknologi',
        video_file: 'color-grading-studio.mp4',
        thumb_file: 'color-grading-studio.jpg',
        duration: 9,
        views: 1420,
        is_featured: 0,
        daysAgo: 4,
      },
      {
        id: 'vid-raja-05',
        slug: 'ekspedisi-aerial-raja-ampat',
        title: 'Ekspedisi Gugusan Karst Raja Ampat Papua Barat',
        description:
          'Potret dokumenter udara melintasi gugusan pulau karst hijau yang dikelilingi perairan biru safir Raja Ampat di bawah langit pagi berawan lembut.',
        category_id: 'cat-dokumenter',
        video_file: 'raja-ampat-aerial.mp4',
        thumb_file: 'raja-ampat-aerial.jpg',
        duration: 11,
        views: 3190,
        is_featured: 0,
        daysAgo: 5,
      },
      {
        id: 'vid-kopi-06',
        slug: 'ritual-kopi-seduh-manual',
        title: 'Ritual Kopi Seduh Manual di Roastery Urban',
        description:
          'Film pendek bergaya editorial tentang presisi ekstraksi pour-over pagi hari. Pencahayaan jendela alami menyoroti uap hangat, ritme tuangan, dan ketenangan ruang kedai kopi.',
        category_id: 'cat-gaya-hidup',
        video_file: 'kopi-seduh-manual.mp4',
        thumb_file: 'kopi-seduh-manual.jpg',
        duration: 10,
        views: 1128,
        is_featured: 0,
        daysAgo: 6,
      },
    ];

    const insertVideo = db.prepare(`
      INSERT OR IGNORE INTO videos (
        id, slug, title, description, category_id,
        video_path, video_url, thumbnail_path, thumbnail_url,
        duration_seconds, file_size_bytes, mime_type, view_count,
        is_featured, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'video/mp4', ?, ?, 'published', datetime('now', ?), datetime('now', ?))
    `);

    const insertView = db.prepare(`
      INSERT INTO video_views (id, video_id, viewer_hash, referrer, viewed_at)
      VALUES (?, ?, ?, 'direct', datetime('now', ?))
    `);

    const tx = db.transaction(() => {
      for (const reel of sampleReels) {
        const videoDiskPath = path.join(VIDEOS_DIR, reel.video_file);
        if (!fs.existsSync(videoDiskPath)) continue;
        const sizeBytes = getFileSizeSafe(videoDiskPath);
        const offset = `-${reel.daysAgo} days`;
        insertVideo.run(
          reel.id,
          reel.slug,
          reel.title,
          reel.description,
          reel.category_id,
          reel.video_file,
          `/media/videos/${reel.video_file}`,
          reel.thumb_file,
          `/media/thumbnails/${reel.thumb_file}`,
          reel.duration,
          sizeBytes,
          reel.views,
          reel.is_featured,
          offset,
          offset
        );
        // Seed proportional recent daily view records for the 7-day admin chart
        const sampleEvents = Math.max(4, Math.round(reel.views / 180));
        for (let i = 0; i < sampleEvents; i++) {
          const d = i % 7;
          insertView.run(
            crypto.randomUUID(),
            reel.id,
            `seed-${reel.id}-${i}`,
            `-${d} days`
          );
        }
      }
      db.prepare("INSERT OR REPLACE INTO site_settings (key, value) VALUES ('_initial_media_seeded', 'true')").run();
    });
    tx();
  }
}

export function getPublicSettings(): Record<string, string> {
  const rows = db
    .prepare("SELECT key, value FROM site_settings WHERE key NOT LIKE '\\_%' ESCAPE '\\'")
    .all() as Array<{ key: string; value: string }>;
  const result: Record<string, string> = {};
  for (const r of rows) {
    result[r.key] = r.value;
  }
  return result;
}
