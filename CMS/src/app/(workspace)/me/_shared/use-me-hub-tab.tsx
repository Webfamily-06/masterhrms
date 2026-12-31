"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";

/**
 * Syncs active Employee Portal hub tab cleanly with `?tab=<key>` (and optional `?sub=<key>`)
 * in the browser URL without full page reloads.
 */
export function useMeHubTab<T extends string>(
  validTabs: readonly T[],
  defaultTab: T,
  aliases?: Record<string, T>
): [T, (next: T, extraParams?: Record<string, string | null>) => void, string | null] {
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
    (next: T, extraParams?: Record<string, string | null>) => {
      setActiveTabState(next);
      const params = new URLSearchParams(searchParams?.toString() || "");
      params.set("tab", next);
      if (extraParams) {
        for (const [k, v] of Object.entries(extraParams)) {
          if (v === null || v === "") params.delete(k);
          else params.set(k, v);
        }
      } else {
        params.delete("sub");
      }
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [pathname, router, searchParams]
  );

  const subParam = searchParams?.get("sub") || searchParams?.get("view") || null;

  return [activeTab, setActiveTab, subParam];
}

export interface MeHubTabItem<T extends string> {
  id: T;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
}

export function MeHubTabBar<T extends string>({
  tabs,
  activeTab,
  onSelect,
  className,
}: {
  tabs: ReadonlyArray<MeHubTabItem<T>>;
  activeTab: T;
  onSelect: (tab: T) => void;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      className={cn(
        "flex flex-wrap items-center gap-1.5 rounded-xl border border-border/80 bg-muted/30 p-1.5",
        className
      )}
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
            className={cn(
              "inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1",
              active
                ? "bg-background text-primary shadow-xs border border-border/80"
                : "text-muted-foreground hover:text-foreground hover:bg-background/60"
            )}
          >
            {Icon ? <Icon className="h-3.5 w-3.5 shrink-0" /> : null}
            <span>{t.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function MeSubTabBar<T extends string>({
  tabs,
  activeTab,
  onSelect,
}: {
  tabs: ReadonlyArray<{ id: T; label: string }>;
  activeTab: T;
  onSelect: (tab: T) => void;
}) {
  return (
    <div
      role="tablist"
      className="flex flex-wrap items-center gap-1.5 border-b border-border/70 pb-2.5 mb-4"
    >
      {tabs.map((t) => {
        const active = activeTab === t.id;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onSelect(t.id)}
            className={cn(
              "inline-flex min-h-11 items-center rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1",
              active
                ? "border-primary/40 bg-primary/10 text-primary"
                : "border-transparent bg-muted/40 text-muted-foreground hover:text-foreground hover:bg-muted/70"
            )}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );
}

export function MeQueryErrorBanner({
  message = "We couldn't load this data. Please check your connection and try again.",
  onRetry,
  className,
}: {
  message?: string;
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col gap-3 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-foreground sm:flex-row sm:items-center sm:justify-between",
        className
      )}
    >
      <p className="font-medium leading-snug text-destructive">{message}</p>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-lg border border-destructive/40 bg-background px-4 py-2 text-sm font-semibold text-destructive transition-colors hover:bg-destructive/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive cursor-pointer"
        >
          Retry
        </button>
      ) : null}
    </div>
  );
}

export function MeTabLoader({ label = "Loading view..." }: { label?: string }) {
  return (
    <div className="rounded-xl border border-border/70 bg-card p-10 text-center text-sm text-muted-foreground">
      <div className="inline-flex items-center gap-2">
        <span className="size-4 rounded-full border-2 border-primary border-t-transparent animate-spin" />
        <span>{label}</span>
      </div>
    </div>
  );
}
