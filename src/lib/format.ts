export function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds || 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatViews(count: number): string {
  const safe = Math.max(0, Math.floor(count || 0));
  if (safe >= 1_000_000) {
    return `${(safe / 1_000_000).toFixed(1).replace('.', ',')} jt`;
  }
  if (safe >= 10_000) {
    return `${Math.round(safe / 1000)} rb`;
  }
  return new Intl.NumberFormat('id-ID').format(safe);
}

export function formatNumberFull(count: number): string {
  return new Intl.NumberFormat('id-ID').format(Math.max(0, Math.floor(count || 0)));
}

export function formatBytes(bytes: number): string {
  const safe = Math.max(0, Number(bytes) || 0);
  if (safe === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(safe) / Math.log(1024)));
  const val = safe / Math.pow(1024, i);
  return `${val >= 10 || i === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[i]}`;
}

export function formatRelativeDate(isoDate: string): string {
  if (!isoDate) return '';
  const normalized = isoDate.includes('T') ? isoDate : `${isoDate.replace(' ', 'T')}Z`;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return isoDate;

  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'Baru saja';
  if (diffMin < 60) return `${diffMin} menit lalu`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} jam lalu`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay === 1) return 'Kemarin';
  if (diffDay < 7) return `${diffDay} hari lalu`;
  if (diffDay < 30) return `${Math.floor(diffDay / 7)} minggu lalu`;

  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatFullDate(isoDate: string): string {
  if (!isoDate) return '';
  const normalized = isoDate.includes('T') ? isoDate : `${isoDate.replace(' ', 'T')}Z`;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return isoDate;
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function formatShortDay(yyyyMmDd: string): string {
  const date = new Date(`${yyyyMmDd}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return yyyyMmDd;
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

export function isSafeMediaUrl(url: string | undefined | null): boolean {
  if (!url) return false;
  if (url.startsWith('/') && !url.startsWith('//')) return true;
  if (url.startsWith('blob:')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function getShareUrl(slugOrId: string): string {
  if (typeof window === 'undefined') return `/watch/${encodeURIComponent(slugOrId)}`;
  return `${window.location.origin}/watch/${encodeURIComponent(slugOrId)}`;
}

export function isValidAdSensePublisherId(value: string): boolean {
  if (!value) return true;
  return /^ca-pub-\d{10,20}$/.test(value.trim());
}

export function isValidAdSlotId(value: string): boolean {
  if (!value) return true;
  return /^\d{6,16}$/.test(value.trim());
}
