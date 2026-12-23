"use client";

import React from "react";
import { Check, ChevronDown } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { WorkspaceProfileMode, WorkspaceRoleOption } from "@/lib/profile-mode";

interface WorkspaceRoleSwitcherProps {
  availableModes: WorkspaceRoleOption[];
  activeMode: WorkspaceProfileMode;
  onSelectMode: (option: WorkspaceRoleOption) => void;
  variant: "sidebar" | "topbar" | "dropdown";
  className?: string;
}

/**
 * 100% Dynamic Role-Based Workspace Switcher:
 * - 0 or 1 role (e.g. plain Employee, Customer, Vendor): renders nothing (zero static clutter).
 * - 2 roles (e.g. Tenant ⇄ Employee, HR ⇄ Employee, POS ⇄ Employee, CRM ⇄ Employee, Manager ⇄ Employee):
 *   renders a crisp 2-way segmented switcher with dynamic labels & icons.
 * - 3+ roles (e.g. an employee assigned Manager + POS + CRM + Employee):
 *   renders a sleek dropdown role switcher listing all assigned workspace roles dynamically.
 */
export function WorkspaceRoleSwitcher({
  availableModes,
  activeMode,
  onSelectMode,
  variant,
  className,
}: WorkspaceRoleSwitcherProps) {
  if (!availableModes || availableModes.length <= 1) {
    return null;
  }

  const activeOption = availableModes.find((m) => m.id === activeMode) || availableModes[0];

  // ── Variant 1: Sidebar Switcher ──────────────────────────────────────────
  if (variant === "sidebar") {
    if (availableModes.length === 2) {
      return (
        <div className={cn("px-2 pb-2 mb-1", className)} data-testid="sidebar-role-switcher">
          <div
            className="grid grid-cols-2 gap-1 rounded-xl border border-border/70 bg-muted/40 p-1"
            role="group"
            aria-label="Switch Workspace Role"
          >
            {availableModes.map((option) => {
              const isActive = option.id === activeMode;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => onSelectMode(option)}
                  data-testid={`sidebar-role-btn-${option.id}`}
                  aria-pressed={isActive}
                  className={cn(
                    "flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-all cursor-pointer min-w-0",
                    isActive
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground hover:bg-background/60"
                  )}
                  title={`Switch to ${option.label}`}
                >
                  <i className={cn("ph-duotone text-xs shrink-0", option.iconClass)} aria-hidden="true" />
                  <span className="truncate">{option.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>
      );
    }

    // 3+ assigned roles: compact full-width dropdown in sidebar
    return (
      <div className={cn("px-2 pb-2 mb-1", className)} data-testid="sidebar-role-switcher">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              data-testid="sidebar-role-dropdown-trigger"
              className="w-full flex items-center justify-between gap-2 rounded-xl border border-border/70 bg-muted/40 hover:bg-muted/70 px-2.5 py-2 text-left transition-colors cursor-pointer"
              aria-label="Switch Workspace Role"
            >
              <span className="flex items-center gap-2 min-w-0">
                <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                  <i className={cn("ph-duotone text-xs", activeOption.iconClass)} aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[9px] font-bold uppercase tracking-wider text-muted-foreground leading-none">
                    Workspace View
                  </span>
                  <span className="block text-xs font-bold text-foreground truncate mt-0.5">
                    {activeOption.label}
                  </span>
                </span>
              </span>
              <ChevronDown className="size-3.5 text-muted-foreground shrink-0" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-60 p-1.5 rounded-xl border border-border/70 shadow-lg font-sans">
            <DropdownMenuLabel className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground px-2 py-1">
              Switch Assigned Role ({availableModes.length})
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {availableModes.map((option) => {
              const isActive = option.id === activeMode;
              return (
                <DropdownMenuItem
                  key={option.id}
                  onClick={() => onSelectMode(option)}
                  data-testid={`sidebar-role-option-${option.id}`}
                  className={cn(
                    "flex items-center justify-between gap-2 px-2 py-2 rounded-lg cursor-pointer",
                    isActive && "bg-primary/10 text-primary font-semibold"
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={cn(
                        "inline-flex size-7 shrink-0 items-center justify-center rounded-lg border",
                        isActive
                          ? "bg-primary text-primary-foreground border-primary"
                          : "bg-muted/60 text-foreground border-border/70"
                      )}
                    >
                      <i className={cn("ph-duotone text-sm", option.iconClass)} aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">{option.label}</p>
                      <p className="text-[10px] text-muted-foreground truncate">{option.description}</p>
                    </div>
                  </div>
                  {isActive && <Check className="size-3.5 text-primary shrink-0" />}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    );
  }

  // ── Variant 2: Topbar Switcher ───────────────────────────────────────────
  if (variant === "topbar") {
    if (availableModes.length === 2) {
      return (
        <div
          className={cn(
            "header-item hidden md:inline-flex items-center rounded-xl border border-border/70 bg-muted/40 p-0.5 shadow-2xs",
            className
          )}
          role="group"
          aria-label="Workspace Role Switch"
          data-testid="topbar-role-switcher"
        >
          {availableModes.map((option) => {
            const isActive = option.id === activeMode;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => onSelectMode(option)}
                data-testid={`topbar-role-btn-${option.id}`}
                aria-pressed={isActive}
                className={cn(
                  "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer",
                  isActive
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
                title={`Switch to ${option.label} (${option.route})`}
              >
                <i className={cn("ph-duotone text-sm", option.iconClass)} aria-hidden="true" />
                <span>{option.shortLabel}</span>
              </button>
            );
          })}
        </div>
      );
    }

    return (
      <div className={cn("header-item hidden md:flex", className)} data-testid="topbar-role-switcher">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              data-testid="topbar-role-dropdown-trigger"
              className="inline-flex items-center gap-1.5 h-8.5 px-2.5 rounded-xl border border-border/70 bg-muted/40 hover:bg-muted/70 text-foreground text-[11px] font-semibold shadow-2xs transition-colors cursor-pointer"
              aria-label="Switch Workspace Role"
            >
              <i className={cn("ph-duotone text-sm text-primary", activeOption.iconClass)} aria-hidden="true" />
              <span>{activeOption.shortLabel}</span>
              <Badge variant="secondary" className="text-[9px] px-1 py-0 h-4 font-bold">
                {availableModes.length}
              </Badge>
              <ChevronDown className="size-3 text-muted-foreground" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64 p-1.5 rounded-xl border border-border/70 shadow-lg font-sans">
            <DropdownMenuLabel className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground px-2 py-1">
              Switch Workspace Role
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {availableModes.map((option) => {
              const isActive = option.id === activeMode;
              return (
                <DropdownMenuItem
                  key={option.id}
                  onClick={() => onSelectMode(option)}
                  data-testid={`topbar-role-option-${option.id}`}
                  className={cn(
                    "flex items-center justify-between gap-2 px-2 py-2 rounded-lg cursor-pointer",
                    isActive && "bg-primary/10 text-primary font-semibold"
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={cn(
                        "inline-flex size-7 shrink-0 items-center justify-center rounded-lg border",
                        isActive
                          ? "bg-primary text-primary-foreground border-primary"
                          : "bg-muted/60 text-foreground border-border/70"
                      )}
                    >
                      <i className={cn("ph-duotone text-sm", option.iconClass)} aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">{option.label}</p>
                      <p className="text-[10px] text-muted-foreground truncate">{option.description}</p>
                    </div>
                  </div>
                  {isActive && <Check className="size-3.5 text-primary shrink-0" />}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    );
  }

  // ── Variant 3: User Profile Dropdown Panel ───────────────────────────────
  return (
    <div
      className={cn("mb-2 rounded-xl border border-border/70 bg-muted/30 p-2 space-y-1.5", className)}
      data-testid="profile-dropdown-role-switcher"
    >
      <div className="flex items-center justify-between px-1">
        <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
          Workspace View
        </span>
        <Badge variant="soft" className="text-[9px] py-0 h-4 px-1.5">
          {activeOption.label}
        </Badge>
      </div>
      <div className={cn("grid gap-1.5", availableModes.length === 2 ? "grid-cols-2" : "grid-cols-1")}>
        {availableModes.map((option) => {
          const isActive = option.id === activeMode;
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => onSelectMode(option)}
              data-testid={`profile-role-btn-${option.id}`}
              className={cn(
                "flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold border transition-colors cursor-pointer",
                availableModes.length === 2 ? "justify-center" : "justify-between",
                isActive
                  ? "bg-primary text-primary-foreground border-primary shadow-2xs"
                  : "bg-card text-foreground border-border/70 hover:bg-muted"
              )}
            >
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <i className={cn("ph-duotone text-xs shrink-0", option.iconClass)} aria-hidden="true" />
                <span className="truncate">{option.shortLabel}</span>
              </span>
              {availableModes.length > 2 && isActive && <Check className="size-3.5 shrink-0" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
