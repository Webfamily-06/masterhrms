"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, unwrapArray } from "@/lib/api";
import { format } from "date-fns";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Trash2, Plus, CheckCircle2, Printer } from "lucide-react";
import { toast } from "sonner";

interface DisposalItem {
  reason?: string;
  asset?: { name?: string | null; assetTag?: string | null };
}

interface DisposalBatch {
  id: string;
  batchNumber: string;
  title: string;
  totalItemsCount?: number;
  totalBookValue?: number;
  status?: string;
  createdAt?: string;
  items?: DisposalItem[];
}

interface AssetRecord {
  id: string;
  assetTag?: string | null;
  name: string;
}

function getErrMsg(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

export default function AssetDisposalPage() {
  const qc = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    title: "",
    assetId: "",
    reason: "End of lifecycle retirement",
    disposalMethod: "e_waste_recycle",
    bookValue: "0",
    justification: "",
  });

  const { data: disposalsData = [], isLoading } = useQuery<DisposalBatch[]>({
    queryKey: ["asset-disposals"],
    queryFn: async () => {
      const res = await api.get<{ batches?: DisposalBatch[]; data?: { batches?: DisposalBatch[] } }>(
        "/api/v1/hr/assets/disposals"
      );
      return res?.batches || res?.data?.batches || unwrapArray<DisposalBatch>(res);
    },
  });

  const { data: assetsList = [] } = useQuery<AssetRecord[]>({
    queryKey: ["assets-for-disposal"],
    queryFn: async () => {
      try {
        const res = await api.get<{ assets?: AssetRecord[]; data?: { assets?: AssetRecord[] } }>(
          "/api/v1/hr/assets"
        );
        return res?.assets || res?.data?.assets || unwrapArray<AssetRecord>(res);
      } catch {
        return [];
      }
    },
  });

  const batches = disposalsData;

  const createBatchMutation = useMutation({
    mutationFn: async () => {
      return api.post("/api/v1/hr/assets/disposals", {
        title: form.title.trim() || "Asset Decommission Batch",
        justification: form.justification.trim(),
        items: form.assetId
          ? [
              {
                assetId: form.assetId,
                quantity: 1,
                reason: form.reason,
                disposalMethod: form.disposalMethod,
                bookValue: Number(form.bookValue) || 0,
              },
            ]
          : [],
      });
    },
    onSuccess: () => {
      toast.success("Disposal batch created.");
      setModalOpen(false);
      setForm({
        title: "",
        assetId: "",
        reason: "End of lifecycle retirement",
        disposalMethod: "e_waste_recycle",
        bookValue: "0",
        justification: "",
      });
      qc.invalidateQueries({ queryKey: ["asset-disposals"] });
      qc.invalidateQueries({ queryKey: ["assets-for-disposal"] });
    },
    onError: (err: unknown) => toast.error(getErrMsg(err, "Failed to create disposal batch.")),
  });

  const approveBatchMutation = useMutation({
    mutationFn: async (batchId: string) => api.post(`/api/v1/hr/assets/disposals/${batchId}/approve`, {}),
    onSuccess: () => {
      toast.success("Disposal batch approved and asset inventory updated.");
      qc.invalidateQueries({ queryKey: ["asset-disposals"] });
      qc.invalidateQueries({ queryKey: ["assets-for-disposal"] });
    },
    onError: (err: unknown) => toast.error(getErrMsg(err, "Failed to approve disposal batch.")),
  });

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Asset Decommissioning & Disposal"
        description="Create write-off batches, track environmental recycling methods, and finalize inventory retirement."
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => window.print()} className="gap-1.5">
              <Printer className="h-4 w-4" />
              Print Register
            </Button>
            <Button variant="primary" size="sm" onClick={() => setModalOpen(true)} className="gap-1.5">
              <Plus className="h-4 w-4" />
              New Disposal Batch
            </Button>
          </div>
        }
      />

      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardHeader>
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Trash2 className="h-4 w-4 text-primary" />
            Asset Disposal Batches ({batches.length})
          </CardTitle>
          <CardDescription className="text-xs">
            Live disposal batches persisted in the asset management registry.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="py-8 text-center text-xs text-muted-foreground">Loading disposal records...</div>
          ) : batches.length === 0 ? (
            <div className="py-10 text-center text-xs text-muted-foreground border border-dashed border-border rounded-lg">
              No asset disposal batches recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto border border-border/80 rounded-lg">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border/80">
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Batch Ref</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Title &amp; Items</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Book Value</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Date</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Status</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {batches.map((b) => {
                    const isApproved = String(b.status || "").toLowerCase() === "approved";
                    return (
                      <tr key={b.id} className="border-b border-border/60 last:border-0 hover:bg-muted/40 transition-colors text-xs">
                        <td className="p-3 font-mono font-semibold text-primary">{b.batchNumber}</td>
                        <td className="p-3">
                          <div className="font-medium text-foreground">{b.title}</div>
                          <div className="text-[11px] text-muted-foreground">
                            {(b.items || []).map((it) => it.asset?.name || it.reason).join(", ") || `${b.totalItemsCount ?? 0} item(s)`}
                          </div>
                        </td>
                        <td className="p-3 font-mono">{Number(b.totalBookValue || 0).toLocaleString()}</td>
                        <td className="p-3 text-muted-foreground">
                          {b.createdAt ? format(new Date(b.createdAt), "dd MMM yyyy") : "—"}
                        </td>
                        <td className="p-3">
                          <Badge variant={isApproved ? "success" : "warning"}>
                            {String(b.status || "draft").toUpperCase()}
                          </Badge>
                        </td>
                        <td className="p-3 text-right">
                          {!isApproved ? (
                            <Button
                              size="xs"
                              variant="outline"
                              disabled={approveBatchMutation.isPending}
                              onClick={() => approveBatchMutation.mutate(b.id)}
                              className="gap-1"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                              Approve Write-Off
                            </Button>
                          ) : (
                            <span className="text-[11px] text-muted-foreground">Finalized</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>New Asset Disposal Batch</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1">
              <Label className="text-xs">Batch Title</Label>
              <Input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g. Q4 Hardware Write-Off"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Asset to Decommission</Label>
              <Select value={form.assetId} onValueChange={(v) => setForm({ ...form, assetId: v })}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Select an asset from inventory" />
                </SelectTrigger>
                <SelectContent>
                  {assetsList.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.assetTag ? `${a.assetTag} — ` : ""}{a.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Disposal Method</Label>
                <Select
                  value={form.disposalMethod}
                  onValueChange={(v) => setForm({ ...form, disposalMethod: v })}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="e_waste_recycle">E-Waste Recycle</SelectItem>
                    <SelectItem value="scrap">Scrap Write-Off</SelectItem>
                    <SelectItem value="charity">Charitable Donation</SelectItem>
                    <SelectItem value="sale">Salvage Sale</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Remaining Book Value</Label>
                <Input
                  type="number"
                  min={0}
                  value={form.bookValue}
                  onChange={(e) => setForm({ ...form, bookValue: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Justification / Notes</Label>
              <Input
                value={form.justification}
                onChange={(e) => setForm({ ...form, justification: e.target.value })}
                placeholder="Reason for write-off..."
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={!form.assetId || createBatchMutation.isPending}
              onClick={() => createBatchMutation.mutate()}
            >
              {createBatchMutation.isPending ? "Creating..." : "Create Batch"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
