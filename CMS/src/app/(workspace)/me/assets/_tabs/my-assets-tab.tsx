"use client";

import { useState, useMemo } from "react";
import { Link } from "@/src/lib/router-compat";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, unwrapArray } from "@/lib/api";
import { toast } from "sonner";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Laptop,
  CheckCircle2,
  Clock,
  Eye,
  Search,
  Send,
  ShieldCheck,
  RefreshCw,
} from "lucide-react";

function formatDate(val?: string | null) {
  if (!val) return "—";
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString();
}

export default function MeAssetsPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [detailAssignment, setDetailAssignment] = useState<any | null>(null);
  const [ackAssignment, setAckAssignment] = useState<any | null>(null);
  const [signatureName, setSignatureName] = useState("");

  const { data: assignments = [], isLoading, isFetching, refetch } = useQuery<any[]>({
    queryKey: ["me-assigned-assets"],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/me/assets");
      return unwrapArray<any>(res);
    },
  });

  // M-P1-15: Working Employee Asset Acknowledgement action
  const acknowledgeMutation = useMutation({
    mutationFn: async ({ assignmentId, signature }: { assignmentId: string; signature: string }) =>
      api.post(`/api/me/assets/assignments/${assignmentId}/acknowledge`, {
        signatureDataUrl: signature.trim() || "DIGITALLY_SIGNED",
      }),
    onSuccess: () => {
      toast.success("Asset receipt acknowledged successfully");
      setAckAssignment(null);
      setSignatureName("");
      queryClient.invalidateQueries({ queryKey: ["me-assigned-assets"] });
      queryClient.invalidateQueries({ queryKey: ["me-assets-dashboard"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to acknowledge asset");
    },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return assignments;
    return assignments.filter((item: any) => {
      const asset = item.asset || item;
      return (
        String(asset.name || "").toLowerCase().includes(q) ||
        String(asset.assetTag || "").toLowerCase().includes(q) ||
        String(asset.serialNumber || "").toLowerCase().includes(q) ||
        String(asset.categoryRel?.name || asset.category || "").toLowerCase().includes(q)
      );
    });
  }, [assignments, search]);

  const pendingAckCount = assignments.filter((a: any) => !a.acknowledgedAt).length;
  const ackedCount = assignments.length - pendingAckCount;

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="My Assigned Assets"
        description="View company hardware and equipment assigned to your custody, review specifications, and sign receipt acknowledgements."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              disabled={isFetching}
              className="h-9 text-xs gap-1.5"
            >
              <RefreshCw className={`size-3.5 ${isFetching ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Link to="/me/assets/requests">
              <Button size="sm" className="h-9 text-xs gap-1.5">
                <Send className="size-3.5" />
                Request Equipment
              </Button>
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Assigned Equipment</p>
              <p className="text-2xl font-bold mt-0.5">{assignments.length}</p>
            </div>
            <Laptop className="size-6 text-primary/70" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Pending Acknowledgement</p>
              <p className="text-2xl font-bold mt-0.5 text-amber-600">{pendingAckCount}</p>
            </div>
            <Clock className="size-6 text-amber-500/80" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Acknowledged Custody</p>
              <p className="text-2xl font-bold mt-0.5 text-emerald-600">{ackedCount}</p>
            </div>
            <CheckCircle2 className="size-6 text-emerald-500/80" />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4">
          <div>
            <CardTitle className="text-base">Equipment in My Custody ({filtered.length})</CardTitle>
            <CardDescription className="text-xs">
              Acknowledge receipt for newly issued devices to complete IT onboarding compliance.
            </CardDescription>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tag, model, or serial..."
              className="pl-9 h-9 text-xs"
            />
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {isLoading ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              Loading your assigned assets...
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-12 px-4 text-center space-y-2">
              <Laptop className="size-8 mx-auto text-muted-foreground/60" />
              <p className="font-semibold text-sm text-foreground">No company assets assigned yet</p>
              <p className="text-xs text-muted-foreground">
                Need a laptop, monitor, or work accessory? Submit a requisition to IT.
              </p>
              <Link to="/me/assets/requests">
                <Button variant="outline" size="sm" className="mt-2 text-xs">
                  Submit Equipment Request
                </Button>
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Asset &amp; Tag</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Serial Number</TableHead>
                    <TableHead>Assigned On</TableHead>
                    <TableHead>Condition</TableHead>
                    <TableHead>Custody Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((item: any) => {
                    const asset = item.asset || item;
                    const isAcked = Boolean(item.acknowledgedAt);
                    return (
                      <TableRow key={item.id}>
                        <TableCell>
                          <div className="flex items-center gap-2.5">
                            <div className="size-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                              <Laptop className="size-4" />
                            </div>
                            <div>
                              <div className="font-semibold text-sm text-foreground">
                                {asset.name || asset.title || "Company Asset"}
                              </div>
                              <div className="text-[11px] text-muted-foreground tabular-nums">
                                {asset.assetTag || "No Tag"}
                              </div>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-xs">
                            {asset.categoryRel?.name || asset.category || "IT Hardware"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs font-mono text-muted-foreground">
                          {asset.serialNumber || "—"}
                        </TableCell>
                        <TableCell className="text-xs tabular-nums">
                          {formatDate(item.assignedAt)}
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary" className="capitalize text-xs">
                            {item.conditionOnAssign || asset.condition || "good"}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {isAcked ? (
                            <Badge className="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border-emerald-200 text-xs gap-1">
                              <CheckCircle2 className="size-3" />
                              Acknowledged
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/30 dark:text-amber-300 text-xs gap-1">
                              <Clock className="size-3" />
                              Signature Pending
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setDetailAssignment(item)}
                              className="h-8 text-xs gap-1"
                            >
                              <Eye className="size-3.5" />
                              Details
                            </Button>
                            {!isAcked && (
                              <Button
                                size="sm"
                                onClick={() => {
                                  setAckAssignment(item);
                                  setSignatureName("");
                                }}
                                className="h-8 text-xs gap-1 bg-primary hover:bg-primary/90 text-primary-foreground"
                              >
                                <ShieldCheck className="size-3.5" />
                                Acknowledge Asset
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Asset Detail Dialog (in-page, never routes to /hr/assets/:id) */}
      <Dialog open={Boolean(detailAssignment)} onOpenChange={(o) => !o && setDetailAssignment(null)}>
        <DialogContent className="sm:max-w-lg rounded-xl">
          <DialogHeader>
            <DialogTitle>{detailAssignment?.asset?.name || "Asset Details"}</DialogTitle>
            <DialogDescription>
              Tag: {detailAssignment?.asset?.assetTag || "—"} · Serial:{" "}
              {detailAssignment?.asset?.serialNumber || "—"}
            </DialogDescription>
          </DialogHeader>
          {detailAssignment && (
            <div className="grid grid-cols-2 gap-3 py-2 text-xs">
              <div className="p-3 rounded-lg bg-muted/40">
                <p className="text-muted-foreground">Category</p>
                <p className="font-semibold mt-0.5">
                  {detailAssignment.asset?.categoryRel?.name || detailAssignment.asset?.category || "IT Hardware"}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-muted/40">
                <p className="text-muted-foreground">Condition on Assign</p>
                <p className="font-semibold mt-0.5 capitalize">
                  {detailAssignment.conditionOnAssign || detailAssignment.asset?.condition || "Good"}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-muted/40">
                <p className="text-muted-foreground">Assigned Date</p>
                <p className="font-semibold mt-0.5">{formatDate(detailAssignment.assignedAt)}</p>
              </div>
              <div className="p-3 rounded-lg bg-muted/40">
                <p className="text-muted-foreground">Acknowledgement</p>
                <p className="font-semibold mt-0.5">
                  {detailAssignment.acknowledgedAt
                    ? `Signed on ${formatDate(detailAssignment.acknowledgedAt)}`
                    : "Pending your confirmation"}
                </p>
              </div>
              {detailAssignment.notes && (
                <div className="col-span-2 p-3 rounded-lg bg-muted/40">
                  <p className="text-muted-foreground">Assignment Notes</p>
                  <p className="mt-0.5 text-foreground">{detailAssignment.notes}</p>
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setDetailAssignment(null)}>
              Close
            </Button>
            {detailAssignment && !detailAssignment.acknowledgedAt && (
              <Button
                size="sm"
                onClick={() => {
                  const target = detailAssignment;
                  setDetailAssignment(null);
                  setAckAssignment(target);
                }}
              >
                Acknowledge Receipt
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Acknowledge Asset Modal */}
      <Dialog open={Boolean(ackAssignment)} onOpenChange={(o) => !o && setAckAssignment(null)}>
        <DialogContent variant="modal" className="sm:max-w-md rounded-xl">
          <DialogHeader>
            <DialogTitle>Acknowledge Asset Receipt</DialogTitle>
            <DialogDescription>
              Confirm that you have received{" "}
              <strong>{ackAssignment?.asset?.name || "this asset"}</strong> (
              {ackAssignment?.asset?.assetTag || "assigned equipment"}) in good working condition.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Digital Signature (Your Full Name)</Label>
              <Input
                value={signatureName}
                onChange={(e) => setSignatureName(e.target.value)}
                placeholder="Type your name to sign receipt..."
                className="h-9 text-xs"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setAckAssignment(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={acknowledgeMutation.isPending}
              onClick={() =>
                ackAssignment &&
                acknowledgeMutation.mutate({
                  assignmentId: ackAssignment.id,
                  signature: signatureName || "DIGITALLY_SIGNED",
                })
              }
            >
              {acknowledgeMutation.isPending ? "Signing..." : "Confirm & Acknowledge"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
