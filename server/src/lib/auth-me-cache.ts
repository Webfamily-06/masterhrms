/**
 * Short-TTL, size-bounded in-memory cache for GET /api/auth/me responses.
 * Keyed strictly by (userId, tenantId, impersonation/PQC context) so repeated
 * workspace page loads resolve in < 50 ms without ever leaking data across
 * tenants, users, or impersonation boundaries.
 */

export const AUTH_ME_CACHE_TTL_MS = 20_000; // 20s short-TTL window
export const AUTH_ME_CACHE_MAX_ENTRIES = 500;

export interface AuthMeCacheKeyInput {
  userId: string;
  tenantId?: string | null;
  isImpersonating?: boolean;
  impersonatorEmail?: string | null;
  pqcVerified?: boolean;
  pqcAlg?: string | null;
  pqcKid?: string | null;
}

interface AuthMeCacheEntry<T = any> {
  userId: string;
  tenantId: string;
  resolvedTenantId: string;
  payload: T;
  expiresAt: number;
}

export class AuthMeCacheStore {
  private readonly store = new Map<string, AuthMeCacheEntry>();
  private readonly ttlMs: number;
  private readonly maxEntries: number;
  private hits = 0;
  private misses = 0;

  constructor(options?: { ttlMs?: number; maxEntries?: number }) {
    this.ttlMs = options?.ttlMs ?? AUTH_ME_CACHE_TTL_MS;
    this.maxEntries = options?.maxEntries ?? AUTH_ME_CACHE_MAX_ENTRIES;
  }

  buildKey(input: AuthMeCacheKeyInput): string {
    const uid = String(input.userId || "").trim();
    const tid = String(input.tenantId || "platform").trim() || "platform";
    const imp = input.isImpersonating
      ? `imp:${String(input.impersonatorEmail || "super").trim()}`
      : "std";
    const pqc = input.pqcVerified
      ? `pqc:${String(input.pqcAlg || "")}:${String(input.pqcKid || "")}`
      : "nopqc";
    return `${uid}::${tid}::${imp}::${pqc}`;
  }

  get<T = any>(key: string, now = Date.now()): T | null {
    const entry = this.store.get(key);
    if (!entry) {
      this.misses++;
      return null;
    }
    if (now >= entry.expiresAt) {
      this.store.delete(key);
      this.misses++;
      return null;
    }
    // Refresh LRU position on hit
    this.store.delete(key);
    this.store.set(key, entry);
    this.hits++;
    return entry.payload as T;
  }

  set<T = any>(
    key: string,
    meta: { userId: string; tenantId?: string | null; resolvedTenantId?: string | null },
    payload: T,
    now = Date.now(),
    ttlOverrideMs?: number
  ): void {
    // Evict expired or oldest entries if at capacity
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      this.pruneExpired(now);
      while (this.store.size >= this.maxEntries) {
        const oldestKey = this.store.keys().next().value;
        if (oldestKey === undefined) break;
        this.store.delete(oldestKey);
      }
    }

    const ttl = ttlOverrideMs ?? this.ttlMs;
    const tid = String(meta.tenantId || "platform").trim() || "platform";
    const rTid = String(meta.resolvedTenantId || tid).trim() || tid;
    this.store.set(key, {
      userId: meta.userId,
      tenantId: tid,
      resolvedTenantId: rTid,
      payload,
      expiresAt: now + ttl,
    });
  }

  invalidate(userId?: string, tenantId?: string): number {
    if (!userId && !tenantId) {
      const removed = this.store.size;
      this.store.clear();
      return removed;
    }

    let removed = 0;
    for (const [key, entry] of this.store.entries()) {
      const userMatches = !userId || entry.userId === userId;
      const tenantMatches =
        !tenantId || entry.tenantId === tenantId || entry.resolvedTenantId === tenantId;
      if (userMatches && tenantMatches) {
        this.store.delete(key);
        removed++;
      }
    }
    return removed;
  }

  pruneExpired(now = Date.now()): number {
    let removed = 0;
    for (const [key, entry] of this.store.entries()) {
      if (now >= entry.expiresAt) {
        this.store.delete(key);
        removed++;
      }
    }
    return removed;
  }

  size(): number {
    return this.store.size;
  }

  stats() {
    return {
      size: this.store.size,
      maxEntries: this.maxEntries,
      ttlMs: this.ttlMs,
      hits: this.hits,
      misses: this.misses,
    };
  }

  clear(): void {
    this.store.clear();
    this.hits = 0;
    this.misses = 0;
  }
}

export const authMeCache = new AuthMeCacheStore();

export type AuthMeInvalidationListener = (userId?: string, tenantId?: string) => void;
const authMeInvalidationListeners = new Set<AuthMeInvalidationListener>();

export function onAuthMeCacheInvalidate(listener: AuthMeInvalidationListener): () => void {
  authMeInvalidationListeners.add(listener);
  return () => {
    authMeInvalidationListeners.delete(listener);
  };
}

export function buildAuthMeCacheKey(input: AuthMeCacheKeyInput): string {
  return authMeCache.buildKey(input);
}

export function getCachedAuthMe<T = any>(key: string, now?: number): T | null {
  return authMeCache.get<T>(key, now);
}

export function setCachedAuthMe<T = any>(
  key: string,
  meta: { userId: string; tenantId?: string | null; resolvedTenantId?: string | null },
  payload: T,
  now?: number
): void {
  authMeCache.set(key, meta, payload, now);
}

export function invalidateAuthMeCache(userId?: string, tenantId?: string): number {
  const removed = authMeCache.invalidate(userId, tenantId);
  for (const listener of authMeInvalidationListeners) {
    try {
      listener(userId, tenantId);
    } catch {
      // Never allow downstream cache listeners to break auth invalidation
    }
  }
  return removed;
}
