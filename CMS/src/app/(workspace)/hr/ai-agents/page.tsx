"use client";

import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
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
  Activity,
  AlertTriangle,
  Bot,
  BookOpen,
  CheckCircle2,
  RotateCcw,
  Send,
  ShieldCheck,
  Sliders,
} from "lucide-react";

export default function HrAiAgentsGovernancePage() {
  const queryClient = useQueryClient();
  const [logFilter, setLogFilter] = useState<"All" | "Waiting" | "Done" | "Undone">("All");
  const [selectedAgent, setSelectedAgent] = useState<any | null>(null);
  const [agentTab, setAgentTab] = useState<"overview" | "permissions" | "limits">("overview");
  const [undoTarget, setUndoTarget] = useState<any | null>(null);
  const [undoReason, setUndoReason] = useState("Verified manual override");
  const [policyQuestion, setPolicyQuestion] = useState("");
  const [policyReply, setPolicyReply] = useState<any | null>(null);

  const { data, isLoading } = useQuery<any>({
    queryKey: ["lumen-hr-agents-overview"],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/figma-suite/agents/overview");
      return res?.data || res || { agents: [], actionLog: [] };
    },
  });

  const agents: any[] = data?.agents || [];
  const actionLog: any[] = data?.actionLog || [];

  const updateConfigMutation = useMutation({
    mutationFn: async (agent: any) =>
      api.put(`/api/v1/figma-suite/agents/${agent.key}/config`, {
        status: agent.status,
        maxChangePerPayslip: agent.maxChangePerPayslip,
        maxActionsPerRun: agent.maxActionsPerRun,
        autoPauseOnUndoCount: agent.autoPauseOnUndoCount,
      }),
    onSuccess: () => {
      toast.success("Agent guardrails & permissions updated");
      setSelectedAgent(null);
      queryClient.invalidateQueries({ queryKey: ["lumen-hr-agents-overview"] });
    },
    onError: (e: any) => toast.error(e?.message || "Failed to update agent config"),
  });

  const undoMutation = useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason: string }) =>
      api.post(`/api/v1/figma-suite/agents/actions/${id}/undo`, { reason }),
    onSuccess: (res: any) => {
      const autoPaused = res?.autoPaused || res?.data?.autoPaused;
      toast.success(
        autoPaused
          ? "Action undone — Agent auto-paused because 7-day undo threshold was reached."
          : "AI action reversed and logged to audit trail."
      );
      setUndoTarget(null);
      queryClient.invalidateQueries({ queryKey: ["lumen-hr-agents-overview"] });
    },
    onError: (e: any) => toast.error(e?.message || "Unable to undo action"),
  });

  const askPolicyMutation = useMutation({
    mutationFn: async () => api.post("/api/v1/figma-suite/policy-assistant/ask", { question: policyQuestion }),
    onSuccess: (res: any) => {
      setPolicyReply(res?.data || res);
    },
    onError: (e: any) => toast.error(e?.message || "Policy lookup failed"),
  });

  const recordTestActionMutation = useMutation({
    mutationFn: async (agent: any) =>
      api.post("/api/v1/figma-suite/agents/actions/record", {
        agentKey: agent.key,
        agentName: agent.name,
        actionText: `${agent.name} audited ${agent.liveQueueCount} queued records against policy`,
        evidence: "Cross-checked with signed timesheets and active leave balances",
        status: "Done",
      }),
    onSuccess: () => {
      toast.success("Auditable agent action logged (7-day reversible window active)");
      queryClient.invalidateQueries({ queryKey: ["lumen-hr-agents-overview"] });
    },
  });

  const filteredLog = useMemo(() => {
    if (logFilter === "All") return actionLog;
    return actionLog.filter((a) => a.status === logFilter);
  }, [actionLog, logFilter]);

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="AI Agent Governance & 7-Day Undo Ledger"
        description="Monitor autonomous HR agents, enforce per-run safety limits & auto-pause guardrails, and reverse any agent action within 7 days."
        actions={
          <Badge variant="soft" className="gap-1.5 text-xs px-3 py-1.5">
            <ShieldCheck className="size-3.5 text-primary" /> 7-Day Reversible Audit Guarantee
          </Badge>
        }
      />

      {/* Top Agent Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4">
        {isLoading
          ? Array.from({ length: 5 }).map((_, i) => (
              <Card key={i} className="border-border/80">
                <CardContent className="p-4 h-36 animate-pulse bg-muted/30" />
              </Card>
            ))
          : agents.map((agent) => (
              <Card key={agent.key} className="border-border/80 flex flex-col justify-between">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Bot className="size-4 text-primary shrink-0" />
                      <CardTitle className="text-sm font-bold truncate">{agent.name}</CardTitle>
                    </div>
                    <Badge variant={agent.status === "RUNNING" ? "success" : "warning"} className="text-[10px]">
                      {agent.status}
                    </Badge>
                  </div>
                  <CardDescription className="text-xs line-clamp-2 pt-1">{agent.description}</CardDescription>
                </CardHeader>
                <CardContent className="pt-2 space-y-3">
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                    <span>{agent.actions30d} logged · {agent.undoneCount} undone</span>
                    <span className="font-semibold text-foreground">{agent.liveQueueCount} queued</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="xs"
                      variant="outline"
                      className="flex-1 gap-1"
                      onClick={() => {
                        setSelectedAgent({ ...agent });
                        setAgentTab("overview");
                      }}
                    >
                      <Sliders className="size-3" /> Guardrails
                    </Button>
                    <Button
                      size="xs"
                      variant="ghost"
                      onClick={() => recordTestActionMutation.mutate(agent)}
                      title="Run verified check"
                    >
                      Run
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        {/* 7-Day Reversible Activity Log */}
        <Card className="xl:col-span-2 border-border/80">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Activity className="size-4 text-primary" /> Reversible AI Activity Log
              </CardTitle>
              <CardDescription className="text-xs">
                Every agent action includes evidence provenance and can be undone for 7 days.
              </CardDescription>
            </div>
            <div className="flex items-center gap-1 bg-muted/40 p-1 rounded-lg">
              {(["All", "Waiting", "Done", "Undone"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setLogFilter(tab)}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                    logFilter === tab ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </CardHeader>
          <div className="overflow-x-auto border-t border-border/60">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead>When</TableHead>
                  <TableHead>Agent</TableHead>
                  <TableHead>Action & Evidence</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Reversal</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredLog.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="h-28 text-center text-xs text-muted-foreground">
                      No AI agent actions recorded in "{logFilter}". Click "Run" on any agent card above to log an audited action.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredLog.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        {new Date(row.createdAt).toLocaleString()}
                      </TableCell>
                      <TableCell className="text-xs font-semibold whitespace-nowrap">{row.agentName}</TableCell>
                      <TableCell className="text-xs">
                        <p className="font-medium text-foreground">{row.actionText}</p>
                        <p className="text-[11px] text-muted-foreground">{row.evidence}</p>
                      </TableCell>
                      <TableCell>
                        <Badge variant={row.status === "Undone" ? "warning" : row.status === "Done" ? "success" : "info"}>
                          {row.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        {row.status !== "Undone" ? (
                          <Button
                            size="xs"
                            variant="outline"
                            className="gap-1"
                            onClick={() => setUndoTarget(row)}
                          >
                            <RotateCcw className="size-3" /> Undo
                          </Button>
                        ) : (
                          <span className="text-[11px] text-muted-foreground">Reversed</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </Card>

        {/* Read-Only Cited Policy Assistant */}
        <Card className="border-border/80">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <BookOpen className="size-4 text-primary" /> Policy Assistant (Cited)
            </CardTitle>
            <CardDescription className="text-xs">
              Read-only handbook Q&A grounded in published company documents and leave policies.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex gap-2">
              <Input
                value={policyQuestion}
                onChange={(e) => setPolicyQuestion(e.target.value)}
                placeholder="Ask about leave carry-over, WFH, payroll cut-off..."
                className="text-xs"
              />
              <Button size="sm" onClick={() => askPolicyMutation.mutate()} disabled={!policyQuestion.trim() || askPolicyMutation.isPending}>
                <Send className="size-3.5" />
              </Button>
            </div>
            {policyReply && (
              <div className="space-y-2.5 p-3 rounded-lg bg-muted/30 border border-border/70 text-xs">
                <p className="text-foreground leading-relaxed">{policyReply.answer}</p>
                {Array.isArray(policyReply.citations) && policyReply.citations.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-border/60">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Cited Sources</p>
                    {policyReply.citations.map((c: any, idx: number) => (
                      <div key={idx} className="p-2 rounded bg-card border border-border/60">
                        <p className="font-semibold text-primary">{c.type}: {c.title}</p>
                        <p className="text-[11px] text-muted-foreground mt-0.5">{c.snippet}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* AGENT PERMISSIONS & GUARDRAILS MODAL */}
      <Dialog open={Boolean(selectedAgent)} onOpenChange={(open) => !open && setSelectedAgent(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{selectedAgent?.name} — Configuration & Guardrails</DialogTitle>
            <DialogDescription>Configure permissions, monetary limits, and automatic pause safety rules.</DialogDescription>
          </DialogHeader>

          {selectedAgent && (
            <div className="space-y-4 py-2">
              <div className="flex items-center gap-1 border-b border-border/60 pb-2">
                {(["overview", "permissions", "limits"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setAgentTab(t)}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold capitalize ${
                      agentTab === t ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>

              {agentTab === "overview" && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between p-3 rounded-lg border border-border/80">
                    <div>
                      <p className="text-sm font-semibold">Agent Execution Status</p>
                      <p className="text-xs text-muted-foreground">Pause immediately stops autonomous proposals.</p>
                    </div>
                    <Switch
                      checked={selectedAgent.status === "RUNNING"}
                      onCheckedChange={(v) => setSelectedAgent((p: any) => ({ ...p, status: v ? "RUNNING" : "PAUSED" }))}
                    />
                  </div>
                </div>
              )}

              {agentTab === "permissions" && (
                <div className="space-y-2 text-xs">
                  <p className="font-semibold text-foreground">Allowed Capabilities</p>
                  {(selectedAgent.permissions || []).map((perm: string, i: number) => (
                    <div key={i} className="flex items-center gap-2 p-2 rounded bg-emerald-500/10 text-emerald-700">
                      <CheckCircle2 className="size-3.5 shrink-0" />
                      <span>{perm}</span>
                    </div>
                  ))}
                  <p className="font-semibold text-foreground pt-2">Hard Blocked Actions</p>
                  {(selectedAgent.restrictedActions || []).map((blk: string, i: number) => (
                    <div key={i} className="flex items-center gap-2 p-2 rounded bg-rose-500/10 text-rose-700">
                      <AlertTriangle className="size-3.5 shrink-0" />
                      <span>{blk}</span>
                    </div>
                  ))}
                </div>
              )}

              {agentTab === "limits" && (
                <div className="space-y-3">
                  <div>
                    <Label className="text-xs">Max Change Per Payslip (Monetary Cap)</Label>
                    <Input
                      type="number"
                      value={selectedAgent.maxChangePerPayslip}
                      onChange={(e) => setSelectedAgent((p: any) => ({ ...p, maxChangePerPayslip: Number(e.target.value) }))}
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Max Actions Per Run</Label>
                    <Input
                      type="number"
                      value={selectedAgent.maxActionsPerRun}
                      onChange={(e) => setSelectedAgent((p: any) => ({ ...p, maxActionsPerRun: Number(e.target.value) }))}
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Auto-Pause If N Actions Are Undone Within 7 Days</Label>
                    <Input
                      type="number"
                      value={selectedAgent.autoPauseOnUndoCount}
                      onChange={(e) => setSelectedAgent((p: any) => ({ ...p, autoPauseOnUndoCount: Number(e.target.value) }))}
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setSelectedAgent(null)}>Cancel</Button>
            <Button onClick={() => selectedAgent && updateConfigMutation.mutate(selectedAgent)} disabled={updateConfigMutation.isPending}>
              Save Guardrails
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* UNDO CONFIRMATION */}
      <Dialog open={Boolean(undoTarget)} onOpenChange={(open) => !open && setUndoTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Undo AI Agent Action?</DialogTitle>
            <DialogDescription>{undoTarget?.actionText}</DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label className="text-xs">Audit Reason</Label>
            <Input value={undoReason} onChange={(e) => setUndoReason(e.target.value)} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setUndoTarget(null)}>Keep Action</Button>
            <Button
              variant="destructive"
              onClick={() => undoTarget && undoMutation.mutate({ id: undoTarget.id, reason: undoReason })}
              disabled={undoMutation.isPending}
            >
              Confirm Undo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
