import { describe, expect, it } from 'vitest';
import {
  buildSearchOrFilter,
  displayUrl,
  findUrlDuplicates,
  formatDate,
  formatDateLong,
  formatDateTime,
  formatNumber,
  getHostname,
  getImageExtension,
  getKstDateString,
  isHttpUrl,
  isSharedHosting,
  monogramColor,
  platformLabel,
  pricingLabel,
  sanitizeSearchQuery,
  serviceInitial,
  sortServices,
  truncate,
  validateImageFile,
} from './utils';

describe('KST date helpers', () => {
  it('formats a UTC instant into the KST calendar day', () => {
    // 2026-12-20 15:30 UTC = 2026-12-21 00:30 KST
    expect(getKstDateString(new Date('2026-12-20T15:30:00Z'))).toBe('2026-12-21');
    expect(getKstDateString(new Date('2026-12-20T14:59:59Z'))).toBe('2026-12-20');
  });

  it('formats dates with dots and in long Korean form', () => {
    expect(formatDate('2026-12-20T03:00:00Z')).toBe('2026.12.20');
    expect(formatDateLong('2026-01-05T00:00:00+09:00')).toBe('2026년 1월 5일');
    expect(formatDate(null)).toBe('');
    expect(formatDate('not-a-date')).toBe('');
  });

  it('formats a KST date-time as YYYY.MM.DD HH:mm with 24-hour time', () => {
    // 2026-12-20 15:30 UTC = 2026-12-21 00:30 KST
    expect(formatDateTime('2026-12-20T15:30:00Z')).toBe('2026.12.21 00:30');
    expect(formatDateTime('2026-12-20T05:07:00Z')).toBe('2026.12.20 14:07');
    expect(formatDateTime(null)).toBe('');
    expect(formatDateTime('not-a-date')).toBe('');
  });

  it('formats counts with grouping', () => {
    expect(formatNumber(1234567)).toBe('1,234,567');
    expect(formatNumber(null)).toBe('0');
  });
});

describe('sortServices', () => {
  const rows = [
    { id: 'a', created_at: '2026-12-01T00:00:00Z', likes_count: 2, views_count: 100 },
    { id: 'b', created_at: '2026-12-03T00:00:00Z', likes_count: 5, views_count: 10 },
    { id: 'c', created_at: '2026-12-02T00:00:00Z', likes_count: 5, views_count: 40 },
    { id: 'd', created_at: '2026-12-04T00:00:00Z', likes_count: 1, views_count: 999 },
  ];

  it('sorts latest by created_at descending without mutating input', () => {
    const original = rows.map((r) => r.id);
    expect(sortServices(rows, 'latest').map((r) => r.id)).toEqual(['d', 'b', 'c', 'a']);
    expect(rows.map((r) => r.id)).toEqual(original);
  });

  it('sorts popular by likes, then views, then newest', () => {
    expect(sortServices(rows, 'popular').map((r) => r.id)).toEqual(['c', 'b', 'a', 'd']);
  });
});

describe('URL helpers', () => {
  it('validates http(s) URLs only', () => {
    expect(isHttpUrl('https://example.com')).toBe(true);
    expect(isHttpUrl('http://localhost:5173/app')).toBe(true);
    expect(isHttpUrl('ftp://example.com')).toBe(false);
    expect(isHttpUrl('example.com')).toBe(false);
    expect(isHttpUrl('https://')).toBe(false);
  });

  it('builds a display URL without protocol/www/trailing slash', () => {
    expect(displayUrl('https://www.Example.com/path/?a=1')).toBe('example.com/path/?a=1');
    expect(displayUrl('https://example.com/')).toBe('example.com');
    expect(displayUrl('not a url')).toBe('not a url');
  });

  it('extracts a lowercase hostname without www', () => {
    expect(getHostname('https://WWW.MyApp.com/a')).toBe('myapp.com');
    expect(getHostname('nope')).toBe('');
  });

  it('flags shared hosting domains', () => {
    expect(isSharedHosting('github.com')).toBe(true);
    expect(isSharedHosting('my-app.vercel.app')).toBe(true);
    expect(isSharedHosting('myapp.com')).toBe(false);
  });

  it('finds duplicates by normalized URL or by non-shared domain', () => {
    const all = [
      { id: '1', name: 'One', url: 'https://one.com', url_normalized: 'one.com', status: 'pending', slug: 'one' },
      { id: '2', name: 'Two', url: 'https://one.com/other', url_normalized: 'one.com/other', status: 'approved', slug: 'two' },
      { id: '3', name: 'Three', url: 'https://three.com', url_normalized: 'three.com', status: 'approved', slug: 'three' },
      { id: '4', name: 'Four', url: 'https://github.com/a/app', url_normalized: 'github.com/a/app', status: 'approved', slug: 'four' },
      { id: '5', name: 'Five', url: 'https://github.com/b/app', url_normalized: 'github.com/b/app', status: 'approved', slug: 'five' },
    ];
    expect(findUrlDuplicates(all[0], all).map((s) => s.id)).toEqual(['2']);
    expect(findUrlDuplicates(all[2], all)).toEqual([]);
    // Same domain on shared hosting (github.com) is not treated as a duplicate signal
    expect(findUrlDuplicates(all[3], all)).toEqual([]);
  });

  it('finds duplicates with the same normalized URL even across statuses', () => {
    const target = { id: 'x', name: 'X', url: 'https://www.app.kr/x', url_normalized: 'app.kr/x', status: 'pending', slug: 'x' };
    const all = [
      target,
      { id: 'y', name: 'Old', url: 'https://app.kr/x?ref=1', url_normalized: 'app.kr/x', status: 'rejected', slug: 'y' },
    ];
    expect(findUrlDuplicates(target, all).map((s) => s.id)).toEqual(['y']);
  });
});

describe('search helpers', () => {
  it('strips PostgREST filter metacharacters', () => {
    expect(sanitizeSearchQuery('  ai, (tool) "x"%*\\  ')).toBe('ai tool x');
    expect(sanitizeSearchQuery('   ')).toBe('');
  });

  it('builds an or() filter for name/tagline/description ilike', () => {
    expect(buildSearchOrFilter('  ')).toBeNull();
    expect(buildSearchOrFilter('메모')).toBe(
      'name.ilike.%메모%,tagline.ilike.%메모%,description.ilike.%메모%',
    );
    expect(buildSearchOrFilter('a,b')).toBe(
      'name.ilike.%a b%,tagline.ilike.%a b%,description.ilike.%a b%',
    );
  });
});

describe('image validation', () => {
  it('accepts allowed image mimes up to 2MB', () => {
    expect(validateImageFile({ type: 'image/png', size: 1024 })).toEqual({ ok: true });
    expect(validateImageFile({ type: 'image/webp', size: 2 * 1024 * 1024 })).toEqual({ ok: true });
  });

  it('rejects oversized, empty and non-image files', () => {
    expect(validateImageFile({ type: 'image/png', size: 2 * 1024 * 1024 + 1 }).ok).toBe(false);
    expect(validateImageFile({ type: 'image/png', size: 0 }).ok).toBe(false);
    expect(validateImageFile({ type: 'image/svg+xml', size: 100 }).ok).toBe(false);
    expect(validateImageFile({ type: 'application/pdf', size: 100 }).ok).toBe(false);
  });

  it('derives a file extension from the name or mime', () => {
    expect(getImageExtension('shot.PNG', 'image/png')).toBe('png');
    expect(getImageExtension('noext', 'image/jpeg')).toBe('jpg');
    expect(getImageExtension('photo.heic', 'image/webp')).toBe('heic');
  });
});

describe('labels and display helpers', () => {
  it('maps pricing and platform labels', () => {
    expect(pricingLabel('freemium')).toBe('부분 유료');
    expect(pricingLabel(null)).toBe('');
    expect(platformLabel('ios')).toBe('iOS');
    expect(platformLabel('unknown')).toBe('unknown');
  });

  it('takes the first character for monograms and picks a stable color', () => {
    expect(serviceInitial('  shipPick')).toBe('S');
    expect(serviceInitial('한글툴')).toBe('한');
    expect(serviceInitial('')).toBe('?');
    expect(monogramColor('ShipPick')).toBe(monogramColor('ShipPick'));
  });

  it('truncates long text with an ellipsis', () => {
    expect(truncate('hello', 10)).toBe('hello');
    expect(truncate('hello world', 8)).toBe('hello w…');
  });
});
