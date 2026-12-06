import React, { useEffect, useState } from 'react';
import { CheckCircle2, Send } from 'lucide-react';
import { submitContactMessage } from '../services/api';
import type { SiteSettings } from '../types';

export function AboutPage() {
  useEffect(() => {
    document.title = 'Tentang Kami — VIDEYTOO';
  }, []);

  return (
    <main className="mx-auto max-w-3xl px-4 pt-12 sm:px-6">
      <p className="text-xs font-medium text-violet-400">Tentang VIDEYTOO</p>
      <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
        Platform berbagi dan streaming video modern untuk semua perangkat
      </h1>
      <p className="mt-5 text-base leading-relaxed text-slate-300">
        VIDEYTOO dirancang sebagai rumah distribusi video yang cepat, bersih, dan nyaman ditonton di ponsel Android, iPhone, tablet, maupun komputer desktop. Setiap video dikurasi dan dipublikasikan oleh pengelola agar kualitas tayangan, kecepatan muat, dan pengalaman menonton tetap terjaga.
      </p>

      <div className="mt-10 grid grid-cols-1 gap-8 border-t border-[#1e2233] pt-10 sm:grid-cols-2">
        <div>
          <h2 className="font-display text-lg font-semibold text-white">
            01. Tonton Tanpa Login
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-400">
            Pengunjung dapat langsung menonton seluruh video publik, mencari topik tertentu, dan membagikan tautan unik melalui WhatsApp, Facebook, atau Telegram tanpa harus membuat akun.
          </p>
        </div>
        <div>
          <h2 className="font-display text-lg font-semibold text-white">
            02. Streaming Adaptif &amp; Ringan
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-400">
            Video disajikan menggunakan penyimpanan objek terpisah (cloud storage / disk streaming) dengan dukungan byte-range HTTP 206 sehingga pemutaran dan pencarian durasi berjalan mulus.
          </p>
        </div>
        <div>
          <h2 className="font-display text-lg font-semibold text-white">
            03. Tautan Berbagi Instan
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-400">
            Setiap video memiliki URL permanen berbentuk <code className="font-mono text-xs text-slate-200">/watch/ID-VIDEO</code> yang siap dibuka oleh siapa saja di lintas perangkat.
          </p>
        </div>
        <div>
          <h2 className="font-display text-lg font-semibold text-white">
            04. Pengelolaan Terkendali
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-400">
            Hanya admin terotorisasi yang dapat mengunggah, menyunting, menghapus konten, memantau statistik penayangan, dan mengatur integrasi monetisasi Google AdSense.
          </p>
        </div>
      </div>
    </main>
  );
}

export function PrivacyPage({ settings }: { settings: SiteSettings }) {
  useEffect(() => {
    document.title = 'Kebijakan Privasi — VIDEYTOO';
  }, []);

  return (
    <main className="mx-auto max-w-3xl px-4 pt-12 sm:px-6">
      <p className="text-xs font-medium text-violet-400">Legal &amp; Privasi</p>
      <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
        Kebijakan Privasi
      </h1>
      <p className="mt-2 text-xs text-slate-500">Terakhir diperbarui: Desember 2026</p>

      <div className="mt-8 space-y-8 border-t border-[#1e2233] pt-8 text-sm leading-relaxed text-slate-300">
        <section>
          <h2 className="font-display text-lg font-semibold text-white">
            1. Informasi yang Kami Kumpulkan
          </h2>
          <p className="mt-2 text-slate-400">
            Pengunjung dapat menjelajahi dan menonton video di VIDEYTOO tanpa mendaftar akun. Untuk keperluan penghitungan jumlah penayangan yang akurat dan pencegahan spam, sistem mencatat nilai hash anonim harian (tidak menyimpan alamat IP mentah secara permanen bersama identitas pribadi). Jika Anda mengirim pesan melalui halaman Hubungi Kami, kami menyimpan nama, alamat email, subjek, dan isi pesan Anda semata-mata untuk menanggapi pertanyaan tersebut.
          </p>
        </section>

        <section>
          <h2 className="font-display text-lg font-semibold text-white">
            2. Cookie &amp; Google AdSense
          </h2>
          <p className="mt-2 text-slate-400">
            VIDEYTOO dapat menampilkan iklan melalui layanan pihak ketiga Google AdSense setelah situs ini disetujui secara resmi. Google, sebagai vendor pihak ketiga, menggunakan cookie untuk menayangkan iklan berdasarkan kunjungan pengguna sebelumnya ke situs ini maupun situs lain di internet. Pengguna dapat memilih keluar dari iklan yang dipersonalisasi melalui{' '}
            <a
              href="https://www.google.com/settings/ads"
              target="_blank"
              rel="noopener noreferrer"
              className="text-violet-400 underline hover:text-violet-300"
            >
              Setelan Iklan Google
            </a>
            .
          </p>
        </section>

        <section>
          <h2 className="font-display text-lg font-semibold text-white">
            3. Keamanan Data
          </h2>
          <p className="mt-2 text-slate-400">
            Kami menerapkan kontrol akses berbasis peran (Row Level Security pada Supabase serta verifikasi token sesi di server) agar hanya administrator terotorisasi yang dapat mengelola konten video, data statistik, dan pesan masuk.
          </p>
        </section>

        <section>
          <h2 className="font-display text-lg font-semibold text-white">
            4. Kontak Privasi
          </h2>
          <p className="mt-2 text-slate-400">
            Untuk pertanyaan mengenai kebijakan privasi atau permintaan penghapusan data pesan kontak, silakan hubungi pengelola melalui email{' '}
            <span className="text-slate-200">{settings.contact_email || 'halo@videytoo.id'}</span>.
          </p>
        </section>
      </div>
    </main>
  );
}

export function TermsPage({ settings }: { settings: SiteSettings }) {
  useEffect(() => {
    document.title = 'Ketentuan Layanan — VIDEYTOO';
  }, []);

  return (
    <main className="mx-auto max-w-3xl px-4 pt-12 sm:px-6">
      <p className="text-xs font-medium text-violet-400">Legal &amp; Aturan</p>
      <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
        Ketentuan Layanan
      </h1>
      <p className="mt-2 text-xs text-slate-500">Terakhir diperbarui: Desember 2026</p>

      <div className="mt-8 space-y-8 border-t border-[#1e2233] pt-8 text-sm leading-relaxed text-slate-300">
        <section>
          <h2 className="font-display text-lg font-semibold text-white">
            1. Penggunaan Layanan
          </h2>
          <p className="mt-2 text-slate-400">
            Dengan mengakses VIDEYTOO, Anda setuju untuk menggunakan situs ini secara wajar, tidak mengganggu ketersediaan server, tidak melakukan pengambilan data otomatis secara berlebihan, serta tidak memanipulasi jumlah penayangan maupun tayangan iklan.
          </p>
        </section>

        <section>
          <h2 className="font-display text-lg font-semibold text-white">
            2. Hak Cipta &amp; Kepemilikan Konten
          </h2>
          <p className="mt-2 text-slate-400">
            Seluruh video yang diunggah ke VIDEYTOO dikelola oleh administrator resmi dan wajib mematuhi ketentuan hak cipta serta hukum yang berlaku. Pengunjung diperbolehkan membagikan tautan resmi halaman pemutar video (<code className="font-mono text-xs text-slate-200">/watch/ID-VIDEO</code>). Jika Anda merupakan pemilik hak cipta dan menemukan pelanggaran, silakan laporkan melalui halaman Hubungi Kami atau email{' '}
            <span className="text-slate-200">{settings.contact_email || 'halo@videytoo.id'}</span>.
          </p>
        </section>

        <section>
          <h2 className="font-display text-lg font-semibold text-white">
            3. Konten yang Dilarang
          </h2>
          <p className="mt-2 text-slate-400">
            VIDEYTOO melarang publikasi konten yang melanggar hukum, mengandung ujaran kebencian, kekerasan ekstrem, pelanggaran hak cipta, perangkat berbahaya (malware), atau materi yang bertentangan dengan kebijakan program Google AdSense.
          </p>
        </section>

        <section>
          <h2 className="font-display text-lg font-semibold text-white">
            4. Perubahan Ketentuan
          </h2>
          <p className="mt-2 text-slate-400">
            Pengelola berhak memperbarui ketentuan layanan ini sewaktu-waktu. Versi terbaru akan selalu ditampilkan pada halaman ini.
          </p>
        </section>
      </div>
    </main>
  );
}

export function ContactPage({ settings }: { settings: SiteSettings }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentMessage, setSentMessage] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Hubungi Kami — VIDEYTOO';
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSentMessage(null);
    setSubmitting(true);
    try {
      const res = await submitContactMessage({ name, email, subject, message });
      setSentMessage(res.message);
      setName('');
      setEmail('');
      setSubject('');
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim pesan.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="mx-auto max-w-2xl px-4 pt-12 sm:px-6">
      <p className="text-xs font-medium text-violet-400">Dukungan &amp; Kerja Sama</p>
      <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
        Hubungi Kami
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-400">
        Punya pertanyaan, masukan, laporan hak cipta, atau penawaran kerja sama? Kirimkan pesan melalui formulir di bawah ini atau langsung ke{' '}
        <span className="text-slate-200">{settings.contact_email || 'halo@videytoo.id'}</span>.
      </p>

      {sentMessage && (
        <div className="mt-6 flex items-start gap-3 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4 text-sm text-emerald-200">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
          <p>{sentMessage}</p>
        </div>
      )}

      {error && (
        <div className="mt-6 rounded-xl border border-rose-500/35 bg-rose-500/10 p-4 text-sm text-rose-200">
          {error}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="mt-8 space-y-5 rounded-2xl border border-[#1e2233] bg-[#0b0d14] p-6 sm:p-8"
      >
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="c-name" className="block text-xs font-medium text-slate-300">
              Nama Lengkap
            </label>
            <input
              id="c-name"
              type="text"
              required
              minLength={2}
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nama Anda"
              className="mt-2 w-full rounded-xl border border-[#24293d] bg-[#050508] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="c-email" className="block text-xs font-medium text-slate-300">
              Alamat Email
            </label>
            <input
              id="c-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@email.com"
              className="mt-2 w-full rounded-xl border border-[#24293d] bg-[#050508] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor="c-subject" className="block text-xs font-medium text-slate-300">
            Subjek
          </label>
          <input
            id="c-subject"
            type="text"
            required
            minLength={3}
            maxLength={160}
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Contoh: Pertanyaan kerja sama / Laporan konten"
            className="mt-2 w-full rounded-xl border border-[#24293d] bg-[#050508] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="c-message" className="block text-xs font-medium text-slate-300">
            Isi Pesan
          </label>
          <textarea
            id="c-message"
            required
            minLength={10}
            maxLength={3000}
            rows={5}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Tuliskan pesan Anda secara jelas..."
            className="mt-2 w-full rounded-xl border border-[#24293d] bg-[#050508] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-6 py-2.5 text-sm font-semibold text-white hover:from-violet-500 hover:to-blue-500 disabled:opacity-50 transition-colors"
        >
          <Send className="h-4 w-4" />
          <span>{submitting ? 'Mengirim...' : 'Kirim Pesan'}</span>
        </button>
      </form>
    </main>
  );
}
