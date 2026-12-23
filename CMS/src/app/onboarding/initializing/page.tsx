"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "motion/react";
import confetti from "canvas-confetti";
import { api } from "@/lib/api";
import { SESSION_USER_QUERY_KEY } from "@/lib/session";
import { OnboardingShell } from "@/components/onboarding/OnboardingShell";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

interface InitTask {
  id: string;
  label: string;
  status: "pending" | "running" | "completed" | "failed";
  detail?: string;
  completedAt?: string | null;
}

const DEFAULT_TASKS: InitTask[] = [
  { id: "verify_admin", label: "Verifying administrator account", status: "pending" },
  { id: "validate_company", label: "Validating company information", status: "pending" },
  { id: "init_workspace", label: "Initializing tenant workspace", status: "pending" },
  { id: "configure_roles", label: "Configuring roles & security policies", status: "pending" },
  { id: "prepare_modules", label: "Preparing application modules & storage", status: "pending" },
  { id: "finalize_access", label: "Finalizing workspace access", status: "pending" },
];

function WorkspaceInitIllustration({ phase }: { phase: "running" | "success" | "failed" }) {
  return (
    <div className="relative mx-auto flex items-center justify-center w-44 h-44">
      {/* Subtle pulsing orbital ring */}
      <motion.div
        animate={
          phase === "running"
            ? { scale: [1, 1.07, 1], opacity: [0.45, 0.85, 0.45] }
            : { scale: 1, opacity: 0.7 }
        }
        transition={{ duration: 2.4, repeat: phase === "running" ? Infinity : 0, ease: "easeInOut" }}
        className={`absolute inset-2 rounded-full border-2 ${
          phase === "success"
            ? "border-emerald-500/40 bg-emerald-500/10"
            : phase === "failed"
              ? "border-destructive/40 bg-destructive/10"
              : "border-primary/30 bg-primary/5"
        }`}
      />
      {/* Rotating dashed sync ring during active provisioning */}
      {phase === "running" && (
        <motion.svg
          viewBox="0 0 180 180"
          className="absolute inset-0 w-full h-full"
          animate={{ rotate: 360 }}
          transition={{ duration: 14, repeat: Infinity, ease: "linear" }}
        >
          <circle
            cx="90"
            cy="90"
            r="82"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeDasharray="10 10"
            className="text-primary/40"
          />
        </motion.svg>
      )}

      {/* Center SVG Vector Graphic */}
      <AnimatePresence mode="wait">
        {phase === "success" ? (
          <motion.div
            key="success"
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.8, opacity: 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 18 }}
            className="relative z-10 size-24 rounded-3xl bg-emerald-600 text-white shadow-lg flex items-center justify-center"
          >
            <svg viewBox="0 0 48 48" className="size-12" fill="none">
              <motion.path
                d="M11 25L20 34L37 15"
                stroke="currentColor"
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.55, delay: 0.1, ease: "easeOut" }}
              />
            </svg>
          </motion.div>
        ) : phase === "failed" ? (
          <motion.div
            key="failed"
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="relative z-10 size-24 rounded-3xl bg-destructive text-white shadow-lg flex items-center justify-center"
          >
            <AlertTriangle className="size-11" />
          </motion.div>
        ) : (
          <motion.div
            key="running"
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="relative z-10 size-24 rounded-3xl bg-gradient-to-br from-slate-900 to-slate-800 dark:from-slate-800 dark:to-slate-900 border border-primary/30 text-white shadow-xl flex items-center justify-center"
          >
            {/* Cloud Workspace & Organization Building Vector */}
            <svg viewBox="0 0 64 64" className="size-14" fill="none">
              <motion.path
                d="M18 44H47C52.5 44 57 39.8 57 34.5C57 29.6 53.2 25.6 48.3 25.1C46.7 17.6 40 12 32 12C22.8 12 15.3 19.4 15.3 28.6C10.6 29.4 7 33.4 7 38.3C7 41.5 10 44 18 44Z"
                stroke="#f26522"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="rgba(242,101,34,0.12)"
              />
              {/* Building bars inside cloud */}
              <rect x="24" y="27" width="16" height="17" rx="2" fill="#ffffff" fillOpacity="0.95" />
              <rect x="27" y="30" width="3" height="3" rx="0.6" fill="#0f172a" />
              <rect x="34" y="30" width="3" height="3" rx="0.6" fill="#0f172a" />
              <rect x="27" y="35" width="3" height="3" rx="0.6" fill="#0f172a" />
              <rect x="34" y="35" width="3" height="3" rx="0.6" fill="#0f172a" />
              <rect x="30.5" y="40" width="3" height="4" rx="0.6" fill="#f26522" />
            </svg>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function WorkspaceInitializingPage() {
  const router = useRouter();
  const qc = useQueryClient();

  const [checking, setChecking] = useState(true);
  const [tenantName, setTenantName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [tasks, setTasks] = useState<InitTask[]>(DEFAULT_TASKS);
  const [phase, setPhase] = useState<"running" | "success" | "failed">("running");
  const [errorMsg, setErrorMsg] = useState("");
  const [retrying, setRetrying] = useState(false);

  const startedRef = useRef(false);
  const celebratedRef = useRef(false);

  const celebrateOnce = useCallback(() => {
    if (celebratedRef.current) return;
    celebratedRef.current = true;
    try {
      confetti({
        particleCount: 65,
        spread: 68,
        origin: { y: 0.55 },
        colors: ["#f26522", "#10b981", "#0ea5e9", "#f59e0b"],
      });
    } catch {
      // Ignore in headless/non-canvas environments
    }
  }, []);

  const triggerInitialization = useCallback(async () => {
    setPhase("running");
    setErrorMsg("");
    setRetrying(false);

    // Poll real backend initialization status while POST /onboarding/initialize executes
    const pollInterval = setInterval(async () => {
      try {
        const st = await api.get("/onboarding/initialize/status");
        if (Array.isArray(st?.initialization?.tasks) && st.initialization.tasks.length > 0) {
          setTasks(st.initialization.tasks);
        }
      } catch {
        // ignore transient poll hiccups while POST is in-flight
      }
    }, 550);

    try {
      const res = await api.post("/onboarding/initialize", {});
      clearInterval(pollInterval);
      if (Array.isArray(res?.initialization?.tasks) && res.initialization.tasks.length > 0) {
        setTasks(res.initialization.tasks);
      }
      qc.invalidateQueries({ queryKey: SESSION_USER_QUERY_KEY });
      setPhase("success");
      celebrateOnce();
    } catch (err: any) {
      clearInterval(pollInterval);
      if (Array.isArray(err?.data?.initialization?.tasks)) {
        setTasks(err.data.initialization.tasks);
      }
      setPhase("failed");
      const msg = err?.message || "Workspace initialization encountered an issue. You can safely retry.";
      setErrorMsg(msg);
      toast.error(msg);
    }
  }, [qc, celebrateOnce]);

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
        if (res?.status === "PASSWORD_CONFIGURED") {
          router.replace("/onboarding/personal-profile");
          return;
        }
        if (res?.status === "PERSONAL_PROFILE") {
          router.replace("/onboarding/company-profile");
          return;
        }

        setTenantName(res?.tenant?.name || "");
        setAdminEmail(res?.personalProfile?.workEmail || "");

        if (Array.isArray(res?.initialization?.tasks) && res.initialization.tasks.length > 0) {
          setTasks(res.initialization.tasks);
        }

        setChecking(false);

        if (res?.status === "INITIALIZED") {
          setPhase("success");
          celebrateOnce();
          return;
        }

        if (!startedRef.current) {
          startedRef.current = true;
          void triggerInitialization();
        }
      } catch (err: any) {
        if (cancelled) return;
        if (err?.status === 401) {
          router.replace("/login");
          return;
        }
        setChecking(false);
        setPhase("failed");
        setErrorMsg(err?.message || "Could not load workspace initialization state.");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [router, triggerInitialization, celebrateOnce]);

  const completedCount = tasks.filter((t) => t.status === "completed").length;
  const realProgressPct =
    phase === "success"
      ? 100
      : tasks.length > 0
        ? Math.round((completedCount / tasks.length) * 100)
        : 0;

  return (
    <OnboardingShell activeStep="initializing" tenantName={tenantName} adminEmail={adminEmail} fullBleed>
      <div
        className="relative flex-1 w-full flex items-center justify-center overflow-hidden px-4 py-10 sm:py-14 bg-gradient-to-b from-slate-50 via-white to-slate-100/90 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950"
        data-testid="onboarding-initializing-page"
      >
        {/* Subtle Animated Ambient Gradient Orbs */}
        <motion.div
          aria-hidden="true"
          animate={{ x: [0, 24, 0], y: [0, -18, 0] }}
          transition={{ duration: 12, repeat: Infinity, ease: "easeInOut" }}
          className="pointer-events-none absolute -top-24 -left-24 size-96 rounded-full bg-primary/10 blur-3xl"
        />
        <motion.div
          aria-hidden="true"
          animate={{ x: [0, -24, 0], y: [0, 20, 0] }}
          transition={{ duration: 14, repeat: Infinity, ease: "easeInOut" }}
          className="pointer-events-none absolute -bottom-28 -right-24 size-96 rounded-full bg-emerald-500/10 blur-3xl"
        />

        {checking ? (
          <div className="relative z-10 flex flex-col items-center gap-3 text-center">
            <Loader2 className="size-8 animate-spin text-primary" />
            <p className="text-sm font-semibold text-muted-foreground">Preparing workspace initializer...</p>
          </div>
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="relative z-10 w-full max-w-2xl rounded-3xl border border-border/80 bg-card/95 backdrop-blur-xl shadow-xl p-6 sm:p-10 space-y-7"
          >
            {/* Illustration & Heading */}
            <div className="text-center space-y-4">
              <WorkspaceInitIllustration phase={phase} />

              <div className="space-y-2">
                <div className="flex justify-center">
                  <Badge
                    variant={phase === "success" ? "success" : phase === "failed" ? "destructive" : "soft"}
                    className="text-xs font-semibold px-3 py-1 gap-1.5"
                  >
                    {phase === "success" ? (
                      <>
                        <Sparkles className="size-3.5" />
                        Initialization Complete
                      </>
                    ) : phase === "failed" ? (
                      <>
                        <AlertTriangle className="size-3.5" />
                        Initialization Interrupted
                      </>
                    ) : (
                      <>
                        <Loader2 className="size-3.5 animate-spin" />
                        Initializing Live Workspace
                      </>
                    )}
                  </Badge>
                </div>

                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                  {phase === "success"
                    ? "Your Workspace Is Ready!"
                    : phase === "failed"
                      ? "Workspace Setup Needs a Quick Retry"
                      : `Setting up ${tenantName || "your organization"}...`}
                </h1>
                <p className="text-sm sm:text-base text-muted-foreground max-w-lg mx-auto">
                  {phase === "success"
                    ? `All backend services, roles, company settings, and modules for ${tenantName || "your workspace"} are live and verified.`
                    : phase === "failed"
                      ? "No duplicate records were created. Review the error below and retry safely."
                      : "We are provisioning your tenant database configuration, RBAC policies, and active modules in real time."}
                </p>
              </div>
            </div>

            {/* Real Backend Progress Meter */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-muted-foreground">
                  {completedCount} of {tasks.length} server tasks completed
                </span>
                <span
                  className={
                    phase === "success"
                      ? "text-emerald-600 dark:text-emerald-400"
                      : phase === "failed"
                        ? "text-destructive"
                        : "text-primary"
                  }
                  data-testid="init-progress-pct"
                >
                  {realProgressPct}%
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-muted overflow-hidden">
                <motion.div
                  className={`h-full rounded-full ${
                    phase === "success"
                      ? "bg-emerald-500"
                      : phase === "failed"
                        ? "bg-destructive"
                        : "bg-primary"
                  }`}
                  initial={{ width: 0 }}
                  animate={{ width: `${realProgressPct}%` }}
                  transition={{ duration: 0.4, ease: "easeOut" }}
                />
              </div>
            </div>

            {/* Live Server Task List */}
            <div className="space-y-2.5" data-testid="init-task-list">
              {tasks.map((task, idx) => (
                <motion.div
                  key={task.id}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: idx * 0.04 }}
                  className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 transition-colors ${
                    task.status === "completed"
                      ? "border-emerald-500/25 bg-emerald-500/5"
                      : task.status === "running"
                        ? "border-primary/40 bg-primary/5"
                        : task.status === "failed"
                          ? "border-destructive/40 bg-destructive/5"
                          : "border-border/60 bg-muted/20"
                  }`}
                  data-testid={`init-task-${task.id}`}
                  data-status={task.status}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <span
                      className={`mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full ${
                        task.status === "completed"
                          ? "bg-emerald-600 text-white"
                          : task.status === "running"
                            ? "bg-primary/15 text-primary"
                            : task.status === "failed"
                              ? "bg-destructive text-white"
                              : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {task.status === "completed" ? (
                        <Check className="size-3" />
                      ) : task.status === "running" ? (
                        <Loader2 className="size-3 animate-spin" />
                      ) : task.status === "failed" ? (
                        <AlertTriangle className="size-3" />
                      ) : (
                        <span className="text-[10px] font-bold">{idx + 1}</span>
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground">{task.label}</p>
                      {task.detail && (
                        <p
                          className={`text-xs mt-0.5 ${
                            task.status === "failed" ? "text-destructive font-medium" : "text-muted-foreground"
                          }`}
                        >
                          {task.detail}
                        </p>
                      )}
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider shrink-0 mt-0.5">
                    {task.status === "completed" ? (
                      <span className="text-emerald-600 dark:text-emerald-400">Done</span>
                    ) : task.status === "running" ? (
                      <span className="text-primary">Running</span>
                    ) : task.status === "failed" ? (
                      <span className="text-destructive">Failed</span>
                    ) : (
                      <span className="text-muted-foreground">Queued</span>
                    )}
                  </span>
                </motion.div>
              ))}
            </div>

            {/* Error Banner + Safe Retry OR Ready CTA */}
            {phase === "failed" && (
              <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 space-y-3">
                <p className="text-sm font-medium text-destructive">{errorMsg}</p>
                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    type="button"
                    disabled={retrying}
                    onClick={() => {
                      setRetrying(true);
                      void triggerInitialization();
                    }}
                    className="min-h-11 px-6 font-semibold gap-2"
                    data-testid="retry-initialization-btn"
                  >
                    <RefreshCw className="size-4" />
                    Retry Initialization
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => router.push("/onboarding/company-profile")}
                    className="min-h-11"
                  >
                    Review Company Profile
                  </Button>
                </div>
              </div>
            )}

            {phase === "success" && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-border/60"
              >
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <ShieldCheck className="size-4 text-emerald-600 shrink-0" />
                  <span>Tenant isolation, permissions & modules verified.</span>
                </div>
                <Button
                  type="button"
                  size="lg"
                  onClick={() => router.push("/onboarding/welcome")}
                  className="w-full sm:w-auto min-h-12 px-7 text-base font-semibold gap-2"
                  data-testid="continue-to-masterhrms-btn"
                >
                  <CheckCircle2 className="size-4" />
                  Continue to MasterHRMS
                  <ArrowRight className="size-4" />
                </Button>
              </motion.div>
            )}
          </motion.div>
        )}
      </div>
    </OnboardingShell>
  );
}
