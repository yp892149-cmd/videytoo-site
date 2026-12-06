import React, { useState } from 'react';
import { Play } from 'lucide-react';
import { Link } from '../lib/router';
import { formatDuration, formatRelativeDate, formatViews, isSafeMediaUrl } from '../lib/format';
import type { VideoItem } from '../types';

// Local static asset fallback mapping for bundled showcase thumbnails
const STATIC_THUMB_MAP: Record<string, string> = {
  'jakarta-blue-hour.jpg': '/src/assets/images/thumb_hero_jakarta_1796567643176.jpg',
  'bromo-fajar.jpg': '/src/assets/images/thumb_bromo_sunrise_1796567643318.jpg',
  'desain-suara-film.jpg': '/src/assets/images/thumb_audio_studio_1796567644710.jpg',
  'color-grading-studio.jpg': '/src/assets/images/thumb_tech_setup_1796567646765.jpg',
  'raja-ampat-aerial.jpg': '/src/assets/images/thumb_raja_ampat_1796567646635.jpg',
  'kopi-seduh-manual.jpg': '/src/assets/images/thumb_street_coffee_1796567647923.jpg',
};

export function resolveThumbnailSrc(video: VideoItem): string {
  if (video.thumbnail_url && isSafeMediaUrl(video.thumbnail_url)) {
    return video.thumbnail_url;
  }
  if (video.thumbnail_path && STATIC_THUMB_MAP[video.thumbnail_path]) {
    return STATIC_THUMB_MAP[video.thumbnail_path];
  }
  return '';
}

interface VideoThumbnailProps {
  video: VideoItem;
  className?: string;
  showDuration?: boolean;
  priority?: boolean;
}

export function VideoThumbnail({
  video,
  className = '',
  showDuration = true,
  priority = false,
}: VideoThumbnailProps) {
  const initialSrc = resolveThumbnailSrc(video);
  const [src, setSrc] = useState(initialSrc);
  const [failed, setFailed] = useState(!initialSrc);

  React.useEffect(() => {
    const next = resolveThumbnailSrc(video);
    setSrc(next);
    setFailed(!next);
  }, [video.thumbnail_url, video.thumbnail_path]);

  const handleError = () => {
    const fallback = video.thumbnail_path ? STATIC_THUMB_MAP[video.thumbnail_path] : '';
    if (fallback && src !== fallback) {
      setSrc(fallback);
    } else {
      setFailed(true);
    }
  };

  return (
    <div
      className={`relative aspect-video w-full overflow-hidden rounded-xl bg-[#0e111a] ${className}`}
    >
      {!failed && src ? (
        <img
          src={src}
          alt={`Thumbnail video ${video.title}`}
          referrerPolicy="no-referrer"
          loading={priority ? 'eager' : 'lazy'}
          onError={handleError}
          className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#141126] via-[#0d1020] to-[#0a1428] p-4 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-violet-300">
            <Play className="h-5 w-5 fill-current ml-0.5" />
          </div>
          <span className="mt-2.5 line-clamp-2 max-w-[200px] text-xs font-medium text-slate-300">
            {video.title}
          </span>
        </div>
      )}

      {/* Subtle hover play affordance */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/0 opacity-0 transition-opacity duration-200 group-hover:bg-black/25 group-hover:opacity-100"
      >
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-violet-600/95 text-white shadow-lg">
          <Play className="h-5 w-5 fill-current ml-0.5" />
        </span>
      </div>

      {/* Clean monospace duration readout */}
      {showDuration && video.duration_seconds > 0 && (
        <span className="pointer-events-none absolute bottom-2 right-2 rounded-md bg-black/80 px-1.5 py-0.5 font-mono text-[11px] font-medium text-white tabular-nums">
          {formatDuration(video.duration_seconds)}
        </span>
      )}
    </div>
  );
}

interface VideoCardProps {
  video: VideoItem;
  layout?: 'grid' | 'compact' | 'ranked';
  rank?: number;
}

export function VideoCard({ video, layout = 'grid', rank }: VideoCardProps) {
  const watchPath = `/watch/${encodeURIComponent(video.slug)}`;

  if (layout === 'compact') {
    return (
      <Link
        to={watchPath}
        className="group flex items-start gap-3.5 rounded-xl p-1.5 -mx-1.5 transition-colors duration-150 hover:bg-[#121521]"
      >
        <div className="w-40 shrink-0 sm:w-44">
          <VideoThumbnail video={video} className="rounded-lg" />
        </div>
        <div className="min-w-0 flex-1 py-0.5">
          <h4 className="line-clamp-2 text-sm font-semibold leading-snug text-slate-100 group-hover:text-violet-300 transition-colors">
            {video.title}
          </h4>
          <p className="mt-1.5 text-xs text-slate-400 truncate">
            {video.category?.name || 'Umum'}
          </p>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 tabular-nums">
            <span>{formatViews(video.view_count)} tayangan</span>
            <span aria-hidden="true">·</span>
            <span>{formatRelativeDate(video.created_at)}</span>
          </p>
        </div>
      </Link>
    );
  }

  if (layout === 'ranked') {
    const rankStr = String(rank || 1).padStart(2, '0');
    return (
      <Link
        to={watchPath}
        className="group grid grid-cols-1 gap-4 border-b border-[#1e2233] py-6 transition-colors duration-150 hover:bg-[#0b0d14]/70 sm:grid-cols-12 sm:items-center sm:px-3 sm:-mx-3 sm:rounded-xl sm:border-b"
      >
        <div className="hidden sm:flex sm:col-span-1 items-center justify-center">
          <span
            className={`font-display text-2xl font-bold tabular-nums ${
              rank && rank <= 3 ? 'text-violet-400' : 'text-slate-600'
            }`}
          >
            {rankStr}
          </span>
        </div>
        <div className="sm:col-span-4 lg:col-span-3">
          <VideoThumbnail video={video} />
        </div>
        <div className="sm:col-span-7 lg:col-span-8 min-w-0">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span className="sm:hidden font-mono font-semibold text-violet-400 tabular-nums">
              {rankStr}.
            </span>
            <span>{video.category?.name || 'Umum'}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{formatViews(video.view_count)} tayangan</span>
            <span aria-hidden="true">·</span>
            <span>{formatRelativeDate(video.created_at)}</span>
          </div>
          <h3 className="mt-1.5 text-lg font-semibold leading-snug text-white group-hover:text-violet-300 transition-colors sm:text-xl">
            {video.title}
          </h3>
          {video.description && (
            <p className="mt-2 line-clamp-2 max-w-2xl text-sm leading-relaxed text-slate-400">
              {video.description}
            </p>
          )}
        </div>
      </Link>
    );
  }

  return (
    <Link to={watchPath} className="group block focus-visible:rounded-xl">
      <VideoThumbnail video={video} />
      <div className="mt-3 space-y-1">
        <h3 className="line-clamp-2 text-[15px] font-semibold leading-snug text-slate-100 group-hover:text-violet-300 transition-colors">
          {video.title}
        </h3>
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-400">
          <span>{video.category?.name || 'Umum'}</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span className="tabular-nums">{formatViews(video.view_count)} tayangan</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span>{formatRelativeDate(video.created_at)}</span>
        </div>
      </div>
    </Link>
  );
}

export function VideoGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="animate-pulse">
          <div className="aspect-video w-full rounded-xl bg-[#121521]" />
          <div className="mt-3 h-4 w-11/12 rounded bg-[#121521]" />
          <div className="mt-2 h-3.5 w-2/3 rounded bg-[#0e111a]" />
        </div>
      ))}
    </div>
  );
}
