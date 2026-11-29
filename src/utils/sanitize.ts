/**
 * Central HTML & URL sanitization helpers used across every UI renderer
 * to guarantee XSS-safe interpolation of Firestore, API, and user-supplied data.
 */

export function esc(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function safeHttpUrl(url: string | null | undefined): string {
  if (!url) return '#';
  const trimmed = url.trim();
  if (/^https?:\/\/[^\s<>"']+$/i.test(trimmed)) {
    return trimmed;
  }
  return '#';
}

export function safeImageSrc(src: string | null | undefined): string {
  if (!src) return '';
  const trimmed = src.trim();
  if (
    /^https?:\/\/[^\s<>"']+$/i.test(trimmed) ||
    /^\/[^\s<>"']+$/.test(trimmed) ||
    /^\.\/[^\s<>"']+$/.test(trimmed) ||
    /^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/i.test(trimmed) ||
    /^data:image\/svg\+xml;utf8,/i.test(trimmed)
  ) {
    return trimmed;
  }
  return '';
}

export function slugifyId(raw: string, fallbackPrefix = 'item'): string {
  const map: Record<string, string> = {
    а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z',
    и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r',
    с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh',
    щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
  };
  let out = '';
  for (const ch of raw.toLowerCase()) {
    if (map[ch] !== undefined) out += map[ch];
    else if (/[a-z0-9_-]/.test(ch)) out += ch;
    else out += '-';
  }
  const clean = out.replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 64);
  return clean || `${fallbackPrefix}-${Date.now().toString(36)}`;
}

export function formatSyncTimestamp(iso: string | undefined): string {
  if (!iso) return 'Данные сезона 2026';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return 'Данные сезона 2026';
  try {
    return new Intl.DateTimeFormat('ru-RU', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return iso.slice(0, 16);
  }
}
