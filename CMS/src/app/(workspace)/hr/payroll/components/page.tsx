"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { paydeskApi } from "@/lib/paydesk-api";
import { useWorkspaceSettings } from "@/src/context/workspace-settings-context";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/system-states";
import {
  PaydeskKpiTile,
  PaydeskCardHeader,
  PaydeskDetailRow,
  ExplainabilityStrip,
  formatCurrency,
  getCurrencyMeta,
} from "@/components/payroll-ui";
import { toast } from "sonner";

interface SalaryComponentItem {
  id: string;
  name: string;
  code: string;
  description?: string | null;
  type: "earning" | "deduction" | string;
  calculationType:
    | "fixed"
    | "percentage_of_basic"
    | "percentage_of_ctc"
    | "percentage_of_gross"
    | "formula"
    | string;
  defaultValue: number;
  formulaString?: string | null;
  formula?: string | null;
  glAccountCode?: string | null;
  sortOrder?: number | null;
  isTaxable?: boolean;
  isStatutory?: boolean;
  includeInPf?: boolean;
  includeInEsi?: boolean;
  isActive: boolean;
  status?: string;
}

const CALC_LABELS: Record<string, string> = {
  fixed: "Fixed amount",
  percentage_of_basic: "Of Basic salary",
  percentage: "Of Basic salary",
  percentage_of_ctc: "Of Monthly CTC",
  percentage_of_gross: "Of Gross salary",
  formula: "Custom formula",
};

const OT_MULTIPLIER_REFERENCE = [
  {
    tier: "Weekday Overtime",
    multiplier: "1.5×",
    formula: "(BASIC / 173) * OT_HOURS * 1.5",
    notes: "Standard excess hours beyond regular shift",
  },
  {
    tier: "Rest Day / Night Excess",
    multiplier: "2×",
    formula: "(BASIC / 173) * OT_HOURS * 2",
    notes: "Statutory Factories / Shops Act double wage",
  },
  {
    tier: "Public Holiday Duty",
    multiplier: "3×",
    formula: "(BASIC / 173) * OT_HOURS * 3",
    notes: "National / gazetted holiday scheduled duty",
  },
  {
    tier: "Holiday Night Emergency",
    multiplier: "4×",
    formula: "(BASIC / 173) * OT_HOURS * 4",
    notes: "Peak call-out / statutory maximum tier",
  },
];

const FORMULA_TOKENS = [
  { token: "BASIC", hint: "Monthly Basic" },
  { token: "GROSS", hint: "Monthly Gross" },
  { token: "CTC", hint: "Monthly CTC" },
  { token: "HOURLY_RATE", hint: "BASIC / 173" },
  { token: "OT_HOURS", hint: "Overtime hrs" },
  { token: "SHIFT_DAYS", hint: "Worked shifts" },
  { token: "MIN(a, b)", hint: "Cap value" },
  { token: "MAX(a, b)", hint: "Floor value" },
];

function isPercentCalc(calc?: string): boolean {
  const v = String(calc || "").toLowerCase();
  return v.includes("percent") || v === "pct";
}

function isFormulaCalc(calc?: string): boolean {
  return String(calc || "").toLowerCase() === "formula";
}

/**
 * Safe recursive-descent arithmetic evaluator (zero eval/Function).
 * Supports +, -, *, /, parentheses, numeric literals, variables, and MIN/MAX functions.
 */
function evaluateFormulaSafely(
  expression: string,
  variables: Record<string, number>,
): { value: number | null; error: string | null } {
  const trimmed = expression.trim();
  if (!trimmed) return { value: 0, error: null };

  const tokens: Array<{ type: "num" | "id" | "op" | "lp" | "rp" | "comma"; val: string }> = [];
  let i = 0;
  while (i < trimmed.length) {
    const ch = trimmed[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = "";
      while (i < trimmed.length && /[0-9.]/.test(trimmed[i])) {
        numStr += trimmed[i++];
      }
      if (!Number.isFinite(Number(numStr))) {
        return { value: null, error: `Invalid number "${numStr}"` };
      }
      tokens.push({ type: "num", val: numStr });
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      let idStr = "";
      while (i < trimmed.length && /[A-Za-z0-9_]/.test(trimmed[i])) {
        idStr += trimmed[i++];
      }
      tokens.push({ type: "id", val: idStr.toUpperCase() });
      continue;
    }
    if (ch === "+" || ch === "-" || ch === "*" || ch === "/") {
      tokens.push({ type: "op", val: ch });
      i += 1;
      continue;
    }
    if (ch === "(") {
      tokens.push({ type: "lp", val: ch });
      i += 1;
      continue;
    }
    if (ch === ")") {
      tokens.push({ type: "rp", val: ch });
      i += 1;
      continue;
    }
    if (ch === ",") {
      tokens.push({ type: "comma", val: ch });
      i += 1;
      continue;
    }
    return { value: null, error: `Unexpected character "${ch}"` };
  }

  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  function parseExpr(): number {
    let left = parseTerm();
    while (peek()?.type === "op" && (peek()!.val === "+" || peek()!.val === "-")) {
      const op = consume().val;
      const right = parseTerm();
      left = op === "+" ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number {
    let left = parseFactor();
    while (peek()?.type === "op" && (peek()!.val === "*" || peek()!.val === "/")) {
      const op = consume().val;
      const right = parseFactor();
      if (op === "/") {
        left = right === 0 ? 0 : left / right;
      } else {
        left *= right;
      }
    }
    return left;
  }

  function parseFactor(): number {
    const t = peek();
    if (!t) throw new Error("Incomplete expression");
    if (t.type === "op" && (t.val === "+" || t.val === "-")) {
      consume();
      const val = parseFactor();
      return t.val === "-" ? -val : val;
    }
    if (t.type === "num") {
      consume();
      return Number(t.val);
    }
    if (t.type === "id") {
      consume();
      if (peek()?.type === "lp") {
        consume(); // (
        const args: number[] = [];
        if (peek()?.type !== "rp") {
          args.push(parseExpr());
          while (peek()?.type === "comma") {
            consume();
            args.push(parseExpr());
          }
        }
        if (peek()?.type !== "rp") throw new Error(`Missing closing ")" for ${t.val}()`);
        consume();
        if (t.val === "MIN") return args.length ? Math.min(...args) : 0;
        if (t.val === "MAX") return args.length ? Math.max(...args) : 0;
        if (t.val === "ROUND") return args.length ? Math.round(args[0]) : 0;
        throw new Error(`Unsupported function "${t.val}()"`);
      }
      if (t.val in variables) return variables[t.val];
      throw new Error(`Unknown variable "${t.val}"`);
    }
    if (t.type === "lp") {
      consume();
      const val = parseExpr();
      if (peek()?.type !== "rp") throw new Error('Missing closing ")"');
      consume();
      return val;
    }
    throw new Error(`Unexpected token "${t.val}"`);
  }

  try {
    const result = parseExpr();
    if (pos < tokens.length) {
      return { value: null, error: `Unexpected token "${tokens[pos].val}"` };
    }
    if (!Number.isFinite(result)) {
      return { value: null, error: "Formula resulted in non-finite number" };
    }
    return { value: Math.round(result * 100) / 100, error: null };
  } catch (err: any) {
    return { value: null, error: err?.message || "Invalid formula syntax" };
  }
}

const emptyForm = {
  name: "",
  code: "",
  description: "",
  type: "earning",
  calculationType: "fixed",
  defaultValue: "",
  formula: "",
  glAccountCode: "",
  isTaxable: true,
  isStatutory: false,
  includeInPf: false,
  includeInEsi: false,
  status: "active",
};

export default function HrPayrollComponentsPage() {
  const queryClient = useQueryClient();
  const { currency: workspaceCurrency } = useWorkspaceSettings();
  const currencyCode = String(workspaceCurrency?.defaultCurrency || "INR").toUpperCase();
  const currencyMeta = useMemo(() => getCurrencyMeta(currencyCode), [currencyCode]);

  const [editingItem, setEditingItem] = useState<SalaryComponentItem | null>(null);
  const [form, setForm] = useState(emptyForm);

  // Filters
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [calcFilter, setCalcFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  // Local optimistic order & GL map so reorder/GL feel instantaneous
  const [orderedIdsOverride, setOrderedIdsOverride] = useState<string[] | null>(null);
  const [glCodeOverrides, setGlCodeOverrides] = useState<Record<string, string>>({});

  // Live single-employee sanity-check inputs
  const [sampleBasic, setSampleBasic] = useState("40000");
  const [sampleGross, setSampleGross] = useState("80000");
  const [sampleCtc, setSampleCtc] = useState("92000");
  const [sampleOtHours, setSampleOtHours] = useState("8");
  const [sampleShiftDays, setSampleShiftDays] = useState("14");

  const [deleteTarget, setDeleteTarget] = useState<SalaryComponentItem | null>(null);

  const { data: rawComponents = [], isLoading } = useQuery<SalaryComponentItem[]>({
    queryKey: ["hr-payroll-components", appliedSearch, typeFilter, calcFilter, statusFilter],
    queryFn: async () => {
      const res = await api.get("/api/v1/hr/payroll/components", {
        params: {
          ...(appliedSearch ? { search: appliedSearch } : {}),
          ...(typeFilter !== "all" ? { type: typeFilter } : {}),
          ...(calcFilter !== "all" ? { calculationType: calcFilter } : {}),
          ...(statusFilter !== "all" ? { status: statusFilter } : {}),
        },
      });
      const payload = res?.data ?? res ?? {};
      const list: SalaryComponentItem[] = Array.isArray(payload.components)
        ? payload.components
        : Array.isArray(payload)
          ? payload
          : [];
      return [...list].sort((a, b) => {
        const ao = typeof a.sortOrder === "number" && a.sortOrder > 0 ? a.sortOrder : 9999;
        const bo = typeof b.sortOrder === "number" && b.sortOrder > 0 ? b.sortOrder : 9999;
        return ao - bo;
      });
    },
  });

  const components = useMemo(() => {
    const withGl = rawComponents.map((c) => ({
      ...c,
      glAccountCode: glCodeOverrides[c.id] !== undefined ? glCodeOverrides[c.id] : c.glAccountCode,
    }));
    if (!orderedIdsOverride) return withGl;
    const rank = new Map(orderedIdsOverride.map((id, idx) => [id, idx]));
    return [...withGl].sort((a, b) => {
      const ra = rank.has(a.id) ? rank.get(a.id)! : 9999;
      const rb = rank.has(b.id) ? rank.get(b.id)! : 9999;
      return ra - rb;
    });
  }, [rawComponents, orderedIdsOverride, glCodeOverrides]);

  const resetForm = () => {
    setEditingItem(null);
    setForm(emptyForm);
  };

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["hr-payroll-components"] });
    queryClient.invalidateQueries({ queryKey: ["hr-employee-salaries"] });
    queryClient.invalidateQueries({ queryKey: ["hr-payroll-run-detail"] });
  };

  const buildPayload = () => {
    const cleanFormula = form.formula.trim();
    const cleanGl = form.glAccountCode.trim();
    return {
      name: form.name.trim(),
      code: form.code.trim()
        ? form.code.trim().toUpperCase().replace(/[^A-Z0-9_]+/g, "_")
        : undefined,
      description: form.description.trim(),
      type: form.type,
      calculationType: form.calculationType,
      defaultValue: isFormulaCalc(form.calculationType) ? Number(form.defaultValue) || 0 : Number(form.defaultValue) || 0,
      formula: isFormulaCalc(form.calculationType) ? cleanFormula || null : null,
      formulaString: isFormulaCalc(form.calculationType) ? cleanFormula || null : null,
      glAccountCode: cleanGl || null,
      isTaxable: form.isTaxable,
      isStatutory: form.isStatutory,
      includeInPf: form.includeInPf,
      includeInEsi: form.includeInEsi,
      status: form.status,
    };
  };

  const syncGlAccountCode = async (id: string, glCode: string, sortOrder: number) => {
    const clean = glCode.trim();
    setGlCodeOverrides((prev) => ({ ...prev, [id]: clean }));
    try {
      await api.post("/payroll/suite/components/reorder", {
        order: [{ id, sortOrder, glAccountCode: clean || null }],
      });
    } catch {
      // Non-blocking secondary sync
    }
  };

  const createMutation = useMutation({
    mutationFn: () => api.post("/api/v1/hr/payroll/components", buildPayload()),
    onSuccess: async (res: any) => {
      const created = res?.data?.component ?? res?.component ?? res?.data ?? res;
      if (created?.id && form.glAccountCode.trim()) {
        await syncGlAccountCode(created.id, form.glAccountCode, components.length + 1);
      }
      toast.success("Salary component added successfully.");
      invalidate();
      resetForm();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to add component."),
  });

  const updateMutation = useMutation({
    mutationFn: () => api.put(`/api/v1/hr/payroll/components/${editingItem!.id}`, buildPayload()),
    onSuccess: async () => {
      if (editingItem) {
        const idx = components.findIndex((c) => c.id === editingItem.id);
        await syncGlAccountCode(editingItem.id, form.glAccountCode, idx >= 0 ? idx + 1 : 1);
      }
      toast.success("Salary component updated & synced to active employee salaries.");
      invalidate();
      resetForm();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to update component."),
  });

  const toggleStatusMutation = useMutation({
    mutationFn: (item: SalaryComponentItem) =>
      api.patch(`/api/v1/hr/payroll/components/${item.id}`, {
        isActive: !item.isActive,
      }),
    onSuccess: (_, item) => {
      toast.success(`${item.name} marked as ${item.isActive ? "Inactive" : "Active"}.`);
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to update status."),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/v1/hr/payroll/components/${id}`),
    onSuccess: () => {
      toast.success("Salary component deleted successfully.");
      if (editingItem?.id === deleteTarget?.id) resetForm();
      invalidate();
      setDeleteTarget(null);
    },
    onError: (err: any) => toast.error(err?.message || "Failed to delete component."),
  });

  const reorderMutation = useMutation({
    mutationFn: async (orderedIds: string[]) => {
      const res = await paydeskApi.reorderComponents(orderedIds);
      // Persist canonical sortOrder items as well so payslip sequence is preserved across reloads
      await api
        .post("/payroll/suite/components/reorder", {
          ids: orderedIds,
          order: orderedIds.map((id, idx) => ({ id, sortOrder: idx + 1 })),
        })
        .catch(() => undefined);
      return res;
    },
    onSuccess: () => {
      toast.success("Component display order updated.");
      queryClient.invalidateQueries({ queryKey: ["hr-payroll-components"] });
    },
    onError: (err: any) => {
      setOrderedIdsOverride(null);
      toast.error(err?.message || "Failed to reorder components.");
    },
  });

  const handleMove = (index: number, direction: -1 | 1) => {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= components.length) return;
    const ids = components.map((c) => c.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(nextIndex, 0, moved);
    setOrderedIdsOverride(ids);
    reorderMutation.mutate(ids);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error("Component Name is required.");
      return;
    }
    if (isFormulaCalc(form.calculationType)) {
      if (!form.formula.trim()) {
        toast.error("Formula expression is required when Calculation Basis is Custom Formula.");
        return;
      }
      if (sanityCheck.error) {
        toast.error(`Formula error: ${sanityCheck.error}`);
        return;
      }
    } else {
      const val = Number(form.defaultValue);
      if (!Number.isFinite(val) || val < 0) {
        toast.error("Amount / Percentage must be a non-negative number.");
        return;
      }
      if (isPercentCalc(form.calculationType) && val > 100) {
        toast.error("Percentage cannot exceed 100%.");
        return;
      }
    }
    if (editingItem) updateMutation.mutate();
    else createMutation.mutate();
  };

  const handleEdit = (item: SalaryComponentItem) => {
    setEditingItem(item);
    const normalizedCalc =
      item.calculationType === "percentage" ? "percentage_of_basic" : item.calculationType || "fixed";
    setForm({
      name: item.name || "",
      code: item.code || "",
      description: item.description || "",
      type: item.type?.toLowerCase() === "deduction" ? "deduction" : "earning",
      calculationType: normalizedCalc,
      defaultValue: String(item.defaultValue ?? 0),
      formula: item.formulaString || item.formula || "",
      glAccountCode: item.glAccountCode || "",
      isTaxable: item.isTaxable !== false,
      isStatutory: Boolean(item.isStatutory),
      includeInPf: Boolean(item.includeInPf),
      includeInEsi: Boolean(item.includeInEsi),
      status: item.isActive ? "active" : "inactive",
    });
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const insertFormulaToken = (token: string) => {
    setForm((prev) => ({
      ...prev,
      formula: prev.formula ? `${prev.formula.trim()} ${token}` : token,
    }));
  };

  // Single-employee live sanity-check preview calculation
  const sanityCheck = useMemo(() => {
    const basic = Math.max(0, Number(sampleBasic) || 0);
    const gross = Math.max(0, Number(sampleGross) || 0);
    const ctc = Math.max(0, Number(sampleCtc) || 0);
    const otHours = Math.max(0, Number(sampleOtHours) || 0);
    const shiftDays = Math.max(0, Number(sampleShiftDays) || 0);
    const hourlyRate = Math.round((basic / 173) * 100) / 100;
    const val = Math.max(0, Number(form.defaultValue) || 0);

    if (isFormulaCalc(form.calculationType)) {
      const evalRes = evaluateFormulaSafely(form.formula, {
        BASIC: basic,
        GROSS: gross,
        CTC: ctc,
        HOURLY_RATE: hourlyRate,
        OT_HOURS: otHours,
        SHIFT_DAYS: shiftDays,
        DEFAULT: val,
      });
      return {
        monthly: evalRes.value ?? 0,
        annual: (evalRes.value ?? 0) * 12,
        error: evalRes.error,
        basisSummary: form.formula.trim() || "Enter a formula expression above",
      };
    }

    if (form.calculationType === "percentage_of_basic") {
      const m = (basic * val) / 100;
      return {
        monthly: m,
        annual: m * 12,
        error: null,
        basisSummary: `${val}% of Basic (${formatCurrency(basic, currencyCode)})`,
      };
    }
    if (form.calculationType === "percentage_of_ctc") {
      const m = (ctc * val) / 100;
      return {
        monthly: m,
        annual: m * 12,
        error: null,
        basisSummary: `${val}% of Monthly CTC (${formatCurrency(ctc, currencyCode)})`,
      };
    }
    if (form.calculationType === "percentage_of_gross") {
      const m = (gross * val) / 100;
      return {
        monthly: m,
        annual: m * 12,
        error: null,
        basisSummary: `${val}% of Gross (${formatCurrency(gross, currencyCode)})`,
      };
    }
    return {
      monthly: val,
      annual: val * 12,
      error: null,
      basisSummary: "Fixed monthly component value",
    };
  }, [
    sampleBasic,
    sampleGross,
    sampleCtc,
    sampleOtHours,
    sampleShiftDays,
    form.calculationType,
    form.defaultValue,
    form.formula,
    currencyCode,
  ]);

  const earningsCount = components.filter((c) => c.type?.toLowerCase() !== "deduction").length;
  const deductionsCount = components.length - earningsCount;
  const activeCount = components.filter((c) => c.isActive).length;
  const formulaCount = components.filter((c) => isFormulaCalc(c.calculationType)).length;
  const glMappedCount = components.filter((c) => Boolean(c.glAccountCode?.trim())).length;

  const isSaving = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      {/* Header */}
      <PageHeader
        title="Salary Components"
        description="Define earnings, deductions, custom formulas, payslip sequence, and GL account codes driving every payroll run."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild size="sm" variant="soft" className="h-9 gap-1.5">
              <Link href="/hr/payroll/components/shift-rules">
                <i className="ph ph-moon-stars text-sm" />
                <span>Shift Allowance Rules</span>
                <i className="ph ph-arrow-right text-xs" />
              </Link>
            </Button>
          </div>
        }
      />

      {/* Top 4 KPI Tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <PaydeskKpiTile
          label="Total Components"
          value={components.length}
          icon="ph ph-sliders-horizontal"
          isLoading={isLoading}
          benchmark={`${earningsCount} earnings · ${deductionsCount} deductions`}
          progress={{
            segments: [
              { label: "Earnings", value: earningsCount, tone: "success" },
              { label: "Deductions", value: deductionsCount, tone: "danger" },
            ],
            showLegend: false,
          }}
        />
        <PaydeskKpiTile
          label="Active in Payroll"
          value={`${activeCount} / ${components.length}`}
          icon="ph ph-check-circle"
          isLoading={isLoading}
          progress={{
            percent: components.length > 0 ? Math.round((activeCount / components.length) * 100) : 0,
            tone: "primary",
          }}
        />
        <PaydeskKpiTile
          label="Formula-Driven"
          value={formulaCount}
          icon="ph ph-function"
          isLoading={isLoading}
          benchmark="Dynamic OT, shift & statutory rules"
          href="/hr/payroll/components/shift-rules"
        />
        <PaydeskKpiTile
          label="GL Account Mapped"
          value={`${glMappedCount} / ${components.length}`}
          icon="ph ph-book-bookmark"
          isLoading={isLoading}
          benchmark="Synced to General Ledger journal export"
          progress={{
            percent: components.length > 0 ? Math.round((glMappedCount / components.length) * 100) : 0,
            tone: glMappedCount === components.length && components.length > 0 ? "success" : "amber",
          }}
        />
      </div>

      {/* 2-Column Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Add / Edit Component + Live Single-Employee Sanity Check */}
        <div className="lg:col-span-5 space-y-4">
          <Card className="overflow-hidden">
            <PaydeskCardHeader
              title={editingItem ? "Edit Component" : "Add New Component"}
              subtitle={
                editingItem
                  ? "Changes sync automatically to active employee salary sheets."
                  : "Configure fixed, percentage, or formula-driven earnings & deductions."
              }
              icon="ph ph-plus-circle"
              badge={editingItem ? { label: editingItem.code || "Editing", variant: "soft" } : undefined}
            />

            <form
              onSubmit={handleSubmit}
              aria-label={editingItem ? "Edit salary component" : "Add new salary component"}
              className="p-4 sm:p-5 space-y-3.5"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="sm:col-span-2 space-y-1">
                  <Label htmlFor="comp-name">
                    Component Name <span className="text-rose-500">*</span>
                  </Label>
                  <Input
                    id="comp-name"
                    name="name"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g., HRA, Overtime Pay, Canteen"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="comp-code">Code</Label>
                  <Input
                    id="comp-code"
                    name="code"
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                    placeholder="AUTO"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    className="font-mono text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <Label htmlFor="comp-gl">GL Account Code</Label>
                  <Input
                    id="comp-gl"
                    name="glAccountCode"
                    value={form.glAccountCode}
                    onChange={(e) => setForm({ ...form, glAccountCode: e.target.value })}
                    placeholder="e.g., 6-1100"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    className="font-mono text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="comp-status">
                    Status <span className="text-rose-500">*</span>
                  </Label>
                  <select
                    id="comp-status"
                    name="status"
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="comp-desc">Description</Label>
                <Textarea
                  id="comp-desc"
                  name="description"
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Brief description of the component"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <Label htmlFor="comp-type">
                    Type <span className="text-rose-500">*</span>
                  </Label>
                  <select
                    id="comp-type"
                    name="type"
                    value={form.type}
                    onChange={(e) => setForm({ ...form, type: e.target.value })}
                    className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                  >
                    <option value="earning">Earning</option>
                    <option value="deduction">Deduction</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="comp-calc">
                    Calculation Basis <span className="text-rose-500">*</span>
                  </Label>
                  <select
                    id="comp-calc"
                    name="calculationType"
                    value={form.calculationType}
                    onChange={(e) => setForm({ ...form, calculationType: e.target.value })}
                    className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                  >
                    <option value="fixed">Fixed Monthly ({currencyCode})</option>
                    <option value="percentage_of_basic">% of Basic Salary</option>
                    <option value="percentage_of_ctc">% of Monthly CTC</option>
                    <option value="percentage_of_gross">% of Gross Salary</option>
                    <option value="formula">Custom Formula</option>
                  </select>
                </div>
              </div>

              {isFormulaCalc(form.calculationType) ? (
                <div className="space-y-3 rounded-xl border border-primary/25 bg-primary/[0.03] p-3">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <Label htmlFor="comp-formula">
                        Formula Expression <span className="text-rose-500">*</span>
                      </Label>
                      <span className="text-[11px] font-mono text-muted-foreground">
                        Safe arithmetic + MIN / MAX
                      </span>
                    </div>
                    <Textarea
                      id="comp-formula"
                      name="formula"
                      rows={2}
                      value={form.formula}
                      onChange={(e) => setForm({ ...form, formula: e.target.value })}
                      placeholder="e.g., (BASIC / 173) * OT_HOURS * 1.5"
                      autoCorrect="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      aria-invalid={Boolean(sanityCheck.error)}
                      className="font-mono text-xs"
                    />
                    {sanityCheck.error && (
                      <p role="alert" className="text-xs text-rose-600 font-medium">
                        {sanityCheck.error}
                      </p>
                    )}
                  </div>

                  {/* Variable Chips */}
                  <div className="flex flex-wrap gap-1.5">
                    {FORMULA_TOKENS.map((t) => (
                      <button
                        key={t.token}
                        type="button"
                        onClick={() => insertFormulaToken(t.token)}
                        title={t.hint}
                        className="rounded-md border border-border/80 bg-background px-2 py-0.5 font-mono text-[11px] text-foreground hover:border-primary/50 hover:text-primary transition-colors"
                      >
                        + {t.token}
                      </button>
                    ))}
                  </div>

                  {/* Statutory OT Multiplier Reference Table */}
                  <div className="space-y-1.5 pt-1">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Statutory OT Multiplier Reference (click to apply)
                    </div>
                    <div className="overflow-x-auto rounded-lg border border-border/70 bg-background">
                      <table className="w-full text-[11px]">
                        <thead>
                          <tr className="bg-muted/50 border-b border-border/70 text-muted-foreground">
                            <th scope="col" className="py-1.5 px-2 text-left font-semibold">
                              Rate
                            </th>
                            <th scope="col" className="py-1.5 px-2 text-left font-semibold">
                              Scenario
                            </th>
                            <th scope="col" className="py-1.5 px-2 text-right font-semibold">
                              Use
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/60">
                          {OT_MULTIPLIER_REFERENCE.map((row) => (
                            <tr key={row.multiplier} className="hover:bg-muted/35">
                              <td className="py-1.5 px-2 font-mono font-bold text-primary whitespace-nowrap">
                                {row.multiplier}
                              </td>
                              <td className="py-1.5 px-2">
                                <div className="font-medium text-foreground">{row.tier}</div>
                                <div className="text-[10px] text-muted-foreground">{row.notes}</div>
                              </td>
                              <td className="py-1.5 px-2 text-right">
                                <button
                                  type="button"
                                  onClick={() => setForm((prev) => ({ ...prev, formula: row.formula }))}
                                  className="rounded border border-primary/25 bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary hover:bg-primary/20"
                                >
                                  Apply
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-1">
                  <Label htmlFor="comp-val">
                    {isPercentCalc(form.calculationType)
                      ? "Percentage (%)"
                      : `Fixed Amount (${currencyCode})`}{" "}
                    <span className="text-rose-500">*</span>
                  </Label>
                  <Input
                    id="comp-val"
                    name="defaultValue"
                    type="number"
                    step="0.01"
                    min="0"
                    max={isPercentCalc(form.calculationType) ? "100" : undefined}
                    value={form.defaultValue}
                    onChange={(e) => setForm({ ...form, defaultValue: e.target.value })}
                    placeholder={isPercentCalc(form.calculationType) ? "e.g., 40.00" : "0.00"}
                    required
                  />
                </div>
              )}

              <fieldset className="grid grid-cols-2 gap-2 pt-1 text-xs">
                <legend className="sr-only">Statutory and tax treatment</legend>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isTaxable}
                    onChange={(e) => setForm({ ...form, isTaxable: e.target.checked })}
                  />
                  <span>Taxable (TDS)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isStatutory}
                    onChange={(e) => setForm({ ...form, isStatutory: e.target.checked })}
                  />
                  <span>Statutory Component</span>
                </label>
                {form.type === "earning" && (
                  <>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.includeInPf}
                        onChange={(e) => setForm({ ...form, includeInPf: e.target.checked })}
                      />
                      <span>Include in EPF Wage</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.includeInEsi}
                        onChange={(e) => setForm({ ...form, includeInEsi: e.target.checked })}
                      />
                      <span>Include in ESI Wage</span>
                    </label>
                  </>
                )}
              </fieldset>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button
                  type="submit"
                  variant="success"
                  disabled={isSaving}
                  className="flex-1 h-9 font-medium"
                >
                  {isSaving
                    ? editingItem
                      ? "Updating..."
                      : "Adding..."
                    : editingItem
                      ? "Update Component"
                      : "Add Component"}
                </Button>
                {editingItem && (
                  <Button type="button" variant="outline" onClick={resetForm} className="h-9">
                    Cancel
                  </Button>
                )}
              </div>
            </form>
          </Card>

          {/* Live Single-Employee Sanity-Check Preview Card */}
          <Card className="overflow-hidden">
            <PaydeskCardHeader
              title="Single-Employee Sanity-Check Preview"
              subtitle="Test how this component calculates on a sample employee before saving."
              icon="ph ph-flask"
              badge={{
                label: form.type === "deduction" ? "Deduction" : "Earning",
                variant: form.type === "deduction" ? "warning" : "success",
              }}
            />
            <CardContent className="p-4 space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <div className="space-y-1">
                  <Label htmlFor="sim-basic" className="text-[11px] text-muted-foreground">
                    Basic ({currencyMeta.symbol})
                  </Label>
                  <Input
                    id="sim-basic"
                    type="number"
                    min="0"
                    value={sampleBasic}
                    onChange={(e) => setSampleBasic(e.target.value)}
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="sim-gross" className="text-[11px] text-muted-foreground">
                    Gross ({currencyMeta.symbol})
                  </Label>
                  <Input
                    id="sim-gross"
                    type="number"
                    min="0"
                    value={sampleGross}
                    onChange={(e) => setSampleGross(e.target.value)}
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="sim-ctc" className="text-[11px] text-muted-foreground">
                    Monthly CTC ({currencyMeta.symbol})
                  </Label>
                  <Input
                    id="sim-ctc"
                    type="number"
                    min="0"
                    value={sampleCtc}
                    onChange={(e) => setSampleCtc(e.target.value)}
                    className="h-8 text-xs font-mono"
                  />
                </div>
                {isFormulaCalc(form.calculationType) && (
                  <>
                    <div className="space-y-1">
                      <Label htmlFor="sim-ot" className="text-[11px] text-muted-foreground">
                        OT Hours
                      </Label>
                      <Input
                        id="sim-ot"
                        type="number"
                        min="0"
                        value={sampleOtHours}
                        onChange={(e) => setSampleOtHours(e.target.value)}
                        className="h-8 text-xs font-mono"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="sim-shifts" className="text-[11px] text-muted-foreground">
                        Shift Days
                      </Label>
                      <Input
                        id="sim-shifts"
                        type="number"
                        min="0"
                        value={sampleShiftDays}
                        onChange={(e) => setSampleShiftDays(e.target.value)}
                        className="h-8 text-xs font-mono"
                      />
                    </div>
                  </>
                )}
              </div>

              <div className="rounded-lg border border-border/75 overflow-hidden bg-muted/20">
                <PaydeskDetailRow
                  label={form.name.trim() || "Draft Component"}
                  subtitle={sanityCheck.basisSummary}
                  value={
                    sanityCheck.error
                      ? "Syntax error"
                      : formatCurrency(
                          form.type === "deduction" ? -sanityCheck.monthly : sanityCheck.monthly,
                          currencyCode,
                          { signed: true },
                        )
                  }
                  emphasis
                />
                <PaydeskDetailRow
                  label="Annualized Run-Rate"
                  subtitle={form.glAccountCode.trim() ? `GL ${form.glAccountCode.trim()}` : "No GL account assigned yet"}
                  value={sanityCheck.error ? "—" : formatCurrency(sanityCheck.annual, currencyCode)}
                />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Search, Filters & Reorderable Table */}
        <div className="lg:col-span-7 space-y-4">
          <ExplainabilityStrip
            tone="info"
            compact
            title="Payslip Ordering & General Ledger Mapping"
            description="Use the Up / Down arrows in the catalog below to set the exact order components appear on employee payslips and GL journal batches."
            action={{
              label: "Shift Rules",
              href: "/hr/payroll/components/shift-rules",
              variant: "soft",
            }}
          />

          {/* Search & 3 Dropdown Filters Card */}
          <Card className="p-3 sm:p-4 space-y-3">
            <search>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setAppliedSearch(searchInput.trim());
                }}
                className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
              >
                <div className="relative flex-1">
                  <i className="ph ph-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-base" />
                  <Input
                    type="search"
                    name="q"
                    aria-label="Search components by name or code"
                    value={searchInput}
                    onChange={(e) => {
                      setSearchInput(e.target.value);
                      if (e.target.value === "") setAppliedSearch("");
                    }}
                    placeholder="Search components by name, code, or GL account..."
                    className="pl-9 h-9 w-full"
                  />
                </div>
                <Button type="submit" variant="success" className="h-9 px-5 shrink-0">
                  Search
                </Button>
              </form>
            </search>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground"
                aria-label="Filter by type"
              >
                <option value="all">All Types</option>
                <option value="earning">Earning</option>
                <option value="deduction">Deduction</option>
              </select>

              <select
                value={calcFilter}
                onChange={(e) => setCalcFilter(e.target.value)}
                className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground"
                aria-label="Filter by calculation type"
              >
                <option value="all">All Calculations</option>
                <option value="fixed">Fixed Amount</option>
                <option value="percentage_of_basic">% of Basic</option>
                <option value="percentage_of_ctc">% of CTC</option>
                <option value="percentage_of_gross">% of Gross</option>
                <option value="formula">Custom Formula</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground"
                aria-label="Filter by status"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </Card>

          {/* Components Table */}
          <Card className="overflow-hidden">
            <div
              tabIndex={0}
              role="region"
              aria-label="Salary components catalog"
              className="overflow-x-auto"
            >
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="bg-muted/50 border-b border-border/80 text-[11px] uppercase tracking-wider text-muted-foreground">
                    <th scope="col" className="py-3 px-3 w-16 text-center">
                      Order
                    </th>
                    <th scope="col" className="py-3 px-3">
                      Component &amp; GL
                    </th>
                    <th scope="col" className="py-3 px-3 w-24">
                      Type
                    </th>
                    <th scope="col" className="py-3 px-3 w-40">
                      Amount / Basis
                    </th>
                    <th scope="col" className="py-3 px-3 w-24">
                      Status
                    </th>
                    <th scope="col" className="py-3 px-4 w-28 text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {isLoading ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-muted-foreground">
                        <i className="ph ph-spinner-gap animate-spin text-xl mr-2 align-middle" />
                        Loading salary components...
                      </td>
                    </tr>
                  ) : components.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-4">
                        <EmptyState
                          compact
                          illustration="budgets"
                          title="No salary components found"
                          description="Add an earning, deduction, or custom formula component using the builder on the left."
                          className="my-0 border-0 rounded-none bg-transparent"
                        />
                      </td>
                    </tr>
                  ) : (
                    components.map((item, idx) => {
                      const isDeduction = item.type?.toLowerCase() === "deduction";
                      const isPct = isPercentCalc(item.calculationType);
                      const isFormula = isFormulaCalc(item.calculationType);
                      const formulaText = item.formulaString || item.formula;

                      return (
                        <tr
                          key={item.id}
                          className={`hover:bg-muted/40 transition-colors ${
                            editingItem?.id === item.id ? "bg-emerald-500/5" : ""
                          }`}
                        >
                          {/* Order controls */}
                          <td className="py-3 px-2 whitespace-nowrap text-center">
                            <div className="inline-flex flex-col items-center gap-0.5">
                              <button
                                type="button"
                                aria-label={`Move ${item.name} up`}
                                disabled={idx === 0 || reorderMutation.isPending}
                                onClick={() => handleMove(idx, -1)}
                                className="h-5 w-6 rounded inline-flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
                              >
                                <i className="ph ph-caret-up text-xs" />
                              </button>
                              <span className="text-[10px] font-mono text-muted-foreground tabular-nums">
                                {idx + 1}
                              </span>
                              <button
                                type="button"
                                aria-label={`Move ${item.name} down`}
                                disabled={idx === components.length - 1 || reorderMutation.isPending}
                                onClick={() => handleMove(idx, 1)}
                                className="h-5 w-6 rounded inline-flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
                              >
                                <i className="ph ph-caret-down text-xs" />
                              </button>
                            </div>
                          </td>

                          <td className="py-3 px-3">
                            <div className="flex items-start gap-2.5">
                              <div
                                className={`h-8 w-8 shrink-0 rounded-lg border flex items-center justify-center mt-0.5 ${
                                  isDeduction
                                    ? "bg-rose-500/10 text-rose-600 border-rose-500/20"
                                    : "bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
                                }`}
                              >
                                <i
                                  className={`ph ${
                                    isFormula
                                      ? "ph-function"
                                      : isDeduction
                                        ? "ph-trend-down"
                                        : "ph-trend-up"
                                  } text-base`}
                                />
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-semibold text-foreground leading-snug">
                                    {item.name}
                                  </span>
                                  {item.code && (
                                    <Badge variant="soft" className="text-[10px] font-mono">
                                      {item.code}
                                    </Badge>
                                  )}
                                  {item.glAccountCode && (
                                    <Badge variant="outline" className="text-[10px] font-mono">
                                      GL {item.glAccountCode}
                                    </Badge>
                                  )}
                                  {item.includeInPf && (
                                    <Badge variant="info" className="text-[10px]">
                                      PF
                                    </Badge>
                                  )}
                                  {item.includeInEsi && (
                                    <Badge variant="info" className="text-[10px]">
                                      ESI
                                    </Badge>
                                  )}
                                  {item.isStatutory && (
                                    <Badge variant="warning" className="text-[10px]">
                                      Statutory
                                    </Badge>
                                  )}
                                </div>
                                {isFormula && formulaText ? (
                                  <code className="mt-1 inline-block rounded bg-muted px-1.5 py-0.5 text-[11px] font-mono text-primary break-all">
                                    {formulaText}
                                  </code>
                                ) : (
                                  <div className="text-xs text-muted-foreground mt-0.5 break-words max-w-sm">
                                    {item.description || "No description provided"}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>

                          <td className="py-3 px-3 whitespace-nowrap">
                            <Badge variant={isDeduction ? "destructive" : "success"} className="rounded-full">
                              {isDeduction ? "Deduction" : "Earning"}
                            </Badge>
                          </td>

                          <td className="py-3 px-3 whitespace-nowrap">
                            <div className="font-semibold text-foreground tabular-nums">
                              {isFormula
                                ? "Formula"
                                : isPct
                                  ? `${Number(item.defaultValue || 0).toFixed(2)}%`
                                  : formatCurrency(item.defaultValue, currencyCode)}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {CALC_LABELS[item.calculationType] || "Fixed amount"}
                            </div>
                          </td>

                          <td className="py-3 px-3 whitespace-nowrap">
                            <Badge variant={item.isActive ? "success" : "secondary"} className="rounded-full">
                              {item.isActive ? "Active" : "Inactive"}
                            </Badge>
                          </td>

                          <td className="py-3 px-4 whitespace-nowrap text-right">
                            <div className="inline-flex items-center justify-end gap-1">
                              <button
                                type="button"
                                title="Edit Component"
                                aria-label={`Edit ${item.name}`}
                                onClick={() => handleEdit(item)}
                                className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors"
                              >
                                <i className="ph ph-note-pencil text-base" />
                              </button>
                              <button
                                type="button"
                                title={item.isActive ? "Deactivate Component" : "Activate Component"}
                                aria-label={`${item.isActive ? "Deactivate" : "Activate"} ${item.name}`}
                                onClick={() => toggleStatusMutation.mutate(item)}
                                className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-muted-foreground hover:text-amber-600 hover:bg-amber-500/10 transition-colors"
                              >
                                <i
                                  className={`ph ${
                                    item.isActive ? "ph-lock-simple" : "ph-lock-simple-open"
                                  } text-base`}
                                />
                              </button>
                              <button
                                type="button"
                                title="Delete Component"
                                aria-label={`Delete ${item.name}`}
                                onClick={() => setDeleteTarget(item)}
                                className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-muted-foreground hover:text-rose-600 hover:bg-rose-500/10 transition-colors"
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
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent variant="modal" className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete Salary Component</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete{" "}
              <span className="font-semibold text-foreground">{deleteTarget?.name}</span>? This
              action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleteMutation.isPending}
              onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
            >
              {deleteMutation.isPending ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
