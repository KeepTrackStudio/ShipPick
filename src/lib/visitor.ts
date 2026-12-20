import { supabase } from './supabase';
import { getKstDateString } from './utils';

const VISITOR_KEY = 'sp_visitor';
const VISIT_DAY_KEY = 'sp_visit_day';

let siteVisitRequested = false;

function randomToken(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
  } catch {
    // fall through to Math.random
  }
  return `v-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/** Persistent anonymous visitor token stored in localStorage (`sp_visitor`). */
export function getVisitorToken(): string {
  try {
    const existing = window.localStorage.getItem(VISITOR_KEY);
    if (existing) return existing;
    const token = randomToken();
    window.localStorage.setItem(VISITOR_KEY, token);
    return token;
  } catch {
    // Storage can be blocked (private mode); still return a per-session token.
    return 'storage-blocked';
  }
}

/**
 * Counts one site visit per browser per KST day.
 * Called once when the app boots; silences network errors on purpose.
 */
export function maybeRecordSiteVisit(): void {
  if (siteVisitRequested) return;
  siteVisitRequested = true;
  try {
    const today = getKstDateString();
    if (window.localStorage.getItem(VISIT_DAY_KEY) === today) return;
    window.localStorage.setItem(VISIT_DAY_KEY, today);
    void supabase
      .rpc('record_site_visit', { p_visitor: getVisitorToken() })
      .then(
        () => undefined,
        () => undefined,
      );
  } catch {
    // Ignore storage access errors.
  }
}
