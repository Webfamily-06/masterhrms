"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

/**
 * Syncs active hub tab cleanly with `?tab=<key>` in the browser URL without full page reloads.
 */
export function usePayrollHubTab<T extends string>(
  validTabs: readonly T[],
  defaultTab: T,
  aliases?: Record<string, T>
): [T, (next: T) => void] {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const resolveTab = useCallback(
    (raw: string | null): T => {
      if (!raw) return defaultTab;
      const clean = raw.toLowerCase().trim();
      if (aliases && aliases[clean]) return aliases[clean];
      return (validTabs as readonly string[]).includes(clean) ? (clean as T) : defaultTab;
    },
    [validTabs, defaultTab, aliases]
  );

  const [activeTab, setActiveTabState] = useState<T>(() => resolveTab(searchParams?.get("tab") ?? null));

  useEffect(() => {
    const resolved = resolveTab(searchParams?.get("tab") ?? null);
    setActiveTabState(resolved);
  }, [searchParams, resolveTab]);

  const setActiveTab = useCallback(
    (next: T) => {
      setActiveTabState(next);
      const params = new URLSearchParams(searchParams?.toString() || "");
      params.set("tab", next);
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [pathname, router, searchParams]
  );

  return [activeTab, setActiveTab];
}

export function PayrollTabLoader({ label = "Loading module..." }: { label?: string }) {
  return (
    <div className="rounded-xl border border-border/70 bg-card p-10 text-center text-sm text-muted-foreground">
      <div className="inline-flex items-center gap-2">
        <span className="size-4 rounded-full border-2 border-primary border-t-transparent animate-spin" />
        <span>{label}</span>
      </div>
    </div>
  );
}
