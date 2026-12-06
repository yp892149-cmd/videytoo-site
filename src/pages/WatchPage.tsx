import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, ArrowLeft, Check, Copy } from 'lucide-react';
import { AdSlot } from '../components/AdSlot';
import { ShareBar } from '../components/ShareBar';
import { VideoCard } from '../components/VideoCard';
import { VideoPlayer } from '../components/VideoPlayer';
import {
  formatBytes,
  formatDuration,
  formatFullDate,
  formatNumberFull,
  getShareUrl,
} from '../lib/format';
import { Link } from '../lib/router';
import { fetchVideoDetail, trackVideoView } from '../services/api';
import type { Advertisement, SiteSettings, VideoItem } from '../types';

interface WatchPageProps {
  slugOrId: string;
  advertisements: Advertisement[];
  settings: SiteSettings;
  onNotify: (text: string, tone?: 'success' | 'error') => void;
}

export function WatchPage({
  slugOrId,
  advertisements,
  settings,
  onNotify,
}: WatchPageProps) {
  const [video, setVideo] = useState<VideoItem | null>(null);
  const [recommendations, setRecommendations] = useState<VideoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedDesc, setExpandedDesc] = useState(false);
  const [inlineCopied, setInlineCopied] = useState(false);

  const loadVideo = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchVideoDetail(slugOrId);
      setVideo(data.video);
      setRecommendations(data.recommendations);
      document.title = `${data.video.title} — VIDEYTOO`;
    } catch (err) {
      setVideo(null);
      setError(err instanceof Error ? err.message : 'Video tidak ditemukan.');
      document.title = 'Video Tidak Ditemukan — VIDEYTOO';
    } finally {
      setLoading(false);
    }
  }, [slugOrId]);

  useEffect(() => {
    setExpandedDesc(false);
    loadVideo();
  }, [loadVideo]);

  const handleViewCount = useCallback(async () => {
    if (!video) return;
    try {
      const res = await trackVideoView(video.id);
      if (res.view_count > 0) {
        setVideo((prev) => (prev ? { ...prev, view_count: res.view_count } : prev));
      }
    } catch {
      // Non-blocking view telemetry failure
    }
  }, [video]);

  const shareUrl = video ? getShareUrl(video.slug) : '';
  const encodedUrl = encodeURIComponent(shareUrl);
  const encodedText = encodeURIComponent(video ? `Tonton "${video.title}" di VIDEYTOO` : '');

  const handleInlineCopy = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setInlineCopied(true);
      onNotify('Tautan video berhasil disalin.');
      window.setTimeout(() => setInlineCopied(false), 2000);
    } catch {
      onNotify('Gagal menyalin tautan.', 'error');
    }
  };

  if (loading) {
    return (
      <main className="mx-auto max-w-[1360px] px-4 pt-6 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-8 animate-pulse">
            <div className="aspect-video w-full rounded-2xl bg-[#121521]" />
            <div className="mt-5 h-7 w-4/5 rounded bg-[#121521]" />
            <div className="mt-3 h-4 w-1/2 rounded bg-[#0e111a]" />
            <div className="mt-6 h-28 w-full rounded-xl bg-[#0e111a]" />
          </div>
          <div className="space-y-4 lg:col-span-4 animate-pulse">
            <div className="h-52 w-full rounded-xl bg-[#0e111a]" />
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex gap-3">
                <div className="aspect-video w-40 shrink-0 rounded-lg bg-[#121521]" />
                <div className="flex-1 space-y-2 py-1">
                  <div className="h-4 w-full rounded bg-[#121521]" />
                  <div className="h-3 w-2/3 rounded bg-[#0e111a]" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </main>
    );
  }

  if (error || !video) {
    return (
      <main className="mx-auto max-w-xl px-4 py-24 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-400">
          <AlertCircle className="h-7 w-7" />
        </div>
        <h1 className="mt-5 font-display text-2xl font-bold text-white">
          Video tidak ditemukan
        </h1>
        <p className="mt-2 text-sm text-slate-400">
          {error || 'Tautan video mungkin sudah kedaluwarsa, salah ketik, atau telah dihapus oleh admin.'}
        </p>
        <Link
          to="/"
          className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-500 transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke Beranda
        </Link>
      </main>
    );
  }

  const descriptionLong = video.description.length > 260;

  return (
    <main className="mx-auto max-w-[1360px] px-4 pt-6 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left Main Video Column */}
        <div className="lg:col-span-8">
          <VideoPlayer video={video} onViewThreshold={handleViewCount} />

          {/* Title & Share Row */}
          <div className="mt-5 flex flex-col gap-4 border-b border-[#1e2233] pb-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1">
              {video.status === 'draft' && (
                <p className="mb-1.5 text-xs font-semibold text-amber-400">
                  Pratinjau Draf (Hanya terlihat oleh admin)
                </p>
              )}
              <h1 className="font-display text-2xl font-bold leading-snug tracking-tight text-white sm:text-3xl">
                {video.title}
              </h1>
              <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
                <span>{video.category?.name || 'Umum'}</span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span className="tabular-nums font-medium text-slate-200">
                  {formatNumberFull(video.view_count)} tayangan
                </span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span>{formatFullDate(video.created_at)}</span>
                {video.duration_seconds > 0 && (
                  <>
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <span className="font-mono tabular-nums">
                      {formatDuration(video.duration_seconds)}
                    </span>
                  </>
                )}
                {video.file_size_bytes > 0 && (
                  <>
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <span className="font-mono tabular-nums">
                      {formatBytes(video.file_size_bytes)}
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="shrink-0">
              <ShareBar slug={video.slug} title={video.title} onNotify={(m) => onNotify(m)} />
            </div>
          </div>

          {/* Description */}
          <section aria-label="Deskripsi video" className="mt-5 rounded-2xl border border-[#1e2233] bg-[#0b0d14] p-5">
            <h2 className="text-xs font-semibold text-slate-300">Deskripsi</h2>
            {video.description ? (
              <>
                <p
                  className={`mt-2.5 whitespace-pre-line text-sm leading-relaxed text-slate-300 ${
                    !expandedDesc && descriptionLong ? 'line-clamp-3' : ''
                  }`}
                >
                  {video.description}
                </p>
                {descriptionLong && (
                  <button
                    type="button"
                    onClick={() => setExpandedDesc((prev) => !prev)}
                    className="mt-2 text-xs font-semibold text-violet-400 hover:text-violet-300"
                  >
                    {expandedDesc ? 'Tampilkan lebih sedikit' : 'Baca selengkapnya'}
                  </button>
                )}
              </>
            ) : (
              <p className="mt-2 text-sm text-slate-500">
                Belum ada deskripsi untuk video ini.
              </p>
            )}

            {/* Direct Public Share Strip */}
            <div className="mt-5 flex flex-col gap-3 border-t border-[#1e2233] pt-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
                <span>Bagikan ke:</span>
                <a
                  href={`https://wa.me/?text=${encodedText}%20${encodedUrl}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-slate-200 hover:text-emerald-400 transition-colors"
                >
                  WhatsApp
                </a>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <a
                  href={`https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-slate-200 hover:text-blue-400 transition-colors"
                >
                  Facebook
                </a>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <a
                  href={`https://t.me/share/url?url=${encodedUrl}&text=${encodedText}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-slate-200 hover:text-sky-400 transition-colors"
                >
                  Telegram
                </a>
              </div>

              <button
                type="button"
                onClick={handleInlineCopy}
                className="inline-flex items-center gap-1.5 font-mono text-[11px] text-slate-400 hover:text-white transition-colors"
                title={shareUrl}
              >
                <span className="max-w-[220px] truncate">/watch/{video.slug}</span>
                {inlineCopied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                ) : (
                  <Copy className="h-3.5 w-3.5 shrink-0" />
                )}
              </button>
            </div>
          </section>

          {/* Ad Slot below player */}
          <div className="mt-6">
            <AdSlot
              placement="watch_below_player"
              advertisements={advertisements}
              settings={settings}
            />
          </div>
        </div>

        {/* Right Sidebar: Ad Slot + Recommended Videos */}
        <aside aria-label="Video rekomendasi" className="lg:col-span-4 space-y-6">
          <AdSlot
            placement="watch_sidebar"
            advertisements={advertisements}
            settings={settings}
          />

          <div>
            <h2 className="mb-4 font-display text-lg font-bold text-white">
              Video Rekomendasi
            </h2>
            {recommendations.length === 0 ? (
              <p className="rounded-xl border border-[#1e2233] bg-[#0b0d14] p-5 text-xs text-slate-400">
                Belum ada video rekomendasi lainnya.
              </p>
            ) : (
              <div className="space-y-3">
                {recommendations.map((item) => (
                  <VideoCard key={item.id} video={item} layout="compact" />
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </main>
  );
}
