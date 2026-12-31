"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Mail,
  UserPlus,
  KeyRound,
  CheckCircle2,
  Ban,
  ArrowUpRight,
  RefreshCw,
  AlertTriangle,
  Copy,
  X,
} from "lucide-react";

const STRONG_PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,128}$/;

interface WorkspaceRoleOption {
  id: string;
  name: string;
}

interface WorkspaceUserRow {
  id: string;
  fullName: string;
  email: string;
  loginStatus?: "enabled" | "disabled";
  assignedRole?: { id: string; name: string } | null;
  legacyRoles?: string[];
  createdAt?: string;
}

export default function TenantUserInvitesTab() {
  const queryClient = useQueryClient();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [tempPassword, setTempPassword] = useState("");
  const [roleId, setRoleId] = useState("__default__");
  const [createEmployeeProfile, setCreateEmployeeProfile] = useState(true);
  const [resettingUserId, setResettingUserId] = useState<string | null>(null);
  const [lastResetCredentials, setLastResetCredentials] = useState<{
    email: string;
    temporaryPassword: string;
  } | null>(null);

  const {
    data: users = [],
    isLoading,
    isError: isUsersError,
    error: usersError,
    isFetching: isUsersFetching,
    refetch,
  } = useQuery<WorkspaceUserRow[]>({
    queryKey: ["tenant-workspace-users"],
    queryFn: async () => {
      const res: any = await api.get("/workspace/users");
      const raw = res?.users || res?.data?.users || res?.data || res;
      return Array.isArray(raw) ? raw : [];
    },
  });

  const { data: roles = [] } = useQuery<WorkspaceRoleOption[]>({
    queryKey: ["workspace-roles-list"],
    queryFn: async () => {
      const res: any = await api.get("/workspace/roles");
      const raw = res?.data || res;
      return Array.isArray(raw) ? raw : [];
    },
  });

  const inviteMutation = useMutation({
    mutationFn: async () => {
      const cleanName = fullName.trim();
      const cleanEmail = email.trim().toLowerCase();
      const cleanPass = tempPassword.trim();
      if (!cleanName) throw new Error("Full name is required.");
      if (!cleanEmail || !cleanEmail.includes("@")) throw new Error("A valid work email is required.");
      if (!STRONG_PASSWORD_REGEX.test(cleanPass)) {
        throw new Error(
          "Temporary password must be at least 8 characters and include uppercase, lowercase, a number, and a symbol."
        );
      }
      return api.post("/workspace/users", {
        fullName: cleanName,
        email: cleanEmail,
        phone: phone.trim() || undefined,
        password: cleanPass,
        roleId: roleId !== "__default__" ? roleId : undefined,
        loginStatus: "enabled",
        createEmployeeProfile,
      });
    },
    onSuccess: () => {
      toast.success(`Invitation & workspace access provisioned for ${fullName.trim()}.`);
      setFullName("");
      setEmail("");
      setPhone("");
      setTempPassword("");
      setRoleId("__default__");
      queryClient.invalidateQueries({ queryKey: ["tenant-workspace-users"] });
      queryClient.invalidateQueries({ queryKey: ["workspace-users-list"] });
      queryClient.invalidateQueries({ queryKey: ["workspace-rbac-users"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to invite user.");
    },
  });

  const handleResetPassword = async (user: WorkspaceUserRow) => {
    setResettingUserId(user.id);
    try {
      const randomPass = `Tmp#${Math.random().toString(36).slice(2, 6).toUpperCase()}a9!${Math.floor(10 + Math.random() * 89)}`;
      const res: any = await api.post(`/workspace/users/${user.id}/reset-password`, {
        newPassword: randomPass,
      });
      const authoritativePassword =
        res?.temporaryPassword || res?.data?.temporaryPassword || null;
      if (authoritativePassword) {
        setLastResetCredentials({
          email: user.email,
          temporaryPassword: String(authoritativePassword),
        });
        toast.success(`Temporary login credentials updated for ${user.email}. Copy the password shown above.`);
      } else {
        toast.success(`Temporary login credentials refreshed for ${user.email}.`);
      }
      queryClient.invalidateQueries({ queryKey: ["tenant-workspace-users"] });
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.message || "Failed to reset user password.");
    } finally {
      setResettingUserId(null);
    }
  };

  const recentProvisioned = [...users]
    .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
    .slice(0, 12);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <Card className="lg:col-span-5 border border-border/80 rounded-xl bg-card shadow-xs">
        <CardHeader>
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-primary" />
            Invite &amp; Provision Workspace User
          </CardTitle>
          <CardDescription className="text-xs">
            Create login access with an assigned RBAC role and optionally sync an Employee profile in one step.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">Full Name *</Label>
            <Input
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g., Priya Sharma"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">Work Email *</Label>
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="priya.sharma@company.com"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Phone (optional)</Label>
              <Input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Assigned Role</Label>
              <Select value={roleId} onValueChange={setRoleId}>
                <SelectTrigger className="text-xs">
                  <SelectValue placeholder="Default Employee" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__default__">Default Employee Role</SelectItem>
                  {roles.map((r) => (
                    <SelectItem key={r.id} value={r.id}>
                      {r.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">Temporary Password (min 8 chars) *</Label>
            <Input
              type="password"
              value={tempPassword}
              onChange={(e) => setTempPassword(e.target.value)}
              placeholder="Enter secure temporary password"
            />
          </div>
          <div className="flex items-center justify-between rounded-lg border border-border/70 bg-muted/20 px-3 py-2.5">
            <div>
              <p className="text-xs font-semibold text-foreground">Create linked Employee profile</p>
              <p className="text-[11px] text-muted-foreground">
                Keeps HR directory and attendance rosters in sync automatically.
              </p>
            </div>
            <Switch checked={createEmployeeProfile} onCheckedChange={setCreateEmployeeProfile} />
          </div>
          <div className="flex items-center justify-between gap-2 pt-2">
            <Button asChild variant="outline" size="sm" className="min-h-11 text-xs">
              <Link href="/hr/employees">
                Employee Directory <ArrowUpRight className="h-3.5 w-3.5 ml-1" />
              </Link>
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={inviteMutation.isPending}
              onClick={() => inviteMutation.mutate()}
              className="min-h-11 gap-1.5 text-xs"
            >
              <Mail className="h-3.5 w-3.5" />
              {inviteMutation.isPending ? "Provisioning..." : "Send Invite & Create Access"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="lg:col-span-7 border border-border/80 rounded-xl bg-card shadow-xs">
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base font-semibold">Recent Provisioned Accounts</CardTitle>
            <CardDescription className="text-xs">
              Track active vs disabled logins and issue fresh credentials cleanly.
            </CardDescription>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isUsersFetching}
            className="min-h-11 gap-1.5 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isUsersFetching ? "animate-spin" : ""}`} /> Refresh
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          {lastResetCredentials && (
            <div
              role="status"
              className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 flex flex-wrap items-center justify-between gap-3 text-xs"
            >
              <div className="space-y-0.5 min-w-0">
                <p className="font-semibold text-foreground">
                  Temporary password generated for {lastResetCredentials.email}
                </p>
                <p className="font-mono text-sm font-bold text-emerald-700 dark:text-emerald-300 select-all">
                  {lastResetCredentials.temporaryPassword}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="min-h-11 text-xs gap-1.5"
                  onClick={() => {
                    navigator.clipboard?.writeText(lastResetCredentials.temporaryPassword);
                    toast.success("Temporary password copied to clipboard.");
                  }}
                >
                  <Copy className="h-3.5 w-3.5" /> Copy
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="min-h-11 min-w-11"
                  aria-label="Dismiss credential notice"
                  onClick={() => setLastResetCredentials(null)}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}

          {isUsersError ? (
            <div
              role="alert"
              className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 flex flex-wrap items-center justify-between gap-3 text-sm text-destructive"
            >
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span className="font-medium">
                  {(usersError as any)?.response?.data?.error ||
                    (usersError as any)?.message ||
                    "Failed to load provisioned workspace accounts."}
                </span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => refetch()}
                className="min-h-11 border-destructive/40 text-destructive hover:bg-destructive/10 text-xs gap-1.5"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Retry
              </Button>
            </div>
          ) : isLoading ? (
            <p className="text-xs text-muted-foreground py-8 text-center">Loading workspace accounts...</p>
          ) : recentProvisioned.length === 0 ? (
            <p className="text-xs text-muted-foreground py-8 text-center">No workspace users provisioned yet.</p>
          ) : (
            <div className="divide-y divide-border/70">
              {recentProvisioned.map((u) => {
                const disabled = u.loginStatus === "disabled";
                return (
                  <div key={u.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-xs font-semibold text-foreground truncate">{u.fullName}</p>
                        <Badge variant={disabled ? "destructive" : "success"} className="text-[10px]">
                          {disabled ? (
                            <span className="inline-flex items-center gap-1"><Ban className="h-2.5 w-2.5" /> Disabled</span>
                          ) : (
                            <span className="inline-flex items-center gap-1"><CheckCircle2 className="h-2.5 w-2.5" /> Active</span>
                          )}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-muted-foreground truncate">
                        {u.email} · Role: {u.assignedRole?.name || u.legacyRoles?.[0] || "Employee"}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={resettingUserId === u.id}
                      onClick={() => handleResetPassword(u)}
                      className="min-h-11 text-xs gap-1.5"
                    >
                      <KeyRound className="h-3 w-3" />
                      {resettingUserId === u.id ? "Resetting..." : "Reset Credentials"}
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
