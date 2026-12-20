import type { BrowseSort, Pricing, ServiceStatus } from './types';

export const KST_TIME_ZONE = 'Asia/Seoul';
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
export const ALLOWED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'] as const;
export const MAX_SCREENSHOTS = 3;

const KST_DATE_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: KST_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const KST_DATETIME_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: KST_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function partsToRecord(parts: Intl.DateTimeFormatPart[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of parts) out[part.type] = part.value;
  return out;
}

/** Calendar day in KST as YYYY-MM-DD. */
export function getKstDateString(date: Date = new Date()): string {
  const p = partsToRecord(KST_DATE_FORMATTER.formatToParts(date));
  return `${p.year}-${p.month}-${p.day}`;
}

function parseDate(input: string | null | undefined): Date | null {
  if (!input) return null;
  const d = new Date(input);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** 2026.12.20 (KST). Returns an empty string for missing/invalid dates. */
export function formatDate(iso: string | null | undefined): string {
  const d = parseDate(iso);
  if (!d) return '';
  const p = partsToRecord(KST_DATE_FORMATTER.formatToParts(d));
  return `${p.year}.${p.month}.${p.day}`;
}

/** 2026.12.20 20:31 (KST). Returns an empty string for missing/invalid dates. */
export function formatDateTime(iso: string | null | undefined): string {
  const d = parseDate(iso);
  if (!d) return '';
  const p = partsToRecord(KST_DATETIME_FORMATTER.formatToParts(d));
  return `${p.year}.${p.month}.${p.day} ${p.hour}:${p.minute}`;
}

/** 2026년 12월 20일 (KST). */
export function formatDateLong(iso: string | null | undefined): string {
  const d = parseDate(iso);
  if (!d) return '';
  const p = partsToRecord(KST_DATE_FORMATTER.formatToParts(d));
  return `${p.year}년 ${Number(p.month)}월 ${Number(p.day)}일`;
}

/** 1234 -> "1,234" (ko-KR grouping). */
export function formatNumber(n: number | null | undefined): string {
  const value = Number.isFinite(n) ? Number(n) : 0;
  return value.toLocaleString('ko-KR');
}

interface SortableService {
  created_at: string;
  likes_count: number;
  views_count: number;
}

function timeValue(iso: string): number {
  const t = new Date(iso).getTime();
  return Number.isNaN(t) ? 0 : t;
}

/** Pure sort used by the browse page and tests. Never mutates the input. */
export function sortServices<T extends SortableService>(list: T[], sort: BrowseSort): T[] {
  const copy = [...list];
  if (sort === 'popular') {
    copy.sort(
      (a, b) =>
        b.likes_count - a.likes_count ||
        b.views_count - a.views_count ||
        timeValue(b.created_at) - timeValue(a.created_at),
    );
  } else {
    copy.sort((a, b) => timeValue(b.created_at) - timeValue(a.created_at));
  }
  return copy;
}

/** True when the value is an http(s) URL with a hostname. */
export function isHttpUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!/^https?:\/\//i.test(trimmed)) return false;
  try {
    const u = new URL(trimmed);
    return (u.protocol === 'http:' || u.protocol === 'https:') && u.hostname.length > 0;
  } catch {
    return false;
  }
}

/** Display helper: https://www.example.com/path/ -> example.com/path */
export function displayUrl(url: string): string {
  const trimmed = url.trim();
  try {
    const u = new URL(trimmed);
    const host = u.hostname.replace(/^www\./i, '');
    const path = `${u.pathname}${u.search}`.replace(/\/+$/, '');
    return `${host}${path}` || trimmed;
  } catch {
    return trimmed.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/+$/, '');
  }
}

/** Lowercase hostname without a leading www. Empty string when unparseable. */
export function getHostname(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

/**
 * Hosts where many unrelated services live under one domain
 * (github.com/user/app, *.vercel.app, ...). Same-host matches there are not
 * treated as duplicate-URL signals in the admin review screen.
 */
export const SHARED_HOSTING_HOSTS = [
  'github.com',
  'github.io',
  'vercel.app',
  'netlify.app',
  'pages.dev',
  'workers.dev',
  'notion.site',
  'notion.so',
  'tistory.com',
  'blogspot.com',
  'smartstore.naver.com',
  'modoo.at',
  'carrd.co',
  'web.app',
  'firebaseapp.com',
  'itch.io',
  'gumroad.com',
];

export function isSharedHosting(host: string): boolean {
  const h = host.toLowerCase();
  return SHARED_HOSTING_HOSTS.some((shared) => h === shared || h.endsWith(`.${shared}`));
}

interface DupCandidate {
  id: string;
  name: string;
  url: string;
  url_normalized: string;
  status: string;
  slug?: string;
}

/**
 * Services that look like the same URL as `target`: identical normalized URL
 * (possible across rejected/hidden rows) or the same non-shared domain.
 */
export function findUrlDuplicates<T extends DupCandidate>(target: DupCandidate, all: T[]): T[] {
  const host = getHostname(target.url);
  const hostIsShared = host ? isSharedHosting(host) : true;
  return all.filter((other) => {
    if (other.id === target.id) return false;
    if (other.url_normalized && other.url_normalized === target.url_normalized) return true;
    if (!hostIsShared && host && getHostname(other.url) === host) return true;
    return false;
  });
}

/** Strip PostgREST filter metacharacters so search input can't break `.or()`. */
export function sanitizeSearchQuery(input: string): string {
  return input
    .replace(/[%*,()"\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

/** Build the `.or()` filter for ilike search across name, tagline, description. */
export function buildSearchOrFilter(input: string): string | null {
  const term = sanitizeSearchQuery(input);
  if (!term) return null;
  return `name.ilike.%${term}%,tagline.ilike.%${term}%,description.ilike.%${term}%`;
}

export function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

export interface ImageValidationResult {
  ok: boolean;
  error?: string;
}

/** Client-side check mirroring the service-media bucket rules (2MB, image mime). */
export function validateImageFile(file: { type: string; size: number; name?: string }): ImageValidationResult {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type as (typeof ALLOWED_IMAGE_TYPES)[number])) {
    return { ok: false, error: 'PNG, JPG, WEBP, GIF 이미지만 올릴 수 있어요.' };
  }
  if (file.size <= 0) {
    return { ok: false, error: '비어 있는 파일이에요.' };
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return { ok: false, error: '이미지는 2MB 이하만 올릴 수 있어요.' };
  }
  return { ok: true };
}

export function getImageExtension(fileName: string, mime: string): string {
  const fromName = fileName.includes('.') ? fileName.split('.').pop() ?? '' : '';
  const cleaned = fromName.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (cleaned && cleaned.length <= 5) return cleaned;
  switch (mime) {
    case 'image/png':
      return 'png';
    case 'image/jpeg':
      return 'jpg';
    case 'image/webp':
      return 'webp';
    case 'image/gif':
      return 'gif';
    default:
      return 'img';
  }
}

export const STATUS_LABELS: Record<ServiceStatus, string> = {
  pending: '승인 대기',
  approved: '공개 중',
  rejected: '반려',
  hidden: '비공개',
};

export const PRICING_LABELS: Record<Pricing, string> = {
  free: '무료',
  freemium: '부분 유료',
  paid: '유료',
};

export const PLATFORM_LABELS: Record<string, string> = {
  web: '웹',
  android: 'Android',
  ios: 'iOS',
  pc: 'PC',
  other: '기타',
};

export const PLATFORM_OPTIONS = ['web', 'android', 'ios', 'pc', 'other'] as const;

export function pricingLabel(pricing: string | null | undefined): string {
  if (!pricing) return '';
  return PRICING_LABELS[pricing as Pricing] ?? pricing;
}

export function platformLabel(platform: string): string {
  return PLATFORM_LABELS[platform] ?? platform;
}

export function serviceInitial(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return '?';
  return Array.from(trimmed)[0].toUpperCase();
}

export const MONOGRAM_COLORS = [
  '#0B1622',
  '#0F766E',
  '#B4432A',
  '#334155',
  '#7C5A1E',
  '#1E4E79',
  '#5B3A72',
  '#2F6B3C',
] as const;

export function monogramColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return MONOGRAM_COLORS[hash % MONOGRAM_COLORS.length];
}

/** Default title used by pages before they load their own. */
export const DEFAULT_DOCUMENT_TITLE = 'ShipPick — 만드는 사람과 발견하는 사람을 연결하다';

/** Map a Supabase/Storage error message to a friendlier Korean sentence. */
export function friendlyUploadError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('bucket') || lower.includes('not found')) {
    return '이미지 저장소를 찾지 못했어요. 잠시 후 다시 시도하거나, 운영자에게 문의해 주세요.';
  }
  if (lower.includes('payload') || lower.includes('too large') || lower.includes('exceeded')) {
    return '이미지가 2MB를 넘었어요. 더 작은 파일로 올려 주세요.';
  }
  if (lower.includes('mime') || lower.includes('type')) {
    return '지원하지 않는 이미지 형식이에요. PNG, JPG, WEBP, GIF만 올릴 수 있어요.';
  }
  if (lower.includes('policy') || lower.includes('permission') || lower.includes('unauthorized')) {
    return '이미지를 업로드할 권한이 없어요. 다시 로그인한 뒤 시도해 주세요.';
  }
  return `이미지 업로드에 실패했어요: ${message}`;
}
