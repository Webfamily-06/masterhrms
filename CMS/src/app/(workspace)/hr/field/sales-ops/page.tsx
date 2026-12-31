'use client';
import { DatePickerInput } from "@/components/ui/date-picker-input";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useWorkspaceSettings } from "@/src/context/workspace-settings-context";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { EmptyState } from "@/components/system-states";

type TabKey = "tasks" | "routes" | "collections" | "targets";

export default function FieldSalesOpsHubPage() {
  const queryClient = useQueryClient();
  const { formatCurrency } = useWorkspaceSettings();
  const fmtCurrency = (v: number) => formatCurrency(v || 0);
  const [tab, setTab] = useState<TabKey>("tasks");
  const [feedback, setFeedback] = useState<{ type: "success" | "danger"; text: string } | null>(null);

  // Field Task Form
  const [taskTitle, setTaskTitle] = useState("");
  const [taskEmpId, setTaskEmpId] = useState("");
  const [taskClient, setTaskClient] = useState("");
  const [taskPriority, setTaskPriority] = useState("medium");

  // Journey Plan Form
  const [planTitle, setPlanTitle] = useState("");
  const [planEmpId, setPlanEmpId] = useState("");
  const [planDate, setPlanDate] = useState(new Date().toISOString().slice(0, 10));
  const [planStopsText, setPlanStopsText] = useState("");

  // Payment Collection Form
  const [colEmpId, setColEmpId] = useState("");
  const [colClient, setColClient] = useState("");
  const [colAmount, setColAmount] = useState("");
  const [colMode, setColMode] = useState("upi");
  const [colRef, setColRef] = useState("");

  // Sales Target Form
  const [tgtEmpId, setTgtEmpId] = useState("");
  const [tgtPeriod, setTgtPeriod] = useState(new Date().toISOString().slice(0, 7));
  const [tgtType, setTgtType] = useState("revenue");
  const [tgtValue, setTgtValue] = useState("");
  const [tgtAchieved, setTgtAchieved] = useState("0");

  const tasksQuery = useQuery<{ tasks: any[]; employees: Array<{ id: string; name: string }> }>({
    queryKey: ["field-ops-tasks"],
    queryFn: async () => {
      const res: any = await api.get("/v1/field-ops/tasks");
      const d = res?.data || res || {};
      return { tasks: d.tasks || [], employees: d.employees || [] };
    },
  });

  const routesQuery = useQuery<any[]>({
    queryKey: ["field-ops-routes"],
    queryFn: async () => {
      const res: any = await api.get("/v1/field-ops/journey-plans");
      return res?.journeyPlans || res?.data?.journeyPlans || [];
    },
  });

  const collectionsQuery = useQuery<any[]>({
    queryKey: ["field-ops-collections"],
    queryFn: async () => {
      const res: any = await api.get("/v1/field-ops/collections");
      return res?.collections || res?.data?.collections || [];
    },
  });

  const targetsQuery = useQuery<any[]>({
    queryKey: ["field-ops-targets"],
    queryFn: async () => {
      const res: any = await api.get("/v1/field-ops/sales-targets");
      return res?.salesTargets || res?.data?.salesTargets || [];
    },
  });

  const employees = tasksQuery.data?.employees || [];

  const createTask = useMutation({
    mutationFn: () =>
      api.post("/v1/field-ops/tasks", {
        title: taskTitle,
        assignedEmployeeId: taskEmpId || undefined,
        clientName: taskClient || undefined,
        priority: taskPriority,
      }),
    onSuccess: () => {
      setFeedback({ type: "success", text: "Field task assigned." });
      setTaskTitle("");
      setTaskClient("");
      queryClient.invalidateQueries({ queryKey: ["field-ops-tasks"] });
    },
    onError: (e: any) => setFeedback({ type: "danger", text: e?.response?.data?.error || e?.message || "Failed to create task." }),
  });

  const updateTaskStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => api.patch(`/v1/field-ops/tasks/${id}/status`, { status }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["field-ops-tasks"] }),
  });

  const deleteTask = useMutation({
    mutationFn: (id: string) => api.delete(`/v1/field-ops/tasks/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["field-ops-tasks"] }),
  });

  const createPlan = useMutation({
    mutationFn: () => {
      const stops = planStopsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .map((name, idx) => ({ order: idx + 1, name, status: "pending" }));
      return api.post("/v1/field-ops/journey-plans", {
        title: planTitle,
        employeeId: planEmpId,
        planDate,
        stops,
      });
    },
    onSuccess: () => {
      setFeedback({ type: "success", text: "Journey beat plan created." });
      setPlanTitle("");
      setPlanStopsText("");
      queryClient.invalidateQueries({ queryKey: ["field-ops-routes"] });
    },
    onError: (e: any) => setFeedback({ type: "danger", text: e?.response?.data?.error || e?.message || "Failed to create journey plan." }),
  });

  const deletePlan = useMutation({
    mutationFn: (id: string) => api.delete(`/v1/field-ops/journey-plans/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["field-ops-routes"] }),
  });

  const createCollection = useMutation({
    mutationFn: () =>
      api.post("/v1/field-ops/collections", {
        employeeId: colEmpId || undefined,
        clientName: colClient,
        amount: Number(colAmount),
        paymentMode: colMode,
        referenceNo: colRef || undefined,
      }),
    onSuccess: () => {
      setFeedback({ type: "success", text: "Field payment collection recorded." });
      setColClient("");
      setColAmount("");
      setColRef("");
      queryClient.invalidateQueries({ queryKey: ["field-ops-collections"] });
    },
    onError: (e: any) => setFeedback({ type: "danger", text: e?.response?.data?.error || e?.message || "Failed to record collection." }),
  });

  const verifyCollection = useMutation({
    mutationFn: ({ id, status }: { id: string; status: "verified" | "rejected" }) =>
      api.patch(`/v1/field-ops/collections/${id}/verify`, { status }),
    onSuccess: (_res, vars) => {
      setFeedback({
        type: "success",
        text:
          vars.status === "verified"
            ? "Collection verified and synced to Accounting Posting History."
            : "Payment collection rejected.",
      });
      queryClient.invalidateQueries({ queryKey: ["field-ops-collections"] });
    },
    onError: (e: any) =>
      setFeedback({
        type: "danger",
        text: e?.response?.data?.error || e?.message || "Failed to update payment collection status.",
      }),
  });

  const createTarget = useMutation({
    mutationFn: () =>
      api.post("/v1/field-ops/sales-targets", {
        employeeId: tgtEmpId || undefined,
        periodType: "monthly",
        periodLabel: tgtPeriod,
        targetType: tgtType,
        targetValue: Number(tgtValue),
        achievedValue: Number(tgtAchieved || 0),
      }),
    onSuccess: () => {
      setFeedback({ type: "success", text: "Sales target created." });
      setTgtValue("");
      setTgtAchieved("0");
      queryClient.invalidateQueries({ queryKey: ["field-ops-targets"] });
    },
    onError: (e: any) => setFeedback({ type: "danger", text: e?.response?.data?.error || e?.message || "Failed to create sales target." }),
  });

  const bumpTarget = useMutation({
    mutationFn: ({ id, achievedValue }: { id: string; achievedValue: number }) =>
      api.patch(`/v1/field-ops/sales-targets/${id}`, { achievedValue }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["field-ops-targets"] }),
  });

  const deleteTarget = useMutation({
    mutationFn: (id: string) => api.delete(`/v1/field-ops/sales-targets/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["field-ops-targets"] }),
  });

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Field Tasks, Journey Plans, Collections & Sales Targets"
        description="Unified field execution suite covering Field Task assignments, Journey Plan beat routes, Payment Collection verification, and Sales Target tracking."
      />

      {feedback && (
        <Alert variant={feedback.type} dismissible onDismiss={() => setFeedback(null)}>
          {feedback.text}
        </Alert>
      )}

      <div className="flex flex-wrap gap-2 border-b border-border/80 pb-3">
        {[
          { key: "tasks" as TabKey, label: "Field Tasks", icon: "ph-clipboard-text", count: (tasksQuery.data?.tasks || []).length },
          { key: "routes" as TabKey, label: "Journey Plans", icon: "ph-map-trifold", count: (routesQuery.data || []).length },
          { key: "collections" as TabKey, label: "Payment Collections", icon: "ph-money", count: (collectionsQuery.data || []).length },
          { key: "targets" as TabKey, label: "Sales Targets", icon: "ph-target", count: (targetsQuery.data || []).length },
        ].map((t) => (
          <Button
            key={t.key}
            type="button"
            size="sm"
            variant={tab === t.key ? "primary" : "outline"}
            onClick={() => setTab(t.key)}
          >
            <i className={`ph ${t.icon} mr-1.5`} />
            {t.label}
            <span className="ml-1.5 px-1.5 py-0.2 rounded-full text-[10px] bg-black/10 dark:bg-white/15">{t.count}</span>
          </Button>
        ))}
      </div>

      {/* TAB 1: FIELD TASKS */}
      {tab === "tasks" && (
        <div className="space-y-6">
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold">Assign New Field Task</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-6 gap-3 items-end">
              <div className="md:col-span-2 space-y-1">
                <label className="text-xs font-medium">Task Title *</label>
                <Input value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} placeholder="On-site hardware audit" className="h-9 text-sm" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium">Assign To</label>
                <select value={taskEmpId} onChange={(e) => setTaskEmpId(e.target.value)} className="w-full h-9 rounded-lg border border-border bg-background px-2.5 text-sm">
                  <option value="">Unassigned</option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium">Client / Site</label>
                <Input value={taskClient} onChange={(e) => setTaskClient(e.target.value)} placeholder="Metro Retail" className="h-9 text-sm" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium">Priority</label>
                <select
                  aria-label="Task Priority"
                  value={taskPriority}
                  onChange={(e) => setTaskPriority(e.target.value)}
                  className="w-full h-9 rounded-lg border border-border bg-background px-2.5 text-sm"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>
              <Button type="button" size="sm" variant="primary" onClick={() => createTask.mutate()} disabled={!taskTitle.trim() || createTask.isPending}>
                <i className="ph ph-plus mr-1.5" />
                Assign Task
              </Button>
            </CardContent>
          </Card>

          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardContent className="p-0">
              {tasksQuery.isLoading ? (
                <div className="p-8 text-center text-xs text-muted-foreground">Loading field tasks...</div>
              ) : tasksQuery.isError ? (
                <div className="p-4">
                  <Alert variant="ghost-danger">
                    <div className="flex items-center justify-between gap-2 w-full">
                      <span className="text-xs">{(tasksQuery.error as any)?.message || "Failed to load field tasks."}</span>
                      <Button type="button" size="xs" variant="outline" onClick={() => tasksQuery.refetch()}>Retry</Button>
                    </div>
                  </Alert>
                </div>
              ) : (tasksQuery.data?.tasks || []).length === 0 ? (
                <div className="p-6">
                  <EmptyState illustration="assignments" title="No field tasks assigned" description="Dispatch location-tagged tasks to field executives and track check-in to completion." />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr>
                        <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Task / Client</th>
                        <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Assignee</th>
                        <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Status</th>
                        <th className="bg-muted/50 text-right text-[11px] uppercase tracking-wider text-muted-foreground p-3">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {(tasksQuery.data?.tasks || []).map((t: any) => (
                        <tr key={t.id} className="hover:bg-muted/40 transition-colors">
                          <td className="p-3">
                            <div className="font-medium text-foreground">{t.title}</div>
                            <div className="text-xs text-muted-foreground">{t.clientName || "General"}</div>
                          </td>
                          <td className="p-3 text-muted-foreground">{t.assignedEmployeeName}</td>
                          <td className="p-3">
                            <Badge variant={t.status === "completed" ? "success" : t.status === "in_progress" ? "warning" : "soft"}>
                              {t.status}
                            </Badge>
                          </td>
                          <td className="p-3 text-right space-x-1.5">
                            {t.status === "new" && (
                              <Button type="button" size="xs" variant="outline" onClick={() => updateTaskStatus.mutate({ id: t.id, status: "in_progress" })}>
                                Start
                              </Button>
                            )}
                            {t.status !== "completed" && (
                              <Button type="button" size="xs" variant="success" onClick={() => updateTaskStatus.mutate({ id: t.id, status: "completed" })}>
                                Complete
                              </Button>
                            )}
                            <Button type="button" size="xs" variant="destructive" onClick={() => deleteTask.mutate(t.id)}>
                              <i className="ph ph-trash" />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 2: JOURNEY PLANS */}
      {tab === "routes" && (
        <div className="space-y-6">
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold">Build Daily Beat / Journey Plan</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
              <div className="space-y-1">
                <label className="text-xs font-medium">Route Title *</label>
                <Input value={planTitle} onChange={(e) => setPlanTitle(e.target.value)} placeholder="North Zone Beat" className="h-9 text-sm" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium">Field Rep *</label>
                <select value={planEmpId} onChange={(e) => setPlanEmpId(e.target.value)} className="w-full h-9 rounded-lg border border-border bg-background px-2.5 text-sm">
                  <option value="">Select rep...</option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium">Plan Date *</label>
                <DatePickerInput value={planDate} onChange={(e) => setPlanDate(e.target.value)} className="w-full h-9 rounded-lg border border-border bg-background px-2.5 text-sm" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium">Stops (comma separated)</label>
                <Input value={planStopsText} onChange={(e) => setPlanStopsText(e.target.value)} placeholder="Dealer A, Store B, Hub C" className="h-9 text-sm" />
              </div>
              <Button type="button" size="sm" variant="primary" onClick={() => createPlan.mutate()} disabled={!planTitle || !planEmpId || createPlan.isPending}>
                <i className="ph ph-plus mr-1.5" />
                Save Route
              </Button>
            </CardContent>
          </Card>

          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardContent className="p-0">
              {routesQuery.isLoading ? (
                <div className="p-8 text-center text-xs text-muted-foreground">Loading journey plans...</div>
              ) : routesQuery.isError ? (
                <div className="p-4">
                  <Alert variant="ghost-danger">
                    <div className="flex items-center justify-between gap-2 w-full">
                      <span className="text-xs">{(routesQuery.error as any)?.message || "Failed to load journey plans."}</span>
                      <Button type="button" size="xs" variant="outline" onClick={() => routesQuery.refetch()}>Retry</Button>
                    </div>
                  </Alert>
                </div>
              ) : (routesQuery.data || []).length === 0 ? (
                <div className="p-6">
                  <EmptyState illustration="pipelines" title="No journey plans scheduled" description="Plan multi-stop daily sales beats and service routes for your mobile field force." />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr>
                        <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Route Plan</th>
                        <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Field Rep</th>
                        <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Stops</th>
                        <th className="bg-muted/50 text-right text-[11px] uppercase tracking-wider text-muted-foreground p-3">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {(routesQuery.data || []).map((p: any) => (
                        <tr key={p.id} className="hover:bg-muted/40 transition-colors">
                          <td className="p-3">
                            <div className="font-medium text-foreground">{p.title}</div>
                            <div className="text-xs text-muted-foreground">{new Date(p.planDate).toLocaleDateString()}</div>
                          </td>
                          <td className="p-3 text-muted-foreground">{p.employeeName}</td>
                          <td className="p-3">
                            <div className="flex flex-wrap gap-1">
                              {(Array.isArray(p.stopsJson) ? p.stopsJson : []).map((st: any, i: number) => (
                                <Badge key={i} variant="soft">
                                  {st.order}. {st.name}
                                </Badge>
                              ))}
                            </div>
                          </td>
                          <td className="p-3 text-right">
                            <Button type="button" size="xs" variant="destructive" onClick={() => deletePlan.mutate(p.id)}>
                              <i className="ph ph-trash" />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 3: PAYMENT COLLECTIONS */}
      {tab === "collections" && (
        <div className="space-y-6">
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold">Record Field Payment Collection</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-6 gap-3 items-end">
              <div className="space-y-1">
                <label className="text-xs font-medium">Collector</label>
                <select value={colEmpId} onChange={(e) => setColEmpId(e.target.value)} className="w-full h-9 rounded-lg border border-border bg-background px-2.5 text-sm">
                  <option value="">Myself</option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium">Client *</label>
                <Input value={colClient} onChange={(e) => setColClient(e.target.value)} placeholder="Customer name" className="h-9 text-sm" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium">Amount *</label>
                <Input value={colAmount} onChange={(e) => setColAmount(e.target.value)} type="number" placeholder="15000" className="h-9 text-sm" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium">Mode</label>
                <select value={colMode} onChange={(e) => setColMode(e.target.value)} className="w-full h-9 rounded-lg border border-border bg-background px-2.5 text-sm">
                  <option value="upi">UPI</option>
                  <option value="cash">Cash</option>
                  <option value="cheque">Cheque</option>
                  <option value="bank_transfer">Bank Transfer</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium">Receipt / Ref</label>
                <Input value={colRef} onChange={(e) => setColRef(e.target.value)} placeholder="UTR / Receipt #" className="h-9 text-sm" />
              </div>
              <Button type="button" size="sm" variant="primary" onClick={() => createCollection.mutate()} disabled={!colClient || !colAmount || createCollection.isPending}>
                <i className="ph ph-plus mr-1.5" />
                Record
              </Button>
            </CardContent>
          </Card>

          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardContent className="p-0">
              {collectionsQuery.isLoading ? (
                <div className="p-8 text-center text-xs text-muted-foreground">Loading payment collections...</div>
              ) : collectionsQuery.isError ? (
                <div className="p-4">
                  <Alert variant="ghost-danger">
                    <div className="flex items-center justify-between gap-2 w-full">
                      <span className="text-xs">{(collectionsQuery.error as any)?.message || "Failed to load payment collections."}</span>
                      <Button type="button" size="xs" variant="outline" onClick={() => collectionsQuery.refetch()}>Retry</Button>
                    </div>
                  </Alert>
                </div>
              ) : (collectionsQuery.data || []).length === 0 ? (
                <div className="p-6">
                  <EmptyState illustration="wallet" title="No field payment collections logged" description="Record field cash, UPI, or cheque collections and verify them to post automatically into Accounting." />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr>
                        <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Client / Ref</th>
                        <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Collector</th>
                        <th className="bg-muted/50 text-right text-[11px] uppercase tracking-wider text-muted-foreground p-3">Amount</th>
                        <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Status</th>
                        <th className="bg-muted/50 text-right text-[11px] uppercase tracking-wider text-muted-foreground p-3">Finance Verification</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {(collectionsQuery.data || []).map((c: any) => (
                        <tr key={c.id} className="hover:bg-muted/40 transition-colors">
                          <td className="p-3">
                            <div className="font-medium text-foreground">{c.clientName}</div>
                            <div className="text-xs text-muted-foreground">
                              {c.paymentMode.toUpperCase()} {c.referenceNo ? `· ${c.referenceNo}` : ""}
                            </div>
                          </td>
                          <td className="p-3 text-muted-foreground">{c.employeeName}</td>
                          <td className="p-3 text-right font-semibold text-foreground">{fmtCurrency(c.amount)}</td>
                          <td className="p-3">
                            <Badge variant={c.status === "verified" ? "success" : c.status === "rejected" ? "destructive" : "warning"}>
                              {c.status}
                            </Badge>
                          </td>
                          <td className="p-3 text-right space-x-1.5">
                            {c.status === "pending" ? (
                              <>
                                <Button type="button" size="xs" variant="success" onClick={() => verifyCollection.mutate({ id: c.id, status: "verified" })}>
                                  Verify &amp; Sync
                                </Button>
                                <Button type="button" size="xs" variant="destructive" onClick={() => verifyCollection.mutate({ id: c.id, status: "rejected" })}>
                                  Reject
                                </Button>
                              </>
                            ) : (
                              <span className="text-xs text-muted-foreground">Processed</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 4: SALES TARGETS */}
      {tab === "targets" && (
        <div className="space-y-6">
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold">Set Employee / Team Sales Target</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-6 gap-3 items-end">
              <div className="space-y-1">
                <label className="text-xs font-medium">Assignee</label>
                <select value={tgtEmpId} onChange={(e) => setTgtEmpId(e.target.value)} className="w-full h-9 rounded-lg border border-border bg-background px-2.5 text-sm">
                  <option value="">Team / Company</option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium">Period *</label>
                <Input value={tgtPeriod} onChange={(e) => setTgtPeriod(e.target.value)} placeholder="2026-12" className="h-9 text-sm" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium">Metric</label>
                <select value={tgtType} onChange={(e) => setTgtType(e.target.value)} className="w-full h-9 rounded-lg border border-border bg-background px-2.5 text-sm">
                  <option value="revenue">Revenue</option>
                  <option value="collections">Collections</option>
                  <option value="orders">Orders</option>
                  <option value="visits">Client Visits</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium">Target Value *</label>
                <Input value={tgtValue} onChange={(e) => setTgtValue(e.target.value)} type="number" placeholder="500000" className="h-9 text-sm" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium">Achieved</label>
                <Input value={tgtAchieved} onChange={(e) => setTgtAchieved(e.target.value)} type="number" className="h-9 text-sm" />
              </div>
              <Button type="button" size="sm" variant="primary" onClick={() => createTarget.mutate()} disabled={!tgtPeriod || !tgtValue || createTarget.isPending}>
                <i className="ph ph-plus mr-1.5" />
                Save Target
              </Button>
            </CardContent>
          </Card>

          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardContent className="p-0">
              {targetsQuery.isLoading ? (
                <div className="p-8 text-center text-xs text-muted-foreground">Loading sales targets...</div>
              ) : targetsQuery.isError ? (
                <div className="p-4">
                  <Alert variant="ghost-danger">
                    <div className="flex items-center justify-between gap-2 w-full">
                      <span className="text-xs">{(targetsQuery.error as any)?.message || "Failed to load sales targets."}</span>
                      <Button type="button" size="xs" variant="outline" onClick={() => targetsQuery.refetch()}>Retry</Button>
                    </div>
                  </Alert>
                </div>
              ) : (targetsQuery.data || []).length === 0 ? (
                <div className="p-6">
                  <EmptyState illustration="achievements" title="No sales targets configured" description="Assign monthly revenue, order, visit, or collection quotas and monitor live achievement percentages." />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr>
                        <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Owner / Period</th>
                        <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Metric</th>
                        <th className="bg-muted/50 text-right text-[11px] uppercase tracking-wider text-muted-foreground p-3">Achieved / Target</th>
                        <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3 min-w-[180px]">Progress</th>
                        <th className="bg-muted/50 text-right text-[11px] uppercase tracking-wider text-muted-foreground p-3">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {(targetsQuery.data || []).map((t: any) => (
                        <tr key={t.id} className="hover:bg-muted/40 transition-colors">
                          <td className="p-3">
                            <div className="font-medium text-foreground">{t.employeeName}</div>
                            <div className="text-xs text-muted-foreground">{t.periodLabel}</div>
                          </td>
                          <td className="p-3 capitalize">
                            <Badge variant="info">{t.targetType}</Badge>
                          </td>
                          <td className="p-3 text-right font-medium text-foreground">
                            {t.targetType === "revenue" || t.targetType === "collections"
                              ? `${fmtCurrency(t.achievedValue)} / ${fmtCurrency(t.targetValue)}`
                              : `${t.achievedValue} / ${t.targetValue}`}
                          </td>
                          <td className="p-3">
                            <div className="flex items-center gap-2">
                              <div className="flex-1 h-2 rounded-full bg-muted overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${t.achievementPct >= 100 ? "bg-emerald-500" : "bg-primary"}`}
                                  style={{ width: `${Math.min(100, t.achievementPct)}%` }}
                                />
                              </div>
                              <span className="text-xs font-semibold w-10 text-right">{t.achievementPct}%</span>
                            </div>
                          </td>
                          <td className="p-3 text-right space-x-1.5">
                            <Button
                              type="button"
                              size="xs"
                              variant="outline"
                              onClick={() => bumpTarget.mutate({ id: t.id, achievedValue: t.achievedValue + Math.max(1, Math.round(t.targetValue * 0.1)) })}
                            >
                              +10%
                            </Button>
                            <Button type="button" size="xs" variant="destructive" onClick={() => deleteTarget.mutate(t.id)}>
                              <i className="ph ph-trash" />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
