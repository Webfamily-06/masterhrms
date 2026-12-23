"use client";

import React from "react";
import { motion, useReducedMotion } from "motion/react";
import { api, clearToken } from "@/lib/api";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";
import {
  Building2,
  Check,
  KeyRound,
  LogOut,
  MailCheck,
  Rocket,
  Sparkles,
  UserCheck,
} from "lucide-react";

export type OnboardingShellStep =
  | "activate"
  | "password"
  | "personal"
  | "company"
  | "initializing"
  | "welcome";

interface RailStepDef {
  id: OnboardingShellStep;
  num: number;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}

const PRE_AUTH_STEPS: RailStepDef[] = [
  { id: "activate", num: 1, title: "Verify Email", subtitle: "Confirm invitation & 6-digit OTP", icon: MailCheck },
  { id: "password", num: 2, title: "Create Password", subtitle: "Set your administrator password", icon: KeyRound },
  { id: "personal", num: 3, title: "Personal Profile", subtitle: "Your name, role & contact", icon: UserCheck },
  { id: "company", num: 4, title: "Company Details", subtitle: "Logo, address & compliance", icon: Building2 },
  { id: "initializing", num: 5, title: "Workspace Setup", subtitle: "Provision roles & modules", icon: Rocket },
];

const WORKSPACE_STEPS: RailStepDef[] = [
  { id: "personal", num: 1, title: "Personal Profile", subtitle: "Your role & contact info", icon: UserCheck },
  { id: "company", num: 2, title: "Company Details", subtitle: "Logos, locale & settings", icon: Building2 },
  { id: "initializing", num: 3, title: "Workspace Setup", subtitle: "Provision roles & modules", icon: Rocket },
  { id: "welcome", num: 4, title: "Welcome & Launch", subtitle: "Open your live workspace", icon: Sparkles },
];

interface OnboardingShellProps {
  activeStep: OnboardingShellStep;
  tenantName?: string;
  /** User-uploaded Company Logo (or Admin Avatar fallback) displayed in the left sidebar workspace tile */
  tenantLogoUrl?: string | null;
  adminEmail?: string;
  /** Optional sticky footer bar (e.g. info hint + < Back / Save & Continue > actions) */
  footer?: React.ReactNode;
  /** Optional custom top step caption override */
  stepCaption?: string;
  /** Render full-bleed center stage (used by Initializing / Activation) */
  fullBleed?: boolean;
  /** Hide Sign Out button on public pre-auth steps */
  hideHeaderActions?: boolean;
  children: React.ReactNode;
}

/**
 * Isometric Dotted Cube Watermark SVG (Untitled UI bottom-left rail motif).
 */
function DottedIsometricWatermark() {
  const dots: Array<{ cx: number; cy: number; o: number }> = [];
  for (let row = 0; row < 12; row++) {
    for (let col = 0; col < 12; col++) {
      const x = 110 + (col - row) * 8.5;
      const y = 34 + (col + row) * 4.8;
      const dist = Math.hypot(col - 5.5, row - 5.5);
      if (dist < 6.4) {
        dots.push({ cx: x, cy: y, o: Math.max(0.14, 0.55 - dist * 0.06) });
      }
    }
  }
  for (let row = 0; row < 10; row++) {
    for (let col = 0; col < 10; col++) {
      const lx = 58 + col * 5.2;
      const ly = 96 + col * 2.9 + row * 6.2;
      dots.push({ cx: lx, cy: ly, o: 0.24 - row * 0.014 });
      const rx = 162 - col * 5.2;
      const ry = 96 + col * 2.9 + row * 6.2;
      dots.push({ cx: rx, cy: ry, o: 0.34 - row * 0.018 });
    }
  }
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 220 210"
      className="pointer-events-none select-none w-52 h-48 text-zinc-400/70 dark:text-zinc-600/50"
      fill="currentColor"
    >
      {dots.map((d, i) => (
        <circle key={i} cx={d.cx.toFixed(1)} cy={d.cy.toFixed(1)} r="1.25" fillOpacity={Math.max(0.06, d.o)} />
      ))}
    </svg>
  );
}

/**
 * Reanimated Standalone Pre-Dashboard Onboarding Shell.
 * Strictly inherits MasterHRMS Root Default Font (`font-sans`).
 */
export function OnboardingShell({
  activeStep,
  tenantName,
  tenantLogoUrl,
  adminEmail,
  footer,
  stepCaption,
  fullBleed = false,
  hideHeaderActions = false,
  children,
}: OnboardingShellProps) {
  const prefersReduced = useReducedMotion();
  const isPreAuth = activeStep === "activate" || activeStep === "password";
  const steps = isPreAuth ? PRE_AUTH_STEPS : WORKSPACE_STEPS;
  const currentIdx = Math.max(
    0,
    steps.findIndex((s) => s.id === activeStep)
  );
  const currentStepDef = steps[currentIdx] || steps[0];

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
    <div
      className={cn(
        "min-h-screen w-full font-sans text-foreground antialiased flex flex-col items-center justify-center p-0 sm:p-4 lg:p-6",
        "bg-[#F5F6F8] dark:bg-[#090B10]",
        "bg-[linear-gradient(to_right,rgba(15,23,42,0.032)_1px,transparent_1px),linear-gradient(to_bottom,rgba(15,23,42,0.032)_1px,transparent_1px)]",
        "dark:bg-[linear-gradient(to_right,rgba(255,255,255,0.028)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.028)_1px,transparent_1px)]",
        "bg-[size:28px_28px]"
      )}
    >
      {/* Floating Architectural Window */}
      <motion.div
        initial={prefersReduced ? false : { opacity: 0, y: 12, scale: 0.994 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
        className={cn(
          "w-full max-w-[1220px] min-h-screen sm:min-h-[calc(100vh-3rem)]",
          "bg-white dark:bg-[#111318]",
          "sm:rounded-[22px] sm:border border-zinc-200/90 dark:border-zinc-800/90",
          "sm:shadow-[0_24px_64px_-28px_rgba(15,23,42,0.14)] dark:sm:shadow-[0_24px_64px_-28px_rgba(0,0,0,0.65)]",
          "flex flex-col lg:flex-row overflow-hidden"
        )}
      >
        {/* LEFT PROGRESS RAIL (Desktop 272px, Mobile compact top bar) */}
        <aside
          className={cn(
            "relative w-full lg:w-[272px] shrink-0 flex flex-col justify-between overflow-hidden",
            "bg-[#FAFAFB] dark:bg-[#14171F]",
            "border-b lg:border-b-0 lg:border-r border-zinc-200/80 dark:border-zinc-800/80"
          )}
        >
          {/* Top Brand Logo (100% Sidebar Width) + Workspace Card + Stepper */}
          <div className="relative z-10 p-5 sm:p-6 space-y-6">
            <div className="flex items-center justify-between gap-3">
              <div className="w-full min-w-0" data-testid="sidebar-brand-logo-wrap">
                <img
                  src="/logo.webp"
                  alt="MasterHRMS"
                  className="w-full h-auto max-h-14 object-contain object-left dark:hidden"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = "none";
                  }}
                />
                <img
                  src="/white-logo.webp"
                  alt="MasterHRMS"
                  className="w-full h-auto max-h-14 object-contain object-left hidden dark:block"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = "none";
                  }}
                />
              </div>

              <div className="flex items-center gap-1.5 lg:hidden shrink-0">
                <ThemeToggle />
              </div>
            </div>

            {tenantName && (
              <div className="hidden lg:flex items-center gap-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 px-3 py-2.5 shadow-2xs">
                <span
                  className={cn(
                    "size-9 rounded-lg flex items-center justify-center shrink-0 overflow-hidden",
                    tenantLogoUrl
                      ? "bg-white dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-700 p-1"
                      : "bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-xs font-bold"
                  )}
                >
                  {tenantLogoUrl ? (
                    <img
                      src={tenantLogoUrl}
                      alt={tenantName}
                      className="size-full object-contain rounded-md"
                      data-testid="sidebar-tenant-logo"
                    />
                  ) : (
                    tenantName.slice(0, 1).toUpperCase()
                  )}
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                    {tenantName}
                  </p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                    {adminEmail || "Workspace Setup"}
                  </p>
                </div>
              </div>
            )}

            {/* Desktop Vertical Stepper */}
            <nav
              aria-label="Onboarding progress"
              className="hidden lg:flex flex-col gap-1.5 pt-1"
              data-testid="onboarding-stepper"
            >
              {steps.map((s, idx) => {
                const Icon = s.icon;
                const done = idx < currentIdx;
                const active = idx === currentIdx;
                return (
                  <div
                    key={s.id}
                    aria-current={active ? "step" : undefined}
                    className={cn(
                      "relative flex items-start gap-3 rounded-xl px-2.5 py-2.5 transition-colors",
                      active &&
                        "bg-white dark:bg-zinc-900/90 shadow-[0_1px_3px_rgba(15,23,42,0.06)] border border-zinc-200/80 dark:border-zinc-800"
                    )}
                  >
                    {active && (
                      <span className="absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-r-full bg-zinc-900 dark:bg-white" />
                    )}
                    <span
                      className={cn(
                        "mt-0.5 size-8 rounded-lg border flex items-center justify-center shrink-0 transition-all",
                        active &&
                          "bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 border-zinc-900 dark:border-white shadow-2xs",
                        done &&
                          "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/30",
                        !active &&
                          !done &&
                          "bg-white dark:bg-zinc-900 text-zinc-400 dark:text-zinc-500 border-zinc-200/90 dark:border-zinc-800"
                      )}
                    >
                      {done ? <Check className="size-4 stroke-[2.4]" /> : <Icon className="size-4" />}
                    </span>
                    <div className="min-w-0 pt-0.5">
                      <p
                        className={cn(
                          "text-[13px] leading-tight truncate",
                          active
                            ? "font-semibold text-zinc-950 dark:text-white"
                            : done
                              ? "font-medium text-zinc-700 dark:text-zinc-300"
                              : "font-medium text-zinc-400 dark:text-zinc-500"
                        )}
                      >
                        {s.title}
                      </p>
                      <p
                        className={cn(
                          "text-[11px] leading-snug mt-0.5 truncate",
                          active
                            ? "text-zinc-500 dark:text-zinc-400"
                            : "text-zinc-400/90 dark:text-zinc-500/80"
                        )}
                      >
                        {s.subtitle}
                      </p>
                    </div>
                  </div>
                );
              })}
            </nav>

            {/* Mobile Horizontal Progress Strip */}
            <div className="lg:hidden space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                  Step {currentIdx + 1}/{steps.length}: {currentStepDef.title}
                </span>
                <span className="text-zinc-500 font-medium">
                  {Math.round(((currentIdx + 1) / steps.length) * 100)}%
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-zinc-200/80 dark:bg-zinc-800 overflow-hidden">
                <motion.div
                  className="h-full rounded-full bg-zinc-900 dark:bg-white"
                  initial={false}
                  animate={{ width: `${((currentIdx + 1) / steps.length) * 100}%` }}
                  transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
                />
              </div>
            </div>
          </div>

          {/* Bottom Isometric Dotted Cube Watermark + Rail Controls */}
          <div className="hidden lg:block relative">
            <div className="absolute -left-5 -bottom-4 opacity-80 pointer-events-none">
              <DottedIsometricWatermark />
            </div>

            <div className="relative z-10 px-6 pb-5 pt-3 flex items-center justify-between gap-2">
              <ThemeToggle />

              {!hideHeaderActions && !isPreAuth && (
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-500 hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
                >
                  <LogOut className="size-3.5" />
                  Sign out
                </button>
              )}
            </div>
          </div>
        </aside>

        {/* RIGHT MAIN CONTENT STAGE */}
        <div className="flex-1 flex flex-col min-w-0 bg-white dark:bg-[#111318]">
          {/* Centered Top Step Indicator */}
          <div className="px-5 sm:px-8 lg:px-10 pt-5 pb-3 flex flex-col items-center justify-center gap-2 border-b border-dashed border-zinc-200/70 dark:border-zinc-800/70">
            <div className="flex items-center gap-2 text-xs sm:text-[13px]">
              <span className="text-zinc-400 dark:text-zinc-500 font-medium">
                Step {currentIdx + 1}/{steps.length}:
              </span>
              <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                {stepCaption || currentStepDef.title}
              </span>
            </div>
            {/* Compact Dot-Pill Progress Indicator */}
            <div className="flex items-center gap-1.5" aria-hidden="true">
              {steps.map((s, idx) => {
                const active = idx === currentIdx;
                const done = idx < currentIdx;
                return (
                  <motion.span
                    key={s.id}
                    layout
                    transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                    className={cn(
                      "h-1.5 rounded-full transition-colors",
                      active
                        ? "w-5 bg-zinc-900 dark:bg-white"
                        : done
                          ? "w-1.5 bg-emerald-500"
                          : "w-1.5 bg-zinc-200 dark:bg-zinc-700"
                    )}
                  />
                );
              })}
            </div>
          </div>

          {/* Primary Stage Content */}
          <main
            className={cn(
              "flex-1 w-full",
              fullBleed
                ? "flex flex-col items-center justify-center px-5 py-8 sm:px-10"
                : "px-5 py-6 sm:px-8 sm:py-8 lg:px-10"
            )}
          >
            {children}
          </main>

          {/* Sticky Clean Bottom Action Bar */}
          {footer && (
            <div className="sticky bottom-0 z-20 border-t border-zinc-200/80 dark:border-zinc-800/80 bg-white/95 dark:bg-[#111318]/95 backdrop-blur-md px-5 sm:px-8 lg:px-10 py-4">
              {footer}
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
