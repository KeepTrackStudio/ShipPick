/**
 * Cloudflare Pages Function — GET /s/:slug
 *
 * Serves the SPA shell (index.html) with service-specific <title>, description
 * and Open Graph / Twitter meta tags so link previews work for crawlers and
 * messengers. Falls back to the untouched index.html when the service is not
 * found or Supabase is unreachable.
 */

const SERVICE_FIELDS = 'id,slug,name,tagline,description,logo_url,screenshots,updated_at';

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function truncateText(text, max) {
  const clean = String(text ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

function isHttpUrl(value) {
  return typeof value === 'string' && /^https?:\/\//i.test(value.trim());
}

/** Screenshot #1 → logo → site default OG image. */
export function resolveOgImage(service, origin) {
  const shots = Array.isArray(service?.screenshots) ? service.screenshots : [];
  const firstShot = shots.find((src) => isHttpUrl(src));
  if (firstShot) return firstShot.trim();
  if (isHttpUrl(service?.logo_url)) return service.logo_url.trim();
  return `${origin}/og-default.png`;
}

function replaceTitle(html, title) {
  const tag = `<title>${escapeHtml(title)}</title>`;
  if (/<title>[\s\S]*?<\/title>/i.test(html)) {
    return html.replace(/<title>[\s\S]*?<\/title>/i, tag);
  }
  return html.replace(/<\/head>/i, `    ${tag}\n  </head>`);
}

function replaceMeta(html, attr, key, content) {
  const tag = `<meta ${attr}="${key}" content="${escapeHtml(content)}" />`;
  const pattern = new RegExp(`<meta[^>]*\\s${attr}=["']${escapeRegExp(key)}["'][^>]*>`, 'i');
  if (pattern.test(html)) return html.replace(pattern, tag);
  return html.replace(/<\/head>/i, `    ${tag}\n  </head>`);
}

function replaceCanonical(html, url) {
  const tag = `<link rel="canonical" href="${escapeHtml(url)}" />`;
  const pattern = /<link[^>]*\srel=["']canonical["'][^>]*>/i;
  if (pattern.test(html)) return html.replace(pattern, tag);
  return html.replace(/<\/head>/i, `    ${tag}\n  </head>`);
}

/** Injects service-specific title / description / OG / Twitter tags into the shell HTML. */
export function applyServiceMeta(html, { service, slug, origin }) {
  const name = truncateText(service.name, 80) || 'ShipPick';
  const tagline = truncateText(service.tagline || service.description || '', 160);
  const title = `${name} — ShipPick`;
  const description = tagline || 'ShipPick에서 발견한 새로운 서비스';
  const url = `${origin}/s/${encodeURIComponent(slug)}`;
  const image = resolveOgImage(service, origin);

  let out = html;
  out = replaceTitle(out, title);
  out = replaceMeta(out, 'name', 'description', description);
  out = replaceMeta(out, 'property', 'og:title', title);
  out = replaceMeta(out, 'property', 'og:description', description);
  out = replaceMeta(out, 'property', 'og:url', url);
  out = replaceMeta(out, 'property', 'og:image', image);
  out = replaceMeta(out, 'name', 'twitter:card', 'summary_large_image');
  out = replaceMeta(out, 'name', 'twitter:title', title);
  out = replaceMeta(out, 'name', 'twitter:description', description);
  out = replaceMeta(out, 'name', 'twitter:image', image);
  out = replaceCanonical(out, url);

  // 1200x630 dimensions only describe the default OG image (user uploads vary in size).
  if (image === `${origin}/og-default.png`) {
    out = replaceMeta(out, 'property', 'og:image:width', '1200');
    out = replaceMeta(out, 'property', 'og:image:height', '630');
  } else {
    out = out.replace(/\s*<meta[^>]*\sproperty=["']og:image:(?:width|height)["'][^>]*>/gi, '');
  }
  return out;
}

async function fetchApprovedService(env, slug) {
  const base = String(env.SUPABASE_URL ?? '').replace(/\/+$/, '');
  const key = String(env.SUPABASE_ANON_KEY ?? '');
  if (!base || !key) return null;

  const endpoint = `${base}/rest/v1/services?slug=eq.${encodeURIComponent(slug)}&status=eq.approved&select=${SERVICE_FIELDS}&limit=1`;
  const response = await fetch(endpoint, {
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      Accept: 'application/json',
    },
  });
  if (!response.ok) return null;
  const rows = await response.json();
  return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
}

export async function onRequestGet(context) {
  const { request, env, params } = context;
  const rawSlug = Array.isArray(params.slug) ? params.slug[0] : params.slug;
  const slug = String(rawSlug ?? '').trim();
  const origin = new URL(request.url).origin;
  const htmlHeaders = {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'public, max-age=60, s-maxage=600',
  };

  const assetUrl = new URL('/index.html', request.url);
  const assetResponse = await env.ASSETS.fetch(assetUrl);
  const originalHtml = await assetResponse.text();

  if (!slug) {
    return new Response(originalHtml, { status: assetResponse.status || 200, headers: htmlHeaders });
  }

  try {
    const service = await fetchApprovedService(env, slug);
    if (!service) {
      return new Response(originalHtml, { status: assetResponse.status || 200, headers: htmlHeaders });
    }
    const html = applyServiceMeta(originalHtml, { service, slug, origin });
    return new Response(html, { status: 200, headers: htmlHeaders });
  } catch {
    return new Response(originalHtml, { status: assetResponse.status || 200, headers: htmlHeaders });
  }
}
