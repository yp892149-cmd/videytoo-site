import React, { useEffect, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { fetchSqlTemplate } from '../../services/api';

interface AdminGuidePanelProps {
  mode: 'supabase' | 'local';
  onNotify: (text: string, tone?: 'success' | 'error') => void;
}

type SqlTab = 'schema' | 'rls' | 'storage';

export function AdminGuidePanel({ mode, onNotify }: AdminGuidePanelProps) {
  const [activeTab, setActiveTab] = useState<SqlTab>('schema');
  const [sqlContent, setSqlContent] = useState('Memuat berkas SQL...');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    setSqlContent('Memuat berkas SQL...');
    fetchSqlTemplate(activeTab)
      .then((text) => {
        if (active) setSqlContent(text);
      })
      .catch(() => {
        if (active) {
          setSqlContent(`-- Buka berkas /supabase/${activeTab}.sql di source code proyek.`);
        }
      });
    return () => {
      active = false;
    };
  }, [activeTab]);

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(sqlContent);
      setCopied(true);
      onNotify(`Skrip supabase/${activeTab}.sql berhasil disalin.`);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotify('Gagal menyalin SQL.', 'error');
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-2xl font-bold tracking-tight text-white">
          Panduan Supabase, GitHub, Vercel &amp; Domain
        </h2>
        <p className="mt-1 text-sm text-slate-400">
          Mode backend aktif saat ini:{' '}
          <strong className="text-white">
            {mode === 'supabase'
              ? 'Supabase Cloud (PostgreSQL + Storage + Auth)'
              : 'Server Mandiri (Express + SQLite + Disk HTTP 206 Streaming)'}
          </strong>
          . Panduan lengkap juga tersimpan di <code className="font-mono text-xs text-slate-200">docs/PANDUAN_LENGKAP.md</code>.
        </p>
      </div>

      {/* Supabase SQL Inspector */}
      <section className="rounded-2xl border border-[#1e2233] bg-[#0b0d14] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1e2233] px-5 py-3.5">
          <div className="flex items-center gap-1.5">
            {([
              ['schema', '1. schema.sql'],
              ['rls', '2. rls.sql'],
              ['storage', '3. storage.sql'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`rounded-lg px-3 py-1.5 font-mono text-xs font-medium transition-colors whitespace-nowrap ${
                  activeTab === key
                    ? 'bg-violet-600 text-white'
                    : 'bg-[#121521] text-slate-300 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={handleCopySql}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#2d334a] bg-[#121521] px-3 py-1.5 text-xs font-semibold text-white hover:border-violet-500/70"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'Disalin' : 'Salin SQL'}</span>
          </button>
        </div>
        <pre className="max-h-80 overflow-auto bg-[#050508] p-5 font-mono text-xs leading-relaxed text-slate-300">
          <code>{sqlContent}</code>
        </pre>
      </section>

      {/* Step-by-step checklists */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-[#1e2233] bg-[#0b0d14] p-6 space-y-3">
          <h3 className="font-display text-base font-semibold text-white">
            01. Aktivasi Supabase Cloud
          </h3>
          <ol className="list-decimal space-y-2 pl-5 text-xs leading-relaxed text-slate-300">
            <li>Buat proyek baru di <span className="text-white">supabase.com</span>.</li>
            <li>Jalankan <code className="font-mono text-violet-300">schema.sql</code>, <code className="font-mono text-violet-300">rls.sql</code>, dan <code className="font-mono text-violet-300">storage.sql</code> secara berurutan di SQL Editor.</li>
            <li>Buat user admin di <span className="text-white">Authentication → Users → Add User</span>, lalu masukkan UUID-nya ke tabel <code className="font-mono text-violet-300">admin_profiles</code>.</li>
            <li>Nonaktifkan pendaftaran publik agar hanya admin yang bisa login.</li>
            <li>Isi <code className="font-mono text-slate-100">VITE_SUPABASE_URL</code> dan <code className="font-mono text-slate-100">VITE_SUPABASE_ANON_KEY</code> di environment variables (jangan pernah masukkan <code className="font-mono text-rose-300">service_role</code> key ke frontend).</li>
          </ol>
        </section>

        <section className="rounded-2xl border border-[#1e2233] bg-[#0b0d14] p-6 space-y-3">
          <h3 className="font-display text-base font-semibold text-white">
            02. Menghubungkan ke GitHub
          </h3>
          <pre className="overflow-x-auto rounded-xl bg-[#050508] p-4 font-mono text-[11px] leading-relaxed text-slate-300">
{`git init
git add .
git commit -m "Rilis awal VIDEYTOO"
git branch -M main
git remote add origin https://github.com/USERNAME/videytoo.git
git push -u origin main`}
          </pre>
          <p className="text-xs text-slate-400">
            Pastikan berkas <code className="font-mono text-slate-200">.env</code> dan database lokal tidak ikut di-commit.
          </p>
        </section>

        <section className="rounded-2xl border border-[#1e2233] bg-[#0b0d14] p-6 space-y-3">
          <h3 className="font-display text-base font-semibold text-white">
            03. Deploy ke Vercel
          </h3>
          <ol className="list-decimal space-y-2 pl-5 text-xs leading-relaxed text-slate-300">
            <li>Impor repository GitHub di <span className="text-white">vercel.com</span>.</li>
            <li>Framework otomatis terdeteksi sebagai <span className="text-white">Vite</span> (<code className="font-mono">npm run build</code>, output <code className="font-mono">dist</code>).</li>
            <li>Tambahkan <code className="font-mono">VITE_SUPABASE_URL</code> dan <code className="font-mono">VITE_SUPABASE_ANON_KEY</code> pada Environment Variables Vercel.</li>
            <li>Konfigurasi <code className="font-mono text-violet-300">vercel.json</code> sudah tersedia sehingga URL <code className="font-mono">/watch/ID-VIDEO</code> terbuka tanpa error 404.</li>
          </ol>
        </section>

        <section className="rounded-2xl border border-[#1e2233] bg-[#0b0d14] p-6 space-y-3">
          <h3 className="font-display text-base font-semibold text-white">
            04. Domain Sendiri &amp; Google AdSense
          </h3>
          <ul className="list-disc space-y-2 pl-5 text-xs leading-relaxed text-slate-300">
            <li>Di Vercel → <span className="text-white">Settings → Domains</span>, tambahkan domain Anda.</li>
            <li>Atur DNS: <code className="font-mono">A @ → 76.76.21.21</code> dan <code className="font-mono">CNAME www → cname.vercel-dns.com</code>.</li>
            <li>Perbarui <code className="font-mono">public/ads.txt</code> setelah akun Google AdSense disetujui, lalu aktifkan slot di menu <span className="text-white">Iklan &amp; AdSense</span>.</li>
          </ul>
        </section>
      </div>
    </div>
  );
}
