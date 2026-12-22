"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

/**
 * Syncs an HR consolidated hub's active tab with `?tab=<key>` in the browser URL
 * without full page reloads, supporting legacy tab aliases cleanly.
 */
export function useHrHubTab<T extends string>(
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
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [pathname, router, searchParams]
  );

  return [activeTab, setActiveTab];
}

export function HrHubTabLoader({ label = "Loading module..." }: { label?: string }) {
  return (
    <div className="rounded-xl border border-border/70 bg-card p-10 text-center text-sm text-muted-foreground">
      <div className="inline-flex items-center gap-2">
        <span className="size-4 rounded-full border-2 border-primary border-t-transparent animate-spin" />
        <span>{label}</span>
      </div>
    </div>
  );
}

export interface HrHubTabItem<T extends string> {
  id: T;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  badge?: string | number;
}

export function HrHubTabBar<T extends string>({
  tabs,
  activeTab,
  onSelect,
  className = "",
}: {
  tabs: ReadonlyArray<HrHubTabItem<T>>;
  activeTab: T;
  onSelect: (tab: T) => void;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      className={`flex flex-wrap items-center gap-1.5 rounded-xl border border-border/80 bg-muted/30 p-1.5 ${className}`}
    >
      {tabs.map((t) => {
        const Icon = t.icon;
        const active = activeTab === t.id;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onSelect(t.id)}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              active
                ? "bg-background text-primary shadow-xs border border-border/80"
                : "text-muted-foreground hover:text-foreground hover:bg-background/50"
            }`}
          >
            {Icon && <Icon className="h-3.5 w-3.5 shrink-0" />}
            <span>{t.label}</span>
            {t.badge !== undefined && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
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

export function HrSubTabBar<T extends string>({
  items,
  active,
  onChange,
  extra,
}: {
  items: ReadonlyArray<{ id: T; label: string }>;
  active: T;
  onChange: (id: T) => void;
  extra?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
      <div className="flex flex-wrap items-center gap-1.5">
        {items.map((item) => {
          const isActive = active === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChange(item.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer border ${
                isActive
                  ? "bg-primary text-primary-foreground border-primary shadow-xs"
                  : "bg-card text-muted-foreground border-border/70 hover:text-foreground hover:bg-muted/50"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>
      {extra}
    </div>
  );
}
