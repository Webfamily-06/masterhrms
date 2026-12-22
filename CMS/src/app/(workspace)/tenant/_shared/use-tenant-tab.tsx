"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { LucideIcon } from "lucide-react";

/**
 * Syncs a Tenant Hub's active tab cleanly with `?tab=<key>` in the browser URL
 * without full page reloads, supporting legacy alias resolution.
 */
export function useTenantHubTab<T extends string>(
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

  const [activeTab, setActiveTabState] = useState<T>(() =>
    resolveTab(searchParams?.get("tab") ?? null)
  );

  useEffect(() => {
    const resolved = resolveTab(searchParams?.get("tab") ?? null);
    setActiveTabState(resolved);
  }, [searchParams, resolveTab]);

  const setActiveTab = useCallback(
    (next: T) => {
      setActiveTabState(next);
      const params = new URLSearchParams(searchParams?.toString() || "");
      params.set("tab", next);
      params.delete("sub");
      params.delete("view");
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [pathname, router, searchParams]
  );

  return [activeTab, setActiveTab];
}

export function TenantTabLoader({ label = "Loading module..." }: { label?: string }) {
  return (
    <div className="rounded-xl border border-border/70 bg-card p-10 text-center text-sm text-muted-foreground">
      <div className="inline-flex items-center gap-2">
        <span className="size-4 rounded-full border-2 border-primary border-t-transparent animate-spin" />
        <span>{label}</span>
      </div>
    </div>
  );
}

export interface TenantHubTabItem<T extends string> {
  id: T;
  label: string;
  icon: LucideIcon;
  badge?: string | number;
}

export function TenantHubTabBar<T extends string>({
  tabs,
  activeTab,
  onChange,
}: {
  tabs: ReadonlyArray<TenantHubTabItem<T>>;
  activeTab: T;
  onChange: (next: T) => void;
}) {
  return (
    <div
      role="tablist"
      className="flex flex-wrap items-center gap-1.5 rounded-xl border border-border/80 bg-muted/30 p-1.5"
    >
      {tabs.map((t) => {
        const Icon = t.icon;
        const active = activeTab === t.id;
        return (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(t.id)}
            className={`inline-flex min-h-[40px] sm:min-h-[34px] items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              active
                ? "bg-background text-primary shadow-xs border border-border/80"
                : "text-muted-foreground hover:text-foreground hover:bg-background/50"
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            <span>{t.label}</span>
            {t.badge !== undefined && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                  active
                    ? "bg-primary/10 text-primary"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {t.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
