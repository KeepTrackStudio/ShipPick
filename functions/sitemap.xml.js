/**
 * Cloudflare Pages Function — GET /sitemap.xml
 *
 * Lists the main static routes plus every approved service (/s/:slug) with its
 * last update time. Falls back to the static routes if Supabase is unavailable.
 */

function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

const STATIC_PATHS = [
  { path: '/', changefreq: 'daily', priority: '1.0' },
  { path: '/browse', changefreq: 'daily', priority: '0.9' },
  { path: '/terms', changefreq: 'yearly', priority: '0.2' },
  { path: '/privacy', changefreq: 'yearly', priority: '0.2' },
];

function toLastmod(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString();
}

export function buildSitemap(services, origin) {
  const lines = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'];

  for (const entry of STATIC_PATHS) {
    lines.push('  <url>');
    lines.push(`    <loc>${escapeXml(`${origin}${entry.path}`)}</loc>`);
    lines.push(`    <changefreq>${entry.changefreq}</changefreq>`);
    lines.push(`    <priority>${entry.priority}</priority>`);
    lines.push('  </url>');
  }

  for (const service of Array.isArray(services) ? services : []) {
    const slug = String(service.slug ?? '').trim();
    if (!slug) continue;
    const lastmod = toLastmod(service.updated_at);
    lines.push('  <url>');
    lines.push(`    <loc>${escapeXml(`${origin}/s/${encodeURIComponent(slug)}`)}</loc>`);
    if (lastmod) lines.push(`    <lastmod>${escapeXml(lastmod)}</lastmod>`);
    lines.push('    <changefreq>weekly</changefreq>');
    lines.push('    <priority>0.8</priority>');
    lines.push('  </url>');
  }

  lines.push('</urlset>');
  return `${lines.join('\n')}\n`;
}

async function fetchApprovedServices(env) {
  const base = String(env.SUPABASE_URL ?? '').replace(/\/+$/, '');
  const key = String(env.SUPABASE_ANON_KEY ?? '');
  if (!base || !key) return [];

  const endpoint = `${base}/rest/v1/services?status=eq.approved&select=slug,updated_at&order=updated_at.desc&limit=5000`;
  const response = await fetch(endpoint, {
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      Accept: 'application/json',
    },
  });
  if (!response.ok) return [];
  const rows = await response.json();
  return Array.isArray(rows) ? rows : [];
}

export async function onRequestGet(context) {
  const { request, env } = context;
  const origin = new URL(request.url).origin;
  let services = [];
  try {
    services = await fetchApprovedServices(env);
  } catch {
    services = [];
  }

  const xml = buildSitemap(services, origin);
  return new Response(xml, {
    status: 200,
    headers: {
      'content-type': 'application/xml; charset=utf-8',
      'cache-control': 'public, max-age=600, s-maxage=3600',
    },
  });
}
