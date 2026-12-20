/**
 * Cloudflare Pages Function — GET /go/:slug
 *
 * Records a click via the `record_service_click` RPC (deduped per day by a
 * hash of IP + User-Agent + KST date) and redirects (302, no-store) to the
 * service's original URL. Unknown or non-approved slugs go to `/`.
 */

const encoder = new TextEncoder();

export function getKstDateString(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const map = {};
  for (const part of parts) map[part.type] = part.value;
  return `${map.year}-${map.month}-${map.day}`;
}

async function sha256Hex(input) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(input));
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Simple visitor fingerprint for click counting: sha256(cf-connecting-ip + UA + KST day).
 * The RPC hashes it again with the day before storing, so no raw IP is kept.
 */
export async function buildVisitorHash(request, date = new Date()) {
  const ip =
    request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for') || '0.0.0.0';
  const userAgent = request.headers.get('user-agent') || '';
  const day = getKstDateString(date);
  return (await sha256Hex(`${ip}|${userAgent}|${day}`)).slice(0, 32);
}

function redirectTo(location) {
  return new Response(null, {
    status: 302,
    headers: {
      Location: location,
      'Cache-Control': 'no-store',
    },
  });
}

export async function onRequestGet(context) {
  const { request, env, params } = context;
  const rawSlug = Array.isArray(params.slug) ? params.slug[0] : params.slug;
  const slug = String(rawSlug ?? '').trim();
  if (!slug) return redirectTo('/');

  const base = String(env.SUPABASE_URL ?? '').replace(/\/+$/, '');
  const key = String(env.SUPABASE_ANON_KEY ?? '');
  if (!base || !key) return redirectTo('/');

  const authHeaders = { apikey: key, Authorization: `Bearer ${key}` };

  try {
    const lookup = await fetch(
      `${base}/rest/v1/services?slug=eq.${encodeURIComponent(slug)}&status=eq.approved&select=id,url&limit=1`,
      { headers: { ...authHeaders, Accept: 'application/json' } },
    );
    if (!lookup.ok) return redirectTo('/');

    const rows = await lookup.json();
    const service = Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
    if (!service || !/^https?:\/\//i.test(String(service.url ?? ''))) return redirectTo('/');

    // Click counting is best-effort and never blocks the redirect.
    const record = (async () => {
      try {
        const visitor = await buildVisitorHash(request);
        await fetch(`${base}/rest/v1/rpc/record_service_click`, {
          method: 'POST',
          headers: { ...authHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({ p_service_id: service.id, p_visitor: visitor }),
        });
      } catch {
        // ignore counting failures
      }
    })();

    if (typeof context.waitUntil === 'function') context.waitUntil(record);
    else await record;

    return redirectTo(String(service.url));
  } catch {
    return redirectTo('/');
  }
}
