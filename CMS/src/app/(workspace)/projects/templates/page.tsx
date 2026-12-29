"use client";
import { DatePickerInput } from "@/components/ui/date-picker-input";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

export default function ProjectTemplatesAndRulesPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<"blueprints" | "automations" | "intake">("blueprints");

  // Blueprint instantiate modal state
  const [selectedTpl, setSelectedTpl] = useState<any | null>(null);
  const [newProjName, setNewProjName] = useState("");
  const [newProjClient, setNewProjClient] = useState("");
  const [newProjStart, setNewProjStart] = useState(() => new Date().toISOString().slice(0, 10));
  const [newProjDue, setNewProjDue] = useState("");
  const [newProjBudget, setNewProjBudget] = useState("0");
  const [newProjSection, setNewProjSection] = useState<"all" | "company_stuff">("all");
  const [newProjLeadKey, setNewProjLeadKey] = useState("");

  // Automation Rule form
  const [ruleName, setRuleName] = useState("");
  const [ruleProjectId, setRuleProjectId] = useState("");
  const [triggerEvent, setTriggerEvent] = useState("task.status_changed");
  const [toStatus, setToStatus] = useState("done");
  const [actionType, setActionType] = useState("dispatch_notification");
  const [recipientUserId, setRecipientUserId] = useState("");
  const [sendWhatsApp, setSendWhatsApp] = useState(false);

  // Intake Form builder
  const [formTitle, setFormTitle] = useState("");
  const [formDesc, setFormDesc] = useState("");
  const [formProjectId, setFormProjectId] = useState("");
  const [formDefaultStatus, setFormDefaultStatus] = useState("todo");
  const [formDefaultPriority, setFormDefaultPriority] = useState("medium");

  const { data: tplRes } = useQuery<any>({
    queryKey: ["project-blueprints"],
    queryFn: async () => {
      const res: any = await api.get("/projects/templates");
      return res?.data || res || {};
    },
  });

  const { data: wsRes } = useQuery<any>({
    queryKey: ["projects-workspace-directory"],
    queryFn: async () => {
      const res: any = await api.get("/projects/workspace");
      return res?.data || res || {};
    },
  });

  const { data: workloadRes } = useQuery<any>({
    queryKey: ["projects-workload-matrix-lookup"],
    queryFn: async () => {
      const res: any = await api.get("/projects/workload/matrix");
      return res?.data || res || {};
    },
  });

  const { data: autoRes } = useQuery<any>({
    queryKey: ["project-automations"],
    queryFn: async () => {
      const res: any = await api.get("/projects/automations");
      return res?.data || res || {};
    },
  });

  const { data: formsRes } = useQuery<any>({
    queryKey: ["project-intake-forms"],
    queryFn: async () => {
      const res: any = await api.get("/projects/intake-forms");
      return res?.data || res || {};
    },
  });

  const activeProjects: any[] = useMemo(() => {
    const raw = wsRes || {};
    const combined = [
      ...(Array.isArray(raw.favorites) ? raw.favorites : []),
      ...(Array.isArray(raw.allProjects) ? raw.allProjects : []),
      ...(Array.isArray(raw.companyStuff) ? raw.companyStuff : []),
      ...(Array.isArray(raw.projects) ? raw.projects : []),
    ];
    const map = new Map<string, any>();
    for (const p of combined) {
      if (p?.id && !p.isDeleted) map.set(p.id, p);
    }
    return Array.from(map.values()).sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
  }, [wsRes]);

  const orgEmployees: any[] = useMemo(() => {
    const rows = Array.isArray(workloadRes?.members) ? workloadRes.members : [];
    return rows.filter((m: any) => m.name || m.email);
  }, [workloadRes]);

  const selectedIntakeProject = useMemo(
    () => activeProjects.find((p) => p.id === formProjectId) || null,
    [activeProjects, formProjectId]
  );

  const selectedRuleProject = useMemo(
    () => activeProjects.find((p) => p.id === ruleProjectId) || null,
    [activeProjects, ruleProjectId]
  );

  const instantiateMutation = useMutation({
    mutationFn: async () => {
      const lead = orgEmployees.find((e) => (e.userId || e.employeeId) === newProjLeadKey);
      return api.post(`/projects/templates/${selectedTpl.id}/instantiate`, {
        name: newProjName.trim() || selectedTpl.name,
        clientName: newProjClient.trim(),
        startDate: newProjStart || undefined,
        dueDate: newProjDue || undefined,
        budget: Number(newProjBudget || 0),
        section: newProjSection,
        leadUserId: lead?.userId || undefined,
        leadEmail: lead?.email || undefined,
        leadName: lead?.name || undefined,
      });
    },
    onSuccess: (res: any) => {
      const payload = res?.data || res || {};
      toast.success("Project launched from blueprint");
      setSelectedTpl(null);
      queryClient.invalidateQueries({ queryKey: ["projects-workspace-directory"] });
      router.push(`/projects?project=${payload.project?.id || ""}`);
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Failed to create project"),
  });

  const createRuleMutation = useMutation({
    mutationFn: async () =>
      api.post("/projects/automations", {
        name: ruleName.trim(),
        projectId: ruleProjectId || null,
        triggerEvent,
        conditionJson: toStatus ? { toStatus } : {},
        actionType,
        actionConfig: {
          title: `Automation: ${ruleName.trim()}`,
          targetStatus: actionType === "change_status" ? toStatus || "done" : undefined,
          userId: recipientUserId || undefined,
          userIds: recipientUserId ? [recipientUserId] : [],
          sendEmail: true,
          sendWhatsApp,
        },
      }),
    onSuccess: () => {
      setRuleName("");
      toast.success("Automation rule activated");
      queryClient.invalidateQueries({ queryKey: ["project-automations"] });
    },
  });

  const toggleRuleMutation = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) =>
      api.patch(`/projects/automations/${id}`, { isActive }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["project-automations"] });
    },
  });

  const createFormMutation = useMutation({
    mutationFn: async () =>
      api.post("/projects/intake-forms", {
        projectId: formProjectId,
        title: formTitle.trim(),
        description: formDesc.trim(),
        defaultStatus: formDefaultStatus,
        defaultPriority: formDefaultPriority,
      }),
    onSuccess: () => {
      setFormTitle("");
      setFormDesc("");
      toast.success("Public Intake Form created");
      queryClient.invalidateQueries({ queryKey: ["project-intake-forms"] });
    },
  });

  const deleteFormMutation = useMutation({
    mutationFn: async (formId: string) => api.delete(`/projects/intake-forms/${formId}`),
    onSuccess: () => {
      toast.success("Intake form deleted");
      queryClient.invalidateQueries({ queryKey: ["project-intake-forms"] });
    },
  });

  const templates: any[] = Array.isArray(tplRes?.templates) ? tplRes.templates : [];
  const rules: any[] = Array.isArray(autoRes?.rules) ? autoRes.rules : [];
  const forms: any[] = Array.isArray(formsRes?.forms) ? formsRes.forms : [];

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Templates, Automations & Intake Forms"
        description="Launch projects from blueprints, automate cross-app rules, and capture external client requests into live task boards."
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <Badge variant="outline" className="text-[11px] bg-primary/10 text-primary border-primary/20">
              {activeProjects.length} Active Projects &bull; {orgEmployees.length} Staff Synced
            </Badge>
            <Link href="/projects">
              <Button variant="primary" size="sm" className="gap-1.5">
                <i className="ph ph-kanban" />
                Projects Workspace
              </Button>
            </Link>
          </div>
        }
      />

      {/* Tab Strip */}
      <div className="inline-flex items-center p-1 rounded-xl bg-muted/60 border border-border/70">
        {(
          [
            { key: "blueprints", label: "Blueprint Templates", icon: "ph-copy" },
            { key: "automations", label: "Workflow Automations", icon: "ph-lightning" },
            { key: "intake", label: "Public Intake Forms", icon: "ph-clipboard-text" },
          ] as const
        ).map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setActiveTab(t.key)}
            className={`px-4 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-all ${
              activeTab === t.key ? "bg-card text-foreground shadow-xs font-semibold" : "text-muted-foreground"
            }`}
          >
            <i className={`ph ${t.icon}`} />
            {t.label}
          </button>
        ))}
      </div>

      {/* BLUEPRINTS */}
      {activeTab === "blueprints" && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {templates.map((tpl) => (
            <Card key={tpl.id} className="border border-border/80 rounded-xl bg-card shadow-xs flex flex-col">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-base font-semibold">{tpl.name}</CardTitle>
                  <Badge variant="outline" className="text-[10px]">
                    {tpl.isBuiltin ? "Standard Blueprint" : "Org Template"}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="flex-1 flex flex-col justify-between gap-4">
                <div className="space-y-2 text-xs text-muted-foreground">
                  <p>{tpl.description || "Ready-to-use delivery structure."}</p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Badge variant="outline" className="text-[10px]">
                      {(tpl.tasks || []).length} Starter Tasks
                    </Badge>
                    <Badge variant="outline" className="text-[10px]">
                      {(tpl.milestones || []).length} Milestones
                    </Badge>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    setSelectedTpl(tpl);
                    setNewProjName(tpl.name);
                  }}
                  className="w-full"
                >
                  Use Blueprint
                </Button>
              </CardContent>
            </Card>
          ))}

          {selectedTpl && (
            <div className="fixed inset-0 z-[1050] bg-black/40 flex items-stretch justify-end p-0 *:h-dvh! *:max-h-dvh! *:rounded-none! *:sm:rounded-l-2xl! *:overflow-y-auto! *:animate-in *:slide-in-from-right *:duration-300 *:ease-out">
              <Card className="w-full max-w-lg border border-border rounded-2xl bg-card shadow-xl">
                <CardHeader>
                  <CardTitle className="text-base">Launch Project from "{selectedTpl.name}"</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  <div className="space-y-1">
                    <label className="font-semibold">Project Name *</label>
                    <Input
                      value={newProjName}
                      onChange={(e) => setNewProjName(e.target.value)}
                      placeholder="New Project Name..."
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="font-semibold">Client / Owner</label>
                      <Input
                        value={newProjClient}
                        onChange={(e) => setNewProjClient(e.target.value)}
                        placeholder="Client Name (Optional)"
                        className="h-9 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-semibold">Project Lead (Org Employee)</label>
                      <select
                        value={newProjLeadKey}
                        onChange={(e) => setNewProjLeadKey(e.target.value)}
                        className="w-full h-9 rounded-lg border border-border bg-card px-2.5 text-xs"
                      >
                        <option value="">Assign Current User</option>
                        {orgEmployees.map((emp) => (
                          <option key={emp.employeeId} value={emp.userId || emp.employeeId}>
                            {emp.name} ({emp.position || emp.department})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <label className="font-semibold">Start Date</label>
                      <DatePickerInput value={newProjStart} onChange={(e) => setNewProjStart(e.target.value)} className="h-9 text-xs" />
                    </div>
                    <div className="space-y-1">
                      <label className="font-semibold">Target Due Date</label>
                      <DatePickerInput value={newProjDue} onChange={(e) => setNewProjDue(e.target.value)} className="h-9 text-xs" />
                    </div>
                    <div className="space-y-1">
                      <label className="font-semibold">Budget ($)</label>
                      <Input type="number" min="0" value={newProjBudget} onChange={(e) => setNewProjBudget(e.target.value)} className="h-9 text-xs" />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="font-semibold">Workspace Group</label>
                    <select
                      value={newProjSection}
                      onChange={(e) => setNewProjSection(e.target.value as any)}
                      className="w-full h-9 rounded-lg border border-border bg-card px-2.5 text-xs"
                    >
                      <option value="all">All Projects</option>
                      <option value="company_stuff">Company's Stuff</option>
                    </select>
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <Button type="button" variant="outline" size="sm" onClick={() => setSelectedTpl(null)}>
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={instantiateMutation.isPending}
                      onClick={() => instantiateMutation.mutate()}
                    >
                      {instantiateMutation.isPending ? "Creating..." : "Launch Project"}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      )}

      {/* AUTOMATIONS */}
      {activeTab === "automations" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-5 border border-border/80 rounded-xl bg-card shadow-xs">
            <CardHeader>
              <CardTitle className="text-base font-semibold">Create Automation Rule</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="space-y-1">
                <label className="font-semibold">Rule Name *</label>
                <Input
                  value={ruleName}
                  onChange={(e) => setRuleName(e.target.value)}
                  placeholder="e.g. Escalate QA Ready Tasks to Lead..."
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold">Scope Project</label>
                <select
                  value={ruleProjectId}
                  onChange={(e) => setRuleProjectId(e.target.value)}
                  className="w-full h-9 rounded-lg border border-border bg-card px-2.5 text-xs"
                >
                  <option value="">All Organization Projects ({activeProjects.length})</option>
                  {activeProjects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="font-semibold">Trigger Event</label>
                  <select
                    value={triggerEvent}
                    onChange={(e) => setTriggerEvent(e.target.value)}
                    className="w-full h-9 rounded-lg border border-border bg-card px-2.5 text-xs"
                  >
                    <option value="task.status_changed">When Status Changes</option>
                    <option value="task.created">When Task Created</option>
                    <option value="task.subtasks_completed">When All Subtasks Complete</option>
                    <option value="intake.submitted">When Intake Submitted</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="font-semibold">Match Status</label>
                  <select
                    value={toStatus}
                    onChange={(e) => setToStatus(e.target.value)}
                    className="w-full h-9 rounded-lg border border-border bg-card px-2.5 text-xs"
                  >
                    <option value="">Any Status</option>
                    {(selectedRuleProject?.taskStates || [
                      { key: "todo", label: "To Do" },
                      { key: "in_progress", label: "In Progress" },
                      { key: "done", label: "Done" },
                    ]).map((st: any) => (
                      <option key={st.key} value={st.key}>
                        {st.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="font-semibold">Then Action</label>
                  <select
                    value={actionType}
                    onChange={(e) => setActionType(e.target.value)}
                    className="w-full h-9 rounded-lg border border-border bg-card px-2.5 text-xs"
                  >
                    <option value="dispatch_notification">Dispatch Multi-Channel Alert</option>
                    <option value="create_todo">Create Follow-up To-Do</option>
                    <option value="change_status">Transition Task Status</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="font-semibold">Notify / Assign Employee</label>
                  <select
                    value={recipientUserId}
                    onChange={(e) => setRecipientUserId(e.target.value)}
                    className="w-full h-9 rounded-lg border border-border bg-card px-2.5 text-xs"
                  >
                    <option value="">Task Assignees (Dynamic)</option>
                    {orgEmployees
                      .filter((e) => e.userId)
                      .map((emp) => (
                        <option key={emp.employeeId} value={emp.userId}>
                          {emp.name}
                        </option>
                      ))}
                  </select>
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={sendWhatsApp}
                  onChange={(e) => setSendWhatsApp(e.target.checked)}
                />
                <span>Also dispatch via WhatsApp Add-on (when entitled)</span>
              </label>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={!ruleName.trim() || createRuleMutation.isPending}
                onClick={() => createRuleMutation.mutate()}
                className="w-full"
              >
                Activate Automation Rule
              </Button>
            </CardContent>
          </Card>

          <Card className="lg:col-span-7 border border-border/80 rounded-xl bg-card shadow-xs">
            <CardHeader>
              <CardTitle className="text-base font-semibold">Active Rules ({rules.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {rules.length === 0 ? (
                <p className="text-xs text-muted-foreground py-6 text-center">No automation rules configured yet.</p>
              ) : (
                rules.map((r) => (
                  <div
                    key={r.id}
                    className="p-3 rounded-xl border border-border/70 bg-muted/20 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-xs">{r.name}</span>
                        <Badge variant="outline" className="text-[10px]">
                          {r.project?.name || "All Projects"}
                        </Badge>
                      </div>
                      <div className="text-[11px] text-muted-foreground mt-0.5">
                        Trigger: <span className="font-mono">{r.triggerEvent}</span> &rarr;{" "}
                        <span className="font-mono">{r.actionType}</span> &bull; Fired {r.triggerCount}x
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        type="button"
                        size="xs"
                        variant={r.isActive ? "outline" : "soft"}
                        onClick={() => toggleRuleMutation.mutate({ id: r.id, isActive: !r.isActive })}
                      >
                        {r.isActive ? "Active" : "Paused"}
                      </Button>
                      <Button
                        type="button"
                        size="xs"
                        variant="outline"
                        onClick={() =>
                          api.delete(`/projects/automations/${r.id}`).then(() =>
                            queryClient.invalidateQueries({ queryKey: ["project-automations"] })
                          )
                        }
                        className="text-rose-600"
                      >
                        Delete
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* INTAKE FORMS */}
      {activeTab === "intake" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-5 border border-border/80 rounded-xl bg-card shadow-xs">
            <CardHeader>
              <CardTitle className="text-base font-semibold">New Public Intake Form</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="space-y-1">
                <label className="font-semibold">Target Project *</label>
                <select
                  value={formProjectId}
                  onChange={(e) => {
                    setFormProjectId(e.target.value);
                    setFormDefaultStatus("todo");
                  }}
                  className="w-full h-9 rounded-lg border border-border bg-card px-2.5 text-xs"
                >
                  <option value="">Select Target Project ({activeProjects.length} active)...</option>
                  {activeProjects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="font-semibold">Form Title *</label>
                <Input
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="e.g. Client Change Request Intake..."
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold">Instructions</label>
                <Input
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  placeholder="Instructions shown above the public form..."
                  className="h-9 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="font-semibold">Default Column</label>
                  <select
                    value={formDefaultStatus}
                    onChange={(e) => setFormDefaultStatus(e.target.value)}
                    className="w-full h-9 rounded-lg border border-border bg-card px-2.5 text-xs"
                  >
                    {(selectedIntakeProject?.taskStates || [
                      { key: "todo", label: "To Do" },
                      { key: "in_progress", label: "In Progress" },
                    ]).map((st: any) => (
                      <option key={st.key} value={st.key}>
                        {st.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="font-semibold">Default Priority</label>
                  <select
                    value={formDefaultPriority}
                    onChange={(e) => setFormDefaultPriority(e.target.value)}
                    className="w-full h-9 rounded-lg border border-border bg-card px-2.5 text-xs"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="critical">Critical</option>
                  </select>
                </div>
              </div>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={!formProjectId || !formTitle.trim() || createFormMutation.isPending}
                onClick={() => createFormMutation.mutate()}
                className="w-full"
              >
                Create Intake Form
              </Button>
            </CardContent>
          </Card>

          <Card className="lg:col-span-7 border border-border/80 rounded-xl bg-card shadow-xs">
            <CardHeader>
              <CardTitle className="text-base font-semibold">Published Forms ({forms.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {forms.length === 0 ? (
                <p className="text-xs text-muted-foreground py-6 text-center">No intake forms created yet.</p>
              ) : (
                forms.map((f) => {
                  const sharePath = `/forms/project/${f.publicToken}`;
                  return (
                    <div
                      key={f.id}
                      className="p-3 rounded-xl border border-border/70 bg-muted/20 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-xs truncate">{f.title}</div>
                        <div className="text-[11px] text-muted-foreground">
                          Target: {f.project?.name || "Project"} &bull; {f.submissionCount} submission(s)
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          onClick={() => {
                            navigator.clipboard?.writeText(`${window.location.origin}${sharePath}`);
                            toast.success("Public form URL copied");
                          }}
                        >
                          Copy URL
                        </Button>
                        <Link href={sharePath} target="_blank">
                          <Button type="button" size="xs" variant="primary">
                            Open Form
                          </Button>
                        </Link>
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          onClick={() => deleteFormMutation.mutate(f.id)}
                          className="text-rose-600"
                        >
                          Delete
                        </Button>
                      </div>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
