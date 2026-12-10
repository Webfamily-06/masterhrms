'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { BreadcrumbNav } from '@/components/ui/breadcrumb-nav';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  CheckCircle2,
  XCircle,
  Printer,
} from 'lucide-react';
import { toast } from 'sonner';

import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/system-states/empty-state";
import {
  ApprovalStatusCardModal,
  resolveApprovalVisualState,
  type ApprovalVisualState,
} from "@/components/approvals/approval-status-card";

export default function WorkflowApprovalsPage() {
  const queryClient = useQueryClient();
  const [decisionState, setDecisionState] = useState<{
    open: boolean;
    action: "approve" | "reject";
    log: any | null;
    completed: ApprovalVisualState | null;
  }>({ open: false, action: "approve", log: null, completed: null });
  const [remarks, setRemarks] = useState("");
  const [statusModalLog, setStatusModalLog] = useState<any | null>(null);

  const { data: logs = [], isLoading } = useQuery<any[]>({
    queryKey: ['workflow-approvals-list'],
    queryFn: async () => {
      const res = await api.get<any>('/api/workflows/logs?limit=50');
      return Array.isArray(res.data) ? res.data : res.data?.logs || res.data?.data || [];
    },
  });

  const decisionMut = useMutation({
    mutationFn: async ({ id, action, comment }: { id: string; action: "approve" | "reject"; comment: string }) => {
      return await api.post(`/api/v1/shared/approvals/${id}/${action}`, { comment, comments: comment });
    },
    onSuccess: (_, vars) => {
      toast.success(vars.action === "approve" ? "Workflow request approved" : "Workflow request rejected");
      queryClient.invalidateQueries({ queryKey: ['workflow-approvals-list'] });
      setDecisionState((prev) => ({
        ...prev,
        completed: vars.action === "approve" ? "approved" : "rejected",
      }));
    },
    onError: (err: any) => {
      toast.error(err?.message || "Unable to record decision");
    },
  });

  const openDecision = (log: any, action: "approve" | "reject") => {
    setRemarks("");
    setDecisionState({ open: true, action, log, completed: null });
  };

  const closeDecision = () => {
    setRemarks("");
    setDecisionState({ open: false, action: "approve", log: null, completed: null });
  };

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <BreadcrumbNav className="mb-2" />

      <PageHeader title="Workflow Approval Center" description="Approve, reject, or delegate pending organizational requests across departments." actions={<><Button variant="outline" size="sm" onClick={() => window.print()} className="gap-1.5">
          <Printer className="w-4 h-4" /> Print Approvals
        </Button></>} />

      <Card className="border-border">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40">
                <TableHead>Request Ref</TableHead>
                <TableHead>Workflow Domain</TableHead>
                <TableHead>Submitted On</TableHead>
                <TableHead className="text-center">Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={5} className="h-32 text-center text-muted-foreground">Loading approvals...</TableCell>
                </TableRow>
              ) : logs.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="h-32 text-center text-muted-foreground"><EmptyState compact title="No pending approvals requiring sign-off." description="" className="my-0 border-0 rounded-none bg-transparent" /></TableCell>
                </TableRow>
              ) : (
                logs.map((l) => {
                  const visualState = resolveApprovalVisualState(l.status || "PENDING");
                  const statusLabel = String(l.status || "PENDING").toUpperCase();
                  return (
                    <TableRow key={l.id} className="cursor-pointer hover:bg-muted/40" onClick={() => setStatusModalLog(l)}>
                      <TableCell className="font-mono font-semibold text-primary">REQ-{l.id.slice(0, 8)}</TableCell>
                      <TableCell className="font-medium">{l.module || l.rule?.name || 'Administrative Approval'}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {new Date(l.createdAt).toLocaleDateString()}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge
                          variant={
                            visualState === "approved"
                              ? "success"
                              : visualState === "rejected"
                              ? "destructive"
                              : "warning"
                          }
                        >
                          {statusLabel}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs text-emerald-600 gap-1"
                            onClick={() => openDecision(l, "approve")}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs text-rose-600 gap-1"
                            onClick={() => openDecision(l, "reject")}
                          >
                            <XCircle className="w-3.5 h-3.5" /> Reject
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </Card>

      {/* Animated Liquid Glass Approve / Reject Decision Modal */}
      <ApprovalStatusCardModal
        open={decisionState.open}
        onOpenChange={(open) => !open && closeDecision()}
        state={decisionState.completed || (decisionState.action === "approve" ? "approved" : "rejected")}
        title={
          decisionState.completed === "approved"
            ? "Application approved"
            : decisionState.completed === "rejected"
            ? "Application rejected"
            : decisionState.action === "approve"
            ? "Approve request"
            : "Reject request"
        }
        subtitle={
          decisionState.log
            ? `${decisionState.log.module || decisionState.log.rule?.name || "Administrative Approval"} (REQ-${String(decisionState.log.id || "").slice(0, 8)})`
            : undefined
        }
        primaryLabel={
          decisionState.completed
            ? "Done"
            : decisionState.action === "approve"
            ? "Approve"
            : "Reject"
        }
        primaryVariant={
          decisionState.completed
            ? "dark"
            : decisionState.action === "approve"
            ? "approve"
            : "reject"
        }
        primaryLoading={decisionMut.isPending}
        primaryDisabled={
          !decisionState.completed &&
          (decisionMut.isPending || (decisionState.action === "reject" && !remarks.trim()))
        }
        secondaryLabel={decisionState.completed ? undefined : "Cancel"}
        onSecondaryClick={closeDecision}
        onPrimaryClick={() => {
          if (decisionState.completed || !decisionState.log) {
            closeDecision();
            return;
          }
          decisionMut.mutate({
            id: decisionState.log.id,
            action: decisionState.action,
            comment: remarks.trim(),
          });
        }}
      >
        {!decisionState.completed ? (
          <Textarea
            rows={3}
            className="rounded-2xl"
            placeholder={
              decisionState.action === "reject"
                ? "Provide a reason for rejection (required)..."
                : "Add optional review remarks..."
            }
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
          />
        ) : undefined}
      </ApprovalStatusCardModal>

      {/* Animated Application Status Card */}
      <ApprovalStatusCardModal
        open={Boolean(statusModalLog)}
        onOpenChange={(open) => !open && setStatusModalLog(null)}
        state={resolveApprovalVisualState(statusModalLog?.status || "PENDING")}
        title={
          resolveApprovalVisualState(statusModalLog?.status || "PENDING") === "approved"
            ? "Application approved"
            : resolveApprovalVisualState(statusModalLog?.status || "PENDING") === "rejected"
            ? "Application rejected"
            : "Application pending"
        }
        subtitle={
          statusModalLog
            ? `${statusModalLog.module || statusModalLog.rule?.name || "Workflow Approval"} · REQ-${String(statusModalLog.id || "").slice(0, 8)}`
            : undefined
        }
        primaryLabel="Done"
        onPrimaryClick={() => setStatusModalLog(null)}
      />
    </div>
  );
}
