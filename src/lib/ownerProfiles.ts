import { useEffect, useState } from 'react';
import { supabase } from './supabase';

/** Minimal owner profile needed to render an author avatar on cards. */
export interface OwnerProfile {
  display_name: string;
  avatar_url: string | null;
}

// Module-level cache keyed by profile id so many cards from the same owner share one query.
// `null` means the profile row does not exist.
const cache = new Map<string, OwnerProfile | null>();
// In-flight requests dedupe concurrent callers (e.g. React StrictMode double effects, card grids).
const pending = new Map<string, Promise<OwnerProfile | null>>();
// Subscribers (e.g. the header avatar) refresh when a profile is edited in this session.
const listeners = new Set<() => void>();

function notifyListeners(): void {
  for (const listener of listeners) listener();
}

/** Replace the cached profile after the owner edits it (avatar/name) so UI updates immediately. */
export function setOwnerProfileCache(id: string, profile: OwnerProfile): void {
  cache.set(id, profile);
  pending.delete(id);
  notifyListeners();
}

export function invalidateOwnerProfile(id: string): void {
  cache.delete(id);
  pending.delete(id);
  notifyListeners();
}

function toOwnerProfile(row: { display_name?: unknown; avatar_url?: unknown }): OwnerProfile {
  const displayName = typeof row.display_name === 'string' ? row.display_name : '';
  const avatarUrl =
    typeof row.avatar_url === 'string' && row.avatar_url.trim() ? row.avatar_url.trim() : null;
  return { display_name: displayName, avatar_url: avatarUrl };
}

export function fetchOwnerProfile(ownerId: string): Promise<OwnerProfile | null> {
  if (cache.has(ownerId)) return Promise.resolve(cache.get(ownerId) ?? null);
  const inflight = pending.get(ownerId);
  if (inflight) return inflight;

  const request = (async (): Promise<OwnerProfile | null> => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, display_name, avatar_url')
        .eq('id', ownerId)
        .maybeSingle();
      if (error) {
        // Quietly treat a failed lookup as "no profile"; do not cache so a later mount can retry.
        return null;
      }
      if (!data) {
        cache.set(ownerId, null);
        return null;
      }
      const profile = toOwnerProfile(data as { display_name?: unknown; avatar_url?: unknown });
      cache.set(ownerId, profile);
      return profile;
    } catch {
      return null;
    } finally {
      pending.delete(ownerId);
    }
  })();

  pending.set(ownerId, request);
  return request;
}

/**
 * Returns the cached owner profile for `ownerId`, or null while loading / when unavailable.
 * Never logs errors.
 */
export function useOwnerProfile(
  ownerId: string | undefined,
): { display_name: string; avatar_url: string | null } | null {
  const [profile, setProfile] = useState<OwnerProfile | null>(() =>
    ownerId && cache.has(ownerId) ? (cache.get(ownerId) ?? null) : null,
  );

  useEffect(() => {
    if (!ownerId) {
      setProfile(null);
      return undefined;
    }
    if (cache.has(ownerId)) {
      setProfile(cache.get(ownerId) ?? null);
      return undefined;
    }
    let cancelled = false;
    setProfile(null);
    void fetchOwnerProfile(ownerId).then((result) => {
      if (!cancelled) setProfile(result);
    });
    return () => {
      cancelled = true;
    };
  }, [ownerId]);

  useEffect(() => {
    if (!ownerId) return undefined;
    const onChange = () => {
      if (cache.has(ownerId)) setProfile(cache.get(ownerId) ?? null);
    };
    listeners.add(onChange);
    return () => {
      listeners.delete(onChange);
    };
  }, [ownerId]);

  return profile;
}
