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

const API_BASE = "/api/me/performance/one-on-ones";

export default function MeOneOnOnesTab() {
  const queryClient = useQueryClient();
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("Weekly 1:1 Check-in");
  const [newDate, setNewDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [targetPartner, setTargetPartner] = useState<string>("my_manager");

  const [newAgendaText, setNewAgendaText] = useState("");
  const [newActionText, setNewActionText] = useState("");
  const [newActionOwner, setNewActionOwner] = useState<"manager" | "employee">("employee");
  const [newActionDueDate, setNewActionDueDate] = useState("");

  const [draftSharedNotes, setDraftSharedNotes] = useState<string | null>(null);
  const [draftPrivateNotes, setDraftPrivateNotes] = useState<string | null>(null);

  const { data: participantsData } = useQuery<any>({
    queryKey: ["me-1on1-participants"],
    queryFn: async () => {
      const res: any = await api.get(`${API_BASE}/participants`);
      return res?.data || res || { manager: null, directReports: [] };
    },
  });

  const { data: sessionsData, isLoading } = useQuery<any>({
    queryKey: ["me-1on1-sessions"],
    queryFn: async () => {
      const res: any = await api.get(`${API_BASE}/sessions`);
      return res?.data || res || { sessions: [] };
    },
  });

  const myManager = participantsData?.manager || null;
  const directReports: any[] = participantsData?.directReports || [];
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

  const scheduleMutation = useMutation({
    mutationFn: async () => {
      const payload: Record<string, any> = {
        title: newTitle.trim() || "1:1 Coaching Check-in",
        scheduledAt: new Date(`${newDate}T10:00:00Z`).toISOString(),
        carryForwardIncomplete: true,
      };
      if (targetPartner === "my_manager" && myManager?.id) {
        payload.managerId = myManager.id;
        payload.employeeId = participantsData?.selfEmployeeId;
      } else if (targetPartner && targetPartner !== "my_manager") {
        payload.managerId = participantsData?.selfEmployeeId;
        payload.employeeId = targetPartner;
      }
      const res: any = await api.post(`${API_BASE}/sessions`, payload);
      return res?.data || res;
    },
    onSuccess: (res: any) => {
      const created = res?.session;
      const carried = Number(created?.carriedForwardCount || 0);
      toast.success(
        carried > 0
          ? `1:1 scheduled with ${carried} open action item(s) carried forward automatically.`
          : "1:1 session scheduled."
      );
      setScheduleOpen(false);
      if (created?.id) selectSession(created);
      queryClient.invalidateQueries({ queryKey: ["me-1on1-sessions"] });
    },
    onError: (e: any) => toast.error(e?.response?.data?.error || e?.message || "Failed to schedule 1:1"),
  });

  const saveNotesMutation = useMutation({
    mutationFn: async () => {
      if (!activeSession) return;
      const body: Record<string, any> = { sharedNotes: sharedNotesValue };
      // STRICT PRIVACY: Only submit managerPrivateNotes when caller is the session's manager!
      if (activeSession.canEditPrivateNotes === true) {
        body.managerPrivateNotes = privateNotesValue;
      }
      return api.put(`${API_BASE}/sessions/${activeSession.id}`, body);
    },
    onSuccess: () => {
      toast.success("1:1 notes saved.");
      setDraftSharedNotes(null);
      setDraftPrivateNotes(null);
      queryClient.invalidateQueries({ queryKey: ["me-1on1-sessions"] });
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
      queryClient.invalidateQueries({ queryKey: ["me-1on1-sessions"] });
    },
  });

  const toggleAgendaMutation = useMutation({
    mutationFn: async ({ itemId, completed }: { itemId: string; completed: boolean }) =>
      api.patch(`${API_BASE}/sessions/${activeSession.id}/agenda/${itemId}`, { completed }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["me-1on1-sessions"] }),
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
      queryClient.invalidateQueries({ queryKey: ["me-1on1-sessions"] });
    },
  });

  const toggleActionMutation = useMutation({
    mutationFn: async ({ actionId, completed }: { actionId: string; completed: boolean }) =>
      api.patch(`${API_BASE}/sessions/${activeSession.id}/actions/${actionId}`, { completed }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["me-1on1-sessions"] }),
  });

  const deleteActionMutation = useMutation({
    mutationFn: async (actionId: string) =>
      api.delete(`${API_BASE}/sessions/${activeSession.id}/actions/${actionId}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["me-1on1-sessions"] }),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/80 bg-card p-4">
        <div>
          <h2 className="text-base font-bold flex items-center gap-2">
            <Users className="size-4 text-primary" /> My 1:1 Coaching Notes
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Collaborate on talking points and track action items that automatically carry forward into your next 1:1.
          </p>
        </div>
        {(myManager || directReports.length > 0) && (
          <Button size="sm" onClick={() => setScheduleOpen(true)}>
            <CalendarPlus className="size-3.5" /> Schedule Next 1:1
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Session List */}
        <Card className="lg:col-span-4 border-border/80">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-bold">My 1:1 History ({sessions.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 max-h-[520px] overflow-y-auto">
            {isLoading ? (
              <div className="h-28 rounded-lg bg-muted/30 animate-pulse" />
            ) : sessions.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                No 1:1 sessions scheduled yet.
              </div>
            ) : (
              sessions.map((s) => {
                const isSelected = activeSession?.id === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => selectSession(s)}
                    className={`w-full text-left rounded-lg border p-3 transition-colors cursor-pointer space-y-1 ${
                      isSelected
                        ? "border-primary bg-primary/5 shadow-xs"
                        : "border-border/70 bg-background hover:bg-muted/30"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold truncate">{s.title}</span>
                      <Badge variant={s.viewerRole === "manager" ? "purple" : "soft"} className="text-[10px]">
                        {s.viewerRole === "manager" ? "As Manager" : "With Manager"}
                      </Badge>
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {s.viewerRole === "manager"
                        ? `Reportee: ${s.employee?.name || "Team Member"}`
                        : `Manager: ${s.manager?.name || "Manager"}`}
                    </div>
                    <div className="text-[11px] text-muted-foreground flex justify-between">
                      <span>{String(s.scheduledAt).slice(0, 10)}</span>
                      {s.carriedForwardCount > 0 && <span>{s.carriedForwardCount} carried forward</span>}
                    </div>
                  </button>
                );
              })
            )}
          </CardContent>
        </Card>

        {/* Active Session Details */}
        <div className="lg:col-span-8">
          {!activeSession ? (
            <Card className="border-border/80">
              <CardContent className="p-8 text-center text-sm text-muted-foreground">
                Select a 1:1 session to add talking points, track action items, and review shared notes.
              </CardContent>
            </Card>
          ) : (
            <Card className="border-border/80">
              <CardHeader className="pb-3 flex flex-row flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base font-bold">{activeSession.title}</CardTitle>
                  <CardDescription className="text-xs">
                    {activeSession.manager?.name || "Manager"} ↔ {activeSession.employee?.name || "Employee"} ·{" "}
                    {String(activeSession.scheduledAt).slice(0, 10)}
                  </CardDescription>
                </div>
                {activeSession.carriedForwardCount > 0 && (
                  <Badge variant="info" className="gap-1 text-[11px]">
                    <ArrowRightCircle className="size-3" /> {activeSession.carriedForwardCount} carried forward
                  </Badge>
                )}
              </CardHeader>
              <CardContent className="space-y-5">
                {/* Shared Agenda */}
                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground flex items-center gap-1.5">
                    <MessageSquareText className="size-3.5 text-primary" /> Shared Agenda
                  </h3>
                  <div className="space-y-1.5">
                    {(activeSession.agendaItems || []).map((item: any) => (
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
                      </div>
                    ))}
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
                      placeholder="Add a talking point for our 1:1..."
                      className="text-xs"
                    />
                    <Button size="sm" type="submit" disabled={!newAgendaText.trim() || addAgendaMutation.isPending}>
                      <Plus className="size-3.5" /> Add
                    </Button>
                  </form>
                </div>

                {/* Action Items */}
                <div className="space-y-2 pt-2 border-t border-border/60">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground flex items-center gap-1.5">
                    <ListChecks className="size-3.5 text-primary" /> Action Items
                  </h3>
                  <div className="space-y-1.5">
                    {(activeSession.actionItems || []).map((act: any) => (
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
                          {act.dueDate && <span className="text-[10px] text-muted-foreground">{act.dueDate}</span>}
                          <Button size="xs" variant="ghost" onClick={() => deleteActionMutation.mutate(act.id)}>
                            <Trash2 className="size-3.5 text-muted-foreground" />
                          </Button>
                        </div>
                      </div>
                    ))}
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
                      className="sm:col-span-2 rounded-md border border-input bg-background px-2 py-2 text-xs"
                    >
                      <option value="employee">Employee</option>
                      <option value="manager">Manager</option>
                    </select>
                    <DatePickerInput
                      value={newActionDueDate}
                      onChange={(e) => setNewActionDueDate(e.target.value)}
                      className="sm:col-span-2 text-xs"
                    />
                    <Button size="sm" type="submit" className="sm:col-span-2" disabled={!newActionText.trim()}>
                      <Plus className="size-3.5" /> Add
                    </Button>
                  </form>
                </div>

                {/* Shared Notes + Strictly Manager-Only Private Coaching Notes */}
                <div
                  className={
                    activeSession.canEditPrivateNotes === true
                      ? "grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-border/60"
                      : "space-y-2 pt-2 border-t border-border/60"
                  }
                >
                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold">Shared Notes</Label>
                    <Textarea
                      rows={4}
                      value={sharedNotesValue}
                      onChange={(e) => setDraftSharedNotes(e.target.value)}
                      placeholder="Shared coaching notes, career milestones, and discussion takeaways..."
                    />
                  </div>

                  {/* STRICT PRIVACY GUARANTEE: NEVER rendered for reportees! */}
                  {activeSession.canEditPrivateNotes === true && (
                    <div className="space-y-1.5 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3">
                      <Label className="text-xs font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                        <Lock className="size-3.5" /> Private Manager Notes
                        <Badge variant="warning" className="text-[10px] ml-auto">
                          Manager Only
                        </Badge>
                      </Label>
                      <Textarea
                        rows={4}
                        value={privateNotesValue}
                        onChange={(e) => setDraftPrivateNotes(e.target.value)}
                        placeholder="Private coaching notes — never visible to your reportee."
                      />
                    </div>
                  )}
                </div>

                <div className="flex justify-end">
                  <Button size="sm" disabled={saveNotesMutation.isPending} onClick={() => saveNotesMutation.mutate()}>
                    <Save className="size-3.5" /> {saveNotesMutation.isPending ? "Saving..." : "Save Notes"}
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* Schedule 1:1 Dialog */}
      <Dialog open={scheduleOpen} onOpenChange={setScheduleOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Schedule Next 1:1</DialogTitle>
            <DialogDescription>
              Open action items from the prior 1:1 automatically carry forward.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1">
              <Label className="text-xs">1:1 With</Label>
              <select
                value={targetPartner}
                onChange={(e) => setTargetPartner(e.target.value)}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs"
              >
                {myManager && <option value="my_manager">My Manager — {myManager.name}</option>}
                {directReports.map((dr) => (
                  <option key={dr.id} value={dr.id}>
                    Direct Report — {dr.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Title</Label>
              <Input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Date</Label>
              <DatePickerInput value={newDate} onChange={(e) => setNewDate(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setScheduleOpen(false)}>
              Cancel
            </Button>
            <Button disabled={scheduleMutation.isPending} onClick={() => scheduleMutation.mutate()}>
              {scheduleMutation.isPending ? "Scheduling..." : "Schedule 1:1"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
