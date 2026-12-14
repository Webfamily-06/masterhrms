"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { paydeskApi } from "@/lib/paydesk-api";
import { useWorkspaceSettings } from "@/src/context/workspace-settings-context";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/system-states";
import {
  PaydeskCardHeader,
  PaydeskSettingRow,
  PaydeskStatusDot,
  ExplainabilityStrip,
  formatCurrency,
  formatCompactCurrency,
} from "@/components/payroll-ui";
import { toast } from "sonner";

interface GlMappingRow {
  id?: string;
  componentKey: string;
  componentLabel: string;
  glAccountCode: string;
  glAccountName: string;
  entryType: "debit" | "credit" | string;
  splitByCostCenter: boolean;
  isActive: boolean;
}

interface GlPreviewLine {
  componentKey: string;
  glAccountCode: string;
  glAccountName: string;
  type: "debit" | "credit";
  debit: number;
  credit: number;
  notes?: string;
}

interface GlSyncRules {
  autoPostAfterRun: boolean;
  splitByCostCenter: boolean;
  postReimbursementsSeparately: boolean;
}

interface PostingLogItem {
  id: string;
  sourceType: string;
  sourceId: string;
  sourceReference?: string | null;
  journalEntryId?: string | null;
  amount: number;
  status: string;
  errorMessage?: string | null;
  retryCount?: number;
  lastAttemptAt: string;
}

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const FULL_MONTHS = [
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

export default function PayrollAccountingSyncPage() {
  const queryClient = useQueryClient();
  const { currency: workspaceCurrency } = useWorkspaceSettings();
  const currency = String(workspaceCurrency?.defaultCurrency || "INR").toUpperCase();

  const [selectedRunId, setSelectedRunId] = useState<string>("latest");
  const [editableMappings, setEditableMappings] = useState<GlMappingRow[]>([]);
  const [mappingsDirty, setMappingsDirty] = useState(false);

  const [syncRules, setSyncRules] = useState<GlSyncRules>({
    autoPostAfterRun: true,
    splitByCostCenter: true,
    postReimbursementsSeparately: false,
  });

  // Support optional ?runId= query param client-side
  useEffect(() => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    const paramRunId = sp.get("runId");
    if (paramRunId) setSelectedRunId(paramRunId);
  }, []);

  // Fetch runs list for selector
  const { data: ytdData } = useQuery<any>({
    queryKey: ["paydesk-gl-sync-runs-list"],
    queryFn: async () => {
      try {
        return await paydeskApi.getYtdRunsSummary();
      } catch {
        return { runs: [] };
      }
    },
    staleTime: 30_000,
  });

  const availableRuns: any[] = useMemo(() => {
    const list = Array.isArray(ytdData?.runs) ? [...ytdData.runs] : [];
    return list.sort((a, b) => (b.periodYear - a.periodYear) || (b.periodMonth - a.periodMonth));
  }, [ytdData]);

  // Fetch GL mappings
  const { data: glMappingsRaw = [], isLoading: mappingsLoading } = useQuery<GlMappingRow[]>({
    queryKey: ["paydesk-gl-mappings"],
    queryFn: async () => {
      const res: any = await paydeskApi.getGlMapping();
      if (Array.isArray(res)) return res;
      if (Array.isArray(res?.mappings)) return res.mappings;
      if (Array.isArray(res?.data)) return res.data;
      return [];
    },
    staleTime: 25_000,
  });

  useEffect(() => {
    if (glMappingsRaw.length > 0) {
      setEditableMappings(
        glMappingsRaw.map((m) => ({
          id: m.id,
          componentKey: m.componentKey,
          componentLabel: m.componentLabel || m.componentKey,
          glAccountCode: m.glAccountCode || "",
          glAccountName: m.glAccountName || "",
          entryType: String(m.entryType || "debit").toLowerCase() === "credit" ? "credit" : "debit",
          splitByCostCenter: Boolean(m.splitByCostCenter),
          isActive: m.isActive !== false,
        }))
      );
      setMappingsDirty(false);
    }
  }, [glMappingsRaw]);

  // Fetch GL Preview for selected run
  const { data: glPreview, isLoading: previewLoading } = useQuery<any>({
    queryKey: ["paydesk-gl-preview", selectedRunId],
    queryFn: async () => {
      try {
        const res = await paydeskApi.getGlPreview(selectedRunId || "latest");
        return res?.data ?? res ?? {};
      } catch {
        return { run: null, lines: [], totalDebit: 0, totalCredit: 0, balanced: true, postingLog: null };
      }
    },
    staleTime: 15_000,
  });

  // Fetch persisted Sync Rules from guardrails.rulesJson
  const { data: guardrailsData } = useQuery<any>({
    queryKey: ["paydesk-approval-guardrails"],
    queryFn: async () => {
      try {
        return await paydeskApi.getApprovalGuardrails();
      } catch {
        return {};
      }
    },
    staleTime: 30_000,
  });

  useEffect(() => {
    const saved = guardrailsData?.rulesJson?.glSyncRules;
    if (saved && typeof saved === "object") {
      setSyncRules({
        autoPostAfterRun: saved.autoPostAfterRun !== false,
        splitByCostCenter: saved.splitByCostCenter !== false,
        postReimbursementsSeparately: Boolean(saved.postReimbursementsSeparately),
      });
    } else if (glMappingsRaw.length > 0) {
      const anySplit = glMappingsRaw.some((m) => m.entryType === "debit" && m.splitByCostCenter);
      setSyncRules((prev) => ({ ...prev, splitByCostCenter: anySplit }));
    }
  }, [guardrailsData, glMappingsRaw]);

  // Fetch Journal Voucher Sync Log (payroll accounting postings)
  const { data: payrollPostings = [], isLoading: postingsLoading } = useQuery<PostingLogItem[]>({
    queryKey: ["paydesk-payroll-posting-logs"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/v1/masterhrms-suite/accounting/postings");
        const data = res?.data ?? res ?? {};
        const all: PostingLogItem[] = Array.isArray(data.postings) ? data.postings : [];
        return all
          .filter((p) => String(p.sourceType || "").toLowerCase() === "payroll")
          .sort((a, b) => String(b.lastAttemptAt || "").localeCompare(String(a.lastAttemptAt || "")));
      } catch {
        return [];
      }
    },
    staleTime: 15_000,
  });

  // Mutations
  const saveMappingMutation = useMutation({
    mutationFn: async (mappingsToSave: GlMappingRow[]) =>
      paydeskApi.saveGlMapping({ mappings: mappingsToSave }),
    onSuccess: () => {
      toast.success("GL account mapping saved & preview refreshed.");
      setMappingsDirty(false);
      queryClient.invalidateQueries({ queryKey: ["paydesk-gl-mappings"] });
      queryClient.invalidateQueries({ queryKey: ["paydesk-gl-preview"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to save GL mapping.");
    },
  });

  const postRunGlMutation = useMutation({
    mutationFn: async (runIdToPost: string) => paydeskApi.postRunGl(runIdToPost),
    onSuccess: (res: any) => {
      if (res?.alreadyPosted) {
        toast.info(`Journal ${res?.postingLog?.sourceReference || ""} is already synced to the ledger.`);
      } else {
        toast.success(`Balanced journal ${res?.journalEntry?.entryNumber || ""} posted to Accounting!`);
      }
      queryClient.invalidateQueries({ queryKey: ["paydesk-gl-preview"] });
      queryClient.invalidateQueries({ queryKey: ["paydesk-payroll-posting-logs"] });
      queryClient.invalidateQueries({ queryKey: ["masterhrms-accounting-postings"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to post payroll journal.");
    },
  });

  const saveSyncRulesMutation = useMutation({
    mutationFn: async (nextRules: GlSyncRules) => {
      const existingJson =
        guardrailsData?.rulesJson && typeof guardrailsData.rulesJson === "object"
          ? guardrailsData.rulesJson
          : {};
      await paydeskApi.updateApprovalGuardrails({
        rulesJson: {
          ...existingJson,
          glSyncRules: nextRules,
        },
      });
      // Sync splitByCostCenter across debit expense mappings as well
      if (editableMappings.length > 0) {
        const updatedMappings = editableMappings.map((m) =>
          m.entryType === "debit"
            ? { ...m, splitByCostCenter: nextRules.splitByCostCenter }
            : m
        );
        await paydeskApi.saveGlMapping({ mappings: updatedMappings });
      }
    },
    onSuccess: () => {
      toast.success("Accounting sync rule updated.");
      queryClient.invalidateQueries({ queryKey: ["paydesk-approval-guardrails"] });
      queryClient.invalidateQueries({ queryKey: ["paydesk-gl-mappings"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to update sync rule.");
    },
  });

  const handleToggleSyncRule = (key: keyof GlSyncRules, checked: boolean) => {
    const next = { ...syncRules, [key]: checked };
    setSyncRules(next);
    if (key === "splitByCostCenter") {
      setEditableMappings((prev) =>
        prev.map((m) => (m.entryType === "debit" ? { ...m, splitByCostCenter: checked } : m))
      );
    }
    saveSyncRulesMutation.mutate(next);
  };

  const handleMappingChange = (
    componentKey: string,
    field: "glAccountCode" | "glAccountName" | "entryType",
    value: string
  ) => {
    setEditableMappings((prev) =>
      prev.map((row) =>
        row.componentKey === componentKey ? { ...row, [field]: value } : row
      )
    );
    setMappingsDirty(true);
  };

  // Match live preview amounts by componentKey
  const previewLines: GlPreviewLine[] = useMemo(
    () => (Array.isArray(glPreview?.lines) ? glPreview.lines : []),
    [glPreview]
  );

  const amountByComponentKey = useMemo(() => {
    const map = new Map<string, number>();
    for (const line of previewLines) {
      const amt = Math.max(Number(line.debit || 0), Number(line.credit || 0));
      map.set(line.componentKey, (map.get(line.componentKey) || 0) + amt);
    }
    return map;
  }, [previewLines]);

  const totalDebit = Number(glPreview?.totalDebit || 0);
  const totalCredit = Number(glPreview?.totalCredit || 0);
  const isBalanced =
    glPreview?.balanced !== undefined
      ? Boolean(glPreview.balanced)
      : Math.abs(totalDebit - totalCredit) < 0.01;

  const activeRun = glPreview?.run || null;
  const activeRunId = activeRun?.id || selectedRunId || "latest";
  const activeRunLabel = activeRun
    ? `${FULL_MONTHS[Math.max(0, Math.min(11, Number(activeRun.periodMonth) - 1))]} ${activeRun.periodYear}`
    : "Latest Run";

  const currentPostingLog: PostingLogItem | null = glPreview?.postingLog || null;
  const isCurrentRunSynced = currentPostingLog?.status === "synced";
  const latestSyncTimestamp =
    currentPostingLog?.lastAttemptAt || payrollPostings[0]?.lastAttemptAt || null;

  // Combine posting logs ensuring currentPostingLog is visible even before list refetch
  const mergedVoucherLogs = useMemo(() => {
    const list = [...payrollPostings];
    if (currentPostingLog && !list.some((item) => item.id === currentPostingLog.id)) {
      list.unshift(currentPostingLog);
    }
    return list;
  }, [payrollPostings, currentPostingLog]);

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Accounting & GL Sync"
        description="Configure Paydesk payroll-to-GL Chart of Accounts mappings, cost-center sync rules, and post balanced journals."
        breadcrumbs={[
          { label: "Payroll Runs", href: "/hr/payroll/runs" },
          { label: "Accounting & GL Sync" },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href={`/hr/payroll/cost-allocation?runId=${encodeURIComponent(activeRunId)}`}>
                <i className="ph ph-chart-pie-slice mr-1.5" />
                Cost Allocation
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/accounting/sync-postings">
                <i className="ph ph-clock-counter-clockwise mr-1.5" />
                Accounting Sync Queue
              </Link>
            </Button>
          </div>
        }
      />

      {/* Connected ERP Status Card */}
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
        <CardContent className="p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="size-11 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center justify-center shrink-0">
              <i className="ph-duotone ph-plugs-connected text-2xl" />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-foreground">
                  Master HRMS General Ledger Connected
                </h2>
                <Badge variant={isCurrentRunSynced ? "success" : "info"} className="text-[11px]">
                  <PaydeskStatusDot
                    status={isCurrentRunSynced ? "ready" : "warning"}
                    ring={false}
                    className="mr-1"
                  />
                  {isCurrentRunSynced
                    ? `Posted · ${currentPostingLog?.sourceReference || "Synced"}`
                    : "Ready to Sync"}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                {latestSyncTimestamp
                  ? `Last synced ${new Date(latestSyncTimestamp).toLocaleString()} · Double-entry Chart of Accounts auto-reconciliation enabled.`
                  : "Double-entry Chart of Accounts mapping active · Select a pay run below to preview and post journal vouchers."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <select
              aria-label="Select payroll run to sync"
              value={selectedRunId}
              onChange={(e) => setSelectedRunId(e.target.value)}
              className="h-9 rounded-lg border border-input bg-background px-3 text-xs font-medium text-foreground min-w-[195px]"
            >
              <option value="latest">Latest Run ({activeRunLabel})</option>
              {availableRuns.map((r) => {
                const mShort = SHORT_MONTHS[Math.max(0, Math.min(11, Number(r.periodMonth) - 1))];
                return (
                  <option key={r.id} value={r.id}>
                    {mShort} {r.periodYear} · {r.runType === "regular" ? "Monthly" : r.runType} ({formatCompactCurrency(r.totalNet, currency)})
                  </option>
                );
              })}
            </select>

            <Button
              type="button"
              variant="primary"
              size="sm"
              className="h-9 font-semibold"
              disabled={
                postRunGlMutation.isPending ||
                previewLoading ||
                previewLines.length === 0 ||
                !isBalanced ||
                isCurrentRunSynced
              }
              onClick={() => postRunGlMutation.mutate(activeRunId)}
            >
              <i
                className={
                  postRunGlMutation.isPending
                    ? "ph ph-spinner-gap animate-spin mr-1.5"
                    : isCurrentRunSynced
                      ? "ph ph-check-circle mr-1.5"
                      : "ph ph-paper-plane-tilt mr-1.5"
                }
              />
              {postRunGlMutation.isPending
                ? "Posting Journal..."
                : isCurrentRunSynced
                  ? "Journal Posted"
                  : "Post Journal to Ledger Now"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Main 2-Column Workspace: GL Mapping Table (Left 8) + Sync Rules & Voucher Log (Right 4) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Paydesk Component -> GL Account Mapping Table */}
        <div className="xl:col-span-8 space-y-5">
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
            <PaydeskCardHeader
              title="Payroll Component to GL Account Mapping"
              subtitle={`Live amounts reflect ${activeRunLabel}. Edit account codes or names and click Save Mapping to update Chart of Accounts routing.`}
              icon="ph ph-table"
              badge={{
                label: mappingsDirty ? "Unsaved changes" : `${editableMappings.length} accounts mapped`,
                variant: mappingsDirty ? "warning" : "soft",
              }}
              action={
                <Button
                  type="button"
                  size="sm"
                  variant={mappingsDirty ? "primary" : "outline"}
                  disabled={saveMappingMutation.isPending || editableMappings.length === 0}
                  onClick={() => saveMappingMutation.mutate(editableMappings)}
                >
                  <i
                    className={
                      saveMappingMutation.isPending
                        ? "ph ph-spinner-gap animate-spin mr-1.5"
                        : "ph ph-floppy-disk mr-1.5"
                    }
                  />
                  {saveMappingMutation.isPending ? "Saving..." : "Save Mapping"}
                </Button>
              }
            />

            <CardContent className="p-0">
              {mappingsLoading ? (
                <div className="py-12 text-center text-xs text-muted-foreground">
                  <i className="ph ph-spinner-gap animate-spin text-lg mr-2 align-middle" />
                  Loading Chart of Accounts mapping...
                </div>
              ) : editableMappings.length === 0 ? (
                <div className="p-4">
                  <EmptyState
                    compact
                    illustration="connections"
                    title="No GL mappings configured"
                    description="Refresh the page to load the default payroll Chart of Accounts mappings."
                  />
                </div>
              ) : (
                <div className="overflow-x-auto border-t border-border/60">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="border-b border-border/70">
                        <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 pl-4">
                          Component
                        </th>
                        <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right whitespace-nowrap">
                          Amount ({activeRunLabel.split(" ")[0]})
                        </th>
                        <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 w-28">
                          GL Account Code
                        </th>
                        <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 min-w-[200px]">
                          GL Account Name
                        </th>
                        <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 pr-4 text-center">
                          Debit / Credit
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {editableMappings.map((row) => {
                        const liveAmount = amountByComponentKey.get(row.componentKey) || 0;
                        const isDebit = String(row.entryType).toLowerCase() !== "credit";
                        return (
                          <tr key={row.componentKey} className="hover:bg-muted/35 transition-colors">
                            <td className="p-3 pl-4">
                              <div className="font-semibold text-foreground">{row.componentLabel}</div>
                              <div className="text-[10px] font-mono text-muted-foreground">
                                {row.componentKey}
                              </div>
                            </td>
                            <td className="p-3 text-right font-semibold tabular-nums whitespace-nowrap text-foreground">
                              {liveAmount > 0 ? formatCurrency(liveAmount, currency, { decimals: 2 }) : "—"}
                            </td>
                            <td className="p-2.5">
                              <Input
                                aria-label={`GL account code for ${row.componentLabel}`}
                                value={row.glAccountCode}
                                onChange={(e) =>
                                  handleMappingChange(row.componentKey, "glAccountCode", e.target.value)
                                }
                                className="h-8 font-mono font-semibold text-xs w-24"
                              />
                            </td>
                            <td className="p-2.5">
                              <Input
                                aria-label={`GL account name for ${row.componentLabel}`}
                                value={row.glAccountName}
                                onChange={(e) =>
                                  handleMappingChange(row.componentKey, "glAccountName", e.target.value)
                                }
                                className="h-8 text-xs"
                              />
                            </td>
                            <td className="p-3 pr-4 text-center">
                              <button
                                type="button"
                                onClick={() =>
                                  handleMappingChange(
                                    row.componentKey,
                                    "entryType",
                                    isDebit ? "credit" : "debit"
                                  )
                                }
                                title="Click to toggle Debit / Credit side"
                                className="cursor-pointer"
                              >
                                <Badge
                                  variant={isDebit ? "info" : "purple"}
                                  className="text-[10px] uppercase tracking-wider px-2.5"
                                >
                                  {isDebit ? "Debit" : "Credit"}
                                </Badge>
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Green Balanced Summary Footer */}
              <div
                className={`px-5 py-4 border-t flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
                  isBalanced
                    ? "bg-emerald-500/[0.07] border-emerald-500/25"
                    : "bg-rose-500/[0.07] border-rose-500/25"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className={`inline-flex size-7 items-center justify-center rounded-lg ${
                      isBalanced
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                        : "bg-rose-500/15 text-rose-700 dark:text-rose-400"
                    }`}
                  >
                    <i className={isBalanced ? "ph-fill ph-check-circle text-base" : "ph-fill ph-warning-circle text-base"} />
                  </span>
                  <div>
                    <div
                      className={`text-xs font-bold ${
                        isBalanced
                          ? "text-emerald-800 dark:text-emerald-300"
                          : "text-rose-800 dark:text-rose-300"
                      }`}
                    >
                      {isBalanced ? "Balanced · Debits = Credits" : "Unbalanced Journal Entry"}
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      {previewLines.length} active journal line{previewLines.length === 1 ? "" : "s"} for {activeRunLabel}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-5 text-xs tabular-nums">
                  <div>
                    <span className="text-muted-foreground block text-[10px] uppercase font-semibold">
                      Total Debits
                    </span>
                    <span className="font-bold text-foreground">
                      {formatCurrency(totalDebit, currency, { decimals: 2 })}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block text-[10px] uppercase font-semibold">
                      Total Credits
                    </span>
                    <span className="font-bold text-foreground">
                      {formatCurrency(totalCredit, currency, { decimals: 2 })}
                    </span>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    disabled={saveMappingMutation.isPending || !mappingsDirty}
                    onClick={() => saveMappingMutation.mutate(editableMappings)}
                  >
                    <i className="ph ph-floppy-disk mr-1.5" />
                    Save Mapping
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          {previewLines.length === 0 && !previewLoading && (
            <ExplainabilityStrip
              tone="info"
              title="No Payslips in Selected Run"
              description="Generate payslips for the selected payroll run to calculate live debit & credit amounts and enable one-click journal posting."
              action={{
                label: "Open Payroll Runs",
                href: "/hr/payroll/runs",
                variant: "outline",
              }}
            />
          )}
        </div>

        {/* Right Rail: Sync Rules + Journal Voucher Sync Log */}
        <div className="xl:col-span-4 space-y-5">
          {/* Sync Rules Card */}
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
            <PaydeskCardHeader
              title="Sync Rules"
              subtitle="Automation preferences applied when posting payroll vouchers to Accounting."
              icon="ph ph-sliders-horizontal"
              badge={{ label: "Live Rules", variant: "soft" }}
            />
            <div className="divide-y divide-border/60">
              <PaydeskSettingRow
                icon="ph ph-lightning"
                title="Post a journal after each pay run"
                description="Automatically generate and sync a balanced double-entry journal entry upon payroll completion."
                checked={syncRules.autoPostAfterRun}
                onCheckedChange={(v) => handleToggleSyncRule("autoPostAfterRun", v)}
                disabled={saveSyncRulesMutation.isPending}
              />
              <PaydeskSettingRow
                icon="ph ph-buildings"
                title="Split by cost center (department)"
                description="Tag debit expense lines with each employee's assigned department or cost center code."
                checked={syncRules.splitByCostCenter}
                onCheckedChange={(v) => handleToggleSyncRule("splitByCostCenter", v)}
                disabled={saveSyncRulesMutation.isPending}
              />
              <PaydeskSettingRow
                icon="ph ph-receipt"
                title="Post reimbursements separately"
                description="Keep employee expense reimbursement claims in a dedicated voucher apart from salary wages."
                checked={syncRules.postReimbursementsSeparately}
                onCheckedChange={(v) => handleToggleSyncRule("postReimbursementsSeparately", v)}
                disabled={saveSyncRulesMutation.isPending}
              />
            </div>
          </Card>

          {/* Journal Voucher Sync Log Card */}
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
            <PaydeskCardHeader
              title="Journal Voucher Sync Log"
              subtitle="Posted payroll journals synchronized to your Accounting ledger."
              icon="ph ph-scroll"
              badge={{ label: `${mergedVoucherLogs.length} vouchers`, variant: "success" }}
              action={
                <Link
                  href="/accounting/sync-postings"
                  className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1"
                >
                  All Logs
                  <i className="ph ph-arrow-right text-[11px]" />
                </Link>
              }
            />
            <CardContent className="p-0">
              {postingsLoading ? (
                <div className="py-10 text-center text-xs text-muted-foreground">
                  <i className="ph ph-spinner-gap animate-spin text-base mr-2 align-middle" />
                  Loading voucher sync history...
                </div>
              ) : mergedVoucherLogs.length === 0 ? (
                <div className="p-4">
                  <EmptyState
                    compact
                    illustration="receipts"
                    title="No journal vouchers posted yet"
                    description="Click Post Journal to Ledger Now above to create your first balanced payroll journal voucher."
                  />
                </div>
              ) : (
                <div className="divide-y divide-border/60">
                  {mergedVoucherLogs.slice(0, 8).map((log) => {
                    const refLabel = log.sourceReference
                      ? log.sourceReference.startsWith("JV-") || log.sourceReference.startsWith("PAY-GL-")
                        ? log.sourceReference
                        : `JV-${log.sourceReference}`
                      : `JV-${log.sourceId.slice(0, 8).toUpperCase()}`;
                    const statusVariant =
                      log.status === "synced"
                        ? "success"
                        : log.status === "failed"
                          ? "destructive"
                          : "warning";

                    return (
                      <div
                        key={log.id}
                        className="px-4 py-3 hover:bg-muted/35 transition-colors flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-foreground truncate">
                              {refLabel}
                            </span>
                            <Badge variant={statusVariant} className="text-[10px] capitalize">
                              {log.status}
                            </Badge>
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            {previewLines.length > 0 && log.sourceId === activeRun?.id
                              ? `${previewLines.length} lines · `
                              : ""}
                            {new Date(log.lastAttemptAt).toLocaleString()}
                          </div>
                          {log.errorMessage && (
                            <p className="text-[11px] text-rose-600 dark:text-rose-400">
                              {log.errorMessage}
                            </p>
                          )}
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-xs font-bold tabular-nums text-foreground">
                            {formatCompactCurrency(log.amount, currency)}
                          </div>
                          <div className="text-[10px] text-muted-foreground">Balanced</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
