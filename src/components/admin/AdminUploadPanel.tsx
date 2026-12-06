import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Film,
  Image as ImageIcon,
  Upload,
  X,
} from 'lucide-react';
import { formatBytes, formatDuration, getShareUrl } from '../../lib/format';
import { Link } from '../../lib/router';
import { uploadVideo } from '../../services/api';
import type { Category, VideoItem, VideoStatus } from '../../types';

interface AdminUploadPanelProps {
  categories: Category[];
  maxUploadMb: number;
  onUploaded: (video: VideoItem) => void;
  onNotify: (text: string, tone?: 'success' | 'error') => void;
}

const ACCEPTED_VIDEO_TYPES = [
  'video/mp4',
  'video/webm',
  'video/ogg',
  'video/quicktime',
  'video/x-matroska',
];
const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

export function AdminUploadPanel({
  categories,
  maxUploadMb,
  onUploaded,
  onNotify,
}: AdminUploadPanelProps) {
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const thumbInputRef = useRef<HTMLInputElement | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);

  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState<string>('');
  const [durationSeconds, setDurationSeconds] = useState<number>(0);

  const [thumbFile, setThumbFile] = useState<File | null>(null);
  const [thumbPreviewUrl, setThumbPreviewUrl] = useState<string>('');

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState(categories[0]?.id || '');
  const [isFeatured, setIsFeatured] = useState(false);
  const [status, setStatus] = useState<VideoStatus>('published');

  const [dragOver, setDragOver] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [loadedBytes, setLoadedBytes] = useState(0);
  const [totalBytes, setTotalBytes] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [uploadedVideo, setUploadedVideo] = useState<VideoItem | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!categoryId && categories.length > 0) {
      setCategoryId(categories[0].id);
    }
  }, [categories, categoryId]);

  useEffect(() => {
    return () => {
      if (videoPreviewUrl) URL.revokeObjectURL(videoPreviewUrl);
      if (thumbPreviewUrl) URL.revokeObjectURL(thumbPreviewUrl);
    };
  }, [videoPreviewUrl, thumbPreviewUrl]);

  const selectVideoFile = (file: File | null) => {
    setError(null);
    setUploadedVideo(null);
    if (!file) return;

    const extOk = /\.(mp4|webm|ogv|ogg|mov|mkv)$/i.test(file.name);
    if (!ACCEPTED_VIDEO_TYPES.includes(file.type.toLowerCase()) && !extOk) {
      setError('Format video tidak didukung. Gunakan MP4, WebM, OGG, MOV, atau MKV.');
      return;
    }

    const maxBytes = maxUploadMb * 1024 * 1024;
    if (file.size > maxBytes) {
      setError(`Ukuran video (${formatBytes(file.size)}) melebihi batas maksimal ${maxUploadMb} MB.`);
      return;
    }

    if (videoPreviewUrl) URL.revokeObjectURL(videoPreviewUrl);
    const objUrl = URL.createObjectURL(file);
    setVideoFile(file);
    setVideoPreviewUrl(objUrl);
    setDurationSeconds(0);

    if (!title.trim()) {
      const cleaned = file.name
        .replace(/\.[^.]+$/, '')
        .replace(/[-_]+/g, ' ')
        .trim();
      setTitle(cleaned.slice(0, 120));
    }
  };

  const selectThumbFile = (file: File | null) => {
    setError(null);
    if (!file) return;
    if (!ACCEPTED_IMAGE_TYPES.includes(file.type.toLowerCase())) {
      setError('Format thumbnail harus JPG, PNG, atau WebP.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('Ukuran thumbnail maksimal 10 MB.');
      return;
    }
    if (thumbPreviewUrl) URL.revokeObjectURL(thumbPreviewUrl);
    setThumbFile(file);
    setThumbPreviewUrl(URL.createObjectURL(file));
  };

  const captureFrameAsThumbnail = () => {
    const v = previewVideoRef.current;
    if (!v || v.videoWidth === 0 || v.videoHeight === 0) {
      onNotify('Tunggu hingga pratinjau video selesai dimuat.', 'error');
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = Math.min(1280, v.videoWidth);
    canvas.height = Math.round((canvas.width / v.videoWidth) * v.videoHeight);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const captured = new File([blob], 'thumbnail-frame.jpg', { type: 'image/jpeg' });
        selectThumbFile(captured);
        onNotify('Frame video berhasil diambil sebagai thumbnail.');
      },
      'image/jpeg',
      0.88
    );
  };

  const resetForm = () => {
    if (videoPreviewUrl) URL.revokeObjectURL(videoPreviewUrl);
    if (thumbPreviewUrl) URL.revokeObjectURL(thumbPreviewUrl);
    setVideoFile(null);
    setVideoPreviewUrl('');
    setDurationSeconds(0);
    setThumbFile(null);
    setThumbPreviewUrl('');
    setTitle('');
    setDescription('');
    setIsFeatured(false);
    setStatus('published');
    setProgressPct(0);
    setLoadedBytes(0);
    setTotalBytes(0);
    setError(null);
    if (videoInputRef.current) videoInputRef.current.value = '';
    if (thumbInputRef.current) thumbInputRef.current.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!videoFile) {
      setError('Pilih file video terlebih dahulu.');
      return;
    }
    if (title.trim().length < 3) {
      setError('Judul video minimal 3 karakter.');
      return;
    }

    setUploading(true);
    setProgressPct(1);
    setLoadedBytes(0);
    setTotalBytes(videoFile.size);

    try {
      const created = await uploadVideo({
        videoFile,
        thumbnailFile: thumbFile,
        title: title.trim(),
        description: description.trim(),
        category_id: categoryId,
        duration_seconds: durationSeconds,
        is_featured: isFeatured,
        status,
        onProgress: (pct, loaded, total) => {
          setProgressPct(pct);
          setLoadedBytes(loaded);
          setTotalBytes(total);
        },
      });
      setUploadedVideo(created);
      onUploaded(created);
      onNotify(
        status === 'published'
          ? 'Video berhasil diunggah dan langsung tampil di beranda.'
          : 'Video berhasil disimpan sebagai draf.'
      );
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunggah video.');
    } finally {
      setUploading(false);
    }
  };

  const handleCopyUploadedUrl = async () => {
    if (!uploadedVideo) return;
    try {
      await navigator.clipboard.writeText(getShareUrl(uploadedVideo.slug));
      setCopied(true);
      onNotify('Tautan video berhasil disalin.');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotify('Gagal menyalin tautan.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold tracking-tight text-white">
          Unggah Video Baru
        </h2>
        <p className="mt-1 text-sm text-slate-400">
          File video disimpan langsung ke object storage (bukan di dalam database). Format didukung: MP4, WebM, MOV, OGG, MKV hingga{' '}
          <span className="font-mono text-slate-200 tabular-nums">{maxUploadMb} MB</span>.
        </p>
      </div>

      {uploadedVideo && (
        <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
              <div>
                <p className="text-sm font-semibold text-white">
                  Berhasil diunggah: {uploadedVideo.title}
                </p>
                <p className="mt-1 font-mono text-xs text-emerald-200/80 break-all">
                  {getShareUrl(uploadedVideo.slug)}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopyUploadedUrl}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-black/30 px-3 py-2 text-xs font-semibold text-white hover:bg-black/50"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? 'Disalin' : 'Salin Link'}</span>
              </button>
              <Link
                to={`/watch/${encodeURIComponent(uploadedVideo.slug)}`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Tonton</span>
              </Link>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-4 text-sm text-rose-200">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left: Video & Thumbnail dropzones */}
        <div className="space-y-6 lg:col-span-5">
          <div>
            <label className="block text-xs font-semibold text-slate-200">
              File Video *
            </label>
            {!videoFile ? (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  const dropped = e.dataTransfer.files?.[0];
                  if (dropped) selectVideoFile(dropped);
                }}
                onClick={() => videoInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    videoInputRef.current?.click();
                  }
                }}
                className={`mt-2 flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-12 text-center transition-colors ${
                  dragOver
                    ? 'border-violet-400 bg-violet-600/10'
                    : 'border-[#2d334a] bg-[#0b0d14] hover:border-violet-500/70'
                }`}
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-violet-600/15 text-violet-400">
                  <Upload className="h-6 w-6" />
                </div>
                <p className="mt-4 text-sm font-semibold text-white">
                  Seret file video atau klik untuk memilih
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  MP4, WebM, MOV, OGG · Maks. {maxUploadMb} MB
                </p>
              </div>
            ) : (
              <div className="mt-2 overflow-hidden rounded-2xl border border-[#24293d] bg-[#0b0d14]">
                <video
                  ref={previewVideoRef}
                  src={videoPreviewUrl}
                  controls
                  muted
                  preload="metadata"
                  onLoadedMetadata={(e) => {
                    const d = e.currentTarget.duration;
                    if (Number.isFinite(d) && d > 0) setDurationSeconds(Math.round(d));
                  }}
                  className="aspect-video w-full bg-black object-contain"
                />
                <div className="flex items-center justify-between gap-3 border-t border-[#1e2233] px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-white">{videoFile.name}</p>
                    <p className="mt-0.5 font-mono text-[11px] text-slate-400 tabular-nums">
                      {formatBytes(videoFile.size)}
                      {durationSeconds > 0 ? ` · ${formatDuration(durationSeconds)}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={captureFrameAsThumbnail}
                      disabled={uploading}
                      title="Ambil frame saat ini sebagai thumbnail"
                      className="inline-flex items-center gap-1 rounded-lg border border-[#2d334a] bg-[#121521] px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:border-violet-500/70"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      <span>Ambil Frame</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (videoPreviewUrl) URL.revokeObjectURL(videoPreviewUrl);
                        setVideoFile(null);
                        setVideoPreviewUrl('');
                        setDurationSeconds(0);
                        if (videoInputRef.current) videoInputRef.current.value = '';
                      }}
                      disabled={uploading}
                      aria-label="Hapus pilihan video"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            )}
            <input
              ref={videoInputRef}
              type="file"
              accept="video/mp4,video/webm,video/ogg,video/quicktime,.mp4,.webm,.mov,.ogv,.mkv"
              onChange={(e) => selectVideoFile(e.target.files?.[0] || null)}
              className="hidden"
            />
          </div>

          {/* Thumbnail Uploader */}
          <div>
            <label className="block text-xs font-semibold text-slate-200">
              Thumbnail Video (Rasio 16:9 direkomendasikan)
            </label>
            {!thumbPreviewUrl ? (
              <button
                type="button"
                onClick={() => thumbInputRef.current?.click()}
                disabled={uploading}
                className="mt-2 flex w-full items-center justify-center gap-3 rounded-xl border border-dashed border-[#2d334a] bg-[#0b0d14] px-4 py-6 text-xs font-medium text-slate-300 hover:border-violet-500/70 hover:text-white transition-colors"
              >
                <ImageIcon className="h-4 w-4 text-slate-400" />
                <span>Unggah JPG, PNG, atau WebP (Maks. 10 MB)</span>
              </button>
            ) : (
              <div className="relative mt-2 overflow-hidden rounded-xl border border-[#24293d]">
                <img
                  src={thumbPreviewUrl}
                  alt="Pratinjau thumbnail"
                  className="aspect-video w-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => {
                    URL.revokeObjectURL(thumbPreviewUrl);
                    setThumbFile(null);
                    setThumbPreviewUrl('');
                    if (thumbInputRef.current) thumbInputRef.current.value = '';
                  }}
                  disabled={uploading}
                  className="absolute right-2 top-2 rounded-lg bg-black/75 p-1.5 text-white hover:bg-rose-600 transition-colors"
                  aria-label="Hapus thumbnail"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}
            <input
              ref={thumbInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
              onChange={(e) => selectThumbFile(e.target.files?.[0] || null)}
              className="hidden"
            />
          </div>
        </div>

        {/* Right: Metadata Fields */}
        <div className="space-y-5 rounded-2xl border border-[#1e2233] bg-[#0b0d14] p-6 lg:col-span-7">
          <div>
            <label htmlFor="up-title" className="block text-xs font-medium text-slate-300">
              Judul Video *
            </label>
            <input
              id="up-title"
              type="text"
              required
              minLength={3}
              maxLength={160}
              disabled={uploading}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Dokumentasi Perjalanan Malam di Kota Bandung"
              className="mt-1.5 w-full rounded-xl border border-[#24293d] bg-[#050508] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
            />
            <p className="mt-1 text-right font-mono text-[11px] text-slate-500 tabular-nums">
              {title.length}/160
            </p>
          </div>

          <div>
            <label htmlFor="up-desc" className="block text-xs font-medium text-slate-300">
              Deskripsi Video
            </label>
            <textarea
              id="up-desc"
              rows={5}
              maxLength={5000}
              disabled={uploading}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ceritakan ringkasan, latar belakang, atau informasi penting tentang video ini..."
              className="mt-1.5 w-full rounded-xl border border-[#24293d] bg-[#050508] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="up-cat" className="block text-xs font-medium text-slate-300">
                Kategori
              </label>
              <select
                id="up-cat"
                disabled={uploading}
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#24293d] bg-[#050508] px-3.5 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
              >
                <option value="">Tanpa Kategori</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="up-status" className="block text-xs font-medium text-slate-300">
                Status Publikasi
              </label>
              <select
                id="up-status"
                disabled={uploading}
                value={status}
                onChange={(e) => setStatus(e.target.value as VideoStatus)}
                className="mt-1.5 w-full rounded-xl border border-[#24293d] bg-[#050508] px-3.5 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
              >
                <option value="published">Publikasikan langsung</option>
                <option value="draft">Simpan sebagai draf</option>
              </select>
            </div>
          </div>

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#1e2233] bg-[#070910] p-3.5">
            <input
              type="checkbox"
              disabled={uploading}
              checked={isFeatured}
              onChange={(e) => setIsFeatured(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-[#2d334a] bg-[#050508] accent-violet-600"
            />
            <span className="text-xs leading-relaxed text-slate-300">
              <strong className="font-semibold text-white">Jadikan Video Unggulan di Beranda</strong>
              <br />
              Menampilkan video ini sebagai banner hero utama pada halaman depan VIDEYTOO.
            </span>
          </label>

          {/* Live Upload Progress Bar */}
          {uploading && (
            <div className="rounded-xl border border-violet-500/35 bg-violet-500/10 p-4">
              <div className="flex items-center justify-between text-xs font-medium text-white">
                <span>Mengunggah video ke penyimpanan...</span>
                <span className="font-mono tabular-nums">{progressPct}%</span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-black/50">
                <div
                  className="h-full bg-gradient-to-r from-violet-500 to-blue-500 transition-all duration-150"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <p className="mt-1.5 font-mono text-[11px] text-slate-300 tabular-nums">
                {formatBytes(loadedBytes)} / {formatBytes(totalBytes)}
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[#1e2233] pt-4">
            <button
              type="button"
              disabled={uploading}
              onClick={resetForm}
              className="min-h-[42px] rounded-xl border border-[#24293d] px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-[#121521] hover:text-white disabled:opacity-50"
            >
              Reset
            </button>
            <button
              type="submit"
              disabled={uploading || !videoFile}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-6 py-2 text-sm font-semibold text-white hover:from-violet-500 hover:to-blue-500 disabled:opacity-50 transition-colors"
            >
              <Film className="h-4 w-4" />
              <span>{uploading ? `Mengunggah (${progressPct}%)...` : 'Unggah Video'}</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
