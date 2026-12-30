'use client';

import React, { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import {
  Building2,
  Briefcase,
  Handshake,
  Landmark,
  LayoutGrid,
  Settings2,
  ShoppingCart,
} from "lucide-react";

export type TenantSuiteKey =
  | "all"
  | "hrms"
  | "projects"
  | "crm"
  | "pos"
  | "finance"
  | "admin";

export interface TenantSuiteDefinition {
  key: TenantSuiteKey;
  label: string;
  shortLabel: string;
  /** Tenant sidebar section keys belonging to this suite */
  sectionKeys: readonly string[];
  /** Core entitlement key (optional) */
  coreKey?: "hrms" | "projects" | "crm" | "commerce" | "finance";
}

export const TENANT_SUITE_DEFINITIONS: readonly TenantSuiteDefinition[] = [
  {
    key: "all",
    label: "All Suites",
    shortLabel: "All",
    sectionKeys: [
      "dashboard",
      "hr_people",
      "work_management",
      "sales_crm",
      "procurement_inventory",
      "finance_accounting",
      "customer_support",
      "communication_collaboration",
      "ai_automation",
      "reports_analytics",
      "workspace_administration",
    ],
  },
  {
    key: "hrms",
    label: "HR & People",
    shortLabel: "HRMS",
    coreKey: "hrms",
    sectionKeys: ["dashboard", "hr_people", "communication_collaboration", "reports_analytics"],
  },
  {
    key: "projects",
    label: "Projects",
    shortLabel: "Projects",
    coreKey: "projects",
    sectionKeys: ["dashboard", "work_management", "communication_collaboration", "reports_analytics"],
  },
  {
    key: "crm",
    label: "Sales & CRM",
    shortLabel: "CRM",
    coreKey: "crm",
    sectionKeys: ["dashboard", "sales_crm", "customer_support", "reports_analytics"],
  },
  {
    key: "pos",
    label: "POS & Inventory",
    shortLabel: "POS",
    coreKey: "commerce",
    sectionKeys: ["dashboard", "procurement_inventory", "reports_analytics"],
  },
  {
    key: "finance",
    label: "Finance & Books",
    shortLabel: "Finance",
    coreKey: "finance",
    sectionKeys: ["dashboard", "finance_accounting", "reports_analytics"],
  },
  {
    key: "admin",
    label: "Workspace Admin",
    shortLabel: "Admin",
    sectionKeys: ["dashboard", "workspace_administration", "ai_automation"],
  },
];

const SUITE_STORAGE_KEY = "masterhrms_active_tenant_suite";
const SUITE_EVENT_NAME = "masterhrms-tenant-suite-changed";

export function readStoredTenantSuite(): TenantSuiteKey {
  if (typeof window === "undefined") return "all";
  try {
    const raw = window.localStorage.getItem(SUITE_STORAGE_KEY) as TenantSuiteKey | null;
    if (raw && TENANT_SUITE_DEFINITIONS.some((s) => s.key === raw)) {
      return raw;
    }
  } catch {
    // Ignore storage access restrictions
  }
  return "all";
}

export function setStoredTenantSuite(suite: TenantSuiteKey) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SUITE_STORAGE_KEY, suite);
    window.dispatchEvent(new CustomEvent(SUITE_EVENT_NAME, { detail: suite }));
  } catch {
    // Ignore storage access restrictions
  }
}

export function useTenantSuitePreference(): [TenantSuiteKey, (suite: TenantSuiteKey) => void] {
  const [suite, setSuiteState] = useState<TenantSuiteKey>("all");

  useEffect(() => {
    setSuiteState(readStoredTenantSuite());
    const handler = (e: Event) => {
      const custom = (e as CustomEvent<TenantSuiteKey>)?.detail;
      setSuiteState(custom || readStoredTenantSuite());
    };
    window.addEventListener(SUITE_EVENT_NAME, handler);
    window.addEventListener("storage", handler);
    return () => {
      window.removeEventListener(SUITE_EVENT_NAME, handler);
      window.removeEventListener("storage", handler);
    };
  }, []);

  const updateSuite = (next: TenantSuiteKey) => {
    setSuiteState(next);
    setStoredTenantSuite(next);
  };

  return [suite, updateSuite];
}

export function getAllowedSectionKeysForSuite(suite: TenantSuiteKey): Set<string> | null {
  if (suite === "all") return null;
  const def = TENANT_SUITE_DEFINITIONS.find((s) => s.key === suite);
  return def ? new Set(def.sectionKeys) : null;
}

const SUITE_ICONS: Record<TenantSuiteKey, React.ComponentType<{ className?: string }>> = {
  all: LayoutGrid,
  hrms: Building2,
  projects: Briefcase,
  crm: Handshake,
  pos: ShoppingCart,
  finance: Landmark,
  admin: Settings2,
};

export interface TenantSuiteSwitcherProps {
  /** Allowed suites derived from tenant entitlements & user RBAC */
  availableSuites?: TenantSuiteKey[];
  variant?: "topbar" | "dropdown";
  className?: string;
}

/**
 * FIX-043: Responsive Top-Bar Suite Switcher separating HRMS, Projects, CRM, POS/Inventory,
 * Finance, and Workspace Admin views from the monolithic 194-link Tenant sidebar.
 */
export function TenantSuiteSwitcher({
  availableSuites,
  variant = "topbar",
  className,
}: TenantSuiteSwitcherProps) {
  const [activeSuite, setActiveSuite] = useTenantSuitePreference();

  const suites = TENANT_SUITE_DEFINITIONS.filter(
    (s) => !availableSuites || availableSuites.includes(s.key)
  );

  // If the previously selected suite is no longer entitled, safely reset to 'all'
  useEffect(() => {
    if (availableSuites && activeSuite !== "all" && !availableSuites.includes(activeSuite)) {
      setActiveSuite("all");
    }
  }, [availableSuites, activeSuite, setActiveSuite]);

  if (suites.length <= 2) return null;

  if (variant === "dropdown") {
    return (
      <div
        className={cn("rounded-xl border border-border/70 bg-muted/30 p-2 space-y-1.5", className)}
        role="navigation"
        aria-label="Workspace Suite Switcher"
      >
        <label
          htmlFor="mobile-tenant-suite-select"
          className="block px-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground"
        >
          Workspace Suite
        </label>
        <select
          id="mobile-tenant-suite-select"
          aria-label="Switch workspace suite"
          value={activeSuite}
          onChange={(e) => setActiveSuite(e.target.value as TenantSuiteKey)}
          className="min-h-11 w-full rounded-lg border border-border bg-background px-2.5 text-base font-medium text-foreground"
        >
          {suites.map((suite) => (
            <option key={suite.key} value={suite.key}>
              {suite.label}
            </option>
          ))}
        </select>
      </div>
    );
  }

  return (
    <div
      className={cn("flex items-center gap-1 min-w-0", className)}
      role="navigation"
      aria-label="Workspace Suite Switcher"
    >
      {/* Wide Desktop Pill Strip */}
      <div className="hidden 2xl:flex items-center gap-1 rounded-lg bg-muted/60 p-1 border border-border/60">
        {suites.map((suite) => {
          const Icon = SUITE_ICONS[suite.key];
          const active = activeSuite === suite.key;
          return (
            <button
              key={suite.key}
              type="button"
              onClick={() => setActiveSuite(suite.key)}
              aria-pressed={active}
              className={cn(
                "min-h-9 px-2.5 py-1 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer",
                active
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground hover:bg-background/80"
              )}
            >
              <Icon className="size-3.5 shrink-0" />
              <span>{suite.shortLabel}</span>
            </button>
          );
        })}
      </div>

      {/* Tablet / Laptop Compact Select */}
      <div className="2xl:hidden min-w-0">
        <select
          aria-label="Switch workspace suite"
          value={activeSuite}
          onChange={(e) => setActiveSuite(e.target.value as TenantSuiteKey)}
          className="min-h-11 max-w-[144px] truncate rounded-lg border border-border bg-background px-2.5 text-sm font-semibold text-foreground"
        >
          {suites.map((suite) => (
            <option key={suite.key} value={suite.key}>
              {suite.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
