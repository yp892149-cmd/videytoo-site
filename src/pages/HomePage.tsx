import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  Copy,
  Film,
  Play,
  RotateCcw,
  Search,
} from 'lucide-react';
import { AdSlot } from '../components/AdSlot';
import { resolveThumbnailSrc, VideoCard, VideoGridSkeleton } from '../components/VideoCard';
import {
  formatDuration,
  formatRelativeDate,
  formatViews,
  getShareUrl,
} from '../lib/format';
import { Link, useRouter } from '../lib/router';
import { fetchVideos } from '../services/api';
import type { Advertisement, Category, SiteSettings, VideoItem } from '../types';

interface HomePageProps {
  categories: Category[];
  advertisements: Advertisement[];
  settings: SiteSettings;
  onNotify: (text: string, tone?: 'success' | 'error') => void;
}

export function HomePage({
  categories,
  advertisements,
  settings,
  onNotify,
}: HomePageProps) {
  const { navigate } = useRouter();
  const [latestVideos, setLatestVideos] = useState<VideoItem[]>([]);
  const [popularVideos, setPopularVideos] = useState<VideoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [searchInput, setSearchInput] = useState('');
  const [heroCopied, setHeroCopied] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [latest, popular] = await Promise.all([
        fetchVideos({ sort: 'latest', limit: 24 }),
        fetchVideos({ sort: 'popular', limit: 6 }),
      ]);
      setLatestVideos(latest);
      setPopularVideos(popular);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat daftar video.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = 'VIDEYTOO — Platform Berbagi & Streaming Video Modern';
    loadData();
  }, [loadData]);

  const featuredVideo = useMemo(() => {
    if (latestVideos.length === 0) return null;
    return latestVideos.find((v) => v.is_featured) || latestVideos[0];
  }, [latestVideos]);

  const filteredLatest = useMemo(() => {
    if (activeCategory === 'all') return latestVideos;
    return latestVideos.filter(
      (v) => v.category?.slug === activeCategory || v.category_id === activeCategory
    );
  }, [latestVideos, activeCategory]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchInput.trim();
    navigate(q ? `/search?q=${encodeURIComponent(q)}` : '/search');
  };

  const handleCopyHeroLink = async () => {
    if (!featuredVideo) return;
    const url = getShareUrl(featuredVideo.slug);
    try {
      await navigator.clipboard.writeText(url);
      setHeroCopied(true);
      onNotify('Tautan video unggulan disalin.');
      window.setTimeout(() => setHeroCopied(false), 2000);
    } catch {
      onNotify('Gagal menyalin tautan.', 'error');
    }
  };

  const heroThumb = featuredVideo ? resolveThumbnailSrc(featuredVideo) : '';

  return (
    <main className="mx-auto max-w-[1360px] px-4 pt-6 sm:px-6 lg:px-8">
      {/* Error banner */}
      {error && (
        <div className="mb-8 flex flex-col items-start justify-between gap-4 rounded-2xl border border-rose-500/30 bg-[#180d12] p-5 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
            <div>
              <p className="text-sm font-semibold text-white">Gagal memuat katalog video</p>
              <p className="mt-0.5 text-xs text-rose-200/80">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-2 rounded-lg border border-rose-400/40 bg-rose-500/10 px-4 py-2 text-xs font-semibold text-rose-100 hover:bg-rose-500/20 transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Coba Lagi
          </button>
        </div>
      )}

      {/* Featured Video Hero Banner (Single Dominant Focal Anchor) */}
      {loading ? (
        <div className="aspect-[16/9] max-h-[540px] w-full animate-pulse rounded-2xl bg-[#0e111a]" />
      ) : featuredVideo ? (
        <section aria-label="Video unggulan" className="relative overflow-hidden rounded-2xl border border-[#1e2233] bg-[#0b0d14]">
          <div className="relative min-h-[380px] w-full sm:min-h-[440px] lg:min-h-[520px]">
            {heroThumb ? (
              <img
                src={heroThumb}
                alt={featuredVideo.title}
                referrerPolicy="no-referrer"
                className="absolute inset-0 h-full w-full object-cover"
              />
            ) : (
              <div className="absolute inset-0 bg-gradient-to-br from-[#161130] via-[#0b0e1e] to-[#081326]" />
            )}

            {/* Measured dark contrast scrims for WCAG AA legibility */}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#050508] via-[#050508]/60 to-[#050508]/15"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-[#050508]/95 via-[#050508]/55 to-transparent"
            />

            <div className="relative z-10 flex min-h-[380px] flex-col justify-end p-6 sm:min-h-[440px] sm:p-10 lg:min-h-[520px] lg:p-14">
              <div className="max-w-2xl">
                <p className="text-xs font-medium text-violet-300">
                  Video Unggulan
                  <span aria-hidden="true" className="mx-2 text-slate-500">·</span>
                  <span className="text-slate-300">
                    {featuredVideo.category?.name || 'Pilihan Editor'}
                  </span>
                  {featuredVideo.duration_seconds > 0 && (
                    <>
                      <span aria-hidden="true" className="mx-2 text-slate-500">·</span>
                      <span className="font-mono text-slate-300 tabular-nums">
                        {formatDuration(featuredVideo.duration_seconds)}
                      </span>
                    </>
                  )}
                </p>

                <h1 className="mt-3 font-display text-3xl font-bold leading-[1.12] tracking-tight text-white sm:text-4xl lg:text-5xl">
                  {featuredVideo.title}
                </h1>

                {featuredVideo.description && (
                  <p className="mt-4 line-clamp-2 max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
                    {featuredVideo.description}
                  </p>
                )}

                <div className="mt-4 flex items-center gap-2 text-xs text-slate-400 tabular-nums">
                  <span>{formatViews(featuredVideo.view_count)} tayangan</span>
                  <span aria-hidden="true">·</span>
                  <span>Diunggah {formatRelativeDate(featuredVideo.created_at)}</span>
                </div>

                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <Link
                    to={`/watch/${encodeURIComponent(featuredVideo.slug)}`}
                    className="inline-flex min-h-[44px] items-center gap-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-6 py-2.5 text-sm font-semibold text-white shadow-lg shadow-violet-950/50 hover:from-violet-500 hover:to-blue-500 transition-all duration-150 whitespace-nowrap shrink-0"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>Tonton Sekarang</span>
                  </Link>
                  <button
                    type="button"
                    onClick={handleCopyHeroLink}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/15 bg-black/50 px-5 py-2.5 text-sm font-medium text-white backdrop-blur-md hover:border-white/30 hover:bg-black/70 transition-colors whitespace-nowrap shrink-0"
                  >
                    {heroCopied ? (
                      <>
                        <Check className="h-4 w-4 text-emerald-400" />
                        <span>Tautan Disalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4 text-slate-300" />
                        <span>Salin Link</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      ) : !error ? (
        /* Clean Empty State when no videos have been uploaded yet */
        <section className="flex flex-col items-center justify-center rounded-2xl border border-[#1e2233] bg-[#0b0d14] px-6 py-20 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-600/15 text-violet-400">
            <Film className="h-7 w-7" />
          </div>
          <h1 className="mt-5 font-display text-2xl font-bold text-white sm:text-3xl">
            Belum ada video yang dipublikasikan
          </h1>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-400">
            Video yang diunggah oleh admin melalui panel pengelola akan langsung tampil di halaman beranda ini.
          </p>
          <Link
            to="/admin"
            className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-500 transition-colors"
          >
            Masuk Panel Admin
          </Link>
        </section>
      ) : null}

      {/* Search Bar & Interactive Category Filter Controls */}
      <section aria-label="Pencarian dan filter kategori" className="mt-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 lg:pb-0">
          <button
            type="button"
            onClick={() => setActiveCategory('all')}
            className={`min-h-[40px] rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeCategory === 'all'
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
              onClick={() => setActiveCategory(cat.slug)}
              className={`min-h-[40px] rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                activeCategory === cat.slug
                  ? 'bg-white text-[#050508]'
                  : 'bg-[#0e111a] text-slate-300 hover:bg-[#171b29] hover:text-white'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        <form
          onSubmit={handleSearchSubmit}
          role="search"
          className="flex w-full items-center gap-2 rounded-xl border border-[#1e2233] bg-[#0b0d14] px-3 py-1.5 focus-within:border-violet-500/70 lg:w-80 xl:w-96"
        >
          <Search className="h-4 w-4 shrink-0 text-slate-400" />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Cari judul atau topik video..."
            aria-label="Cari video"
            className="h-8 min-w-0 flex-1 bg-transparent text-sm text-white placeholder:text-slate-500 focus:outline-none"
          />
          <button
            type="submit"
            className="rounded-lg bg-[#161a28] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-violet-600 hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            Cari
          </button>
        </form>
      </section>

      {/* Home Banner Ad Slot */}
      <div className="mt-8">
        <AdSlot
          placement="home_banner"
          advertisements={advertisements}
          settings={settings}
        />
      </div>

      {/* Latest Videos Section */}
      <section aria-labelledby="heading-terbaru" className="mt-12">
        <div className="mb-6 flex items-end justify-between gap-4 border-b border-[#1e2233] pb-4">
          <div>
            <h2
              id="heading-terbaru"
              className="font-display text-2xl font-bold tracking-tight text-white"
            >
              Video Terbaru
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              {activeCategory === 'all'
                ? 'Unggahan terkini yang siap diputar dan dibagikan.'
                : `Menampilkan kategori ${categories.find((c) => c.slug === activeCategory)?.name || activeCategory}.`}
            </p>
          </div>
          <Link
            to="/videos"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-violet-400 hover:text-violet-300 transition-colors whitespace-nowrap shrink-0"
          >
            <span>Lihat semua</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {loading ? (
          <VideoGridSkeleton count={6} />
        ) : filteredLatest.length === 0 ? (
          <div className="rounded-2xl border border-[#1e2233] bg-[#0b0d14] px-6 py-14 text-center">
            <p className="text-base font-semibold text-white">
              Belum ada video di kategori ini
            </p>
            <p className="mt-1.5 text-sm text-slate-400">
              Coba pilih kategori lain atau tampilkan semua video yang tersedia.
            </p>
            {activeCategory !== 'all' && (
              <button
                type="button"
                onClick={() => setActiveCategory('all')}
                className="mt-5 rounded-lg border border-[#2d334a] bg-[#121521] px-4 py-2 text-xs font-semibold text-white hover:border-violet-500/70 transition-colors"
              >
                Tampilkan Semua Kategori
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
              {filteredLatest.slice(0, 3).map((video) => (
                <VideoCard key={video.id} video={video} />
              ))}
            </div>

            {/* In-feed Ad Slot between video rows */}
            {filteredLatest.length > 3 && (
              <>
                <div className="my-10">
                  <AdSlot
                    placement="home_infeed"
                    advertisements={advertisements}
                    settings={settings}
                  />
                </div>
                <div className="grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredLatest.slice(3, 12).map((video) => (
                    <VideoCard key={video.id} video={video} />
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </section>

      {/* Popular Videos Section */}
      {!loading && popularVideos.length > 0 && (
        <section aria-labelledby="heading-populer" className="mt-16">
          <div className="mb-6 flex items-end justify-between gap-4 border-b border-[#1e2233] pb-4">
            <div>
              <h2
                id="heading-populer"
                className="font-display text-2xl font-bold tracking-tight text-white"
              >
                Video Populer
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                Paling banyak ditonton oleh pengunjung VIDEYTOO.
              </p>
            </div>
            <Link
              to="/trending"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-400 hover:text-blue-300 transition-colors whitespace-nowrap shrink-0"
            >
              <span>Peringkat trending</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
            {popularVideos.slice(0, 6).map((video) => (
              <VideoCard key={`pop-${video.id}`} video={video} />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
