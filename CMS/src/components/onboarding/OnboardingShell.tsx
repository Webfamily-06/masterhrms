"use client";

import React from "react";
import { api, clearToken } from "@/lib/api";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  Building2,
  Check,
  LogOut,
  Rocket,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from "lucide-react";

export type OnboardingShellStep = "personal" | "company" | "initializing" | "welcome";

const FLOW_STEPS: Array<{
  id: OnboardingShellStep;
  num: number;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "personal", num: 1, label: "Personal Profile", shortLabel: "Profile", icon: UserCheck },
  { id: "company", num: 2, label: "Company Setup", shortLabel: "Company", icon: Building2 },
  { id: "initializing", num: 3, label: "Workspace Setup", shortLabel: "Initialize", icon: Rocket },
  { id: "welcome", num: 4, label: "Welcome", shortLabel: "Launch", icon: Sparkles },
];

const STEP_INDEX: Record<OnboardingShellStep, number> = {
  personal: 0,
  company: 1,
  initializing: 2,
  welcome: 3,
};

interface OnboardingShellProps {
  activeStep: OnboardingShellStep;
  tenantName?: string;
  adminEmail?: string;
  fullBleed?: boolean;
  hideHeaderActions?: boolean;
  children: React.ReactNode;
}

/**
 * Dedicated standalone Pre-Dashboard Onboarding Shell.
 * Renders completely OUTSIDE <WorkspaceShell> — zero dashboard sidebar,
 * zero dashboard topbar, zero dashboard checklist widgets.
 */
export function OnboardingShell({
  activeStep,
  tenantName,
  adminEmail,
  fullBleed = false,
  hideHeaderActions = false,
  children,
}: OnboardingShellProps) {
  const currentIdx = STEP_INDEX[activeStep] ?? 0;

  async function handleSignOut() {
    try {
      await api.post("/auth/logout", {});
    } catch {
      // ignore
    }
    clearToken();
    window.location.href = "/login";
  }

  return (
    <div className="min-h-screen w-full bg-slate-50 dark:bg-slate-950 text-foreground flex flex-col">
      {/* Top Standalone Onboarding Bar */}
      <header className="sticky top-0 z-30 border-b border-border/70 bg-background/90 backdrop-blur-md">
        <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/logo.webp"
              alt="MasterHRMS"
              className="h-8 w-auto object-contain dark:hidden"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = "none";
              }}
            />
            <img
              src="/white-logo.webp"
              alt="MasterHRMS"
              className="h-8 w-auto object-contain hidden dark:block"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = "none";
              }}
            />
            {tenantName && (
              <div className="hidden sm:flex items-center gap-2 pl-3 border-l border-border/70 min-w-0">
                <span className="inline-flex size-6 items-center justify-center rounded-md bg-primary/10 text-primary shrink-0">
                  <Building2 className="size-3.5" />
                </span>
                <span className="text-sm font-semibold text-foreground truncate max-w-[220px]">
                  {tenantName}
                </span>
              </div>
            )}
          </div>

          {/* Compact Desktop Stepper */}
          <nav
            aria-label="Onboarding progress"
            className="hidden md:flex items-center gap-1.5"
            data-testid="onboarding-stepper"
          >
            {FLOW_STEPS.map((s, idx) => {
              const Icon = s.icon;
              const done = idx < currentIdx;
              const active = idx === currentIdx;
              return (
                <React.Fragment key={s.id}>
                  <div
                    className={cn(
                      "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors",
                      active && "bg-primary text-primary-foreground shadow-xs",
                      done && "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
                      !active && !done && "text-muted-foreground"
                    )}
                    aria-current={active ? "step" : undefined}
                  >
                    <span
                      className={cn(
                        "inline-flex size-4 items-center justify-center rounded-full text-[10px] font-bold",
                        active && "bg-white/20 text-white",
                        done && "bg-emerald-600 text-white",
                        !active && !done && "bg-muted text-muted-foreground"
                      )}
                    >
                      {done ? <Check className="size-2.5" /> : s.num}
                    </span>
                    <Icon className="size-3.5 hidden lg:inline-block" />
                    <span>{s.shortLabel}</span>
                  </div>
                  {idx < FLOW_STEPS.length - 1 && (
                    <div
                      className={cn(
                        "h-px w-4",
                        done ? "bg-emerald-500/50" : "bg-border"
                      )}
                    />
                  )}
                </React.Fragment>
              );
            })}
          </nav>

          {/* Right Controls */}
          <div className="flex items-center gap-2 shrink-0">
            {adminEmail && (
              <span className="hidden xl:inline-flex items-center gap-1.5 text-xs text-muted-foreground bg-muted/60 px-2.5 py-1 rounded-full border border-border/60 max-w-[200px] truncate">
                <ShieldCheck className="size-3.5 text-primary shrink-0" />
                <span className="truncate">{adminEmail}</span>
              </span>
            )}
            <ThemeToggle />
            {!hideHeaderActions && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleSignOut}
                className="text-xs text-muted-foreground hover:text-destructive gap-1.5 min-h-9"
              >
                <LogOut className="size-3.5" />
                <span className="hidden sm:inline">Sign Out</span>
              </Button>
            )}
          </div>
        </div>

        {/* Mobile / Tablet Compact Progress Bar */}
        <div className="md:hidden border-t border-border/50 bg-muted/20 px-4 py-2">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="font-semibold text-foreground">
              Step {currentIdx + 1} of {FLOW_STEPS.length}: {FLOW_STEPS[currentIdx]?.label}
            </span>
            <span className="font-semibold text-primary">
              {Math.round(((currentIdx + 1) / FLOW_STEPS.length) * 100)}%
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
            <div
              className="h-full bg-primary rounded-full transition-all duration-300"
              style={{ width: `${((currentIdx + 1) / FLOW_STEPS.length) * 100}%` }}
            />
          </div>
        </div>
      </header>

      {/* Main Content Canvas */}
      <main
        className={cn(
          "flex-1 w-full",
          fullBleed ? "flex flex-col" : "mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-8 sm:py-10"
        )}
      >
        {children}
      </main>

      {/* Clean Minimal Footer */}
      {!fullBleed && (
        <footer className="py-4 px-6 border-t border-border/50 text-center text-xs text-muted-foreground">
          Secured Tenant Initialization &bull; MasterHRMS Enterprise Platform
        </footer>
      )}
    </div>
  );
}
