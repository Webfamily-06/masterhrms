"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, ClipboardCheck, ShieldCheck, Sliders } from "lucide-react";
import Step1VerifyInputs from "./step1-verify-inputs";
import Step2ReviewVariance from "./step2-review-variance";
import Step3ApproveRelease from "./step3-approve-release";

const MONTH_LABELS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

interface WizardShellProps {
  initialStep?: 1 | 2 | 3;
  onOpenDisbursements: () => void;
}

export default function PayrollWizardShell({ initialStep = 1, onOpenDisbursements }: WizardShellProps) {
  const searchParams = useSearchParams();
  const now = new Date();
  const [selectedMonth, setSelectedMonth] = useState<number>(() => now.getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState<number>(() => now.getFullYear());
  const [selectedRunId, setSelectedRunId] = useState<string>(() => searchParams?.get("runId") || "");
  const [step, setStep] = useState<1 | 2 | 3>(() => {
    const p = Number(searchParams?.get("step"));
    if (p === 1 || p === 2 || p === 3) return p;
    return initialStep;
  });

  useEffect(() => {
    const p = Number(searchParams?.get("step"));
    if (p === 1 || p === 2 || p === 3) setStep(p);
  }, [searchParams]);

  const { data: runs = [], refetch: refetchRuns } = useQuery<any[]>({
    queryKey: ["wizard-payroll-runs"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/api/v1/hr/payroll/runs");
        const list = res?.runs ?? res?.data?.runs ?? res?.data ?? res;
        return Array.isArray(list) ? list : [];
      } catch {
        return [];
      }
    },
  });

  const activeRun = useMemo(() => {
    if (selectedRunId) {
      const byId = runs.find((r) => r.id === selectedRunId);
      if (byId) return byId;
    }
    const matchingPeriod = runs.find(
      (r) => Number(r.periodMonth) === selectedMonth && Number(r.periodYear) === selectedYear
    );
    return matchingPeriod || runs[0] || null;
  }, [runs, selectedRunId, selectedMonth, selectedYear]);

  const steps = [
    { id: 1 as const, title: "1. Verify Inputs & Sync", subtitle: "Attendance, Claims, EWA & Blockers", icon: Sliders },
    { id: 2 as const, title: "2. Review & Variance Check", subtitle: "Net/CTC, MoM Bridge & Hold", icon: ClipboardCheck },
    { id: 3 as const, title: "3. Approve, Disburse & Publish", subtitle: "Liquidity Gate, 2FA, GL & Payslips", icon: ShieldCheck },
  ];

  const years = [now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1];

  return (
    <div className="space-y-5">
      {/* Compact Cycle Selector Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/80 bg-card p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Payroll Month"
            value={selectedMonth}
            onChange={(e) => {
              setSelectedMonth(Number(e.target.value));
              setSelectedRunId("");
            }}
            className="h-9 rounded-lg border border-input bg-background px-3 text-xs font-semibold"
          >
            {MONTH_LABELS.map((label, idx) => (
              <option key={label} value={idx + 1}>
                {label}
              </option>
            ))}
          </select>
          <select
            aria-label="Payroll Year"
            value={selectedYear}
            onChange={(e) => {
              setSelectedYear(Number(e.target.value));
              setSelectedRunId("");
            }}
            className="h-9 rounded-lg border border-input bg-background px-3 text-xs font-semibold"
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          {runs.length > 0 && (
            <select
              aria-label="Select Existing Run"
              value={activeRun?.id || ""}
              onChange={(e) => setSelectedRunId(e.target.value)}
              className="h-9 rounded-lg border border-input bg-background px-3 text-xs"
            >
              <option value="">Auto-match ({MONTH_LABELS[selectedMonth - 1]} {selectedYear})</option>
              {runs.map((r: any) => (
                <option key={r.id} value={r.id}>
                  {MONTH_LABELS[Math.max(0, Number(r.periodMonth) - 1)]} {r.periodYear} ({r.approvalStatus || r.status})
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex items-center gap-2 text-xs">
          <Badge variant="outline" className="capitalize">
            {activeRun ? `Status: ${activeRun.approvalStatus || activeRun.status}` : "New Cycle"}
          </Badge>
          {activeRun?.isPublished && (
            <Badge className="bg-emerald-600 text-white text-[10px]">Published</Badge>
          )}
        </div>
      </div>

      {/* Guided 3-Step Stepper */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {steps.map((s) => {
          const Icon = s.icon;
          const isCurrent = step === s.id;
          const isCompleted = step > s.id;
          const disabled = s.id > 1 && !activeRun;
          return (
            <button
              key={s.id}
              type="button"
              disabled={disabled}
              onClick={() => !disabled && setStep(s.id)}
              className={`rounded-xl border p-3.5 text-left transition-all flex items-start gap-3 ${
                isCurrent
                  ? "border-primary bg-primary/10 shadow-xs"
                  : isCompleted
                    ? "border-emerald-500/40 bg-emerald-500/5 hover:bg-emerald-500/10"
                    : "border-border/80 bg-card hover:bg-muted/30"
              } ${disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}
            >
              <span
                className={`mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-lg ${
                  isCurrent
                    ? "bg-primary text-primary-foreground"
                    : isCompleted
                      ? "bg-emerald-600 text-white"
                      : "bg-muted text-muted-foreground"
                }`}
              >
                {isCompleted ? <CheckCircle2 className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
              </span>
              <div className="min-w-0">
                <div className="text-xs font-bold text-foreground">{s.title}</div>
                <div className="text-[11px] text-muted-foreground mt-0.5">{s.subtitle}</div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Active Step Body */}
      {step === 1 && (
        <Step1VerifyInputs
          run={activeRun}
          month={selectedMonth}
          year={selectedYear}
          onRunCreated={(id) => {
            setSelectedRunId(id);
            refetchRuns();
          }}
          onCalculated={(id) => {
            setSelectedRunId(id);
            refetchRuns();
            setStep(2);
          }}
        />
      )}

      {step === 2 && activeRun && (
        <Step2ReviewVariance
          run={activeRun}
          onBackToStep1={() => setStep(1)}
          onProceedToStep3={() => setStep(3)}
        />
      )}

      {step === 3 && activeRun && (
        <Step3ApproveRelease
          run={activeRun}
          onBackToStep2={() => setStep(2)}
          onOpenDisbursements={onOpenDisbursements}
        />
      )}
    </div>
  );
}
