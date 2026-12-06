import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import {
  db,
  getPublicSettings,
  ROOT_DIR,
  seedInitialData,
  THUMBNAILS_DIR,
  VIDEOS_DIR,
} from './server/db.ts';
import {
  ALLOWED_IMAGE_MIMES,
  ALLOWED_VIDEO_MIMES,
  createRateLimiter,
  generateSessionToken,
  generateUniqueSlug,
  hashPassword,
  hashSessionToken,
  hashViewerIdentity,
  hasValidImageMagicBytes,
  hasValidVideoMagicBytes,
  isValidAdSensePublisherId,
  isValidAdSlotId,
  isValidEmail,
  resolveConfinedPath,
  safeCompareStrings,
  slugifyText,
  verifyPassword,
  verifyTokenSignature,
} from './server/security.ts';
import {
  getServerSupabaseConfig,
  getSupabaseAdminClient,
  inspectSupabaseAdminState,
  isMissingTableError,
} from './server/supabaseAdmin.ts';

seedInitialData();

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Trust reverse proxy headers for accurate client IP on Cloud Run / Vercel / Nginx
app.set('trust proxy', 1);

// Basic protective HTTP headers (compatible with iframe previews)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

app.use(express.json({ limit: '1mb' }));

// Rate limiters
const authLimiter = createRateLimiter(20, 10 * 60 * 1000);
const viewLimiter = createRateLimiter(120, 60 * 1000);
const contactLimiter = createRateLimiter(10, 15 * 60 * 1000);

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function hasEnvAdmin(): boolean {
  return Boolean(process.env.ADMIN_EMAIL?.trim() && process.env.ADMIN_PASSWORD?.trim());
}

function getDbAdminCount(): number {
  const row = db.prepare('SELECT COUNT(*) as c FROM admin_users').get() as { c: number };
  return row.c;
}

interface AuthedRequest extends Request {
  adminEmail?: string;
  sessionTokenHash?: string;
}

async function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Akses ditolak. Silakan login sebagai admin.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: 'Token sesi tidak valid. Silakan login kembali.' });
    return;
  }

  // 1. Check Supabase Admin JWT when Supabase is configured
  const supabaseAdmin = getSupabaseAdminClient();
  if (supabaseAdmin && token.split('.').length === 3) {
    try {
      const { data: userRes, error: userErr } = await supabaseAdmin.auth.getUser(token);
      if (!userErr && userRes?.user) {
        const { data: profile } = await supabaseAdmin
          .from('admin_profiles')
          .select('email, role')
          .eq('user_id', userRes.user.id)
          .maybeSingle();
        if (profile) {
          req.adminEmail = profile.email;
          next();
          return;
        }
        res.status(403).json({ error: 'Permintaan tidak memiliki izin administrator.' });
        return;
      }
    } catch {
      // Fall through to local token check
    }
  }

  // 2. Check local HMAC session token
  if (!verifyTokenSignature(token)) {
    res.status(401).json({ error: 'Sesi tidak valid. Silakan login kembali.' });
    return;
  }
  const tokenHash = hashSessionToken(token);
  const session = db
    .prepare(
      "SELECT admin_email, expires_at FROM admin_sessions WHERE token_hash = ? AND expires_at > datetime('now')"
    )
    .get(tokenHash) as { admin_email: string; expires_at: string } | undefined;

  if (!session) {
    res.status(401).json({ error: 'Sesi telah berakhir. Silakan login kembali.' });
    return;
  }
  req.adminEmail = session.admin_email;
  req.sessionTokenHash = tokenHash;
  next();
}

function isCallerAdmin(req: Request): boolean {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const token = authHeader.slice(7).trim();
  if (!token || !verifyTokenSignature(token)) return false;
  const tokenHash = hashSessionToken(token);
  const session = db
    .prepare("SELECT 1 as ok FROM admin_sessions WHERE token_hash = ? AND expires_at > datetime('now')")
    .get(tokenHash);
  return Boolean(session);
}

// Configure Multer disk storage (never store large video files in database!)
const maxUploadMb = Math.min(2048, Math.max(10, Number(process.env.MAX_UPLOAD_MB) || 500));

const diskStorage = multer.diskStorage({
  destination: (_req, file, cb) => {
    if (file.fieldname === 'video') {
      cb(null, VIDEOS_DIR);
    } else if (file.fieldname === 'thumbnail') {
      cb(null, THUMBNAILS_DIR);
    } else {
      cb(new Error('Field unggahan tidak dikenali.'), '');
    }
  },
  filename: (_req, file, cb) => {
    const map = file.fieldname === 'video' ? ALLOWED_VIDEO_MIMES : ALLOWED_IMAGE_MIMES;
    const ext = map[file.mimetype.toLowerCase()];
    if (!ext) {
      cb(new Error(`Format file tidak didukung: ${file.mimetype}`), '');
      return;
    }
    cb(null, `${crypto.randomUUID()}${ext}`);
  },
});

const uploadMiddleware = multer({
  storage: diskStorage,
  limits: {
    fileSize: maxUploadMb * 1024 * 1024,
    files: 2,
  },
  fileFilter: (_req, file, cb) => {
    const mime = file.mimetype.toLowerCase();
    if (file.fieldname === 'video') {
      if (mime in ALLOWED_VIDEO_MIMES) {
        cb(null, true);
      } else {
        cb(new Error('Format video harus MP4, WebM, OGG, MOV, atau MKV.'));
      }
      return;
    }
    if (file.fieldname === 'thumbnail') {
      if (mime in ALLOWED_IMAGE_MIMES) {
        cb(null, true);
      } else {
        cb(new Error('Format thumbnail harus JPG, PNG, atau WebP.'));
      }
      return;
    }
    cb(new Error('Field unggahan tidak valid.'));
  },
});

function safeUnlink(filePath: string | null | undefined): void {
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch {
    // Ignore cleanup errors
  }
}

// Helper to map raw SQLite video row with joined category fields
interface VideoRow {
  id: string;
  slug: string;
  title: string;
  description: string;
  category_id: string | null;
  category_name?: string | null;
  category_slug?: string | null;
  video_path: string;
  video_url: string;
  thumbnail_path: string;
  thumbnail_url: string;
  duration_seconds: number;
  file_size_bytes: number;
  mime_type: string;
  view_count: number;
  is_featured: number;
  status: 'published' | 'draft';
  created_at: string;
  updated_at: string;
}

function serializeVideo(row: VideoRow) {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    category_id: row.category_id,
    category: row.category_id
      ? {
          id: row.category_id,
          name: row.category_name || 'Umum',
          slug: row.category_slug || 'umum',
        }
      : null,
    video_path: row.video_path,
    video_url: row.video_url,
    thumbnail_path: row.thumbnail_path,
    thumbnail_url: row.thumbnail_url,
    duration_seconds: row.duration_seconds,
    file_size_bytes: row.file_size_bytes,
    mime_type: row.mime_type,
    view_count: row.view_count,
    is_featured: Boolean(row.is_featured),
    status: row.status,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

// =============================================================================
// MEDIA STREAMING ROUTES (HTTP 206 Partial Content Byte-Range Video Streaming)
// =============================================================================

const VIDEO_MIME_BY_EXT: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.ogv': 'video/ogg',
  '.mov': 'video/quicktime',
  '.mkv': 'video/x-matroska',
};

const IMAGE_MIME_BY_EXT: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

app.get('/media/videos/:filename', (req, res) => {
  const safePath = resolveConfinedPath(VIDEOS_DIR, req.params.filename);
  if (!safePath || !fs.existsSync(safePath)) {
    res.status(404).json({ error: 'File video tidak ditemukan.' });
    return;
  }

  const stat = fs.statSync(safePath);
  const fileSize = stat.size;
  const ext = path.extname(safePath).toLowerCase();
  const contentType = VIDEO_MIME_BY_EXT[ext] || 'video/mp4';
  const range = req.headers.range;

  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (!match) {
      res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
      return;
    }
    const start = match[1] ? Number.parseInt(match[1], 10) : 0;
    const end = match[2] ? Math.min(Number.parseInt(match[2], 10), fileSize - 1) : Math.min(start + 2 * 1024 * 1024 - 1, fileSize - 1);

    if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= fileSize) {
      res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
      return;
    }

    const chunkSize = end - start + 1;
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${fileSize}`,
      'Content-Length': chunkSize,
      'Content-Type': contentType,
    });
    const stream = fs.createReadStream(safePath, { start, end });
    stream.on('error', () => {
      if (!res.headersSent) res.status(500).end();
    });
    stream.pipe(res);
  } else {
    res.writeHead(200, {
      'Content-Length': fileSize,
      'Content-Type': contentType,
    });
    const stream = fs.createReadStream(safePath);
    stream.on('error', () => {
      if (!res.headersSent) res.status(500).end();
    });
    stream.pipe(res);
  }
});

app.get('/media/thumbnails/:filename', (req, res) => {
  const safePath = resolveConfinedPath(THUMBNAILS_DIR, req.params.filename);
  if (!safePath || !fs.existsSync(safePath)) {
    res.status(404).json({ error: 'Thumbnail tidak ditemukan.' });
    return;
  }
  const ext = path.extname(safePath).toLowerCase();
  const contentType = IMAGE_MIME_BY_EXT[ext] || 'image/jpeg';
  res.setHeader('Content-Type', contentType);
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  fs.createReadStream(safePath).pipe(res);
});

// =============================================================================
// AUTHENTICATION ROUTES (Admin Only - No Hardcoded Passwords)
// =============================================================================

app.get('/api/health', async (_req, res) => {
  const supaConfig = getServerSupabaseConfig();
  if (supaConfig.configured) {
    const state = await inspectSupabaseAdminState();
    res.json({
      ok: true,
      mode: 'supabase',
      supabaseConfigured: true,
      supabaseSchemaReady: state.schemaReady,
    });
    return;
  }
  res.json({ ok: true, mode: 'local-express-sqlite', supabaseConfigured: false });
});

app.get('/api/auth/status', async (req, res) => {
  const supaConfig = getServerSupabaseConfig();
  const hasFrontendSupaUrl = Boolean((process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim());
  const adminEmailRestricted = Boolean(process.env.ADMIN_EMAIL?.trim());

  if (supaConfig.configured) {
    const state = await inspectSupabaseAdminState();
    res.json({
      mode: 'supabase',
      needsSetup: state.schemaReady && state.adminCount === 0,
      envConfigured: adminEmailRestricted,
      adminEmailRestricted,
      supabaseConfigured: true,
      supabaseSchemaReady: state.schemaReady,
      supabaseError: state.connectionError || null,
      authenticated: false,
      admin: null,
    });
    return;
  }

  if (hasFrontendSupaUrl) {
    res.json({
      mode: 'supabase',
      needsSetup: false,
      envConfigured: adminEmailRestricted,
      adminEmailRestricted,
      supabaseConfigured: false,
      supabaseSchemaReady: false,
      supabaseError: 'Konfigurasi Supabase server (SUPABASE_SERVICE_ROLE_KEY) tidak ditemukan.',
      authenticated: false,
      admin: null,
    });
    return;
  }

  const envConfigured = hasEnvAdmin();
  const needsSetup = !envConfigured && getDbAdminCount() === 0;

  let authenticated = false;
  let email: string | null = null;
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token && verifyTokenSignature(token)) {
      const session = db
        .prepare(
          "SELECT admin_email FROM admin_sessions WHERE token_hash = ? AND expires_at > datetime('now')"
        )
        .get(hashSessionToken(token)) as { admin_email: string } | undefined;
      if (session) {
        authenticated = true;
        email = session.admin_email;
      }
    }
  }

  res.json({
    mode: 'local',
    needsSetup,
    envConfigured,
    adminEmailRestricted,
    authenticated,
    admin: authenticated && email ? { email, role: 'admin' } : null,
  });
});

let supabaseSetupInFlight = false;

// One-time atomic first-run admin setup (supports Supabase Auth + admin_profiles & local SQLite fallback)
app.post('/api/auth/setup', async (req, res) => {
  if (!authLimiter(getClientIp(req))) {
    res.status(429).json({ error: 'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.' });
    return;
  }

  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!isValidEmail(email)) {
    res.status(400).json({ error: 'Format email admin tidak valid.' });
    return;
  }
  if (password.length < 8 || password.length > 128) {
    res.status(400).json({ error: 'Kata sandi harus terdiri dari minimal 8 karakter.' });
    return;
  }

  const configuredAdminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase() || '';
  if (configuredAdminEmail && !safeCompareStrings(email, configuredAdminEmail)) {
    res.status(403).json({
      error: 'Email admin tidak sesuai dengan konfigurasi ADMIN_EMAIL yang diizinkan di server.',
    });
    return;
  }

  const supaConfig = getServerSupabaseConfig();
  const hasFrontendSupaUrl = Boolean((process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim());

  if (supaConfig.configured) {
    const supabaseAdmin = getSupabaseAdminClient();
    if (!supabaseAdmin) {
      res.status(500).json({ error: 'Konfigurasi Supabase tidak ditemukan di server.' });
      return;
    }

    if (supabaseSetupInFlight) {
      res.status(409).json({ error: 'Proses aktivasi admin sedang berlangsung. Coba beberapa detik lagi.' });
      return;
    }

    supabaseSetupInFlight = true;
    try {
      const state = await inspectSupabaseAdminState();
      if (!state.schemaReady) {
        res.status(503).json({
          error:
            state.connectionError ||
            'Tabel database Supabase belum dibuat. Jalankan supabase/schema.sql, rls.sql, dan storage.sql di SQL Editor Supabase terlebih dahulu.',
        });
        return;
      }

      if (state.adminCount > 0) {
        res.status(403).json({
          error: 'Akun administrator pertama sudah terdaftar dan aktivasi telah dikunci. Silakan masuk melalui form Login Admin.',
        });
        return;
      }

      const { data: createdAuth, error: createError } = await supabaseAdmin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { role: 'admin' },
      });

      if (createError || !createdAuth?.user) {
        const msg = (createError?.message || '').toLowerCase();
        if (msg.includes('already') || msg.includes('registered') || msg.includes('exists')) {
          res.status(409).json({
            error:
              'Email sudah terdaftar di Supabase Authentication. Gunakan halaman login atau daftarkan UID pengguna ke tabel public.admin_profiles.',
          });
          return;
        }
        if (msg.includes('invalid api key') || msg.includes('unauthorized') || msg.includes('jwt')) {
          res.status(500).json({
            error: 'Konfigurasi SUPABASE_SERVICE_ROLE_KEY tidak valid atau ditolak oleh Supabase.',
          });
          return;
        }
        res.status(400).json({
          error: createError?.message
            ? `Gagal membuat akun di Supabase Authentication: ${createError.message}`
            : 'Gagal membuat akun administrator di Supabase Authentication.',
        });
        return;
      }

      const { error: profileError } = await supabaseAdmin.from('admin_profiles').insert({
        user_id: createdAuth.user.id,
        email,
        role: 'admin',
      });

      if (profileError) {
        // Rollback auth user if profile registration failed
        await supabaseAdmin.auth.admin.deleteUser(createdAuth.user.id).catch(() => {});
        if (isMissingTableError(profileError)) {
          res.status(503).json({
            error: 'Tabel public.admin_profiles belum dibuat di Supabase.',
          });
          return;
        }
        if (profileError.code === '23505') {
          res.status(403).json({
            error: 'Akun administrator pertama sudah terdaftar dan aktivasi telah dikunci.',
          });
          return;
        }
        res.status(500).json({
          error: `Gagal menyimpan profil admin di database: ${profileError.message}`,
        });
        return;
      }

      res.status(201).json({
        mode: 'supabase',
        admin: { email, role: 'admin' },
      });
      return;
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? `Server mengalami kesalahan: ${err.message}` : 'Server mengalami kesalahan saat aktivasi admin.',
      });
      return;
    } finally {
      supabaseSetupInFlight = false;
    }
  }

  if (hasFrontendSupaUrl) {
    res.status(500).json({
      error: 'Konfigurasi Supabase server tidak ditemukan (periksa VITE_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY).',
    });
    return;
  }

  // Local SQLite mode fallback
  if (hasEnvAdmin()) {
    res.status(403).json({
      error: 'Akun admin sudah dikonfigurasi di environment variables server. Silakan langsung masuk melalui form Login Admin.',
    });
    return;
  }

  const passwordHash = hashPassword(password);
  const { token, tokenHash } = generateSessionToken();

  try {
    const claimTx = db.transaction(() => {
      const existingCount = (db.prepare('SELECT COUNT(*) as c FROM admin_users').get() as { c: number }).c;
      if (existingCount > 0) {
        throw new Error('ALREADY_CLAIMED');
      }
      db.prepare('INSERT INTO admin_users (id, email, password_hash, role) VALUES (?, ?, ?, ?)').run(
        crypto.randomUUID(),
        email,
        passwordHash,
        'admin'
      );
      db.prepare(
        "INSERT INTO admin_sessions (token_hash, admin_email, expires_at) VALUES (?, ?, datetime('now', '+24 hours'))"
      ).run(tokenHash, email);
    });
    claimTx();
  } catch (err) {
    if (err instanceof Error && err.message === 'ALREADY_CLAIMED') {
      res.status(403).json({ error: 'Akun admin sudah diaktifkan sebelumnya. Silakan login.' });
      return;
    }
    res.status(500).json({ error: 'Server mengalami kesalahan saat mengaktifkan akun admin.' });
    return;
  }

  res.status(201).json({
    mode: 'local',
    token,
    admin: { email, role: 'admin' },
  });
});

app.post('/api/auth/login', (req, res) => {
  if (!authLimiter(getClientIp(req))) {
    res.status(429).json({ error: 'Terlalu banyak percobaan login. Silakan tunggu sebentar.' });
    return;
  }
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!email || !password) {
    res.status(400).json({ error: 'Email dan kata sandi wajib diisi.' });
    return;
  }

  let valid = false;
  let matchedEmail = email;

  if (hasEnvAdmin()) {
    const envEmail = process.env.ADMIN_EMAIL!.trim().toLowerCase();
    const envPass = process.env.ADMIN_PASSWORD!;
    valid = safeCompareStrings(email, envEmail) && safeCompareStrings(password, envPass);
    matchedEmail = envEmail;
  } else {
    const row = db
      .prepare('SELECT email, password_hash FROM admin_users WHERE email = ?')
      .get(email) as { email: string; password_hash: string } | undefined;
    if (row) {
      valid = verifyPassword(password, row.password_hash);
      matchedEmail = row.email;
    }
  }

  if (!valid) {
    res.status(401).json({ error: 'Email atau kata sandi admin salah.' });
    return;
  }

  // Prune expired sessions and issue a fresh token
  db.prepare("DELETE FROM admin_sessions WHERE expires_at <= datetime('now')").run();
  const { token, tokenHash } = generateSessionToken();
  db.prepare(
    "INSERT INTO admin_sessions (token_hash, admin_email, expires_at) VALUES (?, ?, datetime('now', '+24 hours'))"
  ).run(tokenHash, matchedEmail);

  res.json({
    token,
    admin: { email: matchedEmail, role: 'admin' },
  });
});

app.post('/api/auth/logout', requireAdmin, (req: AuthedRequest, res) => {
  if (req.sessionTokenHash) {
    db.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').run(req.sessionTokenHash);
  }
  res.json({ ok: true });
});

// =============================================================================
// PUBLIC BOOTSTRAP, CATEGORIES & SQL DOCS
// =============================================================================

app.get('/api/bootstrap', (_req, res) => {
  const categories = db
    .prepare(
      `SELECT c.id, c.name, c.slug, c.description, c.sort_order,
              (SELECT COUNT(*) FROM videos v WHERE v.category_id = c.id AND v.status = 'published') as video_count
       FROM categories c
       ORDER BY c.sort_order ASC, c.name ASC`
    )
    .all();

  const ads = db
    .prepare(
      'SELECT id, name, placement, ad_slot_id, format, is_active, updated_at FROM advertisements ORDER BY id ASC'
    )
    .all()
    .map((row: unknown) => {
      const r = row as {
        id: string;
        name: string;
        placement: string;
        ad_slot_id: string;
        format: string;
        is_active: number;
        updated_at: string;
      };
      return { ...r, is_active: Boolean(r.is_active) };
    });

  res.json({
    settings: getPublicSettings(),
    categories,
    advertisements: ads,
    maxUploadMb,
  });
});

app.get('/api/categories', (_req, res) => {
  const categories = db
    .prepare(
      `SELECT c.id, c.name, c.slug, c.description, c.sort_order,
              (SELECT COUNT(*) FROM videos v WHERE v.category_id = c.id AND v.status = 'published') as video_count
       FROM categories c
       ORDER BY c.sort_order ASC, c.name ASC`
    )
    .all();
  res.json({ categories });
});

app.post('/api/categories', requireAdmin, (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const description = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 240) : '';
  if (name.length < 2 || name.length > 48) {
    res.status(400).json({ error: 'Nama kategori harus 2 hingga 48 karakter.' });
    return;
  }
  const slug = slugifyText(name);
  const id = `cat-${crypto.randomBytes(4).toString('hex')}`;
  try {
    const maxOrder = (
      db.prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM categories').get() as { m: number }
    ).m;
    db.prepare(
      'INSERT INTO categories (id, name, slug, description, sort_order) VALUES (?, ?, ?, ?, ?)'
    ).run(id, name, slug, description, maxOrder + 1);
    const created = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
    res.status(201).json({ category: created });
  } catch {
    res.status(409).json({ error: 'Kategori dengan nama tersebut sudah ada.' });
  }
});

app.delete('/api/categories/:id', requireAdmin, (req, res) => {
  const info = db.prepare('DELETE FROM categories WHERE id = ?').run(req.params.id);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Kategori tidak ditemukan.' });
    return;
  }
  res.json({ ok: true });
});

// =============================================================================
// VIDEOS CRUD & STREAMING METADATA
// =============================================================================

app.get('/api/videos', (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
  const sort = typeof req.query.sort === 'string' ? req.query.sort.trim() : 'latest';
  const featured = req.query.featured === 'true';
  const includeDrafts = req.query.includeDrafts === 'true' && isCallerAdmin(req);
  const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : '';
  const limitRaw = Number.parseInt(String(req.query.limit || '50'), 10);
  const limit = Number.isFinite(limitRaw) ? Math.min(100, Math.max(1, limitRaw)) : 50;

  const where: string[] = [];
  const params: Array<string | number> = [];

  if (includeDrafts) {
    if (statusFilter === 'published' || statusFilter === 'draft') {
      where.push('v.status = ?');
      params.push(statusFilter);
    }
  } else {
    where.push("v.status = 'published'");
  }

  if (featured) {
    where.push('v.is_featured = 1');
  }

  if (category && category !== 'all') {
    where.push('(c.slug = ? OR v.category_id = ?)');
    params.push(category, category);
  }

  if (q) {
    const like = `%${q.replace(/[%_\\]/g, '\\$&')}%`;
    where.push(
      "(v.title LIKE ? ESCAPE '\\' OR v.description LIKE ? ESCAPE '\\' OR COALESCE(c.name, '') LIKE ? ESCAPE '\\')"
    );
    params.push(like, like, like);
  }

  let orderBy = 'v.created_at DESC';
  if (sort === 'popular' || sort === 'trending') {
    orderBy = 'v.view_count DESC, v.created_at DESC';
  } else if (sort === 'oldest') {
    orderBy = 'v.created_at ASC';
  } else if (sort === 'duration') {
    orderBy = 'v.duration_seconds DESC, v.created_at DESC';
  } else if (sort === 'title') {
    orderBy = 'v.title COLLATE NOCASE ASC';
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const sql = `
    SELECT v.*, c.name as category_name, c.slug as category_slug
    FROM videos v
    LEFT JOIN categories c ON v.category_id = c.id
    ${whereSql}
    ORDER BY ${orderBy}
    LIMIT ?
  `;
  const rows = db.prepare(sql).all(...params, limit) as VideoRow[];
  res.json({ videos: rows.map(serializeVideo) });
});

app.get('/api/videos/:idOrSlug', (req, res) => {
  const key = req.params.idOrSlug.trim();
  const row = db
    .prepare(
      `SELECT v.*, c.name as category_name, c.slug as category_slug
       FROM videos v
       LEFT JOIN categories c ON v.category_id = c.id
       WHERE v.slug = ? OR v.id = ?
       LIMIT 1`
    )
    .get(key, key) as VideoRow | undefined;

  if (!row) {
    res.status(404).json({ error: 'Video tidak ditemukan atau telah dihapus.' });
    return;
  }
  if (row.status !== 'published' && !isCallerAdmin(req)) {
    res.status(404).json({ error: 'Video tidak tersedia untuk publik.' });
    return;
  }

  // Fetch recommended videos (prioritize same category, then popular)
  const recs = db
    .prepare(
      `SELECT v.*, c.name as category_name, c.slug as category_slug
       FROM videos v
       LEFT JOIN categories c ON v.category_id = c.id
       WHERE v.status = 'published' AND v.id != ?
       ORDER BY (CASE WHEN v.category_id = ? THEN 1 ELSE 0 END) DESC, v.view_count DESC, v.created_at DESC
       LIMIT 8`
    )
    .all(row.id, row.category_id || '') as VideoRow[];

  res.json({
    video: serializeVideo(row),
    recommendations: recs.map(serializeVideo),
  });
});

// Track a real video view (deduplicated per viewer hash per day to prevent artificial inflation)
app.post('/api/videos/:idOrSlug/view', (req, res) => {
  const ip = getClientIp(req);
  if (!viewLimiter(ip)) {
    res.status(429).json({ error: 'Terlalu banyak permintaan.' });
    return;
  }
  const key = req.params.idOrSlug.trim();
  const video = db
    .prepare("SELECT id, view_count FROM videos WHERE (id = ? OR slug = ?) AND status = 'published'")
    .get(key, key) as { id: string; view_count: number } | undefined;

  if (!video) {
    res.status(404).json({ error: 'Video tidak ditemukan.' });
    return;
  }

  const ua = String(req.headers['user-agent'] || '').slice(0, 160);
  const dayKey = new Date().toISOString().slice(0, 10);
  const viewerHash = hashViewerIdentity(ip, ua, dayKey);
  const referrer = typeof req.body?.referrer === 'string' ? req.body.referrer.slice(0, 240) : '';

  const recent = db
    .prepare(
      "SELECT 1 FROM video_views WHERE video_id = ? AND viewer_hash = ? AND viewed_at >= datetime('now', '-6 hours') LIMIT 1"
    )
    .get(video.id, viewerHash);

  if (!recent) {
    const tx = db.transaction(() => {
      db.prepare(
        'INSERT INTO video_views (id, video_id, viewer_hash, referrer) VALUES (?, ?, ?, ?)'
      ).run(crypto.randomUUID(), video.id, viewerHash, referrer);
      db.prepare('UPDATE videos SET view_count = view_count + 1 WHERE id = ?').run(video.id);
    });
    tx();
    res.json({ counted: true, view_count: video.view_count + 1 });
  } else {
    res.json({ counted: false, view_count: video.view_count });
  }
});

// Upload a new video (Admin only, multipart form-data)
app.post(
  '/api/videos',
  requireAdmin,
  (req, res, next) => {
    uploadMiddleware.fields([
      { name: 'video', maxCount: 1 },
      { name: 'thumbnail', maxCount: 1 },
    ])(req, res, (err) => {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          res.status(413).json({
            error: `Ukuran file melebihi batas maksimal ${maxUploadMb} MB.`,
          });
          return;
        }
        res.status(400).json({ error: `Kesalahan unggahan: ${err.message}` });
        return;
      }
      if (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Unggahan gagal.' });
        return;
      }
      next();
    });
  },
  (req, res) => {
    const files = req.files as Record<string, Express.Multer.File[]> | undefined;
    const videoFile = files?.video?.[0];
    const thumbFile = files?.thumbnail?.[0];

    const cleanup = () => {
      safeUnlink(videoFile?.path);
      safeUnlink(thumbFile?.path);
    };

    if (!videoFile) {
      cleanup();
      res.status(400).json({ error: 'File video wajib diunggah.' });
      return;
    }

    if (!hasValidVideoMagicBytes(videoFile.path)) {
      cleanup();
      res.status(400).json({
        error: 'Isi file tidak cocok dengan format video yang valid (MP4/WebM/OGG/MOV/MKV).',
      });
      return;
    }

    if (thumbFile) {
      if (thumbFile.size > 10 * 1024 * 1024) {
        cleanup();
        res.status(413).json({ error: 'Ukuran thumbnail maksimal 10 MB.' });
        return;
      }
      if (!hasValidImageMagicBytes(thumbFile.path)) {
        cleanup();
        res.status(400).json({ error: 'Isi file thumbnail tidak valid (harus JPG, PNG, atau WebP).' });
        return;
      }
    }

    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 5000) : '';
    const categoryIdRaw = typeof req.body?.category_id === 'string' ? req.body.category_id.trim() : '';
    const durationRaw = Number.parseInt(String(req.body?.duration_seconds || '0'), 10);
    const durationSeconds = Number.isFinite(durationRaw) && durationRaw >= 0 ? Math.min(86400, durationRaw) : 0;
    const isFeatured = req.body?.is_featured === 'true' || req.body?.is_featured === '1';
    const status = req.body?.status === 'draft' ? 'draft' : 'published';

    if (title.length < 3 || title.length > 160) {
      cleanup();
      res.status(400).json({ error: 'Judul video harus antara 3 hingga 160 karakter.' });
      return;
    }

    let validCategoryId: string | null = null;
    if (categoryIdRaw) {
      const cat = db.prepare('SELECT id FROM categories WHERE id = ?').get(categoryIdRaw) as
        | { id: string }
        | undefined;
      if (cat) validCategoryId = cat.id;
    }

    const id = crypto.randomUUID();
    const slug = generateUniqueSlug(title);
    const videoFilename = path.basename(videoFile.filename);
    const thumbFilename = thumbFile ? path.basename(thumbFile.filename) : '';

    const tx = db.transaction(() => {
      if (isFeatured) {
        db.prepare('UPDATE videos SET is_featured = 0 WHERE is_featured = 1').run();
      }
      db.prepare(`
        INSERT INTO videos (
          id, slug, title, description, category_id,
          video_path, video_url, thumbnail_path, thumbnail_url,
          duration_seconds, file_size_bytes, mime_type, view_count,
          is_featured, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, datetime('now'), datetime('now'))
      `).run(
        id,
        slug,
        title,
        description,
        validCategoryId,
        videoFilename,
        `/media/videos/${videoFilename}`,
        thumbFilename,
        thumbFilename ? `/media/thumbnails/${thumbFilename}` : '',
        durationSeconds,
        videoFile.size,
        videoFile.mimetype.toLowerCase(),
        isFeatured ? 1 : 0,
        status
      );
    });
    tx();

    const created = db
      .prepare(
        `SELECT v.*, c.name as category_name, c.slug as category_slug
         FROM videos v LEFT JOIN categories c ON v.category_id = c.id
         WHERE v.id = ?`
      )
      .get(id) as VideoRow;

    res.status(201).json({ video: serializeVideo(created) });
  }
);

// Edit video metadata & optional thumbnail replacement (Admin only)
app.patch(
  '/api/videos/:id',
  requireAdmin,
  (req, res, next) => {
    const contentType = req.headers['content-type'] || '';
    if (contentType.includes('multipart/form-data')) {
      uploadMiddleware.single('thumbnail')(req, res, (err) => {
        if (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal mengunggah thumbnail.' });
          return;
        }
        next();
      });
    } else {
      next();
    }
  },
  (req, res) => {
    const existing = db.prepare('SELECT * FROM videos WHERE id = ?').get(req.params.id) as
      | VideoRow
      | undefined;

    if (!existing) {
      safeUnlink(req.file?.path);
      res.status(404).json({ error: 'Video tidak ditemukan.' });
      return;
    }

    const thumbFile = req.file;
    if (thumbFile) {
      if (thumbFile.size > 10 * 1024 * 1024 || !hasValidImageMagicBytes(thumbFile.path)) {
        safeUnlink(thumbFile.path);
        res.status(400).json({ error: 'Thumbnail tidak valid atau melebihi 10 MB.' });
        return;
      }
    }

    const title =
      typeof req.body?.title === 'string' ? req.body.title.trim() : existing.title;
    const description =
      typeof req.body?.description === 'string'
        ? req.body.description.trim().slice(0, 5000)
        : existing.description;

    if (title.length < 3 || title.length > 160) {
      safeUnlink(thumbFile?.path);
      res.status(400).json({ error: 'Judul video harus antara 3 hingga 160 karakter.' });
      return;
    }

    let categoryId = existing.category_id;
    if (req.body?.category_id !== undefined) {
      const cid = String(req.body.category_id || '').trim();
      if (!cid) {
        categoryId = null;
      } else {
        const cat = db.prepare('SELECT id FROM categories WHERE id = ?').get(cid) as
          | { id: string }
          | undefined;
        categoryId = cat ? cat.id : existing.category_id;
      }
    }

    let status = existing.status;
    if (req.body?.status === 'published' || req.body?.status === 'draft') {
      status = req.body.status;
    }

    let isFeatured = existing.is_featured;
    if (req.body?.is_featured !== undefined) {
      isFeatured =
        req.body.is_featured === true ||
        req.body.is_featured === 'true' ||
        req.body.is_featured === '1'
          ? 1
          : 0;
    }

    const newThumbFilename = thumbFile ? path.basename(thumbFile.filename) : existing.thumbnail_path;
    const newThumbUrl = thumbFile
      ? `/media/thumbnails/${newThumbFilename}`
      : existing.thumbnail_url;

    const tx = db.transaction(() => {
      if (isFeatured === 1) {
        db.prepare('UPDATE videos SET is_featured = 0 WHERE id != ?').run(existing.id);
      }
      db.prepare(`
        UPDATE videos
        SET title = ?, description = ?, category_id = ?,
            thumbnail_path = ?, thumbnail_url = ?,
            is_featured = ?, status = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(title, description, categoryId, newThumbFilename, newThumbUrl, isFeatured, status, existing.id);
    });
    tx();

    // Remove previous thumbnail file if replaced
    if (thumbFile && existing.thumbnail_path && existing.thumbnail_path !== newThumbFilename) {
      safeUnlink(resolveConfinedPath(THUMBNAILS_DIR, existing.thumbnail_path));
    }

    const updated = db
      .prepare(
        `SELECT v.*, c.name as category_name, c.slug as category_slug
         FROM videos v LEFT JOIN categories c ON v.category_id = c.id
         WHERE v.id = ?`
      )
      .get(existing.id) as VideoRow;

    res.json({ video: serializeVideo(updated) });
  }
);

// Delete video and clean up stored binary files (Admin only)
app.delete('/api/videos/:id', requireAdmin, (req, res) => {
  const existing = db.prepare('SELECT id, video_path, thumbnail_path FROM videos WHERE id = ?').get(
    req.params.id
  ) as { id: string; video_path: string; thumbnail_path: string } | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Video tidak ditemukan.' });
    return;
  }

  db.prepare('DELETE FROM videos WHERE id = ?').run(existing.id);

  if (existing.video_path) {
    safeUnlink(resolveConfinedPath(VIDEOS_DIR, existing.video_path));
  }
  if (existing.thumbnail_path) {
    safeUnlink(resolveConfinedPath(THUMBNAILS_DIR, existing.thumbnail_path));
  }

  res.json({ ok: true });
});

// =============================================================================
// ADVERTISEMENTS & SITE SETTINGS (Google AdSense Configuration)
// =============================================================================

app.get('/api/ads', (_req, res) => {
  const ads = db
    .prepare('SELECT id, name, placement, ad_slot_id, format, is_active, updated_at FROM advertisements ORDER BY id ASC')
    .all()
    .map((row: unknown) => {
      const r = row as {
        id: string;
        name: string;
        placement: string;
        ad_slot_id: string;
        format: string;
        is_active: number;
        updated_at: string;
      };
      return { ...r, is_active: Boolean(r.is_active) };
    });
  res.json({ advertisements: ads });
});

app.patch('/api/ads/:id', requireAdmin, (req, res) => {
  const existing = db.prepare('SELECT * FROM advertisements WHERE id = ?').get(req.params.id) as
    | { id: string; name: string; ad_slot_id: string; format: string; is_active: number }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Slot iklan tidak ditemukan.' });
    return;
  }

  const adSlotId =
    typeof req.body?.ad_slot_id === 'string' ? req.body.ad_slot_id.trim() : existing.ad_slot_id;
  if (!isValidAdSlotId(adSlotId)) {
    res.status(400).json({ error: 'Ad Slot ID harus berupa angka 6–16 digit (atau kosong).' });
    return;
  }

  const allowedFormats = ['auto', 'horizontal', 'rectangle', 'fluid'];
  const format =
    typeof req.body?.format === 'string' && allowedFormats.includes(req.body.format)
      ? req.body.format
      : existing.format;

  const isActive =
    req.body?.is_active !== undefined ? (req.body.is_active ? 1 : 0) : existing.is_active;

  db.prepare(
    "UPDATE advertisements SET ad_slot_id = ?, format = ?, is_active = ?, updated_at = datetime('now') WHERE id = ?"
  ).run(adSlotId, format, isActive, existing.id);

  const updated = db.prepare('SELECT * FROM advertisements WHERE id = ?').get(existing.id) as {
    id: string;
    name: string;
    placement: string;
    ad_slot_id: string;
    format: string;
    is_active: number;
    updated_at: string;
  };
  res.json({ advertisement: { ...updated, is_active: Boolean(updated.is_active) } });
});

app.get('/api/settings', (_req, res) => {
  res.json({ settings: getPublicSettings() });
});

app.patch('/api/settings', requireAdmin, (req, res) => {
  const body = req.body as Record<string, unknown>;
  const allowedKeys = new Set([
    'site_name',
    'site_tagline',
    'adsense_publisher_id',
    'adsense_approved',
    'adsense_enabled',
    'contact_email',
    'footer_text',
  ]);

  if (typeof body.adsense_publisher_id === 'string') {
    if (!isValidAdSensePublisherId(body.adsense_publisher_id)) {
      res.status(400).json({
        error: 'Publisher ID Google AdSense tidak valid. Gunakan format ca-pub-1234567890123456.',
      });
      return;
    }
  }

  if (typeof body.contact_email === 'string' && body.contact_email.trim() && !isValidEmail(body.contact_email.trim())) {
    res.status(400).json({ error: 'Format email kontak tidak valid.' });
    return;
  }

  const upsert = db.prepare(
    "INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, datetime('now')) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')"
  );

  const tx = db.transaction(() => {
    for (const [k, v] of Object.entries(body)) {
      if (!allowedKeys.has(k)) continue;
      if (k === 'adsense_approved' || k === 'adsense_enabled') {
        upsert.run(k, v === true || v === 'true' ? 'true' : 'false');
      } else if (typeof v === 'string') {
        upsert.run(k, v.trim().slice(0, 300));
      }
    }
  });
  tx();

  res.json({ settings: getPublicSettings() });
});

// =============================================================================
// ADMIN DASHBOARD STATISTICS & SQL TEMPLATE ACCESS
// =============================================================================

app.get('/api/stats', requireAdmin, (_req, res) => {
  const totals = db
    .prepare(
      `SELECT
        COUNT(*) as total_videos,
        COALESCE(SUM(CASE WHEN status = 'published' THEN 1 ELSE 0 END), 0) as published_videos,
        COALESCE(SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END), 0) as draft_videos,
        COALESCE(SUM(view_count), 0) as total_views,
        COALESCE(SUM(file_size_bytes), 0) as total_storage_bytes
      FROM videos`
    )
    .get() as {
    total_videos: number;
    published_videos: number;
    draft_videos: number;
    total_views: number;
    total_storage_bytes: number;
  };

  const unreadMessages = (
    db.prepare('SELECT COUNT(*) as c FROM contact_messages WHERE is_read = 0').get() as { c: number }
  ).c;

  const dailyViews = db
    .prepare(
      `SELECT date(viewed_at) as day, COUNT(*) as count
       FROM video_views
       WHERE viewed_at >= datetime('now', '-6 days', 'start of day')
       GROUP BY date(viewed_at)
       ORDER BY day ASC`
    )
    .all() as Array<{ day: string; count: number }>;

  // Fill in all 7 consecutive days
  const dailyMap = new Map(dailyViews.map((d) => [d.day, d.count]));
  const last7Days: Array<{ day: string; count: number }> = [];
  for (let i = 6; i >= 0; i--) {
    const dt = new Date();
    dt.setUTCDate(dt.getUTCDate() - i);
    const key = dt.toISOString().slice(0, 10);
    last7Days.push({ day: key, count: dailyMap.get(key) || 0 });
  }

  const topVideos = (
    db
      .prepare(
        `SELECT v.*, c.name as category_name, c.slug as category_slug
         FROM videos v LEFT JOIN categories c ON v.category_id = c.id
         ORDER BY v.view_count DESC LIMIT 5`
      )
      .all() as VideoRow[]
  ).map(serializeVideo);

  const categoryBreakdown = db
    .prepare(
      `SELECT c.name, COUNT(v.id) as video_count, COALESCE(SUM(v.view_count), 0) as total_views
       FROM categories c
       LEFT JOIN videos v ON v.category_id = c.id
       GROUP BY c.id
       ORDER BY total_views DESC, video_count DESC`
    )
    .all();

  res.json({
    totals: {
      ...totals,
      unread_messages: unreadMessages,
    },
    last7Days,
    topVideos,
    categoryBreakdown,
  });
});

// Serve read-only Supabase SQL setup files inside Admin Guide
app.get('/api/admin/sql/:file', requireAdmin, (req, res) => {
  const allowed: Record<string, string> = {
    schema: 'schema.sql',
    rls: 'rls.sql',
    storage: 'storage.sql',
  };
  const filename = allowed[req.params.file];
  if (!filename) {
    res.status(404).json({ error: 'Berkas SQL tidak ditemukan.' });
    return;
  }
  const filePath = resolveConfinedPath(path.join(ROOT_DIR, 'supabase'), filename);
  if (!filePath || !fs.existsSync(filePath)) {
    res.status(404).json({ error: 'Berkas SQL belum tersedia.' });
    return;
  }
  res.json({ filename, content: fs.readFileSync(filePath, 'utf8') });
});

// =============================================================================
// CONTACT MESSAGES (Public submit, Admin read/delete)
// =============================================================================

app.post('/api/contact', (req, res) => {
  if (!contactLimiter(getClientIp(req))) {
    res.status(429).json({ error: 'Terlalu banyak pesan dikirim. Coba lagi nanti.' });
    return;
  }
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : '';
  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';

  if (name.length < 2 || name.length > 100) {
    res.status(400).json({ error: 'Nama harus antara 2 hingga 100 karakter.' });
    return;
  }
  if (!isValidEmail(email)) {
    res.status(400).json({ error: 'Format email tidak valid.' });
    return;
  }
  if (subject.length < 3 || subject.length > 160) {
    res.status(400).json({ error: 'Subjek pesan minimal 3 karakter.' });
    return;
  }
  if (message.length < 10 || message.length > 3000) {
    res.status(400).json({ error: 'Isi pesan minimal 10 karakter.' });
    return;
  }

  db.prepare(
    'INSERT INTO contact_messages (id, name, email, subject, message) VALUES (?, ?, ?, ?, ?)'
  ).run(crypto.randomUUID(), name, email, subject, message);

  res.status(201).json({ ok: true, message: 'Pesan Anda berhasil dikirim. Terima kasih telah menghubungi VIDEYTOO.' });
});

app.get('/api/admin/messages', requireAdmin, (_req, res) => {
  const messages = db
    .prepare('SELECT id, name, email, subject, message, is_read, created_at FROM contact_messages ORDER BY created_at DESC LIMIT 100')
    .all()
    .map((m: unknown) => {
      const r = m as {
        id: string;
        name: string;
        email: string;
        subject: string;
        message: string;
        is_read: number;
        created_at: string;
      };
      return { ...r, is_read: Boolean(r.is_read) };
    });
  res.json({ messages });
});

app.patch('/api/admin/messages/:id/read', requireAdmin, (req, res) => {
  db.prepare('UPDATE contact_messages SET is_read = 1 WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

app.delete('/api/admin/messages/:id', requireAdmin, (req, res) => {
  db.prepare('DELETE FROM contact_messages WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// Unknown API route handler
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
});

// =============================================================================
// VITE DEV MIDDLEWARE / PRODUCTION STATIC SPA SERVING
// =============================================================================

async function startServer() {
  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(ROOT_DIR, 'dist');
    app.use(express.static(distDir, { maxAge: '1d' }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VIDEYTOO server running at http://0.0.0.0:${PORT} (${IS_PROD ? 'production' : 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start VIDEYTOO server:', err);
  process.exit(1);
});
