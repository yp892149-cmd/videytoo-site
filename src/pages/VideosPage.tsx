import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Film, RotateCcw, Search } from 'lucide-react';
import { AdSlot } from '../components/AdSlot';
import { VideoCard, VideoGridSkeleton } from '../components/VideoCard';
import { fetchVideos } from '../services/api';
import type { Advertisement, Category, SiteSettings, VideoItem } from '../types';

interface VideosPageProps {
  categories: Category[];
  advertisements: Advertisement[];
  settings: SiteSettings;
}

type SortKey = 'latest' | 'popular' | 'duration' | 'title';

export function VideosPage({ categories, advertisements, settings }: VideosPageProps) {
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState('all');
  const [sort, setSort] = useState<SortKey>('latest');
  const [query, setQuery] = useState('');

  const loadVideos = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchVideos({
        category,
        sort,
        q: query.trim() || undefined,
        limit: 60,
      });
      setVideos(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat katalog video.');
    } finally {
      setLoading(false);
    }
  }, [category, sort, query]);

  useEffect(() => {
    document.title = 'Semua Video — VIDEYTOO';
    const timer = window.setTimeout(() => {
      loadVideos();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [loadVideos]);

  return (
    <main className="mx-auto max-w-[1360px] px-4 pt-10 sm:px-6 lg:px-8">
      <div className="border-b border-[#1e2233] pb-6">
        <h1 className="font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
          Katalog Video
        </h1>
        <p className="mt-2 text-sm text-slate-400">
          Jelajahi seluruh video yang dipublikasikan berdasarkan kategori, popularitas, atau kata kunci.
        </p>
      </div>

      {/* Filter Toolbar */}
      <div className="mt-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 lg:pb-0">
          <button
            type="button"
            onClick={() => setCategory('all')}
            className={`min-h-[40px] rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              category === 'all'
                ? 'bg-white text-[#050508]'
                : 'bg-[#0e111a] text-slate-300 hover:bg-[#171b29] hover:text-white'
            }`}
          >
            Semua
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.slug)}
              className={`min-h-[40px] rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                category === cat.slug
                  ? 'bg-white text-[#050508]'
                  : 'bg-[#0e111a] text-slate-300 hover:bg-[#171b29] hover:text-white'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2 rounded-xl border border-[#1e2233] bg-[#0b0d14] px-3 py-1.5 focus-within:border-violet-500/70 sm:w-64">
            <Search className="h-4 w-4 shrink-0 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Saring judul..."
              aria-label="Saring judul video"
              className="h-7 min-w-0 flex-1 bg-transparent text-sm text-white placeholder:text-slate-500 focus:outline-none"
            />
          </div>

          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as SortKey)}
            aria-label="Urutkan video"
            className="min-h-[42px] rounded-xl border border-[#1e2233] bg-[#0b0d14] px-3.5 text-xs font-medium text-slate-200 focus:border-violet-500/70 focus:outline-none"
          >
            <option value="latest">Urutkan: Terbaru</option>
            <option value="popular">Urutkan: Terpopuler</option>
            <option value="duration">Urutkan: Durasi Terlama</option>
            <option value="title">Urutkan: Judul A–Z</option>
          </select>
        </div>
      </div>

      {!loading && !error && (
        <p className="mt-5 text-xs text-slate-500 tabular-nums">
          Menampilkan {videos.length} video
        </p>
      )}

      {error ? (
        <div className="mt-8 flex flex-col items-center rounded-2xl border border-rose-500/30 bg-[#180d12] p-10 text-center">
          <AlertCircle className="h-8 w-8 text-rose-400" />
          <p className="mt-3 text-sm font-semibold text-white">{error}</p>
          <button
            type="button"
            onClick={loadVideos}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Muat Ulang
          </button>
        </div>
      ) : loading ? (
        <div className="mt-6">
          <VideoGridSkeleton count={6} />
        </div>
      ) : videos.length === 0 ? (
        <div className="mt-8 flex flex-col items-center rounded-2xl border border-[#1e2233] bg-[#0b0d14] px-6 py-16 text-center">
          <Film className="h-8 w-8 text-slate-500" />
          <p className="mt-4 text-base font-semibold text-white">Tidak ada video ditemukan</p>
          <p className="mt-1.5 max-w-md text-sm text-slate-400">
            Coba ubah kata kunci pencarian atau pilih kategori lain.
          </p>
          {(category !== 'all' || query) && (
            <button
              type="button"
              onClick={() => {
                setCategory('all');
                setQuery('');
              }}
              className="mt-5 rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 transition-colors"
            >
              Reset Filter
            </button>
          )}
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {videos.map((v) => (
            <VideoCard key={v.id} video={v} />
          ))}
        </div>
      )}

      <div className="mt-12">
        <AdSlot
          placement="home_infeed"
          advertisements={advertisements}
          settings={settings}
        />
      </div>
    </main>
  );
}
