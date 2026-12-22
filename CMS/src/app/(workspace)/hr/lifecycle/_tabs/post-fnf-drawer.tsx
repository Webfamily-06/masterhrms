"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Lock,
  Plus,
  CheckCircle2,
  CreditCard,
  Trash2,
  TrendingUp,
  TrendingDown,
} from "lucide-react";

function formatInr(amount: number | string | null | undefined) {
  const num = Number(amount || 0);
  const abs = Math.abs(num).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return num < 0 ? `-₹${abs}` : `₹${abs}`;
}

export interface PostFnfDrawerProps {
  exitId: string | null;
  exitCode?: string;
  employeeName?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function PostFnfDrawer({
  exitId,
  exitCode,
  employeeName,
  open,
  onOpenChange,
}: PostFnfDrawerProps) {
  const queryClient = useQueryClient();
  const [type, setType] = useState<string>("bonus");
  const [title, setTitle] = useState<string>("");
  const [amount, setAmount] = useState<string>("");
  const [taxTreatment, setTaxTreatment] = useState<string>("taxable");
  const [taxAmount, setTaxAmount] = useState<string>("0");
  const [notes, setNotes] = useState<string>("");
  const [payingId, setPayingId] = useState<string | null>(null);
  const [payoutRef, setPayoutRef] = useState<string>("");

  const { data, isLoading } = useQuery<any>({
    queryKey: ["hr-post-fnf-adjustments", exitId],
    enabled: Boolean(open && exitId),
    queryFn: async () => {
      const res: any = await api.get(`/v1/hr/lifecycle/post-fnf/${exitId}/adjustments`);
      return res?.data ?? res;
    },
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["hr-post-fnf-adjustments", exitId] });
    queryClient.invalidateQueries({ queryKey: ["hr-post-fnf-summary"] });
  };

  const createMutation = useMutation({
    mutationFn: async () =>
      api.post(`/v1/hr/lifecycle/post-fnf/${exitId}/adjustments`, {
        type,
        title: title.trim() || undefined,
        amount: Number(amount),
        taxTreatment,
        taxAmount: Number(taxAmount || 0),
        notes: notes.trim() || undefined,
      }),
    onSuccess: () => {
      toast.success("Post-F&F adjustment recorded (closed F&F preserved).");
      setTitle("");
      setAmount("");
      setTaxAmount("0");
      setNotes("");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to create adjustment."),
  });

  const patchMutation = useMutation({
    mutationFn: async ({
      adjustmentId,
      status,
      payoutReference,
    }: {
      adjustmentId: string;
      status: "approved" | "paid";
      payoutReference?: string;
    }) =>
      api.patch(`/v1/hr/lifecycle/post-fnf/${exitId}/adjustments/${adjustmentId}`, {
        status,
        ...(payoutReference ? { payoutReference } : {}),
      }),
    onSuccess: (_res, vars) => {
      toast.success(
        vars.status === "paid"
          ? "Post-F&F adjustment marked paid."
          : "Post-F&F adjustment approved."
      );
      setPayingId(null);
      setPayoutRef("");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to update status."),
  });

  const deleteMutation = useMutation({
    mutationFn: async (adjustmentId: string) =>
      api.delete(`/v1/hr/lifecycle/post-fnf/${exitId}/adjustments/${adjustmentId}`),
    onSuccess: () => {
      toast.success("Draft adjustment deleted.");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to delete adjustment."),
  });

  const isNegativeType = type === "clawback" || type === "recovery";
  const adjustments: any[] = data?.adjustments || [];
  const summary = data?.summary || null;
  const originalFnf = data?.originalFnf || null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <DialogTitle>Post-F&amp;F Additional Settlements</DialogTitle>
            <Badge
              variant="outline"
              className="text-[10px] gap-1 bg-slate-500/10 border-slate-500/30"
            >
              <Lock className="size-3" /> Closed F&amp;F Never Reopened
            </Badge>
          </div>
          <DialogDescription className="text-xs">
            {employeeName || `${data?.exit?.employee?.firstName || ""} ${data?.exit?.employee?.lastName || ""}`.trim()}{" "}
            · {exitCode || data?.exit?.exitCode || exitId}
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="py-10 text-center text-xs text-muted-foreground">
            Loading Post-F&amp;F ledger...
          </div>
        ) : (
          <div className="space-y-5">
            {/* Summary Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="rounded-lg border p-3 bg-muted/20">
                <span className="text-muted-foreground block">Original F&amp;F</span>
                <span className="text-sm font-bold tabular-nums">
                  {formatInr(originalFnf?.amount || 0)}
                </span>
                <span className="block text-[10px] text-muted-foreground capitalize">
                  {originalFnf?.status || "closed"} (immutable)
                </span>
              </div>
              <div className="rounded-lg border p-3 bg-emerald-500/5 border-emerald-500/20">
                <span className="text-muted-foreground flex items-center gap-1">
                  <TrendingUp className="size-3 text-emerald-600" /> Credits
                </span>
                <span className="text-sm font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                  +{formatInr(summary?.positiveTotal || 0)}
                </span>
                <span className="block text-[10px] text-muted-foreground">
                  TDS withheld: {formatInr(summary?.totalTaxWithheld || 0)}
                </span>
              </div>
              <div className="rounded-lg border p-3 bg-rose-500/5 border-rose-500/20">
                <span className="text-muted-foreground flex items-center gap-1">
                  <TrendingDown className="size-3 text-rose-600" /> Clawbacks / Rec.
                </span>
                <span className="text-sm font-bold tabular-nums text-rose-600">
                  -{formatInr(summary?.negativeTotal || 0)}
                </span>
                <span className="block text-[10px] text-muted-foreground">
                  Negative deductions
                </span>
              </div>
              <div className="rounded-lg border p-3 bg-primary/5 border-primary/20">
                <span className="text-muted-foreground block">Net Post-F&amp;F Delta</span>
                <span className="text-sm font-bold tabular-nums text-primary">
                  {Number(summary?.netAdjustmentDelta || 0) >= 0 ? "+" : ""}
                  {formatInr(summary?.netAdjustmentDelta || 0)}
                </span>
                <span className="block text-[10px] text-muted-foreground tabular-nums">
                  Combined: {formatInr(summary?.combinedEffectiveSettlement || 0)}
                </span>
              </div>
            </div>

            {/* Record New Adjustment Form */}
            <div className="rounded-xl border border-border/80 bg-muted/20 p-4 space-y-3">
              <div className="text-xs font-semibold">Record Additional Post-F&amp;F Adjustment</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label className="text-[11px]">Adjustment Type</Label>
                  <Select
                    value={type}
                    onValueChange={(val) => {
                      setType(val);
                      if (val === "clawback" || val === "recovery") {
                        setTaxTreatment("non_taxable_recovery");
                        setTaxAmount("0");
                      } else {
                        setTaxTreatment("taxable");
                      }
                    }}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="bonus">Bonus (+ Credit)</SelectItem>
                      <SelectItem value="commission">Trailing Commission (+ Credit)</SelectItem>
                      <SelectItem value="delayed_reimbursement">Delayed Reimbursement (+ Credit)</SelectItem>
                      <SelectItem value="clawback">Clawback (- Recovery)</SelectItem>
                      <SelectItem value="recovery">Asset / Notice Recovery (- Recovery)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Amount (₹)</Label>
                  <Input
                    type="number"
                    min="1"
                    step="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="e.g. 25000"
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Tax Treatment</Label>
                  <Select value={taxTreatment} onValueChange={setTaxTreatment}>
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="taxable">Taxable (Form 16)</SelectItem>
                      <SelectItem value="tds_deducted">TDS Deducted at Source</SelectItem>
                      <SelectItem value="exempt">Tax Exempt</SelectItem>
                      <SelectItem value="non_taxable_recovery">Non-Taxable Recovery</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1 sm:col-span-2">
                  <Label className="text-[11px]">Title / Reason</Label>
                  <Input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. FY26 Performance Bonus Payout or Joining Bonus Clawback"
                    className="h-8 text-xs"
                  />
                </div>
                {!isNegativeType && (taxTreatment === "tds_deducted" || taxTreatment === "taxable") ? (
                  <div className="space-y-1">
                    <Label className="text-[11px]">TDS Withheld (₹)</Label>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={taxAmount}
                      onChange={(e) => setTaxAmount(e.target.value)}
                      className="h-8 text-xs"
                    />
                  </div>
                ) : (
                  <div className="space-y-1">
                    <Label className="text-[11px]">Internal Notes</Label>
                    <Input
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Optional memo"
                      className="h-8 text-xs"
                    />
                  </div>
                )}
              </div>

              <div className="flex justify-end">
                <Button
                  size="sm"
                  className="h-8 gap-1.5 text-xs"
                  disabled={createMutation.isPending || !amount || Number(amount) <= 0}
                  onClick={() => createMutation.mutate()}
                >
                  <Plus className="size-3.5" />
                  {createMutation.isPending ? "Saving..." : "Add Draft Adjustment"}
                </Button>
              </div>
            </div>

            {/* Adjustments Ledger */}
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Adjustment</TableHead>
                    <TableHead className="text-right">Signed Net Impact</TableHead>
                    <TableHead>Workflow Status</TableHead>
                    <TableHead>Payout Ref</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {adjustments.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center py-6 text-xs text-muted-foreground">
                        No Post-F&amp;F adjustments recorded for this exit yet.
                      </TableCell>
                    </TableRow>
                  ) : (
                    adjustments.map((adj: any) => (
                      <TableRow key={adj.id}>
                        <TableCell>
                          <div className="font-medium text-xs">{adj.title}</div>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <Badge variant="outline" className="text-[10px] capitalize">
                              {String(adj.type || "").replace(/_/g, " ")}
                            </Badge>
                            <span className="text-[10px] text-muted-foreground capitalize">
                              {String(adj.taxTreatment || "").replace(/_/g, " ")}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell
                          className={`text-right tabular-nums text-xs font-bold ${
                            Number(adj.signedNetImpact) >= 0
                              ? "text-emerald-700 dark:text-emerald-400"
                              : "text-rose-600"
                          }`}
                        >
                          {Number(adj.signedNetImpact) >= 0 ? "+" : ""}
                          {formatInr(adj.signedNetImpact)}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              adj.status === "paid"
                                ? "default"
                                : adj.status === "approved"
                                ? "secondary"
                                : "outline"
                            }
                            className="capitalize text-[10px]"
                          >
                            {adj.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs font-mono text-muted-foreground">
                          {payingId === adj.id ? (
                            <div className="flex items-center gap-1">
                              <Input
                                value={payoutRef}
                                onChange={(e) => setPayoutRef(e.target.value)}
                                placeholder="UTR / Ref #"
                                className="h-7 text-[11px] w-28"
                              />
                              <Button
                                size="xs"
                                onClick={() =>
                                  patchMutation.mutate({
                                    adjustmentId: adj.id,
                                    status: "paid",
                                    payoutReference: payoutRef.trim() || undefined,
                                  })
                                }
                              >
                                Save
                              </Button>
                            </div>
                          ) : (
                            adj.payoutReference || "—"
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            {adj.status === "draft" && (
                              <>
                                <Button
                                  size="xs"
                                  variant="outline"
                                  className="gap-1"
                                  disabled={patchMutation.isPending}
                                  onClick={() =>
                                    patchMutation.mutate({
                                      adjustmentId: adj.id,
                                      status: "approved",
                                    })
                                  }
                                >
                                  <CheckCircle2 className="size-3" /> Approve
                                </Button>
                                <Button aria-label="Delete"
                                  size="icon"
                                  variant="ghost"
                                  className="size-7 text-rose-600"
                                  onClick={() => deleteMutation.mutate(adj.id)}
                                >
                                  <Trash2 className="size-3.5" />
                                </Button>
                              </>
                            )}
                            {adj.status === "approved" && payingId !== adj.id && (
                              <Button
                                size="xs"
                                variant="primary"
                                className="gap-1"
                                onClick={() => {
                                  setPayingId(adj.id);
                                  setPayoutRef("");
                                }}
                              >
                                <CreditCard className="size-3" /> Mark Paid
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
