import React, { useEffect, useRef, useState } from 'react';
import { Image as ImageIcon, Save, X } from 'lucide-react';
import { resolveThumbnailSrc } from '../VideoCard';
import { updateVideo } from '../../services/api';
import type { Category, VideoItem, VideoStatus } from '../../types';

interface AdminEditModalProps {
  video: VideoItem;
  categories: Category[];
  onClose: () => void;
  onSaved: (updated: VideoItem) => void;
}

export function AdminEditModal({
  video,
  categories,
  onClose,
  onSaved,
}: AdminEditModalProps) {
  const thumbRef = useRef<HTMLInputElement | null>(null);
  const [title, setTitle] = useState(video.title);
  const [description, setDescription] = useState(video.description);
  const [categoryId, setCategoryId] = useState(video.category_id || '');
  const [isFeatured, setIsFeatured] = useState(video.is_featured);
  const [status, setStatus] = useState<VideoStatus>(video.status);
  const [thumbFile, setThumbFile] = useState<File | null>(null);
  const [thumbPreview, setThumbPreview] = useState(resolveThumbnailSrc(video));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleThumbPick = (file: File | null) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type.toLowerCase())) {
      setError('Thumbnail harus berupa JPG, PNG, atau WebP.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('Ukuran thumbnail maksimal 10 MB.');
      return;
    }
    setError(null);
    setThumbFile(file);
    setThumbPreview(URL.createObjectURL(file));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const updated = await updateVideo(video.id, {
        title: title.trim(),
        description: description.trim(),
        category_id: categoryId || null,
        is_featured: isFeatured,
        status,
        thumbnailFile: thumbFile,
      });
      onSaved(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui video.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-video-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#2d334a] bg-[#0b0d14] p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#1e2233] pb-4">
          <h3 id="edit-video-title" className="font-display text-lg font-bold text-white">
            Edit Detail Video
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-[#171b29] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="ed-title" className="block text-xs font-medium text-slate-300">
              Judul Video
            </label>
            <input
              id="ed-title"
              type="text"
              required
              minLength={3}
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[#24293d] bg-[#050508] px-3.5 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="ed-desc" className="block text-xs font-medium text-slate-300">
              Deskripsi
            </label>
            <textarea
              id="ed-desc"
              rows={4}
              maxLength={5000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[#24293d] bg-[#050508] px-3.5 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="ed-cat" className="block text-xs font-medium text-slate-300">
                Kategori
              </label>
              <select
                id="ed-cat"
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
              <label htmlFor="ed-status" className="block text-xs font-medium text-slate-300">
                Status
              </label>
              <select
                id="ed-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as VideoStatus)}
                className="mt-1.5 w-full rounded-xl border border-[#24293d] bg-[#050508] px-3.5 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
              >
                <option value="published">Terbit (Publik)</option>
                <option value="draft">Draf (Tersembunyi)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300">Thumbnail</label>
            <div className="mt-1.5 flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="aspect-video w-40 shrink-0 overflow-hidden rounded-lg border border-[#24293d] bg-[#050508]">
                {thumbPreview ? (
                  <img
                    src={thumbPreview}
                    alt="Thumbnail saat ini"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-xs text-slate-500">
                    Kosong
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => thumbRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-xl border border-[#2d334a] bg-[#121521] px-4 py-2 text-xs font-medium text-slate-200 hover:border-violet-500/70"
              >
                <ImageIcon className="h-4 w-4" />
                <span>{thumbFile ? thumbFile.name : 'Ganti Thumbnail'}</span>
              </button>
              <input
                ref={thumbRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => handleThumbPick(e.target.files?.[0] || null)}
                className="hidden"
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 pt-1 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={isFeatured}
              onChange={(e) => setIsFeatured(e.target.checked)}
              className="h-4 w-4 rounded accent-violet-600"
            />
            <span>Tampilkan sebagai video unggulan di beranda</span>
          </label>

          <div className="flex items-center justify-end gap-3 border-t border-[#1e2233] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#24293d] px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-[#121521]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{saving ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
