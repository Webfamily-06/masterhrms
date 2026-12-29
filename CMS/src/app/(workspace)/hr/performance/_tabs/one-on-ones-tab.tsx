"use client";
import { DatePickerInput } from "@/components/ui/date-picker-input";

import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  ArrowRightCircle,
  CalendarPlus,
  CheckCircle2,
  Circle,
  ListChecks,
  Lock,
  MessageSquareText,
  Plus,
  Save,
  Trash2,
  Users,
} from "lucide-react";

const API_BASE = "/api/hr/performance/one-on-ones";

export default function HrOneOnOnesTab() {
  const queryClient = useQueryClient();
  const [selectedSeriesId, setSelectedSeriesId] = useState<string>("all");
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);

  const [seriesModalOpen, setSeriesModalOpen] = useState(false);
  const [newSeriesTitle, setNewSeriesTitle] = useState("Weekly 1:1 Coaching");
  const [newSeriesManagerId, setNewSeriesManagerId] = useState("");
  const [newSeriesEmployeeId, setNewSeriesEmployeeId] = useState("");
  const [newSeriesCadence, setNewSeriesCadence] = useState<"weekly" | "biweekly" | "monthly">("weekly");

  const [sessionModalOpen, setSessionModalOpen] = useState(false);
  const [newSessionTitle, setNewSessionTitle] = useState("");
  const [newSessionDate, setNewSessionDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [newSessionSeriesId, setNewSessionSeriesId] = useState("");
  const [newSessionManagerId, setNewSessionManagerId] = useState("");
  const [newSessionEmployeeId, setNewSessionEmployeeId] = useState("");

  const [newAgendaText, setNewAgendaText] = useState("");
  const [newActionText, setNewActionText] = useState("");
  const [newActionOwner, setNewActionOwner] = useState<"manager" | "employee">("employee");
  const [newActionDueDate, setNewActionDueDate] = useState("");

  const [draftSharedNotes, setDraftSharedNotes] = useState<string | null>(null);
  const [draftPrivateNotes, setDraftPrivateNotes] = useState<string | null>(null);

  const { data: participantsData } = useQuery<any>({
    queryKey: ["hr-1on1-participants"],
    queryFn: async () => {
      const res: any = await api.get(`${API_BASE}/participants`);
      return res?.data || res || { employees: [], directReports: [] };
    },
  });

  const { data: seriesData } = useQuery<any>({
    queryKey: ["hr-1on1-series"],
    queryFn: async () => {
      const res: any = await api.get(`${API_BASE}/series`);
      return res?.data || res || { series: [] };
    },
  });

  const { data: sessionsData, isLoading: sessionsLoading } = useQuery<any>({
    queryKey: ["hr-1on1-sessions", selectedSeriesId],
    queryFn: async () => {
      const qs = selectedSeriesId !== "all" ? `?seriesId=${encodeURIComponent(selectedSeriesId)}` : "";
      const res: any = await api.get(`${API_BASE}/sessions${qs}`);
      return res?.data || res || { sessions: [] };
    },
  });

  const employees: any[] = participantsData?.employees || participantsData?.directReports || [];
  const seriesList: any[] = seriesData?.series || [];
  const sessions: any[] = sessionsData?.sessions || [];

  const activeSession = useMemo(() => {
    if (sessions.length === 0) return null;
    return sessions.find((s) => s.id === selectedSessionId) || sessions[0];
  }, [sessions, selectedSessionId]);

  const sharedNotesValue = draftSharedNotes !== null ? draftSharedNotes : activeSession?.sharedNotes || "";
  const privateNotesValue = draftPrivateNotes !== null ? draftPrivateNotes : activeSession?.managerPrivateNotes || "";

  const selectSession = (session: any) => {
    setSelectedSessionId(session.id);
    setDraftSharedNotes(null);
    setDraftPrivateNotes(null);
  };

  const createSeriesMutation = useMutation({
    mutationFn: async () =>
      api.post(`${API_BASE}/series`, {
        title: newSeriesTitle,
        managerId: newSeriesManagerId || participantsData?.selfEmployeeId,
        employeeId: newSeriesEmployeeId,
        cadence: newSeriesCadence,
      }),
    onSuccess: () => {
      toast.success("Recurring 1:1 series created.");
      setSeriesModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ["hr-1on1-series"] });
    },
    onError: (e: any) => toast.error(e?.response?.data?.error || e?.message || "Failed to create series"),
  });

  const createSessionMutation = useMutation({
    mutationFn: async () => {
      const matchedSeries = seriesList.find((s) => s.id === newSessionSeriesId);
      const res: any = await api.post(`${API_BASE}/sessions`, {
        seriesId: newSessionSeriesId || undefined,
        title: newSessionTitle.trim() || matchedSeries?.title || "1:1 Coaching Session",
        managerId: matchedSeries?.managerId || newSessionManagerId || participantsData?.selfEmployeeId,
        employeeId: matchedSeries?.employeeId || newSessionEmployeeId,
        scheduledAt: new Date(`${newSessionDate}T10:00:00Z`).toISOString(),
        carryForwardIncomplete: true,
      });
      return res?.data || res;
    },
    onSuccess: (res: any) => {
      const created = res?.session;
      const carried = Number(created?.carriedForwardCount || 0);
      toast.success(
        carried > 0
          ? `Next 1:1 scheduled with ${carried} incomplete action item(s) auto-carried forward.`
          : "1:1 coaching session scheduled."
      );
      setSessionModalOpen(false);
      if (created?.id) selectSession(created);
      queryClient.invalidateQueries({ queryKey: ["hr-1on1-sessions"] });
    },
    onError: (e: any) => toast.error(e?.response?.data?.error || e?.message || "Failed to schedule session"),
  });

  const saveNotesMutation = useMutation({
    mutationFn: async () => {
      if (!activeSession) return;
      const payload: Record<string, any> = { sharedNotes: sharedNotesValue };
      if (activeSession.canEditPrivateNotes) {
        payload.managerPrivateNotes = privateNotesValue;
      }
      return api.put(`${API_BASE}/sessions/${activeSession.id}`, payload);
    },
    onSuccess: () => {
      toast.success("1:1 coaching notes saved.");
      setDraftSharedNotes(null);
      setDraftPrivateNotes(null);
      queryClient.invalidateQueries({ queryKey: ["hr-1on1-sessions"] });
    },
    onError: (e: any) => toast.error(e?.response?.data?.error || e?.message || "Failed to save notes"),
  });

  const addAgendaMutation = useMutation({
    mutationFn: async () => {
      if (!activeSession || !newAgendaText.trim()) return;
      return api.post(`${API_BASE}/sessions/${activeSession.id}/agenda`, { text: newAgendaText.trim() });
    },
    onSuccess: () => {
      setNewAgendaText("");
      queryClient.invalidateQueries({ queryKey: ["hr-1on1-sessions"] });
    },
    onError: (e: any) => toast.error(e?.response?.data?.error || e?.message || "Failed to add talking point"),
  });

  const toggleAgendaMutation = useMutation({
    mutationFn: async ({ itemId, completed }: { itemId: string; completed: boolean }) =>
      api.patch(`${API_BASE}/sessions/${activeSession.id}/agenda/${itemId}`, { completed }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["hr-1on1-sessions"] }),
  });

  const deleteAgendaMutation = useMutation({
    mutationFn: async (itemId: string) =>
      api.delete(`${API_BASE}/sessions/${activeSession.id}/agenda/${itemId}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["hr-1on1-sessions"] }),
  });

  const addActionMutation = useMutation({
    mutationFn: async () => {
      if (!activeSession || !newActionText.trim()) return;
      return api.post(`${API_BASE}/sessions/${activeSession.id}/actions`, {
        text: newActionText.trim(),
        owner: newActionOwner,
        dueDate: newActionDueDate || null,
      });
    },
    onSuccess: () => {
      setNewActionText("");
      setNewActionDueDate("");
      queryClient.invalidateQueries({ queryKey: ["hr-1on1-sessions"] });
    },
    onError: (e: any) => toast.error(e?.response?.data?.error || e?.message || "Failed to add action item"),
  });

  const toggleActionMutation = useMutation({
    mutationFn: async ({ actionId, completed }: { actionId: string; completed: boolean }) =>
      api.patch(`${API_BASE}/sessions/${activeSession.id}/actions/${actionId}`, { completed }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["hr-1on1-sessions"] }),
  });

  const deleteActionMutation = useMutation({
    mutationFn: async (actionId: string) =>
      api.delete(`${API_BASE}/sessions/${activeSession.id}/actions/${actionId}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["hr-1on1-sessions"] }),
  });

  const completeSessionMutation = useMutation({
    mutationFn: async (status: "completed" | "scheduled") =>
      api.patch(`${API_BASE}/sessions/${activeSession.id}`, { status }),
    onSuccess: () => {
      toast.success("Session status updated.");
      queryClient.invalidateQueries({ queryKey: ["hr-1on1-sessions"] });
    },
  });

  return (
    <div className="space-y-5">
      {/* Top Header & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/80 bg-card p-4">
        <div>
          <h2 className="text-base font-bold flex items-center gap-2">
            <Users className="size-4 text-primary" /> Manager–Reportee 1:1 Coaching Workspace
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Shared agendas, carry-forward action items, and strictly private manager coaching notes (stripped server-side for reportees).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => setSeriesModalOpen(true)}>
            <Plus className="size-3.5" /> New 1:1 Series
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setNewSessionSeriesId(selectedSeriesId !== "all" ? selectedSeriesId : seriesList[0]?.id || "");
              setSessionModalOpen(true);
            }}
          >
            <CalendarPlus className="size-3.5" /> Schedule Next 1:1
          </Button>
        </div>
      </div>

      {/* Series Filter Strip */}
      {seriesList.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedSeriesId("all")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer border ${
              selectedSeriesId === "all"
                ? "border-primary/40 bg-primary/10 text-primary"
                : "border-border/70 bg-card text-muted-foreground hover:text-foreground"
            }`}
          >
            All Series ({seriesList.length})
          </button>
          {seriesList.map((sr) => (
            <button
              key={sr.id}
              type="button"
              onClick={() => setSelectedSeriesId(sr.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer border ${
                selectedSeriesId === sr.id
                  ? "border-primary/40 bg-primary/10 text-primary"
                  : "border-border/70 bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              {sr.title} · {sr.employee?.name || "Reportee"} ({sr.cadence})
            </button>
          ))}
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Session Timeline List */}
        <Card className="lg:col-span-4 border-border/80">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-bold">1:1 Sessions ({sessions.length})</CardTitle>
            <CardDescription className="text-xs">Select a check-in to collaborate on agenda & actions.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 max-h-[560px] overflow-y-auto">
            {sessionsLoading ? (
              <div className="h-32 rounded-lg bg-muted/30 animate-pulse" />
            ) : sessions.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                No 1:1 sessions scheduled yet. Click &ldquo;Schedule Next 1:1&rdquo; to start.
              </div>
            ) : (
              sessions.map((s) => {
                const isSelected = activeSession?.id === s.id;
                const openActions = (s.actionItems || []).filter((a: any) => !a.completed).length;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => selectSession(s)}
                    className={`w-full text-left rounded-lg border p-3 transition-colors cursor-pointer space-y-1.5 ${
                      isSelected
                        ? "border-primary bg-primary/5 shadow-xs"
                        : "border-border/70 bg-background hover:bg-muted/30"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold truncate">{s.title}</span>
                      <Badge variant={s.status === "completed" ? "success" : "soft"} className="text-[10px] capitalize">
                        {s.status}
                      </Badge>
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {s.manager?.name || "Manager"} ↔ {s.employee?.name || "Reportee"}
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                      <span>{String(s.scheduledAt).slice(0, 10)}</span>
                      <span>
                        {openActions} open action{openActions === 1 ? "" : "s"}
                        {s.carriedForwardCount > 0 ? ` · ${s.carriedForwardCount} carried` : ""}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </CardContent>
        </Card>

        {/* Active Session Detail Workspace */}
        <div className="lg:col-span-8 space-y-4">
          {!activeSession ? (
            <Card className="border-border/80">
              <CardContent className="p-10 text-center text-sm text-muted-foreground">
                Select or schedule a 1:1 session to view talking points, action items, and coaching notes.
              </CardContent>
            </Card>
          ) : (
            <>
              <Card className="border-border/80">
                <CardHeader className="pb-3 flex flex-row flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-base font-bold">{activeSession.title}</CardTitle>
                    <CardDescription className="text-xs">
                      {activeSession.manager?.name || "Manager"} &amp; {activeSession.employee?.name || "Reportee"} ·{" "}
                      {String(activeSession.scheduledAt).slice(0, 10)}
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    {activeSession.carriedForwardCount > 0 && (
                      <Badge variant="info" className="gap-1 text-[11px]">
                        <ArrowRightCircle className="size-3" /> {activeSession.carriedForwardCount} carried forward
                      </Badge>
                    )}
                    <Button
                      size="xs"
                      variant={activeSession.status === "completed" ? "outline" : "success"}
                      onClick={() =>
                        completeSessionMutation.mutate(
                          activeSession.status === "completed" ? "scheduled" : "completed"
                        )
                      }
                    >
                      {activeSession.status === "completed" ? "Reopen" : "Mark Completed"}
                    </Button>
                  </div>
                </CardHeader>

                <CardContent className="space-y-5">
                  {/* Shared Agenda */}
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground flex items-center gap-1.5">
                      <MessageSquareText className="size-3.5 text-primary" /> Shared Agenda &amp; Talking Points
                    </h3>
                    <div className="space-y-1.5">
                      {(activeSession.agendaItems || []).length === 0 ? (
                        <div className="text-xs text-muted-foreground italic">No talking points added yet.</div>
                      ) : (
                        (activeSession.agendaItems || []).map((item: any) => (
                          <div
                            key={item.id}
                            className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/20 px-3 py-2"
                          >
                            <button
                              type="button"
                              onClick={() =>
                                toggleAgendaMutation.mutate({ itemId: item.id, completed: !item.completed })
                              }
                              className="flex items-center gap-2 text-left text-xs flex-1 cursor-pointer"
                            >
                              {item.completed ? (
                                <CheckCircle2 className="size-4 text-emerald-600 shrink-0" />
                              ) : (
                                <Circle className="size-4 text-muted-foreground shrink-0" />
                              )}
                              <span className={item.completed ? "line-through text-muted-foreground" : "font-medium"}>
                                {item.text}
                              </span>
                            </button>
                            <Badge variant="outline" className="text-[10px]">
                              {item.addedByName || item.addedBy}
                            </Badge>
                            <Button
                              size="xs"
                              variant="ghost"
                              onClick={() => deleteAgendaMutation.mutate(item.id)}
                              title="Remove talking point"
                            >
                              <Trash2 className="size-3.5 text-muted-foreground" />
                            </Button>
                          </div>
                        ))
                      )}
                    </div>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        addAgendaMutation.mutate();
                      }}
                      className="flex items-center gap-2"
                    >
                      <Input
                        value={newAgendaText}
                        onChange={(e) => setNewAgendaText(e.target.value)}
                        placeholder="Add a shared talking point..."
                        className="text-xs"
                      />
                      <Button size="sm" type="submit" disabled={!newAgendaText.trim() || addAgendaMutation.isPending}>
                        <Plus className="size-3.5" /> Add
                      </Button>
                    </form>
                  </div>

                  {/* Action Items with Auto-Carry-Forward */}
                  <div className="space-y-2.5 pt-2 border-t border-border/60">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground flex items-center gap-1.5">
                      <ListChecks className="size-3.5 text-primary" /> Action Items (Incomplete items auto-carry to next 1:1)
                    </h3>
                    <div className="space-y-1.5">
                      {(activeSession.actionItems || []).length === 0 ? (
                        <div className="text-xs text-muted-foreground italic">No action items tracked yet.</div>
                      ) : (
                        (activeSession.actionItems || []).map((act: any) => (
                          <div
                            key={act.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/20 px-3 py-2"
                          >
                            <button
                              type="button"
                              onClick={() =>
                                toggleActionMutation.mutate({ actionId: act.id, completed: !act.completed })
                              }
                              className="flex items-center gap-2 text-left text-xs flex-1 cursor-pointer"
                            >
                              {act.completed ? (
                                <CheckCircle2 className="size-4 text-emerald-600 shrink-0" />
                              ) : (
                                <Circle className="size-4 text-amber-600 shrink-0" />
                              )}
                              <span className={act.completed ? "line-through text-muted-foreground" : "font-medium"}>
                                {act.text}
                              </span>
                            </button>
                            <div className="flex items-center gap-1.5">
                              {act.carriedForwardFromSessionId && (
                                <Badge variant="warning" className="text-[10px]">
                                  Carried Forward
                                </Badge>
                              )}
                              <Badge variant="soft" className="text-[10px] capitalize">
                                {act.owner}
                              </Badge>
                              {act.dueDate && (
                                <span className="text-[10px] text-muted-foreground">Due {act.dueDate}</span>
                              )}
                              <Button
                                size="xs"
                                variant="ghost"
                                onClick={() => deleteActionMutation.mutate(act.id)}
                                title="Delete action item"
                              >
                                <Trash2 className="size-3.5 text-muted-foreground" />
                              </Button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        addActionMutation.mutate();
                      }}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-2"
                    >
                      <Input
                        value={newActionText}
                        onChange={(e) => setNewActionText(e.target.value)}
                        placeholder="Add follow-up action item..."
                        className="sm:col-span-6 text-xs"
                      />
                      <select
                        value={newActionOwner}
                        onChange={(e) => setNewActionOwner(e.target.value as "manager" | "employee")}
                        className="sm:col-span-2 rounded-md border border-input bg-background px-2.5 py-2 text-xs"
                      >
                        <option value="employee">Employee</option>
                        <option value="manager">Manager</option>
                      </select>
                      <DatePickerInput
                        value={newActionDueDate}
                        onChange={(e) => setNewActionDueDate(e.target.value)}
                        className="sm:col-span-2 text-xs"
                      />
                      <Button
                        size="sm"
                        type="submit"
                        className="sm:col-span-2"
                        disabled={!newActionText.trim() || addActionMutation.isPending}
                      >
                        <Plus className="size-3.5" /> Add
                      </Button>
                    </form>
                  </div>

                  {/* Shared Notes & Manager-Only Private Coaching Notes */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-border/60">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-bold">Shared Session Notes (Visible to Both)</Label>
                      <Textarea
                        rows={5}
                        value={sharedNotesValue}
                        onChange={(e) => setDraftSharedNotes(e.target.value)}
                        placeholder="Capture shared growth takeaways, wins, and blockers..."
                      />
                    </div>

                    {/* STRICT PRIVACY GUARD: Only rendered when caller is session Manager or HR Admin */}
                    {activeSession.canEditPrivateNotes && (
                      <div className="space-y-1.5 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3">
                        <Label className="text-xs font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                          <Lock className="size-3.5" /> Private Manager Coaching Notes
                          <Badge variant="warning" className="text-[10px] ml-auto">
                            Hidden from Reportee
                          </Badge>
                        </Label>
                        <Textarea
                          rows={5}
                          value={privateNotesValue}
                          onChange={(e) => setDraftPrivateNotes(e.target.value)}
                          placeholder="Private coaching observations, promotion readiness, or calibration context. Strictly stripped server-side for the reportee."
                        />
                      </div>
                    )}
                  </div>

                  <div className="flex justify-end">
                    <Button
                      size="sm"
                      disabled={saveNotesMutation.isPending}
                      onClick={() => saveNotesMutation.mutate()}
                    >
                      <Save className="size-3.5" />
                      {saveNotesMutation.isPending ? "Saving..." : "Save Session Notes"}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </>
          )}
        </div>
      </div>

      {/* Create Series Dialog */}
      <Dialog open={seriesModalOpen} onOpenChange={setSeriesModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Recurring 1:1 Series</DialogTitle>
            <DialogDescription>
              Establish a recurring coaching cadence between a manager and direct report.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1">
              <Label className="text-xs">Series Title</Label>
              <Input value={newSeriesTitle} onChange={(e) => setNewSeriesTitle(e.target.value)} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Manager</Label>
                <select
                  value={newSeriesManagerId}
                  onChange={(e) => setNewSeriesManagerId(e.target.value)}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs"
                >
                  <option value="">Select manager...</option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name} {e.employeeCode ? `(${e.employeeCode})` : ""}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Reportee</Label>
                <select
                  value={newSeriesEmployeeId}
                  onChange={(e) => setNewSeriesEmployeeId(e.target.value)}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs"
                >
                  <option value="">Select reportee...</option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name} {e.employeeCode ? `(${e.employeeCode})` : ""}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Cadence</Label>
              <select
                value={newSeriesCadence}
                onChange={(e) => setNewSeriesCadence(e.target.value as any)}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs"
              >
                <option value="weekly">Weekly</option>
                <option value="biweekly">Biweekly</option>
                <option value="monthly">Monthly</option>
              </select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSeriesModalOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={createSeriesMutation.isPending || !newSeriesTitle.trim() || !newSeriesEmployeeId}
              onClick={() => createSeriesMutation.mutate()}
            >
              {createSeriesMutation.isPending ? "Creating..." : "Create Series"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Schedule Next Session Dialog */}
      <Dialog open={sessionModalOpen} onOpenChange={setSessionModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Schedule Next 1:1 Session</DialogTitle>
            <DialogDescription>
              Incomplete action items from the most recent session will automatically carry forward.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            {seriesList.length > 0 && (
              <div className="space-y-1">
                <Label className="text-xs">1:1 Series (Optional)</Label>
                <select
                  value={newSessionSeriesId}
                  onChange={(e) => setNewSessionSeriesId(e.target.value)}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs"
                >
                  <option value="">Standalone 1:1 session...</option>
                  {seriesList.map((sr) => (
                    <option key={sr.id} value={sr.id}>
                      {sr.title} ({sr.manager?.name} ↔ {sr.employee?.name})
                    </option>
                  ))}
                </select>
              </div>
            )}
            {!newSessionSeriesId && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Manager</Label>
                  <select
                    value={newSessionManagerId}
                    onChange={(e) => setNewSessionManagerId(e.target.value)}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs"
                  >
                    <option value="">Select manager...</option>
                    {employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Reportee</Label>
                  <select
                    value={newSessionEmployeeId}
                    onChange={(e) => setNewSessionEmployeeId(e.target.value)}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs"
                  >
                    <option value="">Select reportee...</option>
                    {employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Session Title</Label>
                <Input
                  value={newSessionTitle}
                  onChange={(e) => setNewSessionTitle(e.target.value)}
                  placeholder="e.g. Sprint Retro & Growth Check-in"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Scheduled Date</Label>
                <DatePickerInput value={newSessionDate} onChange={(e) => setNewSessionDate(e.target.value)} />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSessionModalOpen(false)}>
              Cancel
            </Button>
            <Button disabled={createSessionMutation.isPending} onClick={() => createSessionMutation.mutate()}>
              {createSessionMutation.isPending ? "Scheduling..." : "Schedule & Carry Forward"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
