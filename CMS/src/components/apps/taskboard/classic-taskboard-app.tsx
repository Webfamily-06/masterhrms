"use client";

import React, { useState, useEffect, useMemo } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { formatSystemAmount } from "@/lib/currency";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { KanbanBoard, type KanbanBoardColumn } from "@/components/ui/kanban-board";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Plus,
  Search,
  Settings,
  MoreVertical,
  Kanban,
  Star,
  Lock,
  Globe,
  Trash2,
  CheckSquare,
  MessageSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  TrendingUp,
  Shield,
  Archive,
  BookOpen,
  GripVertical,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export type TaskboardMode = "projects" | "kanban" | "pipeline";

interface ClassicTaskboardAppProps {
  initialMode: TaskboardMode;
}

interface ProjectBoardItem {
  id: string;
  name: string;
  letter: string;
  color: string;
  updated: string;
  frequent: boolean;
  members: string[];
}

const DEFAULT_PROJECTS: ProjectBoardItem[] = [
  {
    id: "proj_1",
    name: "Jampack",
    letter: "J",
    color: "bg-pink-600 text-white",
    updated: "Updated 25 min ago",
    frequent: true,
    members: ["JD", "TS", "RM"],
  },
  {
    id: "proj_2",
    name: "Angular – Jampack",
    letter: "A",
    color: "bg-amber-600 text-white",
    updated: "Updated 5 min ago",
    frequent: true,
    members: ["AM", "GT"],
  },
  {
    id: "proj_3",
    name: "React – Jampack",
    letter: "R",
    color: "bg-purple-600 text-white",
    updated: "Updated Yesterday",
    frequent: false,
    members: ["JD", "TS", "RM", "AB"],
  },
  {
    id: "proj_4",
    name: "Griffin",
    letter: "G",
    color: "bg-amber-500 text-white",
    updated: "Updated 10 min ago",
    frequent: false,
    members: ["WF", "GT"],
  },
  {
    id: "proj_5",
    name: "Pangong",
    letter: "P",
    color: "bg-teal-700 text-white",
    updated: "Updated 1 hour ago",
    frequent: false,
    members: ["TS", "RM"],
  },
  {
    id: "proj_6",
    name: "Doodle",
    letter: "D",
    color: "bg-cyan-500 text-white",
    updated: "Updated 20 min ago",
    frequent: false,
    members: ["AM", "GT", "JD"],
  },
];

interface KanbanTask {
  id: string;
  title: string;
  desc?: string;
  progress?: string;
  comments?: number;
  date?: string;
  barColor?: string;
  tags?: string[];
  members?: string[];
}

interface KanbanColumn {
  id: string;
  name: string;
  dotClass?: string;
  count: number;
  tasks: KanbanTask[];
}

interface PipelineDeal {
  id: string;
  name: string;
  value: string;
  amount?: number;
  category: string;
  time: string;
  dot: string;
}

interface PipelineStage {
  id: string;
  name: string;
  dotClass?: string;
  value: string;
  leadCount: number;
  deals: PipelineDeal[];
}

const DEFAULT_KANBAN_COLUMNS: KanbanColumn[] = [
  {
    id: "all_modules",
    name: "ALL MODULES",
    dotClass: "bg-sky-500",
    count: 4,
    tasks: [
      {
        id: "t_1",
        title: "Application Pages",
        progress: "4/8",
        comments: 24,
        date: "22 Sep, 22",
        barColor: "bg-transparent",
        members: ["JD", "TS", "B"],
      },
      {
        id: "t_2",
        title: "Authentication",
        progress: "12/18",
        comments: 24,
        date: "22 Sep, 22",
        barColor: "bg-transparent",
        members: ["RM"],
      },
      {
        id: "t_3",
        title: "Menu Modules",
        progress: "0/3",
        comments: 24,
        date: "22 Sep, 22",
        barColor: "bg-transparent",
        members: ["TS"],
      },
      {
        id: "t_4",
        title: "Content",
        progress: "0/3",
        comments: 24,
        date: "22 Sep, 22",
        barColor: "bg-transparent",
        members: ["JD", "TS"],
      },
    ],
  },
  {
    id: "in_progress",
    name: "IN PROGRESS",
    dotClass: "bg-amber-500",
    count: 3,
    tasks: [
      {
        id: "t_5",
        title: "Profile Pages",
        progress: "4/8",
        comments: 18,
        date: "18 Sep, 22",
        barColor: "bg-amber-500",
        members: ["TS"],
      },
      {
        id: "t_6",
        title: "Advance Tables",
        progress: "4/8",
        comments: 24,
        date: "22 Sep, 22",
        barColor: "bg-teal-600",
        members: ["RM"],
      },
      {
        id: "t_7",
        title: "CSS Compilation",
        progress: "4/8",
        comments: 12,
        date: "18 Sep, 22",
        barColor: "bg-teal-700",
        tags: ["Priority", "Angular"],
        members: ["A"],
      },
    ],
  },
  {
    id: "completed",
    name: "COMPLETED",
    dotClass: "bg-emerald-600",
    count: 3,
    tasks: [
      {
        id: "t_8",
        title: "Forms",
        desc: "Form validation works only online. Check by activating local server.",
        progress: "18/18",
        date: "28 Sep, 22",
        barColor: "bg-emerald-500",
        members: [],
      },
      {
        id: "t_9",
        title: "Tables",
        progress: "1/9",
        comments: 5,
        date: "30 Sep, 22",
        barColor: "bg-emerald-500",
        members: [],
      },
      {
        id: "t_10",
        title: "Application Pages Review",
        progress: "4/8",
        comments: 14,
        date: "18 Sep, 22",
        barColor: "bg-emerald-500",
        members: ["JD", "TS", "C"],
      },
    ],
  },
];

const DEFAULT_PIPELINE_STAGES: PipelineStage[] = [
  {
    id: "lead_in",
    name: "LEAD IN",
    dotClass: "bg-sky-500",
    value: "₹ 13,01,500",
    leadCount: 4,
    deals: [
      { id: "d1", name: "Intercom", value: "₹ 1,02,500", amount: 102500, category: "Chatbot", time: "a month ago", dot: "bg-slate-400" },
      { id: "d2", name: "Swiggy", value: "₹ 2,45,600", amount: 245600, category: "Food Order", time: "24 days", dot: "bg-teal-600" },
      { id: "d3", name: "Medium", value: "₹ 9,42,500", amount: 942500, category: "Publishing Co", time: "5 days", dot: "bg-teal-600" },
      { id: "d4", name: "Figma", value: "₹ 10,900", amount: 10900, category: "Design App", time: "2 days", dot: "bg-rose-500" },
    ],
  },
  {
    id: "opportunity",
    name: "OPPORTUNITY",
    dotClass: "bg-amber-500",
    value: "₹ 22,06,900",
    leadCount: 4,
    deals: [
      { id: "d5", name: "PhonePe", value: "₹ 5,20,100", amount: 520100, category: "FinTech", time: "Yesterday", dot: "bg-rose-500" },
      { id: "d6", name: "Coursera", value: "₹ 6,54,200", amount: 654200, category: "EdTech", time: "2 days", dot: "bg-slate-400" },
      { id: "d7", name: "Kickstarter", value: "₹ 9,42,500", amount: 942500, category: "Platform", time: "28 days", dot: "bg-slate-400" },
      { id: "d8", name: "CodePen", value: "₹ 90,100", amount: 90100, category: "Design App", time: "18 days", dot: "bg-amber-500" },
    ],
  },
  {
    id: "proposed",
    name: "PROPOSED",
    dotClass: "bg-violet-500",
    value: "₹ 19,20,200",
    leadCount: 3,
    deals: [
      { id: "d9", name: "Icons8", value: "₹ 9,42,500", amount: 942500, category: "Design Assets", time: "a month ago", dot: "bg-slate-400" },
      { id: "d10", name: "Behance", value: "₹ 4,56,000", amount: 456000, category: "Creative Cloud", time: "a month ago", dot: "bg-teal-600" },
      { id: "d11", name: "Morris Jet", value: "₹ 5,21,700", amount: 521700, category: "Aviation SaaS", time: "a month ago", dot: "bg-slate-400" },
    ],
  },
  {
    id: "follow_up",
    name: "FOLLOW UP",
    dotClass: "bg-emerald-500",
    value: "₹ 4,65,900",
    leadCount: 4,
    deals: [
      { id: "d12", name: "Challenger", value: "₹ 15,600", amount: 15600, category: "Chatbot", time: "a month ago", dot: "bg-pink-400" },
      { id: "d13", name: "Atmanirbhar", value: "₹ 2,45,600", amount: 245600, category: "Enterprise", time: "9 days", dot: "bg-emerald-400" },
      { id: "d14", name: "Sketch", value: "₹ 1,76,000", amount: 176000, category: "Design Suite", time: "5 days", dot: "bg-slate-400" },
      { id: "d15", name: "ITF", value: "₹ 28,700", amount: 28700, category: "UI/UX Design", time: "15 days", dot: "bg-slate-400" },
    ],
  },
];

function parseDealAmount(deal: PipelineDeal): number {
  if (typeof deal.amount === "number" && !Number.isNaN(deal.amount)) return deal.amount;
  const numeric = Number(String(deal.value || "0").replace(/[^0-9.-]+/g, ""));
  return Number.isFinite(numeric) ? numeric : 0;
}

export function ClassicTaskboardApp({ initialMode }: ClassicTaskboardAppProps) {
  const [mode, setMode] = useState<TaskboardMode>(initialMode);
  const [activeBoardTab, setActiveBoardTab] = useState<"Boards" | "Team">("Boards");
  const [projects, setProjects] = useState<ProjectBoardItem[]>(DEFAULT_PROJECTS);
  const [activeBoardName, setActiveBoardName] = useState("Jampack");
  const [searchQuery, setSearchQuery] = useState("");
  const [pipelineSearch, setPipelineSearch] = useState("");
  const [kanbanColumns, setKanbanColumns] = useState<KanbanColumn[]>(DEFAULT_KANBAN_COLUMNS);
  const [pipelineStages, setPipelineStages] = useState<PipelineStage[]>(DEFAULT_PIPELINE_STAGES);

  const [newBoardModalOpen, setNewBoardModalOpen] = useState(false);
  const [newBoardName, setNewBoardName] = useState("");
  const [newCardModalOpen, setNewCardModalOpen] = useState(false);
  const [selectedColumnId, setSelectedColumnId] = useState("all_modules");
  const [newCardTitle, setNewCardTitle] = useState("");

  const [newDealModalOpen, setNewDealModalOpen] = useState(false);
  const [selectedStageId, setSelectedStageId] = useState("lead_in");
  const [newDealName, setNewDealName] = useState("");
  const [newDealAmount, setNewDealAmount] = useState("");
  const [newDealCategory, setNewDealCategory] = useState("Enterprise SaaS");

  const [liveAnnouncement, setLiveAnnouncement] = useState("");

  // Sync Kanban state with real API
  const { data: serverKanban, isLoading: isKanbanLoading } = useQuery({
    queryKey: ["kanban-state"],
    queryFn: async () => {
      try {
        const res = await api.get("/api/projects/kanban-state");
        return res?.data || res;
      } catch {
        return null;
      }
    },
  });

  // Sync Pipeline state with real API
  const { data: serverPipeline, isLoading: isPipelineLoading } = useQuery({
    queryKey: ["pipeline-state"],
    queryFn: async () => {
      try {
        const res = await api.get("/api/projects/pipeline-state");
        return res?.data || res;
      } catch {
        return null;
      }
    },
  });

  useEffect(() => {
    const hydrated = serverKanban?.state || serverKanban?.boardData;
    if (Array.isArray(hydrated) && hydrated.length > 0 && hydrated[0]?.tasks) {
      setKanbanColumns(hydrated);
    }
  }, [serverKanban]);

  useEffect(() => {
    const hydrated = serverPipeline?.state || serverPipeline?.pipelineData;
    if (Array.isArray(hydrated) && hydrated.length > 0 && hydrated[0]?.deals) {
      setPipelineStages(hydrated);
    }
  }, [serverPipeline]);

  const persistKanbanState = async (nextColumns: KanbanColumn[]) => {
    try {
      await api.put("/api/projects/kanban-state", {
        state: nextColumns,
        boardData: nextColumns,
      });
    } catch {
      // Local state persists gracefully when offline
    }
  };

  const persistPipelineState = async (nextStages: PipelineStage[]) => {
    try {
      await api.put("/api/projects/pipeline-state", {
        state: nextStages,
        pipelineData: nextStages,
      });
    } catch {
      // Local state persists gracefully when offline
    }
  };

  const handleMoveKanbanTask = (taskId: string, fromColId: string, toColId: string) => {
    if (fromColId === toColId) return;
    let movedTask: KanbanTask | undefined;
    let targetColName = toColId;

    const nextColumns = kanbanColumns.map((col) => {
      if (col.id === fromColId) {
        movedTask = col.tasks.find((t) => t.id === taskId);
        const remaining = col.tasks.filter((t) => t.id !== taskId);
        return { ...col, count: remaining.length, tasks: remaining };
      }
      return col;
    });

    if (!movedTask) return;
    const taskToInsert = movedTask;

    const updatedColumns = nextColumns.map((col) => {
      if (col.id === toColId) {
        targetColName = col.name;
        const nextTasks = [taskToInsert, ...col.tasks];
        return { ...col, count: nextTasks.length, tasks: nextTasks };
      }
      return col;
    });

    setKanbanColumns(updatedColumns);
    const msg = `Moved "${taskToInsert.title}" to ${targetColName}`;
    toast.success(msg);
    setLiveAnnouncement(msg);
    void persistKanbanState(updatedColumns);
  };

  const handleMovePipelineDeal = (dealId: string, fromStageId: string, toStageId: string) => {
    if (fromStageId === toStageId) return;
    let movedDeal: PipelineDeal | undefined;
    let targetStageName = toStageId;

    const stripped = pipelineStages.map((stage) => {
      if (stage.id === fromStageId) {
        movedDeal = stage.deals.find((d) => d.id === dealId);
        const remaining = stage.deals.filter((d) => d.id !== dealId);
        const total = remaining.reduce((sum, d) => sum + parseDealAmount(d), 0);
        return {
          ...stage,
          leadCount: remaining.length,
          value: formatSystemAmount(total),
          deals: remaining,
        };
      }
      return stage;
    });

    if (!movedDeal) return;
    const dealToInsert = movedDeal;

    const updatedStages = stripped.map((stage) => {
      if (stage.id === toStageId) {
        targetStageName = stage.name;
        const nextDeals = [dealToInsert, ...stage.deals];
        const total = nextDeals.reduce((sum, d) => sum + parseDealAmount(d), 0);
        return {
          ...stage,
          leadCount: nextDeals.length,
          value: formatSystemAmount(total),
          deals: nextDeals,
        };
      }
      return stage;
    });

    setPipelineStages(updatedStages);
    const msg = `Moved deal "${dealToInsert.name}" to ${targetStageName}`;
    toast.success(msg);
    setLiveAnnouncement(msg);
    void persistPipelineState(updatedStages);
  };

  const handleAddCard = async () => {
    if (!newCardTitle.trim()) return;
    const task: KanbanTask = {
      id: `task_${Date.now()}`,
      title: newCardTitle.trim(),
      progress: "0/1",
      comments: 0,
      date: "Today",
      barColor: "bg-teal-600",
      members: ["Me"],
    };

    const nextColumns = kanbanColumns.map((col) =>
      col.id === selectedColumnId
        ? { ...col, count: col.tasks.length + 1, tasks: [task, ...col.tasks] }
        : col,
    );

    setKanbanColumns(nextColumns);
    setNewCardTitle("");
    setNewCardModalOpen(false);
    toast.success("Card added to board");
    setLiveAnnouncement(`Added "${task.title}" to board`);
    void persistKanbanState(nextColumns);
  };

  const handleAddDeal = async () => {
    if (!newDealName.trim()) return;
    const parsedAmount = Number(newDealAmount) || 50000;
    const deal: PipelineDeal = {
      id: `deal_${Date.now()}`,
      name: newDealName.trim(),
      amount: parsedAmount,
      value: formatSystemAmount(parsedAmount),
      category: newDealCategory.trim() || "Enterprise SaaS",
      time: "Just now",
      dot: "bg-primary",
    };

    const nextStages = pipelineStages.map((stage) => {
      if (stage.id !== selectedStageId) return stage;
      const nextDeals = [deal, ...stage.deals];
      const total = nextDeals.reduce((sum, d) => sum + parseDealAmount(d), 0);
      return {
        ...stage,
        leadCount: nextDeals.length,
        value: formatSystemAmount(total),
        deals: nextDeals,
      };
    });

    setPipelineStages(nextStages);
    setNewDealName("");
    setNewDealAmount("");
    setNewDealModalOpen(false);
    toast.success("Deal added to pipeline");
    setLiveAnnouncement(`Added deal "${deal.name}" to pipeline`);
    void persistPipelineState(nextStages);
  };

  const handleCreateBoard = () => {
    const clean = newBoardName.trim();
    if (!clean) return;
    const created: ProjectBoardItem = {
      id: `proj_${Date.now()}`,
      name: clean,
      letter: clean.slice(0, 1).toUpperCase(),
      color: "bg-primary text-primary-foreground",
      updated: "Just now",
      frequent: true,
      members: ["ME"],
    };
    setProjects((prev) => [created, ...prev]);
    setActiveBoardName(clean);
    setNewBoardName("");
    setNewBoardModalOpen(false);
    setMode("kanban");
    toast.success(`Board "${clean}" created`);
  };

  const kanbanBoardColumns: KanbanBoardColumn<KanbanTask>[] = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return kanbanColumns.map((col) => {
      const items = q
        ? col.tasks.filter(
            (t) =>
              t.title.toLowerCase().includes(q) ||
              (t.desc || "").toLowerCase().includes(q) ||
              (t.tags || []).some((tag) => tag.toLowerCase().includes(q)),
          )
        : col.tasks;
      return {
        id: col.id,
        title: col.name,
        dotClass: col.dotClass || "bg-primary",
        items,
      };
    });
  }, [kanbanColumns, searchQuery]);

  const pipelineBoardColumns: KanbanBoardColumn<PipelineDeal>[] = useMemo(() => {
    const q = pipelineSearch.trim().toLowerCase();
    return pipelineStages.map((stage) => {
      const items = q
        ? stage.deals.filter(
            (d) =>
              d.name.toLowerCase().includes(q) || d.category.toLowerCase().includes(q),
          )
        : stage.deals;
      const stageTotal = items.reduce((sum, d) => sum + parseDealAmount(d), 0);
      return {
        id: stage.id,
        title: stage.name,
        dotClass: stage.dotClass || "bg-primary",
        subtitle: `${formatSystemAmount(stageTotal)} • ${items.length} Leads`,
        items,
      };
    });
  }, [pipelineStages, pipelineSearch]);

  const totalPipelineAmount = useMemo(
    () =>
      pipelineStages.reduce(
        (sum, st) => sum + st.deals.reduce((s, d) => s + parseDealAmount(d), 0),
        0,
      ),
    [pipelineStages],
  );

  return (
    <div className="flex h-[calc(100vh-4rem)] w-full overflow-hidden bg-background border-t border-border">
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      {/* ─── LEFT SIDEBAR (Scrumboard Navigation) ─── */}
      <aside className="w-[280px] flex-shrink-0 border-r border-border bg-card flex flex-col justify-between">
        <div className="p-4 space-y-6 overflow-y-auto">
          {/* Add New Board Button */}
          <Button
            type="button"
            onClick={() => setNewBoardModalOpen(true)}
            className="w-full bg-teal-700 hover:bg-teal-800 text-white font-medium rounded-full h-10 flex items-center justify-center gap-2 cursor-pointer shadow-xs"
          >
            <Plus className="size-4" />
            <span>Add New Board</span>
          </Button>

          {/* Board Views / Categories */}
          <div className="space-y-1">
            <Link
              to="/apps/taskboard/projects-board"
              onClick={() => setMode("projects")}
              className={cn(
                "w-full text-left px-3 py-2 rounded-lg flex items-center gap-2.5 text-xs font-semibold transition-colors cursor-pointer",
                mode === "projects"
                  ? "bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300"
                  : "text-foreground hover:bg-muted",
              )}
            >
              <LayoutGrid className="size-4 text-teal-600" />
              <span>All Boards</span>
            </Link>
            <Link
              to="/apps/taskboard/kanban-board"
              onClick={() => setMode("kanban")}
              className={cn(
                "w-full text-left px-3 py-2 rounded-lg flex items-center gap-2.5 text-xs font-semibold transition-colors cursor-pointer",
                mode === "kanban"
                  ? "bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300"
                  : "text-foreground hover:bg-muted",
              )}
            >
              <Kanban className="size-4 text-teal-600" />
              <span>Project Kanban</span>
            </Link>
            <Link
              to="/apps/taskboard/pipeline"
              onClick={() => setMode("pipeline")}
              className={cn(
                "w-full text-left px-3 py-2 rounded-lg flex items-center gap-2.5 text-xs font-semibold transition-colors cursor-pointer",
                mode === "pipeline"
                  ? "bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300"
                  : "text-foreground hover:bg-muted",
              )}
            >
              <TrendingUp className="size-4 text-teal-600" />
              <span>Pipeline Kanban</span>
            </Link>
            <button
              type="button"
              onClick={() => toast.info("Viewing Starred Boards")}
              className="w-full text-left px-3 py-2 rounded-lg flex items-center gap-2.5 text-xs text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              <Star className="size-4" />
              <span>Starred Boards</span>
            </button>
            <button
              type="button"
              onClick={() => toast.info("Viewing Private Boards")}
              className="w-full text-left px-3 py-2 rounded-lg flex items-center gap-2.5 text-xs text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              <Lock className="size-4" />
              <span>Private Boards</span>
            </button>
            <button
              type="button"
              onClick={() => toast.info("Viewing Public Boards")}
              className="w-full text-left px-3 py-2 rounded-lg flex items-center gap-2.5 text-xs text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              <Globe className="size-4" />
              <span>Public Boards</span>
            </button>
            <button
              type="button"
              onClick={() => toast.info("Viewing Deleted Boards")}
              className="w-full text-left px-3 py-2 rounded-lg flex items-center gap-2.5 text-xs text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              <Trash2 className="size-4" />
              <span>Deleted</span>
            </button>
          </div>

          {/* Favourite Boards */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h5 className="text-xs font-bold text-teal-700 dark:text-teal-400">
                Favourite Boards
              </h5>
              <button
                type="button"
                onClick={() => setNewBoardModalOpen(true)}
                aria-label="Add board to favorites"
                className="size-5 rounded-full bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <Plus className="size-3" />
              </button>
            </div>
            <div className="space-y-1 text-xs">
              <button
                type="button"
                onClick={() => {
                  setActiveBoardName("Jampack");
                  setMode("kanban");
                }}
                className="w-full flex items-center justify-between p-2 rounded-lg hover:bg-muted/60 cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <div className="size-6 rounded-full bg-teal-700 text-white flex items-center justify-center font-bold text-[10px]">
                    J
                  </div>
                  <span className="font-semibold text-foreground">Jampack</span>
                </div>
                <Lock className="size-3 text-muted-foreground" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveBoardName("Hencework");
                  setMode("kanban");
                }}
                className="w-full flex items-center justify-between p-2 rounded-lg hover:bg-muted/60 cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <div className="size-6 rounded-full bg-pink-600 text-white flex items-center justify-center font-bold text-[10px]">
                    H
                  </div>
                  <span className="font-semibold text-foreground">Hencework</span>
                </div>
                <Globe className="size-3 text-muted-foreground" />
              </button>
            </div>
          </div>

          {/* Subscription Banner */}
          <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs">
            <div className="flex items-center gap-1.5 font-bold text-amber-800 dark:text-amber-300">
              <Shield className="size-3.5" />
              <span>Enterprise Edition</span>
            </div>
            <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-1">
              Unlimited project boards, realtime column syncing, and team permissions active.
            </p>
          </div>
        </div>

        {/* Bottom Toolbar Icons */}
        <div className="p-3 border-t border-border flex items-center justify-around text-muted-foreground">
          <button
            type="button"
            className="hover:text-foreground p-1 transition-colors cursor-pointer"
            title="Settings"
            aria-label="Board Settings"
          >
            <Settings className="size-4" />
          </button>
          <button
            type="button"
            className="hover:text-foreground p-1 transition-colors cursor-pointer"
            title="Archive"
            aria-label="Archived Boards"
          >
            <Archive className="size-4" />
          </button>
          <button
            type="button"
            className="hover:text-foreground p-1 transition-colors cursor-pointer"
            title="Notes"
            aria-label="Board Notes"
          >
            <BookOpen className="size-4" />
          </button>
        </div>
      </aside>

      {/* ─── MAIN TASKBOARD AREA ─── */}
      <main className="flex-1 flex flex-col bg-muted/10 overflow-hidden min-w-0">
        {/* MODE 1: ALL BOARDS (Projects Board) */}
        {mode === "projects" && (
          <div className="flex-1 overflow-y-auto p-8 space-y-8">
            <div className="flex justify-center">
              <div className="inline-flex border border-border rounded-full p-0.5 bg-card shadow-2xs">
                <button
                  type="button"
                  onClick={() => setActiveBoardTab("Boards")}
                  className={cn(
                    "px-6 py-1.5 text-xs font-semibold rounded-full transition-all cursor-pointer",
                    activeBoardTab === "Boards"
                      ? "bg-teal-700 text-white shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  Boards
                </button>
                <button
                  type="button"
                  onClick={() => setActiveBoardTab("Team")}
                  className={cn(
                    "px-6 py-1.5 text-xs font-semibold rounded-full transition-all cursor-pointer",
                    activeBoardTab === "Team"
                      ? "bg-teal-700 text-white shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  Team
                </button>
              </div>
            </div>

            <div>
              <h4 className="text-sm font-bold text-foreground mb-4">Frequent Boards</h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {projects
                  .filter((p) => p.frequent)
                  .map((board) => (
                    <div
                      key={board.id}
                      onClick={() => {
                        setActiveBoardName(board.name);
                        setMode("kanban");
                        toast.info(`Switched to board: ${board.name}`);
                      }}
                      className="p-5 rounded-2xl border border-border/80 bg-card hover:border-teal-600 transition-all cursor-pointer shadow-2xs hover:shadow-xs group"
                    >
                      <div className="flex items-center gap-3.5 mb-4">
                        <div
                          className={cn(
                            "size-10 rounded-xl flex items-center justify-center font-bold text-base shadow-xs",
                            board.color,
                          )}
                        >
                          {board.letter}
                        </div>
                        <h5 className="font-bold text-sm text-foreground group-hover:text-teal-700 transition-colors">
                          {board.name}
                        </h5>
                      </div>
                      <div className="flex items-center justify-between text-xs pt-3 border-t border-border/60">
                        <div className="flex -space-x-1.5">
                          {board.members.map((m, idx) => (
                            <div
                              key={idx}
                              className="size-6 rounded-full bg-slate-300 dark:bg-slate-700 border-2 border-card flex items-center justify-center font-bold text-[9px] text-foreground"
                            >
                              {m}
                            </div>
                          ))}
                        </div>
                        <div className="flex items-center gap-2 text-muted-foreground text-[11px]">
                          <span>{board.updated}</span>
                          <Globe className="size-3" />
                          <MoreVertical className="size-3.5" />
                        </div>
                      </div>
                    </div>
                  ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-4">
                <h4 className="text-sm font-bold text-foreground">All Boards</h4>
                <button
                  type="button"
                  onClick={() => setNewBoardModalOpen(true)}
                  aria-label="Create new board"
                  className="size-7 rounded-lg bg-card border border-border/80 flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <Plus className="size-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {projects.map((board) => (
                  <div
                    key={board.id}
                    onClick={() => {
                      setActiveBoardName(board.name);
                      setMode("kanban");
                      toast.info(`Opening ${board.name} Kanban`);
                    }}
                    className="p-5 rounded-2xl border border-border/80 bg-card hover:border-teal-600 transition-all cursor-pointer shadow-2xs hover:shadow-xs group"
                  >
                    <div className="flex items-center gap-3.5 mb-4">
                      <div
                        className={cn(
                          "size-10 rounded-xl flex items-center justify-center font-bold text-base shadow-xs",
                          board.color,
                        )}
                      >
                        {board.letter}
                      </div>
                      <h5 className="font-bold text-sm text-foreground group-hover:text-teal-700 transition-colors">
                        {board.name}
                      </h5>
                    </div>
                    <div className="flex items-center justify-between text-xs pt-3 border-t border-border/60">
                      <div className="flex -space-x-1.5">
                        {board.members.map((m, idx) => (
                          <div
                            key={idx}
                            className="size-6 rounded-full bg-slate-300 dark:bg-slate-700 border-2 border-card flex items-center justify-center font-bold text-[9px] text-foreground"
                          >
                            {m}
                          </div>
                        ))}
                      </div>
                      <div className="flex items-center gap-2 text-muted-foreground text-[11px]">
                        <span>{board.updated}</span>
                        <Globe className="size-3" />
                        <MoreVertical className="size-3.5" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* MODE 2: KANBAN BOARD */}
        {mode === "kanban" && (
          <div className="flex-1 flex flex-col overflow-hidden">
            <div className="p-4 border-b border-border bg-card flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 flex-wrap">
                <div className="flex items-center gap-1.5">
                  <h3 className="text-base font-bold text-foreground">{activeBoardName}</h3>
                  <Star className="size-4 text-amber-500 fill-amber-500" />
                </div>
                <div className="flex items-center border border-border rounded-md px-2 py-1 text-xs gap-1 bg-muted/30">
                  <Lock className="size-3 text-muted-foreground" />
                  <span className="font-medium">Priv</span>
                  <ChevronDown className="size-3" />
                </div>
                <div className="flex items-center border border-border rounded-full p-0.5 bg-muted/20">
                  <span className="px-3 py-1 bg-teal-700 text-white rounded-full text-xs font-semibold shadow-2xs">
                    Task Board
                  </span>
                  <span className="px-3 py-1 text-xs text-muted-foreground hover:text-foreground cursor-pointer">
                    Conversation
                  </span>
                  <span className="px-3 py-1 text-xs text-muted-foreground hover:text-foreground cursor-pointer">
                    To Do List
                  </span>
                  <span className="px-3 py-1 text-xs text-muted-foreground hover:text-foreground cursor-pointer">
                    Files
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setSelectedColumnId(kanbanColumns[0]?.id || "all_modules");
                    setNewCardModalOpen(true);
                  }}
                  className="text-xs h-8 cursor-pointer"
                >
                  <Plus className="size-3.5 mr-1" />
                  Create New
                </Button>
                <div className="relative">
                  <Search className="size-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search task cards..."
                    aria-label="Search task cards"
                    className="pl-7 text-xs h-8 w-48 bg-muted/20 border-border"
                  />
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              <KanbanBoard
                columns={kanbanBoardColumns}
                getItemId={(task) => task.id}
                isLoading={isKanbanLoading}
                onMoveItem={handleMoveKanbanTask}
                onAddToColumn={(colId) => {
                  setSelectedColumnId(colId);
                  setNewCardModalOpen(true);
                }}
                emptyColumnLabel="Drop task cards here"
                minColumnWidthClass="min-w-[300px]"
                renderCard={(task, ctx) => (
                  <div
                    data-testid={`kanban-card-${task.id}`}
                    className="p-4 rounded-xl border border-border/80 bg-card shadow-2xs hover:shadow-md hover:border-primary/35 transition-all relative overflow-hidden space-y-2.5"
                  >
                    {task.barColor && task.barColor !== "bg-transparent" && (
                      <div className={cn("absolute top-0 left-0 right-0 h-1", task.barColor)} />
                    )}

                    <div className="flex items-start justify-between gap-2 pt-0.5">
                      <h5 className="font-bold text-xs text-foreground leading-snug">
                        {task.title}
                      </h5>
                      <GripVertical
                        aria-hidden="true"
                        className="size-3.5 shrink-0 text-muted-foreground/50 select-none [-webkit-user-select:none] touch-none"
                      />
                    </div>

                    {task.desc && (
                      <p className="text-[11px] text-muted-foreground leading-relaxed">
                        {task.desc}
                      </p>
                    )}

                    {task.tags && task.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {task.tags.map((tag) => (
                          <Badge key={tag} variant="soft" className="text-[10px] px-1.5 py-0">
                            {tag}
                          </Badge>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center justify-between text-xs text-muted-foreground pt-2 border-t border-border/60">
                      <div className="flex items-center gap-2.5">
                        {task.progress && (
                          <span className="flex items-center gap-1 text-[11px] tabular-nums">
                            <CheckSquare className="size-3" />
                            {task.progress}
                          </span>
                        )}
                        {typeof task.comments === "number" && (
                          <span className="flex items-center gap-1 text-[11px] tabular-nums">
                            <MessageSquare className="size-3" />
                            {task.comments}
                          </span>
                        )}
                        {task.date && <span className="text-[10px]">{task.date}</span>}
                      </div>

                      <div className="flex items-center gap-0.5">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={!ctx.canMovePrev}
                          onClick={ctx.movePrev}
                          aria-label={`Move ${task.title} to previous column`}
                          className="size-6 rounded-md"
                        >
                          <ChevronLeft className="size-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={!ctx.canMoveNext}
                          onClick={ctx.moveNext}
                          aria-label={`Move ${task.title} to next column`}
                          className="size-6 rounded-md"
                        >
                          <ChevronRight className="size-3.5" />
                        </Button>
                      </div>
                    </div>
                  </div>
                )}
              />
            </div>
          </div>
        )}

        {/* MODE 3: SALES PIPELINE */}
        {mode === "pipeline" && (
          <div className="flex-1 flex flex-col overflow-hidden">
            <div className="p-4 border-b border-border bg-card flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4 flex-wrap">
                <h3 className="text-base font-bold text-foreground">Sales Pipeline</h3>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setSelectedStageId(pipelineStages[0]?.id || "lead_in");
                    setNewDealModalOpen(true);
                  }}
                  className="bg-teal-700 hover:bg-teal-800 text-white rounded-lg h-8 text-xs cursor-pointer"
                >
                  <Plus className="size-3.5 mr-1" />
                  Add Deal
                </Button>
                <div className="flex items-center gap-4 text-xs font-semibold text-muted-foreground">
                  <span>
                    Active Pipeline Value:{" "}
                    <strong className="text-foreground tabular-nums">
                      {formatSystemAmount(totalPipelineAmount)}
                    </strong>
                  </span>
                </div>
              </div>

              <div className="relative">
                <Search className="size-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={pipelineSearch}
                  onChange={(e) => setPipelineSearch(e.target.value)}
                  placeholder="Search deals..."
                  aria-label="Search pipeline deals"
                  className="pl-7 text-xs h-8 w-44 bg-muted/20 border-border"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              <KanbanBoard
                columns={pipelineBoardColumns}
                getItemId={(deal) => deal.id}
                isLoading={isPipelineLoading}
                onMoveItem={handleMovePipelineDeal}
                onAddToColumn={(stageId) => {
                  setSelectedStageId(stageId);
                  setNewDealModalOpen(true);
                }}
                emptyColumnLabel="Drop deals here"
                minColumnWidthClass="min-w-[285px]"
                renderCard={(deal, ctx) => (
                  <div
                    data-testid={`kanban-card-${deal.id}`}
                    className="p-3.5 rounded-xl border border-border/80 bg-card shadow-2xs hover:shadow-md hover:border-primary/35 transition-all space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="size-9 shrink-0 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-xs border border-primary/20">
                          {deal.name.slice(0, 1).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <h5 className="font-bold text-xs text-foreground truncate">
                            {deal.name}
                          </h5>
                          <p className="font-semibold text-xs text-emerald-600 dark:text-emerald-400 mt-0.5 tabular-nums">
                            {deal.value}
                          </p>
                          <p className="text-[10px] text-muted-foreground truncate">
                            {deal.category}
                          </p>
                        </div>
                      </div>
                      <GripVertical
                        aria-hidden="true"
                        className="size-3.5 shrink-0 text-muted-foreground/50 select-none [-webkit-user-select:none] touch-none"
                      />
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-border/60">
                      <div className="flex items-center gap-1.5">
                        <span className={cn("size-2 rounded-full", deal.dot)} />
                        <span className="text-[10px] text-muted-foreground">{deal.time}</span>
                      </div>

                      <div className="flex items-center gap-0.5">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={!ctx.canMovePrev}
                          onClick={ctx.movePrev}
                          aria-label={`Move ${deal.name} to previous stage`}
                          className="size-6 rounded-md"
                        >
                          <ChevronLeft className="size-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={!ctx.canMoveNext}
                          onClick={ctx.moveNext}
                          aria-label={`Move ${deal.name} to next stage`}
                          className="size-6 rounded-md"
                        >
                          <ChevronRight className="size-3.5" />
                        </Button>
                      </div>
                    </div>
                  </div>
                )}
              />
            </div>

            <div className="p-3 border-t border-border bg-card flex items-center justify-center gap-4">
              <Button
                type="button"
                variant="destructive"
                className="w-40 font-bold text-xs h-9 cursor-pointer shadow-xs"
                onClick={() => toast.error("Deal marked as Lost")}
              >
                Lost
              </Button>
              <Button
                type="button"
                className="w-40 bg-teal-700 hover:bg-teal-800 text-white font-bold text-xs h-9 cursor-pointer shadow-xs"
                onClick={() => toast.success("Deal marked as Won")}
              >
                Win
              </Button>
            </div>
          </div>
        )}
      </main>

      {/* ─── MODAL: ADD NEW BOARD ─── */}
      <Dialog open={newBoardModalOpen} onOpenChange={setNewBoardModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">Create Project Board</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <div>
              <Label className="text-xs font-medium">Board Name</Label>
              <Input
                value={newBoardName}
                onChange={(e) => setNewBoardName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleCreateBoard()}
                placeholder="e.g. Q4 Engineering Sprint"
                className="text-xs mt-1"
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setNewBoardModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              className="bg-teal-700 hover:bg-teal-800 text-white"
              onClick={handleCreateBoard}
            >
              Create Board
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── MODAL: ADD TASK CARD ─── */}
      <Dialog open={newCardModalOpen} onOpenChange={setNewCardModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">Add Task Card</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <div>
              <Label className="text-xs font-medium">Card Title</Label>
              <Input
                value={newCardTitle}
                onChange={(e) => setNewCardTitle(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleAddCard()}
                placeholder="e.g. Implement Payment Gateway Webhooks"
                className="text-xs mt-1"
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setNewCardModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              className="bg-teal-700 hover:bg-teal-800 text-white"
              onClick={handleAddCard}
            >
              Add to Column
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── MODAL: ADD PIPELINE DEAL ─── */}
      <Dialog open={newDealModalOpen} onOpenChange={setNewDealModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">Add Pipeline Deal</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <div>
              <Label className="text-xs font-medium">Deal / Client Name</Label>
              <Input
                value={newDealName}
                onChange={(e) => setNewDealName(e.target.value)}
                placeholder="e.g. Acme India Pvt Ltd"
                className="text-xs mt-1"
              />
            </div>
            <div>
              <Label className="text-xs font-medium">Estimated Value (INR)</Label>
              <Input
                type="number"
                value={newDealAmount}
                onChange={(e) => setNewDealAmount(e.target.value)}
                placeholder="e.g. 250000"
                className="text-xs mt-1"
              />
            </div>
            <div>
              <Label className="text-xs font-medium">Category</Label>
              <Input
                value={newDealCategory}
                onChange={(e) => setNewDealCategory(e.target.value)}
                placeholder="e.g. Enterprise SaaS"
                className="text-xs mt-1"
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setNewDealModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              className="bg-teal-700 hover:bg-teal-800 text-white"
              onClick={handleAddDeal}
            >
              Add Deal
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
