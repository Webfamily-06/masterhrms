/**
 * Bounded LRU + TTL Cache with Stampede Protection (In-Flight Coalescing + Staggered Jitter)
 * Closes CHK-09.07 (bounded caches) & CHK-10.06 (tenant cache-aside & stampede prevention).
 */

interface CacheEntry<V> {
  value: V;
  expiresAt: number;
}

export interface BoundedCacheOptions {
  maxEntries: number;
  defaultTtlMs: number;
  /** Optional jitter fraction (0..0.3) to stagger expiration and prevent cache avalanches */
  jitterFraction?: number;
  sweepIntervalMs?: number;
}

export class BoundedCache<K, V> {
  private readonly store = new Map<K, CacheEntry<V>>();
  private readonly inFlight = new Map<K, Promise<V>>();
  private readonly maxEntries: number;
  private readonly defaultTtlMs: number;
  private readonly jitterFraction: number;
  private sweepTimer: ReturnType<typeof setInterval> | null = null;

  constructor(options: BoundedCacheOptions) {
    this.maxEntries = Math.max(10, options.maxEntries);
    this.defaultTtlMs = Math.max(1000, options.defaultTtlMs);
    this.jitterFraction = Math.min(0.3, Math.max(0, options.jitterFraction ?? 0.1));

    const sweepMs = options.sweepIntervalMs ?? Math.min(60_000, Math.max(15_000, this.defaultTtlMs));
    this.sweepTimer = setInterval(() => this.sweepExpired(), sweepMs);
    if (this.sweepTimer.unref) this.sweepTimer.unref();
  }

  private computeTtl(ttlMs?: number): number {
    const base = ttlMs ?? this.defaultTtlMs;
    if (this.jitterFraction <= 0) return base;
    const delta = base * this.jitterFraction;
    return Math.max(500, Math.round(base + (Math.random() * 2 - 1) * delta));
  }

  get(key: K): V | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (Date.now() >= entry.expiresAt) {
      this.store.delete(key);
      return undefined;
    }
    // Refresh LRU order
    this.store.delete(key);
    this.store.set(key, entry);
    return entry.value;
  }

  set(key: K, value: V, ttlMs?: number): void {
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      const oldest = this.store.keys().next().value;
      if (oldest !== undefined) this.store.delete(oldest);
    }
    this.store.set(key, {
      value,
      expiresAt: Date.now() + this.computeTtl(ttlMs),
    });
  }

  /**
   * Cache-Aside with single-flight promise coalescing (prevents thundering-herd DB stampedes).
   */
  async getOrLoad(key: K, loader: () => Promise<V>, ttlMs?: number): Promise<V> {
    const cached = this.get(key);
    if (cached !== undefined) return cached;

    const pending = this.inFlight.get(key);
    if (pending) return pending;

    const promise = (async () => {
      try {
        const value = await loader();
        this.set(key, value, ttlMs);
        return value;
      } finally {
        this.inFlight.delete(key);
      }
    })();

    this.inFlight.set(key, promise);
    return promise;
  }

  delete(key: K): boolean {
    return this.store.delete(key);
  }

  deleteByPrefix(prefix: string): number {
    let removed = 0;
    for (const key of this.store.keys()) {
      if (typeof key === "string" && key.startsWith(prefix)) {
        this.store.delete(key);
        removed++;
      }
    }
    return removed;
  }

  clear(): void {
    this.store.clear();
  }

  get size(): number {
    return this.store.size;
  }

  sweepExpired(): number {
    const now = Date.now();
    let purged = 0;
    for (const [key, entry] of this.store.entries()) {
      if (now >= entry.expiresAt) {
        this.store.delete(key);
        purged++;
      }
    }
    return purged;
  }

  dispose(): void {
    if (this.sweepTimer) {
      clearInterval(this.sweepTimer);
      this.sweepTimer = null;
    }
    this.store.clear();
    this.inFlight.clear();
  }
}
