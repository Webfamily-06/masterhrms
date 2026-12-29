'use client';
import { DatePickerInput } from "@/components/ui/date-picker-input";

import React, { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { usePermissions } from "@/lib/permissions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  CheckSquare,
  CalendarPlus,
  Users,
  Link2,
  X,
  Loader2,
  Trash2,
  ExternalLink,
  FolderKanban,
  AlertTriangle,
  CheckCircle2,
  Clock,
  HelpCircle,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Link } from "@/lib/router-compat";
import { cn } from "@/lib/utils";

export type MailUtilityTab = "tasks" | "projects" | "crm" | "calendar" | "links";

export interface MailAttachmentSummary {
  id: string;
  filename: string;
  contentType?: string;
  size?: number;
}

export interface MailCalendarInviteMeta {
  detected?: boolean;
  title?: string;
  description?: string;
  startDate?: string;
  endDate?: string;
  location?: string;
  meetingLink?: string;
  organizer?: string;
  uid?: string;
  method?: string;
  attendees?: string[];
  source?: string;
}

function parseSender(raw: string): { name: string; email: string } {
  const emailMatch = String(raw || "").match(/<([^>]+)>/);
  const email = (emailMatch?.[1] || (String(raw || "").includes("@") ? String(raw).trim() : "")).toLowerCase();
  const name =
    String(raw || "")
      .replace(/<[^>]+>/g, "")
      .replace(/"/g, "")
      .trim() ||
    (email ? email.split("@")[0] : "Email Contact");
  return { name, email };
}

function toLocalDateTimeInput(iso?: string, fallbackOffsetHours = 24): string {
  const d = iso ? new Date(iso) : new Date(Date.now() + fallbackOffsetHours * 3600_000);
  if (Number.isNaN(d.getTime())) {
    const fallback = new Date(Date.now() + fallbackOffsetHours * 3600_000);
    return fallback.toISOString().slice(0, 16);
  }
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function MailUtilityPanel({
  accountId,
  messageUid,
  subject,
  from,
  bodyText,
  attachments = [],
  calendarInvite,
  activeTab,
  onTabChange,
  onClose,
  onReplyRsvp,
}: {
  accountId: string;
  messageUid?: string;
  subject: string;
  from: string;
  bodyText: string;
  attachments?: MailAttachmentSummary[];
  calendarInvite?: MailCalendarInviteMeta | null;
  activeTab: MailUtilityTab;
  onTabChange: (tab: MailUtilityTab) => void;
  onClose: () => void;
  onReplyRsvp?: (status: "accepted" | "tentative" | "declined") => void;
}) {
  const qc = useQueryClient();
  const { profile, workspaceRole, isWorkspaceAdmin, isHrAdmin, can: hasPermission } = usePermissions();

  const rolesNorm = useMemo(
    () =>
      [...(profile?.roles || []), String(workspaceRole?.name || "")]
        .map((r) => String(r).toLowerCase().trim().replace(/[-_ ]/g, "")),
    [profile, workspaceRole]
  );
  const isTenantAdminRole = isWorkspaceAdmin || rolesNorm.some((r) => ["tenantadmin", "workspaceadmin", "admin", "owner"].includes(r));
  const isHrRole = isHrAdmin || rolesNorm.some((r) => ["hradmin", "hrmanager", "hradministrator", "hr"].includes(r));
  const todoPortalPrefix = isTenantAdminRole ? "/tenant" : isHrRole ? "/hr" : "/me";
  const calendarPortalPrefix = isTenantAdminRole ? "/tenant" : isHrRole ? "/hr" : "/me";
  const projectsBaseRoute =
    isTenantAdminRole || isHrRole || rolesNorm.some((r) => ["projectadmin", "projectmanager"].includes(r))
      ? "/projects"
      : "/me/projects";

  const sender = useMemo(() => parseSender(from), [from]);
  const attachmentText = useMemo(
    () =>
      attachments.length > 0
        ? `\n\nAttachments:\n${attachments.map((a) => `- ${a.filename}`).join("\n")}`
        : "",
    [attachments]
  );
  const defaultEmailSummary = useMemo(
    () =>
      `From: ${sender.name}${sender.email ? ` <${sender.email}>` : ""}\nSubject: ${subject || "(No Subject)"}\nMail Ref: ${
        accountId ? `/email?accountId=${accountId}${messageUid ? `&messageUid=${encodeURIComponent(messageUid)}` : ""}` : ""
      }\n\n${(bodyText || "").slice(0, 800)}${attachmentText}`,
    [sender, subject, accountId, messageUid, bodyText, attachmentText]
  );

  // Linked Records Query (hydrated live from MasterHRMS DB)
  const { data: links = [], isLoading: loadingLinks } = useQuery<any[]>({
    queryKey: ["mail-entity-links", accountId, messageUid],
    queryFn: async () => {
      if (!accountId || !messageUid) return [];
      const res = await api.get(
        `/user/email-accounts/${accountId}/messages/${encodeURIComponent(messageUid)}/links`
      );
      return Array.isArray(res?.links) ? res.links : [];
    },
    enabled: Boolean(accountId && messageUid),
  });

  // Check if specific entity types are already linked to prevent duplicate creation
  const existingTodoLink = useMemo(() => links.find((l) => l.entityType === "todo"), [links]);
  const existingCalendarLink = useMemo(() => links.find((l) => l.entityType === "calendar_event"), [links]);

  /* --------------------------- TO-DO FORM STATE ---------------------------- */
  const [todoTitle, setTodoTitle] = useState("");
  const [todoDescription, setTodoDescription] = useState("");
  const [todoPriority, setTodoPriority] = useState<"low" | "medium" | "high" | "urgent">("medium");
  const [todoStatus, setTodoStatus] = useState<"open" | "completed">("open");
  const [todoTag, setTodoTag] = useState("work");
  const [todoDueDate, setTodoDueDate] = useState("");
  const [todoAssigneeIds, setTodoAssigneeIds] = useState<string[]>([]);
  const [savingTodo, setSavingTodo] = useState(false);

  /* -------------------------- PROJECT TASK STATE --------------------------- */
  const [projectId, setProjectId] = useState("");
  const [projTaskTitle, setProjTaskTitle] = useState("");
  const [projTaskDesc, setProjTaskDesc] = useState("");
  const [projTaskPriority, setProjTaskPriority] = useState<"low" | "medium" | "high" | "urgent">("medium");
  const [projTaskStatus, setProjTaskStatus] = useState("todo");
  const [projTaskDueDate, setProjTaskDueDate] = useState("");
  const [projAssigneeIds, setProjAssigneeIds] = useState<string[]>([]);
  const [savingProjTask, setSavingProjTask] = useState(false);

  /* ---------------------------- CALENDAR STATE ----------------------------- */
  const [eventTitle, setEventTitle] = useState("");
  const [eventDesc, setEventDesc] = useState("");
  const [eventStart, setEventStart] = useState("");
  const [eventEnd, setEventEnd] = useState("");
  const [eventLocation, setEventLocation] = useState("");
  const [eventLink, setEventLink] = useState("");
  const [eventCategory, setEventCategory] = useState("meeting");
  const [eventVisibility, setEventVisibility] = useState<"private" | "team" | "organization">("team");
  const [eventRecurrence, setEventRecurrence] = useState("");
  const [eventAttendeeIds, setEventAttendeeIds] = useState<string[]>([]);
  const [savingEvent, setSavingEvent] = useState(false);
  const [savingRsvp, setSavingRsvp] = useState(false);

  /* ------------------------------ CRM STATE -------------------------------- */
  const [crmMode, setCrmMode] = useState<"lead" | "contact" | "deal">("lead");
  const [crmTitle, setCrmTitle] = useState("");
  const [crmContactName, setCrmContactName] = useState("");
  const [crmEmail, setCrmEmail] = useState("");
  const [crmPhone, setCrmPhone] = useState("");
  const [crmCompany, setCrmCompany] = useState("");
  const [crmPipelineId, setCrmPipelineId] = useState("");
  const [crmStage, setCrmStage] = useState("");
  const [crmValue, setCrmValue] = useState("0");
  const [crmOwner, setCrmOwner] = useState("");
  const [crmNotes, setCrmNotes] = useState("");
  const [savingCrm, setSavingCrm] = useState(false);

  // Sync defaults cleanly when email changes
  useEffect(() => {
    const cleanSub = (subject || "").trim();
    setTodoTitle(cleanSub ? `Follow up: ${cleanSub}` : "Email Follow-up");
    setTodoDescription(defaultEmailSummary);
    setProjTaskTitle(cleanSub || "Task from Email");
    setProjTaskDesc(defaultEmailSummary);

    setEventTitle(calendarInvite?.title || cleanSub || "Meeting from Email");
    setEventDesc(calendarInvite?.description || defaultEmailSummary);
    setEventStart(toLocalDateTimeInput(calendarInvite?.startDate, 24));
    setEventEnd(
      calendarInvite?.endDate
        ? toLocalDateTimeInput(calendarInvite.endDate, 25)
        : toLocalDateTimeInput(calendarInvite?.startDate, 25)
    );
    setEventLocation(calendarInvite?.location || "");
    setEventLink(calendarInvite?.meetingLink || "");

    setCrmTitle(cleanSub ? `Inbound: ${cleanSub}` : `Inquiry from ${sender.name}`);
    setCrmContactName(sender.name);
    setCrmEmail(sender.email);
    setCrmNotes(defaultEmailSummary);
  }, [messageUid, subject, sender.name, sender.email, defaultEmailSummary, calendarInvite]);

  // 1. Native To-Do Assignees & Categories
  const { data: todoAssignees = [], isLoading: loadingTodoAssignees } = useQuery<any[]>({
    queryKey: ["mail-todo-assignees"],
    queryFn: async () => {
      const res = await api.get("/todos/assignees");
      const raw = res?.data ?? res;
      return Array.isArray(raw) ? raw : [];
    },
    enabled: activeTab === "tasks",
  });

  const { data: todoCategories = [] } = useQuery<any[]>({
    queryKey: ["mail-todo-categories"],
    queryFn: async () => {
      const res = await api.get("/todos/categories");
      const raw = res?.data ?? res;
      return Array.isArray(raw) ? raw : [];
    },
    enabled: activeTab === "tasks",
  });

  // 2. Native Workspace Projects (FIX: unwrap favorites + allProjects + companyStuff!)
  const {
    data: accessibleProjects = [],
    isLoading: loadingProjects,
    isError: projectsError,
  } = useQuery<any[]>({
    queryKey: ["mail-projects-workspace-list"],
    queryFn: async () => {
      const res = await api.get("/projects/workspace");
      const payload = res?.data || res || {};
      const combined = [
        ...(Array.isArray(payload?.favorites) ? payload.favorites : []),
        ...(Array.isArray(payload?.allProjects) ? payload.allProjects : []),
        ...(Array.isArray(payload?.companyStuff) ? payload.companyStuff : []),
      ];
      const map = new Map<string, any>();
      for (const p of combined) {
        if (p?.id && !p.isArchived && !p.isDeleted && !map.has(p.id)) {
          map.set(p.id, p);
        }
      }
      return Array.from(map.values());
    },
    enabled: activeTab === "projects",
    retry: 0,
  });

  useEffect(() => {
    if (!projectId && accessibleProjects.length > 0) {
      setProjectId(accessibleProjects[0].id);
    }
  }, [accessibleProjects, projectId]);

  const { data: selectedProjectDetail, isLoading: loadingProjectDetail } = useQuery<any>({
    queryKey: ["mail-project-detail", projectId],
    queryFn: async () => {
      const res = await api.get(`/projects/${projectId}/workspace-detail`);
      return res?.data || res || null;
    },
    enabled: Boolean(activeTab === "projects" && projectId),
    retry: 0,
  });

  const projectAssignablePeople = useMemo(() => {
    const map = new Map<string, { id: string; userId?: string | null; employeeId?: string | null; name: string; email?: string; avatarUrl?: string | null }>();
    const members = Array.isArray(selectedProjectDetail?.project?.members)
      ? selectedProjectDetail.project.members
      : [];
    const orgUsers = Array.isArray(selectedProjectDetail?.orgUsers) ? selectedProjectDetail.orgUsers : [];
    for (const m of members) {
      const key = m.userId || m.employeeId || m.email;
      if (!key) continue;
      map.set(String(key), {
        id: String(key),
        userId: m.userId || null,
        employeeId: m.employeeId || null,
        name: m.name || m.email || "Member",
        email: m.email || "",
        avatarUrl: m.avatarUrl || null,
      });
    }
    for (const u of orgUsers) {
      const key = u.userId || u.employeeId || u.email;
      if (!key || map.has(String(key))) continue;
      map.set(String(key), {
        id: String(key),
        userId: u.userId || null,
        employeeId: u.employeeId || null,
        name: u.name || u.email || "Employee",
        email: u.email || "",
        avatarUrl: u.avatarUrl || null,
      });
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [selectedProjectDetail]);

  const projectTaskStates = useMemo(() => {
    const raw = selectedProjectDetail?.project?.taskStates;
    if (Array.isArray(raw) && raw.length > 0) return raw;
    return [
      { key: "todo", label: "To Do" },
      { key: "in_progress", label: "In Progress" },
      { key: "review", label: "In Review" },
      { key: "done", label: "Done" },
    ];
  }, [selectedProjectDetail]);

  const canWriteSelectedProject = useMemo(() => {
    const level = String(selectedProjectDetail?.myAccessLevel || "").toLowerCase();
    return level !== "can_view";
  }, [selectedProjectDetail]);

  // 3. Calendar Eligible Recipients & Categories
  const { data: calendarRecipients = [] } = useQuery<any[]>({
    queryKey: ["mail-calendar-recipients"],
    queryFn: async () => {
      const res = await api.get("/calendar/eligible-recipients");
      const raw = res?.data ?? res;
      return Array.isArray(raw) ? raw : [];
    },
    enabled: activeTab === "calendar" || activeTab === "crm",
  });

  const { data: calendarCategories = [] } = useQuery<any[]>({
    queryKey: ["mail-calendar-categories"],
    queryFn: async () => {
      const res = await api.get("/calendar/categories");
      const raw = res?.data ?? res;
      return Array.isArray(raw) ? raw : [];
    },
    enabled: activeTab === "calendar",
  });

  // 4. CRM Pipelines & Duplicate Email Check
  const { data: crmPipelines = [] } = useQuery<any[]>({
    queryKey: ["mail-crm-pipelines"],
    queryFn: async () => {
      const res = await api.get("/crm/pipelines");
      const raw = res?.data ?? res;
      return Array.isArray(raw) ? raw : [];
    },
    enabled: activeTab === "crm",
    retry: 0,
  });

  const { data: crmDuplicates } = useQuery<any>({
    queryKey: ["mail-crm-duplicates", crmEmail],
    queryFn: async () => {
      if (!crmEmail || !crmEmail.includes("@")) return null;
      return api.get(`/crm/check-duplicate?email=${encodeURIComponent(crmEmail.trim())}`);
    },
    enabled: Boolean(activeTab === "crm" && crmEmail && crmEmail.includes("@")),
    retry: 0,
  });

  const activePipeline = useMemo(
    () => crmPipelines.find((p) => p.id === crmPipelineId) || crmPipelines[0] || null,
    [crmPipelines, crmPipelineId]
  );

  useEffect(() => {
    if (crmPipelines.length > 0 && !crmPipelineId) {
      setCrmPipelineId(crmPipelines[0].id);
    }
  }, [crmPipelines, crmPipelineId]);

  useEffect(() => {
    if (crmMode === "lead") {
      setCrmStage("new");
    } else if (crmMode === "deal") {
      const firstStage = Array.isArray(activePipeline?.stages) && activePipeline.stages.length > 0
        ? activePipeline.stages[0]
        : "Proposal";
      setCrmStage(firstStage);
    }
  }, [crmMode, activePipeline]);

  /* -------------------------- LINKING HELPER -------------------------------- */
  const createLink = async (entityType: string, entityId: string, entityLabel: string) => {
    if (!accountId || !messageUid || !entityId) return;
    await api.post(`/user/email-accounts/${accountId}/messages/${encodeURIComponent(messageUid)}/links`, {
      entityType,
      entityId,
      entityLabel,
      subject,
    });
    qc.invalidateQueries({ queryKey: ["mail-entity-links", accountId, messageUid] });
  };

  /* --------------------------- HANDLER: TO-DO ------------------------------- */
  const handleCreateTodo = async () => {
    if (!todoTitle.trim()) {
      toast.error("To-Do title is required.");
      return;
    }
    setSavingTodo(true);
    try {
      const selectedAssignees = todoAssignees
        .filter((a) => todoAssigneeIds.includes(String(a.id)))
        .map((a) => ({
          id: a.id,
          userId: a.userId || a.id,
          type: a.type || "member",
          name: a.name,
          email: a.email,
          avatarUrl: a.avatarUrl,
        }));

      const res: any = await api.post("/todos", {
        title: todoTitle.trim(),
        description: todoDescription.trim(),
        priority: todoPriority,
        tag: todoTag,
        completed: todoStatus === "completed",
        dueDate: todoDueDate || undefined,
        assignees: selectedAssignees,
      });

      const createdId = res?.data?.id || res?.todo?.id || res?.id;
      if (createdId) {
        await createLink("todo", String(createdId), `To-Do: ${todoTitle.trim()}`);
      }
      qc.invalidateQueries({ queryKey: ["todos"] });
      toast.success("To-Do created & linked to this email.");
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.message || "Failed to create To-Do task.");
    } finally {
      setSavingTodo(false);
    }
  };

  /* ------------------------ HANDLER: PROJECT TASK --------------------------- */
  const handleCreateProjectTask = async () => {
    if (!projectId) {
      toast.error("Please select an authorized project.");
      return;
    }
    if (!canWriteSelectedProject) {
      toast.error("You only have view access to this project.");
      return;
    }
    if (!projTaskTitle.trim()) {
      toast.error("Project task title is required.");
      return;
    }
    setSavingProjTask(true);
    try {
      const assignees = projectAssignablePeople
        .filter((p) => projAssigneeIds.includes(p.id))
        .map((p) => ({
          userId: p.userId || p.id,
          employeeId: p.employeeId || undefined,
          name: p.name,
          email: p.email,
          avatarUrl: p.avatarUrl,
        }));

      const res: any = await api.post(`/projects/${projectId}/tasks`, {
        title: projTaskTitle.trim(),
        description: projTaskDesc.trim(),
        status: projTaskStatus || "todo",
        priority: projTaskPriority,
        dueDate: projTaskDueDate || undefined,
        assignees,
      });
      const createdTask = res?.task || res?.data || res;
      const createdTaskId = createdTask?.id;
      const projObj = accessibleProjects.find((p) => p.id === projectId);
      await createLink("project", projectId, `Project: ${projObj?.name || projectId}`);
      if (createdTaskId) {
        await createLink(
          "project_task",
          String(createdTaskId),
          `${createdTask?.taskKey ? `[${createdTask.taskKey}] ` : ""}${projTaskTitle.trim()}`
        );
      }
      qc.invalidateQueries({ queryKey: ["project-workspace-detail", projectId] });
      qc.invalidateQueries({ queryKey: ["projects-workspace-directory"] });
      toast.success("Project Task created & synced with Projects Workspace.");
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.message || "Failed to create Project Task.");
    } finally {
      setSavingProjTask(false);
    }
  };

  /* -------------------------- HANDLER: CALENDAR ----------------------------- */
  const handleCreateCalendarEvent = async () => {
    if (!eventTitle.trim() || !eventStart) {
      toast.error("Event title and start time are required.");
      return;
    }
    setSavingEvent(true);
    try {
      const startIso = new Date(eventStart).toISOString();
      const endIso = eventEnd ? new Date(eventEnd).toISOString() : new Date(new Date(eventStart).getTime() + 3600_000).toISOString();
      const res: any = await api.post("/calendar/events", {
        title: eventTitle.trim(),
        description: eventDesc.trim(),
        startDate: startIso,
        endDate: endIso,
        allDay: false,
        category: eventCategory,
        location: eventLocation.trim() || undefined,
        meetingLink: eventLink.trim() || undefined,
        status: "confirmed",
        visibility: eventVisibility,
        recurrenceRule: eventRecurrence || undefined,
        sharedWith: eventAttendeeIds.map((id) => ({ recipientId: id, permission: "view" })),
        reminders: [{ minutesBefore: 15, channel: "both" }],
        sourceModule: "email",
        sourceId: messageUid || undefined,
        sourceUrl: `/email?accountId=${encodeURIComponent(accountId)}${messageUid ? `&messageUid=${encodeURIComponent(messageUid)}` : ""}`,
      });
      const ev = res?.data || res?.event || res;
      if (ev?.id) {
        await createLink("calendar_event", String(ev.id), `Event: ${eventTitle.trim()}`);
      }
      qc.invalidateQueries({ queryKey: ["calendar-events"] });
      qc.invalidateQueries({ queryKey: ["hr-calendar-composite-events"] });
      toast.success("Calendar event created & synced with MasterHRMS Calendar.");
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.message || "Failed to create calendar event.");
    } finally {
      setSavingEvent(false);
    }
  };

  const handleRsvp = async (status: "accepted" | "tentative" | "declined") => {
    setSavingRsvp(true);
    try {
      if (existingCalendarLink?.entityId) {
        await api.post(`/calendar/events/${existingCalendarLink.entityId}/rsvp`, { rsvpStatus: status });
        qc.invalidateQueries({ queryKey: ["mail-entity-links", accountId, messageUid] });
        qc.invalidateQueries({ queryKey: ["calendar-events"] });
        qc.invalidateQueries({ queryKey: ["hr-calendar-composite-events"] });
        toast.success(`Calendar RSVP updated to ${status}.`);
      } else {
        onReplyRsvp?.(status);
        toast.info("Save the event to MasterHRMS Calendar or reply via email composer.");
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.message || "Failed to update RSVP.");
    } finally {
      setSavingRsvp(false);
    }
  };

  /* ----------------------------- HANDLER: CRM ------------------------------- */
  const handleCreateCrm = async () => {
    if (crmMode === "lead" && (!crmTitle.trim() || !crmContactName.trim())) {
      toast.error("Lead title and contact name are required.");
      return;
    }
    if (crmMode === "contact" && !crmContactName.trim()) {
      toast.error("Contact name is required.");
      return;
    }
    if (crmMode === "deal" && !crmTitle.trim()) {
      toast.error("Deal name is required.");
      return;
    }
    setSavingCrm(true);
    try {
      const existingLeadId = links.find((l) => l.entityType === "crm_lead")?.entityId;
      if (crmMode === "lead") {
        const res: any = await api.post("/crm/leads", {
          title: crmTitle.trim(),
          contactName: crmContactName.trim(),
          company: crmCompany.trim(),
          email: crmEmail.trim(),
          phone: crmPhone.trim(),
          stage: crmStage || "new",
          value: Number(crmValue) || 0,
          priority: "medium",
          source: "Email",
          assignedTo: crmOwner || undefined,
          notes: crmNotes.trim(),
        });
        const id = res?.id || res?.lead?.id || res?.data?.id;
        if (id) await createLink("crm_lead", String(id), `Lead: ${crmTitle.trim()}`);
        toast.success("CRM Lead created & linked.");
      } else if (crmMode === "contact") {
        const res: any = await api.post("/crm/contacts", {
          name: crmContactName.trim(),
          email: crmEmail.trim(),
          phone: crmPhone.trim(),
          company: crmCompany.trim(),
          owner: crmOwner || undefined,
          status: "active",
          notes: crmNotes.trim(),
          activities: [
            {
              id: `email-${Date.now()}`,
              type: "email",
              subject: subject || "Email Inquiry",
              date: new Date().toISOString(),
              summary: `Linked from Mail (${sender.email})`,
            },
          ],
        });
        const id = res?.id || res?.contact?.id || res?.data?.id;
        if (id) await createLink("crm_contact", String(id), `Contact: ${crmContactName.trim()}`);
        toast.success("CRM Contact created & linked.");
      } else {
        const res: any = await api.post("/crm/deals", {
          name: crmTitle.trim(),
          customer: crmCompany.trim() || crmContactName.trim() || "Email Prospect",
          pipelineId: activePipeline?.id || "pip-1",
          stage: crmStage || "Proposal",
          value: Number(crmValue) || 0,
          closeDate: new Date(Date.now() + 14 * 86400_000).toISOString().slice(0, 10),
          owner: crmOwner || undefined,
          status: "Open",
          leadId: existingLeadId || undefined,
          notes: crmNotes.trim(),
        });
        const id = res?.id || res?.deal?.id || res?.data?.id;
        if (id) await createLink("crm_deal", String(id), `Deal: ${crmTitle.trim()}`);
        toast.success("CRM Deal created & linked.");
      }
      qc.invalidateQueries({ queryKey: ["mail-crm-duplicates", crmEmail] });
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.message || "CRM request failed.");
    } finally {
      setSavingCrm(false);
    }
  };

  return (
    <aside className="w-80 xl:w-[360px] shrink-0 border-l border-border bg-card flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="px-3.5 py-2.5 border-b border-border flex items-center justify-between bg-muted/20">
        <span className="text-xs font-semibold text-foreground">Workspace Ecosystem</span>
        <Button aria-label="Close" type="button" variant="ghost" size="icon" className="size-7" onClick={onClose}>
          <X className="size-3.5" />
        </Button>
      </div>

      {/* Tab Strip — Real Ecosystem Modules Only (No AI) */}
      <div className="grid grid-cols-5 border-b border-border bg-muted/10 text-[11px]">
        {(
          [
            { id: "tasks", label: "To-Do", icon: CheckSquare },
            { id: "projects", label: "Project", icon: FolderKanban },
            { id: "crm", label: "CRM", icon: Users },
            { id: "calendar", label: "Event", icon: CalendarPlus },
            { id: "links", label: `Links${links.length > 0 ? ` (${links.length})` : ""}`, icon: Link2 },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onTabChange(t.id)}
              className={cn(
                "py-2 flex flex-col items-center gap-0.5 font-medium transition-colors border-b-2",
                activeTab === t.id
                  ? "border-primary text-primary bg-primary/5"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              <Icon className="size-3.5" />
              <span className="truncate max-w-full px-0.5">{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3 text-xs">
        {/* ==================== TO-DO TAB ==================== */}
        {activeTab === "tasks" && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="font-semibold text-foreground">Convert Email to To-Do</p>
              <Link to={`${todoPortalPrefix}/todo`} className="text-[11px] text-primary hover:underline inline-flex items-center gap-1">
                Open To-Do <ExternalLink className="size-3" />
              </Link>
            </div>

            {existingTodoLink && (
              <div className="p-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 space-y-1">
                <p className="font-semibold text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                  <CheckCircle2 className="size-3.5 shrink-0" />
                  Already converted to To-Do
                </p>
                <p className="text-[11px] text-muted-foreground truncate">
                  {existingTodoLink.hydrated?.title || existingTodoLink.entityLabel} •{" "}
                  {existingTodoLink.hydrated?.status || "Active"}
                </p>
                <Link
                  to={existingTodoLink.resolvedUrl || `${todoPortalPrefix}/todo?taskId=${existingTodoLink.entityId}`}
                  className="inline-flex items-center gap-1 text-[11px] text-primary font-medium hover:underline"
                >
                  Open Existing To-Do <ExternalLink className="size-3" />
                </Link>
              </div>
            )}

            <div className="space-y-2">
              <label className="text-[11px] text-muted-foreground">Task Title</label>
              <Input value={todoTitle} onChange={(e) => setTodoTitle(e.target.value)} className="h-8 text-xs" />

              <label className="text-[11px] text-muted-foreground">Description (editable)</label>
              <Textarea
                value={todoDescription}
                onChange={(e) => setTodoDescription(e.target.value)}
                rows={4}
                className="text-xs"
              />

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] text-muted-foreground">Priority</label>
                  <select
                    value={todoPriority}
                    onChange={(e) => setTodoPriority(e.target.value as any)}
                    className="w-full h-8 rounded-md border border-border bg-background px-2 text-xs"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] text-muted-foreground">Status</label>
                  <select
                    value={todoStatus}
                    onChange={(e) => setTodoStatus(e.target.value as any)}
                    className="w-full h-8 rounded-md border border-border bg-background px-2 text-xs"
                  >
                    <option value="open">Open / Pending</option>
                    <option value="completed">Completed</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] text-muted-foreground">Category</label>
                  <select
                    value={todoTag}
                    onChange={(e) => setTodoTag(e.target.value)}
                    className="w-full h-8 rounded-md border border-border bg-background px-2 text-xs"
                  >
                    <option value="work">Work</option>
                    <option value="followup">Follow Up</option>
                    <option value="urgent">Urgent</option>
                    {todoCategories.map((c) => (
                      <option key={c.id || c.name} value={String(c.name).toLowerCase()}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] text-muted-foreground">Due Date</label>
                  <DatePickerInput value={todoDueDate} onChange={(e) => setTodoDueDate(e.target.value)} className="h-8 text-xs" />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] text-muted-foreground flex items-center justify-between">
                  <span>Assign Employees ({todoAssigneeIds.length} selected)</span>
                  {loadingTodoAssignees && <Loader2 className="size-3 animate-spin" />}
                </label>
                <div className="max-h-28 overflow-y-auto rounded-lg border border-border p-1.5 space-y-1 bg-background">
                  {todoAssignees.length === 0 ? (
                    <p className="text-[11px] text-muted-foreground p-1">
                      Only self-assignment or eligible teammates available for your role.
                    </p>
                  ) : (
                    todoAssignees.map((emp) => {
                      const checked = todoAssigneeIds.includes(String(emp.id));
                      return (
                        <label
                          key={emp.id}
                          className="flex items-center gap-2 px-1.5 py-1 rounded hover:bg-muted/50 cursor-pointer text-[11px]"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              setTodoAssigneeIds((prev) =>
                                e.target.checked ? [...prev, String(emp.id)] : prev.filter((x) => x !== String(emp.id))
                              );
                            }}
                          />
                          <span className="truncate font-medium">{emp.name}</span>
                          {emp.department && (
                            <span className="text-[10px] text-muted-foreground ml-auto shrink-0">{emp.department}</span>
                          )}
                        </label>
                      );
                    })
                  )}
                </div>
              </div>

              <Button
                type="button"
                size="sm"
                className="w-full h-8 text-xs"
                onClick={handleCreateTodo}
                disabled={savingTodo || Boolean(existingTodoLink)}
              >
                {savingTodo ? <Loader2 className="size-3.5 animate-spin mr-1" /> : <CheckSquare className="size-3.5 mr-1" />}
                {existingTodoLink ? "Already Created (Open Above)" : "Create To-Do & Link Email"}
              </Button>
            </div>
          </div>
        )}

        {/* ==================== PROJECTS TAB ==================== */}
        {activeTab === "projects" && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="font-semibold text-foreground">Create Project Task</p>
              <Link to={projectsBaseRoute} className="text-[11px] text-primary hover:underline inline-flex items-center gap-1">
                Open Projects <ExternalLink className="size-3" />
              </Link>
            </div>

            {projectsError || (!loadingProjects && accessibleProjects.length === 0) ? (
              <div className="p-3 rounded-xl border border-border bg-muted/30 space-y-1.5">
                <p className="font-semibold text-foreground flex items-center gap-1.5">
                  <AlertTriangle className="size-3.5 text-amber-500" />
                  {projectsError ? "Projects Module Unavailable" : "No Authorized Projects Assigned"}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {projectsError
                    ? "Your current role or workspace entitlement does not allow creating project tasks."
                    : "You are not currently assigned as owner, member, or task assignee on any active project."}
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="space-y-1">
                  <label className="text-[11px] text-muted-foreground flex items-center justify-between">
                    <span>Authorized Project</span>
                    {loadingProjects && <Loader2 className="size-3 animate-spin" />}
                  </label>
                  <select
                    value={projectId}
                    onChange={(e) => {
                      setProjectId(e.target.value);
                      setProjAssigneeIds([]);
                    }}
                    className="w-full h-8 rounded-md border border-border bg-background px-2 text-xs"
                  >
                    {accessibleProjects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.status})
                      </option>
                    ))}
                  </select>
                </div>

                {selectedProjectDetail?.project && (
                  <div className="p-2 rounded-lg border border-border bg-muted/20 flex items-center justify-between text-[11px]">
                    <span className="truncate font-medium">
                      Status: {selectedProjectDetail.project.status} • Progress: {selectedProjectDetail.project.progress ?? 0}%
                    </span>
                    <Badge variant="outline" className="text-[10px]">
                      {selectedProjectDetail.myAccessLevel || "member"}
                    </Badge>
                  </div>
                )}

                {!canWriteSelectedProject && selectedProjectDetail && (
                  <p className="text-[11px] text-amber-600 bg-amber-500/10 border border-amber-500/30 rounded-md px-2 py-1.5">
                    You have read-only (`can_view`) access to this project and cannot create tasks.
                  </p>
                )}

                <label className="text-[11px] text-muted-foreground">Task Title</label>
                <Input value={projTaskTitle} onChange={(e) => setProjTaskTitle(e.target.value)} className="h-8 text-xs" />

                <label className="text-[11px] text-muted-foreground">Description</label>
                <Textarea value={projTaskDesc} onChange={(e) => setProjTaskDesc(e.target.value)} rows={3} className="text-xs" />

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] text-muted-foreground">Workflow Status</label>
                    <select
                      value={projTaskStatus}
                      onChange={(e) => setProjTaskStatus(e.target.value)}
                      className="w-full h-8 rounded-md border border-border bg-background px-2 text-xs"
                    >
                      {projectTaskStates.map((st: any) => (
                        <option key={st.key} value={st.key}>
                          {st.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] text-muted-foreground">Priority</label>
                    <select
                      value={projTaskPriority}
                      onChange={(e) => setProjTaskPriority(e.target.value as any)}
                      className="w-full h-8 rounded-md border border-border bg-background px-2 text-xs"
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                      <option value="urgent">Urgent</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-[11px] text-muted-foreground">Due Date</label>
                  <DatePickerInput value={projTaskDueDate} onChange={(e) => setProjTaskDueDate(e.target.value)} className="h-8 text-xs" />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] text-muted-foreground flex items-center justify-between">
                    <span>Project Assignees ({projAssigneeIds.length} selected)</span>
                    {loadingProjectDetail && <Loader2 className="size-3 animate-spin" />}
                  </label>
                  <div className="max-h-28 overflow-y-auto rounded-lg border border-border p-1.5 space-y-1 bg-background">
                    {projectAssignablePeople.length === 0 ? (
                      <p className="text-[11px] text-muted-foreground p-1">No project members loaded.</p>
                    ) : (
                      projectAssignablePeople.map((person) => {
                        const checked = projAssigneeIds.includes(person.id);
                        return (
                          <label
                            key={person.id}
                            className="flex items-center gap-2 px-1.5 py-1 rounded hover:bg-muted/50 cursor-pointer text-[11px]"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                setProjAssigneeIds((prev) =>
                                  e.target.checked ? [...prev, person.id] : prev.filter((x) => x !== person.id)
                                );
                              }}
                            />
                            <span className="truncate font-medium">{person.name}</span>
                            {person.email && (
                              <span className="text-[10px] text-muted-foreground ml-auto truncate max-w-[120px]">
                                {person.email}
                              </span>
                            )}
                          </label>
                        );
                      })
                    )}
                  </div>
                </div>

                <Button
                  type="button"
                  size="sm"
                  className="w-full h-8 text-xs"
                  onClick={handleCreateProjectTask}
                  disabled={savingProjTask || !projectId || !canWriteSelectedProject}
                >
                  {savingProjTask ? <Loader2 className="size-3.5 animate-spin mr-1" /> : <FolderKanban className="size-3.5 mr-1" />}
                  Add Task to Project
                </Button>
              </div>
            )}
          </div>
        )}

        {/* ==================== CALENDAR TAB ==================== */}
        {activeTab === "calendar" && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="font-semibold text-foreground">Calendar & Meeting</p>
              <Link to={`${calendarPortalPrefix}/calendar`} className="text-[11px] text-primary hover:underline inline-flex items-center gap-1">
                Open Calendar <ExternalLink className="size-3" />
              </Link>
            </div>

            {calendarInvite?.detected && (
              <div className="p-2.5 rounded-lg border border-primary/30 bg-primary/5 space-y-2 text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-primary">
                    {calendarInvite.source === "ics" ? ".ics Invitation Detected" : "Meeting Details Detected"}
                  </span>
                  {calendarInvite.method && <Badge variant="outline" className="text-[10px]">{calendarInvite.method}</Badge>}
                </div>
                {calendarInvite.organizer && (
                  <p className="text-muted-foreground truncate">Organizer: {calendarInvite.organizer}</p>
                )}
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-6 px-2 text-[10px] gap-1 text-emerald-700 border-emerald-500/30"
                    disabled={savingRsvp}
                    onClick={() => handleRsvp("accepted")}
                  >
                    <CheckCircle2 className="size-3" /> Accept
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-6 px-2 text-[10px] gap-1 text-amber-700 border-amber-500/30"
                    disabled={savingRsvp}
                    onClick={() => handleRsvp("tentative")}
                  >
                    <HelpCircle className="size-3" /> Tentative
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-6 px-2 text-[10px] gap-1 text-rose-700 border-rose-500/30"
                    disabled={savingRsvp}
                    onClick={() => handleRsvp("declined")}
                  >
                    <XCircle className="size-3" /> Decline
                  </Button>
                </div>
              </div>
            )}

            <div className="space-y-2">
              <label className="text-[11px] text-muted-foreground">Event Title</label>
              <Input value={eventTitle} onChange={(e) => setEventTitle(e.target.value)} className="h-8 text-xs" />

              <div className="grid grid-cols-1 gap-2">
                <div>
                  <label className="text-[11px] text-muted-foreground">Start Date & Time</label>
                  <Input type="datetime-local" value={eventStart} onChange={(e) => setEventStart(e.target.value)} className="h-8 text-xs" />
                </div>
                <div>
                  <label className="text-[11px] text-muted-foreground">End Date & Time</label>
                  <Input type="datetime-local" value={eventEnd} onChange={(e) => setEventEnd(e.target.value)} className="h-8 text-xs" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] text-muted-foreground">Category</label>
                  <select
                    value={eventCategory}
                    onChange={(e) => setEventCategory(e.target.value)}
                    className="w-full h-8 rounded-md border border-border bg-background px-2 text-xs"
                  >
                    {calendarCategories.length > 0 ? (
                      calendarCategories.map((c) => (
                        <option key={c.slug || c.id} value={c.slug || c.name}>
                          {c.name}
                        </option>
                      ))
                    ) : (
                      <>
                        <option value="meeting">Meeting</option>
                        <option value="task">Task</option>
                        <option value="reminder">Reminder</option>
                      </>
                    )}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] text-muted-foreground">Visibility</label>
                  <select
                    value={eventVisibility}
                    onChange={(e) => setEventVisibility(e.target.value as "private" | "team" | "organization")}
                    className="w-full h-8 rounded-md border border-border bg-background px-2 text-xs"
                  >
                    <option value="team">Shared (Team)</option>
                    <option value="private">Private</option>
                    <option value="organization">Company Public</option>
                  </select>
                </div>
              </div>

              <Input placeholder="Meeting Link (Zoom/Meet/Teams)" value={eventLink} onChange={(e) => setEventLink(e.target.value)} className="h-8 text-xs" />
              <Input placeholder="Location / Conference Room" value={eventLocation} onChange={(e) => setEventLocation(e.target.value)} className="h-8 text-xs" />

              <div>
                <label className="text-[11px] text-muted-foreground">Recurrence</label>
                <select
                  value={eventRecurrence}
                  onChange={(e) => setEventRecurrence(e.target.value)}
                  className="w-full h-8 rounded-md border border-border bg-background px-2 text-xs"
                >
                  <option value="">Does not repeat</option>
                  <option value="FREQ=DAILY">Daily</option>
                  <option value="FREQ=WEEKLY">Weekly</option>
                  <option value="FREQ=MONTHLY">Monthly</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] text-muted-foreground">
                  Invite Workspace Attendees ({eventAttendeeIds.length} selected)
                </label>
                <div className="max-h-24 overflow-y-auto rounded-lg border border-border p-1.5 space-y-1 bg-background">
                  {calendarRecipients.map((r) => {
                    const checked = eventAttendeeIds.includes(String(r.id));
                    return (
                      <label
                        key={r.id}
                        className="flex items-center gap-2 px-1.5 py-1 rounded hover:bg-muted/50 cursor-pointer text-[11px]"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            setEventAttendeeIds((prev) =>
                              e.target.checked ? [...prev, String(r.id)] : prev.filter((x) => x !== String(r.id))
                            );
                          }}
                        />
                        <span className="truncate font-medium">{r.name}</span>
                        {r.department && (
                          <span className="text-[10px] text-muted-foreground ml-auto">{r.department}</span>
                        )}
                      </label>
                    );
                  })}
                </div>
              </div>

              <Textarea
                placeholder="Agenda / Notes"
                value={eventDesc}
                onChange={(e) => setEventDesc(e.target.value)}
                rows={3}
                className="text-xs"
              />

              <Button
                type="button"
                size="sm"
                className="w-full h-8 text-xs"
                onClick={handleCreateCalendarEvent}
                disabled={savingEvent || Boolean(existingCalendarLink)}
              >
                {savingEvent ? <Loader2 className="size-3.5 animate-spin mr-1" /> : <CalendarPlus className="size-3.5 mr-1" />}
                {existingCalendarLink ? "Already Scheduled (Check Links)" : "Schedule & Notify Attendees"}
              </Button>
            </div>
          </div>
        )}

        {/* ==================== CRM TAB ==================== */}
        {activeTab === "crm" && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="font-semibold text-foreground">CRM Integration</p>
              <Link
                to={crmMode === "lead" ? "/leads" : crmMode === "contact" ? "/contacts" : "/deals"}
                className="text-[11px] text-primary hover:underline inline-flex items-center gap-1"
              >
                Open {crmMode === "lead" ? "Leads" : crmMode === "contact" ? "Contacts" : "Deals"} <ExternalLink className="size-3" />
              </Link>
            </div>

            {!hasPermission("crm.leads.view") && !hasPermission("crm.contacts.view") && !hasPermission("crm.deals.view") ? (
              <div className="p-3 rounded-xl border border-border bg-muted/30 space-y-1">
                <p className="font-semibold text-foreground">CRM Access Restricted</p>
                <p className="text-[11px] text-muted-foreground">
                  Your current role does not include CRM Lead, Contact, or Deal permissions. Contact your Workspace Admin if you need CRM access.
                </p>
              </div>
            ) : (
              <>
                <div className="flex gap-1">
                  {(
                    [
                      { id: "lead", label: "Lead" },
                      { id: "contact", label: "Contact" },
                      { id: "deal", label: "Deal" },
                    ] as const
                  ).map((m) => (
                    <Button
                      key={m.id}
                      type="button"
                      size="sm"
                      variant={crmMode === m.id ? "default" : "outline"}
                      className="flex-1 h-7 text-[11px]"
                      onClick={() => setCrmMode(m.id)}
                    >
                      {m.label}
                    </Button>
                  ))}
                </div>

                {/* Duplicate Email Detection Banner */}
                {crmDuplicates?.hasDuplicates && (
                  <div className="p-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 space-y-1.5 text-[11px]">
                    <p className="font-semibold text-amber-700 dark:text-amber-400 flex items-center gap-1">
                      <AlertTriangle className="size-3.5 shrink-0" />
                      Matching CRM Record(s) Found
                    </p>
                    {Array.isArray(crmDuplicates.leads) &&
                      crmDuplicates.leads.map((l: any) => (
                        <div key={l.id} className="flex items-center justify-between gap-2 bg-background/80 rounded px-2 py-1">
                          <span className="truncate">
                            Lead: <strong>{l.title || l.contactName}</strong> ({l.stage})
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-6 px-2 text-[10px]"
                            onClick={() => createLink("crm_lead", l.id, `Lead: ${l.title || l.contactName}`)}
                          >
                            Link Existing
                          </Button>
                        </div>
                      ))}
                    {Array.isArray(crmDuplicates.contacts) &&
                      crmDuplicates.contacts.map((c: any) => (
                        <div key={c.id} className="flex items-center justify-between gap-2 bg-background/80 rounded px-2 py-1">
                          <span className="truncate">
                            Contact: <strong>{c.name}</strong>
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-6 px-2 text-[10px]"
                            onClick={() => createLink("crm_contact", c.id, `Contact: ${c.name}`)}
                          >
                            Link Existing
                          </Button>
                        </div>
                      ))}
                  </div>
                )}

                <div className="space-y-2">
                  {(crmMode === "lead" || crmMode === "deal") && (
                    <Input
                      placeholder={crmMode === "lead" ? "Lead title *" : "Deal name *"}
                      value={crmTitle}
                      onChange={(e) => setCrmTitle(e.target.value)}
                      className="h-8 text-xs"
                    />
                  )}
                  <Input
                    placeholder="Contact name *"
                    value={crmContactName}
                    onChange={(e) => setCrmContactName(e.target.value)}
                    className="h-8 text-xs"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <Input placeholder="Email" value={crmEmail} onChange={(e) => setCrmEmail(e.target.value)} className="h-8 text-xs" />
                    <Input placeholder="Phone" value={crmPhone} onChange={(e) => setCrmPhone(e.target.value)} className="h-8 text-xs" />
                  </div>
                  <Input placeholder="Company / Account" value={crmCompany} onChange={(e) => setCrmCompany(e.target.value)} className="h-8 text-xs" />

                  {crmMode === "deal" && crmPipelines.length > 0 && (
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[11px] text-muted-foreground">Pipeline</label>
                        <select
                          value={crmPipelineId}
                          onChange={(e) => setCrmPipelineId(e.target.value)}
                          className="w-full h-8 rounded-md border border-border bg-background px-2 text-xs"
                        >
                          {crmPipelines.map((p: any) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="text-[11px] text-muted-foreground">Stage</label>
                        <select
                          value={crmStage}
                          onChange={(e) => setCrmStage(e.target.value)}
                          className="w-full h-8 rounded-md border border-border bg-background px-2 text-xs"
                        >
                          {(Array.isArray(activePipeline?.stages) ? activePipeline.stages : ["Proposal", "Negotiation", "Closed Won"]).map(
                            (st: string) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            )
                          )}
                        </select>
                      </div>
                    </div>
                  )}

                  {crmMode === "lead" && (
                    <div>
                      <label className="text-[11px] text-muted-foreground">Lead Stage</label>
                      <select
                        value={crmStage || "new"}
                        onChange={(e) => setCrmStage(e.target.value)}
                        className="w-full h-8 rounded-md border border-border bg-background px-2 text-xs"
                      >
                        <option value="new">New</option>
                        <option value="contacted">Contacted</option>
                        <option value="qualified">Qualified</option>
                        <option value="proposal">Proposal</option>
                      </select>
                    </div>
                  )}

                  {(crmMode === "lead" || crmMode === "deal") && (
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[11px] text-muted-foreground">Estimated Value</label>
                        <Input type="number" min="0" value={crmValue} onChange={(e) => setCrmValue(e.target.value)} className="h-8 text-xs" />
                      </div>
                      <div>
                        <label className="text-[11px] text-muted-foreground">Owner / Salesperson</label>
                        <select
                          value={crmOwner}
                          onChange={(e) => setCrmOwner(e.target.value)}
                          className="w-full h-8 rounded-md border border-border bg-background px-2 text-xs"
                        >
                          <option value="">Unassigned / Self</option>
                          {calendarRecipients.map((r) => (
                            <option key={r.id} value={r.name}>
                              {r.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}

                  <Textarea
                    placeholder="Notes & email summary"
                    value={crmNotes}
                    onChange={(e) => setCrmNotes(e.target.value)}
                    rows={3}
                    className="text-xs"
                  />

                  <Button type="button" size="sm" className="w-full h-8 text-xs" onClick={handleCreateCrm} disabled={savingCrm}>
                    {savingCrm ? <Loader2 className="size-3.5 animate-spin mr-1" /> : <Users className="size-3.5 mr-1" />}
                    Create CRM {crmMode === "lead" ? "Lead" : crmMode === "contact" ? "Contact" : "Deal"}
                  </Button>
                </div>
              </>
            )}
          </div>
        )}

        {/* ==================== LINKS TAB (HYDRATED) ==================== */}
        {activeTab === "links" && (
          <div className="space-y-2.5">
            <p className="font-semibold text-foreground">Linked Workspace Records</p>
            {loadingLinks ? (
              <div className="py-6 flex items-center justify-center text-muted-foreground gap-2">
                <Loader2 className="size-4 animate-spin" /> Loading live record status...
              </div>
            ) : links.length === 0 ? (
              <div className="p-4 rounded-xl border border-dashed border-border text-center text-muted-foreground space-y-1">
                <Link2 className="size-6 mx-auto opacity-40" />
                <p>No workspace records linked to this email yet.</p>
                <p className="text-[11px]">Use the To-Do, Project, CRM, or Event tabs above to convert this email.</p>
              </div>
            ) : (
              links.map((l: any) => {
                const targetUrl = l.resolvedUrl || `${todoPortalPrefix}/todo`;
                const h = l.hydrated || {};
                return (
                  <div key={l.id} className="p-2.5 rounded-xl border border-border bg-muted/20 flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="outline" className="text-[9px] uppercase">
                          {String(l.entityType).replace(/_/g, " ")}
                        </Badge>
                        {h.exists === false ? (
                          <Badge variant="destructive" className="text-[9px]">Deleted</Badge>
                        ) : h.status ? (
                          <Badge variant="secondary" className="text-[9px]">{h.status}</Badge>
                        ) : null}
                      </div>
                      <Link to={targetUrl} className="font-semibold text-foreground hover:text-primary flex items-center gap-1 truncate">
                        <span className="truncate">{h.title || l.entityLabel}</span>
                        <ExternalLink className="size-3 shrink-0" />
                      </Link>
                      {h.assignee && (
                        <p className="text-[10px] text-muted-foreground truncate">Assigned: {h.assignee}</p>
                      )}
                      {h.startDate && (
                        <p className="text-[10px] text-muted-foreground flex items-center gap-1">
                          <Clock className="size-2.5" /> {new Date(h.startDate).toLocaleString()}
                        </p>
                      )}
                    </div>
                    <Button aria-label="Delete"
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-7 text-muted-foreground hover:text-destructive shrink-0"
                      onClick={async () => {
                        await api.delete(`/user/email-accounts/${accountId}/messages/${encodeURIComponent(messageUid || "")}/links/${l.id}`);
                        qc.invalidateQueries({ queryKey: ["mail-entity-links", accountId, messageUid] });
                        toast.success("Link removed.");
                      }}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
