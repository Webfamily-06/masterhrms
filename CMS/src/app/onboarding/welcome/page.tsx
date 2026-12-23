"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { motion, useReducedMotion } from "motion/react";
import { api } from "@/lib/api";
import { SESSION_USER_QUERY_KEY } from "@/lib/session";
import { OnboardingShell } from "@/components/onboarding/OnboardingShell";
import { LivePreviewCard } from "@/components/onboarding/LivePreviewCard";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import {
  CalendarCheck,
  ChevronRight,
  LayoutDashboard,
  Loader2,
  ShieldCheck,
  Users,
  Wallet,
} from "lucide-react";

const PLATFORM_HIGHLIGHTS = [
  { icon: LayoutDashboard, title: "Unified Command Center", desc: "Real-time headcount, attendance & approvals" },
  { icon: Users, title: "People & Dynamic RBAC", desc: "Roles, departments & employee directory" },
  { icon: CalendarCheck, title: "Attendance & Leave", desc: "Shifts, geofencing & leave policies" },
  { icon: Wallet, title: "Payroll & Compliance", desc: "Automated salary runs, PF/ESI/TDS & payslips" },
];

export default function OnboardingWelcomePage() {
  const router = useRouter();
  const qc = useQueryClient();
  const prefersReduced = useReducedMotion();

  const [loading, setLoading] = useState(true);
  const [submittingAction, setSubmittingAction] = useState<"start_tour" | "skip_tour" | null>(null);
  const [tenantName, setTenantName] = useState("");
  const [tenantLogo, setTenantLogo] = useState("");
  const [tenantLogoDark, setTenantLogoDark] = useState("");
  const [tenantVerticalLogo, setTenantVerticalLogo] = useState("");
  const [tenantVerticalDarkLogo, setTenantVerticalDarkLogo] = useState("");
  const [localeSummaryPills, setLocaleSummaryPills] = useState<string[]>([
    "INR (₹)",
    "DD/MM/YYYY",
    "12-Hour",
    "Mon–Fri",
  ]);
  const [adminName, setAdminName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [companyPhone, setCompanyPhone] = useState("");
  const [locationText, setLocationText] = useState("");
  const [workspaceUrl, setWorkspaceUrl] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await api.get("/onboarding/state");
        if (cancelled) return;
        if (!res?.canOnboard) {
          router.replace("/me/dashboard");
          return;
        }
        if (res?.isCompleted) {
          router.replace("/tenant/dashboard");
          return;
        }
        if (res?.status !== "INITIALIZED") {
          router.replace(res?.requiredRoute || "/onboarding/personal-profile");
          return;
        }
        const cp = res?.companyProfile || {};
        setTenantName(res?.tenant?.name || "Your Organization");
        setTenantLogo(
          cp.logoHorizontalLight ||
            res?.tenant?.logoUrl ||
            cp.logoUrl ||
            cp.logoLight ||
            res?.personalProfile?.avatarUrl ||
            ""
        );
        setTenantLogoDark(
          cp.logoHorizontalDark || cp.logoDark || res?.tenant?.logoDark || ""
        );
        setTenantVerticalLogo(cp.logoVerticalLight || "");
        setTenantVerticalDarkLogo(cp.logoVerticalDark || "");

        const activeWorkingCount = cp.workingDays
          ? Object.values(cp.workingDays).filter(Boolean).length
          : 5;
        setLocaleSummaryPills([
          `${cp.currency || "INR"}${cp.currencySymbol ? ` (${cp.currencySymbol})` : ""}`,
          cp.dateFormat || "DD/MM/YYYY",
          cp.timeFormat === "24h" ? "24-Hour" : "12-Hour",
          `${activeWorkingCount} working days`,
        ]);
        setAdminName(res?.personalProfile?.fullName || "Administrator");
        setAdminEmail(res?.personalProfile?.workEmail || "");
        setCompanyPhone(cp.phone || res?.personalProfile?.phone || "");
        setLocationText([cp.city, cp.state, cp.country].filter(Boolean).join(", "));
        setWorkspaceUrl(res?.workspaceUrl || "");
      } catch (err: any) {
        if (cancelled) return;
        if (err?.status === 401) {
          router.replace("/login");
          return;
        }
        toast.error(err?.message || "Could not load welcome screen.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [router]);

  async function handleAction(action: "start_tour" | "skip_tour") {
    setSubmittingAction(action);
    try {
      const res = await api.post("/onboarding/welcome-action", { action });
      await qc.invalidateQueries({ queryKey: SESSION_USER_QUERY_KEY });
      qc.clear();
      const destination =
        res?.nextRoute || (action === "start_tour" ? "/tenant/dashboard?tour=1" : "/tenant/dashboard");
      window.location.href = destination;
    } catch (err: any) {
      toast.error(err?.message || "Failed to launch workspace.");
      setSubmittingAction(null);
    }
  }

  return (
    <OnboardingShell
      activeStep="welcome"
      tenantName={tenantName}
      tenantLogoUrl={tenantLogo || undefined}
      adminEmail={adminEmail}
      stepCaption="Welcome to MasterHRMS"
    >
      {loading ? (
        <div className="py-24 flex flex-col items-center justify-center gap-3">
          <Loader2 className="size-6 animate-spin text-zinc-900 dark:text-white" />
          <p className="text-sm text-zinc-500">Loading your welcome experience…</p>
        </div>
      ) : (
        <div
          className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start"
          data-testid="onboarding-welcome-page"
        >
          {/* LEFT COLUMN: Clean Launch Content & Single Go to Workspace CTA */}
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-7 space-y-6"
          >
            <div className="space-y-2.5">
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-950 dark:text-white">
                Welcome to MasterHRMS, {adminName.split(/\s+/)[0] || "Admin"}!
              </h1>
              <p className="text-sm sm:text-[15px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                Your workspace for <strong className="font-semibold text-zinc-900 dark:text-zinc-100">{tenantName}</strong> is completely configured and live. Enter your workspace to manage teams, attendance, payroll, and daily HR operations.
              </p>
            </div>

            <div className="pt-5 border-t border-dashed border-zinc-200/90 dark:border-zinc-800 grid grid-cols-1 sm:grid-cols-2 gap-3">
              {PLATFORM_HIGHLIGHTS.map((item, idx) => {
                const Icon = item.icon;
                return (
                  <motion.div
                    key={item.title}
                    initial={prefersReduced ? false : { opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.08 + idx * 0.05, duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
                    className="rounded-xl border border-zinc-200/85 dark:border-zinc-800 bg-[#FAFAFB] dark:bg-zinc-900/50 p-4 flex items-start gap-3"
                  >
                    <span className="size-9 rounded-lg border border-zinc-200/90 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white flex items-center justify-center shrink-0 shadow-2xs">
                      <Icon className="size-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-zinc-950 dark:text-white">{item.title}</p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 leading-relaxed">
                        {item.desc}
                      </p>
                    </div>
                  </motion.div>
                );
              })}
            </div>

            {/* Single Clean Primary CTA: Go to Workspace */}
            <div className="pt-5 border-t border-dashed border-zinc-200/90 dark:border-zinc-800 space-y-3">
              <Button
                type="button"
                disabled={submittingAction !== null}
                onClick={() => handleAction("skip_tour")}
                className="w-full sm:w-auto min-h-11 rounded-xl bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-100 px-7 text-sm font-semibold gap-2 shadow-xs"
                data-testid="welcome-go-to-workspace-btn"
              >
                {submittingAction === "skip_tour" ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <LayoutDashboard className="size-4" />
                )}
                Go to Workspace
                <ChevronRight className="size-4" />
              </Button>

              <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                <ShieldCheck className="size-4 text-emerald-600 shrink-0" />
                <span>
                  Want a quick walkthrough first?{" "}
                  <button
                    type="button"
                    disabled={submittingAction !== null}
                    onClick={() => handleAction("start_tour")}
                    className="font-semibold text-zinc-900 dark:text-white underline underline-offset-2 hover:opacity-80 cursor-pointer"
                    data-testid="welcome-start-tour-btn"
                  >
                    Start Guided Tour
                  </button>
                  {" "}or replay anytime from Help &amp; Guided Tour.
                </span>
              </div>
            </div>
          </motion.div>

          {/* RIGHT COLUMN: Live Provisioned Workspace Card with User-Uploaded Logo */}
          <div className="lg:col-span-5 lg:sticky lg:top-8">
            <LivePreviewCard
              mode="company"
              allowThemePreviewToggle
              title={tenantName || "Your Organization"}
              subtitle={`Admin: ${adminName}`}
              imageUrl={tenantLogo || undefined}
              darkImageUrl={tenantLogoDark || undefined}
              verticalImageUrl={tenantVerticalLogo || undefined}
              verticalDarkImageUrl={tenantVerticalDarkLogo || undefined}
              fallbackInitials={(tenantName || "MH").slice(0, 2).toUpperCase()}
              details={[
                { icon: "email", text: adminEmail },
                ...(companyPhone ? [{ icon: "phone" as const, text: companyPhone }] : []),
                ...(locationText ? [{ icon: "location" as const, text: locationText }] : []),
                ...(workspaceUrl ? [{ icon: "globe" as const, text: workspaceUrl }] : []),
              ]}
              primarySectionLabel="Workspace Settings"
              primaryPills={localeSummaryPills}
              secondarySectionLabel="Status"
              secondaryPills={["RBAC Ready", "HQ Provisioned", "Workspace Active"]}
            />
          </div>
        </div>
      )}
    </OnboardingShell>
  );
}
