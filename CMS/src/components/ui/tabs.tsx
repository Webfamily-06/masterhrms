"use client";

import * as React from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs";

import { cn } from "@/lib/utils";
import { OverlayScopeContext } from "@/components/ui/overlay-scope";
import { pageTabsStore, usePageTabsHostMounted } from "@/lib/page-tabs-store";

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? React.useLayoutEffect : React.useEffect;

/**
 * Tabs -> Sidebar Menu standard.
 * A page-level <Tabs> (not inside a Dialog/Sheet and not nested in another Tabs) hoists its triggers
 * into the sidebar "Page Menu" and hides its in-page tab list. Pass `sidebarMenu={false}` to keep
 * a Tabs inline (e.g. small chart range toggles).
 */
interface TabsCtxValue {
  ownerId: string | null;
}
const TabsCtx = React.createContext<TabsCtxValue | null>(null);

function textOf(node: React.ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).filter(Boolean).join(" ");
  if (React.isValidElement(node)) return textOf((node.props as { children?: React.ReactNode }).children);
  return "";
}

type TabsProps = React.ComponentPropsWithoutRef<typeof TabsPrimitive.Root> & {
  /** Set false to keep this Tabs inline instead of moving it to the sidebar. */
  sidebarMenu?: boolean;
};

const Tabs = React.forwardRef<React.ElementRef<typeof TabsPrimitive.Root>, TabsProps>(
  ({ value, defaultValue, onValueChange, sidebarMenu = true, ...props }, ref) => {
    const insideOverlay = React.useContext(OverlayScopeContext);
    const parent = React.useContext(TabsCtx);
    const pageLevel = sidebarMenu && !insideOverlay && !parent;
    const id = React.useId();

    const isControlled = value !== undefined;
    const [internal, setInternal] = React.useState<string | undefined>(defaultValue);
    const current = isControlled ? value : internal;

    const handleChange = React.useCallback(
      (next: string) => {
        if (!isControlled) setInternal(next);
        onValueChange?.(next);
      },
      [isControlled, onValueChange],
    );

    const latestSetActiveRef = React.useRef(handleChange);
    const latestActiveRef = React.useRef(current);

    useIsomorphicLayoutEffect(() => {
      latestSetActiveRef.current = handleChange;
      latestActiveRef.current = current;
    }, [handleChange, current]);

    useIsomorphicLayoutEffect(() => {
      if (!pageLevel) return;
      return pageTabsStore.registerOwner(
        id,
        (next) => latestSetActiveRef.current(next),
        latestActiveRef.current,
      );
    }, [pageLevel, id]);

    useIsomorphicLayoutEffect(() => {
      if (!pageLevel) return;
      pageTabsStore.updateOwner(id, { active: current });
    }, [pageLevel, id, current]);

    const ctx = React.useMemo<TabsCtxValue>(() => ({ ownerId: pageLevel ? id : null }), [pageLevel, id]);

    return (
      <TabsCtx.Provider value={ctx}>
        <TabsPrimitive.Root
          ref={ref}
          {...props}
          {...(current !== undefined ? { value: current } : {})}
          onValueChange={handleChange}
        />
      </TabsCtx.Provider>
    );
  },
);
Tabs.displayName = "Tabs";

const TabsList = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.List>
>(({ className, ...props }, ref) => {
  const ctx = React.useContext(TabsCtx);
  const hostMounted = usePageTabsHostMounted();
  // Triggers stay mounted (display:none) so they can register themselves in the sidebar menu.
  const hoisted = Boolean(ctx?.ownerId) && hostMounted;
  return (
    <TabsPrimitive.List
      ref={ref}
      className={cn(
        "inline-flex min-h-11 items-center justify-center rounded-xl bg-muted/70 p-1 text-muted-foreground border border-border/50",
        className,
        hoisted && "hidden",
      )}
      {...props}
    />
  );
});
TabsList.displayName = TabsPrimitive.List.displayName;

const TabsTrigger = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>
>(({ className, ...props }, ref) => {
  const ctx = React.useContext(TabsCtx);
  const ownerId = ctx?.ownerId ?? null;
  const triggerValue = props.value;
  const triggerDisabled = props.disabled;
  const label = textOf(props.children).trim() || triggerValue;
  useIsomorphicLayoutEffect(() => {
    if (!ownerId) return;
    pageTabsStore.upsertItem(ownerId, { value: triggerValue, label, disabled: triggerDisabled });
  }, [ownerId, triggerValue, label, triggerDisabled]);
  useIsomorphicLayoutEffect(() => {
    if (!ownerId) return;
    return () => pageTabsStore.removeItem(ownerId, triggerValue);
  }, [ownerId, triggerValue]);
  return (
  <TabsPrimitive.Trigger
    ref={ref}
    className={cn(
      "inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-lg px-3 py-2 text-xs sm:text-sm font-medium ring-offset-background cursor-pointer transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 disabled:cursor-not-allowed data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-xs",
      className,
    )}
    {...props}
  />
  );
});
TabsTrigger.displayName = TabsPrimitive.Trigger.displayName;

const TabsContent = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Content
    ref={ref}
    className={cn(
      "mt-2 ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 data-[state=active]:animate-in data-[state=active]:fade-in-0 data-[state=active]:duration-200",
      className,
    )}
    {...props}
  />
));
TabsContent.displayName = TabsPrimitive.Content.displayName;

export { Tabs, TabsList, TabsTrigger, TabsContent };
