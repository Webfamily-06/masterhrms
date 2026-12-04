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
} from "lucide-react";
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
  }) => Promise<void>;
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
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newColor, setNewColor] = useState("#f59e0b");
  const [newSection, setNewSection] = useState<"all" | "company_stuff">("all");
  const [creating, setCreating] = useState(false);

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

      {/* Create New Project Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-[440px] rounded-2xl">
          <DialogHeader>
            <DialogTitle>Create New Project</DialogTitle>
            <DialogDescription>
              Launch a workspace project with Kanban, Table &amp; Timeline tracking, team permissions, and files.
            </DialogDescription>
          </DialogHeader>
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
        </DialogContent>
      </Dialog>
    </aside>
  );
}
