"use client";

import React, { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { Search, Plus, Pencil, Trash2 } from "lucide-react";
import { CsvIcon } from "@/components/ui/document-export-icons";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  formatShortDate,
  getInitials,
  type MemberAccessLevel,
  type ProjectMemberItem,
  type ProjectOrgUser,
} from "../types";
import { InviteMembersDrawer } from "../drawers/invite-members-drawer";
import { EmptyState } from "@/components/system-states/empty-state";

interface TeamMembersTabProps {
  projectId: string;
  shareToken?: string | null;
  members: ProjectMemberItem[];
  orgUsers?: ProjectOrgUser[];
  canManageMembers: boolean;
  canDeleteMembers: boolean;
}

export function TeamMembersTab({
  projectId,
  shareToken,
  members,
  orgUsers = [],
  canManageMembers,
  canDeleteMembers,
}: TeamMembersTabProps) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<ProjectMemberItem | null>(null);
  const [editAccessLevel, setEditAccessLevel] = useState<MemberAccessLevel>("can_view");
  const [bulkRemoving, setBulkRemoving] = useState(false);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["project-workspace-detail", projectId] });
    queryClient.invalidateQueries({ queryKey: ["projects-workspace-directory"] });
  };

  const inviteMutation = useMutation({
    mutationFn: async (payload: any) => api.post(`/projects/${projectId}/members/invite`, payload),
    onSuccess: invalidate,
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Invite failed"),
  });

  const updateAccessMutation = useMutation({
    mutationFn: async ({ mid, accessLevel }: { mid: string; accessLevel: MemberAccessLevel }) =>
      api.patch(`/projects/${projectId}/members/${mid}`, { accessLevel }),
    onSuccess: () => {
      toast.success("Member access updated");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Update failed"),
  });

  const removeMutation = useMutation({
    mutationFn: async (mid: string) => api.delete(`/projects/${projectId}/members/${mid}`),
    onSuccess: () => {
      toast.success("Member removed");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Delete failed"),
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) => m.name.toLowerCase().includes(q) || m.email.toLowerCase().includes(q)
    );
  }, [members, search]);

  const handleExportCsv = () => {
    const rows = [
      ["Name", "Email", "Access Level", "Status", "Date Added", "Last Active"].join(","),
      ...filtered.map((m) =>
        [
          `"${m.name.replace(/"/g, '""')}"`,
          `"${m.email}"`,
          m.accessLevel,
          m.inviteStatus,
          `"${formatShortDate(m.createdAt)}"`,
          `"${formatShortDate(m.lastActiveAt)}"`,
        ].join(",")
      ),
    ].join("\n");
    const blob = new Blob([rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `project-members-${projectId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const shareUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/projects?invite=${shareToken || projectId}`
      : `https://workspace.local/invite?project=${projectId}`;

  return (
    <div className="space-y-5" data-testid="project-tab-members">
      {/* Search Bar */}
      <div className="relative">
        <Search className="size-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
        <Input
          data-testid="input-members-search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search for a member"
          className="h-10 pl-10 pr-12 rounded-xl bg-muted/40 border-border/60 text-xs"
        />
        <span className="text-[10px] font-medium text-muted-foreground border border-border/60 rounded px-1.5 py-0.5 absolute right-3 top-1/2 -translate-y-1/2 bg-card">
          ⌘1
        </span>
      </div>

      {/* Heading + Bulk Remove + Download + Add New Member */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h3 className="text-base font-semibold text-foreground">Team Members</h3>
          {selectedIds.length > 0 && canDeleteMembers && (
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={bulkRemoving}
              data-testid="btn-bulk-remove-members"
              onClick={async () => {
                try {
                  setBulkRemoving(true);
                  await Promise.all(selectedIds.map((id) => api.delete(`/projects/${projectId}/members/${id}`)));
                  toast.success(`Removed ${selectedIds.length} member(s)`);
                  setSelectedIds([]);
                  invalidate();
                } catch (err: any) {
                  toast.error(err?.response?.data?.error || err?.message || "Bulk remove failed");
                } finally {
                  setBulkRemoving(false);
                }
              }}
              className="h-7 px-3 rounded-lg text-[11px] gap-1.5"
            >
              <Trash2 className="size-3.5" />
              {bulkRemoving ? "Removing..." : `Remove Selected (${selectedIds.length})`}
            </Button>
          )}
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCsv}
            title="Export Team Members CSV"
            className="size-9 rounded-xl border border-border/70 bg-card hover:bg-muted inline-flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <CsvIcon className="size-4" />
          </button>
          {canManageMembers && (
            <Button
              type="button"
              variant="primary"
              data-testid="btn-add-new-member"
              onClick={() => setInviteOpen(true)}
              className="h-9 px-4 rounded-xl font-semibold text-xs gap-1.5"
            >
              <Plus className="size-4" />
              Add New Member
            </Button>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto border border-border/80 rounded-2xl bg-card">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-muted/40 border-b border-border/70 text-[11px] font-medium text-muted-foreground">
              <th className="p-3 w-10">
                <Checkbox
                  checked={filtered.length > 0 && selectedIds.length === filtered.length}
                  onCheckedChange={(checked) =>
                    setSelectedIds(checked ? filtered.map((m) => m.id) : [])
                  }
                />
              </th>
              <th className="p-3">Name</th>
              <th className="p-3">Date Added</th>
              <th className="p-3">Last Active</th>
              <th className="p-3">Access</th>
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-6 text-center text-muted-foreground"><EmptyState compact title="No members found in this project." description="" className="my-0 border-0 rounded-none bg-transparent" /></td>
              </tr>
            ) : (
              filtered.map((m) => (
                <tr key={m.id} className="hover:bg-muted/30 transition-colors">
                  <td className="p-3">
                    <Checkbox
                      checked={selectedIds.includes(m.id)}
                      onCheckedChange={(checked) =>
                        setSelectedIds((prev) =>
                          checked ? [...prev, m.id] : prev.filter((id) => id !== m.id)
                        )
                      }
                    />
                  </td>
                  <td className="p-3">
                    <div className="flex items-center gap-3">
                      <Avatar className="size-9">
                        {m.avatarUrl && <AvatarImage src={m.avatarUrl} alt={m.name} />}
                        <AvatarFallback className="text-xs font-semibold bg-primary/15 text-primary">
                          {getInitials(m.name)}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <p className="font-semibold text-foreground">{m.name}</p>
                        <p className="text-[11px] text-muted-foreground">{m.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="p-3 text-foreground/80">{formatShortDate(m.createdAt)}</td>
                  <td className="p-3 text-foreground/80">
                    {m.lastActiveAt ? formatShortDate(m.lastActiveAt) : "Pending invite"}
                  </td>
                  <td className="p-3">
                    {canManageMembers ? (
                      <Select
                        value={m.accessLevel}
                        onValueChange={(val) =>
                          updateAccessMutation.mutate({ mid: m.id, accessLevel: val as MemberAccessLevel })
                        }
                      >
                        <SelectTrigger className="w-[110px] h-7 rounded-lg text-[11px]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="can_edit">Can Edit</SelectItem>
                          <SelectItem value="can_view">Can View</SelectItem>
                          <SelectItem value="no_access">No Access</SelectItem>
                        </SelectContent>
                      </Select>
                    ) : (
                      <Badge variant="soft" className="text-[10px]">
                        {m.accessLevel === "can_edit"
                          ? "Can Edit"
                          : m.accessLevel === "no_access"
                            ? "No Access"
                            : "Can View"}
                      </Badge>
                    )}
                  </td>
                  <td className="p-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      {canManageMembers && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMember(m);
                            setEditAccessLevel(m.accessLevel);
                          }}
                          className="size-7 rounded-lg inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
                          title="Edit Member Access"
                        >
                          <Pencil className="size-3.5" />
                        </button>
                      )}
                      {canDeleteMembers && (
                        <button
                          type="button"
                          onClick={() => removeMutation.mutate(m.id)}
                          className="size-7 rounded-lg inline-flex items-center justify-center text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                          title="Remove Member"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <InviteMembersDrawer
        open={inviteOpen}
        projectId={projectId}
        shareUrl={shareUrl}
        members={members}
        onClose={() => setInviteOpen(false)}
        onInvite={async (payload) => {
          await inviteMutation.mutateAsync(payload);
        }}
        onUpdateAccess={async (mid, accessLevel) => {
          await updateAccessMutation.mutateAsync({ mid, accessLevel });
        }}
      />

      <Dialog open={Boolean(editingMember)} onOpenChange={(o) => !o && setEditingMember(null)}>
        <DialogContent className="sm:max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold">Edit Member Access</DialogTitle>
          </DialogHeader>
          {editingMember && (
            <div className="space-y-4 py-2 text-xs">
              <div className="flex items-center gap-3 p-3 rounded-xl bg-muted/40 border border-border/60">
                <Avatar className="size-9">
                  {editingMember.avatarUrl && <AvatarImage src={editingMember.avatarUrl} alt={editingMember.name} />}
                  <AvatarFallback className="text-xs font-semibold bg-primary/15 text-primary">
                    {getInitials(editingMember.name)}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <p className="font-semibold text-foreground truncate">{editingMember.name}</p>
                  <p className="text-[11px] text-muted-foreground truncate">{editingMember.email}</p>
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-muted-foreground">Permission Level</label>
                <Select
                  value={editAccessLevel}
                  onValueChange={(val) => setEditAccessLevel(val as MemberAccessLevel)}
                >
                  <SelectTrigger className="h-9 rounded-xl text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="can_edit">Can Edit (Tasks, Comments, Files)</SelectItem>
                    <SelectItem value="can_view">Can View (Read-only)</SelectItem>
                    <SelectItem value="no_access">No Access (Suspended)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => setEditingMember(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={!editingMember || updateAccessMutation.isPending}
              onClick={async () => {
                if (!editingMember) return;
                await updateAccessMutation.mutateAsync({
                  mid: editingMember.id,
                  accessLevel: editAccessLevel,
                });
                setEditingMember(null);
              }}
            >
              {updateAccessMutation.isPending ? "Saving..." : "Save Access"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
