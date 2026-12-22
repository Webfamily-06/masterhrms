"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, unwrapArray } from "@/lib/api";
import { toast } from "sonner";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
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
import { AlertTriangle, CheckCircle2, Eye, MessageSquarePlus, RefreshCw, ShieldAlert } from "lucide-react";

function formatDate(val?: string | null) {
  if (!val) return "—";
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString();
}

function getEmployeeDisplayName(w: any): string {
  if (w.employeeName && String(w.employeeName).trim()) return w.employeeName;
  const full = `${w.employee?.firstName || ""} ${w.employee?.lastName || ""}`.trim();
  return full || "Employee";
}

export default function MeWarningsPage() {
  const queryClient = useQueryClient();
  const [viewWarning, setViewWarning] = useState<any | null>(null);
  const [appealWarning, setAppealWarning] = useState<any | null>(null);
  const [responseText, setResponseText] = useState("");

  const { data: warnings = [], isLoading, isFetching, refetch } = useQuery<any[]>({
    queryKey: ["me-lifecycle-warnings"],
    queryFn: async () => {
      const res: any = await api.get("/api/me/lifecycle/warnings");
      return unwrapArray<any>(res);
    },
  });

  const acknowledgeMutation = useMutation({
    mutationFn: async (id: string) => api.put(`/api/me/lifecycle/warnings/${id}/acknowledge`, {}),
    onSuccess: () => {
      toast.success("Warning notice acknowledged");
      queryClient.invalidateQueries({ queryKey: ["me-lifecycle-warnings"] });
      setViewWarning((prev: any) =>
        prev ? { ...prev, acknowledgedAt: new Date().toISOString() } : null
      );
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to acknowledge notice");
    },
  });

  const responseMutation = useMutation({
    mutationFn: async ({ id, response }: { id: string; response: string }) =>
      api.put(`/api/me/lifecycle/warnings/${id}/response`, { response }),
    onSuccess: () => {
      toast.success("Your explanation / appeal has been submitted to HR");
      setAppealWarning(null);
      setResponseText("");
      queryClient.invalidateQueries({ queryKey: ["me-lifecycle-warnings"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to submit explanation");
    },
  });

  const unacknowledgedCount = warnings.filter((w: any) => !w.acknowledgedAt).length;

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="My Warnings & Notices"
        description="Review official HR disciplinary notices, acknowledge receipt, or submit a formal written explanation or appeal."
        actions={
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
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Total Notices</p>
              <p className="text-2xl font-bold mt-0.5">{warnings.length}</p>
            </div>
            <ShieldAlert className="size-6 text-amber-500/80" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Pending Acknowledgement</p>
              <p className="text-2xl font-bold mt-0.5 text-amber-600">{unacknowledgedCount}</p>
            </div>
            <AlertTriangle className="size-6 text-rose-500/80" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Acknowledged</p>
              <p className="text-2xl font-bold mt-0.5 text-emerald-600">
                {warnings.length - unacknowledgedCount}
              </p>
            </div>
            <CheckCircle2 className="size-6 text-emerald-500/80" />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Issued Notices ({warnings.length})</CardTitle>
          <CardDescription className="text-xs">
            You can acknowledge receipt or record an explanation/appeal directly on any notice.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              Loading your warning notices...
            </div>
          ) : warnings.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <CheckCircle2 className="size-8 mx-auto text-emerald-500/70" />
              <p className="font-semibold text-sm text-foreground">Clean Disciplinary Record</p>
              <p className="text-xs text-muted-foreground">
                No disciplinary notices or warnings have been issued to your profile.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Employee</TableHead>
                    <TableHead>Subject &amp; Type</TableHead>
                    <TableHead>Severity</TableHead>
                    <TableHead>Warning Date</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {warnings.map((w: any) => {
                    const isAcked = Boolean(w.acknowledgedAt);
                    return (
                      <TableRow key={w.id}>
                        <TableCell>
                          <div className="font-semibold text-sm">{getEmployeeDisplayName(w)}</div>
                          {w.employee?.employeeCode && (
                            <div className="text-[11px] text-muted-foreground">
                              {w.employee.employeeCode}
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="font-medium text-sm">{w.subject}</div>
                          <div className="text-xs text-muted-foreground">
                            {w.warningType?.name || w.warningTypeName || "Disciplinary Notice"}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              ["final", "high", "critical"].includes(String(w.severity || "").toLowerCase())
                                ? "destructive"
                                : "secondary"
                            }
                            className="capitalize text-xs"
                          >
                            {w.severity || "written"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs tabular-nums">{formatDate(w.warningDate)}</TableCell>
                        <TableCell>
                          <div className="flex flex-col gap-1">
                            <Badge variant="outline" className="w-fit capitalize text-[11px]">
                              {w.status || "issued"}
                            </Badge>
                            {isAcked && (
                              <span className="text-[11px] text-emerald-600 flex items-center gap-1">
                                <CheckCircle2 className="size-3" /> Acknowledged
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setViewWarning(w)}
                              className="h-8 text-xs gap-1"
                            >
                              <Eye className="size-3.5" />
                              View
                            </Button>
                            {!isAcked && (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={acknowledgeMutation.isPending}
                                onClick={() => acknowledgeMutation.mutate(w.id)}
                                className="h-8 text-xs gap-1"
                              >
                                <CheckCircle2 className="size-3.5" />
                                Acknowledge
                              </Button>
                            )}
                            <Button
                              size="sm"
                              onClick={() => {
                                setAppealWarning(w);
                                setResponseText(w.employeeResponse || "");
                              }}
                              className="h-8 text-xs gap-1"
                            >
                              <MessageSquarePlus className="size-3.5" />
                              {w.employeeResponse ? "Update Appeal" : "Appeal / Respond"}
                            </Button>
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

      {/* View Warning Detail Dialog */}
      <Dialog open={Boolean(viewWarning)} onOpenChange={(o) => !o && setViewWarning(null)}>
        <DialogContent className="sm:max-w-lg rounded-xl">
          <DialogHeader>
            <DialogTitle>{viewWarning?.subject || "Warning Details"}</DialogTitle>
            <DialogDescription>
              Issued to {viewWarning ? getEmployeeDisplayName(viewWarning) : ""} on{" "}
              {formatDate(viewWarning?.warningDate)}
              {viewWarning?.warningBy ? ` by ${viewWarning.warningBy}` : ""}
            </DialogDescription>
          </DialogHeader>
          {viewWarning && (
            <div className="space-y-3 py-2 text-xs">
              <div className="p-3 rounded-lg bg-muted/40 space-y-1">
                <p className="text-muted-foreground font-semibold">Notice Details</p>
                <p className="text-foreground whitespace-pre-wrap leading-relaxed">
                  {viewWarning.description || "No additional details recorded."}
                </p>
              </div>
              {viewWarning.employeeResponse && (
                <div className="p-3 rounded-lg border border-primary/20 bg-primary/5 space-y-1">
                  <p className="text-primary font-semibold">Your Submitted Explanation / Appeal</p>
                  <p className="text-foreground whitespace-pre-wrap">{viewWarning.employeeResponse}</p>
                </div>
              )}
              {viewWarning.acknowledgedAt && (
                <p className="text-emerald-600 flex items-center gap-1.5">
                  <CheckCircle2 className="size-3.5" />
                  Acknowledged on {formatDate(viewWarning.acknowledgedAt)}
                </p>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setViewWarning(null)}>
              Close
            </Button>
            {viewWarning && !viewWarning.acknowledgedAt && (
              <Button
                size="sm"
                disabled={acknowledgeMutation.isPending}
                onClick={() => acknowledgeMutation.mutate(viewWarning.id)}
              >
                Acknowledge Notice
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Submit Response / Appeal Modal */}
      <Dialog open={Boolean(appealWarning)} onOpenChange={(o) => !o && setAppealWarning(null)}>
        <DialogContent className="sm:max-w-md rounded-xl">
          <DialogHeader>
            <DialogTitle>Submit Explanation / Appeal</DialogTitle>
            <DialogDescription>
              Record your formal response for &quot;{appealWarning?.subject}&quot;. HR will review your explanation.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label className="text-xs font-semibold">Your Explanation / Appeal *</Label>
            <Textarea
              rows={4}
              value={responseText}
              onChange={(e) => setResponseText(e.target.value)}
              placeholder="Provide context, supporting facts, or grounds for appeal..."
              className="text-xs"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setAppealWarning(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={!responseText.trim() || responseMutation.isPending}
              onClick={() =>
                appealWarning &&
                responseMutation.mutate({ id: appealWarning.id, response: responseText.trim() })
              }
            >
              {responseMutation.isPending ? "Submitting..." : "Submit Response"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
