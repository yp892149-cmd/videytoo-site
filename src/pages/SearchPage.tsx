import React, { useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';
import { VideoCard, VideoGridSkeleton } from '../components/VideoCard';
import { useRouter } from '../lib/router';
import { fetchVideos } from '../services/api';
import type { Category, VideoItem } from '../types';

interface SearchPageProps {
  categories: Category[];
}

export function SearchPage({ categories }: SearchPageProps) {
  const { search, navigate } = useRouter();
  const initialQ = new URLSearchParams(search).get('q') || '';
  const [input, setInput] = useState(initialQ);
  const [category, setCategory] = useState('all');
  const [results, setResults] = useState<VideoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const q = new URLSearchParams(search).get('q') || '';
    setInput(q);
  }, [search]);

  useEffect(() => {
    const q = input.trim();
    document.title = q ? `Cari "${q}" — VIDEYTOO` : 'Pencarian Video — VIDEYTOO';

    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const list = await fetchVideos({
          q: q || undefined,
          category,
          sort: q ? 'popular' : 'latest',
          limit: 40,
        });
        setResults(list);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal melakukan pencarian.');
      } finally {
        setLoading(false);
      }
    }, 180);

    return () => window.clearTimeout(timer);
  }, [input, category]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = input.trim();
    navigate(q ? `/search?q=${encodeURIComponent(q)}` : '/search', { replace: true });
  };

  return (
    <main className="mx-auto max-w-[1360px] px-4 pt-10 sm:px-6 lg:px-8">
      <div className="max-w-2xl">
        <h1 className="font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
          Pencarian Video
        </h1>
        <p className="mt-2 text-sm text-slate-400">
          Temukan video berdasarkan judul, deskripsi, atau kategori.
        </p>

        <form
          onSubmit={handleSubmit}
          role="search"
          className="mt-6 flex items-center gap-2 rounded-2xl border border-[#2d334a] bg-[#0b0d14] px-4 py-2 focus-within:border-violet-500"
        >
          <Search className="h-5 w-5 shrink-0 text-slate-400" />
          <input
            type="search"
            autoFocus
            value={input}
            onChange={(e) => {
              const val = e.target.value;
              setInput(val);
            }}
            placeholder="Ketik kata kunci, misalnya Bromo, Jakarta, Audio..."
            aria-label="Kata kunci pencarian video"
            className="h-10 min-w-0 flex-1 bg-transparent text-base text-white placeholder:text-slate-500 focus:outline-none"
          />
          {input && (
            <button
              type="button"
              onClick={() => {
                setInput('');
                navigate('/search', { replace: true });
              }}
              aria-label="Hapus kata kunci"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-[#171b29] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <button
            type="submit"
            className="rounded-xl bg-violet-600 px-5 py-2 text-sm font-semibold text-white hover:bg-violet-500 transition-colors whitespace-nowrap shrink-0"
          >
            Cari
          </button>
        </form>
      </div>

      {/* Category refinement */}
      <div className="mt-6 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        <button
          type="button"
          onClick={() => setCategory('all')}
          className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            category === 'all'
              ? 'bg-white text-[#050508]'
              : 'bg-[#0e111a] text-slate-300 hover:bg-[#171b29]'
          }`}
        >
          Semua Kategori
        </button>
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setCategory(cat.slug)}
            className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              category === cat.slug
                ? 'bg-white text-[#050508]'
                : 'bg-[#0e111a] text-slate-300 hover:bg-[#171b29]'
            }`}
          >
            {cat.name}
          </button>
        ))}
      </div>

      <div className="mt-6 border-t border-[#1e2233] pt-6">
        {!loading && !error && (
          <p className="mb-5 text-xs text-slate-400 tabular-nums">
            {input.trim()
              ? `Ditemukan ${results.length} hasil untuk "${input.trim()}"`
              : `Menampilkan ${results.length} video terbaru`}
          </p>
        )}

        {error ? (
          <p className="rounded-xl border border-rose-500/30 bg-[#180d12] p-4 text-sm text-rose-200">
            {error}
          </p>
        ) : loading ? (
          <VideoGridSkeleton count={6} />
        ) : results.length === 0 ? (
          <div className="rounded-2xl border border-[#1e2233] bg-[#0b0d14] px-6 py-16 text-center">
            <p className="text-base font-semibold text-white">
              Tidak ditemukan video yang cocok
            </p>
            <p className="mt-1.5 text-sm text-slate-400">
              Coba gunakan kata kunci yang lebih singkat atau periksa ejaan Anda.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
            {results.map((video) => (
              <VideoCard key={video.id} video={video} />
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
