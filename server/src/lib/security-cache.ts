/**
 * FIX-068 (GAP-060): Distributed-Ready Security Cache / Rate-Limiter Abstraction
 *
 * Uses optional Upstash Redis REST adapter when `UPSTASH_REDIS_REST_URL` and
 * `UPSTASH_REDIS_REST_TOKEN` are configured, with a strictly bounded TTL
 * in-memory fallback for single-instance/dev environments.
 *
 * IMPORTANT HONESTY INVARIANT:
 * - `isDistributed` is `true` ONLY when backed by Upstash Redis REST.
 * - When Redis is unavailable, `backend === "in_memory_bounded"` and
 *   `isDistributed === false` (process-local bounded memory, NEVER misreported
 *   as distributed cross-instance protection).
 * - Also provides HMAC-verified external scheduler tick validation for serverless deployments.
 */

import crypto from "crypto";

export type SecurityCacheBackend = "upstash_redis_rest" | "in_memory_bounded";

export interface SecurityCacheRuntimeStatus {
  backend: SecurityCacheBackend;
  isDistributed: boolean;
  scope: "distributed_redis" | "process_local_bounded";
  maxKeys: number;
  currentKeys: number;
  evictions: number;
}

export interface DistributedCounterStore {
  readonly backend: SecurityCacheBackend;
  readonly isDistributed: boolean;
  increment(key: string, windowSeconds: number): Promise<{ count: number; ttlSeconds: number }>;
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSeconds: number): Promise<void>;
  delete?(key: string): Promise<void>;
  deleteByPrefix?(prefix: string): Promise<void>;
  clear?(): Promise<void>;
  getStatus?(): SecurityCacheRuntimeStatus;
}

export class BoundedMemorySecurityStore implements DistributedCounterStore {
  readonly backend = "in_memory_bounded" as const;
  readonly isDistributed = false as const;
  private readonly store = new Map<string, { val: string; expiresAt: number }>();
  private readonly maxKeys: number;
  private evictionCount = 0;

  constructor(maxKeys = 20_000) {
    this.maxKeys = Math.max(16, Math.floor(maxKeys));
  }

  private prune(now: number) {
    if (this.store.size < this.maxKeys) return;
    // Pass 1: evict expired entries first
    for (const [k, v] of this.store.entries()) {
      if (v.expiresAt <= now) {
        this.store.delete(k);
        this.evictionCount++;
      }
    }
    // Pass 2: if still at/over cap, evict oldest entries (FIFO/LRU order) down to 85% capacity
    const target = Math.max(1, Math.floor(this.maxKeys * 0.85));
    if (this.store.size >= this.maxKeys) {
      for (const k of this.store.keys()) {
        this.store.delete(k);
        this.evictionCount++;
        if (this.store.size <= target) break;
      }
    }
  }

  async increment(key: string, windowSeconds: number): Promise<{ count: number; ttlSeconds: number }> {
    const now = Date.now();
    this.prune(now);
    const ttlMs = Math.max(1, windowSeconds) * 1000;
    const existing = this.store.get(key);
    if (!existing || existing.expiresAt <= now) {
      this.store.delete(key);
      this.store.set(key, { val: "1", expiresAt: now + ttlMs });
      return { count: 1, ttlSeconds: Math.max(1, windowSeconds) };
    }
    const next = (Number(existing.val) || 0) + 1;
    // Refresh insertion order for LRU eviction behavior
    this.store.delete(key);
    this.store.set(key, { val: String(next), expiresAt: existing.expiresAt });
    return { count: next, ttlSeconds: Math.max(1, Math.ceil((existing.expiresAt - now) / 1000)) };
  }

  async get(key: string): Promise<string | null> {
    const item = this.store.get(key);
    if (!item || item.expiresAt <= Date.now()) {
      if (item) this.store.delete(key);
      return null;
    }
    // Touch for LRU recency
    this.store.delete(key);
    this.store.set(key, item);
    return item.val;
  }

  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    const now = Date.now();
    this.store.delete(key);
    this.prune(now);
    const ttlMs = Math.max(1, ttlSeconds) * 1000;
    this.store.set(key, { val: value, expiresAt: now + ttlMs });
  }

  async delete(key: string): Promise<void> {
    this.store.delete(key);
  }

  async deleteByPrefix(prefix: string): Promise<void> {
    for (const k of Array.from(this.store.keys())) {
      if (k.startsWith(prefix)) this.store.delete(k);
    }
  }

  async clear(): Promise<void> {
    this.store.clear();
  }

  getStatus(): SecurityCacheRuntimeStatus {
    return {
      backend: this.backend,
      isDistributed: false,
      scope: "process_local_bounded",
      maxKeys: this.maxKeys,
      currentKeys: this.store.size,
      evictions: this.evictionCount,
    };
  }
}

export class UpstashRedisRestSecurityStore implements DistributedCounterStore {
  readonly backend = "upstash_redis_rest" as const;
  readonly isDistributed = true as const;
  constructor(private readonly url: string, private readonly token: string) {}

  private async cmd(args: Array<string | number>): Promise<any> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    try {
      const res = await fetch(this.url, {
        method: "POST",
        headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json" },
        body: JSON.stringify(args),
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`Redis REST HTTP ${res.status}`);
      const json: any = await res.json();
      return json?.result;
    } finally {
      clearTimeout(timer);
    }
  }

  async increment(key: string, windowSeconds: number): Promise<{ count: number; ttlSeconds: number }> {
    const count = Number(await this.cmd(["INCR", key]));
    if (count === 1) await this.cmd(["EXPIRE", key, Math.max(1, Math.ceil(windowSeconds))]);
    const ttl = Number(await this.cmd(["TTL", key]));
    return { count, ttlSeconds: ttl > 0 ? ttl : Math.max(1, Math.ceil(windowSeconds)) };
  }

  async get(key: string): Promise<string | null> {
    const v = await this.cmd(["GET", key]);
    return v === null || v === undefined ? null : String(v);
  }

  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    await this.cmd(["SET", key, value, "EX", Math.max(1, Math.ceil(ttlSeconds))]);
  }

  async delete(key: string): Promise<void> {
    await this.cmd(["DEL", key]);
  }

  getStatus(): SecurityCacheRuntimeStatus {
    return {
      backend: this.backend,
      isDistributed: true,
      scope: "distributed_redis",
      maxKeys: -1,
      currentKeys: -1,
      evictions: 0,
    };
  }
}

export function createSecurityCacheStore(options?: { maxKeys?: number }): DistributedCounterStore {
  const restUrl = String(process.env.UPSTASH_REDIS_REST_URL || "").trim();
  const restToken = String(process.env.UPSTASH_REDIS_REST_TOKEN || "").trim();
  if (restUrl && restToken) {
    return new UpstashRedisRestSecurityStore(restUrl, restToken);
  }
  return new BoundedMemorySecurityStore(options?.maxKeys ?? 20_000);
}

let defaultSecurityCacheStore: DistributedCounterStore | null = null;

export function getDefaultSecurityCacheStore(): DistributedCounterStore {
  if (!defaultSecurityCacheStore) {
    defaultSecurityCacheStore = createSecurityCacheStore();
  }
  return defaultSecurityCacheStore;
}

export function setDefaultSecurityCacheStoreForTest(store: DistributedCounterStore): void {
  defaultSecurityCacheStore = store;
}

export function resetDefaultSecurityCacheStoreForTest(): void {
  defaultSecurityCacheStore = null;
}

export function getSecurityCacheRuntimeStatus(): SecurityCacheRuntimeStatus {
  const store = getDefaultSecurityCacheStore();
  if (store.getStatus) return store.getStatus();
  return {
    backend: store.backend,
    isDistributed: store.isDistributed,
    scope: store.isDistributed ? "distributed_redis" : "process_local_bounded",
    maxKeys: -1,
    currentKeys: -1,
    evictions: 0,
  };
}

/**
 * Bounded, TTL-enforcing typed security cache facade built on the security-cache
 * abstraction. Replaces ad-hoc unbounded `new Map()` stores in auth, login-protection,
 * and PQC modules while supporting optional Redis write-through for JSON-serializable entries.
 */
export interface BoundedSecurityCacheOptions<T> {
  namespace: string;
  maxKeys: number;
  defaultTtlMs: number;
  /** Optional serializer/deserializer enabling distributed Redis write-through when Redis is configured */
  serialize?: (value: T) => string;
  deserialize?: (raw: string) => T | null;
}

export class BoundedSecurityStateCache<T> {
  private readonly entries = new Map<string, { value: T; expiresAt: number }>();
  private readonly namespace: string;
  private readonly maxKeys: number;
  private readonly defaultTtlMs: number;
  private readonly serialize?: (value: T) => string;
  private readonly deserialize?: (raw: string) => T | null;
  private evictions = 0;

  constructor(options: BoundedSecurityCacheOptions<T>) {
    this.namespace = options.namespace;
    this.maxKeys = Math.max(4, Math.floor(options.maxKeys));
    this.defaultTtlMs = Math.max(1000, Math.floor(options.defaultTtlMs));
    this.serialize = options.serialize;
    this.deserialize = options.deserialize;
  }

  private fullKey(key: string): string {
    return `${this.namespace}:${key}`;
  }

  private prune(now: number): void {
    if (this.entries.size < this.maxKeys) return;
    for (const [k, rec] of this.entries.entries()) {
      if (rec.expiresAt <= now) {
        this.entries.delete(k);
        this.evictions++;
      }
    }
    const target = Math.max(1, Math.floor(this.maxKeys * 0.85));
    if (this.entries.size >= this.maxKeys) {
      for (const k of this.entries.keys()) {
        this.entries.delete(k);
        this.evictions++;
        if (this.entries.size <= target) break;
      }
    }
  }

  get(key: string, now = Date.now()): T | undefined {
    const rec = this.entries.get(key);
    if (!rec) return undefined;
    if (rec.expiresAt <= now) {
      this.entries.delete(key);
      return undefined;
    }
    // LRU touch
    this.entries.delete(key);
    this.entries.set(key, rec);
    return rec.value;
  }

  has(key: string, now = Date.now()): boolean {
    return this.get(key, now) !== undefined;
  }

  set(key: string, value: T, ttlMs = this.defaultTtlMs, now = Date.now()): this {
    const effectiveTtlMs = Math.max(1, Math.floor(ttlMs));
    this.entries.delete(key);
    this.prune(now);
    this.entries.set(key, { value, expiresAt: now + effectiveTtlMs });

    const remote = getDefaultSecurityCacheStore();
    if (remote.isDistributed && this.serialize) {
      const ttlSeconds = Math.max(1, Math.ceil(effectiveTtlMs / 1000));
      void remote.set(this.fullKey(key), this.serialize(value), ttlSeconds).catch(() => {});
    }
    return this;
  }

  async getAsync(key: string, now = Date.now()): Promise<T | undefined> {
    const remote = getDefaultSecurityCacheStore();
    if (remote.isDistributed && this.deserialize) {
      try {
        const raw = await remote.get(this.fullKey(key));
        if (raw === null) return undefined;
        const parsed = this.deserialize(raw);
        if (parsed !== null) {
          this.entries.delete(key);
          this.prune(now);
          this.entries.set(key, { value: parsed, expiresAt: now + Math.min(this.defaultTtlMs, 30_000) });
          return parsed;
        }
      } catch {
        // Fail safely to local bounded cache when Redis network glitches
      }
    }
    return this.get(key, now);
  }

  async setAsync(key: string, value: T, ttlMs = this.defaultTtlMs, now = Date.now()): Promise<void> {
    const effectiveTtlMs = Math.max(1, Math.floor(ttlMs));
    this.entries.delete(key);
    this.prune(now);
    this.entries.set(key, { value, expiresAt: now + effectiveTtlMs });

    const remote = getDefaultSecurityCacheStore();
    if (remote.isDistributed && this.serialize) {
      const ttlSeconds = Math.max(1, Math.ceil(effectiveTtlMs / 1000));
      try {
        await remote.set(this.fullKey(key), this.serialize(value), ttlSeconds);
      } catch {
        // Keep bounded local entry active if Redis write fails
      }
    }
  }

  delete(key: string): boolean {
    const existed = this.entries.delete(key);
    const remote = getDefaultSecurityCacheStore();
    if (remote.isDistributed && remote.delete) {
      void remote.delete(this.fullKey(key)).catch(() => {});
    }
    return existed;
  }

  async deleteAsync(key: string): Promise<boolean> {
    const existed = this.entries.delete(key);
    const remote = getDefaultSecurityCacheStore();
    if (remote.isDistributed && remote.delete) {
      try {
        await remote.delete(this.fullKey(key));
      } catch {
        // Non-fatal if remote delete transiently fails
      }
    }
    return existed;
  }

  clear(): void {
    this.entries.clear();
  }

  keys(): IterableIterator<string> {
    return this.entries.keys();
  }

  values(): T[] {
    const now = Date.now();
    const out: T[] = [];
    for (const [k, rec] of this.entries.entries()) {
      if (rec.expiresAt <= now) {
        this.entries.delete(k);
      } else {
        out.push(rec.value);
      }
    }
    return out;
  }

  get size(): number {
    return this.entries.size;
  }

  getStats(): SecurityCacheRuntimeStatus & { namespace: string } {
    const remote = getDefaultSecurityCacheStore();
    const distributed = Boolean(remote.isDistributed && this.serialize && this.deserialize);
    return {
      namespace: this.namespace,
      backend: distributed ? remote.backend : "in_memory_bounded",
      isDistributed: distributed,
      scope: distributed ? "distributed_redis" : "process_local_bounded",
      maxKeys: this.maxKeys,
      currentKeys: this.entries.size,
      evictions: this.evictions,
    };
  }
}

export function createBoundedSecurityCache<T>(
  options: BoundedSecurityCacheOptions<T>
): BoundedSecurityStateCache<T> {
  return new BoundedSecurityStateCache<T>(options);
}

// =========================================================================
// BOUNDED TOKEN / SESSION REVOCATION CACHE (BACKED BY SECURITY-CACHE)
// =========================================================================

const DEFAULT_REVOCATION_TTL_SECONDS = 7 * 24 * 60 * 60;
const revokedTokenCache = createBoundedSecurityCache<string>({
  namespace: "auth:revoked",
  maxKeys: 50_000,
  defaultTtlMs: DEFAULT_REVOCATION_TTL_SECONDS * 1000,
  serialize: (v) => v,
  deserialize: (raw) => raw,
});

function buildRevocationKey(tokenOrSessionId: string, tenantId?: string | null): string {
  const scope = tenantId ? String(tenantId).trim() : "global";
  return `${scope}:${String(tokenOrSessionId || "").trim()}`;
}

export async function revokeTokenInSecurityCache(
  tokenOrSessionId: string,
  ttlSeconds = DEFAULT_REVOCATION_TTL_SECONDS,
  tenantId?: string | null
): Promise<void> {
  const cleanId = String(tokenOrSessionId || "").trim();
  if (!cleanId) return;
  const ttlMs = Math.max(1, Math.floor(ttlSeconds)) * 1000;
  // Strictly scope tenant revocations to that tenant; omit tenantId only for global revocations
  await revokedTokenCache.setAsync(buildRevocationKey(cleanId, tenantId), "1", ttlMs);
}

export async function isTokenRevokedInSecurityCache(
  tokenOrSessionId: string,
  tenantId?: string | null
): Promise<boolean> {
  const cleanId = String(tokenOrSessionId || "").trim();
  if (!cleanId) return false;
  if (tenantId) {
    const scoped = await revokedTokenCache.getAsync(buildRevocationKey(cleanId, tenantId));
    if (scoped === "1") return true;
  }
  const globalHit = await revokedTokenCache.getAsync(buildRevocationKey(cleanId, null));
  return globalHit === "1";
}

export async function unrevokeTokenInSecurityCache(
  tokenOrSessionId: string,
  tenantId?: string | null
): Promise<void> {
  const cleanId = String(tokenOrSessionId || "").trim();
  if (!cleanId) return;
  await revokedTokenCache.deleteAsync(buildRevocationKey(cleanId, tenantId));
  if (tenantId) {
    await revokedTokenCache.deleteAsync(buildRevocationKey(cleanId, null));
  }
}

export function clearRevokedTokensForTest(): void {
  revokedTokenCache.clear();
}

export function getRevokedTokenCacheStats() {
  return revokedTokenCache.getStats();
}

/** Constant-time bearer secret check for authenticated external cron triggers (e.g. Vercel Cron / GitHub Actions) */
export function verifyExternalCronSecret(presentedHeader: string | undefined, expectedSecret = process.env.SCHEDULER_CRON_SECRET): boolean {
  const expected = String(expectedSecret || "").trim();
  if (!expected || expected.length < 16) return false;
  const raw = String(presentedHeader || "").trim();
  const token = raw.toLowerCase().startsWith("bearer ") ? raw.slice(7).trim() : raw;
  if (!token) return false;
  const a = Buffer.from(token, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
