"use client";

import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { SESSION_USER_QUERY_KEY } from "@/lib/session";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  ShieldCheck,
  Plus,
  Sparkles,
  Copy,
  Pencil,
  Trash2,
  ArrowLeft,
  Save,
  ChevronDown,
  ChevronUp,
  Search,
  SlidersHorizontal,
  Users,
  RefreshCw,
} from "lucide-react";

interface WorkspaceRoleItem {
  id: string;
  name: string;
  label?: string;
  description?: string | null;
  isActive: boolean;
  isSystem: boolean;
  templateKey?: string | null;
  permissionScopes?: Record<string, string>;
  usersCount: number;
  permissionsCount: number;
  permissionCodes: string[];
}

interface PermissionCatalogItem {
  id: string;
  code: string;
  module: string;
  resource: string;
  action: string;
  name: string;
  description?: string | null;
}

interface RoleTemplateOption {
  key: string;
  name: string;
  description: string;
  defaultScope: string;
  permissionPrefixes: string[];
  recommendedPermissions: string[];
}

type ModuleAccessTier = "none" | "view" | "manage" | "custom";

const MODULE_ORDER = [
  "General",
  "HRM",
  "Payroll",
  "Recruitment",
  "Assets",
  "Projects",
  "CRM",
  "POS",
  "Inventory",
  "Procurement",
  "Accounting",
  "Finance",
  "Promotions",
  "Support",
];

const CURATED_FALLBACK_TEMPLATES: RoleTemplateOption[] = [
  {
    key: "workspace_admin",
    name: "Workspace Admin",
    description: "Full administrative access across workspace settings, billing, security, and all modules.",
    defaultScope: "tenant",
    permissionPrefixes: ["tenant.", "hrm.", "payroll.", "recruitment.", "assets.", "crm.", "finance."],
    recommendedPermissions: [],
  },
  {
    key: "hr_manager",
    name: "HR Manager",
    description: "Manage employees, attendance, leave, recruitment, onboarding, performance, and exits.",
    defaultScope: "tenant",
    permissionPrefixes: ["hrm.", "recruitment.", "assets."],
    recommendedPermissions: [],
  },
  {
    key: "payroll_specialist",
    name: "Payroll Specialist",
    description: "Run payroll cycles, statutory filings, payslips, tax declarations, and compensation.",
    defaultScope: "tenant",
    permissionPrefixes: ["hrm.payroll", "hrm.payslip", "hrm.set-salary", "payroll."],
    recommendedPermissions: [],
  },
  {
    key: "department_head",
    name: "Department Manager",
    description: "View team directory, approve leave/attendance requests, and review team goals.",
    defaultScope: "department",
    permissionPrefixes: ["hrm.dashboard.view", "hrm.employees.view", "hrm.attendance.view", "hrm.leave"],
    recommendedPermissions: [],
  },
  {
    key: "auditor_readonly",
    name: "Read-Only Auditor",
    description: "View-only visibility across HR, payroll reports, and workspace audit logs.",
    defaultScope: "tenant",
    permissionPrefixes: [],
    recommendedPermissions: [],
  },
];

function normalizeModuleLabel(rawModule: string): string {
  const m = String(rawModule || "General").trim();
  const lower = m.toLowerCase();
  if (lower === "hrm" || lower === "hr" || lower === "hrms") return "HRM";
  if (lower === "crm") return "CRM";
  if (lower === "pos") return "POS";
  if (lower === "project" || lower === "projects") return "Projects";
  if (["core", "system", "workspace", "general", "platform"].includes(lower)) return "General";
  return m.charAt(0).toUpperCase() + m.slice(1);
}

function isViewPermission(p: PermissionCatalogItem): boolean {
  const act = String(p.action || "").toLowerCase();
  const code = String(p.code || "").toLowerCase();
  return (
    act === "view" ||
    act === "view_all" ||
    act === "read" ||
    act === "list" ||
    code.endsWith(".view") ||
    code.endsWith(".read")
  );
}

function formatResourceHeading(resource: string): string {
  return String(resource || "General")
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function RolesSimplifiedTab() {
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [editorMode, setEditorMode] = useState<"closed" | "create" | "edit">("closed");
  const [editingRoleId, setEditingRoleId] = useState<string | null>(null);
  const [roleName, setRoleName] = useState("");
  const [roleLabel, setRoleLabel] = useState("");
  const [roleIsActive, setRoleIsActive] = useState(true);
  const [roleTemplateKey, setRoleTemplateKey] = useState("");
  const [roleScopes, setRoleScopes] = useState<Record<string, string>>({});
  const [selectedCodes, setSelectedCodes] = useState<Set<string>>(new Set());
  const [deleteTarget, setDeleteTarget] = useState<WorkspaceRoleItem | null>(null);

  // M-P2-07: Default to simplified None / View / Manage matrix; granular 631+ checkboxes collapsed behind toggle!
  const [showAdvancedGranular, setShowAdvancedGranular] = useState(false);
  const [advancedModuleTab, setAdvancedModuleTab] = useState("HRM");
  const [advancedSearch, setAdvancedSearch] = useState("");

  const { data: roles = [], isLoading: rolesLoading } = useQuery<WorkspaceRoleItem[]>({
    queryKey: ["workspace-roles-list"],
    queryFn: async () => {
      const res: any = await api.get("/workspace/roles");
      return Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
    },
  });

  const { data: permCatalogData } = useQuery<{
    permissions: PermissionCatalogItem[];
    hrDefaultPermissionCodes: string[];
  }>({
    queryKey: ["workspace-permissions-catalog"],
    queryFn: async () => {
      const res: any = await api.get("/workspace/permissions");
      const raw = res?.data || res || {};
      return {
        permissions: Array.isArray(raw.permissions) ? raw.permissions : [],
        hrDefaultPermissionCodes: Array.isArray(raw.hrDefaultPermissionCodes)
          ? raw.hrDefaultPermissionCodes
          : [],
      };
    },
    staleTime: 60_000,
  });

  const { data: templatesData } = useQuery<{ templates: RoleTemplateOption[] }>({
    queryKey: ["workspace-role-templates"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/workspace/roles/templates");
        return res?.data || res || { templates: [] };
      } catch {
        return { templates: [] };
      }
    },
    staleTime: 60_000,
  });

  const permissions = permCatalogData?.permissions || [];
  const hrDefaultCodes = permCatalogData?.hrDefaultPermissionCodes || [];
  const roleTemplates: RoleTemplateOption[] =
    templatesData?.templates && templatesData.templates.length > 0
      ? templatesData.templates
      : CURATED_FALLBACK_TEMPLATES;

  const permissionsByModule = useMemo(() => {
    const map = new Map<string, PermissionCatalogItem[]>();
    for (const perm of permissions) {
      const mod = normalizeModuleLabel(perm.module);
      if (!map.has(mod)) map.set(mod, []);
      map.get(mod)!.push(perm);
    }
    return map;
  }, [permissions]);

  const orderedModules = useMemo(() => {
    return Array.from(permissionsByModule.keys()).sort((a, b) => {
      const ia = MODULE_ORDER.indexOf(a);
      const ib = MODULE_ORDER.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    });
  }, [permissionsByModule]);

  const getModuleTier = (mod: string): ModuleAccessTier => {
    const items = permissionsByModule.get(mod) || [];
    if (items.length === 0) return "none";
    const selectedCount = items.filter((p) => selectedCodes.has(p.code)).length;
    if (selectedCount === 0) return "none";
    if (selectedCount === items.length) return "manage";
    const viewItems = items.filter(isViewPermission);
    const nonViewSelected = items.some((p) => !isViewPermission(p) && selectedCodes.has(p.code));
    if (viewItems.length > 0 && !nonViewSelected && selectedCount === viewItems.length) {
      return "view";
    }
    return "custom";
  };

  const setModuleTier = (mod: string, tier: "none" | "view" | "manage") => {
    const items = permissionsByModule.get(mod) || [];
    setSelectedCodes((prev) => {
      const next = new Set(prev);
      for (const p of items) next.delete(p.code);
      if (tier === "view") {
        for (const p of items) {
          if (isViewPermission(p)) next.add(p.code);
        }
      } else if (tier === "manage") {
        for (const p of items) next.add(p.code);
      }
      return next;
    });
  };

  const applyTemplatePreset = (templateKey: string, autoOpenCreate = false) => {
    const tpl = roleTemplates.find((t) => t.key === templateKey);
    if (!tpl) return;
    if (autoOpenCreate) {
      setEditorMode("create");
      setEditingRoleId(null);
      setRoleName(tpl.name);
      setRoleLabel(tpl.description);
      setRoleIsActive(true);
      setShowAdvancedGranular(false);
    } else {
      if (!roleName.trim()) setRoleName(tpl.name);
      if (!roleLabel.trim()) setRoleLabel(tpl.description);
    }
    setRoleTemplateKey(tpl.key);

    let matchedCodes: string[] = [];
    if (tpl.key === "auditor_readonly") {
      matchedCodes = permissions.filter(isViewPermission).map((p) => p.code);
    } else {
      matchedCodes = permissions
        .filter(
          (p) =>
            (tpl.recommendedPermissions || []).includes(p.code) ||
            (tpl.permissionPrefixes || []).some((pref) => p.code.startsWith(pref))
        )
        .map((p) => p.code);
    }

    setSelectedCodes(new Set(matchedCodes));
    const nextScopes: Record<string, string> = {};
    for (const c of matchedCodes) nextScopes[c] = tpl.defaultScope || "tenant";
    setRoleScopes(nextScopes);
    toast.success(`Applied "${tpl.name}" template (${matchedCodes.length} permissions configured).`);
  };

  const openCreateRole = () => {
    setEditorMode("create");
    setEditingRoleId(null);
    setRoleName("");
    setRoleLabel("");
    setRoleIsActive(true);
    setRoleTemplateKey("");
    setRoleScopes({});
    setSelectedCodes(new Set());
    setShowAdvancedGranular(false);
    setAdvancedSearch("");
  };

  const openEditRole = (role: WorkspaceRoleItem) => {
    setEditorMode("edit");
    setEditingRoleId(role.id);
    setRoleName(role.name);
    setRoleLabel(role.description || role.label || role.name);
    setRoleIsActive(role.isActive !== false);
    setRoleTemplateKey(role.templateKey || "");
    setRoleScopes(role.permissionScopes || {});
    setSelectedCodes(new Set(role.permissionCodes || []));
    setShowAdvancedGranular(false);
    setAdvancedSearch("");
  };

  const saveRoleMutation = useMutation({
    mutationFn: async () => {
      const cleanName = roleName.trim();
      const cleanLabel = roleLabel.trim() || cleanName;
      if (!cleanName) throw new Error("Role Name is required.");
      const payload = {
        name: cleanName,
        description: cleanLabel,
        permissionCodes: Array.from(selectedCodes),
        permissionScopes: roleScopes,
        templateKey: roleTemplateKey || undefined,
        isActive: roleIsActive,
      };
      if (editorMode === "edit" && editingRoleId) {
        return api.put(`/workspace/roles/${editingRoleId}`, payload);
      }
      return api.post("/workspace/roles", payload);
    },
    onSuccess: () => {
      toast.success(editorMode === "edit" ? "Role permissions updated." : "Role created successfully.");
      queryClient.invalidateQueries({ queryKey: ["workspace-roles-list"] });
      queryClient.invalidateQueries({ queryKey: ["workspace-rbac-users"] });
      queryClient.invalidateQueries({ queryKey: SESSION_USER_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ["workspace-bootstrap"] });
      setEditorMode("closed");
      setEditingRoleId(null);
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to save role.");
    },
  });

  const duplicateRoleMutation = useMutation({
    mutationFn: (roleId: string) => api.post(`/workspace/roles/${roleId}/duplicate`, {}),
    onSuccess: (res: any) => {
      toast.success(res?.message || "Role cloned successfully.");
      queryClient.invalidateQueries({ queryKey: ["workspace-roles-list"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to clone role."),
  });

  const deleteRoleMutation = useMutation({
    mutationFn: (roleId: string) => api.delete(`/workspace/roles/${roleId}`),
    onSuccess: () => {
      toast.success("Role deleted.");
      queryClient.invalidateQueries({ queryKey: ["workspace-roles-list"] });
      setDeleteTarget(null);
    },
    onError: (err: any) => toast.error(err?.message || "Failed to delete role."),
  });

  const syncHrDefaultsMutation = useMutation({
    mutationFn: () => api.post("/workspace/roles/sync-hr-defaults", {}),
    onSuccess: (res: any) => {
      toast.success(res?.message || "HR default permissions synced.");
      queryClient.invalidateQueries({ queryKey: ["workspace-roles-list"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to sync HR defaults."),
  });

  const syncRetailRolesMutation = useMutation({
    mutationFn: () => api.post("/workspace/roles/sync-retail-defaults", {}),
    onSuccess: (res: any) => {
      toast.success(res?.message || "Retail roles synced.");
      queryClient.invalidateQueries({ queryKey: ["workspace-roles-list"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to sync retail roles."),
  });

  const filteredRoles = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return roles;
    return roles.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        String(r.description || r.label || "").toLowerCase().includes(q)
    );
  }, [roles, search]);

  // =========================================================================
  // ROLE EDITOR VIEW: Role Templates + None/View/Manage Matrix + Collapsible Granular
  // =========================================================================
  if (editorMode !== "closed") {
    const activeMod = orderedModules.includes(advancedModuleTab)
      ? advancedModuleTab
      : orderedModules[0] || "HRM";
    const activeModPerms = permissionsByModule.get(activeMod) || [];
    const q = advancedSearch.trim().toLowerCase();
    const groupedResources = new Map<string, PermissionCatalogItem[]>();
    for (const p of activeModPerms) {
      if (
        q &&
        !p.name.toLowerCase().includes(q) &&
        !p.code.toLowerCase().includes(q) &&
        !p.resource.toLowerCase().includes(q)
      ) {
        continue;
      }
      const key = p.resource || "general";
      if (!groupedResources.has(key)) groupedResources.set(key, []);
      groupedResources.get(key)!.push(p);
    }

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-foreground">
              {editorMode === "create" ? "Create Role with Quick Matrix" : `Edit Role: ${roleName}`}
            </h2>
            <p className="text-xs text-muted-foreground">
              Start from a Role Template or assign None / View / Manage per module. Expand granular permissions only when needed.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setSelectedCodes((prev) => {
                  const next = new Set(prev);
                  hrDefaultCodes.forEach((c) => next.add(c));
                  return next;
                });
                toast.success(`Applied ${hrDefaultCodes.length} HRM default permissions.`);
              }}
              className="text-xs gap-1.5"
            >
              <Sparkles className="h-3.5 w-3.5 text-primary" /> HR Defaults
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setEditorMode("closed")}
              className="text-xs gap-1.5"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Roles
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={saveRoleMutation.isPending}
              onClick={() => saveRoleMutation.mutate()}
              className="text-xs gap-1.5"
            >
              <Save className="h-3.5 w-3.5" />
              {saveRoleMutation.isPending
                ? "Saving..."
                : editorMode === "create"
                  ? "Create Role"
                  : "Save Role"}
            </Button>
          </div>
        </div>

        {/* Role Identity + Quick Template Selector */}
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-5 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Role Name *</Label>
                <Input
                  value={roleName}
                  onChange={(e) => setRoleName(e.target.value)}
                  placeholder="e.g., Payroll Manager"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Description *</Label>
                <Input
                  value={roleLabel}
                  onChange={(e) => setRoleLabel(e.target.value)}
                  placeholder="Short role purpose"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Apply Role Template</Label>
                <Select value={roleTemplateKey} onValueChange={(v) => applyTemplatePreset(v, false)}>
                  <SelectTrigger className="text-xs">
                    <SelectValue placeholder="Choose a preset template..." />
                  </SelectTrigger>
                  <SelectContent>
                    {roleTemplates.map((tpl) => (
                      <SelectItem key={tpl.key} value={tpl.key}>
                        {tpl.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center justify-between rounded-lg border border-border/70 px-3 h-10">
                <Label className="text-xs font-semibold cursor-pointer">Role Active</Label>
                <Switch checked={roleIsActive} onCheckedChange={setRoleIsActive} />
              </div>
            </div>

            {/* 1-Click Role Template Chips */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mr-1">
                Quick Presets:
              </span>
              {roleTemplates.slice(0, 6).map((tpl) => (
                <Button
                  key={tpl.key}
                  type="button"
                  variant={roleTemplateKey === tpl.key ? "default" : "outline"}
                  size="sm"
                  onClick={() => applyTemplatePreset(tpl.key, false)}
                  className="h-7 text-[11px] rounded-full px-3"
                >
                  <Sparkles className="h-3 w-3 mr-1" />
                  {tpl.name}
                </Button>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Module-Level Quick Matrix: None / View / Manage (M-P2-07) */}
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-primary" />
                  Module-Level Access Matrix (None / View / Manage)
                </CardTitle>
                <CardDescription className="text-xs mt-0.5">
                  Configure access per module in one click instead of toggling hundreds of individual checkboxes.
                </CardDescription>
              </div>
              <Badge variant="soft" className="text-xs">
                {selectedCodes.size} / {permissions.length} permissions enabled
              </Badge>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {orderedModules.map((mod) => {
                const modItems = permissionsByModule.get(mod) || [];
                const selectedInMod = modItems.filter((p) => selectedCodes.has(p.code)).length;
                const tier = getModuleTier(mod);
                return (
                  <div
                    key={mod}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/75 bg-muted/15 px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-foreground">{mod}</span>
                        {tier === "custom" && (
                          <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                            Custom ({selectedInMod}/{modItems.length})
                          </Badge>
                        )}
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        {selectedInMod} of {modItems.length} actions enabled
                      </p>
                    </div>
                    <div
                      role="group"
                      aria-label={`${mod} access level`}
                      className="inline-flex items-center rounded-lg border border-border/80 bg-background p-0.5"
                    >
                      {(["none", "view", "manage"] as const).map((level) => {
                        const active = tier === level;
                        return (
                          <button
                            key={level}
                            type="button"
                            onClick={() => setModuleTier(mod, level)}
                            className={cn(
                              "px-2.5 py-1 rounded-md text-[11px] font-semibold capitalize transition-colors cursor-pointer",
                              active
                                ? level === "manage"
                                  ? "bg-primary text-primary-foreground shadow-xs"
                                  : level === "view"
                                    ? "bg-sky-600 text-white shadow-xs"
                                    : "bg-muted text-foreground shadow-xs"
                                : "text-muted-foreground hover:text-foreground"
                            )}
                          >
                            {level}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* Expandable Advanced Granular Permissions Toggle (collapsed by default!) */}
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex items-center gap-2.5">
              <SlidersHorizontal className="h-4 w-4 text-primary" />
              <div>
                <p className="text-xs font-bold text-foreground">
                  Advanced Granular Permissions ({permissions.length} fine-grained actions)
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Expand only if you need per-resource or per-action overrides beyond the module matrix.
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowAdvancedGranular((v) => !v)}
              className="text-xs gap-1.5"
            >
              {showAdvancedGranular ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5" /> Hide Granular Matrix
                </>
              ) : (
                <>
                  <ChevronDown className="h-3.5 w-3.5" /> Expand Advanced Permissions
                </>
              )}
            </Button>
          </div>

          {showAdvancedGranular && (
            <CardContent className="border-t border-border/70 pt-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative w-full sm:w-72">
                  <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={advancedSearch}
                    onChange={(e) => setAdvancedSearch(e.target.value)}
                    placeholder="Filter granular permission code or name..."
                    className="pl-8 text-xs"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1.5 overflow-x-auto">
                  {orderedModules.map((mod) => {
                    const count = (permissionsByModule.get(mod) || []).filter((p) =>
                      selectedCodes.has(p.code)
                    ).length;
                    const active = activeMod === mod;
                    return (
                      <button
                        key={mod}
                        type="button"
                        onClick={() => setAdvancedModuleTab(mod)}
                        className={cn(
                          "px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer",
                          active
                            ? "bg-primary/10 text-primary border border-primary/25"
                            : "text-muted-foreground hover:bg-muted/60"
                        )}
                      >
                        {mod} ({count})
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-3">
                {Array.from(groupedResources.entries()).map(([resKey, items]) => {
                  const allChecked = items.every((i) => selectedCodes.has(i.code));
                  const someChecked = items.some((i) => selectedCodes.has(i.code)) && !allChecked;
                  return (
                    <div
                      key={`${activeMod}-${resKey}`}
                      className="rounded-xl border border-border/70 bg-muted/10 p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                          <Checkbox
                            checked={allChecked ? true : someChecked ? "indeterminate" : false}
                            onCheckedChange={() => {
                              setSelectedCodes((prev) => {
                                const next = new Set(prev);
                                for (const item of items) {
                                  if (allChecked) next.delete(item.code);
                                  else next.add(item.code);
                                }
                                return next;
                              });
                            }}
                          />
                          <span className="text-xs font-bold text-foreground">
                            {formatResourceHeading(resKey)}
                          </span>
                        </label>
                        <span className="text-[11px] text-muted-foreground">
                          {items.filter((i) => selectedCodes.has(i.code)).length}/{items.length}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 pl-6">
                        {items.map((perm) => (
                          <label
                            key={perm.code}
                            className="inline-flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground cursor-pointer select-none"
                          >
                            <Checkbox
                              checked={selectedCodes.has(perm.code)}
                              onCheckedChange={() => {
                                setSelectedCodes((prev) => {
                                  const next = new Set(prev);
                                  if (next.has(perm.code)) next.delete(perm.code);
                                  else next.add(perm.code);
                                  return next;
                                });
                              }}
                            />
                            <span className="truncate" title={perm.code}>
                              {perm.name}
                            </span>
                          </label>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          )}
        </Card>
      </div>
    );
  }

  // =========================================================================
  // ROLE DIRECTORY + QUICK TEMPLATES VIEW
  // =========================================================================
  return (
    <div className="space-y-5">
      {/* 1-Click Role Templates Strip */}
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-sm font-bold flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary" />
                Role Templates (1-Click Quick Start)
              </CardTitle>
              <CardDescription className="text-xs mt-0.5">
                Launch a pre-configured role with balanced module permissions and customize via the None / View / Manage matrix.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={syncHrDefaultsMutation.isPending}
                onClick={() => syncHrDefaultsMutation.mutate()}
                className="text-xs gap-1.5"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncHrDefaultsMutation.isPending ? "animate-spin" : ""}`} />
                Sync HR Defaults
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={syncRetailRolesMutation.isPending}
                onClick={() => syncRetailRolesMutation.mutate()}
                className="text-xs gap-1.5"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncRetailRolesMutation.isPending ? "animate-spin" : ""}`} />
                Sync Retail Roles
              </Button>
              <Button type="button" size="sm" onClick={openCreateRole} className="text-xs gap-1.5">
                <Plus className="h-3.5 w-3.5" /> New Custom Role
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {roleTemplates.slice(0, 5).map((tpl) => (
              <button
                key={tpl.key}
                type="button"
                onClick={() => applyTemplatePreset(tpl.key, true)}
                className="text-left rounded-xl border border-border/75 bg-muted/15 hover:border-primary/50 hover:bg-primary/5 p-3 transition-colors cursor-pointer space-y-1"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold text-foreground truncate">{tpl.name}</span>
                  <Plus className="h-3.5 w-3.5 text-primary shrink-0" />
                </div>
                <p className="text-[11px] text-muted-foreground line-clamp-2">{tpl.description}</p>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Search & Existing Workspace Roles */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search workspace roles..."
            className="pl-8 text-xs"
          />
        </div>
        <span className="text-xs text-muted-foreground">
          {filteredRoles.length} workspace role{filteredRoles.length === 1 ? "" : "s"}
        </span>
      </div>

      {rolesLoading ? (
        <div className="rounded-xl border border-border/70 bg-card p-10 text-center text-xs text-muted-foreground">
          Loading workspace roles...
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredRoles.map((role) => (
            <Card key={role.id} className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-bold text-foreground truncate">{role.name}</h3>
                      {role.isSystem && (
                        <Badge variant="soft" className="text-[10px]">System</Badge>
                      )}
                      {!role.isActive && (
                        <Badge variant="destructive" className="text-[10px]">Inactive</Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
                      {role.description || role.label || "Custom workspace RBAC role"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] text-muted-foreground border-t border-border/60 pt-2.5">
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3.5 w-3.5 text-primary" /> {role.usersCount} user{role.usersCount === 1 ? "" : "s"}
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium text-foreground">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" /> {role.permissionsCount} permissions
                  </span>
                </div>

                <div className="flex items-center gap-1.5 pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => openEditRole(role)}
                    className="flex-1 text-xs gap-1"
                  >
                    <Pencil className="h-3 w-3" /> Edit Matrix
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => duplicateRoleMutation.mutate(role.id)}
                    title="Clone role"
                    className="text-xs px-2.5"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </Button>
                  {!role.isSystem && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setDeleteTarget(role)}
                      title="Delete role"
                      className="text-xs text-rose-600 hover:text-rose-700 px-2.5"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete role &ldquo;{deleteTarget?.name}&rdquo;?</AlertDialogTitle>
            <AlertDialogDescription>
              Users currently assigned to this role will lose its permissions immediately. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteTarget && deleteRoleMutation.mutate(deleteTarget.id)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete Role
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
