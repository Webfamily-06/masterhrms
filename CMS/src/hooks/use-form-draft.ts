"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const DRAFT_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

export interface StoredDraft<T> {
  updatedAt: number;
  tenantScope?: string;
  data: T;
}

export interface UseFormDraftOptions<T> {
  /** Keys to omit before persisting to sessionStorage (e.g. ["password"]) */
  excludeKeys?: (keyof T | string)[];
  /** Debounce delay in ms (default: 250ms) */
  debounceMs?: number;
  /** Disable persistence conditionally */
  enabled?: boolean;
  /**
   * Tenant/user scope identifier (FIX-081).
   * When provided, drafts are stored under a tenant-scoped key AND stamped with tenantScope.
   * Any stored payload whose tenantScope does not match is rejected and purged immediately.
   */
  tenantScope?: string;
}

export function buildScopedDraftKey(storageKey: string, tenantScope?: string): string {
  const scopedSegment = tenantScope ? `::tenant=${tenantScope}` : "";
  return `hrms_form_draft_hook_v1::${storageKey}${scopedSegment}`;
}

export function readScopedDraftFromStorage<T>(
  storage: Pick<Storage, "getItem" | "removeItem">,
  fullKey: string,
  expectedTenantScope?: string,
  excludeKeys: readonly string[] = [],
  nowMs: number = Date.now()
): { data: Partial<T>; updatedAt: number } | null {
  try {
    const raw = storage.getItem(fullKey);
    if (!raw) return null;
    const parsed: StoredDraft<Partial<T>> = JSON.parse(raw);
    const scopeMatches = !expectedTenantScope || parsed?.tenantScope === expectedTenantScope;
    const notExpired = Boolean(parsed?.updatedAt && nowMs - parsed.updatedAt < DRAFT_TTL_MS);
    if (!scopeMatches || !notExpired || !parsed?.data || typeof parsed.data !== "object") {
      storage.removeItem(fullKey);
      return null;
    }
    const sanitized: Record<string, any> = { ...parsed.data };
    for (const k of excludeKeys) {
      delete sanitized[String(k)];
    }
    return { data: sanitized as Partial<T>, updatedAt: parsed.updatedAt };
  } catch {
    try {
      storage.removeItem(fullKey);
    } catch {}
    return null;
  }
}

export function writeScopedDraftToStorage<T extends Record<string, any>>(
  storage: Pick<Storage, "setItem">,
  fullKey: string,
  data: T,
  tenantScope?: string,
  excludeKeys: readonly string[] = [],
  nowMs: number = Date.now()
): number {
  const sanitized: Record<string, any> = { ...data };
  for (const k of excludeKeys) {
    delete sanitized[String(k)];
  }
  const payload: StoredDraft<Record<string, any>> = {
    updatedAt: nowMs,
    ...(tenantScope ? { tenantScope } : {}),
    data: sanitized,
  };
  storage.setItem(fullKey, JSON.stringify(payload));
  return nowMs;
}

/**
 * Reusable React hook that auto-saves tenant-scoped form state to sessionStorage and
 * restores it across browser refreshes and step navigation.
 */
export function useFormDraft<T extends Record<string, any>>(
  storageKey: string,
  initialValue: T,
  options?: UseFormDraftOptions<T>
) {
  const { excludeKeys = [], debounceMs = 250, enabled = true, tenantScope } = options || {};
  const fullKey = buildScopedDraftKey(storageKey, tenantScope);

  const [state, rawSetState] = useState<T>(initialValue);
  const [hasRestoredDraft, setHasRestoredDraft] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const hydratedRef = useRef(false);
  const isDirtyRef = useRef(false);
  const saveTimerRef = useRef<number | null>(null);
  const initialRef = useRef(initialValue);
  const excludeKeysRef = useRef(excludeKeys.map(String));
  excludeKeysRef.current = excludeKeys.map(String);

  const setState = useCallback<React.Dispatch<React.SetStateAction<T>>>((updater) => {
    isDirtyRef.current = true;
    rawSetState(updater);
  }, []);

  /**
   * Hydrate async server defaults cleanly, overlaying any valid matching tenant-scoped draft
   * so unsaved user edits survive browser refresh without clobbering server defaults when no draft exists.
   */
  const hydrateBase = useCallback(
    (baseValues: Partial<T>, overrideTenantScope?: string) => {
      const effectiveScope = overrideTenantScope ?? tenantScope;
      const effectiveKey = buildScopedDraftKey(storageKey, effectiveScope);
      initialRef.current = { ...initialRef.current, ...baseValues };

      let restored: { data: Partial<T>; updatedAt: number } | null = null;
      if (typeof window !== "undefined" && (enabled || Boolean(overrideTenantScope))) {
        try {
          window.localStorage.removeItem(effectiveKey);
        } catch {}
        restored = readScopedDraftFromStorage<T>(
          window.sessionStorage,
          effectiveKey,
          effectiveScope,
          excludeKeysRef.current
        );
      }

      if (restored) {
        rawSetState((prev) => ({ ...prev, ...baseValues, ...restored!.data }));
        setHasRestoredDraft(true);
        setLastSavedAt(restored.updatedAt);
      } else {
        rawSetState((prev) => ({ ...prev, ...baseValues }));
        setHasRestoredDraft(false);
      }
      hydratedRef.current = true;
    },
    [storageKey, tenantScope, enabled]
  );

  // Restore saved draft on mount or when tenantScope/enabled becomes ready
  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;
    try {
      try {
        window.localStorage.removeItem(fullKey);
      } catch {}
      const restored = readScopedDraftFromStorage<T>(
        window.sessionStorage,
        fullKey,
        tenantScope,
        excludeKeysRef.current
      );
      if (restored) {
        rawSetState((prev) => ({ ...prev, ...restored.data }));
        setHasRestoredDraft(true);
        setLastSavedAt(restored.updatedAt);
      }
    } catch {
      // Ignore storage errors
    } finally {
      hydratedRef.current = true;
    }
  }, [fullKey, enabled, tenantScope]);

  // Persist changes (debounced) ONLY after user interaction marks form dirty (DEFECT-028)
  useEffect(() => {
    if (!enabled || !hydratedRef.current || !isDirtyRef.current || typeof window === "undefined") return;

    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }

    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      if (!isDirtyRef.current) return;
      try {
        const now = writeScopedDraftToStorage(
          window.sessionStorage,
          fullKey,
          state,
          tenantScope,
          excludeKeysRef.current
        );
        setLastSavedAt(now);
      } catch {
        // Ignore quota / privacy mode errors
      }
    }, debounceMs);

    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [state, fullKey, debounceMs, enabled, tenantScope]);

  const clearDraft = useCallback(
    (resetToInitial = false) => {
      isDirtyRef.current = false;
      if (saveTimerRef.current !== null && typeof window !== "undefined") {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      if (typeof window !== "undefined") {
        try {
          window.sessionStorage.removeItem(fullKey);
          window.localStorage.removeItem(fullKey);
        } catch {
          // Ignore
        }
      }
      setHasRestoredDraft(false);
      setLastSavedAt(null);
      if (resetToInitial) {
        rawSetState(initialRef.current);
      }
    },
    [fullKey]
  );

  return {
    state,
    setState,
    hydrateBase,
    hasRestoredDraft,
    lastSavedAt,
    clearDraft,
  };
}
