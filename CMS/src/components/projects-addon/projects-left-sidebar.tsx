"use client";

import React, { useState } from "react";
import {
  Search,
  ChevronDown,
  ChevronUp,
  Star,
  Plus,
  RotateCcw,
  Trash2,
  Sparkles,
  AlertTriangle,
} from "lucide-react";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  COLOR_PALETTE,
  type WorkspaceProject,
} from "./types";

interface ProjectsLeftSidebarProps {
  favorites: WorkspaceProject[];
  allProjects: WorkspaceProject[];
  companyStuff: WorkspaceProject[];
  archivedProjects: WorkspaceProject[];
  deletedProjects: WorkspaceProject[];
  selectedProjectId: string | null;
  searchQuery: string;
  onSearchChange: (val: string) => void;
  onSelectProject: (id: string) => void;
  onToggleFavorite: (proj: WorkspaceProject) => void;
  onRestoreArchived: (proj: WorkspaceProject) => void;
  onRestoreDeleted: (proj: WorkspaceProject) => void;
  onPermanentDelete: (proj: WorkspaceProject) => void;
  onCreateProject: (payload: {
    name: string;
    description: string;
    color: string;
    section: "all" | "company_stuff";
    startDate?: string;
    dueDate?: string;
  }) => Promise<any>;
  canCreateProject: boolean;
  canEditProject: boolean;
  canDeleteProject: boolean;
}

export function ProjectsLeftSidebar({
  favorites,
  allProjects,
  companyStuff,
  archivedProjects,
  deletedProjects,
  selectedProjectId,
  searchQuery,
  onSearchChange,
  onSelectProject,
  onToggleFavorite,
  onRestoreArchived,
  onRestoreDeleted,
  onPermanentDelete,
  onCreateProject,
  canCreateProject,
  canEditProject,
  canDeleteProject,
}: ProjectsLeftSidebarProps) {
  const [openFav, setOpenFav] = useState(true);
  const [openAll, setOpenAll] = useState(true);
  const [openStuff, setOpenStuff] = useState(true);
  const [openArchive, setOpenArchive] = useState(false);
  const [openTrash, setOpenTrash] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [createMode, setCreateMode] = useState<"manual" | "ai">("manual");
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newColor, setNewColor] = useState("#f59e0b");
  const [newSection, setNewSection] = useState<"all" | "company_stuff">("all");
  const [creating, setCreating] = useState(false);

  // Wave FS-6 AI 4-Week Plan Drafter state
  const [aiGoal, setAiGoal] = useState("");
  const [aiTemplate, setAiTemplate] = useState<
    "hrms_rollout" | "product_launch" | "compliance_audit" | "client_delivery"
  >("hrms_rollout");
  const [aiTeamSize, setAiTeamSize] = useState(2);
  const [aiDrafting, setAiDrafting] = useState(false);
  const [aiPlan, setAiPlan] = useState<any | null>(null);

  const handleDraftAiPlan = async () => {
    if (aiGoal.trim().length < 4) {
      toast.error("Describe the project goal in at least 4 characters.");
      return;
    }
    try {
      setAiDrafting(true);
      const res: any = await api.post("/projects/ai/draft-plan", {
        goal: aiGoal.trim(),
        template: aiTemplate,
        teamSize: aiTeamSize,
      });
      const plan = res?.data?.plan || res?.plan;
      if (!plan) throw new Error("No plan returned");
      setAiPlan(plan);
      toast.success("4-week plan drafted — review and commit when ready.");
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.message || "Failed to draft AI plan");
    } finally {
      setAiDrafting(false);
    }
  };

  const handleCommitAiPlan = async () => {
    if (!aiPlan) return;
    try {
      setCreating(true);
      const res: any = await onCreateProject({
        name: aiPlan.projectName,
        description: aiPlan.description,
        color: newColor,
        section: newSection,
        startDate: aiPlan.startDate,
        dueDate: aiPlan.dueDate,
      });
      const createdId = res?.data?.id || res?.id;
      if (createdId) {
        for (const ms of aiPlan.milestones || []) {
          await api
            .post(`/projects/${createdId}/milestones`, {
              title: ms.title,
              dueDate: ms.dueDate,
            })
            .catch(() => {});
        }
        for (const wk of aiPlan.weeks || []) {
          for (const tk of wk.tasks || []) {
            await api
              .post(`/projects/${createdId}/tasks`, {
                title: tk.title,
                priority: tk.priority,
                dueDate: tk.dueDate,
                description: `${wk.title} (${tk.estimatedHours}h est.)`,
              })
              .catch(() => {});
          }
        }
      }
      setAiPlan(null);
      setAiGoal("");
      setCreateMode("manual");
      setCreateOpen(false);
    } finally {
      setCreating(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    try {
      setCreating(true);
      await onCreateProject({
        name: newName.trim(),
        description: newDesc.trim(),
        color: newColor,
        section: newSection,
      });
      setNewName("");
      setNewDesc("");
      setCreateOpen(false);
    } finally {
      setCreating(false);
    }
  };

  const renderProjectRow = (proj: WorkspaceProject, showStar = true) => {
    const isActive = proj.id === selectedProjectId;
    return (
      <div
        key={proj.id}
        data-testid={`project-sidebar-item-${proj.id}`}
        onClick={() => onSelectProject(proj.id)}
        className={cn(
          "group flex items-center justify-between gap-2 px-3 py-2 rounded-xl cursor-pointer transition-all text-[13px]",
          isActive
            ? "bg-card border border-border/80 shadow-xs text-foreground font-semibold"
            : "text-foreground/80 hover:bg-muted/60 border border-transparent"
        )}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className="size-2.5 rounded-full border-2 shrink-0"
            style={{ borderColor: proj.color || "#f59e0b" }}
          />
          <span className="truncate">{proj.name}</span>
        </div>
        {showStar && (
          <button
            type="button"
            disabled={!canEditProject}
            onClick={(e) => {
              e.stopPropagation();
              if (canEditProject) onToggleFavorite(proj);
            }}
            aria-label={proj.isFavorite ? "Remove from Favourites" : "Add to Favourites"}
            className={cn(
              "p-0.5 rounded transition-opacity shrink-0",
              canEditProject ? "cursor-pointer hover:scale-110" : "cursor-default opacity-60"
            )}
          >
            <Star
              className={cn(
                "size-4 transition-colors",
                proj.isFavorite
                  ? "fill-amber-400 text-amber-400"
                  : "text-muted-foreground/50 group-hover:text-muted-foreground"
              )}
            />
          </button>
        )}
      </div>
    );
  };

  return (
    <aside
      data-testid="projects-left-sidebar"
      className="w-full lg:w-[250px] xl:w-[260px] shrink-0 border-b lg:border-b-0 lg:border-r border-border/70 bg-card/60 flex flex-col justify-between p-4 gap-4 lg:h-[calc(100vh-110px)] lg:sticky lg:top-0"
    >
      <div className="space-y-4 overflow-y-auto pr-0.5">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-base font-bold tracking-tight text-foreground">Projects</h2>
        </div>

        <div className="relative">
          <Search className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            data-testid="input-projects-sidebar-search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search..."
            className="pl-9 h-9 rounded-xl bg-muted/50 border-border/60 text-xs focus-visible:ring-primary/50"
          />
        </div>

        {/* Favourites */}
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => setOpenFav((p) => !p)}
            className="w-full flex items-center gap-2 px-1.5 py-1 text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer"
          >
            {openFav ? <ChevronDown className="size-3.5" /> : <ChevronUp className="size-3.5" />}
            <span>Favourites</span>
          </button>
          {openFav && (
            <div className="space-y-0.5">
              {favorites.length === 0 ? (
                <p className="text-[11px] text-muted-foreground/70 px-3 py-1">No favourite projects yet</p>
              ) : (
                favorites.map((p) => renderProjectRow(p, true))
              )}
            </div>
          )}
        </div>

        {/* All Projects */}
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => setOpenAll((p) => !p)}
            className="w-full flex items-center gap-2 px-1.5 py-1 text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer"
          >
            {openAll ? <ChevronDown className="size-3.5" /> : <ChevronUp className="size-3.5" />}
            <span>All Projects</span>
          </button>
          {openAll && (
            <div className="space-y-0.5">
              {allProjects.length === 0 ? (
                <p className="text-[11px] text-muted-foreground/70 px-3 py-1">No active projects</p>
              ) : (
                allProjects.map((p) => renderProjectRow(p, true))
              )}
            </div>
          )}
        </div>

        {/* Company's Stuff */}
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => setOpenStuff((p) => !p)}
            className="w-full flex items-center gap-2 px-1.5 py-1 text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer"
          >
            {openStuff ? <ChevronDown className="size-3.5" /> : <ChevronUp className="size-3.5" />}
            <span>Company&apos;s Stuff</span>
          </button>
          {openStuff && (
            <div className="space-y-0.5">
              {companyStuff.length === 0 ? (
                <p className="text-[11px] text-muted-foreground/70 px-3 py-1">No company boards yet</p>
              ) : (
                companyStuff.map((p) => renderProjectRow(p, false))
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Archive, Trash & CTA */}
      <div className="space-y-2 pt-3 border-t border-border/60">
        <div>
          <button
            type="button"
            onClick={() => setOpenArchive((p) => !p)}
            className="w-full flex items-center justify-between px-1.5 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <span className="flex items-center gap-2">
              {openArchive ? <ChevronDown className="size-3.5" /> : <ChevronUp className="size-3.5" />}
              Archive Projects
            </span>
            {archivedProjects.length > 0 && (
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground">
                {archivedProjects.length}
              </span>
            )}
          </button>
          {openArchive && (
            <div className="mt-1 space-y-1 max-h-32 overflow-y-auto pl-2">
              {archivedProjects.length === 0 ? (
                <p className="text-[11px] text-muted-foreground/70 px-2 py-1">Archive is empty</p>
              ) : (
                archivedProjects.map((proj) => (
                  <div
                    key={proj.id}
                    className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-xs hover:bg-muted/50"
                  >
                    <span className="truncate">{proj.name}</span>
                    {canEditProject && (
                      <button
                        type="button"
                        onClick={() => onRestoreArchived(proj)}
                        className="text-primary hover:text-primary/80 cursor-pointer shrink-0"
                        title="Restore from Archive"
                      >
                        <RotateCcw className="size-3.5" />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        <div>
          <button
            type="button"
            onClick={() => setOpenTrash((p) => !p)}
            className="w-full flex items-center justify-between px-1.5 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <span className="flex items-center gap-2">
              {openTrash ? <ChevronDown className="size-3.5" /> : <ChevronUp className="size-3.5" />}
              Delete Projects
            </span>
            {deletedProjects.length > 0 && (
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-rose-500/10 text-rose-600">
                {deletedProjects.length}
              </span>
            )}
          </button>
          {openTrash && (
            <div className="mt-1 space-y-1 max-h-32 overflow-y-auto pl-2">
              {deletedProjects.length === 0 ? (
                <p className="text-[11px] text-muted-foreground/70 px-2 py-1">Trash is empty</p>
              ) : (
                deletedProjects.map((proj) => (
                  <div
                    key={proj.id}
                    className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-xs hover:bg-muted/50"
                  >
                    <span className="truncate line-through text-muted-foreground">{proj.name}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      {canEditProject && (
                        <button
                          type="button"
                          onClick={() => onRestoreDeleted(proj)}
                          className="text-emerald-600 hover:text-emerald-700 cursor-pointer"
                          title="Restore Project"
                        >
                          <RotateCcw className="size-3.5" />
                        </button>
                      )}
                      {canDeleteProject && (
                        <button
                          type="button"
                          onClick={() => onPermanentDelete(proj)}
                          className="text-rose-600 hover:text-rose-700 cursor-pointer"
                          title="Permanently Delete"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {canCreateProject && (
          <Button
            type="button"
            variant="outline"
            data-testid="btn-create-new-project"
            onClick={() => setCreateOpen(true)}
            className="w-full h-10 rounded-xl border-border/80 bg-card hover:bg-muted/50 font-medium text-[13px] justify-center gap-2 mt-2"
          >
            <Plus className="size-4" />
            Create New Project
          </Button>
        )}
      </div>

      {/* Create New Project Dialog (Manual + Wave FS-6 AI 4-Week Plan Drafter) */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-[540px] max-h-[88vh] overflow-y-auto rounded-2xl">
          <DialogHeader>
            <DialogTitle>Create New Project</DialogTitle>
            <DialogDescription>
              Launch a workspace project manually or draft a 4-week milestone &amp; task plan with AI.
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-muted/60 border border-border/60">
            <button
              type="button"
              onClick={() => setCreateMode("manual")}
              className={cn(
                "min-h-10 rounded-lg text-xs font-semibold transition-colors cursor-pointer",
                createMode === "manual"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Manual Setup
            </button>
            <button
              type="button"
              data-testid="btn-cms-ai-planner-mode"
              onClick={() => setCreateMode("ai")}
              className={cn(
                "min-h-10 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer",
                createMode === "ai"
                  ? "bg-card text-primary shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Sparkles className="size-3.5" />
              AI 4-Week Planner
            </button>
          </div>

          {createMode === "ai" ? (
            <div className="space-y-4">
              {!aiPlan ? (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="ai-proj-goal">Project Goal *</Label>
                    <Textarea
                      id="ai-proj-goal"
                      data-testid="input-cms-ai-goal"
                      value={aiGoal}
                      onChange={(e) => setAiGoal(e.target.value)}
                      placeholder="e.g. Roll out FY27 Indian Payroll, Form 24Q & Attendance Geofencing"
                      rows={3}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { key: "hrms_rollout", label: "HRMS Rollout" },
                        { key: "product_launch", label: "Product Launch" },
                        { key: "compliance_audit", label: "Compliance Audit" },
                        { key: "client_delivery", label: "Client Delivery" },
                      ] as const
                    ).map((tpl) => (
                      <button
                        key={tpl.key}
                        type="button"
                        onClick={() => setAiTemplate(tpl.key)}
                        className={cn(
                          "min-h-11 px-3 py-2 rounded-xl border text-left text-xs font-medium cursor-pointer",
                          aiTemplate === tpl.key
                            ? "bg-primary/10 border-primary text-primary"
                            : "border-border text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {tpl.label}
                      </button>
                    ))}
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ai-team-size">Team Size</Label>
                    <Input
                      id="ai-team-size"
                      type="number"
                      min={1}
                      max={50}
                      value={aiTeamSize}
                      onChange={(e) => setAiTeamSize(Math.max(1, Number(e.target.value || 1)))}
                    />
                  </div>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      variant="primary"
                      data-testid="btn-cms-draft-ai-plan"
                      disabled={aiDrafting || aiGoal.trim().length < 4}
                      onClick={() => void handleDraftAiPlan()}
                    >
                      <Sparkles className="size-3.5 mr-1.5" />
                      {aiDrafting ? "Drafting..." : "Draft 4-Week Plan"}
                    </Button>
                  </DialogFooter>
                </>
              ) : (
                <>
                  <div className="rounded-xl border border-border/80 bg-muted/30 p-3 space-y-1">
                    <div className="text-sm font-semibold text-foreground">{aiPlan.projectName}</div>
                    <div className="text-xs text-muted-foreground">
                      {aiPlan.startDate} → {aiPlan.dueDate} · {(aiPlan.milestones || []).length} milestones
                    </div>
                  </div>
                  <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                    {(aiPlan.weeks || []).map((wk: any) => (
                      <div key={wk.weekNumber} className="rounded-xl border border-border/70 p-3 space-y-1.5">
                        <div className="text-xs font-semibold text-primary">{wk.title}</div>
                        {(wk.tasks || []).map((tk: any) => (
                          <div key={tk.id} className="text-xs flex flex-col gap-1 border-t border-border/40 pt-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-medium text-foreground">{tk.title}</span>
                              <span className="text-[11px] text-muted-foreground shrink-0">
                                {tk.estimatedHours}h · {tk.dueDate}
                              </span>
                            </div>
                            {tk.conflictWarning && (
                              <div className="inline-flex items-center gap-1 text-[11px] text-amber-600">
                                <AlertTriangle className="size-3 shrink-0" />
                                <span>{tk.conflictWarning}</span>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setAiPlan(null)}>
                      Redraft
                    </Button>
                    <Button
                      type="button"
                      variant="primary"
                      disabled={creating}
                      onClick={() => void handleCommitAiPlan()}
                    >
                      {creating ? "Creating..." : "Create Project & Tasks"}
                    </Button>
                  </DialogFooter>
                </>
              )}
            </div>
          ) : (
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="new-proj-name">Project Name *</Label>
              <Input
                id="new-proj-name"
                data-testid="input-new-project-name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. CodeSphere - Design Project"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new-proj-desc">Description</Label>
              <Textarea
                id="new-proj-desc"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Brief summary of goals and scope..."
                rows={3}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Section</Label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setNewSection("all")}
                    className={cn(
                      "flex-1 py-1.5 px-2 rounded-lg text-xs border cursor-pointer",
                      newSection === "all"
                        ? "bg-primary/10 border-primary text-primary font-semibold"
                        : "border-border text-muted-foreground"
                    )}
                  >
                    All Projects
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewSection("company_stuff")}
                    className={cn(
                      "flex-1 py-1.5 px-2 rounded-lg text-xs border cursor-pointer",
                      newSection === "company_stuff"
                        ? "bg-primary/10 border-primary text-primary font-semibold"
                        : "border-border text-muted-foreground"
                    )}
                  >
                    Company&apos;s Stuff
                  </button>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Accent Dot</Label>
                <div className="flex items-center gap-1.5 pt-1">
                  {COLOR_PALETTE.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNewColor(c)}
                      className={cn(
                        "size-5 rounded-full border-2 cursor-pointer transition-transform",
                        newColor === c ? "scale-110 ring-2 ring-primary" : "opacity-80"
                      )}
                      style={{ backgroundColor: c, borderColor: "#ffffff" }}
                    />
                  ))}
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={creating || !newName.trim()}
                data-testid="btn-submit-new-project"
              >
                {creating ? "Creating..." : "Create Project"}
              </Button>
            </DialogFooter>
          </form>
          )}
        </DialogContent>
      </Dialog>
    </aside>
  );
}
