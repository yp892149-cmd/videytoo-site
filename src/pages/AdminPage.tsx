import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Check,
  Copy,
  ExternalLink,
  Film,
  FolderPlus,
  LayoutGrid,
  LogOut,
  Mail,
  Megaphone,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { AdminAdsPanel } from '../components/admin/AdminAdsPanel';
import { AdminAuthScreen } from '../components/admin/AdminAuthScreen';
import { AdminEditModal } from '../components/admin/AdminEditModal';
import { AdminGuidePanel } from '../components/admin/AdminGuidePanel';
import { AdminUploadPanel } from '../components/admin/AdminUploadPanel';
import { resolveThumbnailSrc } from '../components/VideoCard';
import {
  formatBytes,
  formatDuration,
  formatNumberFull,
  formatRelativeDate,
  formatShortDay,
  getShareUrl,
} from '../lib/format';
import { Link } from '../lib/router';
import {
  createCategory,
  deleteAdminMessage,
  deleteCategory,
  deleteVideo,
  fetchAdminMessages,
  fetchDashboardStats,
  fetchVideos,
  logoutAdmin,
  markMessageRead,
} from '../services/api';
import type {
  Advertisement,
  AuthStatus,
  Category,
  ContactMessage,
  DashboardStats,
  SiteSettings,
  VideoItem,
} from '../types';

type AdminTab =
  | 'overview'
  | 'upload'
  | 'videos'
  | 'categories'
  | 'ads'
  | 'messages'
  | 'guide';

interface AdminPageProps {
  authStatus: AuthStatus;
  onAuthChange: () => Promise<void>;
  categories: Category[];
  advertisements: Advertisement[];
  settings: SiteSettings;
  maxUploadMb: number;
  onRefreshBootstrap: () => Promise<void>;
  onSettingsUpdated: (next: SiteSettings) => void;
  onAdsUpdated: (next: Advertisement[]) => void;
  onNotify: (text: string, tone?: 'success' | 'error') => void;
}

export function AdminPage({
  authStatus,
  onAuthChange,
  categories,
  advertisements,
  settings,
  maxUploadMb,
  onRefreshBootstrap,
  onSettingsUpdated,
  onAdsUpdated,
  onNotify,
}: AdminPageProps) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  // Videos management filters & states
  const [videoSearch, setVideoSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [editingVideo, setEditingVideo] = useState<VideoItem | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Category creation
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [addingCat, setAddingCat] = useState(false);

  const loadAdminData = useCallback(async () => {
    if (!authStatus.authenticated) return;
    setLoadingData(true);
    try {
      const [s, v, m] = await Promise.all([
        fetchDashboardStats(),
        fetchVideos({ includeDrafts: true, sort: 'latest', limit: 100 }),
        fetchAdminMessages(),
      ]);
      setStats(s);
      setVideos(v);
      setMessages(m);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal memuat data dashboard admin.',
        'error'
      );
    } finally {
      setLoadingData(false);
    }
  }, [authStatus.authenticated, onNotify]);

  useEffect(() => {
    document.title = 'Panel Admin — VIDEYTOO';
    if (authStatus.authenticated) {
      loadAdminData();
    }
  }, [authStatus.authenticated, loadAdminData]);

  const filteredVideos = useMemo(() => {
    const q = videoSearch.trim().toLowerCase();
    return videos.filter((v) => {
      if (statusFilter !== 'all' && v.status !== statusFilter) return false;
      if (!q) return true;
      return (
        v.title.toLowerCase().includes(q) ||
        (v.category?.name || '').toLowerCase().includes(q) ||
        v.slug.toLowerCase().includes(q)
      );
    });
  }, [videos, videoSearch, statusFilter]);

  const handleLogout = async () => {
    await logoutAdmin();
    await onAuthChange();
    onNotify('Anda telah keluar dari panel admin.');
  };

  const handleDeleteVideo = async (video: VideoItem) => {
    setDeletingId(video.id);
    try {
      await deleteVideo(video);
      setVideos((prev) => prev.filter((item) => item.id !== video.id));
      setConfirmDeleteId(null);
      onNotify(`Video "${video.title}" telah dihapus.`);
      await Promise.all([loadAdminData(), onRefreshBootstrap()]);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menghapus video.', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const handleCopyLink = async (video: VideoItem) => {
    try {
      await navigator.clipboard.writeText(getShareUrl(video.slug));
      setCopiedId(video.id);
      onNotify('Tautan video berhasil disalin.');
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      onNotify('Gagal menyalin tautan.', 'error');
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newCatName.trim().length < 2) return;
    setAddingCat(true);
    try {
      await createCategory(newCatName.trim(), newCatDesc.trim());
      setNewCatName('');
      setNewCatDesc('');
      await onRefreshBootstrap();
      onNotify('Kategori baru berhasil ditambahkan.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menambah kategori.', 'error');
    } finally {
      setAddingCat(false);
    }
  };

  const handleRemoveCategory = async (cat: Category) => {
    try {
      await deleteCategory(cat.id);
      await onRefreshBootstrap();
      onNotify(`Kategori "${cat.name}" dihapus.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menghapus kategori.', 'error');
    }
  };

  if (!authStatus.authenticated) {
    return (
      <AdminAuthScreen
        authStatus={authStatus}
        onRecheckStatus={onAuthChange}
        onAuthenticated={async (email) => {
          await onAuthChange();
          onNotify(`Selamat datang kembali, ${email}.`);
        }}
      />
    );
  }

  const unreadCount = messages.filter((m) => !m.is_read).length;

  const navItems: Array<{
    id: AdminTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
  }> = [
    { id: 'overview', label: 'Ringkasan', icon: BarChart3 },
    { id: 'upload', label: 'Unggah Video', icon: Upload },
    { id: 'videos', label: 'Kelola Video', icon: Film, count: videos.length },
    { id: 'categories', label: 'Kategori', icon: LayoutGrid },
    { id: 'ads', label: 'Iklan & AdSense', icon: Megaphone },
    { id: 'messages', label: 'Pesan Masuk', icon: Mail, count: unreadCount || undefined },
    { id: 'guide', label: 'Panduan & SQL', icon: BookOpen },
  ];

  const maxDayViews = Math.max(1, ...(stats?.last7Days.map((d) => d.count) || [1]));

  return (
    <main className="mx-auto max-w-[1360px] px-4 pt-6 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Sidebar Navigation (SaaS Dashboard Architecture) */}
        <aside className="lg:col-span-3 xl:col-span-2">
          <div className="rounded-2xl border border-[#1e2233] bg-[#0b0d14] p-3 lg:sticky lg:top-22">
            <div className="border-b border-[#1e2233] px-2.5 pb-3 pt-1">
              <p className="text-xs font-semibold text-white">Studio Admin</p>
              <p className="mt-0.5 truncate text-[11px] text-slate-400">
                {authStatus.admin?.email}
              </p>
            </div>

            <nav aria-label="Menu admin" className="mt-2 flex gap-1 overflow-x-auto no-scrollbar lg:flex-col">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`flex min-h-[40px] items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-violet-600/20 text-white'
                        : 'text-slate-400 hover:bg-[#121521] hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className={`h-4 w-4 ${active ? 'text-violet-400' : 'text-slate-500'}`} />
                      <span>{item.label}</span>
                    </span>
                    {item.count !== undefined && (
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="mt-3 border-t border-[#1e2233] pt-2">
              <button
                type="button"
                onClick={handleLogout}
                className="flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-rose-300 hover:bg-rose-500/10 transition-colors"
              >
                <LogOut className="h-4 w-4" />
                <span>Keluar</span>
              </button>
            </div>
          </div>
        </aside>

        {/* Main Admin Workspace */}
        <section className="min-w-0 lg:col-span-9 xl:col-span-10">
          {tab === 'overview' && (
            <div className="space-y-8">
              <div className="flex flex-col justify-between gap-4 border-b border-[#1e2233] pb-5 sm:flex-row sm:items-end">
                <div>
                  <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
                    Ringkasan Statistik
                  </h1>
                  <p className="mt-1 text-sm text-slate-400">
                    Pantau performa video, total penayangan, dan penggunaan penyimpanan secara langsung.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('upload')}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-4 py-2 text-xs font-semibold text-white hover:from-violet-500 hover:to-blue-500 whitespace-nowrap shrink-0"
                >
                  <Plus className="h-4 w-4" />
                  <span>Unggah Video</span>
                </button>
              </div>

              {/* 4-column flat KPI strip */}
              <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
                <div className="rounded-2xl border border-[#1e2233] bg-[#0b0d14] p-5">
                  <p className="text-xs text-slate-400">Total Video</p>
                  <p className="mt-2 font-display text-3xl font-bold text-white tabular-nums">
                    {loadingData && !stats ? '—' : formatNumberFull(stats?.totals.total_videos || 0)}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
                    {stats?.totals.published_videos || 0} terbit · {stats?.totals.draft_videos || 0} draf
                  </p>
                </div>

                <div className="rounded-2xl border border-[#1e2233] bg-[#0b0d14] p-5">
                  <p className="text-xs text-slate-400">Total Penayangan</p>
                  <p className="mt-2 font-display text-3xl font-bold text-white tabular-nums">
                    {loadingData && !stats ? '—' : formatNumberFull(stats?.totals.total_views || 0)}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">Akumulasi seluruh video</p>
                </div>

                <div className="rounded-2xl border border-[#1e2233] bg-[#0b0d14] p-5">
                  <p className="text-xs text-slate-400">Penyimpanan Video</p>
                  <p className="mt-2 font-display text-3xl font-bold text-white tabular-nums">
                    {loadingData && !stats ? '—' : formatBytes(stats?.totals.total_storage_bytes || 0)}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">Tersimpan di object storage</p>
                </div>

                <div className="rounded-2xl border border-[#1e2233] bg-[#0b0d14] p-5">
                  <p className="text-xs text-slate-400">Pesan Belum Dibaca</p>
                  <p className="mt-2 font-display text-3xl font-bold text-white tabular-nums">
                    {loadingData && !stats ? '—' : formatNumberFull(stats?.totals.unread_messages || 0)}
                  </p>
                  <button
                    type="button"
                    onClick={() => setTab('messages')}
                    className="mt-1 text-[11px] font-medium text-violet-400 hover:text-violet-300"
                  >
                    Lihat kotak masuk
                  </button>
                </div>
              </div>

              {/* 7-day Views Bar Chart + Category Breakdown */}
              <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
                <div className="rounded-2xl border border-[#1e2233] bg-[#0b0d14] p-6 xl:col-span-7">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-base font-semibold text-white">
                      Aktivitas Penayangan 7 Hari Terakhir
                    </h2>
                    <span className="text-xs text-slate-500">Log terdeduplikasi</span>
                  </div>
                  <div className="mt-6 flex h-44 items-end gap-3">
                    {(stats?.last7Days || []).map((d) => {
                      const heightPct = Math.max(6, Math.round((d.count / maxDayViews) * 100));
                      return (
                        <div key={d.day} className="flex flex-1 flex-col items-center gap-2">
                          <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                            {d.count}
                          </span>
                          <div className="flex h-28 w-full items-end rounded-lg bg-[#121521] p-1">
                            <div
                              className="w-full rounded-md bg-gradient-to-t from-violet-600 to-blue-500 transition-all duration-300"
                              style={{ height: `${heightPct}%` }}
                            />
                          </div>
                          <span className="text-[11px] text-slate-500 whitespace-nowrap">
                            {formatShortDay(d.day)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-2xl border border-[#1e2233] bg-[#0b0d14] p-6 xl:col-span-5">
                  <h2 className="font-display text-base font-semibold text-white">
                    Ringkasan per Kategori
                  </h2>
                  <div className="mt-4 divide-y divide-[#1e2233]">
                    {(stats?.categoryBreakdown || []).map((row) => (
                      <div key={row.name} className="flex items-center justify-between py-2.5 text-xs">
                        <span className="font-medium text-slate-200">{row.name}</span>
                        <span className="font-mono text-slate-400 tabular-nums">
                          {row.video_count} video · {formatNumberFull(row.total_views)} tayangan
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Top Videos Table */}
              <div className="overflow-hidden rounded-2xl border border-[#1e2233] bg-[#0b0d14]">
                <div className="flex items-center justify-between border-b border-[#1e2233] px-6 py-4">
                  <h2 className="font-display text-base font-semibold text-white">
                    5 Video Terpopuler
                  </h2>
                  <button
                    type="button"
                    onClick={() => setTab('videos')}
                    className="text-xs font-medium text-violet-400 hover:text-violet-300"
                  >
                    Kelola semua
                  </button>
                </div>
                {stats?.topVideos.length ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[#1e2233] text-slate-400">
                        <tr>
                          <th className="px-6 py-3 font-medium">Judul</th>
                          <th className="px-4 py-3 font-medium">Kategori</th>
                          <th className="px-4 py-3 text-right font-medium">Penayangan</th>
                          <th className="px-6 py-3 text-right font-medium">Diunggah</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1e2233]">
                        {stats.topVideos.map((v) => (
                          <tr key={v.id} className="hover:bg-[#121521]/60">
                            <td className="px-6 py-3">
                              <Link
                                to={`/watch/${encodeURIComponent(v.slug)}`}
                                className="font-medium text-slate-100 hover:text-violet-300"
                              >
                                {v.title}
                              </Link>
                            </td>
                            <td className="px-4 py-3 text-slate-400">
                              {v.category?.name || 'Umum'}
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-slate-200 tabular-nums">
                              {formatNumberFull(v.view_count)}
                            </td>
                            <td className="px-6 py-3 text-right text-slate-400 whitespace-nowrap">
                              {formatRelativeDate(v.created_at)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="px-6 py-8 text-center text-xs text-slate-500">
                    Belum ada video yang diunggah.
                  </p>
                )}
              </div>
            </div>
          )}

          {tab === 'upload' && (
            <AdminUploadPanel
              categories={categories}
              maxUploadMb={maxUploadMb}
              onUploaded={(created) => {
                setVideos((prev) => [created, ...prev]);
                loadAdminData();
                onRefreshBootstrap();
              }}
              onNotify={onNotify}
            />
          )}

          {tab === 'videos' && (
            <div className="space-y-6">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                  <h2 className="font-display text-2xl font-bold tracking-tight text-white">
                    Kelola Video
                  </h2>
                  <p className="mt-1 text-sm text-slate-400">
                    Sunting judul, deskripsi, thumbnail, status publikasi, atau hapus video beserta berkasnya.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('upload')}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 whitespace-nowrap shrink-0"
                >
                  <Plus className="h-4 w-4" />
                  <span>Unggah Baru</span>
                </button>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-1 rounded-xl bg-[#0b0d14] p-1 border border-[#1e2233]">
                  {([
                    ['all', 'Semua'],
                    ['published', 'Terbit'],
                    ['draft', 'Draf'],
                  ] as const).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setStatusFilter(key)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                        statusFilter === key
                          ? 'bg-white text-[#050508]'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2 rounded-xl border border-[#1e2233] bg-[#0b0d14] px-3 py-1.5 sm:w-72">
                  <Search className="h-4 w-4 text-slate-400 shrink-0" />
                  <input
                    type="search"
                    value={videoSearch}
                    onChange={(e) => setVideoSearch(e.target.value)}
                    placeholder="Cari judul atau slug..."
                    className="h-7 min-w-0 flex-1 bg-transparent text-xs text-white placeholder:text-slate-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="overflow-hidden rounded-2xl border border-[#1e2233] bg-[#0b0d14]">
                {loadingData && videos.length === 0 ? (
                  <div className="px-6 py-16 text-center text-xs text-slate-400">
                    Memuat daftar video...
                  </div>
                ) : filteredVideos.length === 0 ? (
                  <div className="px-6 py-16 text-center">
                    <Film className="mx-auto h-8 w-8 text-slate-500" />
                    <p className="mt-3 text-sm font-semibold text-white">Tidak ada video</p>
                    <p className="mt-1 text-xs text-slate-400">
                      Unggah video pertama Anda atau ubah filter pencarian.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[#1e2233] text-slate-400">
                        <tr>
                          <th className="px-5 py-3.5 font-medium">Video</th>
                          <th className="px-4 py-3.5 font-medium">Status</th>
                          <th className="px-4 py-3.5 text-right font-medium">Tayangan</th>
                          <th className="px-4 py-3.5 text-right font-medium">Ukuran</th>
                          <th className="px-5 py-3.5 text-right font-medium">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1e2233]">
                        {filteredVideos.map((v) => {
                          const thumb = resolveThumbnailSrc(v);
                          const isConfirming = confirmDeleteId === v.id;
                          return (
                            <tr key={v.id} className="hover:bg-[#121521]/50">
                              <td className="px-5 py-3.5">
                                <div className="flex items-center gap-3.5 min-w-[260px]">
                                  <div className="aspect-video w-24 shrink-0 overflow-hidden rounded-lg bg-[#050508]">
                                    {thumb ? (
                                      <img
                                        src={thumb}
                                        alt={v.title}
                                        className="h-full w-full object-cover"
                                      />
                                    ) : (
                                      <div className="flex h-full w-full items-center justify-center text-[10px] text-slate-600">
                                        Video
                                      </div>
                                    )}
                                  </div>
                                  <div className="min-w-0">
                                    <p className="line-clamp-1 font-semibold text-white">
                                      {v.title}
                                    </p>
                                    <p className="mt-0.5 text-[11px] text-slate-400">
                                      {v.category?.name || 'Tanpa kategori'}
                                      {v.is_featured ? ' · Unggulan' : ''}
                                      {v.duration_seconds > 0
                                        ? ` · ${formatDuration(v.duration_seconds)}`
                                        : ''}
                                    </p>
                                    <p className="mt-0.5 truncate font-mono text-[10px] text-slate-500">
                                      /watch/{v.slug}
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 py-3.5 whitespace-nowrap">
                                <span
                                  className={
                                    v.status === 'published'
                                      ? 'font-medium text-emerald-400'
                                      : 'font-medium text-amber-400'
                                  }
                                >
                                  {v.status === 'published' ? 'Terbit' : 'Draf'}
                                </span>
                              </td>
                              <td className="px-4 py-3.5 text-right font-mono text-slate-200 tabular-nums whitespace-nowrap">
                                {formatNumberFull(v.view_count)}
                              </td>
                              <td className="px-4 py-3.5 text-right font-mono text-slate-400 tabular-nums whitespace-nowrap">
                                {formatBytes(v.file_size_bytes)}
                              </td>
                              <td className="px-5 py-3.5 text-right whitespace-nowrap">
                                {isConfirming ? (
                                  <div className="inline-flex items-center gap-2">
                                    <button
                                      type="button"
                                      disabled={deletingId === v.id}
                                      onClick={() => handleDeleteVideo(v)}
                                      className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-rose-500"
                                    >
                                      {deletingId === v.id ? 'Menghapus...' : 'Ya, Hapus'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(null)}
                                      className="rounded-lg border border-[#2d334a] px-2.5 py-1.5 text-[11px] text-slate-300 hover:bg-[#171b29]"
                                    >
                                      Batal
                                    </button>
                                  </div>
                                ) : (
                                  <div className="inline-flex items-center gap-1">
                                    <Link
                                      to={`/watch/${encodeURIComponent(v.slug)}`}
                                      title="Buka halaman pemutar"
                                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-[#171b29] hover:text-white"
                                    >
                                      <ExternalLink className="h-4 w-4" />
                                    </Link>
                                    <button
                                      type="button"
                                      onClick={() => handleCopyLink(v)}
                                      title="Salin tautan video"
                                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-[#171b29] hover:text-white"
                                    >
                                      {copiedId === v.id ? (
                                        <Check className="h-4 w-4 text-emerald-400" />
                                      ) : (
                                        <Copy className="h-4 w-4" />
                                      )}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingVideo(v)}
                                      title="Edit video"
                                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-[#171b29] hover:text-violet-300"
                                    >
                                      <Pencil className="h-4 w-4" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(v.id)}
                                      title="Hapus video"
                                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-500/15 hover:text-rose-400"
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </button>
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'categories' && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-2xl font-bold tracking-tight text-white">
                  Kategori Video
                </h2>
                <p className="mt-1 text-sm text-slate-400">
                  Atur pengelompokan video agar pengunjung lebih mudah menjelajah.
                </p>
              </div>

              <form
                onSubmit={handleAddCategory}
                className="grid grid-cols-1 gap-4 rounded-2xl border border-[#1e2233] bg-[#0b0d14] p-5 sm:grid-cols-12 sm:items-end"
              >
                <div className="sm:col-span-4">
                  <label htmlFor="cat-name" className="block text-xs font-medium text-slate-300">
                    Nama Kategori
                  </label>
                  <input
                    id="cat-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={48}
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="Contoh: Olahraga"
                    className="mt-1.5 w-full rounded-xl border border-[#24293d] bg-[#050508] px-3.5 py-2 text-sm text-white focus:border-violet-500 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-6">
                  <label htmlFor="cat-desc" className="block text-xs font-medium text-slate-300">
                    Deskripsi Singkat
                  </label>
                  <input
                    id="cat-desc"
                    type="text"
                    maxLength={240}
                    value={newCatDesc}
                    onChange={(e) => setNewCatDesc(e.target.value)}
                    placeholder="Keterangan singkat kategori (opsional)"
                    className="mt-1.5 w-full rounded-xl border border-[#24293d] bg-[#050508] px-3.5 py-2 text-sm text-white focus:border-violet-500 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    disabled={addingCat}
                    className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
                  >
                    <FolderPlus className="h-4 w-4" />
                    <span>Tambah</span>
                  </button>
                </div>
              </form>

              <div className="overflow-hidden rounded-2xl border border-[#1e2233] bg-[#0b0d14] divide-y divide-[#1e2233]">
                {categories.map((cat) => (
                  <div
                    key={cat.id}
                    className="flex items-center justify-between gap-4 px-5 py-4"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white">{cat.name}</p>
                      <p className="mt-0.5 text-xs text-slate-400">
                        <span className="font-mono text-slate-500">/{cat.slug}</span>
                        {cat.description ? ` · ${cat.description}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      <span className="font-mono text-xs text-slate-400 tabular-nums">
                        {cat.video_count ?? 0} video
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveCategory(cat)}
                        aria-label={`Hapus kategori ${cat.name}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-500/15 hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'ads' && (
            <AdminAdsPanel
              settings={settings}
              advertisements={advertisements}
              onSettingsUpdated={onSettingsUpdated}
              onAdsUpdated={onAdsUpdated}
              onNotify={onNotify}
            />
          )}

          {tab === 'messages' && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-2xl font-bold tracking-tight text-white">
                  Pesan Masuk
                </h2>
                <p className="mt-1 text-sm text-slate-400">
                  Pesan yang dikirim pengunjung melalui halaman Hubungi Kami.
                </p>
              </div>

              {loadingData && messages.length === 0 ? (
                <div className="rounded-2xl border border-[#1e2233] bg-[#0b0d14] px-6 py-16 text-center text-xs text-slate-400">
                  Memuat kotak masuk...
                </div>
              ) : messages.length === 0 ? (
                <div className="rounded-2xl border border-[#1e2233] bg-[#0b0d14] px-6 py-16 text-center">
                  <Mail className="mx-auto h-8 w-8 text-slate-500" />
                  <p className="mt-3 text-sm font-semibold text-white">Kotak masuk kosong</p>
                  <p className="mt-1 text-xs text-slate-400">
                    Belum ada pesan baru dari pengunjung.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`rounded-2xl border p-5 ${
                        msg.is_read
                          ? 'border-[#1e2233] bg-[#0b0d14]'
                          : 'border-violet-500/40 bg-[#101224]'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-white">
                            {msg.subject}
                            {!msg.is_read && (
                              <span className="ml-2 text-xs font-medium text-violet-300">
                                · Baru
                              </span>
                            )}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-400">
                            {msg.name} ({msg.email}) · {formatRelativeDate(msg.created_at)}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          {!msg.is_read && (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await markMessageRead(msg.id);
                                  setMessages((prev) =>
                                    prev.map((m) => (m.id === msg.id ? { ...m, is_read: true } : m))
                                  );
                                  loadAdminData();
                                } catch (err) {
                                  onNotify(
                                    err instanceof Error ? err.message : 'Gagal menandai pesan.',
                                    'error'
                                  );
                                }
                              }}
                              className="rounded-lg border border-[#2d334a] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#171b29]"
                            >
                              Tandai dibaca
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await deleteAdminMessage(msg.id);
                                setMessages((prev) => prev.filter((m) => m.id !== msg.id));
                                onNotify('Pesan dihapus.');
                                loadAdminData();
                              } catch (err) {
                                onNotify(
                                  err instanceof Error ? err.message : 'Gagal menghapus pesan.',
                                  'error'
                                );
                              }
                            }}
                            aria-label="Hapus pesan"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-500/15 hover:text-rose-400"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                      <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-300">
                        {msg.message}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'guide' && (
            <AdminGuidePanel mode={authStatus.mode} onNotify={onNotify} />
          )}
        </section>
      </div>

      {editingVideo && (
        <AdminEditModal
          video={editingVideo}
          categories={categories}
          onClose={() => setEditingVideo(null)}
          onSaved={(updated) => {
            setVideos((prev) =>
              prev.map((v) => {
                if (v.id === updated.id) return updated;
                if (updated.is_featured && v.is_featured) return { ...v, is_featured: false };
                return v;
              })
            );
            setEditingVideo(null);
            onNotify('Perubahan video berhasil disimpan.');
            loadAdminData();
            onRefreshBootstrap();
          }}
        />
      )}
    </main>
  );
}
