import React, { useEffect, useRef } from 'react';
import { isValidAdSensePublisherId, isValidAdSlotId } from '../lib/format';
import type { AdPlacement, Advertisement, SiteSettings } from '../types';

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

let loadedPublisherScript: string | null = null;

function ensureAdSenseScript(publisherId: string): void {
  if (typeof document === 'undefined') return;
  if (loadedPublisherScript === publisherId) return;
  const existing = document.querySelector<HTMLScriptElement>(
    'script[data-videytoo-adsense="true"]'
  );
  if (existing) {
    loadedPublisherScript = publisherId;
    return;
  }
  const script = document.createElement('script');
  script.async = true;
  script.crossOrigin = 'anonymous';
  script.dataset.videytooAdsense = 'true';
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(publisherId)}`;
  document.head.appendChild(script);
  loadedPublisherScript = publisherId;
}

interface AdSlotProps {
  placement: AdPlacement;
  advertisements: Advertisement[];
  settings: SiteSettings;
  className?: string;
}

const PLACEMENT_HEIGHT: Record<AdPlacement, string> = {
  home_banner: 'min-h-[84px]',
  home_infeed: 'min-h-[96px]',
  watch_below_player: 'min-h-[88px]',
  watch_sidebar: 'min-h-[220px]',
  trending_banner: 'min-h-[84px]',
};

/**
 * Policy-compliant Google AdSense container.
 * - Never renders fake clickable advertisements or triggers automated clicks.
 * - Never claims ads are live until AdSense is approved AND official Publisher ID + Ad Slot ID are configured.
 */
export function AdSlot({ placement, advertisements, settings, className = '' }: AdSlotProps) {
  const insRef = useRef<HTMLModElement | null>(null);
  const pushedRef = useRef(false);

  const slot = advertisements.find((a) => a.placement === placement);
  const publisherId = (settings.adsense_publisher_id || '').trim();
  const isApproved = settings.adsense_approved === 'true';
  const isEnabled = settings.adsense_enabled === 'true';

  const canRenderOfficialAd = Boolean(
    slot?.is_active &&
      isApproved &&
      isEnabled &&
      publisherId &&
      isValidAdSensePublisherId(publisherId) &&
      slot.ad_slot_id &&
      isValidAdSlotId(slot.ad_slot_id)
  );

  useEffect(() => {
    if (!canRenderOfficialAd || !publisherId || pushedRef.current) return;
    ensureAdSenseScript(publisherId);
    try {
      window.adsbygoogle = window.adsbygoogle || [];
      window.adsbygoogle.push({});
      pushedRef.current = true;
    } catch {
      // AdSense script not yet ready or blocked by browser extension
    }
  }, [canRenderOfficialAd, publisherId, slot?.ad_slot_id]);

  // If admin explicitly deactivated this slot, render nothing
  if (slot && !slot.is_active) {
    return null;
  }

  if (canRenderOfficialAd && slot) {
    return (
      <aside
        aria-label={`Area iklan ${slot.name}`}
        className={`w-full overflow-hidden rounded-xl border border-[#1e2233] bg-[#0b0d14] p-2 ${className}`}
      >
        <p className="mb-1 text-center text-[11px] text-slate-500">Iklan</p>
        <ins
          ref={insRef}
          className="adsbygoogle block w-full"
          data-ad-client={publisherId}
          data-ad-slot={slot.ad_slot_id}
          data-ad-format={slot.format === 'fluid' ? 'fluid' : slot.format || 'auto'}
          data-full-width-responsive="true"
        />
      </aside>
    );
  }

  // Honest, non-clickable reserved slot notice before AdSense approval
  return (
    <aside
      aria-label={`Slot iklan ${slot?.name || placement}`}
      className={`flex w-full flex-col items-center justify-center rounded-xl border border-dashed border-[#24293d] bg-[#090b11] px-4 py-4 text-center ${PLACEMENT_HEIGHT[placement]} ${className}`}
    >
      <p className="text-xs font-medium text-slate-400">
        {slot?.name || 'Area Slot Iklan Responsif'}
      </p>
      <p className="mt-1 text-[11px] text-slate-500">
        Area Google AdSense belum aktif · Menunggu persetujuan akun &amp; pemasangan kode slot resmi
      </p>
    </aside>
  );
}
