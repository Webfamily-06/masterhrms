"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { pageTabsStore, usePageTabs } from "@/lib/page-tabs-store";

/**
 * Sidebar "Page Menu": every page-level tab (see components/ui/tabs.tsx) shows up here as a
 * sidebar menu item. Renders nothing on pages without tabs.
 */
export function PageTabsMenu({ onNavigate }: { onNavigate?: () => void }) {
  const { items, active, select } = usePageTabs();

  React.useEffect(() => pageTabsStore.mountHost(), []);

  if (items.length === 0) return null;

  return (
    <ul data-slot="page-tabs-menu">
      <li className="menu-title">
        <span>PAGE MENU</span>
      </li>
      {items.map((item) => (
        <li key={item.value}>
          <a
            href="#"
            role="tab"
            aria-selected={active === item.value}
            aria-disabled={item.disabled || undefined}
            title={item.label}
            className={cn(
              "cursor-pointer",
              active === item.value && "active",
              item.disabled && "pointer-events-none opacity-50",
            )}
            onClick={(e) => {
              e.preventDefault();
              if (item.disabled) return;
              select(item.value);
              onNavigate?.();
            }}
          >
            <i className="ph-duotone ph-squares-four"></i>
            <span className="truncate">{item.label}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
