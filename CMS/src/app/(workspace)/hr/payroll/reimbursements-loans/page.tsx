"use client";
import { DatePickerInput } from "@/components/ui/date-picker-input";

import { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useWorkspaceSettings } from "@/src/context/workspace-settings-context";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/system-states";
import {
  HatchedBar,
  PaydeskKpiTile,
  ExplainabilityStrip,
  PayRunStageBar,
  PaydeskCardHeader,
  PaydeskDetailRow,
  PaydeskStatusDot,
  formatCurrency,
  formatCompactCurrency,
  type HatchedBarTone,
} from "@/components/payroll-ui";

interface EmployeeOption {
  id: string;
  firstName: string;
  lastName: string;
  employeeCode?: string | null;
  email?: string | null;
  avatarUrl?: string | null;
}

const todayISO = () => new Date().toISOString().slice(0, 10);
const currentYM = () => new Date().toISOString().slice(0, 7);

function inferClaimPolicy(claim: any): {
  categoryName: string;
  policyCap: number;
  monthlyCap: number;
  taxExempt: boolean;
  ocrConfidence: number | null;
} {
  const rawName = String(claim?.category?.name || claim?.title || "").toLowerCase();
  const explicitMax = Number(claim?.category?.maxAmount || 0);
  const realOcrConfidence =
    claim?.receiptUrl && Number.isFinite(Number(claim?.ocrConfidence)) && Number(claim?.ocrConfidence) > 0
      ? Number(claim.ocrConfidence)
      : null;

  if (rawName.includes("travel") || rawName.includes("flight") || rawName.includes("cab") || rawName.includes("fuel")) {
    return {
      categoryName: claim?.category?.name || "Travel & Commute",
      policyCap: explicitMax > 0 ? explicitMax : 15000,
      monthlyCap: 25000,
      taxExempt: true,
      ocrConfidence: realOcrConfidence,
    };
  }
  if (rawName.includes("internet") || rawName.includes("mobile") || rawName.includes("phone") || rawName.includes("broadband")) {
    return {
      categoryName: claim?.category?.name || "Internet & Telecom",
      policyCap: explicitMax > 0 ? explicitMax : 5000,
      monthlyCap: 8000,
      taxExempt: true,
      ocrConfidence: realOcrConfidence,
    };
  }
  if (rawName.includes("medical") || rawName.includes("health")) {
    return {
      categoryName: claim?.category?.name || "Medical & Wellness",
      policyCap: explicitMax > 0 ? explicitMax : 20000,
      monthlyCap: 30000,
      taxExempt: true,
      ocrConfidence: realOcrConfidence,
    };
  }
  if (rawName.includes("meal") || rawName.includes("food") || rawName.includes("lunch")) {
    return {
      categoryName: claim?.category?.name || "Meals & Hospitality",
      policyCap: explicitMax > 0 ? explicitMax : 4000,
      monthlyCap: 10000,
      taxExempt: true,
      ocrConfidence: realOcrConfidence,
    };
  }
  if (rawName.includes("laptop") || rawName.includes("equipment") || rawName.includes("home office")) {
    return {
      categoryName: claim?.category?.name || "Equipment & WFH",
      policyCap: explicitMax > 0 ? explicitMax : 25000,
      monthlyCap: 35000,
      taxExempt: false,
      ocrConfidence: realOcrConfidence,
    };
  }
  return {
    categoryName: claim?.category?.name || "Payroll Reimbursement",
    policyCap: explicitMax > 0 ? explicitMax : 10000,
    monthlyCap: 20000,
    taxExempt: true,
    ocrConfidence: realOcrConfidence,
  };
}

function classifyClaimBucket(status?: string | null): "review" | "approved" | "paid" | "rejected" {
  const s = String(status || "pending").toLowerCase();
  if (s === "paid" || s === "settled" || s === "reimbursed") return "paid";
  if (s === "rejected" || s === "declined") return "rejected";
  if (s === "approved" || s === "finance_approved" || s === "attached_to_run") return "approved";
  return "review";
}

function computeLoanProgress(loan: any): {
  emi: number;
  principal: number;
  outstanding: number;
  paidCount: number;
  totalCount: number;
  pct: number;
} {
  const principal = Math.max(0, Number(loan.principal || 0));
  const outstanding = Math.max(0, Number(loan.outstandingBalance ?? principal));
  const emi = Math.max(0, Number(loan.emiAmount ?? loan.monthlyEmi ?? 0));
  const installments: any[] = Array.isArray(loan.installments) ? loan.installments : [];
  const totalCount = Math.max(
    1,
    Number(loan.tenureMonths || installments.length || (emi > 0 ? Math.ceil(principal / emi) : 12)),
  );

  let paidCount = 0;
  if (installments.length > 0) {
    paidCount = installments.filter((inst) =>
      ["paid", "deducted", "settled", "completed"].includes(String(inst.status || "").toLowerCase()),
    ).length;
  } else if (loan.status === "closed") {
    paidCount = totalCount;
  } else if (principal > 0) {
    const repaid = Math.max(0, principal - outstanding);
    paidCount = emi > 0 ? Math.min(totalCount, Math.round(repaid / emi)) : Math.round((repaid / principal) * totalCount);
  }

  const pct =
    loan.status === "closed"
      ? 100
      : principal > 0
        ? Math.min(100, Math.max(0, Math.round(((principal - outstanding) / principal) * 100)))
        : Math.min(100, Math.round((paidCount / totalCount) * 100));

  return { emi, principal, outstanding, paidCount, totalCount, pct };
}

export default function HrReimbursementsLoansPage() {
  const queryClient = useQueryClient();
  const { currency: workspaceCurrency } = useWorkspaceSettings();
  const currencyCode = String(workspaceCurrency?.defaultCurrency || "INR").toUpperCase();

  const [activeTab, setActiveTab] = useState<"reimbursements" | "loans">("reimbursements");
  const [search, setSearch] = useState("");
  const [claimFilter, setClaimFilter] = useState<"all" | "review" | "approved" | "paid">("all");
  const [selectedClaimId, setSelectedClaimId] = useState<string | null>(null);

  const [loanModalOpen, setLoanModalOpen] = useState(false);
  const [loanForm, setLoanForm] = useState({
    employeeId: "",
    loanType: "personal",
    principal: "",
    interestRate: "0",
    tenureMonths: "12",
    deductionStartMonth: currentYM(),
    reason: "",
  });

  const [claimModalOpen, setClaimModalOpen] = useState(false);
  const [claimForm, setClaimForm] = useState({
    employeeId: "",
    title: "",
    amount: "",
    expenseDate: todayISO(),
    description: "",
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    const tabParam = new URLSearchParams(window.location.search).get("tab");
    if (tabParam === "loans") setActiveTab("loans");
    else if (tabParam === "reimbursements") setActiveTab("reimbursements");
  }, []);

  const { data: employees = [] } = useQuery<EmployeeOption[]>({
    queryKey: ["hr-employees-dropdown"],
    queryFn: async () => {
      const res: any = await api.get("/employees", { params: { limit: 200 } });
      const raw = res?.employees ?? res?.data?.employees ?? res?.data ?? res;
      return Array.isArray(raw) ? raw : [];
    },
  });

  const { data: loans = [], isLoading: loansLoading } = useQuery<any[]>({
    queryKey: ["hr-payroll-loans"],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/hr/payroll/loans");
      const payload = res?.data ?? res ?? {};
      return Array.isArray(payload.loans) ? payload.loans : [];
    },
  });

  const { data: claims = [], isLoading: claimsLoading } = useQuery<any[]>({
    queryKey: ["hr-payroll-reimbursements"],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/hr/payroll/reimbursements");
      const payload = res?.data ?? res ?? {};
      return Array.isArray(payload.reimbursements) ? payload.reimbursements : [];
    },
  });

  const createLoanMutation = useMutation({
    mutationFn: () =>
      api.post("/api/v1/hr/payroll/loans", {
        ...loanForm,
        principal: Number(loanForm.principal) || 0,
        interestRate: Number(loanForm.interestRate) || 0,
        tenureMonths: Number(loanForm.tenureMonths) || 12,
      }),
    onSuccess: () => {
      toast.success("Employee loan created with EMI schedule");
      setLoanModalOpen(false);
      setLoanForm({
        employeeId: "",
        loanType: "personal",
        principal: "",
        interestRate: "0",
        tenureMonths: "12",
        deductionStartMonth: currentYM(),
        reason: "",
      });
      queryClient.invalidateQueries({ queryKey: ["hr-payroll-loans"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to create loan"),
  });

  const toggleLoanStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.patch(`/api/v1/hr/payroll/loans/${id}`, { status }),
    onSuccess: () => {
      toast.success("Loan status updated");
      queryClient.invalidateQueries({ queryKey: ["hr-payroll-loans"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to update loan"),
  });

  const deleteLoanMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/v1/hr/payroll/loans/${id}`),
    onSuccess: () => {
      toast.success("Loan deleted");
      queryClient.invalidateQueries({ queryKey: ["hr-payroll-loans"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to delete loan"),
  });

  const createClaimMutation = useMutation({
    mutationFn: () =>
      api.post("/api/v1/hr/payroll/reimbursements", {
        ...claimForm,
        amount: Number(claimForm.amount) || 0,
      }),
    onSuccess: () => {
      toast.success("Payroll reimbursement added");
      setClaimModalOpen(false);
      setClaimForm({ employeeId: "", title: "", amount: "", expenseDate: todayISO(), description: "" });
      queryClient.invalidateQueries({ queryKey: ["hr-payroll-reimbursements"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to create reimbursement"),
  });

  const updateClaimMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.patch(`/api/v1/hr/payroll/reimbursements/${id}`, { status }),
    onSuccess: (_data, vars) => {
      const label =
        vars.status === "finance_approved"
          ? "Reimbursement approved for payroll"
          : vars.status === "rejected"
            ? "Reimbursement rejected"
            : vars.status === "paid"
              ? "Reimbursement attached & marked paid"
              : "Reimbursement updated";
      toast.success(label);
      queryClient.invalidateQueries({ queryKey: ["hr-payroll-reimbursements"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to update reimbursement"),
  });

  const deleteClaimMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/v1/hr/payroll/reimbursements/${id}`),
    onSuccess: () => {
      toast.success("Reimbursement deleted");
      setSelectedClaimId(null);
      queryClient.invalidateQueries({ queryKey: ["hr-payroll-reimbursements"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to delete reimbursement"),
  });

  const q = search.trim().toLowerCase();

  // Filtered loans & claims
  const filteredLoans = useMemo(() => {
    return loans.filter((l: any) => {
      if (!q) return true;
      const emp = `${l.employee?.firstName || ""} ${l.employee?.lastName || ""}`.toLowerCase();
      const dept = String(l.employee?.department?.name || "").toLowerCase();
      return emp.includes(q) || dept.includes(q) || String(l.loanType || "").toLowerCase().includes(q);
    });
  }, [loans, q]);

  const filteredClaims = useMemo(() => {
    return claims.filter((c: any) => {
      const bucket = classifyClaimBucket(c.status);
      if (claimFilter !== "all" && bucket !== claimFilter) return false;
      if (!q) return true;
      const emp = `${c.employee?.firstName || ""} ${c.employee?.lastName || ""}`.toLowerCase();
      return (
        emp.includes(q) ||
        String(c.title || "").toLowerCase().includes(q) ||
        String(c.merchant || "").toLowerCase().includes(q) ||
        String(c.claimCode || "").toLowerCase().includes(q)
      );
    });
  }, [claims, claimFilter, q]);

  // Keep selected claim valid
  const selectedClaim = useMemo(() => {
    if (filteredClaims.length === 0) return null;
    const found = filteredClaims.find((c: any) => c.id === selectedClaimId);
    return found || filteredClaims[0];
  }, [filteredClaims, selectedClaimId]);

  // Reimbursements KPIs
  const reimbKpis = useMemo(() => {
    const curYear = new Date().getUTCFullYear();
    let toReviewAmt = 0;
    let toReviewCnt = 0;
    let approvedAmt = 0;
    let approvedCnt = 0;
    let paidYtdAmt = 0;
    let paidYtdCnt = 0;

    for (const c of claims) {
      const amt = Number(c.amount || 0);
      const bucket = classifyClaimBucket(c.status);
      if (bucket === "review") {
        toReviewAmt += amt;
        toReviewCnt += 1;
      } else if (bucket === "approved") {
        approvedAmt += amt;
        approvedCnt += 1;
      } else if (bucket === "paid") {
        const dt = c.expenseDate ? new Date(c.expenseDate) : null;
        if (!dt || dt.getUTCFullYear() === curYear) {
          paidYtdAmt += amt;
          paidYtdCnt += 1;
        }
      }
    }
    return { toReviewAmt, toReviewCnt, approvedAmt, approvedCnt, paidYtdAmt, paidYtdCnt };
  }, [claims]);

  // Selected claim policy & monthly allowance computation
  const selectedClaimInspector = useMemo(() => {
    if (!selectedClaim) return null;
    const policy = inferClaimPolicy(selectedClaim);
    const amount = Number(selectedClaim.amount || 0);
    const policyPct = Math.min(120, Math.round((amount / Math.max(1, policy.policyCap)) * 100));
    const overCap = amount > policy.policyCap;

    const claimMonth = selectedClaim.expenseDate
      ? new Date(selectedClaim.expenseDate).toISOString().slice(0, 7)
      : currentYM();
    const monthlyUsage = claims
      .filter((c: any) => {
        if (c.employeeId !== selectedClaim.employeeId) return false;
        const m = c.expenseDate ? new Date(c.expenseDate).toISOString().slice(0, 7) : currentYM();
        return m === claimMonth && classifyClaimBucket(c.status) !== "rejected";
      })
      .reduce((s: number, c: any) => s + Number(c.amount || 0), 0);
    const monthlyPct = Math.min(100, Math.round((monthlyUsage / Math.max(1, policy.monthlyCap)) * 100));

    return {
      policy,
      amount,
      policyPct: Math.min(100, policyPct),
      rawPolicyPct: policyPct,
      overCap,
      monthlyUsage,
      monthlyPct,
      bucket: classifyClaimBucket(selectedClaim.status),
    };
  }, [selectedClaim, claims]);

  // Loans KPIs & Right-Hand Analytics (By Type + Against Previous Month)
  const loanAnalytics = useMemo(() => {
    const totalOutstanding = loans.reduce((s, l) => s + Number(l.outstandingBalance || 0), 0);
    const totalPrincipal = loans.reduce((s, l) => s + Number(l.principal || 0), 0);
    const activeLoans = loans.filter((l) => l.status === "active" || l.status === "approved");
    const closedLoans = loans.filter((l) => l.status === "closed");
    const monthlyEmiTotal = activeLoans.reduce(
      (s, l) => s + Number(l.emiAmount ?? l.monthlyEmi ?? 0),
      0,
    );

    const byTypeMap = new Map<string, { label: string; count: number; outstanding: number; emi: number }>();
    for (const l of loans) {
      const key = String(l.loanType || "personal").toLowerCase();
      const label = key.replace(/_/g, " ").replace(/\b\w/g, (ch) => ch.toUpperCase());
      const cur = byTypeMap.get(key) || { label, count: 0, outstanding: 0, emi: 0 };
      cur.count += 1;
      cur.outstanding += Number(l.outstandingBalance || 0);
      if (l.status === "active" || l.status === "approved") {
        cur.emi += Number(l.emiAmount ?? l.monthlyEmi ?? 0);
      }
      byTypeMap.set(key, cur);
    }

    const byType = Array.from(byTypeMap.entries())
      .map(([key, val]) => ({ key, ...val }))
      .sort((a, b) => b.outstanding - a.outstanding);

    // Against previous month: compare newly issued this month vs closed loans
    const thisMonthYM = currentYM();
    const newThisMonthEmi = activeLoans
      .filter((l) => String(l.deductionStartMonth || "").startsWith(thisMonthYM))
      .reduce((s, l) => s + Number(l.emiAmount ?? l.monthlyEmi ?? 0), 0);
    const closedPrevEmi = closedLoans.reduce(
      (s, l) => s + Number(l.emiAmount ?? l.monthlyEmi ?? 0),
      0,
    );
    const prevMonthEmi = Math.max(0, monthlyEmiTotal - newThisMonthEmi + closedPrevEmi);
    const emiDelta = monthlyEmiTotal - prevMonthEmi;
    const emiDeltaPct =
      prevMonthEmi > 0 ? Number(((emiDelta / prevMonthEmi) * 100).toFixed(1)) : monthlyEmiTotal > 0 ? 100 : 0;

    const repaidPct =
      totalPrincipal > 0
        ? Math.min(100, Math.max(0, Math.round(((totalPrincipal - totalOutstanding) / totalPrincipal) * 100)))
        : 0;

    return {
      totalOutstanding,
      totalPrincipal,
      monthlyEmiTotal,
      activeCount: activeLoans.length,
      closedCount: closedLoans.length,
      byType,
      prevMonthEmi,
      emiDelta,
      emiDeltaPct,
      repaidPct,
    };
  }, [loans]);

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Reimbursements & Employee Loans"
        description="Inspect tax-exempt receipt claims against policy caps and track monthly loan EMI recoveries synced directly into Payroll Runs."
        badge={
          <Link
            href="/hr/payroll/ewa"
            className="inline-flex items-center gap-1.5 rounded-md border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary transition-colors hover:bg-primary/15"
          >
            <i className="ph ph-hand-coins text-xs" />
            <span>Salary Advances (EWA)</span>
            <i className="ph ph-arrow-up-right text-[11px]" />
          </Link>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setClaimModalOpen(true)}
            >
              <i className="ph ph-receipt text-sm" />
              <span>Add Reimbursement</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="primary"
              onClick={() => setLoanModalOpen(true)}
            >
              <i className="ph ph-plus text-sm" />
              <span>Issue Loan / Advance</span>
            </Button>
          </div>
        }
      />

      <PayRunStageBar
        activeStage="inputs"
        periodLabel={activeTab === "reimbursements" ? "02c Reimbursements" : "02e Loans & Deductions"}
        statusText={
          activeTab === "reimbursements"
            ? `${reimbKpis.toReviewCnt} to review · ${reimbKpis.approvedCnt} approved for run`
            : `${loanAnalytics.activeCount} active loans · ${formatCompactCurrency(loanAnalytics.monthlyEmiTotal, currencyCode)}/mo EMI`
        }
      />

      {/* Tab Switcher + Search Strip */}
      <div className="flex flex-col gap-3 rounded-xl border border-border/80 bg-card p-3 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab("reimbursements")}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors sm:text-sm ${
              activeTab === "reimbursements"
                ? "bg-primary text-primary-foreground shadow-2xs"
                : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
            }`}
          >
            <i className="ph ph-receipt text-base" />
            <span>Reimbursements ({claims.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("loans")}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors sm:text-sm ${
              activeTab === "loans"
                ? "bg-primary text-primary-foreground shadow-2xs"
                : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
            }`}
          >
            <i className="ph ph-bank text-base" />
            <span>Loans &amp; Deductions ({loans.length})</span>
          </button>
          <Link
            href="/hr/payroll/ewa"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border/70 bg-muted/35 px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary"
          >
            <i className="ph ph-lightning text-sm" />
            <span>Salary Advances (EWA)</span>
            <i className="ph ph-arrow-right text-xs" />
          </Link>
        </div>

        <div className="relative w-full sm:w-64">
          <i className="ph ph-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              activeTab === "reimbursements"
                ? "Search employee, merchant, claim..."
                : "Search employee, dept, loan type..."
            }
            className="h-9 w-full pl-9 text-xs"
          />
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* TAB 1: 02c REIMBURSEMENTS (MASTER-DETAIL RECEIPT REVIEW QUEUE)      */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      {activeTab === "reimbursements" ? (
        <div className="space-y-5">
          {/* 3 Paydesk Reimbursements KPIs */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <PaydeskKpiTile
              label="To Review"
              icon="ph-duotone ph-hourglass-medium"
              value={formatCurrency(reimbKpis.toReviewAmt, currencyCode)}
              delta={{
                value: `${reimbKpis.toReviewCnt} claim${reimbKpis.toReviewCnt === 1 ? "" : "s"}`,
                tone: reimbKpis.toReviewCnt > 0 ? "warning" : "success",
              }}
              benchmark="Awaiting receipt & policy approval"
              active={claimFilter === "review"}
              onClick={() => setClaimFilter((f) => (f === "review" ? "all" : "review"))}
              isLoading={claimsLoading}
            />
            <PaydeskKpiTile
              label="Approved"
              icon="ph-duotone ph-check-circle"
              value={formatCurrency(reimbKpis.approvedAmt, currencyCode)}
              delta={{
                value: `${reimbKpis.approvedCnt} queued`,
                tone: "info",
              }}
              benchmark="Scheduled for next regular pay run"
              active={claimFilter === "approved"}
              onClick={() => setClaimFilter((f) => (f === "approved" ? "all" : "approved"))}
              isLoading={claimsLoading}
            />
            <PaydeskKpiTile
              label="Paid This Year"
              icon="ph-duotone ph-wallet"
              value={formatCurrency(reimbKpis.paidYtdAmt, currencyCode)}
              delta={{
                value: `${reimbKpis.paidYtdCnt} settled`,
                tone: "success",
              }}
              benchmark="Disbursed via monthly payroll additions"
              active={claimFilter === "paid"}
              onClick={() => setClaimFilter((f) => (f === "paid" ? "all" : "paid"))}
              isLoading={claimsLoading}
            />
          </div>

          {/* 2-Column Master-Detail Queue */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Left: Clickable Claim Queue */}
            <Card className="overflow-hidden border border-border/80 bg-card shadow-xs lg:col-span-5">
              <PaydeskCardHeader
                title="Receipt Review Queue"
                subtitle="Select a claim to inspect OCR metadata and policy cap usage"
                icon="ph-duotone ph-tray"
                action={
                  <div className="inline-flex items-center rounded-lg border border-border/70 bg-muted/40 p-0.5 text-[11px]">
                    {(
                      [
                        ["all", "All"],
                        ["review", "Review"],
                        ["approved", "Approved"],
                        ["paid", "Paid"],
                      ] as const
                    ).map(([k, lbl]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setClaimFilter(k)}
                        className={`rounded-md px-2 py-1 font-medium transition-colors ${
                          claimFilter === k
                            ? "bg-background text-foreground shadow-2xs"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                }
              />

              {claimsLoading ? (
                <div className="p-8 text-center text-xs text-muted-foreground">
                  Loading reimbursement claims...
                </div>
              ) : filteredClaims.length === 0 ? (
                <div className="p-4">
                  <EmptyState
                    compact
                    illustration="receipts"
                    appearance="filled"
                    accent="primary"
                    backdrop="floor"
                    title="No reimbursement claims in this view"
                    description="Add a payroll reimbursement or switch filters to review submitted employee receipts."
                    actionLabel="Add Reimbursement"
                    onAction={() => setClaimModalOpen(true)}
                  />
                </div>
              ) : (
                <div className="max-h-[540px] divide-y divide-border/60 overflow-y-auto">
                  {filteredClaims.map((claim: any) => {
                    const isSelected = selectedClaim?.id === claim.id;
                    const policy = inferClaimPolicy(claim);
                    const bucket = classifyClaimBucket(claim.status);
                    const empName = claim.employee
                      ? `${claim.employee.firstName || ""} ${claim.employee.lastName || ""}`.trim()
                      : "Employee";
                    const dotStatus =
                      bucket === "paid"
                        ? "ready"
                        : bucket === "approved"
                          ? "ready"
                          : bucket === "rejected"
                            ? "missing"
                            : "warning";

                    return (
                      <button
                        key={claim.id}
                        type="button"
                        onClick={() => setSelectedClaimId(claim.id)}
                        className={`flex w-full items-start justify-between gap-3 px-4 py-3.5 text-left transition-colors ${
                          isSelected
                            ? "border-l-[3px] border-l-primary bg-primary/[0.06] dark:bg-primary/10"
                            : "hover:bg-muted/40"
                        }`}
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2">
                            <PaydeskStatusDot status={dotStatus} ring={false} />
                            <span className="truncate text-xs font-semibold text-foreground sm:text-[13px]">
                              {empName}
                            </span>
                          </div>
                          <div className="truncate text-xs font-medium text-foreground/90">
                            {claim.title}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                            <Badge variant="outline" className="px-1.5 py-0 text-[10px]">
                              {policy.categoryName}
                            </Badge>
                            <span>·</span>
                            <span className="tabular-nums">
                              {claim.expenseDate
                                ? new Date(claim.expenseDate).toISOString().slice(0, 10)
                                : "—"}
                            </span>
                          </div>
                        </div>

                        <div className="flex shrink-0 flex-col items-end gap-1">
                          <span className="text-sm font-bold text-foreground tabular-nums">
                            {formatCurrency(Number(claim.amount || 0), currencyCode)}
                          </span>
                          <Badge
                            variant={
                              bucket === "paid"
                                ? "success"
                                : bucket === "approved"
                                  ? "info"
                                  : bucket === "rejected"
                                    ? "destructive"
                                    : "warning"
                            }
                            className="capitalize text-[10px]"
                          >
                            {String(claim.status || "pending").replace(/_/g, " ")}
                          </Badge>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </Card>

            {/* Right: Receipt & Policy Inspector */}
            <Card className="overflow-hidden border border-border/80 bg-card shadow-xs lg:col-span-7">
              {!selectedClaim || !selectedClaimInspector ? (
                <div className="p-6">
                  <EmptyState
                    illustration="expenses"
                    appearance="filled"
                    accent="primary"
                    backdrop="floor"
                    title="Select a reimbursement claim to inspect"
                    description="Click any claim from the queue to inspect OCR receipt metadata, policy cap utilization, tax-exempt status, and approve for payroll."
                    actionLabel="Add Reimbursement"
                    onAction={() => setClaimModalOpen(true)}
                  />
                </div>
              ) : (
                <>
                  <PaydeskCardHeader
                    title="Receipt & Policy Inspector"
                    subtitle={`${selectedClaim.claimCode || "CLM"} · Submitted by ${
                      selectedClaim.employee
                        ? `${selectedClaim.employee.firstName || ""} ${selectedClaim.employee.lastName || ""}`.trim()
                        : "Employee"
                    }`}
                    icon="ph-duotone ph-scan"
                    badge={
                      selectedClaimInspector.policy.taxExempt ? (
                        <Badge variant="success" className="gap-1 text-[10px]">
                          <i className="ph ph-shield-check text-xs" />
                          <span>Tax-exempt</span>
                        </Badge>
                      ) : (
                        <Badge variant="warning" className="text-[10px]">
                          Taxable Perquisite
                        </Badge>
                      )
                    }
                    action={
                      selectedClaim.employeeId ? (
                        <Button asChild size="xs" variant="outline">
                          <Link href={`/hr/employees/${selectedClaim.employeeId}`}>
                            <span>Employee Profile</span>
                            <i className="ph ph-arrow-up-right text-xs" />
                          </Link>
                        </Button>
                      ) : undefined
                    }
                  />

                  <CardContent className="space-y-5 p-4 sm:p-5">
                    {/* Receipt Preview Banner & Attachment Status (no fabricated OCR when receiptUrl is missing) */}
                    <div className="rounded-xl border border-border/75 bg-muted/25 p-4">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                            <i className="ph-duotone ph-file-magnifying-glass text-base" />
                          </span>
                          <div>
                            <div className="text-xs font-bold text-foreground flex items-center gap-2">
                              <span>{selectedClaim.receiptUrl ? "Attached Receipt Document" : "Receipt Attachment"}</span>
                              {selectedClaim.receiptUrl ? (
                                <Badge variant="success" className="text-[10px]">
                                  Receipt Attached
                                </Badge>
                              ) : (
                                <Badge variant="warning" className="text-[10px]">
                                  No Receipt Attached
                                </Badge>
                              )}
                            </div>
                            <div className="text-[11px] text-muted-foreground mt-0.5">
                              {selectedClaim.receiptUrl ? (
                                selectedClaimInspector.policy.ocrConfidence !== null ? (
                                  `OCR extraction confidence ${selectedClaimInspector.policy.ocrConfidence}% · Verified against receipt policy`
                                ) : (
                                  <a
                                    href={selectedClaim.receiptUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-primary font-medium hover:underline"
                                  >
                                    Open uploaded receipt file ↗
                                  </a>
                                )
                              ) : (
                                "Employee submitted this claim without an uploaded receipt attachment."
                              )}
                            </div>
                          </div>
                        </div>
                        <span className="text-xl font-black text-foreground tabular-nums">
                          {formatCurrency(selectedClaimInspector.amount, currencyCode)}
                        </span>
                      </div>

                      <div className="overflow-hidden rounded-lg border border-border/70 bg-card">
                        <PaydeskDetailRow
                          label="Merchant / Vendor"
                          value={selectedClaim.merchant || selectedClaim.title}
                        />
                        <PaydeskDetailRow
                          label="Expense Date"
                          value={
                            selectedClaim.expenseDate
                              ? new Date(selectedClaim.expenseDate).toISOString().slice(0, 10)
                              : "—"
                          }
                        />
                        <PaydeskDetailRow
                          label="Claim Reference"
                          value={
                            <span className="font-mono text-xs">
                              {selectedClaim.claimCode || selectedClaim.id.slice(0, 10).toUpperCase()}
                            </span>
                          }
                        />
                        <PaydeskDetailRow
                          label="Category"
                          chip={
                            <Badge variant="soft" className="text-[10px]">
                              {selectedClaimInspector.policy.categoryName}
                            </Badge>
                          }
                        />
                        <PaydeskDetailRow
                          label="Payout Cycle"
                          subtitle="Auto-synced with monthly payroll run additions"
                          value={
                            selectedClaimInspector.bucket === "paid"
                              ? "Settled in Payroll"
                              : "Next Regular Payroll Run"
                          }
                          bordered={Boolean(selectedClaim.description)}
                        />
                        {selectedClaim.description && (
                          <PaydeskDetailRow
                            label="Employee Note"
                            value={
                              <span className="max-w-xs truncate text-xs font-normal text-muted-foreground">
                                {selectedClaim.description}
                              </span>
                            }
                            bordered={false}
                          />
                        )}
                      </div>
                    </div>

                    {/* Policy Cap Check & Monthly Allowance Usage */}
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="rounded-xl border border-border/75 bg-card p-3.5">
                        <HatchedBar
                          percent={selectedClaimInspector.policyPct}
                          tone={
                            selectedClaimInspector.overCap
                              ? "danger"
                              : selectedClaimInspector.policyPct >= 80
                                ? "amber"
                                : "success"
                          }
                          height="md"
                          label="Policy Cap Check"
                          valueText={`${formatCurrency(selectedClaimInspector.amount, currencyCode)} / ${formatCurrency(selectedClaimInspector.policy.policyCap, currencyCode)}`}
                          sublabel={
                            selectedClaimInspector.overCap
                              ? `Exceeds per-claim cap by ${formatCurrency(selectedClaimInspector.amount - selectedClaimInspector.policy.policyCap, currencyCode)}`
                              : `${selectedClaimInspector.rawPolicyPct}% of single-claim policy limit`
                          }
                        />
                      </div>

                      <div className="rounded-xl border border-border/75 bg-card p-3.5">
                        <HatchedBar
                          percent={selectedClaimInspector.monthlyPct}
                          tone={
                            selectedClaimInspector.monthlyPct >= 95
                              ? "danger"
                              : selectedClaimInspector.monthlyPct >= 75
                                ? "amber"
                                : "primary"
                          }
                          height="md"
                          label="Monthly Allowance Usage"
                          valueText={`${formatCurrency(selectedClaimInspector.monthlyUsage, currencyCode)} / ${formatCurrency(selectedClaimInspector.policy.monthlyCap, currencyCode)}`}
                          sublabel="Cumulative employee claims in expense month"
                        />
                      </div>
                    </div>

                    {selectedClaimInspector.overCap && (
                      <ExplainabilityStrip
                        tone="warning"
                        compact
                        title="Claim exceeds category policy cap"
                        description="Verify manager override or split the taxable excess before attaching this claim to the payroll run."
                      />
                    )}

                    {/* Action Buttons */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-4">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={deleteClaimMutation.isPending}
                        onClick={() => deleteClaimMutation.mutate(selectedClaim.id)}
                        className="text-rose-600 hover:bg-rose-500/10 hover:text-rose-700"
                      >
                        <i className="ph ph-trash text-sm" />
                        <span>Delete</span>
                      </Button>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={updateClaimMutation.isPending}
                          onClick={() =>
                            updateClaimMutation.mutate({ id: selectedClaim.id, status: "rejected" })
                          }
                        >
                          <i className="ph ph-x-circle text-sm text-rose-600" />
                          <span>Reject</span>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="soft"
                          disabled={updateClaimMutation.isPending}
                          onClick={() =>
                            updateClaimMutation.mutate({
                              id: selectedClaim.id,
                              status: "finance_approved",
                            })
                          }
                        >
                          <i className="ph ph-check-circle text-sm" />
                          <span>Approve</span>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="primary"
                          disabled={updateClaimMutation.isPending}
                          onClick={() =>
                            updateClaimMutation.mutate({ id: selectedClaim.id, status: "paid" })
                          }
                        >
                          <i className="ph ph-paper-plane-tilt text-sm" />
                          <span>Attach to Run / Mark Paid</span>
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </>
              )}
            </Card>
          </div>
        </div>
      ) : (
        /* ═══════════════════════════════════════════════════════════════════ */
        /* TAB 2: 02e LOANS & DEDUCTIONS                                      */
        /* ═══════════════════════════════════════════════════════════════════ */
        <div className="space-y-5">
          {/* 3 Loans KPI Tiles */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <PaydeskKpiTile
              label="Total Loan Outstanding"
              icon="ph-duotone ph-credit-card"
              value={formatCurrency(loanAnalytics.totalOutstanding, currencyCode)}
              delta={{
                value: `${loanAnalytics.repaidPct}% repaid`,
                tone: "success",
              }}
              benchmark={`${loans.length} loan record${loans.length === 1 ? "" : "s"} (${loanAnalytics.activeCount} active)`}
              progress={{
                percent: loanAnalytics.repaidPct,
                tone: "primary",
              }}
              isLoading={loansLoading}
            />
            <PaydeskKpiTile
              label="Monthly EMI Deductions"
              icon="ph-duotone ph-trend-down"
              value={formatCurrency(loanAnalytics.monthlyEmiTotal, currencyCode)}
              delta={{
                value:
                  loanAnalytics.emiDeltaPct > 0
                    ? `+${loanAnalytics.emiDeltaPct}%`
                    : loanAnalytics.emiDeltaPct < 0
                      ? `\u2212${Math.abs(loanAnalytics.emiDeltaPct)}%`
                      : "0%",
                tone: loanAnalytics.emiDeltaPct > 0 ? "warning" : "success",
              }}
              benchmark="Auto-deducted in monthly Payroll Runs"
              isLoading={loansLoading}
            />
            <PaydeskKpiTile
              label="Earned Wage Advances"
              icon="ph-duotone ph-hand-coins"
              value="Manage EWA"
              delta={{ value: "02d", tone: "info" }}
              benchmark="View short-term salary advances & schedules"
              href="/hr/payroll/ewa"
            />
          </div>

          {/* 2-Column Table + Right Analytics */}
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            {/* Left: Full Searchable Loans Table */}
            <Card className="overflow-hidden border border-border/80 bg-card shadow-xs xl:col-span-8">
              <PaydeskCardHeader
                title="Active Loans & Recurring Deductions"
                subtitle="Click any employee to open their payroll profile or toggle loan closure"
                icon="ph-duotone ph-bank"
                badge={{ label: `${filteredLoans.length} loans`, variant: "soft" }}
                action={
                  <Button asChild size="xs" variant="soft">
                    <Link href="/hr/payroll/ewa">
                      <span>Salary Advances (EWA)</span>
                      <i className="ph ph-arrow-right text-xs" />
                    </Link>
                  </Button>
                }
              />

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border/80">
                      <th className="bg-muted/50 p-3 text-[11px] uppercase tracking-wider text-muted-foreground">
                        Employee
                      </th>
                      <th className="bg-muted/50 p-3 text-[11px] uppercase tracking-wider text-muted-foreground">
                        Type
                      </th>
                      <th className="bg-muted/50 p-3 text-right text-[11px] uppercase tracking-wider text-muted-foreground">
                        Balance
                      </th>
                      <th className="bg-muted/50 p-3 text-[11px] uppercase tracking-wider text-muted-foreground">
                        Dept
                      </th>
                      <th className="bg-muted/50 p-3 text-right text-[11px] uppercase tracking-wider text-muted-foreground">
                        Monthly EMI
                      </th>
                      <th className="min-w-[155px] bg-muted/50 p-3 text-[11px] uppercase tracking-wider text-muted-foreground">
                        Progress
                      </th>
                      <th className="bg-muted/50 p-3 text-right text-[11px] uppercase tracking-wider text-muted-foreground">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {loansLoading ? (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-xs text-muted-foreground">
                          Loading employee loans...
                        </td>
                      </tr>
                    ) : filteredLoans.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-4">
                          <EmptyState
                            compact
                            illustration="wallet"
                            appearance="filled"
                            accent="primary"
                            backdrop="floor"
                            title="No employee loans recorded yet"
                            description="Issue a staff loan or salary advance to generate automated monthly payroll EMI schedules."
                            actionLabel="Issue Loan / Advance"
                            onAction={() => setLoanModalOpen(true)}
                            className="my-0 border-0 bg-transparent"
                          />
                        </td>
                      </tr>
                    ) : (
                      filteredLoans.map((loan: any) => {
                        const prog = computeLoanProgress(loan);
                        const empName = loan.employee
                          ? `${loan.employee.firstName || ""} ${loan.employee.lastName || ""}`.trim()
                          : "Employee";
                        const deptName = loan.employee?.department?.name || "General";
                        const isClosed = loan.status === "closed";

                        return (
                          <tr key={loan.id} className="transition-colors hover:bg-muted/40">
                            <td className="p-3">
                              {loan.employeeId || loan.employee?.id ? (
                                <Link
                                  href={`/hr/employees/${loan.employeeId || loan.employee?.id}`}
                                  className="font-semibold text-foreground hover:text-primary hover:underline"
                                >
                                  {empName}
                                </Link>
                              ) : (
                                <span className="font-semibold text-foreground">{empName}</span>
                              )}
                              <div className="text-[11px] text-muted-foreground">
                                {loan.employee?.employeeCode || "Active Loan"} ·{" "}
                                <span className="capitalize">{loan.status || "active"}</span>
                              </div>
                            </td>
                            <td className="p-3">
                              <Badge variant="outline" className="capitalize text-[11px]">
                                {String(loan.loanType || "personal").replace(/_/g, " ")}
                              </Badge>
                            </td>
                            <td className="p-3 text-right font-semibold tabular-nums text-foreground">
                              {formatCurrency(prog.outstanding, currencyCode)}
                            </td>
                            <td className="p-3 text-xs text-muted-foreground">{deptName}</td>
                            <td className="p-3 text-right font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                              {formatCurrency(prog.emi, currencyCode)}
                            </td>
                            <td className="p-3">
                              <div className="flex items-center gap-2">
                                <div className="min-w-[84px] flex-1">
                                  <HatchedBar
                                    percent={prog.pct}
                                    tone={isClosed ? "success" : "primary"}
                                    height="xs"
                                    ariaLabel={`${empName} repayment progress`}
                                  />
                                </div>
                                <Badge
                                  variant={isClosed ? "success" : "soft"}
                                  className="shrink-0 px-1.5 py-0 text-[10px] tabular-nums"
                                >
                                  {prog.paidCount}/{prog.totalCount}
                                </Badge>
                              </div>
                            </td>
                            <td className="p-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  title={isClosed ? "Reopen Loan" : "Mark Closed"}
                                  onClick={() =>
                                    toggleLoanStatusMutation.mutate({
                                      id: loan.id,
                                      status: isClosed ? "active" : "closed",
                                    })
                                  }
                                  className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-emerald-500/10 hover:text-emerald-600"
                                >
                                  <i className="ph ph-check-circle text-base" />
                                </button>
                                <button
                                  type="button"
                                  title="Delete Loan"
                                  onClick={() => deleteLoanMutation.mutate(loan.id)}
                                  className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-rose-500/10 hover:text-rose-600"
                                >
                                  <i className="ph ph-trash text-base" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </Card>

            {/* Right: By Type Breakdown + Against Previous Month */}
            <div className="space-y-5 xl:col-span-4">
              {/* By Type Breakdown */}
              <Card className="overflow-hidden border border-border/80 bg-card shadow-xs">
                <PaydeskCardHeader
                  title="By Type"
                  subtitle="Outstanding balance grouped by loan category"
                  icon="ph-duotone ph-chart-pie-slice"
                />
                <CardContent className="space-y-3.5 p-4 sm:p-5">
                  {loanAnalytics.byType.length === 0 ? (
                    <EmptyState
                      compact
                      illustration="charts"
                      appearance="filled"
                      accent="primary"
                      backdrop="floor"
                      title="No loan breakdown yet"
                      description="Issued employee loans will automatically summarize by type here."
                      className="min-h-[170px]"
                    />
                  ) : (
                    loanAnalytics.byType.map((grp, idx) => {
                      const pct =
                        loanAnalytics.totalOutstanding > 0
                          ? Math.round((grp.outstanding / loanAnalytics.totalOutstanding) * 100)
                          : 0;
                      const tones: HatchedBarTone[] = ["primary", "success", "amber", "neutral"];
                      return (
                        <HatchedBar
                          key={grp.key}
                          percent={Math.max(4, pct)}
                          tone={tones[idx % tones.length]}
                          height="sm"
                          label={`${grp.label} (${grp.count})`}
                          valueText={formatCompactCurrency(grp.outstanding, currencyCode)}
                          sublabel={`Monthly EMI ${formatCurrency(grp.emi, currencyCode)}`}
                        />
                      );
                    })
                  )}
                </CardContent>
              </Card>

              {/* Against Previous Month Comparison */}
              <Card className="overflow-hidden border border-border/80 bg-card shadow-xs">
                <PaydeskCardHeader
                  title="Against Previous Month"
                  subtitle="Recurring EMI payroll deduction run-rate comparison"
                  icon="ph-duotone ph-arrows-left-right"
                  badge={{
                    label:
                      loanAnalytics.emiDelta >= 0
                        ? `+${formatCompactCurrency(loanAnalytics.emiDelta, currencyCode)}`
                        : formatCompactCurrency(loanAnalytics.emiDelta, currencyCode),
                    variant: loanAnalytics.emiDelta > 0 ? "warning" : "success",
                  }}
                />
                <div>
                  <PaydeskDetailRow
                    label="Current Month EMI Recovery"
                    subtitle={`${loanAnalytics.activeCount} active loan schedule(s)`}
                    value={formatCurrency(loanAnalytics.monthlyEmiTotal, currencyCode)}
                    status="ready"
                  />
                  <PaydeskDetailRow
                    label="Previous Month Baseline"
                    subtitle={`${loanAnalytics.closedCount} recently closed loan(s)`}
                    value={formatCurrency(loanAnalytics.prevMonthEmi, currencyCode)}
                  />
                  <PaydeskDetailRow
                    label="Net MoM EMI Variance"
                    emphasis
                    value={
                      <span
                        className={
                          loanAnalytics.emiDelta > 0
                            ? "text-amber-600 dark:text-amber-400"
                            : "text-emerald-600 dark:text-emerald-400"
                        }
                      >
                        {formatCurrency(loanAnalytics.emiDelta, currencyCode, { signed: true })} (
                        {loanAnalytics.emiDeltaPct > 0 ? "+" : ""}
                        {loanAnalytics.emiDeltaPct}%)
                      </span>
                    }
                    bordered={false}
                  />
                </div>
                <div className="border-t border-border/60 p-4">
                  <ExplainabilityStrip
                    tone="info"
                    compact
                    title="Auto-recovered in pay runs"
                    description="Active EMIs deduct automatically from net pay during payroll execution without duplicate variable inputs."
                    action={{
                      label: "Variable Inputs",
                      href: "/hr/payroll/variable-inputs",
                    }}
                  />
                </div>
              </Card>
            </div>
          </div>
        </div>
      )}

      {/* Add Loan Modal */}
      <Dialog open={loanModalOpen} onOpenChange={setLoanModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Issue Employee Loan / Advance</DialogTitle>
            <DialogDescription>
              EMI deductions will automatically sync into monthly Payroll Runs.
            </DialogDescription>
          </DialogHeader>
          <form
            id="loan-form"
            onSubmit={(e) => {
              e.preventDefault();
              createLoanMutation.mutate();
            }}
            className="space-y-3.5 py-1"
          >
            <div className="space-y-1.5">
              <Label>Employee *</Label>
              <select
                value={loanForm.employeeId}
                onChange={(e) => setLoanForm({ ...loanForm, employeeId: e.target.value })}
                required
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground"
              >
                <option value="">Select Employee</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {`${e.firstName || ""} ${e.lastName || ""}`.trim() || e.email}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Loan Type *</Label>
                <select
                  value={loanForm.loanType}
                  onChange={(e) => setLoanForm({ ...loanForm, loanType: e.target.value })}
                  className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground"
                >
                  <option value="personal">Personal Loan</option>
                  <option value="salary_advance">Salary Advance</option>
                  <option value="medical">Medical Emergency</option>
                  <option value="housing">Housing / Relocation</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Principal ({currencyCode}) *</Label>
                <Input
                  type="number"
                  min="1"
                  value={loanForm.principal}
                  onChange={(e) => setLoanForm({ ...loanForm, principal: e.target.value })}
                  placeholder="50000"
                  required
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <div className="space-y-1.5">
                <Label>Interest (%)</Label>
                <Input
                  type="number"
                  step="0.1"
                  min="0"
                  value={loanForm.interestRate}
                  onChange={(e) => setLoanForm({ ...loanForm, interestRate: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Tenure (Mos) *</Label>
                <Input
                  type="number"
                  min="1"
                  value={loanForm.tenureMonths}
                  onChange={(e) => setLoanForm({ ...loanForm, tenureMonths: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Start Month *</Label>
                <Input
                  type="month"
                  value={loanForm.deductionStartMonth}
                  onChange={(e) => setLoanForm({ ...loanForm, deductionStartMonth: e.target.value })}
                  required
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Reason</Label>
              <Textarea
                rows={2}
                value={loanForm.reason}
                onChange={(e) => setLoanForm({ ...loanForm, reason: e.target.value })}
                placeholder="Reason for advance or loan..."
              />
            </div>
          </form>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => setLoanModalOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="loan-form"
              variant="primary"
              disabled={createLoanMutation.isPending}
            >
              {createLoanMutation.isPending ? "Saving..." : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add Reimbursement Modal */}
      <Dialog open={claimModalOpen} onOpenChange={setClaimModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add Payroll Reimbursement</DialogTitle>
            <DialogDescription>
              Approved reimbursements are added automatically during Payroll Runs.
            </DialogDescription>
          </DialogHeader>
          <form
            id="claim-form"
            onSubmit={(e) => {
              e.preventDefault();
              createClaimMutation.mutate();
            }}
            className="space-y-3.5 py-1"
          >
            <div className="space-y-1.5">
              <Label>Employee *</Label>
              <select
                value={claimForm.employeeId}
                onChange={(e) => setClaimForm({ ...claimForm, employeeId: e.target.value })}
                required
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground"
              >
                <option value="">Select Employee</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {`${e.firstName || ""} ${e.lastName || ""}`.trim() || e.email}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Claim Title *</Label>
              <Input
                value={claimForm.title}
                onChange={(e) => setClaimForm({ ...claimForm, title: e.target.value })}
                placeholder="e.g., Internet & Mobile Allowance"
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Amount ({currencyCode}) *</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="1"
                  value={claimForm.amount}
                  onChange={(e) => setClaimForm({ ...claimForm, amount: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Expense Date *</Label>
                <DatePickerInput
                  value={claimForm.expenseDate}
                  onChange={(e) => setClaimForm({ ...claimForm, expenseDate: e.target.value })}
                  required
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Notes</Label>
              <Textarea
                rows={2}
                value={claimForm.description}
                onChange={(e) => setClaimForm({ ...claimForm, description: e.target.value })}
              />
            </div>
          </form>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => setClaimModalOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="claim-form"
              variant="primary"
              disabled={createClaimMutation.isPending}
            >
              {createClaimMutation.isPending ? "Saving..." : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
