import React, { useState } from 'react';
import { Check, Copy, Share2 } from 'lucide-react';
import { getShareUrl } from '../lib/format';

interface ShareBarProps {
  slug: string;
  title: string;
  onNotify?: (msg: string) => void;
}

export function ShareBar({ slug, title, onNotify }: ShareBarProps) {
  const [copied, setCopied] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const shareUrl = getShareUrl(slug);
  const encodedUrl = encodeURIComponent(shareUrl);
  const encodedText = encodeURIComponent(`Tonton "${title}" di VIDEYTOO`);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      onNotify?.('Tautan video berhasil disalin.');
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback copy via temporary input
      const el = document.createElement('textarea');
      el.value = shareUrl;
      el.setAttribute('readonly', '');
      el.style.position = 'fixed';
      el.style.opacity = '0';
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      setCopied(true);
      onNotify?.('Tautan video berhasil disalin.');
      window.setTimeout(() => setCopied(false), 2200);
    }
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title,
          text: `Tonton "${title}" di VIDEYTOO`,
          url: shareUrl,
        });
        return;
      } catch {
        // User cancelled or unsupported inside iframe — fall back to menu toggle
      }
    }
    setMenuOpen((prev) => !prev);
  };

  const whatsappHref = `https://wa.me/?text=${encodedText}%20${encodedUrl}`;
  const telegramHref = `https://t.me/share/url?url=${encodedUrl}&text=${encodedText}`;
  const facebookHref = `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`;

  return (
    <div className="relative flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={handleCopy}
        className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#2d334a] bg-[#121521] px-4 py-2 text-xs font-semibold text-white hover:border-violet-500/70 hover:bg-[#191d2d] transition-colors whitespace-nowrap shrink-0"
      >
        {copied ? (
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

      <button
        type="button"
        onClick={handleNativeShare}
        className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 transition-colors whitespace-nowrap shrink-0"
        aria-expanded={menuOpen}
      >
        <Share2 className="h-4 w-4" />
        <span>Bagikan</span>
      </button>

      {/* Direct social links visible on wider screens or inside dropdown */}
      {menuOpen && (
        <div className="mt-2 w-full rounded-xl border border-[#2d334a] bg-[#0e111a] p-4 shadow-2xl sm:absolute sm:right-0 sm:top-full sm:z-30 sm:mt-2 sm:w-80">
          <p className="text-xs font-semibold text-white">Bagikan video ini</p>
          <div className="mt-3 grid grid-cols-3 gap-2">
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[40px] items-center justify-center rounded-lg border border-[#24293d] bg-[#121521] px-2 text-xs font-medium text-slate-200 hover:border-emerald-500/60 hover:text-white transition-colors"
            >
              WhatsApp
            </a>
            <a
              href={facebookHref}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[40px] items-center justify-center rounded-lg border border-[#24293d] bg-[#121521] px-2 text-xs font-medium text-slate-200 hover:border-blue-500/60 hover:text-white transition-colors"
            >
              Facebook
            </a>
            <a
              href={telegramHref}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[40px] items-center justify-center rounded-lg border border-[#24293d] bg-[#121521] px-2 text-xs font-medium text-slate-200 hover:border-sky-500/60 hover:text-white transition-colors"
            >
              Telegram
            </a>
          </div>
          <div className="mt-3 flex items-center gap-2 rounded-lg border border-[#1e2233] bg-[#050508] px-2.5 py-2">
            <input
              type="text"
              readOnly
              value={shareUrl}
              onFocus={(e) => e.target.select()}
              aria-label="URL unik video"
              className="min-w-0 flex-1 bg-transparent font-mono text-[11px] text-slate-300 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleCopy}
              className="rounded-md bg-violet-600/20 px-2.5 py-1 text-[11px] font-semibold text-violet-300 hover:bg-violet-600/30 transition-colors whitespace-nowrap shrink-0"
            >
              {copied ? 'Disalin' : 'Salin'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
