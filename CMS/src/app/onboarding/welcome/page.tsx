"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { motion } from "motion/react";
import { api } from "@/lib/api";
import { SESSION_USER_QUERY_KEY } from "@/lib/session";
import { OnboardingShell } from "@/components/onboarding/OnboardingShell";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  ArrowRight,
  Building2,
  CalendarCheck,
  CheckCircle2,
  Compass,
  LayoutDashboard,
  Loader2,
  ShieldCheck,
  Sparkles,
  Users,
  Wallet,
} from "lucide-react";

const PLATFORM_HIGHLIGHTS = [
  { icon: LayoutDashboard, title: "Unified Command Center", desc: "Real-time workforce KPIs, attendance & approvals" },
  { icon: Users, title: "People & RBAC Control", desc: "Dynamic roles, departments & employee directory" },
  { icon: CalendarCheck, title: "Attendance & Leave", desc: "Shifts, geofencing, policies & leave workflows" },
  { icon: Wallet, title: "Payroll & Compliance", desc: "Automated salary runs, payslips & statutory filings" },
];

export default function OnboardingWelcomePage() {
  const router = useRouter();
  const qc = useQueryClient();

  const [loading, setLoading] = useState(true);
  const [submittingAction, setSubmittingAction] = useState<"start_tour" | "skip_tour" | null>(null);
  const [tenantName, setTenantName] = useState("");
  const [tenantLogo, setTenantLogo] = useState("");
  const [adminName, setAdminName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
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
        setTenantName(res?.tenant?.name || "Your Organization");
        setTenantLogo(res?.tenant?.logoUrl || res?.companyProfile?.logoUrl || "");
        setAdminName(res?.personalProfile?.fullName || "Administrator");
        setAdminEmail(res?.personalProfile?.workEmail || "");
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
    <OnboardingShell activeStep="welcome" tenantName={tenantName} adminEmail={adminEmail} fullBleed>
      <div
        className="relative flex-1 w-full flex items-center justify-center px-4 py-10 sm:py-16 bg-gradient-to-b from-slate-50 via-white to-slate-100/80 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 overflow-hidden"
        data-testid="onboarding-welcome-page"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[680px] h-72 bg-primary/10 blur-3xl rounded-full"
        />

        {loading ? (
          <div className="relative z-10 flex flex-col items-center gap-3">
            <Loader2 className="size-8 animate-spin text-primary" />
            <p className="text-sm font-medium text-muted-foreground">Loading your welcome experience...</p>
          </div>
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="relative z-10 w-full max-w-3xl rounded-3xl border border-border/80 bg-card/95 backdrop-blur-xl shadow-xl overflow-hidden"
          >
            {/* Hero Banner */}
            <div className="bg-slate-900 text-white px-6 py-8 sm:px-10 sm:py-10 text-center space-y-4">
              <div className="mx-auto size-16 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center overflow-hidden p-2">
                {tenantLogo ? (
                  <img src={tenantLogo} alt={tenantName} className="max-h-full max-w-full object-contain" />
                ) : (
                  <Building2 className="size-8 text-orange-400" />
                )}
              </div>

              <div className="flex justify-center">
                <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-400/30 hover:bg-emerald-500/20 text-xs font-semibold gap-1.5 px-3 py-1">
                  <CheckCircle2 className="size-3.5" />
                  {tenantName} Is Live
                </Badge>
              </div>

              <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">Welcome to MasterHRMS!</h1>
              <p className="text-sm sm:text-base text-slate-300 max-w-xl mx-auto leading-relaxed">
                Hello <strong className="text-white">{adminName}</strong> — your workspace is ready. Let&apos;s explore your new HR management platform with a quick interactive tour, or jump straight into your dashboard.
              </p>
              {workspaceUrl && (
                <p className="text-xs font-mono text-orange-300/90">{workspaceUrl}</p>
              )}
            </div>

            {/* Module Preview Grid + Two Actions */}
            <div className="p-6 sm:p-10 space-y-8">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {PLATFORM_HIGHLIGHTS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.title}
                      className="flex items-start gap-3 rounded-2xl border border-border/70 bg-muted/25 p-4"
                    >
                      <span className="size-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                        <Icon className="size-5" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-foreground">{item.title}</p>
                        <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{item.desc}</p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Primary & Secondary Welcome CTAs */}
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                <Button
                  type="button"
                  size="lg"
                  disabled={submittingAction !== null}
                  onClick={() => handleAction("start_tour")}
                  className="w-full sm:w-auto min-h-12 px-8 text-base font-semibold gap-2"
                  data-testid="welcome-start-tour-btn"
                >
                  {submittingAction === "start_tour" ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Compass className="size-5" />
                  )}
                  Start Guided Tour
                  <ArrowRight className="size-4" />
                </Button>

                <Button
                  type="button"
                  size="lg"
                  variant="outline"
                  disabled={submittingAction !== null}
                  onClick={() => handleAction("skip_tour")}
                  className="w-full sm:w-auto min-h-12 px-7 text-base font-semibold gap-2"
                  data-testid="welcome-skip-tour-btn"
                >
                  {submittingAction === "skip_tour" ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Sparkles className="size-4" />
                  )}
                  Skip for Now
                </Button>
              </div>

              <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground pt-2 border-t border-border/60">
                <ShieldCheck className="size-4 text-emerald-600 shrink-0" />
                <span>You can replay the Guided Tour anytime from the Help &amp; Getting Started menu in your topbar.</span>
              </div>
            </div>
          </motion.div>
        )}
      </div>
    </OnboardingShell>
  );
}
