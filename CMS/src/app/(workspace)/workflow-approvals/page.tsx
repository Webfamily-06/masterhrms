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
      const res = await api.get<any>('/api/v1/figma-suite/inbox/unified');
      const items = res?.items ?? res?.data?.items ?? (Array.isArray(res?.data) ? res.data : []);
      return Array.isArray(items) ? items.filter((it: any) => it?.source !== 'alert') : [];
    },
  });

  const decisionMut = useMutation({
    mutationFn: async ({
      id,
      source,
      action,
      comment,
    }: {
      id: string;
      source: string;
      action: "approve" | "reject";
      comment: string;
    }) => {
      return await api.post(`/api/v1/figma-suite/inbox/unified/${encodeURIComponent(source)}/${encodeURIComponent(id)}/decision`, {
        action,
        comment,
      });
    },
    onSuccess: (_, vars) => {
      toast.success(vars.action === "approve" ? "Approval recorded" : "Rejection recorded");
      queryClient.invalidateQueries({ queryKey: ['workflow-approvals-list'] });
      queryClient.invalidateQueries({ queryKey: ['figma-unified-inbox'] });
      setDecisionState((prev) => ({
        ...prev,
        completed: vars.action === "approve" ? "approved" : "rejected",
      }));
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Unable to record decision");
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

      <PageHeader title="Workflow Approval Center" description="Approve, reject, or review pending organizational requests across HR, attendance, leave, assets, and payroll." actions={<><Button variant="outline" size="sm" onClick={() => window.print()} className="gap-1.5">
          <Printer className="w-4 h-4" /> Print Approvals
        </Button></>} />

      <Card className="border-border">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40">
                <TableHead>Request</TableHead>
                <TableHead>Module</TableHead>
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
                  const isFinalized = ["APPROVED", "REJECTED", "RESOLVED", "CLOSED", "CANCELLED"].includes(statusLabel);
                  const isDisabled = isFinalized || l.actionable === false || statusLabel === "PENDING_PEER";
                  return (
                    <TableRow key={`${l.source || 'item'}-${l.id}`} className="cursor-pointer hover:bg-muted/40" onClick={() => setStatusModalLog(l)}>
                      <TableCell>
                        <div className="font-semibold text-foreground text-sm">{l.title || `REQ-${String(l.id || '').slice(0, 8)}`}</div>
                        {l.subtitle && <div className="text-xs text-muted-foreground">{l.subtitle}</div>}
                      </TableCell>
                      <TableCell className="font-medium text-xs">
                        <div>{l.module || l.source || 'Administrative Approval'}</div>
                        {l.department && <div className="text-muted-foreground">{l.department}</div>}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {l.createdAt ? new Date(l.createdAt).toLocaleDateString() : '—'}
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
                          {statusLabel.replace(/_/g, ' ')}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={isDisabled}
                            className="h-7 text-xs text-emerald-600 gap-1"
                            onClick={() => openDecision(l, "approve")}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={isDisabled}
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
            ? `${decisionState.log.title || decisionState.log.module || "Approval Request"} (${decisionState.log.module || decisionState.log.source || "workflow"})`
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
            source: decisionState.log.source || "workflow",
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
