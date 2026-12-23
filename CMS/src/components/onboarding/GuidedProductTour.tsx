"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { api } from "@/lib/api";
import type { ProfileWithRoles } from "@/lib/session";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Compass,
  X,
} from "lucide-react";

export const START_GUIDED_TOUR_EVENT = "masterhrms:start-guided-tour";

export function launchGuidedProductTour() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(START_GUIDED_TOUR_EVENT));
  }
}

interface TourStepDef {
  id: string;
  title: string;
  description: string;
  selectors: string[];
  requiresSidebarExpand?: boolean;
  moduleKey?: string;
}

const CANDIDATE_TOUR_STEPS: TourStepDef[] = [
  {
    id: "dashboard-overview",
    title: "Dashboard Overview",
    description:
      "Your central command center showing real-time headcount, attendance today, leave requests, payroll readiness, and quick shortcuts.",
    selectors: ["#main-content", "[data-testid='workspace-header']"],
  },
  {
    id: "role-switcher",
    title: "Dynamic Role Switcher",
    description:
      "Switch smoothly between your assigned workspace roles (Tenant, HR, POS, CRM, Manager) and your personal Employee self-service view.",
    selectors: ["[data-testid='topbar-role-switcher']", "[data-testid='sidebar-role-switcher']", "header"],
  },
  {
    id: "employee-management",
    title: "Employee Management",
    description:
      "Add team members, manage employee profiles, departments, designations, org charts, and onboarding records.",
    selectors: ["#sidebar a[href='/hr/employees']", "#sidebar a[href='/tenant/users']", "#sidebar"],
    requiresSidebarExpand: true,
    moduleKey: "hrms",
  },
  {
    id: "hr-management",
    title: "HR Management",
    description:
      "Access your unified People Operations hub covering organization setup, lifecycle workflows, documents, and compliance.",
    selectors: ["#sidebar a[href='/hr/dashboard']", "#sidebar a[href='/hr/organization']", "#sidebar"],
    requiresSidebarExpand: true,
    moduleKey: "hrms",
  },
  {
    id: "attendance",
    title: "Attendance Tracking",
    description:
      "Monitor live daily attendance, shifts, geofencing rules, kiosk check-ins, and regularization requests.",
    selectors: ["#sidebar a[href='/hr/attendance']", "#sidebar a[href='/me/attendance']", "#sidebar"],
    requiresSidebarExpand: true,
    moduleKey: "hrms",
  },
  {
    id: "leave-management",
    title: "Leave Management",
    description:
      "Configure leave types, holiday calendars, accrual policies, and approve employee leave requests in one click.",
    selectors: ["#sidebar a[href='/hr/leave']", "#sidebar a[href='/me/leaves']", "#sidebar"],
    requiresSidebarExpand: true,
    moduleKey: "hrms",
  },
  {
    id: "payroll",
    title: "Payroll & Payslips",
    description:
      "Run monthly payroll cycles, manage salary structures, statutory filings (PF/ESI/TDS), and publish employee payslips.",
    selectors: ["#sidebar a[href='/hr/payroll']", "#sidebar a[href='/me/payslips']", "#sidebar"],
    requiresSidebarExpand: true,
    moduleKey: "hrms",
  },
  {
    id: "recruitment",
    title: "Recruitment & Hiring",
    description:
      "Publish job openings, track applicants across interview stages, schedule video interviews, and issue digital offers.",
    selectors: ["#sidebar a[href='/hr/recruitment']", "#sidebar"],
    requiresSidebarExpand: true,
    moduleKey: "hrms",
  },
  {
    id: "reports-analytics",
    title: "Reports & Analytics",
    description:
      "Explore executive KPI dashboards, attendance summaries, payroll sheets, and exportable compliance reports.",
    selectors: ["#sidebar a[href='/analytics']", "#sidebar a[href='/smart-reports']", "#sidebar a[href='/hr/reports']", "#sidebar"],
    requiresSidebarExpand: true,
  },
  {
    id: "organization-settings",
    title: "Organization Settings",
    description:
      "Manage company branding, custom domains, user roles & permissions, integrations, billing, and audit logs.",
    selectors: ["#sidebar a[href='/tenant/settings']", "#sidebar a[href='/tenant/roles']", "#sidebar"],
    requiresSidebarExpand: true,
  },
];

interface GuidedProductTourProps {
  profile: ProfileWithRoles | null | undefined;
}

export function GuidedProductTour({ profile }: GuidedProductTourProps) {
  const [open, setOpen] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);
  const [targetRect, setTargetRect] = useState<DOMRect | null>(null);

  const activeSteps = useMemo(() => {
    const enabled = new Set((profile?.enabledModules || []).map((m) => String(m).toLowerCase()));
    const coreActive = new Set(
      (profile?.coreModules || [])
        .filter((c: any) => c?.effectiveEnabled)
        .map((c: any) => String(c.key).toLowerCase())
    );
    const isAdmin = (profile?.roles || []).some((r) =>
      ["tenant_admin", "workspace_admin", "organization_admin", "admin", "owner", "super_admin"].includes(
        String(r).toLowerCase()
      )
    );

    return CANDIDATE_TOUR_STEPS.filter((step) => {
      if (step.id === "organization-settings" && !isAdmin) return false;
      if (step.moduleKey === "hrms") {
        if (coreActive.size > 0 && !coreActive.has("hrms") && !enabled.has("hrms") && !enabled.has("hrm")) {
          return false;
        }
      }
      return true;
    });
  }, [profile]);

  const persistTour = useCallback(
    async (status: "in_progress" | "completed" | "skipped", currentStep: number) => {
      try {
        await api.put("/onboarding/tour", { status, currentStep });
      } catch {
        // Non-blocking persistence
      }
    },
    []
  );

  // Auto-open when server tourStatus === "in_progress" OR URL has ?tour=1
  useEffect(() => {
    if (!profile?.tenant_id) return;
    if (profile.requiresOnboarding) return;

    const params = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
    const requestedViaUrl = params?.get("tour") === "1";

    if (requestedViaUrl || profile.tourStatus === "in_progress") {
      const initialStep = Math.min(
        Math.max(0, Number(profile.tourCurrentStep || 0)),
        Math.max(0, activeSteps.length - 1)
      );
      setStepIdx(initialStep);
      setOpen(true);

      if (requestedViaUrl && typeof window !== "undefined") {
        // Strip ?tour=1 cleanly from URL without reload
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete("tour");
        window.history.replaceState({}, "", cleanUrl.pathname + cleanUrl.search);
      }
    }
  }, [profile?.tenant_id, profile?.requiresOnboarding, profile?.tourStatus, profile?.tourCurrentStep, activeSteps.length]);

  // Listen for manual relaunch from Help / Getting Started menu
  useEffect(() => {
    const onStart = () => {
      setStepIdx(0);
      setOpen(true);
      void persistTour("in_progress", 0);
    };
    window.addEventListener(START_GUIDED_TOUR_EVENT, onStart);
    return () => window.removeEventListener(START_GUIDED_TOUR_EVENT, onStart);
  }, [persistTour]);

  const currentStep = activeSteps[stepIdx] || null;

  // Locate & spotlight active DOM target (temporarily expands hover sidebar when targeting sidebar links)
  useEffect(() => {
    if (!open || !currentStep) {
      setTargetRect(null);
      document.body.classList.remove("expand-menu");
      document.documentElement.classList.remove("sidebar-hovered");
      document.querySelector(".main-wrapper")?.classList.remove("expand-menu");
      return;
    }

    if (currentStep.requiresSidebarExpand) {
      document.body.classList.add("expand-menu");
      document.documentElement.classList.add("sidebar-hovered");
      document.querySelector(".main-wrapper")?.classList.add("expand-menu");
    } else {
      document.body.classList.remove("expand-menu");
      document.documentElement.classList.remove("sidebar-hovered");
      document.querySelector(".main-wrapper")?.classList.remove("expand-menu");
    }

    const resolveTarget = () => {
      for (const selector of currentStep.selectors) {
        const el = document.querySelector(selector) as HTMLElement | null;
        if (el) {
          const rect = el.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            setTargetRect(rect);
            return;
          }
        }
      }
      setTargetRect(null);
    };

    const t = setTimeout(resolveTarget, 120);
    window.addEventListener("resize", resolveTarget);
    window.addEventListener("scroll", resolveTarget, true);
    return () => {
      clearTimeout(t);
      window.removeEventListener("resize", resolveTarget);
      window.removeEventListener("scroll", resolveTarget, true);
    };
  }, [open, currentStep]);

  const handleCloseSkip = useCallback(() => {
    setOpen(false);
    document.body.classList.remove("expand-menu");
    document.documentElement.classList.remove("sidebar-hovered");
    document.querySelector(".main-wrapper")?.classList.remove("expand-menu");
    void persistTour("skipped", stepIdx);
    toast.info("Guided tour skipped. You can restart it anytime from Help & Guided Tour.");
  }, [persistTour, stepIdx]);

  const handleFinish = useCallback(() => {
    setOpen(false);
    document.body.classList.remove("expand-menu");
    document.documentElement.classList.remove("sidebar-hovered");
    document.querySelector(".main-wrapper")?.classList.remove("expand-menu");
    void persistTour("completed", activeSteps.length);
    toast.success("Product tour completed! Welcome to MasterHRMS.");
  }, [persistTour, activeSteps.length]);

  const handleNext = useCallback(() => {
    if (stepIdx + 1 >= activeSteps.length) {
      handleFinish();
      return;
    }
    const next = stepIdx + 1;
    setStepIdx(next);
    void persistTour("in_progress", next);
  }, [stepIdx, activeSteps.length, handleFinish, persistTour]);

  const handlePrev = useCallback(() => {
    const prev = Math.max(0, stepIdx - 1);
    setStepIdx(prev);
    void persistTour("in_progress", prev);
  }, [stepIdx, persistTour]);

  // Keyboard navigation
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleCloseSkip();
      else if (e.key === "ArrowRight") handleNext();
      else if (e.key === "ArrowLeft") handlePrev();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, handleCloseSkip, handleNext, handlePrev]);

  if (!open || !currentStep) return null;

  const isLast = stepIdx === activeSteps.length - 1;

  // Position tooltip card cleanly without overflowing viewport
  const cardWidth = 370;
  const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;

  let top = Math.max(88, Math.round(vh / 2 - 140));
  let left = Math.max(16, Math.round(vw / 2 - cardWidth / 2));

  if (targetRect && vw >= 768) {
    if (currentStep.requiresSidebarExpand) {
      left = Math.min(vw - cardWidth - 24, Math.max(targetRect.right + 20, 280));
      top = Math.min(vh - 290, Math.max(84, targetRect.top - 20));
    } else if (targetRect.bottom + 260 < vh) {
      top = Math.max(80, targetRect.bottom + 16);
      left = Math.min(vw - cardWidth - 24, Math.max(24, targetRect.left));
    }
  }

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-[120] pointer-events-auto"
        role="dialog"
        aria-modal="true"
        aria-label="MasterHRMS Guided Product Tour"
        data-testid="guided-product-tour"
      >
        {/* Dimmed backdrop */}
        <div className="fixed inset-0 bg-slate-950/45 backdrop-blur-[1px]" onClick={handleCloseSkip} />

        {/* Spotlight highlight ring around active element */}
        {targetRect && (
          <motion.div
            layout
            transition={{ type: "spring", stiffness: 320, damping: 28 }}
            className="fixed pointer-events-none rounded-xl border-2 border-primary shadow-[0_0_0_9999px_rgba(2,6,23,0.45)] z-[121]"
            style={{
              top: Math.max(4, targetRect.top - 6),
              left: Math.max(4, targetRect.left - 6),
              width: Math.min(vw - 8, targetRect.width + 12),
              height: Math.min(vh - 8, targetRect.height + 12),
            }}
          />
        )}

        {/* Contextual Tooltip Popover */}
        <motion.div
          key={currentStep.id}
          initial={{ opacity: 0, y: 10, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 6, scale: 0.98 }}
          transition={{ duration: 0.2 }}
          className="fixed z-[125] w-[calc(100vw-32px)] max-w-[370px] rounded-2xl border border-border bg-card shadow-2xl p-5 space-y-4"
          style={vw >= 768 ? { top, left } : { bottom: 20, left: 16 }}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="size-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <Compass className="size-4" />
              </span>
              <Badge variant="soft" className="text-[11px] font-semibold" data-testid="tour-step-counter">
                Step {stepIdx + 1} of {activeSteps.length}
              </Badge>
            </div>
            <button
              type="button"
              onClick={handleCloseSkip}
              aria-label="Close Guided Tour"
              className="size-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
            >
              <X className="size-4" />
            </button>
          </div>

          <div className="space-y-1.5">
            <h3 className="text-base font-bold text-foreground">{currentStep.title}</h3>
            <p className="text-sm text-muted-foreground leading-relaxed">{currentStep.description}</p>
          </div>

          {/* Progress Dots */}
          <div className="flex items-center gap-1">
            {activeSteps.map((s, i) => (
              <span
                key={s.id}
                className={`h-1.5 rounded-full transition-all ${
                  i === stepIdx
                    ? "w-5 bg-primary"
                    : i < stepIdx
                      ? "w-2 bg-emerald-500"
                      : "w-2 bg-muted"
                }`}
              />
            ))}
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/60">
            <button
              type="button"
              onClick={handleCloseSkip}
              className="text-xs font-semibold text-muted-foreground hover:text-foreground cursor-pointer px-1 py-1"
              data-testid="tour-skip-btn"
            >
              Skip Tour
            </button>

            <div className="flex items-center gap-2">
              {stepIdx > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handlePrev}
                  className="min-h-9 gap-1"
                  data-testid="tour-prev-btn"
                >
                  <ArrowLeft className="size-3.5" />
                  Previous
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                onClick={handleNext}
                className="min-h-9 gap-1.5 font-semibold"
                data-testid={isLast ? "tour-finish-btn" : "tour-next-btn"}
              >
                {isLast ? (
                  <>
                    <CheckCircle2 className="size-3.5" />
                    Finish Tour
                  </>
                ) : (
                  <>
                    Next
                    <ArrowRight className="size-3.5" />
                  </>
                )}
              </Button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
