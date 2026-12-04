"use client";

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { X, Search, UserPlus, Copy, Users } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getInitials, type MemberAccessLevel, type ProjectMemberItem } from "../types";

interface InviteMembersDrawerProps {
  open: boolean;
  projectId: string;
  shareUrl: string;
  members: ProjectMemberItem[];
  onClose: () => void;
  onInvite: (payload: {
    email: string;
    name?: string;
    userId?: string;
    accessLevel: MemberAccessLevel;
  }) => Promise<void>;
  onUpdateAccess: (memberId: string, accessLevel: MemberAccessLevel) => Promise<void>;
}

export function InviteMembersDrawer({
  open,
  projectId,
  shareUrl,
  members,
  onClose,
  onInvite,
  onUpdateAccess,
}: InviteMembersDrawerProps) {
  const [search, setSearch] = useState("");
  const [emailInput, setEmailInput] = useState("");
  const [sending, setSending] = useState(false);

  const { data: workspaceUsers = [] } = useQuery<any[]>({
    queryKey: ["project-available-users", projectId, search],
    queryFn: async () => {
      const res: any = await api.get(
        `/projects/${projectId}/available-users${search.trim() ? `?q=${encodeURIComponent(search.trim())}` : ""}`
      );
      const raw = res?.data || res || {};
      return Array.isArray(raw.users) ? raw.users : [];
    },
    enabled: open && Boolean(projectId),
  });

  if (!open) return null;

  const pendingMembers = members.filter((m) => m.inviteStatus === "pending");

  const handleSendInvite = async () => {
    const cleanEmail = emailInput.trim();
    if (!cleanEmail) {
      toast.error("Enter an email address to invite.");
      return;
    }
    try {
      setSending(true);
      await onInvite({ email: cleanEmail, accessLevel: "can_edit" });
      setEmailInput("");
      toast.success(`Invite sent to ${cleanEmail}`);
    } finally {
      setSending(false);
    }
  };

  const handleCopyShare = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast.success("Invite link copied to clipboard");
    } catch {
      toast.error("Failed to copy link");
    }
  };

  return (
    <div className="fixed inset-0 z-[1050] flex justify-end bg-black/30 backdrop-blur-[1px]" onClick={onClose}>
      <div
        data-testid="invite-members-drawer"
        onClick={(e) => e.stopPropagation()}
        className="h-full w-full max-w-[460px] bg-card border-l border-border shadow-2xl flex flex-col justify-between"
      >
        <div className="p-6 space-y-5 overflow-y-auto flex-1">
          {/* Header Icon + Close */}
          <div className="flex items-start justify-between">
            <div className="size-10 rounded-xl bg-muted/60 border border-border/70 flex items-center justify-center text-muted-foreground">
              <UserPlus className="size-5" />
            </div>
            <button
              type="button"
              onClick={onClose}
              className="size-8 rounded-xl inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
            >
              <X className="size-4" />
            </button>
          </div>

          <div className="space-y-1 border-b border-border/60 pb-4">
            <h3 className="text-xl font-bold tracking-tight text-foreground">Invite Your Members</h3>
            <p className="text-xs text-muted-foreground">
              Start create and manage your project by few clicks!
            </p>
          </div>

          {/* Search Bar + Send Invite Button */}
          <div className="flex items-center gap-2.5">
            <div className="relative flex-1">
              <Search className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search workspace members..."
                className="h-10 pl-9 rounded-xl bg-muted/50 border-border/60 text-xs"
              />
            </div>
            <Button
              type="button"
              variant="primary"
              disabled={sending || !emailInput.trim()}
              data-testid="btn-send-member-invite"
              onClick={handleSendInvite}
              className="h-10 px-4 rounded-xl font-semibold text-xs shrink-0"
            >
              {sending ? "Sending..." : "Send Invite"}
            </Button>
          </div>

          {/* Email Address Input */}
          <div className="space-y-1.5">
            <Label htmlFor="invite-email-input" className="text-xs font-medium">
              Email Address <span className="text-rose-500">*</span>
            </Label>
            <Input
              id="invite-email-input"
              data-testid="input-invite-member-email"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              placeholder="Email"
              className="h-10 rounded-xl text-xs"
            />
          </div>

          {/* Organization Directory Quick-Pick Matches */}
          {workspaceUsers.length > 0 && (
            <div className="rounded-xl border border-border/70 bg-muted/20 p-2 space-y-1">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground px-2">
                {search.trim().length > 0 ? "Organization Directory Matches" : "Organization Employees & Users"}
              </p>
              <div className="max-h-40 overflow-y-auto space-y-1">
              {workspaceUsers.slice(0, 8).map((u: any) => (
                <button
                  key={u.email}
                  type="button"
                  onClick={() =>
                    onInvite({
                      email: u.email,
                      name: u.name,
                      userId: u.userId,
                      accessLevel: "can_edit",
                    })
                  }
                  className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-card text-xs cursor-pointer"
                >
                  <span className="flex items-center gap-2 min-w-0 text-left">
                    <Avatar className="size-6 shrink-0">
                      {u.avatarUrl && <AvatarImage src={u.avatarUrl} alt={u.name} />}
                      <AvatarFallback className="text-[9px] font-semibold bg-primary/15 text-primary">{getInitials(u.name)}</AvatarFallback>
                    </Avatar>
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{u.name}</span>
                      {u.position && <span className="block truncate text-[10px] text-muted-foreground">{u.position}</span>}
                    </span>
                  </span>
                  <span className="text-primary font-semibold text-[11px] shrink-0">+ Add</span>
                </button>
              ))}
              </div>
            </div>
          )}

          {/* Current Project Members with Access Level Select */}
          <div className="space-y-3">
            {members.map((m) => (
              <div key={m.id} className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar className="size-9 shrink-0">
                    {m.avatarUrl && <AvatarImage src={m.avatarUrl} alt={m.name} />}
                    <AvatarFallback className="text-xs font-semibold bg-muted text-foreground">
                      {getInitials(m.name)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-foreground truncate">{m.name}</p>
                    <p className="text-[11px] text-muted-foreground truncate">{m.email}</p>
                  </div>
                </div>
                <Select
                  value={m.accessLevel}
                  onValueChange={(val) => onUpdateAccess(m.id, val as MemberAccessLevel)}
                >
                  <SelectTrigger className="w-[115px] h-8 rounded-xl text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="can_edit">Can Edit</SelectItem>
                    <SelectItem value="can_view">Can View</SelectItem>
                    <SelectItem value="no_access">No Access</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            ))}
          </div>

          <div className="flex items-center gap-3 py-1">
            <div className="h-px flex-1 bg-border/70" />
            <span className="text-[11px] text-muted-foreground">Or</span>
            <div className="h-px flex-1 bg-border/70" />
          </div>

          {/* Share Link */}
          <div className="space-y-1.5">
            <Label className="text-xs font-medium">Share Link</Label>
            <div className="flex items-center gap-2">
              <Input value={shareUrl} readOnly className="h-9 text-xs rounded-xl bg-muted/30 flex-1" />
              <Button
                type="button"
                variant="outline"
                onClick={handleCopyShare}
                className="h-9 rounded-xl text-xs gap-1.5 shrink-0"
              >
                <Copy className="size-3.5" />
                Copy
              </Button>
            </div>
          </div>
        </div>

        {/* Bottom Waiting for Approval Card */}
        <div className="p-4 border-t border-border/60 bg-muted/20">
          <div className="bg-card border border-border/80 rounded-2xl p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Users className="size-4 text-muted-foreground" />
              <div>
                <p className="text-xs font-semibold text-foreground">Waiting for approval</p>
                <p className="text-[11px] text-muted-foreground">
                  {pendingMembers.length} {pendingMembers.length === 1 ? "User" : "Users"}
                </p>
              </div>
            </div>
            <div className="flex items-center -space-x-2">
              {(pendingMembers.length > 0 ? pendingMembers : members).slice(0, 5).map((u) => (
                <Avatar key={u.id} className="size-7 border-2 border-card">
                  {u.avatarUrl && <AvatarImage src={u.avatarUrl} alt={u.name} />}
                  <AvatarFallback className="text-[9px] font-semibold bg-primary/15 text-primary">
                    {getInitials(u.name)}
                  </AvatarFallback>
                </Avatar>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
