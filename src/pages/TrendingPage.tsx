import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Film, RotateCcw } from 'lucide-react';
import { AdSlot } from '../components/AdSlot';
import { VideoCard } from '../components/VideoCard';
import { fetchVideos } from '../services/api';
import type { Advertisement, SiteSettings, VideoItem } from '../types';

interface TrendingPageProps {
  advertisements: Advertisement[];
  settings: SiteSettings;
}

export function TrendingPage({ advertisements, settings }: TrendingPageProps) {
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadTrending = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchVideos({ sort: 'trending', limit: 20 });
      setVideos(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat daftar trending.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = 'Trending — VIDEYTOO';
    loadTrending();
  }, [loadTrending]);

  return (
    <main className="mx-auto max-w-[1160px] px-4 pt-10 sm:px-6 lg:px-8">
      <div className="border-b border-[#1e2233] pb-6">
        <h1 className="font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
          Video Trending
        </h1>
        <p className="mt-2 text-sm text-slate-400">
          Daftar peringkat video dengan jumlah penayangan tertinggi di VIDEYTOO, diperbarui secara otomatis.
        </p>
      </div>

      <div className="mt-6">
        <AdSlot
          placement="trending_banner"
          advertisements={advertisements}
          settings={settings}
        />
      </div>

      {error ? (
        <div className="mt-8 flex flex-col items-center rounded-2xl border border-rose-500/30 bg-[#180d12] p-10 text-center">
          <AlertCircle className="h-8 w-8 text-rose-400" />
          <p className="mt-3 text-sm font-semibold text-white">{error}</p>
          <button
            type="button"
            onClick={loadTrending}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Muat Ulang
          </button>
        </div>
      ) : loading ? (
        <div className="mt-6 space-y-6">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="grid animate-pulse grid-cols-1 gap-4 border-b border-[#1e2233] pb-6 sm:grid-cols-12">
              <div className="hidden sm:block sm:col-span-1" />
              <div className="aspect-video rounded-xl bg-[#121521] sm:col-span-4 lg:col-span-3" />
              <div className="space-y-3 sm:col-span-7 lg:col-span-8">
                <div className="h-3.5 w-44 rounded bg-[#121521]" />
                <div className="h-5 w-3/4 rounded bg-[#121521]" />
                <div className="h-3.5 w-2/3 rounded bg-[#0e111a]" />
              </div>
            </div>
          ))}
        </div>
      ) : videos.length === 0 ? (
        <div className="mt-8 flex flex-col items-center rounded-2xl border border-[#1e2233] bg-[#0b0d14] px-6 py-16 text-center">
          <Film className="h-8 w-8 text-slate-500" />
          <p className="mt-4 text-base font-semibold text-white">Belum ada video trending</p>
          <p className="mt-1 text-sm text-slate-400">
            Video yang dipublikasikan dan mulai ditonton akan tampil di daftar peringkat ini.
          </p>
        </div>
      ) : (
        <div className="mt-4">
          {videos.map((video, idx) => (
            <VideoCard key={video.id} video={video} layout="ranked" rank={idx + 1} />
          ))}
        </div>
      )}
    </main>
  );
}
