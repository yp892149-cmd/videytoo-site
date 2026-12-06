import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check, Copy, Save } from 'lucide-react';
import { isValidAdSensePublisherId, isValidAdSlotId } from '../../lib/format';
import { updateAdvertisement, updateSettings } from '../../services/api';
import type { AdFormat, Advertisement, SiteSettings } from '../../types';

interface AdminAdsPanelProps {
  settings: SiteSettings;
  advertisements: Advertisement[];
  onSettingsUpdated: (next: SiteSettings) => void;
  onAdsUpdated: (next: Advertisement[]) => void;
  onNotify: (text: string, tone?: 'success' | 'error') => void;
}

export function AdminAdsPanel({
  settings,
  advertisements,
  onSettingsUpdated,
  onAdsUpdated,
  onNotify,
}: AdminAdsPanelProps) {
  const [publisherId, setPublisherId] = useState(settings.adsense_publisher_id || '');
  const [approved, setApproved] = useState(settings.adsense_approved === 'true');
  const [enabled, setEnabled] = useState(settings.adsense_enabled === 'true');
  const [savingGlobal, setSavingGlobal] = useState(false);

  const [draftSlots, setDraftSlots] = useState<
    Record<string, { ad_slot_id: string; format: AdFormat; is_active: boolean }>
  >(() => {
    const map: Record<string, { ad_slot_id: string; format: AdFormat; is_active: boolean }> = {};
    for (const ad of advertisements) {
      map[ad.id] = {
        ad_slot_id: ad.ad_slot_id || '',
        format: ad.format || 'auto',
        is_active: ad.is_active,
      };
    }
    return map;
  });
  const [savingSlotId, setSavingSlotId] = useState<string | null>(null);
  const [copiedAdsTxt, setCopiedAdsTxt] = useState(false);

  useEffect(() => {
    setPublisherId(settings.adsense_publisher_id || '');
    setApproved(settings.adsense_approved === 'true');
    setEnabled(settings.adsense_enabled === 'true');
  }, [settings.adsense_publisher_id, settings.adsense_approved, settings.adsense_enabled]);

  useEffect(() => {
    const map: Record<string, { ad_slot_id: string; format: AdFormat; is_active: boolean }> = {};
    for (const ad of advertisements) {
      map[ad.id] = {
        ad_slot_id: ad.ad_slot_id || '',
        format: ad.format || 'auto',
        is_active: ad.is_active,
      };
    }
    setDraftSlots(map);
  }, [advertisements]);

  const isLiveReady =
    enabled &&
    approved &&
    Boolean(publisherId.trim()) &&
    isValidAdSensePublisherId(publisherId);

  const adsTxtLine = publisherId.trim().startsWith('ca-pub-')
    ? `google.com, ${publisherId.trim().replace(/^ca-/, '')}, DIRECT, f08c47fec0942fa0`
    : 'google.com, pub-XXXXXXXXXXXXXXXX, DIRECT, f08c47fec0942fa0';

  const handleSaveGlobal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidAdSensePublisherId(publisherId)) {
      onNotify('Format Publisher ID harus ca-pub- diikuti 10–20 angka.', 'error');
      return;
    }
    setSavingGlobal(true);
    try {
      const updated = await updateSettings({
        adsense_publisher_id: publisherId.trim(),
        adsense_approved: approved ? 'true' : 'false',
        adsense_enabled: enabled && approved ? 'true' : 'false',
      });
      if (!approved && enabled) setEnabled(false);
      onSettingsUpdated(updated);
      onNotify('Konfigurasi Google AdSense berhasil disimpan.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.', 'error');
    } finally {
      setSavingGlobal(false);
    }
  };

  const handleSaveSlot = async (ad: Advertisement) => {
    const draft = draftSlots[ad.id];
    if (!draft) return;
    if (!isValidAdSlotId(draft.ad_slot_id)) {
      onNotify('Ad Slot ID harus berupa 6–16 digit angka (atau biarkan kosong).', 'error');
      return;
    }
    setSavingSlotId(ad.id);
    try {
      const updated = await updateAdvertisement(ad.id, {
        ad_slot_id: draft.ad_slot_id.trim(),
        format: draft.format,
        is_active: draft.is_active,
      });
      onAdsUpdated(advertisements.map((a) => (a.id === ad.id ? updated : a)));
      onNotify(`Slot "${ad.name}" berhasil diperbarui.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal memperbarui slot iklan.', 'error');
    } finally {
      setSavingSlotId(null);
    }
  };

  const handleCopyAdsTxt = async () => {
    try {
      await navigator.clipboard.writeText(adsTxtLine);
      setCopiedAdsTxt(true);
      onNotify('Baris ads.txt disalin.');
      window.setTimeout(() => setCopiedAdsTxt(false), 2000);
    } catch {
      onNotify('Gagal menyalin.', 'error');
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-2xl font-bold tracking-tight text-white">
          Monetisasi &amp; Google AdSense
        </h2>
        <p className="mt-1 text-sm text-slate-400">
          Kelola Publisher ID resmi dan Ad Slot ID responsif untuk setiap area iklan di VIDEYTOO.
        </p>
      </div>

      {/* Honest policy status notice */}
      <div className="flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs leading-relaxed text-amber-100">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
        <div>
          <p className="font-semibold text-white">
            Status saat ini:{' '}
            {isLiveReady
              ? 'Skrip Google AdSense resmi diaktifkan'
              : 'Belum aktif — menunggu persetujuan Google AdSense & kode slot resmi'}
          </p>
          <p className="mt-1 text-amber-200/85">
            VIDEYTOO tidak menampilkan iklan palsu dan tidak melakukan klik otomatis. Aktifkan penayangan hanya setelah domain Anda resmi disetujui di dashboard Google AdSense.
          </p>
        </div>
      </div>

      {/* Global Publisher ID form */}
      <form
        onSubmit={handleSaveGlobal}
        className="space-y-5 rounded-2xl border border-[#1e2233] bg-[#0b0d14] p-6"
      >
        <h3 className="font-display text-base font-semibold text-white">
          Pengaturan Akun AdSense
        </h3>

        <div>
          <label htmlFor="ads-pub" className="block text-xs font-medium text-slate-300">
            Google AdSense Publisher ID
          </label>
          <input
            id="ads-pub"
            type="text"
            value={publisherId}
            onChange={(e) => setPublisherId(e.target.value)}
            placeholder="ca-pub-1234567890123456"
            className="mt-1.5 w-full max-w-md rounded-xl border border-[#24293d] bg-[#050508] px-3.5 py-2.5 font-mono text-sm text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
          />
          <p className="mt-1 text-xs text-slate-500">
            Kosongkan jika Anda belum memiliki akun Google AdSense.
          </p>
        </div>

        <div className="space-y-3">
          <label className="flex cursor-pointer items-start gap-3 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={approved}
              onChange={(e) => {
                const v = e.target.checked;
                setApproved(v);
                if (!v) setEnabled(false);
              }}
              className="mt-0.5 h-4 w-4 rounded accent-violet-600"
            />
            <span>
              Domain dan akun Google AdSense saya telah <strong className="text-white">disetujui secara resmi</strong> oleh Google.
            </span>
          </label>

          <label className="flex cursor-pointer items-start gap-3 text-xs text-slate-300">
            <input
              type="checkbox"
              disabled={!approved || !publisherId.trim()}
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded accent-violet-600 disabled:opacity-40"
            />
            <span className={!approved || !publisherId.trim() ? 'text-slate-500' : ''}>
              Muat skrip resmi <code className="font-mono text-[11px]">adsbygoogle.js</code> pada slot iklan aktif.
            </span>
          </label>
        </div>

        <div className="rounded-xl border border-[#1e2233] bg-[#050508] p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-300">
              Pratinjau baris file <code className="font-mono text-slate-100">public/ads.txt</code>
            </span>
            <button
              type="button"
              onClick={handleCopyAdsTxt}
              className="inline-flex items-center gap-1 text-xs font-medium text-violet-400 hover:text-violet-300"
            >
              {copiedAdsTxt ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedAdsTxt ? 'Disalin' : 'Salin'}</span>
            </button>
          </div>
          <code className="mt-2 block break-all font-mono text-xs text-slate-300">
            {adsTxtLine}
          </code>
        </div>

        <button
          type="submit"
          disabled={savingGlobal}
          className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          <span>{savingGlobal ? 'Menyimpan...' : 'Simpan Pengaturan AdSense'}</span>
        </button>
      </form>

      {/* Individual Slot Management */}
      <div className="rounded-2xl border border-[#1e2233] bg-[#0b0d14] overflow-hidden">
        <div className="border-b border-[#1e2233] px-6 py-4">
          <h3 className="font-display text-base font-semibold text-white">
            Daftar Slot Iklan Responsif
          </h3>
        </div>
        <div className="divide-y divide-[#1e2233]">
          {advertisements.map((ad) => {
            const draft = draftSlots[ad.id] || {
              ad_slot_id: ad.ad_slot_id,
              format: ad.format,
              is_active: ad.is_active,
            };
            return (
              <div
                key={ad.id}
                className="grid grid-cols-1 gap-4 px-6 py-4 md:grid-cols-12 md:items-center"
              >
                <div className="md:col-span-4">
                  <p className="text-sm font-semibold text-white">{ad.name}</p>
                  <p className="mt-0.5 font-mono text-[11px] text-slate-500">{ad.placement}</p>
                </div>

                <div className="md:col-span-3">
                  <label className="block text-[11px] text-slate-400 md:sr-only">Ad Slot ID</label>
                  <input
                    type="text"
                    value={draft.ad_slot_id}
                    onChange={(e) =>
                      setDraftSlots((prev) => ({
                        ...prev,
                        [ad.id]: { ...draft, ad_slot_id: e.target.value },
                      }))
                    }
                    placeholder="Contoh: 1234567890"
                    className="w-full rounded-lg border border-[#24293d] bg-[#050508] px-3 py-2 font-mono text-xs text-white placeholder:text-slate-600 focus:border-violet-500 focus:outline-none"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-[11px] text-slate-400 md:sr-only">Format</label>
                  <select
                    value={draft.format}
                    onChange={(e) =>
                      setDraftSlots((prev) => ({
                        ...prev,
                        [ad.id]: { ...draft, format: e.target.value as AdFormat },
                      }))
                    }
                    className="w-full rounded-lg border border-[#24293d] bg-[#050508] px-2.5 py-2 text-xs text-slate-200 focus:border-violet-500 focus:outline-none"
                  >
                    <option value="auto">Auto</option>
                    <option value="horizontal">Horizontal</option>
                    <option value="rectangle">Rectangle</option>
                    <option value="fluid">In-Feed Fluid</option>
                  </select>
                </div>

                <div className="flex items-center justify-between gap-3 md:col-span-3 md:justify-end">
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
                    <input
                      type="checkbox"
                      checked={draft.is_active}
                      onChange={(e) =>
                        setDraftSlots((prev) => ({
                          ...prev,
                          [ad.id]: { ...draft, is_active: e.target.checked },
                        }))
                      }
                      className="h-4 w-4 rounded accent-violet-600"
                    />
                    <span>{draft.is_active ? 'Tampil' : 'Sembunyi'}</span>
                  </label>

                  <button
                    type="button"
                    disabled={savingSlotId === ad.id}
                    onClick={() => handleSaveSlot(ad)}
                    className="rounded-lg border border-[#2d334a] bg-[#121521] px-3 py-1.5 text-xs font-semibold text-white hover:border-violet-500/70 disabled:opacity-50"
                  >
                    {savingSlotId === ad.id ? '...' : 'Simpan'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
