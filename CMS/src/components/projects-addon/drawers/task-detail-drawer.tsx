"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, getAuthToken } from "@/lib/api";
import { toast } from "sonner";
import {
  X,
  Maximize2,
  Minimize2,
  Star,
  MoreVertical,
  Plus,
  Search,
  ChevronLeft,
  ChevronRight,
  Check,
  Trash2,
  Send,
  ClipboardList,
  Clock,
  Paperclip,
  Download,
} from "lucide-react";
import { CanonicalFileIcon, resolveCanonicalFileKind } from "@/components/ui/document-export-icons";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  getInitials,
  type ProjectMemberItem,
  type ProjectTaskItem,
  type ProjectTaskPerson,
  type ProjectTaskState,
  type ProjectTagDef,
  type ProjectSubtask,
  type ProjectSprintItem,
} from "../types";
import { PRIORITY_STYLE, getTagStyle } from "../views/tasks-kanban-view";

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

interface TaskDetailDrawerProps {
  open: boolean;
  projectId?: string;
  task: ProjectTaskItem | null; // null = create mode
  allTasks?: ProjectTaskItem[];
  sprints?: ProjectSprintItem[];
  defaultStatus?: string;
  defaultScheduledStart?: string;
  states: ProjectTaskState[];
  tagsCatalog: ProjectTagDef[];
  members: Array<ProjectMemberItem & { position?: string | null; department?: string | null }>;
  currentUserName: string;
  canEdit: boolean;
  canDelete: boolean;
  onClose: () => void;
  onSubmitTask: (payload: {
    id?: string;
    title: string;
    description: string;
    status: string;
    priority: ProjectTaskItem["priority"];
    assignees: ProjectTaskPerson[];
    viewers: ProjectTaskPerson[];
    tags: string[];
    subtasks: ProjectSubtask[];
    blockedByTaskIds?: string[];
    sprintId?: string | null;
    storyPoints?: number;
    recurrenceRule?: { frequency: string; interval: number; enabled: boolean } | null;
    estimatedHours?: number | null;
    attachments?: Array<{ id: string; name: string; url: string; sizeBytes?: number }>;
    dueDate: string;
    scheduledStart?: string;
    isFavorite: boolean;
    newComment?: string;
  }) => Promise<void>;
  onDeleteTask?: (taskId: string) => Promise<void>;
  onAddTagToCatalog: (label: string) => void;
}

export function TaskDetailDrawer({
  open,
  projectId,
  task,
  allTasks = [],
  sprints = [],
  defaultStatus = "todo",
  defaultScheduledStart,
  states,
  tagsCatalog,
  members,
  currentUserName,
  canEdit,
  canDelete,
  onClose,
  onSubmitTask,
  onDeleteTask,
  onAddTagToCatalog,
}: TaskDetailDrawerProps) {
  const isCreate = !task;

  const [expanded, setExpanded] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState(defaultStatus);
  const [priority, setPriority] = useState<ProjectTaskItem["priority"]>("medium");
  const [assignees, setAssignees] = useState<ProjectTaskPerson[]>([]);
  const [viewers, setViewers] = useState<ProjectTaskPerson[]>([]);
  const [tags, setTags] = useState<string[]>([]);
  const [subtasks, setSubtasks] = useState<ProjectSubtask[]>([]);
  const [dueDateStr, setDueDateStr] = useState("");
  const [dueTimeStr, setDueTimeStr] = useState("16:30");
  const [isFavorite, setIsFavorite] = useState(false);
  const [activeSubTab, setActiveSubTab] = useState<"description" | "comments" | "activities">("description");
  const [memberSearch, setMemberSearch] = useState("");
  const [viewerSearch, setViewerSearch] = useState("");
  const [newSubtask, setNewSubtask] = useState("");
  const [showSubtaskInput, setShowSubtaskInput] = useState(false);
  const [commentText, setCommentText] = useState("");
  const [newTagText, setNewTagText] = useState("");
  const [calMonth, setCalMonth] = useState<Date>(() => new Date());
  const [saving, setSaving] = useState(false);
  const [estimatedHours, setEstimatedHours] = useState("0");
  const [blockedByTaskIds, setBlockedByTaskIds] = useState<string[]>([]);
  const [sprintId, setSprintId] = useState<string>("");
  const [storyPoints, setStoryPoints] = useState<string>("0");
  const [recurrenceFreq, setRecurrenceFreq] = useState<string>("none");
  const [logHoursInput, setLogHoursInput] = useState("1");
  const [logNotesInput, setLogNotesInput] = useState("");
  const [attachments, setAttachments] = useState<Array<{ id: string; name: string; url: string; sizeBytes?: number }>>([]);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const attachInputRef = useRef<HTMLInputElement | null>(null);
  const resolvedProjectId = projectId || task?.projectId;
  const queryClient = useQueryClient();

  const { data: activeTimerData } = useQuery<any>({
    queryKey: ["project-active-timer"],
    queryFn: async () => {
      const res: any = await api.get("/projects/timer/active");
      const raw = res?.data || res || {};
      return raw.timer || null;
    },
    enabled: Boolean(open),
  });

  const startTimerMutation = useMutation({
    mutationFn: async () =>
      api.post("/projects/timer/start", {
        projectId: task?.projectId,
        taskId: task?.id,
        notes: `${task?.taskKey || ""} ${task?.title || ""}`.trim(),
      }),
    onSuccess: () => {
      toast.success("Live timer started");
      queryClient.invalidateQueries({ queryKey: ["project-active-timer"] });
    },
  });

  const stopTimerMutation = useMutation({
    mutationFn: async () => api.post("/projects/timer/stop", {}),
    onSuccess: (res: any) => {
      const payload = res?.data || res || {};
      toast.success(payload.message || "Timer stopped & logged to Timesheets");
      queryClient.invalidateQueries({ queryKey: ["project-active-timer"] });
      queryClient.invalidateQueries({ queryKey: ["task-timesheets", task?.id] });
    },
  });

  const { data: taskTimesheets = [] } = useQuery<any[]>({
    queryKey: ["task-timesheets", task?.id],
    queryFn: async () => {
      if (!task?.id) return [];
      const res: any = await api.get(`/timesheets?taskId=${encodeURIComponent(task.id)}`);
      const raw = res?.data || res || {};
      return Array.isArray(raw.items) ? raw.items : Array.isArray(raw) ? raw : [];
    },
    enabled: Boolean(open && task?.id),
  });

  const logTimeMutation = useMutation({
    mutationFn: async () =>
      api.post("/timesheets", {
        projectId: task?.projectId,
        taskId: task?.id,
        date: new Date().toISOString().slice(0, 10),
        hours: Number(logHoursInput || 1),
        description: logNotesInput.trim() || `Work logged on ${task?.taskKey || task?.title}`,
      }),
    onSuccess: () => {
      toast.success("Hours logged to Timesheets");
      setLogNotesInput("");
      queryClient.invalidateQueries({ queryKey: ["task-timesheets", task?.id] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to log hours");
    },
  });

  useEffect(() => {
    if (!open) return;
    setActiveSubTab("description");
    setCommentText("");
    setMemberSearch("");
    setViewerSearch("");
    setLogHoursInput("1");
    setLogNotesInput("");
    if (task) {
      setTitle(task.title || "");
      setDescription(task.description || "");
      setStatus(task.status || "todo");
      setPriority(task.priority || "medium");
      setAssignees(task.assignees || []);
      setViewers(task.viewers || []);
      setTags(task.tags || []);
      setSubtasks(task.subtasks || []);
      setEstimatedHours(String(task.estimatedHours || 0));
      setBlockedByTaskIds(Array.isArray(task.blockedByTaskIds) ? task.blockedByTaskIds : []);
      setSprintId(task.sprintId || "");
      setStoryPoints(String(task.storyPoints || 0));
      setRecurrenceFreq(task.recurrenceRule?.frequency || "none");
      setAttachments(Array.isArray(task.attachments) ? task.attachments : []);
      setIsFavorite(Boolean(task.isFavorite));
      if (task.dueDate) {
        const d = new Date(task.dueDate);
        if (!Number.isNaN(d.getTime())) {
          setDueDateStr(d.toISOString().slice(0, 10));
          setDueTimeStr(d.toTimeString().slice(0, 5));
          setCalMonth(new Date(d.getFullYear(), d.getMonth(), 1));
        }
      } else {
        setDueDateStr("");
      }
      setShowSubtaskInput(false);
    } else {
      setTitle("");
      setDescription("");
      setStatus(defaultStatus || "todo");
      setPriority("medium");
      setAssignees([]);
      setViewers([]);
      setTags([]);
      setSubtasks([]);
      setEstimatedHours("0");
      setBlockedByTaskIds([]);
      setSprintId("");
      setStoryPoints("0");
      setRecurrenceFreq("none");
      setAttachments([]);
      setIsFavorite(false);
      setDueDateStr("");
      setDueTimeStr("16:30");
      setCalMonth(new Date());
      setShowSubtaskInput(false);
    }
  }, [open, task?.id, defaultStatus]);

  const calendarDays = useMemo(() => {
    const year = calMonth.getFullYear();
    const month = calMonth.getMonth();
    const first = new Date(year, month, 1);
    const startOffset = (first.getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const prevDays = new Date(year, month, 0).getDate();
    const toLocalYmd = (dt: Date) =>
      `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
    const cells: { date: string; dayNum: number; inMonth: boolean }[] = [];

    for (let i = startOffset - 1; i >= 0; i--) {
      const d = prevDays - i;
      const dt = new Date(year, month - 1, d);
      cells.push({ date: toLocalYmd(dt), dayNum: d, inMonth: false });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dt = new Date(year, month, d);
      cells.push({ date: toLocalYmd(dt), dayNum: d, inMonth: true });
    }
    let nextDay = 1;
    while (cells.length % 7 !== 0) {
      const dt = new Date(year, month + 1, nextDay++);
      cells.push({ date: toLocalYmd(dt), dayNum: dt.getDate(), inMonth: false });
    }
    return cells;
  }, [calMonth]);

  if (!open) return null;

  const formattedDueDisplay = dueDateStr
    ? `${new Date(`${dueDateStr}T${dueTimeStr || "16:30"}`).toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      })} | ${dueTimeStr || "04:30"}`
    : "Empty";

  const personMatches = (
    p: ProjectTaskPerson,
    m: { userId?: string | null; email?: string | null; name?: string | null }
  ) => {
    const pEmail = String(p.email || "").trim().toLowerCase();
    const mEmail = String(m.email || "").trim().toLowerCase();
    if (pEmail && mEmail) return pEmail === mEmail;
    if (p.userId && m.userId && String(p.userId) === String(m.userId)) return true;
    const pName = String(p.name || "").trim().toLowerCase();
    const mName = String(m.name || "").trim().toLowerCase();
    return Boolean(pName && mName && pName === mName);
  };

  const togglePerson = (
    list: ProjectTaskPerson[],
    setter: (next: ProjectTaskPerson[]) => void,
    person: ProjectMemberItem
  ) => {
    const exists = list.some((p) => personMatches(p, person));
    if (exists) {
      setter(list.filter((p) => !personMatches(p, person)));
    } else {
      setter([
        ...list,
        {
          userId: person.userId || null,
          name: person.name,
          email: person.email,
          avatarUrl: person.avatarUrl || null,
        },
      ]);
    }
  };

  const handleSave = async () => {
    if (!title.trim()) return;
    try {
      setSaving(true);
      const dueIso = dueDateStr ? new Date(`${dueDateStr}T${dueTimeStr || "16:30"}:00`).toISOString() : "";
      await onSubmitTask({
        id: task?.id,
        title: title.trim(),
        description: description.slice(0, 2000),
        status,
        priority,
        assignees,
        viewers,
        tags,
        subtasks,
        blockedByTaskIds,
        sprintId: sprintId || null,
        storyPoints: Number(storyPoints || 0),
        recurrenceRule:
          recurrenceFreq !== "none"
            ? { frequency: recurrenceFreq, interval: 1, enabled: true }
            : null,
        estimatedHours: Number(estimatedHours || 0),
        attachments,
        dueDate: dueIso,
        scheduledStart: defaultScheduledStart || task?.scheduledStart,
        isFavorite,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handlePostComment = async () => {
    if (!task || !commentText.trim()) return;
    try {
      setSaving(true);
      const dueIso = dueDateStr ? new Date(`${dueDateStr}T${dueTimeStr || "16:30"}:00`).toISOString() : "";
      await onSubmitTask({
        id: task.id,
        title: title.trim() || task.title,
        description,
        status,
        priority,
        assignees,
        viewers,
        tags,
        subtasks,
        dueDate: dueIso,
        isFavorite,
        newComment: commentText.trim(),
      });
      setCommentText("");
    } finally {
      setSaving(false);
    }
  };

  const pStyle = PRIORITY_STYLE[priority] || PRIORITY_STYLE.medium;
  const activeState = states.find((s) => s.key === status);

  return (
    <div className="fixed inset-0 z-[1050] flex justify-end bg-black/30 backdrop-blur-[1px]" onClick={onClose}>
      <div
        data-testid="task-detail-drawer"
        onClick={(e) => e.stopPropagation()}
        className={cn(
          "h-full bg-card border-l border-border shadow-2xl flex flex-col justify-between transition-all duration-200 w-full",
          expanded ? "max-w-[780px]" : "max-w-[540px]"
        )}
      >
        {/* Top Action Strip */}
        <div className="px-6 pt-5 pb-3 flex items-center justify-between border-b border-border/50">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              aria-label="Close drawer"
              className="size-8 rounded-xl inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
            >
              <X className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => setExpanded((p) => !p)}
              aria-label="Expand drawer"
              className="size-8 rounded-xl inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
            >
              {expanded ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!canEdit}
              onClick={() => setIsFavorite((p) => !p)}
              className="size-8 rounded-xl inline-flex items-center justify-center hover:bg-muted cursor-pointer"
              title="Star Task"
            >
              <Star className={cn("size-4", isFavorite ? "fill-amber-400 text-amber-400" : "text-muted-foreground")} />
            </button>
            {task && canDelete && onDeleteTask && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="size-8 rounded-xl inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
                  >
                    <MoreVertical className="size-4" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="rounded-xl">
                  <DropdownMenuItem
                    onClick={async () => {
                      await onDeleteTask(task.id);
                      onClose();
                    }}
                    className="text-rose-600 focus:text-rose-600 gap-2 cursor-pointer"
                  >
                    <Trash2 className="size-3.5" />
                    Delete Task
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Task Title */}
          <div>
            <input
              data-testid="input-task-drawer-title"
              value={title}
              disabled={!canEdit}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Enter your Task Name"
              className="w-full text-2xl font-bold tracking-tight bg-transparent border-0 outline-none placeholder:text-muted-foreground/50 text-foreground"
            />
          </div>

          {/* Key-Value Property Inspector */}
          <div className="space-y-3 text-xs">
            {/* Assigned to */}
            <div className="grid grid-cols-[120px_1fr] items-center gap-3">
              <span className="text-muted-foreground font-medium">Assigned to</span>
              <div className="flex flex-wrap items-center gap-1.5">
                {assignees.length === 0 ? (
                  <span className="text-muted-foreground">Empty</span>
                ) : (
                  assignees.map((p, idx) => (
                    <span
                      key={`${p.name}-${idx}`}
                      className="inline-flex items-center gap-1.5 pl-1 pr-2 py-0.5 rounded-full bg-muted/60 border border-border/60 text-foreground font-medium"
                    >
                      <Avatar className="size-5">
                        {p.avatarUrl && <AvatarImage src={p.avatarUrl} alt={p.name} />}
                        <AvatarFallback className="text-[9px] font-semibold bg-primary/15 text-primary">
                          {getInitials(p.name)}
                        </AvatarFallback>
                      </Avatar>
                      {p.name}
                    </span>
                  ))
                )}

                {canEdit && (
                  <Popover>
                    <PopoverTrigger asChild>
                      <button
                        type="button"
                        data-testid="btn-task-assignees-picker"
                        className="size-6 rounded-full border border-border/80 bg-muted/40 hover:bg-muted inline-flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        <Plus className="size-3.5" />
                      </button>
                    </PopoverTrigger>
                    <PopoverContent align="start" className="w-72 p-2.5 rounded-2xl space-y-2">
                      <div className="flex items-center justify-between px-1">
                        <span className="text-xs font-semibold">Assign Organization Member</span>
                        <span className="text-[10px] text-muted-foreground">{members.length} available</span>
                      </div>
                      <div className="relative">
                        <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-2.5" />
                        <Input
                          value={memberSearch}
                          onChange={(e) => setMemberSearch(e.target.value)}
                          placeholder="Search employee name or role..."
                          className="h-8 pl-8 text-xs rounded-xl bg-muted/50 border-0"
                        />
                      </div>
                      <div className="max-h-52 overflow-y-auto space-y-1">
                        {members
                          .filter((m) => {
                            const q = memberSearch.toLowerCase();
                            return (
                              !q ||
                              m.name.toLowerCase().includes(q) ||
                              (m.email || "").toLowerCase().includes(q) ||
                              (m.position || "").toLowerCase().includes(q)
                            );
                          })
                          .map((m, idx) => {
                            const selected = assignees.some((a) => personMatches(a, m));
                            return (
                              <button
                                key={`${m.id || ""}-${m.email || m.name}-${idx}`}
                                type="button"
                                onClick={() => togglePerson(assignees, setAssignees, m)}
                                className={cn(
                                  "w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl text-xs cursor-pointer transition-colors",
                                  selected ? "bg-primary/10 text-primary" : "hover:bg-muted/60"
                                )}
                              >
                                <span className="flex items-center gap-2.5 min-w-0 text-left">
                                  <Avatar className="size-7 shrink-0">
                                    {m.avatarUrl && <AvatarImage src={m.avatarUrl} alt={m.name} />}
                                    <AvatarFallback className="text-[10px] font-semibold bg-primary/15 text-primary">
                                      {getInitials(m.name)}
                                    </AvatarFallback>
                                  </Avatar>
                                  <span className="min-w-0">
                                    <span className="block truncate font-semibold text-foreground">{m.name}</span>
                                    <span className="block truncate text-[10px] text-muted-foreground">
                                      {m.position || m.email}
                                    </span>
                                  </span>
                                </span>
                                {selected && <Check className="size-3.5 text-primary shrink-0" />}
                              </button>
                            );
                          })}
                        {members.filter((m) => {
                          const q = memberSearch.toLowerCase();
                          return (
                            !q ||
                            m.name.toLowerCase().includes(q) ||
                            (m.email || "").toLowerCase().includes(q) ||
                            (m.position || "").toLowerCase().includes(q)
                          );
                        }).length === 0 && (
                          <p className="text-[11px] text-muted-foreground text-center py-4">
                            No organization employees match your search.
                          </p>
                        )}
                      </div>
                    </PopoverContent>
                  </Popover>
                )}
              </div>
            </div>

            {/* Due Date with Calendar Popover */}
            <div className="grid grid-cols-[120px_1fr] items-center gap-3">
              <span className="text-muted-foreground font-medium">Due Date</span>
              <Popover>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    disabled={!canEdit}
                    data-testid="btn-task-duedate-picker"
                    className={cn(
                      "text-left font-medium transition-colors",
                      dueDateStr ? "text-foreground" : "text-muted-foreground",
                      canEdit && "hover:text-primary cursor-pointer"
                    )}
                  >
                    {formattedDueDisplay}
                  </button>
                </PopoverTrigger>
                <PopoverContent align="start" className="w-[270px] p-3 rounded-2xl space-y-3">
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() =>
                        setCalMonth((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1))
                      }
                      className="size-7 rounded-lg hover:bg-muted inline-flex items-center justify-center cursor-pointer"
                    >
                      <ChevronLeft className="size-4" />
                    </button>
                    <span className="text-xs font-semibold">
                      {calMonth.toLocaleDateString("en-US", { month: "long", year: "numeric" })}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setCalMonth((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1))
                      }
                      className="size-7 rounded-lg hover:bg-muted inline-flex items-center justify-center cursor-pointer"
                    >
                      <ChevronRight className="size-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-muted-foreground">
                    {WEEKDAYS.map((w) => (
                      <div key={w}>{w}</div>
                    ))}
                  </div>
                  <div className="grid grid-cols-7 gap-1 text-center text-xs">
                    {calendarDays.map((cell) => {
                      const isSel = cell.date === dueDateStr;
                      return (
                        <button
                          key={cell.date}
                          type="button"
                          onClick={() => setDueDateStr(cell.date)}
                          className={cn(
                            "size-8 rounded-lg flex items-center justify-center cursor-pointer transition-colors",
                            !cell.inMonth && "text-muted-foreground/40",
                            isSel
                              ? "bg-primary text-primary-foreground font-semibold shadow-xs"
                              : "hover:bg-muted text-foreground"
                          )}
                        >
                          {cell.dayNum}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/60">
                    <span className="text-[11px] text-muted-foreground">Time</span>
                    <Input
                      type="time"
                      value={dueTimeStr}
                      onChange={(e) => setDueTimeStr(e.target.value)}
                      className="h-7 w-28 text-xs"
                    />
                  </div>
                </PopoverContent>
              </Popover>
            </div>

            {/* Status & Priority */}
            <div className="grid grid-cols-[120px_1fr] items-center gap-3">
              <span className="text-muted-foreground font-medium">Status</span>
              <div className="flex items-center gap-2 flex-wrap">
                {canEdit ? (
                  <>
                    <Popover>
                      <PopoverTrigger asChild>
                        <button
                          type="button"
                          className={cn("px-2.5 py-1 rounded-md font-medium cursor-pointer", pStyle.badge)}
                        >
                          {pStyle.label}
                        </button>
                      </PopoverTrigger>
                      <PopoverContent align="start" className="w-40 p-1.5 rounded-xl space-y-1">
                        {(["low", "medium", "high", "critical"] as const).map((lvl) => (
                          <button
                            key={lvl}
                            type="button"
                            onClick={() => setPriority(lvl)}
                            className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-muted/60 cursor-pointer flex items-center justify-between text-xs"
                          >
                            <span className={cn("px-2 py-0.5 rounded-md font-medium", PRIORITY_STYLE[lvl].badge)}>
                              {PRIORITY_STYLE[lvl].label}
                            </span>
                            {priority === lvl && <Check className="size-3.5 text-primary" />}
                          </button>
                        ))}
                      </PopoverContent>
                    </Popover>
                    <Popover>
                      <PopoverTrigger asChild>
                        <button
                          type="button"
                          className="px-2.5 py-1 rounded-md bg-muted/70 text-foreground font-medium cursor-pointer"
                        >
                          {activeState?.label || status}
                        </button>
                      </PopoverTrigger>
                      <PopoverContent align="start" className="w-44 p-1.5 rounded-xl space-y-1">
                        {states.map((st) => (
                          <button
                            key={st.key}
                            type="button"
                            onClick={() => setStatus(st.key)}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-muted/60 cursor-pointer flex items-center justify-between text-xs"
                          >
                            <span>{st.label}</span>
                            {status === st.key && <Check className="size-3.5 text-primary" />}
                          </button>
                        ))}
                      </PopoverContent>
                    </Popover>
                  </>
                ) : (
                  <span className={cn("px-2.5 py-1 rounded-md font-medium", pStyle.badge)}>{pStyle.label}</span>
                )}
              </div>
            </div>

            {/* Tag */}
            <div className="grid grid-cols-[120px_1fr] items-center gap-3">
              <span className="text-muted-foreground font-medium">Tag</span>
              <div className="flex flex-wrap items-center gap-1.5">
                {tags.length === 0 ? (
                  <span className="text-muted-foreground">Empty</span>
                ) : (
                  tags.map((t) => (
                    <span
                      key={t}
                      className={cn(
                        "px-2.5 py-0.5 rounded-md text-[11px] font-medium border",
                        getTagStyle(t, tagsCatalog)
                      )}
                    >
                      {t}
                    </span>
                  ))
                )}

                {canEdit && (
                  <Popover>
                    <PopoverTrigger asChild>
                      <button
                        type="button"
                        className="size-6 rounded-full border border-border/80 bg-muted/40 hover:bg-muted inline-flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        <Plus className="size-3.5" />
                      </button>
                    </PopoverTrigger>
                    <PopoverContent align="start" className="w-52 p-2 rounded-2xl space-y-1.5">
                      {tagsCatalog.map((tg) => {
                        const active = tags.includes(tg.label);
                        return (
                          <button
                            key={tg.id}
                            type="button"
                            onClick={() =>
                              setTags((prev) =>
                                prev.includes(tg.label)
                                  ? prev.filter((x) => x !== tg.label)
                                  : [...prev, tg.label]
                              )
                            }
                            className="w-full flex items-center justify-between px-2 py-1 rounded-lg hover:bg-muted/60 cursor-pointer"
                          >
                            <span
                              className={cn(
                                "px-2 py-0.5 rounded-md text-[11px] font-medium border",
                                getTagStyle(tg.label, tagsCatalog)
                              )}
                            >
                              {tg.label}
                            </span>
                            {active && <Check className="size-3.5 text-primary" />}
                          </button>
                        );
                      })}
                      <div className="pt-1 border-t border-border/50 flex gap-1">
                        <Input
                          value={newTagText}
                          onChange={(e) => setNewTagText(e.target.value)}
                          placeholder="Create tag..."
                          className="h-7 text-xs flex-1"
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && newTagText.trim()) {
                              const lbl = newTagText.trim();
                              onAddTagToCatalog(lbl);
                              setTags((prev) => (prev.includes(lbl) ? prev : [...prev, lbl]));
                              setNewTagText("");
                            }
                          }}
                        />
                      </div>
                    </PopoverContent>
                  </Popover>
                )}
              </div>
            </div>

            {/* Created By */}
            <div className="grid grid-cols-[120px_1fr] items-center gap-3">
              <span className="text-muted-foreground font-medium">Created By</span>
              <div className="flex items-center gap-2">
                <Avatar className="size-5">
                  <AvatarFallback className="text-[9px] bg-slate-200 text-slate-700 font-semibold">
                    {getInitials(task?.createdBy || currentUserName)}
                  </AvatarFallback>
                </Avatar>
                <span className="font-medium text-foreground">
                  {task?.createdBy || currentUserName || "Empty"}
                </span>
              </div>
            </div>

            {/* Dependencies (Blocked By) */}
            <div className="grid grid-cols-[120px_1fr] items-start gap-3">
              <span className="text-muted-foreground font-medium pt-1">Blocked By</span>
              <div className="flex flex-wrap items-center gap-1.5">
                {blockedByTaskIds.length === 0 ? (
                  <span className="text-muted-foreground">None (Ready)</span>
                ) : (
                  blockedByTaskIds.map((bid) => {
                    const dep = allTasks.find((cand) => cand.id === bid);
                    return (
                      <span
                        key={bid}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-700 border border-amber-500/20 text-[11px] font-medium"
                      >
                        <i className="ph ph-git-branch text-[10px]" />
                        {dep ? `${dep.taskKey} ${dep.title.slice(0, 18)}` : bid.slice(0, 6)}
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => setBlockedByTaskIds((p) => p.filter((x) => x !== bid))}
                            className="ml-0.5 hover:text-rose-600 cursor-pointer"
                          >
                            ×
                          </button>
                        )}
                      </span>
                    );
                  })
                )}
                {canEdit && allTasks.filter((c) => c.id !== task?.id).length > 0 && (
                  <Popover>
                    <PopoverTrigger asChild>
                      <button
                        type="button"
                        className="size-6 rounded-full border border-border/80 bg-muted/40 hover:bg-muted inline-flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer"
                        title="Link blocking dependency"
                      >
                        <Plus className="size-3.5" />
                      </button>
                    </PopoverTrigger>
                    <PopoverContent align="start" className="w-64 p-2 rounded-2xl space-y-1 max-h-56 overflow-y-auto">
                      <div className="text-[11px] font-semibold px-1 pb-1">Blocking Tasks</div>
                      {allTasks
                        .filter((c) => c.id !== task?.id)
                        .map((cand) => {
                          const linked = blockedByTaskIds.includes(cand.id);
                          return (
                            <button
                              key={cand.id}
                              type="button"
                              onClick={() =>
                                setBlockedByTaskIds((prev) =>
                                  prev.includes(cand.id) ? prev.filter((x) => x !== cand.id) : [...prev, cand.id]
                                )
                              }
                              className="w-full flex items-center justify-between px-2 py-1.5 rounded-lg hover:bg-muted/60 text-left cursor-pointer"
                            >
                              <span className="text-[11px] truncate">
                                <span className="font-mono font-semibold text-primary mr-1">{cand.taskKey}</span>
                                {cand.title}
                              </span>
                              {linked && <Check className="size-3.5 text-primary shrink-0" />}
                            </button>
                          );
                        })}
                    </PopoverContent>
                  </Popover>
                )}
              </div>
            </div>

            {/* Sprint, Estimate, Points & Recurrence */}
            <div className="grid grid-cols-[120px_1fr] items-center gap-3">
              <span className="text-muted-foreground font-medium">Sprint & Effort</span>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  disabled={!canEdit}
                  value={sprintId}
                  onChange={(e) => setSprintId(e.target.value)}
                  className="h-7 rounded-lg border border-border/80 bg-card px-2 text-[11px]"
                >
                  <option value="">Backlog (No Sprint)</option>
                  {sprints.map((sp) => (
                    <option key={sp.id} value={sp.id}>
                      {sp.name} ({sp.status})
                    </option>
                  ))}
                </select>
                <div className="inline-flex items-center gap-1">
                  <Input
                    type="number"
                    min="0"
                    step="0.5"
                    disabled={!canEdit}
                    value={estimatedHours}
                    onChange={(e) => setEstimatedHours(e.target.value)}
                    className="h-7 w-16 text-[11px] px-2"
                    title="Estimated Hours"
                  />
                  <span className="text-[11px] text-muted-foreground">hrs</span>
                </div>
                <div className="inline-flex items-center gap-1">
                  <Input
                    type="number"
                    min="0"
                    disabled={!canEdit}
                    value={storyPoints}
                    onChange={(e) => setStoryPoints(e.target.value)}
                    className="h-7 w-14 text-[11px] px-2"
                    title="Story Points"
                  />
                  <span className="text-[11px] text-muted-foreground">pts</span>
                </div>
                <select
                  disabled={!canEdit}
                  value={recurrenceFreq}
                  onChange={(e) => setRecurrenceFreq(e.target.value)}
                  className="h-7 rounded-lg border border-border/80 bg-card px-2 text-[11px]"
                  title="Repeat Schedule"
                >
                  <option value="none">No Repeat</option>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                </select>
              </div>
            </div>
          </div>

          {/* Segmented Tabs: Description | Comments | Activities */}
          <div className="space-y-4">
            <div className="grid grid-cols-3 p-1 rounded-xl bg-muted/60 border border-border/50 text-xs font-medium">
              {(["description", "comments", "activities"] as const).map((tabKey) => (
                <button
                  key={tabKey}
                  type="button"
                  onClick={() => setActiveSubTab(tabKey)}
                  className={cn(
                    "py-1.5 rounded-lg capitalize cursor-pointer transition-all",
                    activeSubTab === tabKey
                      ? "bg-card text-foreground shadow-2xs font-semibold"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {tabKey}
                </button>
              ))}
            </div>

            {activeSubTab === "description" && (
              <div className="space-y-5">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">
                    Description <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Textarea
                      data-testid="input-task-drawer-description"
                      value={description}
                      disabled={!canEdit}
                      onChange={(e) => setDescription(e.target.value.slice(0, 2000))}
                      placeholder="Add detailed acceptance criteria, scope notes, or implementation links..."
                      rows={4}
                      className="rounded-xl bg-muted/40 border-border/60 text-xs resize-y pr-14"
                    />
                    <span className="text-[10px] text-muted-foreground absolute bottom-2 right-3">
                      {description.length}/2000
                    </span>
                  </div>
                </div>

                {/* Add Subtasks Section */}
                <div className="space-y-3 pt-2 border-t border-border/60">
                  <h5 className="text-xs font-semibold text-muted-foreground">Add Subtasks</h5>

                  {subtasks.length === 0 && !showSubtaskInput ? (
                    <div className="py-6 flex flex-col items-center justify-center gap-3 text-center">
                      <div className="size-16 rounded-full bg-muted/60 flex items-center justify-center text-muted-foreground/60">
                        <ClipboardList className="size-7" />
                      </div>
                      {canEdit && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setShowSubtaskInput(true)}
                          className="rounded-xl text-xs gap-1.5"
                        >
                          <Plus className="size-3.5" />
                          Add A SubTasks
                        </Button>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {subtasks.map((sub) => (
                        <div
                          key={sub.id}
                          className="flex items-center justify-between gap-2 py-1 text-xs"
                        >
                          <label className="flex items-center gap-2.5 cursor-pointer flex-1 min-w-0">
                            <button
                              type="button"
                              disabled={!canEdit}
                              onClick={() =>
                                setSubtasks((prev) =>
                                  prev.map((s) =>
                                    s.id === sub.id ? { ...s, done: !s.done } : s
                                  )
                                )
                              }
                              className={cn(
                                "size-4 rounded-full border flex items-center justify-center shrink-0 cursor-pointer",
                                sub.done
                                  ? "bg-primary border-primary text-primary-foreground"
                                  : "border-muted-foreground/40 bg-background"
                              )}
                            >
                              {sub.done && <Check className="size-2.5" />}
                            </button>
                            <span className={cn("truncate", sub.done && "line-through text-muted-foreground")}>
                              {sub.title}
                            </span>
                          </label>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() =>
                                setSubtasks((prev) => prev.filter((s) => s.id !== sub.id))
                              }
                              className="text-muted-foreground hover:text-rose-600 cursor-pointer"
                            >
                              <X className="size-3.5" />
                            </button>
                          )}
                        </div>
                      ))}

                      {canEdit && (
                        showSubtaskInput ? (
                          <div className="flex items-center gap-2 pt-1">
                            <Input
                              value={newSubtask}
                              onChange={(e) => setNewSubtask(e.target.value)}
                              placeholder="Enter subtask..."
                              className="h-8 text-xs flex-1"
                              autoFocus
                              onKeyDown={(e) => {
                                if (e.key === "Enter" && newSubtask.trim()) {
                                  setSubtasks((prev) => [
                                    ...prev,
                                    { id: `sub-${Date.now()}`, title: newSubtask.trim(), done: false },
                                  ]);
                                  setNewSubtask("");
                                }
                              }}
                            />
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => {
                                if (newSubtask.trim()) {
                                  setSubtasks((prev) => [
                                    ...prev,
                                    { id: `sub-${Date.now()}`, title: newSubtask.trim(), done: false },
                                  ]);
                                  setNewSubtask("");
                                }
                              }}
                              variant="primary"
                              className="h-8 text-xs"
                            >
                              Add
                            </Button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setShowSubtaskInput(true)}
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground/80 hover:text-foreground pt-1 cursor-pointer"
                          >
                            <Plus className="size-3.5" />
                            Add Subtask
                          </button>
                        )
                      )}
                    </div>
                  )}
                </div>

                {/* Task Attachments */}
                <div className="space-y-3 pt-2 border-t border-border/60">
                  <div className="flex items-center justify-between gap-2">
                    <h5 className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
                      <Paperclip className="size-3.5" />
                      Attachments ({attachments.length})
                    </h5>
                    {canEdit && resolvedProjectId && (
                      <>
                        <input
                          ref={attachInputRef}
                          type="file"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            e.target.value = "";
                            if (!file || !resolvedProjectId) return;
                            try {
                              setUploadingAttachment(true);
                              const fd = new FormData();
                              fd.append("file", file);
                              const token = getAuthToken();
                              const res = await fetch(`/api/projects/${resolvedProjectId}/files/upload`, {
                                method: "POST",
                                headers: token ? { Authorization: `Bearer ${token}` } : undefined,
                                body: fd,
                                credentials: "include",
                              });
                              if (!res.ok) {
                                const err = await res.json().catch(() => ({}));
                                throw new Error(err?.error || "Attachment upload failed");
                              }
                              const uploaded = await res.json();
                              setAttachments((prev) => [
                                ...prev,
                                {
                                  id: String(uploaded.id || `att-${Date.now()}`),
                                  name: String(uploaded.name || file.name),
                                  url: String(uploaded.url || "#"),
                                  sizeBytes: Number(uploaded.sizeBytes || file.size || 0),
                                },
                              ]);
                              toast.success(`${file.name} attached (Save task to persist link)`);
                            } catch (err: any) {
                              toast.error(err?.message || "Upload failed");
                            } finally {
                              setUploadingAttachment(false);
                            }
                          }}
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={uploadingAttachment}
                          onClick={() => attachInputRef.current?.click()}
                          className="h-7 px-2.5 rounded-lg text-[11px] gap-1"
                        >
                          <Plus className="size-3" />
                          {uploadingAttachment ? "Uploading..." : "Attach File"}
                        </Button>
                      </>
                    )}
                  </div>

                  {attachments.length > 0 && (
                    <div className="space-y-1.5">
                      {attachments.map((att) => {
                        const kind = resolveCanonicalFileKind(att.name);
                        return (
                          <div
                            key={att.id}
                            className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border border-border/60 bg-muted/25 text-xs"
                          >
                            <a
                              href={att.url}
                              target="_blank"
                              rel="noreferrer"
                              className="flex items-center gap-2 min-w-0 flex-1 hover:underline text-foreground"
                            >
                              {kind ? (
                                <CanonicalFileIcon kind={kind} className="size-4 shrink-0" />
                              ) : (
                                <Paperclip className="size-3.5 text-muted-foreground shrink-0" />
                              )}
                              <span className="truncate font-medium">{att.name}</span>
                            </a>
                            <div className="flex items-center gap-1 shrink-0">
                              <a
                                href={att.url}
                                download={att.name}
                                className="p-1 text-muted-foreground hover:text-foreground"
                                title="Download attachment"
                              >
                                <Download className="size-3.5" />
                              </a>
                              {canEdit && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setAttachments((prev) => prev.filter((item) => item.id !== att.id))
                                  }
                                  className="p-1 text-muted-foreground hover:text-rose-600 cursor-pointer"
                                  title="Remove attachment"
                                >
                                  <X className="size-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeSubTab === "comments" && (
              <div className="space-y-4">
                {task?.comments && task.comments.length > 0 ? (
                  <div className="space-y-3">
                    {task.comments.map((c) => (
                      <div key={c.id} className="p-3 rounded-xl bg-muted/40 border border-border/60 space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold">{c.author}</span>
                          <span className="text-[10px] text-muted-foreground">
                            {new Date(c.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <p className="text-xs text-foreground/90">{c.content}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground py-4 text-center">No comments yet.</p>
                )}

                {task && canEdit && (
                  <div className="space-y-2 pt-2 border-t border-border/60">
                    {members.length > 0 && (
                      <div className="flex items-center gap-1 flex-wrap">
                        <span className="text-[10px] text-muted-foreground mr-1">Mention:</span>
                        {members.slice(0, 5).map((m, idx) => (
                          <button
                            key={`${m.email || m.name}-${idx}`}
                            type="button"
                            onClick={() =>
                              setCommentText((prev) => `${prev ? `${prev} ` : ""}@${m.name} `)
                            }
                            className="px-1.5 py-0.5 rounded-md bg-muted/60 hover:bg-primary/10 text-[10px] text-foreground hover:text-primary cursor-pointer"
                          >
                            @{m.name}
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="flex items-center gap-2">
                      <Input
                        value={commentText}
                        onChange={(e) => setCommentText(e.target.value)}
                        placeholder="Write a comment or @mention..."
                        className="h-9 text-xs flex-1 rounded-xl"
                        onKeyDown={(e) => e.key === "Enter" && handlePostComment()}
                      />
                      <Button
                        type="button"
                        size="sm"
                        disabled={!commentText.trim() || saving}
                        onClick={handlePostComment}
                        className="h-9 bg-amber-500 hover:bg-amber-600 text-white rounded-xl px-3"
                      >
                        <Send className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeSubTab === "activities" && (
              <div className="space-y-4">
                {task && canEdit && (
                  <div className="p-3 rounded-xl border border-border/70 bg-muted/20 space-y-2">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="size-3.5 text-primary" />
                        Log Time (Synced to Timesheets)
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-medium text-muted-foreground">
                          Logged: {taskTimesheets.reduce((sum, ts) => sum + Number(ts.hours || 0), 0)}h
                          {Number(estimatedHours) > 0 ? ` / ${estimatedHours}h est` : ""}
                        </span>
                        {activeTimerData?.taskId === task.id ? (
                          <Button
                            type="button"
                            size="xs"
                            variant="destructive"
                            disabled={stopTimerMutation.isPending}
                            onClick={() => stopTimerMutation.mutate()}
                            className="h-6 text-[10px] gap-1"
                          >
                            <i className="ph ph-stop-circle" />
                            Stop Timer
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            disabled={startTimerMutation.isPending}
                            onClick={() => startTimerMutation.mutate()}
                            className="h-6 text-[10px] gap-1 border-primary/30 text-primary"
                          >
                            <i className="ph ph-play-circle" />
                            Start Timer
                          </Button>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Input
                        type="number"
                        min="0.5"
                        max="24"
                        step="0.5"
                        value={logHoursInput}
                        onChange={(e) => setLogHoursInput(e.target.value)}
                        className="h-8 w-20 text-xs bg-card"
                      />
                      <Input
                        value={logNotesInput}
                        onChange={(e) => setLogNotesInput(e.target.value)}
                        placeholder="Work summary..."
                        className="h-8 text-xs flex-1 bg-card"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="primary"
                        disabled={logTimeMutation.isPending}
                        onClick={() => logTimeMutation.mutate()}
                        className="h-8 text-xs"
                      >
                        Log Hours
                      </Button>
                    </div>
                  </div>
                )}

                <div className="space-y-2.5">
                  {task?.activities && task.activities.length > 0 ? (
                    task.activities.map((a) => (
                      <div key={a.id} className="flex items-center justify-between text-xs py-1.5 border-b border-border/40">
                        <span>
                          <strong className="font-semibold">{a.actor}</strong>{" "}
                          <span className="text-muted-foreground">{a.action}</span>
                        </span>
                        <span className="text-[10px] text-muted-foreground shrink-0">
                          {new Date(a.createdAt).toLocaleString()}
                        </span>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-muted-foreground py-4 text-center">No activity logged yet.</p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="px-6 py-4 border-t border-border/60 bg-card flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs text-muted-foreground font-medium">Viewers:</span>
            <div className="flex items-center -space-x-1.5">
              {viewers.map((v, i) => (
                <Avatar key={`${v.name}-${i}`} className="size-6 border-2 border-card">
                  {v.avatarUrl && <AvatarImage src={v.avatarUrl} alt={v.name} />}
                  <AvatarFallback className="text-[9px] font-semibold bg-primary/15 text-primary">
                    {getInitials(v.name)}
                  </AvatarFallback>
                </Avatar>
              ))}
            </div>
            {canEdit && (
              <Popover>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    data-testid="btn-task-viewers-picker"
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline cursor-pointer"
                  >
                    <Plus className="size-3.5" />
                    {viewers.length === 0 ? "Add A Viewer" : "Manage"}
                  </button>
                </PopoverTrigger>
                <PopoverContent side="top" align="start" className="w-72 p-2.5 rounded-2xl space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-xs font-semibold">Select Viewers</span>
                    <span className="text-[10px] text-muted-foreground">{members.length} available</span>
                  </div>
                  <Input
                    value={viewerSearch}
                    onChange={(e) => setViewerSearch(e.target.value)}
                    placeholder="Search employee name or email..."
                    className="h-8 text-xs rounded-xl"
                  />
                  <div className="max-h-48 overflow-y-auto space-y-1">
                    {members
                      .filter((m) => {
                        const q = viewerSearch.toLowerCase();
                        return (
                          !q ||
                          m.name.toLowerCase().includes(q) ||
                          (m.email || "").toLowerCase().includes(q) ||
                          (m.position || "").toLowerCase().includes(q)
                        );
                      })
                      .map((m, idx) => {
                        const sel = viewers.some((v) => personMatches(v, m));
                        return (
                          <button
                            key={`${m.id || ""}-${m.email || m.name}-${idx}`}
                            type="button"
                            onClick={() => togglePerson(viewers, setViewers, m)}
                            className={cn(
                              "w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl text-xs cursor-pointer transition-colors",
                              sel ? "bg-primary/10 text-primary" : "hover:bg-muted/60"
                            )}
                          >
                            <span className="flex items-center gap-2 min-w-0 text-left">
                              <Avatar className="size-6 shrink-0">
                                {m.avatarUrl && <AvatarImage src={m.avatarUrl} alt={m.name} />}
                                <AvatarFallback className="text-[9px] font-semibold bg-primary/15 text-primary">
                                  {getInitials(m.name)}
                                </AvatarFallback>
                              </Avatar>
                              <span className="min-w-0">
                                <span className="block truncate font-medium text-foreground">{m.name}</span>
                                <span className="block truncate text-[10px] text-muted-foreground">
                                  {m.position || m.email}
                                </span>
                              </span>
                            </span>
                            {sel && <Check className="size-3.5 text-primary shrink-0" />}
                          </button>
                        );
                      })}
                    {members.filter((m) => {
                      const q = viewerSearch.toLowerCase();
                      return (
                        !q ||
                        m.name.toLowerCase().includes(q) ||
                        (m.email || "").toLowerCase().includes(q) ||
                        (m.position || "").toLowerCase().includes(q)
                      );
                    }).length === 0 && (
                      <p className="text-[11px] text-muted-foreground text-center py-3">
                        No organization employees found.
                      </p>
                    )}
                  </div>
                </PopoverContent>
              </Popover>
            )}
          </div>

          {canEdit && (
            <Button
              type="button"
              variant="primary"
              disabled={!title.trim() || saving}
              data-testid="btn-submit-task-drawer"
              onClick={handleSave}
              className="h-10 px-6 rounded-xl font-semibold text-xs shadow-xs"
            >
              {saving ? "Saving..." : isCreate ? "Create Task" : "Save Changes"}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
