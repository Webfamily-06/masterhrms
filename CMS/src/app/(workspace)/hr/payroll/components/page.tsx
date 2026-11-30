"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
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
import { toast } from "sonner";

interface SalaryComponentItem {
  id: string;
  name: string;
  code: string;
  description?: string | null;
  type: "earning" | "deduction" | string;
  calculationType: "fixed" | "percentage_of_basic" | "percentage_of_ctc" | "percentage_of_gross" | "formula" | string;
  defaultValue: number;
  isTaxable?: boolean;
  isStatutory?: boolean;
  includeInPf?: boolean;
  includeInEsi?: boolean;
  isActive: boolean;
  status?: string;
}

const formatINR = (val: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(val) || 0);

const CALC_LABELS: Record<string, string> = {
  fixed: "Fixed amount",
  percentage_of_basic: "Of Basic salary",
  percentage: "Of Basic salary",
  percentage_of_ctc: "Of Monthly CTC",
  percentage_of_gross: "Of Gross salary",
  formula: "Custom formula",
};

function isPercentCalc(calc?: string): boolean {
  const v = String(calc || "").toLowerCase();
  return v.includes("percent") || v === "pct";
}

const emptyForm = {
  name: "",
  code: "",
  description: "",
  type: "earning",
  calculationType: "fixed",
  defaultValue: "",
  isTaxable: true,
  isStatutory: false,
  includeInPf: false,
  includeInEsi: false,
  status: "active",
};

export default function HrPayrollComponentsPage() {
  const queryClient = useQueryClient();

  const [editingItem, setEditingItem] = useState<SalaryComponentItem | null>(null);
  const [form, setForm] = useState(emptyForm);

  // Filters
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [calcFilter, setCalcFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const [deleteTarget, setDeleteTarget] = useState<SalaryComponentItem | null>(null);

  const { data: components = [], isLoading } = useQuery<SalaryComponentItem[]>({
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
      if (Array.isArray(payload.components)) return payload.components;
      if (Array.isArray(payload)) return payload;
      return [];
    },
  });

  const resetForm = () => {
    setEditingItem(null);
    setForm(emptyForm);
  };

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["hr-payroll-components"] });
    queryClient.invalidateQueries({ queryKey: ["hr-employee-salaries"] });
    queryClient.invalidateQueries({ queryKey: ["hr-payroll-run-detail"] });
  };

  const buildPayload = () => ({
    name: form.name.trim(),
    code: form.code.trim() ? form.code.trim().toUpperCase().replace(/[^A-Z0-9_]+/g, "_") : undefined,
    description: form.description.trim(),
    type: form.type,
    calculationType: form.calculationType,
    defaultValue: Number(form.defaultValue) || 0,
    isTaxable: form.isTaxable,
    isStatutory: form.isStatutory,
    includeInPf: form.includeInPf,
    includeInEsi: form.includeInEsi,
    status: form.status,
  });

  const createMutation = useMutation({
    mutationFn: () => api.post("/api/v1/hr/payroll/components", buildPayload()),
    onSuccess: () => {
      toast.success("Salary component added successfully.");
      invalidate();
      resetForm();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to add component."),
  });

  const updateMutation = useMutation({
    mutationFn: () => api.put(`/api/v1/hr/payroll/components/${editingItem!.id}`, buildPayload()),
    onSuccess: () => {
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error("Component Name is required.");
      return;
    }
    const val = Number(form.defaultValue);
    if (!Number.isFinite(val) || val < 0) {
      toast.error("Amount / Percentage must be a non-negative number.");
      return;
    }
    if (isPercentCalc(form.calculationType) && val > 100) {
      toast.error("Percentage cannot exceed 100%.");
      return;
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

  const isSaving = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="w-full space-y-4">
      {/* Header */}
      <div>
        <h1 className="text-xl font-bold tracking-tight text-foreground">Salary Components</h1>
        <p className="text-sm text-muted-foreground">
          Define earnings and deductions that drive employee salary assignments and dynamic payroll sheets.
        </p>
      </div>

      {/* 2-Column Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Card: Add / Edit Component */}
        <div className="lg:col-span-4 rounded-xl border border-border/80 bg-card shadow-xs overflow-hidden">
          <div className="p-4 border-b border-border/70">
            <h2 className="text-base font-bold text-foreground">
              {editingItem ? "Edit Component" : "Add New Component"}
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              {editingItem
                ? "Changes sync automatically to active employee salary sheets."
                : "Configure fixed or percentage earnings & deductions for payroll runs."}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="p-4 space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="sm:col-span-2 space-y-1">
                <Label htmlFor="comp-name">
                  Component Name <span className="text-rose-500">*</span>
                </Label>
                <Input
                  id="comp-name"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g., HRA, Conveyance, Canteen"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="comp-code">Code</Label>
                <Input
                  id="comp-code"
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                  placeholder="AUTO"
                  className="font-mono text-xs"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="comp-desc">Description</Label>
              <Textarea
                id="comp-desc"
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
                  value={form.type}
                  onChange={(e) => setForm({ ...form, type: e.target.value })}
                  className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                >
                  <option value="earning">Earning</option>
                  <option value="deduction">Deduction</option>
                </select>
              </div>

              <div className="space-y-1">
                <Label htmlFor="comp-status">
                  Status <span className="text-rose-500">*</span>
                </Label>
                <select
                  id="comp-status"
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
              <Label htmlFor="comp-calc">
                Calculation Basis <span className="text-rose-500">*</span>
              </Label>
              <select
                id="comp-calc"
                value={form.calculationType}
                onChange={(e) => setForm({ ...form, calculationType: e.target.value })}
                className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              >
                <option value="fixed">Fixed Monthly Amount (INR)</option>
                <option value="percentage_of_basic">Percentage of Basic Salary (%)</option>
                <option value="percentage_of_ctc">Percentage of Monthly CTC (%)</option>
                <option value="percentage_of_gross">Percentage of Gross Salary (%)</option>
              </select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="comp-val">
                {isPercentCalc(form.calculationType) ? "Percentage (%)" : "Fixed Amount (INR)"}{" "}
                <span className="text-rose-500">*</span>
              </Label>
              <Input
                id="comp-val"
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

            <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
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
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Button
                type="submit"
                disabled={isSaving}
                className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white h-9 font-medium"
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
        </div>

        {/* Right Column: Search, Filters & Table */}
        <div className="lg:col-span-8 space-y-4">
          {/* Search & 3 Dropdown Filters Card */}
          <div className="rounded-xl border border-border/80 bg-card p-3 sm:p-4 shadow-xs space-y-3">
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
                  value={searchInput}
                  onChange={(e) => {
                    setSearchInput(e.target.value);
                    if (e.target.value === "") setAppliedSearch("");
                  }}
                  placeholder="Search components by name or code..."
                  className="pl-9 h-9 w-full"
                />
              </div>
              <Button
                type="submit"
                className="bg-emerald-600 hover:bg-emerald-700 text-white h-9 px-5 shrink-0"
              >
                Search
              </Button>
            </form>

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
          </div>

          {/* Components Table */}
          <div className="rounded-xl border border-border/80 bg-card shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="bg-muted/50 border-b border-border/80 text-xs font-semibold text-muted-foreground">
                    <th className="py-3 px-4">Component</th>
                    <th className="py-3 px-3 w-28">Type</th>
                    <th className="py-3 px-3 w-44">Amount / Basis</th>
                    <th className="py-3 px-3 w-24">Status</th>
                    <th className="py-3 px-4 w-32 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {isLoading ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-muted-foreground">
                        <i className="ph ph-spinner-gap animate-spin text-xl mr-2 align-middle" />
                        Loading salary components...
                      </td>
                    </tr>
                  ) : components.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-muted-foreground">
                        <i className="ph ph-sliders-horizontal text-3xl block mx-auto mb-2 opacity-50" />
                        No salary components found. Add one using the form on the left.
                      </td>
                    </tr>
                  ) : (
                    components.map((item) => {
                      const isDeduction = item.type?.toLowerCase() === "deduction";
                      const isPct = isPercentCalc(item.calculationType);
                      return (
                        <tr
                          key={item.id}
                          className={`hover:bg-muted/30 transition-colors ${
                            editingItem?.id === item.id ? "bg-emerald-500/5" : ""
                          }`}
                        >
                          <td className="py-3 px-4">
                            <div className="flex items-start gap-3">
                              <div
                                className={`h-9 w-9 shrink-0 rounded-lg border flex items-center justify-center mt-0.5 ${
                                  isDeduction
                                    ? "bg-rose-500/10 text-rose-600 border-rose-500/20"
                                    : "bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
                                }`}
                              >
                                <i
                                  className={`ph ${
                                    isDeduction ? "ph-trend-down" : "ph-trend-up"
                                  } text-lg`}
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
                                  {item.includeInPf && <Badge variant="info" className="text-[10px]">PF</Badge>}
                                  {item.includeInEsi && <Badge variant="info" className="text-[10px]">ESI</Badge>}
                                  {item.isStatutory && <Badge variant="warning" className="text-[10px]">Statutory</Badge>}
                                </div>
                                <div className="text-xs text-muted-foreground mt-0.5 break-words max-w-sm">
                                  {item.description || "No description provided"}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                                isDeduction
                                  ? "bg-rose-500/10 text-rose-700 border-rose-500/20"
                                  : "bg-emerald-500/10 text-emerald-700 border-emerald-500/20"
                              }`}
                            >
                              {isDeduction ? "Deduction" : "Earning"}
                            </span>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <div className="font-semibold text-foreground">
                              {isPct
                                ? `${Number(item.defaultValue || 0).toFixed(2)}%`
                                : formatINR(item.defaultValue)}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {CALC_LABELS[item.calculationType] || "Fixed amount"}
                            </div>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                                item.isActive
                                  ? "bg-emerald-500/10 text-emerald-700 border-emerald-500/20"
                                  : "bg-muted text-muted-foreground border-border"
                              }`}
                            >
                              {item.isActive ? "Active" : "Inactive"}
                            </span>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap text-right">
                            <div className="inline-flex items-center justify-end gap-1">
                              <button
                                type="button"
                                title="Edit Component"
                                onClick={() => handleEdit(item)}
                                className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors"
                              >
                                <i className="ph ph-note-pencil text-base" />
                              </button>
                              <button
                                type="button"
                                title={item.isActive ? "Deactivate Component" : "Activate Component"}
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
          </div>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete Salary Component</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete{" "}
              <span className="font-semibold text-foreground">{deleteTarget?.name}</span>? This
              action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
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
