import React, { useState } from 'react';
import { AlertCircle, AlertTriangle, Eye, EyeOff, Lock, RotateCcw, ShieldCheck } from 'lucide-react';
import { BrandLogo } from '../Navbar';
import { Link } from '../../lib/router';
import { loginAdmin, setupFirstAdmin } from '../../services/api';
import type { AuthStatus } from '../../types';

interface AdminAuthScreenProps {
  authStatus: AuthStatus;
  onAuthenticated: (email: string) => void;
  onRecheckStatus?: () => Promise<void>;
}

export function AdminAuthScreen({
  authStatus,
  onAuthenticated,
  onRecheckStatus,
}: AdminAuthScreenProps) {
  const isSetup = authStatus.needsSetup;
  const schemaMissing =
    authStatus.mode === 'supabase' && authStatus.supabaseSchemaReady === false;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [rechecking, setRechecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (isSetup) {
      if (password.length < 8) {
        setError('Kata sandi minimal 8 karakter.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Konfirmasi kata sandi tidak cocok.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const admin = isSetup
        ? await setupFirstAdmin(email.trim(), password)
        : await loginAdmin(email.trim(), password);
      onAuthenticated(admin.email);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Autentikasi gagal.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRecheck = async () => {
    if (!onRecheckStatus) return;
    setRechecking(true);
    try {
      await onRecheckStatus();
    } finally {
      setRechecking(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-[calc(100vh-140px)] max-w-md flex-col justify-center px-4 py-14">
      <div className="rounded-2xl border border-[#1e2233] bg-[#0b0d14] p-7 sm:p-8">
        <div className="flex items-center justify-between">
          <BrandLogo />
          <span className="text-xs text-slate-500">
            {authStatus.mode === 'supabase' ? 'Supabase Auth' : 'Khusus Admin'}
          </span>
        </div>

        <div className="mt-7">
          <h1 className="font-display text-2xl font-bold tracking-tight text-white">
            {isSetup ? 'Aktivasi Admin Pertama Kali' : 'Masuk Panel Admin'}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-400">
            {isSetup
              ? 'Belum ada akun admin yang terdaftar. Masukkan email admin yang terotorisasi dan buat kata sandi pertama Anda. Formulir ini otomatis terkunci setelah satu akun dibuat.'
              : 'Hanya administrator terotorisasi yang dapat mengunggah, menyunting, menghapus video, dan mengelola slot iklan.'}
          </p>
        </div>

        {schemaMissing && (
          <div className="mt-5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs leading-relaxed text-amber-100">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <div className="space-y-1.5">
                <p className="font-semibold text-white">
                  Database Supabase Belum Diinisialisasi
                </p>
                <p className="text-amber-200/90">
                  {authStatus.supabaseError ||
                    'Tabel database VIDEYTOO belum ditemukan di proyek Supabase Anda.'}
                </p>
                <p className="text-amber-200/80">
                  Buka <strong className="text-white">SQL Editor</strong> di dashboard Supabase lalu jalankan secara berurutan:{' '}
                  <code className="font-mono text-white">supabase/schema.sql</code>,{' '}
                  <code className="font-mono text-white">supabase/rls.sql</code>, dan{' '}
                  <code className="font-mono text-white">supabase/storage.sql</code>.
                </p>
                {onRecheckStatus && (
                  <button
                    type="button"
                    disabled={rechecking}
                    onClick={handleRecheck}
                    className="mt-1 inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-black/30 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-black/50 disabled:opacity-50"
                  >
                    <RotateCcw className={`h-3.5 w-3.5 ${rechecking ? 'animate-spin' : ''}`} />
                    <span>{rechecking ? 'Memeriksa...' : 'Periksa Koneksi Ulang'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {error && (
          <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3.5 text-xs text-rose-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="admin-email" className="block text-xs font-medium text-slate-300">
              Email Admin
            </label>
            <input
              id="admin-email"
              type="email"
              autoComplete="email"
              required
              disabled={schemaMissing}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@domain-anda.com"
              className="mt-1.5 w-full rounded-xl border border-[#24293d] bg-[#050508] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none disabled:opacity-50"
            />
          </div>

          <div>
            <label htmlFor="admin-password" className="block text-xs font-medium text-slate-300">
              Kata Sandi
            </label>
            <div className="relative mt-1.5">
              <input
                id="admin-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={isSetup ? 'new-password' : 'current-password'}
                required
                disabled={schemaMissing}
                minLength={isSetup ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isSetup ? 'Minimal 8 karakter' : 'Masukkan kata sandi'}
                className="w-full rounded-xl border border-[#24293d] bg-[#050508] py-2.5 pl-3.5 pr-10 text-sm text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none disabled:opacity-50"
              />
              <button
                type="button"
                onClick={() => setShowPassword((p) => !p)}
                aria-label={showPassword ? 'Sembunyikan sandi' : 'Tampilkan sandi'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-white"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {isSetup && (
            <div>
              <label htmlFor="admin-confirm" className="block text-xs font-medium text-slate-300">
                Ulangi Kata Sandi
              </label>
              <input
                id="admin-confirm"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                disabled={schemaMissing}
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Ketik ulang kata sandi"
                className="mt-1.5 w-full rounded-xl border border-[#24293d] bg-[#050508] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none disabled:opacity-50"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || schemaMissing}
            className="mt-2 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:from-violet-500 hover:to-blue-500 disabled:opacity-50 transition-colors"
          >
            {isSetup ? <ShieldCheck className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
            <span>
              {submitting
                ? 'Memproses...'
                : isSetup
                  ? 'Aktifkan & Masuk sebagai Admin'
                  : 'Masuk sebagai Admin'}
            </span>
          </button>
        </form>

        <div className="mt-6 border-t border-[#1e2233] pt-4 text-xs text-slate-500">
          {isSetup ? (
            <p>
              {authStatus.adminEmailRestricted
                ? 'Hanya email yang sesuai dengan konfigurasi ADMIN_EMAIL server yang dapat diaktifkan sebagai administrator pertama.'
                : 'Sistem hanya mengizinkan satu akun administrator pertama melalui formulir ini.'}
            </p>
          ) : authStatus.mode === 'supabase' ? (
            <p>
              Masuk menggunakan akun administrator yang telah diaktifkan di Supabase Authentication.{' '}
              <Link to="/" className="text-violet-400 hover:text-violet-300">
                Kembali ke Beranda
              </Link>
            </p>
          ) : (
            <p>
              Pengunjung biasa tidak perlu login untuk menonton video.{' '}
              <Link to="/" className="text-violet-400 hover:text-violet-300">
                Kembali ke Beranda
              </Link>
            </p>
          )}
        </div>
      </div>
    </main>
  );
}
