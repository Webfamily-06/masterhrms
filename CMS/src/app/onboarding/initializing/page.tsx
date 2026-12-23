"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import confetti from "canvas-confetti";
import { api } from "@/lib/api";
import { SESSION_USER_QUERY_KEY } from "@/lib/session";
import { OnboardingShell } from "@/components/onboarding/OnboardingShell";
import { VerificationTickLottie } from "@/components/onboarding/VerificationTickLottie";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  AlertTriangle,
  Check,
  ChevronRight,
  Loader2,
  RefreshCw,
  ShieldCheck,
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
  { id: "configure_roles", label: "Configuring roles and security policies", status: "pending" },
  { id: "prepare_modules", label: "Preparing active modules", status: "pending" },
  { id: "finalize_access", label: "Finalizing workspace access", status: "pending" },
];

export default function OnboardingInitializingPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const prefersReduced = useReducedMotion();

  const startedRef = useRef(false);
  const confettiFiredRef = useRef(false);

  const [tenantName, setTenantName] = useState("Your Workspace");
  const [tenantLogoUrl, setTenantLogoUrl] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [tasks, setTasks] = useState<InitTask[]>(DEFAULT_TASKS);
  const [progressPct, setProgressPct] = useState(0);
  const [phase, setPhase] = useState<"checking" | "running" | "ready" | "error">("checking");
  const [errorMessage, setErrorMessage] = useState("");

  const fireCelebration = useCallback(() => {
    if (confettiFiredRef.current || prefersReduced) return;
    confettiFiredRef.current = true;
    try {
      confetti({
        particleCount: 64,
        spread: 68,
        origin: { y: 0.56 },
        colors: ["#18181b", "#10b981", "#3b82f6", "#f59e0b"],
      });
    } catch {
      // non-blocking
    }
  }, [prefersReduced]);

  const runInitialization = useCallback(async () => {
    setPhase("running");
    setErrorMessage("");

    let pollActive = true;
    const poll = async () => {
      while (pollActive) {
        try {
          const st = await api.get("/onboarding/initialize/status");
          if (!pollActive) break;
          if (Array.isArray(st?.initialization?.tasks) && st.initialization.tasks.length > 0) {
            setTasks(st.initialization.tasks);
          }
          if (typeof st?.progressPct === "number") {
            setProgressPct(st.progressPct);
          }
        } catch {
          // ignore transient poll hiccups
        }
        await new Promise((r) => setTimeout(r, 420));
      }
    };

    const pollPromise = poll();

    try {
      const res = await api.post("/onboarding/initialize", {});
      pollActive = false;
      await pollPromise;

      if (Array.isArray(res?.initialization?.tasks)) {
        setTasks(res.initialization.tasks);
      }
      setProgressPct(100);
      setPhase("ready");
      qc.invalidateQueries({ queryKey: SESSION_USER_QUERY_KEY });
      fireCelebration();
    } catch (err: any) {
      pollActive = false;
      await pollPromise;

      const payload = err?.data || {};
      if (Array.isArray(payload?.initialization?.tasks)) {
        setTasks(payload.initialization.tasks);
        const done = payload.initialization.tasks.filter((t: InitTask) => t.status === "completed").length;
        setProgressPct(Math.round((done / payload.initialization.tasks.length) * 100));
      }
      const msg = payload?.error || err?.message || "Workspace initialization failed. You can safely retry.";
      setErrorMessage(msg);
      setPhase("error");
      toast.error(msg);
    }
  }, [qc, fireCelebration]);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    (async () => {
      try {
        const res = await api.get("/onboarding/state");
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

        setTenantName(res?.tenant?.name || "Your Workspace");
        setTenantLogoUrl(
          res?.tenant?.logoUrl ||
            res?.companyProfile?.logoUrl ||
            res?.companyProfile?.logoLight ||
            res?.personalProfile?.avatarUrl ||
            ""
        );
        setAdminEmail(res?.personalProfile?.workEmail || "");

        if (Array.isArray(res?.initialization?.tasks) && res.initialization.tasks.length > 0) {
          setTasks(res.initialization.tasks);
          const done = res.initialization.tasks.filter((t: InitTask) => t.status === "completed").length;
          setProgressPct(Math.round((done / res.initialization.tasks.length) * 100));
        }

        if (res?.status === "INITIALIZED") {
          setProgressPct(100);
          setPhase("ready");
          fireCelebration();
          return;
        }

        await runInitialization();
      } catch (err: any) {
        if (err?.status === 401) {
          router.replace("/login");
          return;
        }
        setErrorMessage(err?.message || "Could not verify workspace setup status.");
        setPhase("error");
      }
    })();
  }, [router, runInitialization, fireCelebration]);

  const completedCount = tasks.filter((t) => t.status === "completed").length;

  return (
    <OnboardingShell
      activeStep="initializing"
      tenantName={tenantName}
      tenantLogoUrl={tenantLogoUrl || undefined}
      adminEmail={adminEmail}
      stepCaption="Workspace Initialization"
      fullBleed
    >
      <div className="w-full max-w-[620px] space-y-6" data-testid="onboarding-initializing-page">
        <div className="flex flex-col items-center text-center space-y-4">
          <div className="relative size-24 flex items-center justify-center">
            {phase === "running" || phase === "checking" ? (
              <>
                <motion.svg
                  viewBox="0 0 112 112"
                  className="absolute inset-0 size-full text-zinc-900/20 dark:text-white/20"
                  animate={prefersReduced ? undefined : { rotate: 360 }}
                  transition={{ repeat: Infinity, duration: 10, ease: "linear" }}
                >
                  <circle
                    cx="56"
                    cy="56"
                    r="50"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeDasharray="6 6"
                  />
                </motion.svg>
                <motion.div
                  animate={prefersReduced ? undefined : { scale: [1, 1.04, 1] }}
                  transition={{ repeat: Infinity, duration: 2.2, ease: "easeInOut" }}
                  className="size-16 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-[#FAFAFB] dark:bg-zinc-900 shadow-xs flex items-center justify-center"
                >
                  <Loader2 className="size-7 animate-spin text-zinc-900 dark:text-white" />
                </motion.div>
              </>
            ) : phase === "ready" ? (
              <VerificationTickLottie size={96} />
            ) : (
              <div className="size-16 rounded-2xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 text-red-600 dark:text-red-400 flex items-center justify-center">
                <AlertTriangle className="size-8" />
              </div>
            )}
          </div>

          <AnimatePresence mode="wait">
            {phase === "ready" ? (
              <motion.div
                key="ready-copy"
                initial={prefersReduced ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                className="space-y-1.5"
              >
                <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-950 dark:text-white">
                  Your Workspace Is Ready!
                </h1>
                <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
                  All backend services, roles, company settings, and active modules for{" "}
                  <strong className="font-semibold text-zinc-900 dark:text-zinc-100">{tenantName}</strong> are live.
                </p>
              </motion.div>
            ) : phase === "error" ? (
              <motion.div key="error-copy" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-1.5">
                <h1 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">
                  Initialization Paused
                </h1>
                <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
                  {errorMessage || "A backend task encountered an error. Completed steps are preserved—retry safely."}
                </p>
              </motion.div>
            ) : (
              <motion.div key="running-copy" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-1.5">
                <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-950 dark:text-white">
                  Setting up {tenantName}…
                </h1>
                <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
                  Provisioning tenant database settings, RBAC policies, and enabled modules in real time.
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-medium">
            <span className="text-zinc-500 dark:text-zinc-400">
              {completedCount} of {tasks.length} server tasks completed
            </span>
            <span
              className={cn(
                "font-semibold tabular-nums",
                phase === "ready" ? "text-emerald-600 dark:text-emerald-400" : "text-zinc-900 dark:text-white"
              )}
              data-testid="init-progress-pct"
            >
              {progressPct}%
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden border border-zinc-200/70 dark:border-zinc-700/70">
            <motion.div
              className={cn(
                "h-full rounded-full transition-colors",
                phase === "ready"
                  ? "bg-emerald-500"
                  : phase === "error"
                    ? "bg-red-500"
                    : "bg-zinc-900 dark:bg-white"
              )}
              initial={{ width: "0%" }}
              animate={{ width: `${Math.max(phase === "running" ? 8 : 0, progressPct)}%` }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            />
          </div>
        </div>

        <div className="rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-[#FAFAFB] dark:bg-zinc-900/50 p-2">
          <div
            className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-[#151821] divide-y divide-dashed divide-zinc-200/90 dark:divide-zinc-800"
            data-testid="init-task-list"
          >
            {tasks.map((task, idx) => {
              const isDone = task.status === "completed";
              const isRunning = task.status === "running";
              const isFailed = task.status === "failed";
              return (
                <motion.div
                  key={task.id}
                  initial={prefersReduced ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.04, duration: 0.28 }}
                  className="flex items-center justify-between gap-3 px-4 py-3"
                  data-testid={`init-task-${task.id}`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={cn(
                        "size-6 rounded-full flex items-center justify-center shrink-0 text-[11px] font-semibold transition-colors",
                        isDone && "bg-emerald-600 text-white",
                        isRunning && "border border-zinc-900 dark:border-white text-zinc-900 dark:text-white",
                        isFailed && "bg-red-600 text-white",
                        !isDone && !isRunning && !isFailed && "bg-zinc-100 dark:bg-zinc-800 text-zinc-400"
                      )}
                    >
                      {isDone ? (
                        <Check className="size-3.5 stroke-[2.5]" />
                      ) : isRunning ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : isFailed ? (
                        <AlertTriangle className="size-3.5" />
                      ) : (
                        idx + 1
                      )}
                    </div>
                    <div className="min-w-0">
                      <p
                        className={cn(
                          "text-sm truncate",
                          isDone || isRunning
                            ? "font-semibold text-zinc-900 dark:text-white"
                            : isFailed
                              ? "font-semibold text-red-600 dark:text-red-400"
                              : "font-medium text-zinc-400 dark:text-zinc-500"
                        )}
                      >
                        {task.label}
                      </p>
                      {task.detail && (
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                          {task.detail}
                        </p>
                      )}
                    </div>
                  </div>

                  <span
                    className={cn(
                      "text-[10px] font-semibold uppercase tracking-wider shrink-0 rounded-full px-2 py-0.5",
                      isDone && "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
                      isRunning && "bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-white",
                      isFailed && "bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-300",
                      !isDone && !isRunning && !isFailed && "text-zinc-400"
                    )}
                  >
                    {isDone ? "Done" : isRunning ? "Running" : isFailed ? "Failed" : "Queued"}
                  </span>
                </motion.div>
              );
            })}
          </div>
        </div>

        <div className="pt-1 flex flex-col items-center gap-3">
          {phase === "error" && (
            <Button
              type="button"
              onClick={runInitialization}
              className="min-h-11 rounded-xl bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 px-6 text-sm font-semibold gap-2"
              data-testid="retry-initialization-btn"
            >
              <RefreshCw className="size-4" />
              Retry Workspace Initialization
            </Button>
          )}

          {phase === "ready" && (
            <motion.div
              initial={prefersReduced ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3 }}
              className="w-full sm:w-auto"
            >
              <Button
                type="button"
                onClick={() => router.push("/onboarding/welcome")}
                className="w-full sm:w-auto min-h-11 rounded-xl bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-100 px-7 text-sm font-semibold gap-2 shadow-sm"
                data-testid="continue-to-masterhrms-btn"
              >
                Continue to MasterHRMS
                <ChevronRight className="size-4" />
              </Button>
            </motion.div>
          )}

          {phase === "running" && (
            <p className="text-xs text-zinc-400 flex items-center gap-1.5">
              <ShieldCheck className="size-3.5 text-emerald-500" />
              Idempotent server provisioning — safe to refresh or retry anytime.
            </p>
          )}
        </div>
      </div>
    </OnboardingShell>
  );
}
