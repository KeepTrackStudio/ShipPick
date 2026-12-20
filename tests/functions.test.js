import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  applyServiceMeta,
  escapeHtml,
  onRequestGet as detailHandler,
  resolveOgImage,
  truncateText,
} from '../functions/s/[slug].js';
import {
  buildVisitorHash,
  getKstDateString,
  onRequestGet as goHandler,
} from '../functions/go/[slug].js';
import {
  buildSitemap,
  onRequestGet as sitemapHandler,
} from '../functions/sitemap.xml.js';

const SAMPLE_HTML = `<!doctype html><html lang="ko"><head>
<title>ShipPick — 기본 제목</title>
<meta name="description" content="기본 설명" />
<meta property="og:title" content="기본 제목" />
<meta property="og:description" content="기본 설명" />
<meta property="og:url" content="https://shippick.pages.dev/" />
<meta property="og:image" content="https://shippick.pages.dev/og-default.png" />
<meta name="twitter:card" content="summary" />
<meta name="twitter:title" content="기본 제목" />
<meta name="twitter:description" content="기본 설명" />
<meta name="twitter:image" content="https://shippick.pages.dev/og-default.png" />
</head><body><div id="root"></div></body></html>`;

const ENV = {
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_ANON_KEY: 'anon-key',
};

function makeAssets(html = SAMPLE_HTML) {
  return {
    fetch: vi.fn(async () => new Response(html, { status: 200, headers: { 'content-type': 'text/html' } })),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('s/[slug].js — meta injection', () => {
  const service = {
    id: 'uuid-1',
    slug: 'my-app',
    name: 'My & App',
    tagline: '한 줄 소개 "따옴표" 포함',
    description: '상세 설명',
    logo_url: 'https://cdn.example.com/logo.png',
    screenshots: ['https://cdn.example.com/shot1.png', 'https://cdn.example.com/shot2.png'],
    updated_at: '2026-12-20T00:00:00Z',
  };

  it('escapes HTML special characters', () => {
    expect(escapeHtml('<a href="x">&\'</a>')).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;');
  });

  it('truncates text with an ellipsis', () => {
    expect(truncateText('  hello   world  ', 20)).toBe('hello world');
    expect(truncateText('abcdefghij', 6)).toBe('abcde…');
  });

  it('resolves the OG image as screenshot → logo → default', () => {
    expect(resolveOgImage(service, 'https://shippick.pages.dev')).toBe('https://cdn.example.com/shot1.png');
    expect(resolveOgImage({ ...service, screenshots: [] }, 'https://shippick.pages.dev')).toBe(
      'https://cdn.example.com/logo.png',
    );
    expect(
      resolveOgImage({ ...service, screenshots: [], logo_url: null }, 'https://shippick.pages.dev'),
    ).toBe('https://shippick.pages.dev/og-default.png');
  });

  it('replaces title, description and OG/Twitter tags', () => {
    const html = applyServiceMeta(SAMPLE_HTML, {
      service,
      slug: 'my-app',
      origin: 'https://shippick.pages.dev',
    });
    expect(html).toContain('<title>My &amp; App — ShipPick</title>');
    expect(html).toContain('content="한 줄 소개 &quot;따옴표&quot; 포함"');
    expect(html).toContain('<meta property="og:url" content="https://shippick.pages.dev/s/my-app" />');
    expect(html).toContain('<meta property="og:image" content="https://cdn.example.com/shot1.png" />');
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image" />');
    expect(html).not.toContain('기본 제목');
  });

  it('rewrites canonical to the service URL and drops fixed dimensions for custom OG images', () => {
    const htmlWithDims = SAMPLE_HTML.replace(
      '</head>',
      '<link rel="canonical" href="https://shippick.pages.dev/" />\n<meta property="og:image:width" content="1200" />\n<meta property="og:image:height" content="630" />\n</head>',
    );
    const html = applyServiceMeta(htmlWithDims, {
      service,
      slug: 'my-app',
      origin: 'https://shippick.pages.dev',
    });
    expect(html).toContain('<link rel="canonical" href="https://shippick.pages.dev/s/my-app" />');
    expect(html).not.toContain('og:image:width');
    expect(html).not.toContain('og:image:height');
  });

  it('keeps 1200x630 dimensions when the default OG image is used', () => {
    const htmlWithDims = SAMPLE_HTML.replace(
      '</head>',
      '<link rel="canonical" href="https://shippick.pages.dev/" />\n<meta property="og:image:width" content="1200" />\n<meta property="og:image:height" content="630" />\n</head>',
    );
    const html = applyServiceMeta(htmlWithDims, {
      service: { ...service, screenshots: [], logo_url: null },
      slug: 'my-app',
      origin: 'https://shippick.pages.dev',
    });
    expect(html).toContain('<meta property="og:image:width" content="1200" />');
    expect(html).toContain('<meta property="og:image:height" content="630" />');
    expect(html).toContain('<meta property="og:image" content="https://shippick.pages.dev/og-default.png" />');
  });

  it('serves the original HTML when the service is not approved or missing', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('[]', { status: 200 })));
    const env = { ...ENV, ASSETS: makeAssets() };
    const request = new Request('https://shippick.pages.dev/s/missing');
    const res = await detailHandler({ request, env, params: { slug: 'missing' } });
    expect(await res.text()).toBe(SAMPLE_HTML);
    expect(res.headers.get('content-type')).toContain('text/html');
  });

  it('injects service meta for an approved service', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify([service]), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const env = { ...ENV, ASSETS: makeAssets() };
    const request = new Request('https://shippick.pages.dev/s/my-app');
    const res = await detailHandler({ request, env, params: { slug: 'my-app' } });
    const html = await res.text();
    expect(html).toContain('<title>My &amp; App — ShipPick</title>');
    expect(html).toContain('https://shippick.pages.dev/s/my-app');

    const calledUrl = fetchMock.mock.calls[0][0];
    expect(calledUrl).toContain('/rest/v1/services?');
    expect(calledUrl).toContain('slug=eq.my-app');
    expect(calledUrl).toContain('status=eq.approved');
    expect(fetchMock.mock.calls[0][1].headers.apikey).toBe('anon-key');
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe('Bearer anon-key');
  });

  it('falls back to the original HTML when Supabase fails', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('network down'))));
    const env = { ...ENV, ASSETS: makeAssets() };
    const request = new Request('https://shippick.pages.dev/s/my-app');
    const res = await detailHandler({ request, env, params: { slug: 'my-app' } });
    expect(await res.text()).toBe(SAMPLE_HTML);
  });
});

describe('go/[slug].js — click redirect', () => {
  it('computes the KST day and a stable visitor hash', async () => {
    expect(getKstDateString(new Date('2026-12-20T15:00:00Z'))).toBe('2026-12-21');
    const request = new Request('https://shippick.pages.dev/go/app', {
      headers: { 'cf-connecting-ip': '1.2.3.4', 'user-agent': 'vitest' },
    });
    const fixed = new Date('2026-12-20T03:00:00Z');
    const a = await buildVisitorHash(request, fixed);
    const b = await buildVisitorHash(request, fixed);
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{32}$/);

    const other = new Request('https://shippick.pages.dev/go/app', {
      headers: { 'cf-connecting-ip': '5.6.7.8', 'user-agent': 'vitest' },
    });
    expect(await buildVisitorHash(other, fixed)).not.toBe(a);
  });

  it('records the click and redirects 302 with no-store', async () => {
    const calls = [];
    const fetchMock = vi.fn(async (url, init) => {
      calls.push({ url, init });
      if (String(url).includes('/rest/v1/rpc/record_service_click')) {
        return new Response(null, { status: 204 });
      }
      return new Response(JSON.stringify([{ id: 'uuid-1', url: 'https://target.example/app?ref=1' }]), {
        status: 200,
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const request = new Request('https://shippick.pages.dev/go/my-app', {
      headers: { 'cf-connecting-ip': '1.2.3.4', 'user-agent': 'vitest' },
    });
    const res = await goHandler({ request, env: ENV, params: { slug: 'my-app' } });

    expect(res.status).toBe(302);
    expect(res.headers.get('Location')).toBe('https://target.example/app?ref=1');
    expect(res.headers.get('Cache-Control')).toBe('no-store');

    const rpcCall = calls.find((c) => c.url.includes('/rpc/record_service_click'));
    expect(rpcCall).toBeTruthy();
    expect(rpcCall.init.method).toBe('POST');
    const body = JSON.parse(rpcCall.init.body);
    expect(body.p_service_id).toBe('uuid-1');
    expect(body.p_visitor).toMatch(/^[0-9a-f]{32}$/);
  });

  it('redirects to / when the slug is unknown', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('[]', { status: 200 })));
    const request = new Request('https://shippick.pages.dev/go/nope');
    const res = await goHandler({ request, env: ENV, params: { slug: 'nope' } });
    expect(res.status).toBe(302);
    expect(res.headers.get('Location')).toBe('/');
    expect(res.headers.get('Cache-Control')).toBe('no-store');
  });

  it('still redirects when the RPC fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        if (String(url).includes('/rpc/')) return Promise.reject(new Error('rpc down'));
        return new Response(JSON.stringify([{ id: 'uuid-1', url: 'https://target.example' }]), { status: 200 });
      }),
    );
    const request = new Request('https://shippick.pages.dev/go/my-app');
    const res = await goHandler({ request, env: ENV, params: { slug: 'my-app' } });
    expect(res.status).toBe(302);
    expect(res.headers.get('Location')).toBe('https://target.example');
  });
});

describe('sitemap.xml.js', () => {
  it('renders static routes and approved service URLs', () => {
    const xml = buildSitemap(
      [{ slug: 'my-app', updated_at: '2026-12-20T01:02:03Z' }],
      'https://shippick.pages.dev',
    );
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(xml).toContain('<loc>https://shippick.pages.dev/</loc>');
    expect(xml).toContain('<loc>https://shippick.pages.dev/browse</loc>');
    expect(xml).toContain('<loc>https://shippick.pages.dev/s/my-app</loc>');
    expect(xml).toContain('<lastmod>2026-12-20T01:02:03.000Z</lastmod>');
    expect(xml.trim().endsWith('</urlset>')).toBe(true);
  });

  it('returns XML even when Supabase is unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('down'))));
    const request = new Request('https://shippick.pages.dev/sitemap.xml');
    const res = await sitemapHandler({ request, env: ENV });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('application/xml');
    const xml = await res.text();
    expect(xml).toContain('<loc>https://shippick.pages.dev/browse</loc>');
    expect(xml).not.toContain('/s/');
  });

  it('includes approved services from Supabase', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(JSON.stringify([{ slug: 'alpha', updated_at: '2026-12-19T12:00:00Z' }]), {
          status: 200,
        }),
      ),
    );
    const request = new Request('https://shippick.pages.dev/sitemap.xml');
    const res = await sitemapHandler({ request, env: ENV });
    const xml = await res.text();
    expect(xml).toContain('<loc>https://shippick.pages.dev/s/alpha</loc>');
  });
});
