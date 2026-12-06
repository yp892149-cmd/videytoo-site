import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Loader2,
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatDuration, isSafeMediaUrl } from '../lib/format';
import { resolveThumbnailSrc } from './VideoCard';
import type { VideoItem } from '../types';

interface VideoPlayerProps {
  video: VideoItem;
  onViewThreshold?: () => void;
}

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 2];

export function VideoPlayer({ video, onViewThreshold }: VideoPlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const viewReportedRef = useRef(false);

  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(video.duration_seconds || 0);
  const [volume, setVolume] = useState(0.85);
  const [muted, setMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [fullscreen, setFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [speedMenuOpen, setSpeedMenuOpen] = useState(false);

  const posterSrc = resolveThumbnailSrc(video);
  const safeVideoSrc = isSafeMediaUrl(video.video_url) ? video.video_url : '';

  useEffect(() => {
    viewReportedRef.current = false;
    setPlaying(false);
    setBuffering(false);
    setHasError(!safeVideoSrc);
    setCurrentTime(0);
    setDuration(video.duration_seconds || 0);
    setControlsVisible(true);
    setSpeedMenuOpen(false);
  }, [video.id, safeVideoSrc, video.duration_seconds]);

  const scheduleHideControls = useCallback(() => {
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    setControlsVisible(true);
    if (playing) {
      hideTimerRef.current = window.setTimeout(() => {
        setControlsVisible(false);
        setSpeedMenuOpen(false);
      }, 2600);
    }
  }, [playing]);

  useEffect(() => {
    if (!playing) {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
      setControlsVisible(true);
    } else {
      scheduleHideControls();
    }
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
  }, [playing, scheduleHideControls]);

  const togglePlay = useCallback(() => {
    const el = videoRef.current;
    if (!el || hasError) return;
    if (el.paused || el.ended) {
      el.play().catch(() => {
        // Ignore autoplay rejection
      });
    } else {
      el.pause();
    }
  }, [hasError]);

  const toggleMute = useCallback(() => {
    const el = videoRef.current;
    if (!el) return;
    const next = !muted;
    el.muted = next;
    setMuted(next);
  }, [muted]);

  const handleVolumeChange = (val: number) => {
    const el = videoRef.current;
    if (!el) return;
    setVolume(val);
    el.volume = val;
    if (val === 0 && !muted) {
      el.muted = true;
      setMuted(true);
    } else if (val > 0 && muted) {
      el.muted = false;
      setMuted(false);
    }
  };

  const handleSeek = (val: number) => {
    const el = videoRef.current;
    if (!el) return;
    el.currentTime = val;
    setCurrentTime(val);
  };

  const handleSpeedChange = (rate: number) => {
    const el = videoRef.current;
    if (el) el.playbackRate = rate;
    setPlaybackRate(rate);
    setSpeedMenuOpen(false);
  };

  const toggleFullscreen = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;
    if (!document.fullscreenElement) {
      container.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  const togglePiP = async () => {
    const el = videoRef.current;
    if (!el || !document.pictureInPictureEnabled) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await el.requestPictureInPicture();
      }
    } catch {
      // Ignore PiP error
    }
  };

  useEffect(() => {
    const onFsChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Keyboard shortcuts when not focused on an input
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === ' ' || e.key.toLowerCase() === 'k') {
        e.preventDefault();
        togglePlay();
      } else if (e.key.toLowerCase() === 'm') {
        toggleMute();
      } else if (e.key.toLowerCase() === 'f') {
        toggleFullscreen();
      } else if (e.key === 'ArrowRight' && videoRef.current) {
        handleSeek(Math.min(duration, videoRef.current.currentTime + 5));
      } else if (e.key === 'ArrowLeft' && videoRef.current) {
        handleSeek(Math.max(0, videoRef.current.currentTime - 5));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [togglePlay, toggleMute, toggleFullscreen, duration]);

  const handleRetry = () => {
    setHasError(false);
    setBuffering(true);
    videoRef.current?.load();
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      ref={containerRef}
      onMouseMove={scheduleHideControls}
      onMouseLeave={() => playing && setControlsVisible(false)}
      className="group relative aspect-video w-full overflow-hidden rounded-2xl border border-[#1e2233] bg-black select-none"
    >
      {safeVideoSrc && !hasError ? (
        <video
          ref={videoRef}
          key={video.id}
          src={safeVideoSrc}
          poster={posterSrc || undefined}
          playsInline
          preload="metadata"
          onClick={togglePlay}
          onPlay={() => {
            setPlaying(true);
            if (!viewReportedRef.current) {
              viewReportedRef.current = true;
              onViewThreshold?.();
            }
          }}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
          onWaiting={() => setBuffering(true)}
          onCanPlay={() => setBuffering(false)}
          onPlaying={() => setBuffering(false)}
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) setDuration(d);
            e.currentTarget.volume = volume;
          }}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          onError={() => {
            setBuffering(false);
            setPlaying(false);
            setHasError(true);
          }}
          className="h-full w-full cursor-pointer object-contain bg-black"
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center bg-[#090b12] p-6 text-center">
          <AlertCircle className="h-10 w-10 text-rose-400" />
          <p className="mt-3 text-sm font-semibold text-white">Video tidak dapat diputar</p>
          <p className="mt-1 max-w-md text-xs text-slate-400">
            Format media tidak didukung oleh browser Anda atau berkas video sedang tidak tersedia.
          </p>
          <button
            type="button"
            onClick={handleRetry}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Muat Ulang
          </button>
        </div>
      )}

      {/* Buffering spinner */}
      {buffering && !hasError && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/30">
          <Loader2 className="h-10 w-10 animate-spin text-violet-400" />
        </div>
      )}

      {/* Center play button when paused */}
      {!playing && !buffering && !hasError && (
        <button
          type="button"
          onClick={togglePlay}
          aria-label="Putar video"
          className="absolute inset-0 flex items-center justify-center bg-black/25 transition-colors hover:bg-black/35"
        >
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-violet-600 to-blue-600 text-white shadow-2xl transition-transform duration-150 hover:scale-105 sm:h-20 sm:w-20">
            <Play className="h-7 w-7 fill-current ml-1 sm:h-8 sm:w-8" />
          </span>
        </button>
      )}

      {/* Custom sleek bottom control bar */}
      {!hasError && (
        <div
          className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/55 to-transparent px-3 pb-3 pt-10 transition-opacity duration-200 sm:px-4 ${
            controlsVisible ? 'opacity-100' : 'pointer-events-none opacity-0'
          }`}
        >
          {/* Progress Scrubber */}
          <div className="relative mb-2.5 flex items-center">
            <div className="pointer-events-none absolute inset-x-0 h-1 overflow-hidden rounded-full bg-white/20">
              <div
                className="h-full bg-gradient-to-r from-violet-500 to-blue-500"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <input
              type="range"
              min={0}
              max={duration || 100}
              step={0.1}
              value={currentTime}
              onChange={(e) => handleSeek(Number(e.target.value))}
              aria-label="Posisi waktu video"
              className="vt-range relative z-10 h-4 w-full"
            />
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={togglePlay}
                aria-label={playing ? 'Jeda' : 'Putar'}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-white hover:bg-white/10 transition-colors"
              >
                {playing ? (
                  <Pause className="h-4.5 w-4.5 fill-current" />
                ) : (
                  <Play className="h-4.5 w-4.5 fill-current ml-0.5" />
                )}
              </button>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={toggleMute}
                  aria-label={muted ? 'Nyalakan suara' : 'Bisukan suara'}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-white hover:bg-white/10 transition-colors"
                >
                  {muted || volume === 0 ? (
                    <VolumeX className="h-4.5 w-4.5" />
                  ) : (
                    <Volume2 className="h-4.5 w-4.5" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={muted ? 0 : volume}
                  onChange={(e) => handleVolumeChange(Number(e.target.value))}
                  aria-label="Volume suara"
                  className="vt-range hidden w-20 sm:block"
                />
              </div>

              <span className="font-mono text-xs text-slate-200 tabular-nums whitespace-nowrap">
                {formatDuration(currentTime)} / {formatDuration(duration)}
              </span>
            </div>

            <div className="relative flex items-center gap-1 sm:gap-2">
              <button
                type="button"
                onClick={() => setSpeedMenuOpen((p) => !p)}
                className="inline-flex h-8 items-center justify-center rounded-lg px-2 font-mono text-xs font-medium text-slate-200 hover:bg-white/10 transition-colors tabular-nums"
                aria-label="Kecepatan putar"
              >
                {playbackRate}x
              </button>

              {speedMenuOpen && (
                <div className="absolute bottom-11 right-16 z-30 w-24 rounded-lg border border-[#2d334a] bg-[#0c0f18]/95 py-1 shadow-xl backdrop-blur">
                  {SPEED_OPTIONS.map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      onClick={() => handleSpeedChange(rate)}
                      className={`flex w-full items-center justify-between px-3 py-1.5 font-mono text-xs transition-colors ${
                        playbackRate === rate
                          ? 'bg-violet-600/25 text-violet-300'
                          : 'text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <span>{rate}x</span>
                    </button>
                  ))}
                </div>
              )}

              {typeof document !== 'undefined' && document.pictureInPictureEnabled && (
                <button
                  type="button"
                  onClick={togglePiP}
                  aria-label="Picture in Picture"
                  className="hidden sm:inline-flex h-9 w-9 items-center justify-center rounded-lg text-white hover:bg-white/10 transition-colors"
                >
                  <PictureInPicture2 className="h-4 w-4" />
                </button>
              )}

              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label={fullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-white hover:bg-white/10 transition-colors"
              >
                {fullscreen ? (
                  <Minimize className="h-4.5 w-4.5" />
                ) : (
                  <Maximize className="h-4.5 w-4.5" />
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
