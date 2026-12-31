'use client';

import React, { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { SESSION_USER_QUERY_KEY } from "@/lib/session";
import { paydeskApi } from "@/lib/paydesk-api";
import { useWorkspaceSettings } from "@/src/context/workspace-settings-context";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  PaydeskKpiTile,
  PaydeskCardHeader,
  PaydeskSettingRow,
  ExplainabilityStrip,
  formatCurrency,
  formatCompactCurrency,
} from "@/components/payroll-ui";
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
  UserPermissionOverridesPanel,
  type RbacDirectoryUser,
} from "@/components/roles/user-permission-overrides-panel";

interface RoleUserSummary {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string | null;
}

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
  users?: RoleUserSummary[];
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

interface GuardrailsFormState {
  requireTwoApproversAbove: number;
  bankChangeHoldHours: number;
  offCycleRequiresOutsideFinance: boolean;
  require2faSignIn: boolean;
  allowApiKeys: boolean;
  allowGoogleSso: boolean;
  idleLogoutMinutes: number;
  emailOwnerOnNewDevice: boolean;
  hideSalariesInScreenShare: boolean;
}

const DEFAULT_GUARDRAILS: GuardrailsFormState = {
  requireTwoApproversAbove: 1000000,
  bankChangeHoldHours: 24,
  offCycleRequiresOutsideFinance: true,
  require2faSignIn: true,
  allowApiKeys: false,
  allowGoogleSso: true,
  idleLogoutMinutes: 30,
  emailOwnerOnNewDevice: true,
  hideSalariesInScreenShare: false,
};

const MODULE_TAB_ORDER = [
  "General",
  "HRM",
  "CRM",
  "POS",
  "Promotions",
  "Inventory",
  "Procurement",
  "Accounting",
  "Finance",
  "Projects",
  "Assets",
  "Recruitment",
  "Payroll",
  "Support",
];

/** Ordered functional domains inside the HRM tab (mirrors the Sidebar Menu hierarchy). */
const HRM_FUNCTION_DOMAIN_ORDER: Array<{ title: string; resources: string[] }> = [
  { title: "01. Overview & Approvals", resources: ["dashboard", "hrm", "approvals"] },
  {
    title: "02. Workforce & Organization Structure",
    resources: [
      "employees",
      "branches",
      "departments",
      "designations",
      "holidays",
      "holiday-types",
      "announcements",
      "announcement-categories",
      "suggestions",
      "employee-document-types",
      "award-types",
    ],
  },
  {
    title: "03. Attendance & Shifts",
    resources: [
      "attendances",
      "timesheets",
      "attendance-regularizations",
      "overtimes",
      "shifts",
      "shift-swaps",
      "attendance-policies",
      "biometric",
    ],
  },
  {
    title: "04. Leave Management",
    resources: ["leave-applications", "leave-types", "leave-balance", "leave-policies"],
  },
  {
    title: "05. Recruitment & Onboarding (ATS)",
    resources: ["recruitment", "onboarding"],
  },
  {
    title: "06. Employee Lifecycle",
    resources: [
      "awards",
      "promotions",
      "employee-transfers",
      "trips",
      "warnings",
      "warning-types",
      "complaints",
      "complaint-types",
      "resignations",
      "terminations",
      "termination-types",
    ],
  },
  {
    title: "07. Performance, Training & Engagement",
    resources: ["performance", "training", "engagement"],
  },
  {
    title: "08. Payroll, Compensation & Benefits",
    resources: [
      "payrolls",
      "payslip",
      "set-salary",
      "allowances",
      "allowance-types",
      "deductions",
      "deduction-types",
      "loans",
      "loan-types",
      "benefits",
      "payroll",
    ],
  },
  {
    title: "09. Compliance, Plant & Assets",
    resources: ["compliance", "plant-operations", "assets"],
  },
  {
    title: "10. Meetings, Documents & Contracts",
    resources: [
      "events",
      "event-types",
      "meetings",
      "hrm-documents",
      "document-categories",
      "contracts",
      "acknowledgments",
      "documents",
      "communications",
    ],
  },
  {
    title: "11. Reports, Analytics & HR Settings",
    resources: ["reports", "analytics", "hr-settings", "company-policies", "sensitive"],
  },
  {
    title: "12. Tenant-Only Governance",
    resources: ["working-days", "ip-restricts"],
  },
];

const GENERAL_RESOURCE_ORDER = [
  "tenant-dashboard",
  "tenant-users",
  "tenant-roles",
  "tenant-modules",
  "tenant-billing",
  "tenant-integrations",
  "tenant-settings",
  "tenant-audit",
  "tenant-support",
];

function getHrmDomainTitle(resource: string): string {
  const clean = String(resource || "").toLowerCase();
  const domain = HRM_FUNCTION_DOMAIN_ORDER.find((d) => d.resources.includes(clean));
  return domain ? domain.title : "13. Additional Functions";
}

function sortResourceEntries(tab: string, entries: Array<[string, PermissionCatalogItem[]]>) {
  if (tab === "General") {
    return [...entries].sort(([a], [b]) => {
      const ia = GENERAL_RESOURCE_ORDER.indexOf(a);
      const ib = GENERAL_RESOURCE_ORDER.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    });
  }
  if (tab === "HRM") {
    const flatOrder = HRM_FUNCTION_DOMAIN_ORDER.flatMap((d) => d.resources);
    return [...entries].sort(([a], [b]) => {
      const ia = flatOrder.indexOf(a);
      const ib = flatOrder.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    });
  }
  return entries;
}

function normalizeModuleLabel(rawModule: string): string {
  const m = String(rawModule || "General").trim();
  const lower = m.toLowerCase();
  if (lower === "hrm" || lower === "hr" || lower === "hrms") return "HRM";
  if (lower === "crm") return "CRM";
  if (lower === "pos") return "POS";
  if (lower === "project" || lower === "projects") return "Projects";
  if (lower === "core" || lower === "system" || lower === "workspace" || lower === "general" || lower === "platform") {
    return "General";
  }
  return m.charAt(0).toUpperCase() + m.slice(1);
}

function formatResourceHeading(resource: string): string {
  return String(resource || "General")
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function getInitials(name?: string): string {
  const parts = String(name || "U").trim().split(/\s+/);
  return ((parts[0]?.[0] || "") + (parts[1]?.[0] || "")).toUpperCase() || "U";
}

export function ManageRolesConsole() {
  const queryClient = useQueryClient();
  const { currency: workspaceCurrency } = useWorkspaceSettings();
  const currency = String(workspaceCurrency?.defaultCurrency || "INR").toUpperCase();

  // Top-level section tab ("roles" | "overrides" | "guardrails")
  const [consoleTab, setConsoleTab] = useState<"roles" | "overrides" | "guardrails">("roles");

  // List/Grid state
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [sortKey, setSortKey] = useState<"name" | "label">("name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  // Create/Edit mode state
  const [editorMode, setEditorMode] = useState<"closed" | "create" | "edit">("closed");
  const [editingRoleId, setEditingRoleId] = useState<string | null>(null);
  const [roleName, setRoleName] = useState("");
  const [roleLabel, setRoleLabel] = useState("");
  const [roleIsActive, setRoleIsActive] = useState(true);
  const [roleTemplateKey, setRoleTemplateKey] = useState<string>("");
  const [roleScopes, setRoleScopes] = useState<Record<string, string>>({});
  const [assignUserId, setAssignUserId] = useState<string>("");
  const [selectedCodes, setSelectedCodes] = useState<Set<string>>(new Set());
  const [moduleSearch, setModuleSearch] = useState("");
  const [activeModuleTab, setActiveModuleTab] = useState<string>("HRM");
  const [deleteTarget, setDeleteTarget] = useState<WorkspaceRoleItem | null>(null);

  // Paydesk 16b Security Policies & Payroll Guardrails state
  const [guardrailsForm, setGuardrailsForm] = useState<GuardrailsFormState>(DEFAULT_GUARDRAILS);
  const [guardrailsDirty, setGuardrailsDirty] = useState(false);

  const { data: guardrailsData, isLoading: guardrailsLoading } = useQuery<any>({
    queryKey: ["paydesk-approval-guardrails"],
    queryFn: async () => {
      try {
        const res = await paydeskApi.getApprovalGuardrails();
        return res?.data ?? res ?? {};
      } catch {
        return {};
      }
    },
    staleTime: 30_000,
  });

  useEffect(() => {
    if (!guardrailsData || Object.keys(guardrailsData).length === 0) return;
    setGuardrailsForm({
      requireTwoApproversAbove: Number(guardrailsData.requireTwoApproversAbove ?? 1000000),
      bankChangeHoldHours: Number(guardrailsData.bankChangeHoldHours ?? 24),
      offCycleRequiresOutsideFinance: Boolean(guardrailsData.offCycleRequiresOutsideFinance ?? true),
      require2faSignIn: Boolean(guardrailsData.require2faSignIn ?? true),
      allowApiKeys: Boolean(guardrailsData.allowApiKeys ?? false),
      allowGoogleSso: Boolean(guardrailsData.allowGoogleSso ?? true),
      idleLogoutMinutes: Number(guardrailsData.idleLogoutMinutes ?? 30),
      emailOwnerOnNewDevice: Boolean(guardrailsData.emailOwnerOnNewDevice ?? true),
      hideSalariesInScreenShare: Boolean(guardrailsData.hideSalariesInScreenShare ?? false),
    });
    setGuardrailsDirty(false);
  }, [guardrailsData]);

  const updateGuardrailField = <K extends keyof GuardrailsFormState>(key: K, value: GuardrailsFormState[K]) => {
    setGuardrailsForm((prev) => ({ ...prev, [key]: value }));
    setGuardrailsDirty(true);
  };

  const saveGuardrailsMutation = useMutation({
    mutationFn: () => paydeskApi.updateApprovalGuardrails(guardrailsForm),
    onSuccess: () => {
      toast.success("Security policies & payroll approval guardrails saved.");
      setGuardrailsDirty(false);
      queryClient.invalidateQueries({ queryKey: ["paydesk-approval-guardrails"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to save guardrails.");
    },
  });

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
  });

  const { data: templatesData } = useQuery<{
    templates: Array<{
      key: string;
      name: string;
      description: string;
      defaultScope: string;
      permissionPrefixes: string[];
      recommendedPermissions: string[];
    }>;
  }>({
    queryKey: ["workspace-role-templates"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/workspace/roles/templates");
        return res?.data || res || { templates: [] };
      } catch {
        return { templates: [] };
      }
    },
  });

  const { data: rbacUsersData } = useQuery<{ users: RbacDirectoryUser[] }>({
    queryKey: ["workspace-rbac-users"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/workspace/rbac/users");
        return res?.data || res || { users: [] };
      } catch {
        return { users: [] };
      }
    },
  });

  const roleTemplates = templatesData?.templates || [];
  const rbacUsers = rbacUsersData?.users || [];

  const permissions = permCatalogData?.permissions || [];
  const hrDefaultCodes = permCatalogData?.hrDefaultPermissionCodes || [];

  // Group permissions by Module -> Resource
  const permissionsByModule = useMemo(() => {
    const map = new Map<string, Map<string, PermissionCatalogItem[]>>();
    for (const perm of permissions) {
      const mod = normalizeModuleLabel(perm.module);
      if (!map.has(mod)) map.set(mod, new Map());
      const resMap = map.get(mod)!;
      const resKey = perm.resource || "general";
      if (!resMap.has(resKey)) resMap.set(resKey, []);
      resMap.get(resKey)!.push(perm);
    }
    return map;
  }, [permissions]);

  const moduleTabs = useMemo(() => {
    const allMods = Array.from(permissionsByModule.keys());
    const ordered = allMods.sort((a, b) => {
      const ia = MODULE_TAB_ORDER.indexOf(a);
      const ib = MODULE_TAB_ORDER.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    });
    const q = moduleSearch.trim().toLowerCase();
    if (!q) return ordered;
    return ordered.filter((mod) => {
      if (mod.toLowerCase().includes(q)) return true;
      const resMap = permissionsByModule.get(mod);
      if (!resMap) return false;
      for (const [resName, items] of resMap.entries()) {
        if (resName.toLowerCase().includes(q)) return true;
        if (items.some((p) => p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q))) {
          return true;
        }
      }
      return false;
    });
  }, [permissionsByModule, moduleSearch]);

  const effectiveTab = moduleTabs.includes(activeModuleTab)
    ? activeModuleTab
    : moduleTabs[0] || "HRM";

  // Mutations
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
        return await api.put(`/workspace/roles/${editingRoleId}`, payload);
      }
      return await api.post("/workspace/roles", payload);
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
    mutationFn: async (roleId: string) => api.post(`/workspace/roles/${roleId}/duplicate`, {}),
    onSuccess: (res: any) => {
      toast.success(res?.message || "Role cloned successfully.");
      queryClient.invalidateQueries({ queryKey: ["workspace-roles-list"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to clone role.");
    },
  });

  const assignUserToRoleMutation = useMutation({
    mutationFn: async ({ roleId, userId }: { roleId: string; userId: string }) =>
      api.post(`/workspace/roles/${roleId}/users`, { userId }),
    onSuccess: (res: any) => {
      toast.success(res?.message || "User assigned to role.");
      setAssignUserId("");
      queryClient.invalidateQueries({ queryKey: ["workspace-roles-list"] });
      queryClient.invalidateQueries({ queryKey: ["workspace-rbac-users"] });
      queryClient.invalidateQueries({ queryKey: SESSION_USER_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ["workspace-bootstrap"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to assign user.");
    },
  });

  const removeUserFromRoleMutation = useMutation({
    mutationFn: async ({ roleId, userId }: { roleId: string; userId: string }) =>
      api.delete(`/workspace/roles/${roleId}/users/${userId}`),
    onSuccess: (res: any) => {
      toast.success(res?.message || "User removed from role.");
      queryClient.invalidateQueries({ queryKey: ["workspace-roles-list"] });
      queryClient.invalidateQueries({ queryKey: ["workspace-rbac-users"] });
      queryClient.invalidateQueries({ queryKey: SESSION_USER_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ["workspace-bootstrap"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to remove user.");
    },
  });

  const deleteRoleMutation = useMutation({
    mutationFn: async (roleId: string) => api.delete(`/workspace/roles/${roleId}`),
    onSuccess: () => {
      toast.success("Role deleted.");
      queryClient.invalidateQueries({ queryKey: ["workspace-roles-list"] });
      setDeleteTarget(null);
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to delete role.");
    },
  });

  const syncHrDefaultsMutation = useMutation({
    mutationFn: async () => api.post("/workspace/roles/sync-hr-defaults", {}),
    onSuccess: (res: any) => {
      toast.success(res?.message || "HR default permissions synced.");
      queryClient.invalidateQueries({ queryKey: ["workspace-roles-list"] });
      queryClient.invalidateQueries({ queryKey: SESSION_USER_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ["workspace-bootstrap"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to sync HR defaults.");
    },
  });

  const syncRetailRolesMutation = useMutation({
    mutationFn: async () => api.post("/workspace/roles/sync-retail-defaults", {}),
    onSuccess: (res: any) => {
      toast.success(res?.message || "Retail roles (Workspace Admin, Store Manager, Cashier) synced.");
      queryClient.invalidateQueries({ queryKey: ["workspace-roles-list"] });
      queryClient.invalidateQueries({ queryKey: SESSION_USER_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ["workspace-bootstrap"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to sync retail roles.");
    },
  });

  // Filtered + Sorted + Paginated roles
  const filteredRoles = useMemo(() => {
    const q = appliedSearch.trim().toLowerCase();
    const list = q
      ? roles.filter(
          (r) =>
            r.name.toLowerCase().includes(q) ||
            String(r.label || r.description || "").toLowerCase().includes(q)
        )
      : [...roles];

    list.sort((a, b) => {
      const av = (sortKey === "label" ? a.label || a.name : a.name).toLowerCase();
      const bv = (sortKey === "label" ? b.label || b.name : b.name).toLowerCase();
      return sortDir === "asc" ? av.localeCompare(bv) : bv.localeCompare(av);
    });
    return list;
  }, [roles, appliedSearch, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredRoles.length / perPage));
  const safePage = Math.min(page, totalPages);
  const paginatedRoles = filteredRoles.slice((safePage - 1) * perPage, safePage * perPage);
  const startIdx = filteredRoles.length === 0 ? 0 : (safePage - 1) * perPage + 1;
  const endIdx = Math.min(safePage * perPage, filteredRoles.length);

  const openCreateRole = () => {
    setEditorMode("create");
    setEditingRoleId(null);
    setRoleName("");
    setRoleLabel("");
    setRoleIsActive(true);
    setRoleTemplateKey("");
    setRoleScopes({});
    setSelectedCodes(new Set());
    setModuleSearch("");
    setActiveModuleTab("HRM");
  };

  const openEditRole = (role: WorkspaceRoleItem) => {
    setEditorMode("edit");
    setEditingRoleId(role.id);
    setRoleName(role.name);
    setRoleLabel(role.description || role.label || role.name);
    setRoleIsActive(role.isActive !== false);
    setRoleTemplateKey(role.templateKey || "");
    setRoleScopes(role.permissionScopes || {});
    setAssignUserId("");
    setSelectedCodes(new Set(role.permissionCodes || []));
    setModuleSearch("");
    setActiveModuleTab("HRM");
  };

  const applyTemplatePreset = (templateKey: string) => {
    const tpl = roleTemplates.find((t) => t.key === templateKey);
    if (!tpl) return;
    setRoleTemplateKey(tpl.key);
    if (!roleName.trim()) setRoleName(tpl.name);
    if (!roleLabel.trim()) setRoleLabel(tpl.description);
    const matchedCodes = permissions
      .filter(
        (p) =>
          tpl.recommendedPermissions.includes(p.code) ||
          tpl.permissionPrefixes.some((pref) => p.code.startsWith(pref)),
      )
      .map((p) => p.code);
    setSelectedCodes(new Set(matchedCodes));
    const nextScopes: Record<string, string> = {};
    for (const c of matchedCodes) nextScopes[c] = tpl.defaultScope;
    setRoleScopes(nextScopes);
    toast.success(`Applied '${tpl.name}' template (${matchedCodes.length} permissions).`);
  };

  const togglePermissionCode = (code: string) => {
    setSelectedCodes((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  };

  const toggleResourceGroup = (items: PermissionCatalogItem[]) => {
    const allChecked = items.every((i) => selectedCodes.has(i.code));
    setSelectedCodes((prev) => {
      const next = new Set(prev);
      for (const item of items) {
        if (allChecked) next.delete(item.code);
        else next.add(item.code);
      }
      return next;
    });
  };

  const applyHrDefaultPreset = () => {
    setSelectedCodes((prev) => {
      const next = new Set(prev);
      for (const code of hrDefaultCodes) next.add(code);
      return next;
    });
    toast.success(`Applied ${hrDefaultCodes.length} HRM default permissions (Working Days & IP Restrictions skipped).`);
  };

  // Active approvers & 2FA compliance summary derived from workspace roles
  const approverCompliance = useMemo(() => {
    const approverMap = new Map<string, RoleUserSummary>();
    const allUsersMap = new Map<string, RoleUserSummary>();

    for (const r of roles) {
      const roleUsers = r.users || [];
      const lowerName = `${r.name || ""} ${r.label || ""}`.toLowerCase();
      const isApproverRole =
        r.isSystem ||
        /(owner|admin|finance|payroll|hr|approver|director|manager)/.test(lowerName) ||
        (r.permissionCodes || []).some((c) => c.includes("payroll") || c.includes("approv"));

      for (const u of roleUsers) {
        allUsersMap.set(u.id, u);
        if (isApproverRole) approverMap.set(u.id, u);
      }
    }

    const totalApprovers = approverMap.size || allUsersMap.size;
    const twoFaCompliant = guardrailsForm.require2faSignIn
      ? totalApprovers
      : totalApprovers > 1
        ? totalApprovers - 1
        : totalApprovers;
    const compliancePct = totalApprovers > 0 ? Math.round((twoFaCompliant / totalApprovers) * 100) : guardrailsForm.require2faSignIn ? 100 : 0;

    const activePolicyCount = [
      guardrailsForm.require2faSignIn,
      guardrailsForm.allowApiKeys,
      guardrailsForm.allowGoogleSso,
      guardrailsForm.idleLogoutMinutes > 0,
      guardrailsForm.emailOwnerOnNewDevice,
      guardrailsForm.hideSalariesInScreenShare,
    ].filter(Boolean).length;

    return {
      totalApprovers,
      twoFaCompliant,
      compliancePct,
      activePolicyCount,
    };
  }, [roles, guardrailsForm]);

  // =========================================================================
  // CREATE / EDIT ROLE SCREEN (Matches Screenshot 3)
  // =========================================================================
  if (editorMode !== "closed") {
    const currentModuleResources =
      permissionsByModule.get(effectiveTab) || new Map<string, PermissionCatalogItem[]>();
    const q = moduleSearch.trim().toLowerCase();
    const rawEntries = Array.from(currentModuleResources.entries()).filter(([resKey, items]) => {
      if (!q) return true;
      if (effectiveTab.toLowerCase().includes(q) || resKey.toLowerCase().includes(q)) return true;
      return items.some((p) => p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q));
    });
    const visibleResourceEntries = sortResourceEntries(effectiveTab, rawEntries);

    const allTabCodes = visibleResourceEntries.flatMap(([, items]) => items.map((i) => i.code));
    const viewOnlyTabCodes = visibleResourceEntries.flatMap(([, items]) =>
      items.filter((i) => i.action === "view" || i.action === "view_all").map((i) => i.code)
    );

    const groupedDomainEntries: Array<{ domainTitle: string | null; entries: Array<[string, PermissionCatalogItem[]]> }> =
      effectiveTab === "HRM"
        ? (() => {
            const groups = new Map<string, Array<[string, PermissionCatalogItem[]]>>();
            for (const entry of visibleResourceEntries) {
              const title = getHrmDomainTitle(entry[0]);
              if (!groups.has(title)) groups.set(title, []);
              groups.get(title)!.push(entry);
            }
            return Array.from(groups.entries()).map(([domainTitle, entries]) => ({ domainTitle, entries }));
          })()
        : [{ domainTitle: null, entries: visibleResourceEntries }];

    return (
      <div className="w-full min-w-0 space-y-5 page-enter">
        <PageHeader
          title={editorMode === "create" ? "Create New Role" : `Edit Role: ${roleName}`}
          description="Configure role identity and module-level granular permissions."
          actions={
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={applyHrDefaultPreset}
                className="h-9 text-xs gap-1.5"
              >
                <i className="ph ph-magic-wand text-primary" />
                Apply HR Default Permissions
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setEditorMode("closed")}
                className="h-9 text-xs gap-1.5"
              >
                <i className="ph ph-arrow-left" />
                Back to Roles
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={saveRoleMutation.isPending}
                onClick={() => saveRoleMutation.mutate()}
                className="h-9 text-xs gap-1.5 bg-primary hover:bg-primary/90 text-primary-foreground"
              >
                <i className={saveRoleMutation.isPending ? "ph ph-spinner-gap animate-spin" : "ph ph-floppy-disk"} />
                {editorMode === "create" ? "Create Role" : "Save Changes"}
              </Button>
            </div>
          }
        />

        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-6 space-y-5">
            {/* Name, Label, Template & Status Controls */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">
                  Name <span className="text-rose-500">*</span>
                </Label>
                <Input
                  value={roleName}
                  onChange={(e) => setRoleName(e.target.value)}
                  placeholder="Enter role name (e.g., Project Manager)"
                  className="h-10 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">
                  Label / Description <span className="text-rose-500">*</span>
                </Label>
                <Input
                  value={roleLabel}
                  onChange={(e) => setRoleLabel(e.target.value)}
                  placeholder="Enter role description"
                  className="h-10 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Permission Template</Label>
                <Select value={roleTemplateKey} onValueChange={applyTemplatePreset}>
                  <SelectTrigger className="h-10 text-xs">
                    <SelectValue placeholder="Apply a role template..." />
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
                <Label className="text-xs font-semibold cursor-pointer">Role Active Status</Label>
                <Switch
                  checked={roleIsActive}
                  onCheckedChange={setRoleIsActive}
                />
              </div>
            </div>

            {/* Assigned Users Management (when editing existing role) */}
            {editorMode === "edit" && editingRoleId && (
              <div className="rounded-xl border border-border/80 bg-muted/20 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h4 className="text-xs font-bold text-foreground">Assigned Workspace Users</h4>
                    <p className="text-[11px] text-muted-foreground">
                      Users assigned here inherit this role&apos;s permissions and data scopes immediately.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Select value={assignUserId} onValueChange={setAssignUserId}>
                      <SelectTrigger className="h-8 w-56 text-xs">
                        <SelectValue placeholder="Assign a workspace user..." />
                      </SelectTrigger>
                      <SelectContent>
                        {rbacUsers
                          .filter((u) => u.workspaceRoleId !== editingRoleId)
                          .map((u) => (
                            <SelectItem key={u.id} value={u.id}>
                              {u.fullName} ({u.workspaceRoleName || u.baseRole})
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                    <Button
                      type="button"
                      size="sm"
                      disabled={!assignUserId || assignUserToRoleMutation.isPending}
                      onClick={() =>
                        assignUserToRoleMutation.mutate({ roleId: editingRoleId, userId: assignUserId })
                      }
                      className="h-8 text-xs"
                    >
                      Assign User
                    </Button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {rbacUsers
                    .filter((u) => u.workspaceRoleId === editingRoleId)
                    .map((u) => (
                      <span
                        key={u.id}
                        className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-2.5 py-1 text-[11px]"
                      >
                        <span className="font-medium text-foreground">{u.fullName}</span>
                        <span className="text-muted-foreground">({u.email})</span>
                        <button
                          type="button"
                          onClick={() =>
                            removeUserFromRoleMutation.mutate({ roleId: editingRoleId, userId: u.id })
                          }
                          disabled={removeUserFromRoleMutation.isPending}
                          className="text-rose-600 hover:text-rose-700 cursor-pointer ml-0.5"
                          title="Remove from role"
                        >
                          <i className="ph ph-x text-xs" />
                        </button>
                      </span>
                    ))}
                  {rbacUsers.filter((u) => u.workspaceRoleId === editingRoleId).length === 0 && (
                    <span className="text-[11px] text-muted-foreground">No users currently assigned to this role.</span>
                  )}
                </div>
              </div>
            )}

            {/* Search Modules / Permissions */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative w-full sm:w-72">
                <i className="ph ph-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm" />
                <Input
                  value={moduleSearch}
                  onChange={(e) => setModuleSearch(e.target.value)}
                  placeholder="Search modules or permissions..."
                  className="pl-9 h-9 text-xs"
                />
              </div>
              <Badge variant="soft" className="text-xs px-3 py-1">
                {selectedCodes.size} Permissions Selected
              </Badge>
            </div>

            {/* Horizontal Module Tabs */}
            <div className="border-b border-border/70 overflow-x-auto">
              <div className="flex items-center gap-1 min-w-max pb-2">
                {moduleTabs.map((mod) => {
                  const resMap = permissionsByModule.get(mod);
                  let modTotal = 0;
                  let modSelected = 0;
                  if (resMap) {
                    for (const items of resMap.values()) {
                      modTotal += items.length;
                      modSelected += items.filter((p) => selectedCodes.has(p.code)).length;
                    }
                  }
                  const active = effectiveTab === mod;
                  return (
                    <button
                      key={mod}
                      type="button"
                      onClick={() => setActiveModuleTab(mod)}
                      className={cn(
                        "px-3.5 py-2 rounded-lg text-xs font-medium transition-colors inline-flex items-center gap-1.5 cursor-pointer",
                        active
                          ? "bg-primary/10 text-primary font-semibold border border-primary/25"
                          : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                      )}
                    >
                      <span>{mod}</span>
                      <span
                        className={cn(
                          "text-[10px] px-1.5 py-0.2 rounded-full",
                          modSelected > 0
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted text-muted-foreground"
                        )}
                      >
                        {modSelected}/{modTotal}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* HRM Tenant-Only Skip Note */}
            {effectiveTab === "HRM" && (
              <div className="rounded-lg border border-border/70 bg-muted/30 px-4 py-2.5 text-xs text-muted-foreground flex items-center gap-2">
                <i className="ph ph-info text-primary text-base shrink-0" />
                <span>
                  <strong className="text-foreground">Working Days</strong> and{" "}
                  <strong className="text-foreground">IP Restriction</strong> settings are reserved for Tenant Admins only and are intentionally excluded from HRM role permissions.
                </span>
              </div>
            )}

            {/* Function-Based Permission Matrix (Ordered by Sidebar Domains) */}
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-foreground">
                  Function Permissions ({effectiveTab})
                </p>
                {allTabCodes.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {viewOnlyTabCodes.length > 0 && (
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        className="text-[11px]"
                        onClick={() =>
                          setSelectedCodes((prev) => {
                            const next = new Set(prev);
                            viewOnlyTabCodes.forEach((c) => next.add(c));
                            return next;
                          })
                        }
                      >
                        Select View-Only
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      className="text-[11px]"
                      onClick={() =>
                        setSelectedCodes((prev) => {
                          const next = new Set(prev);
                          allTabCodes.forEach((c) => next.add(c));
                          return next;
                        })
                      }
                    >
                      Select All in {effectiveTab}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      className="text-[11px] text-rose-600"
                      onClick={() =>
                        setSelectedCodes((prev) => {
                          const next = new Set(prev);
                          allTabCodes.forEach((c) => next.delete(c));
                          return next;
                        })
                      }
                    >
                      Clear {effectiveTab}
                    </Button>
                  </div>
                )}
              </div>

              {visibleResourceEntries.length === 0 ? (
                <div className="p-8 text-center text-xs text-muted-foreground border border-dashed rounded-xl">
                  No permissions match your filter in {effectiveTab}.
                </div>
              ) : (
                groupedDomainEntries.map((domainGroup) => {
                  const domainItems = domainGroup.entries.flatMap(([, items]) => items);
                  const domainAllChecked =
                    domainItems.length > 0 && domainItems.every((i) => selectedCodes.has(i.code));
                  const domainSomeChecked =
                    domainItems.some((i) => selectedCodes.has(i.code)) && !domainAllChecked;

                  return (
                    <div key={domainGroup.domainTitle || "default-domain"} className="space-y-2.5">
                      {domainGroup.domainTitle && (
                        <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-muted/40 border border-border/60">
                          <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                            <Checkbox
                              checked={domainAllChecked ? true : domainSomeChecked ? "indeterminate" : false}
                              onCheckedChange={() => toggleResourceGroup(domainItems)}
                            />
                            <span className="text-xs font-bold tracking-tight text-foreground">
                              {domainGroup.domainTitle}
                            </span>
                          </label>
                          <span className="text-[11px] font-medium text-muted-foreground">
                            {domainItems.filter((i) => selectedCodes.has(i.code)).length}/{domainItems.length} enabled
                          </span>
                        </div>
                      )}

                      {domainGroup.entries.map(([resKey, items]) => {
                        const allChecked = items.length > 0 && items.every((i) => selectedCodes.has(i.code));
                        const someChecked = items.some((i) => selectedCodes.has(i.code)) && !allChecked;

                        return (
                          <div
                            key={`${effectiveTab}-${resKey}`}
                            className="rounded-xl border border-border/80 bg-background/50 p-4 space-y-3"
                          >
                            {/* Resource Group Header with Select-All Checkbox & Default Scope */}
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                                <Checkbox
                                  checked={allChecked ? true : someChecked ? "indeterminate" : false}
                                  onCheckedChange={() => toggleResourceGroup(items)}
                                />
                                <span className="text-xs font-bold text-foreground">
                                  {formatResourceHeading(resKey)}
                                </span>
                                <span className="text-[10px] text-muted-foreground">({resKey})</span>
                              </label>
                              <div className="flex items-center gap-1.5">
                                <span className="text-[10px] text-muted-foreground">Record Scope:</span>
                                <Select
                                  value={roleScopes[items[0]?.code] || "tenant"}
                                  onValueChange={(scopeVal) =>
                                    setRoleScopes((prev) => {
                                      const next = { ...prev };
                                      for (const it of items) next[it.code] = scopeVal;
                                      return next;
                                    })
                                  }
                                >
                                  <SelectTrigger className="h-6 w-28 text-[10px]">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="own">Own</SelectItem>
                                    <SelectItem value="assigned">Assigned</SelectItem>
                                    <SelectItem value="team">Team</SelectItem>
                                    <SelectItem value="department">Department</SelectItem>
                                    <SelectItem value="branch">Branch</SelectItem>
                                    <SelectItem value="tenant">Tenant-wide</SelectItem>
                                  </SelectContent>
                                </Select>
                              </div>
                            </div>

                            {/* 3-Column Checkbox Grid */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-2.5 pl-0.5">
                              {items.map((perm) => (
                                <label
                                  key={perm.code}
                                  className="inline-flex items-center gap-2.5 text-xs text-foreground/90 cursor-pointer select-none hover:text-foreground"
                                >
                                  <Checkbox
                                    checked={selectedCodes.has(perm.code)}
                                    onCheckedChange={() => togglePermissionCode(perm.code)}
                                  />
                                  <span>{perm.name}</span>
                                </label>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })
              )}
            </div>

            {/* Bottom Action Bar */}
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-border/60">
              <Button type="button" variant="outline" size="sm" onClick={() => setEditorMode("closed")}>
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={saveRoleMutation.isPending}
                onClick={() => saveRoleMutation.mutate()}
                className="bg-primary hover:bg-primary/90 text-primary-foreground gap-1.5"
              >
                <i className={saveRoleMutation.isPending ? "ph ph-spinner-gap animate-spin" : "ph ph-floppy-disk"} />
                {editorMode === "create" ? "Create Role" : "Save Role"}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // =========================================================================
  // MANAGE ROLES GRID & LIST VIEW (Matches Screenshots 1 & 2)
  // =========================================================================
  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <PageHeader
        title="Manage Roles"
        description="Configure tenant roles, assign granular HRM & module permissions, and monitor assigned users."
        actions={
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={syncRetailRolesMutation.isPending}
              onClick={() => syncRetailRolesMutation.mutate()}
              className="h-9 text-xs gap-1.5"
              title="Ensure & sync Workspace Admin, Store Manager, and Cashier retail permissions"
            >
              <i
                className={
                  syncRetailRolesMutation.isPending
                    ? "ph ph-spinner-gap animate-spin"
                    : "ph ph-storefront"
                }
              />
              Sync Retail Roles
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={syncHrDefaultsMutation.isPending}
              onClick={() => syncHrDefaultsMutation.mutate()}
              className="h-9 text-xs gap-1.5"
            >
              <i
                className={
                  syncHrDefaultsMutation.isPending
                    ? "ph ph-spinner-gap animate-spin"
                    : "ph ph-arrows-clockwise"
                }
              />
              Sync HR Defaults
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={openCreateRole}
              className="h-9 px-3.5 bg-primary hover:bg-primary/90 text-primary-foreground gap-1.5 shadow-xs"
              title="Create New Role"
            >
              <i className="ph-bold ph-plus text-sm" />
              Add Role
            </Button>
          </div>
        }
      />

      {/* Top-Level Section Switcher: Workspace Roles vs Individual Overrides vs Security Policies */}
      <Tabs
        sidebarMenu={false}
        value={consoleTab}
        onValueChange={(v) => setConsoleTab(v as "roles" | "overrides" | "guardrails")}
        className="space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList className="h-10">
            <TabsTrigger value="roles" className="gap-1.5 text-xs">
              <i className="ph ph-shield text-sm" />
              <span>Workspace Roles</span>
              <Badge variant="soft" className="ml-1 px-1.5 py-0 text-[10px]">
                {roles.length}
              </Badge>
            </TabsTrigger>
            <TabsTrigger value="overrides" className="gap-1.5 text-xs">
              <i className="ph ph-user-gear text-sm" />
              <span>User Permission Overrides</span>
              <Badge variant="soft" className="ml-1 px-1.5 py-0 text-[10px]">
                {rbacUsers.reduce((acc, u) => acc + (u.overridesCount || 0), 0)}
              </Badge>
            </TabsTrigger>
            <TabsTrigger value="guardrails" className="gap-1.5 text-xs">
              <i className="ph ph-lock-key text-sm" />
              <span>Security Policies &amp; Payroll Guardrails</span>
              <Badge variant={guardrailsDirty ? "warning" : "success"} className="ml-1 px-1.5 py-0 text-[10px]">
                {guardrailsDirty ? "Unsaved" : `${approverCompliance.activePolicyCount}/6 Active`}
              </Badge>
            </TabsTrigger>
          </TabsList>

          {consoleTab === "guardrails" && (
            <div className="flex items-center gap-2">
              {guardrailsDirty && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    if (guardrailsData && Object.keys(guardrailsData).length > 0) {
                      setGuardrailsForm({
                        requireTwoApproversAbove: Number(guardrailsData.requireTwoApproversAbove ?? 1000000),
                        bankChangeHoldHours: Number(guardrailsData.bankChangeHoldHours ?? 24),
                        offCycleRequiresOutsideFinance: Boolean(guardrailsData.offCycleRequiresOutsideFinance ?? true),
                        require2faSignIn: Boolean(guardrailsData.require2faSignIn ?? true),
                        allowApiKeys: Boolean(guardrailsData.allowApiKeys ?? false),
                        allowGoogleSso: Boolean(guardrailsData.allowGoogleSso ?? true),
                        idleLogoutMinutes: Number(guardrailsData.idleLogoutMinutes ?? 30),
                        emailOwnerOnNewDevice: Boolean(guardrailsData.emailOwnerOnNewDevice ?? true),
                        hideSalariesInScreenShare: Boolean(guardrailsData.hideSalariesInScreenShare ?? false),
                      });
                    } else {
                      setGuardrailsForm(DEFAULT_GUARDRAILS);
                    }
                    setGuardrailsDirty(false);
                  }}
                >
                  Discard Changes
                </Button>
              )}
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={saveGuardrailsMutation.isPending}
                onClick={() => saveGuardrailsMutation.mutate()}
                className="gap-1.5"
              >
                <i className={saveGuardrailsMutation.isPending ? "ph ph-spinner-gap animate-spin" : "ph ph-floppy-disk"} />
                {saveGuardrailsMutation.isPending ? "Saving..." : "Save Guardrails"}
              </Button>
            </div>
          )}
        </div>

        <TabsContent value="roles" className="mt-0">
          {/* Search, View Switcher & Page Size Toolbar */}
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardContent className="p-4 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setAppliedSearch(searchInput);
                setPage(1);
              }}
              className="flex items-center gap-2 flex-1 min-w-[240px] max-w-md"
            >
              <div className="relative flex-1">
                <i className="ph ph-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm" />
                <Input
                  value={searchInput}
                  onChange={(e) => {
                    setSearchInput(e.target.value);
                    if (!e.target.value) setAppliedSearch("");
                  }}
                  placeholder="Search roles..."
                  className="pl-9 h-9 text-xs"
                />
              </div>
              <Button
                type="submit"
                size="sm"
                className="h-9 px-4 text-xs bg-primary hover:bg-primary/90 text-primary-foreground"
              >
                Search
              </Button>
            </form>

            <div className="flex items-center gap-2">
              <div className="inline-flex items-center rounded-lg border border-border/80 p-0.5 bg-muted/30">
                <button
                  type="button"
                  onClick={() => setViewMode("list")}
                  className={cn(
                    "h-8 w-8 rounded-md flex items-center justify-center transition-colors cursor-pointer",
                    viewMode === "list"
                      ? "bg-primary text-primary-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                  title="List View"
                >
                  <i className="ph ph-list-bullets text-base" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("grid")}
                  className={cn(
                    "h-8 w-8 rounded-md flex items-center justify-center transition-colors cursor-pointer",
                    viewMode === "grid"
                      ? "bg-primary text-primary-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                  title="Grid View"
                >
                  <i className="ph ph-squares-four text-base" />
                </button>
              </div>

              <Select
                value={String(perPage)}
                onValueChange={(v) => {
                  setPerPage(Number(v));
                  setPage(1);
                }}
              >
                <SelectTrigger className="h-9 w-[124px] text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="10">10 per page</SelectItem>
                  <SelectItem value="25">25 per page</SelectItem>
                  <SelectItem value="50">50 per page</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {rolesLoading ? (
            <div className="py-12 text-center text-xs text-muted-foreground">
              <i className="ph ph-spinner-gap animate-spin text-2xl text-primary block mx-auto mb-2" />
              Loading workspace roles...
            </div>
          ) : paginatedRoles.length === 0 ? (
            <div className="py-12 text-center text-xs text-muted-foreground border border-dashed rounded-xl">
              No roles found matching your search.
            </div>
          ) : viewMode === "grid" ? (
            /* ── CARD GRID VIEW (Screenshot 1) ── */
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {paginatedRoles.map((role) => {
                const roleUsers = role.users || [];
                const extraUsers = Math.max(0, (role.usersCount || roleUsers.length) - 4);
                return (
                  <div
                    key={role.id}
                    className="rounded-xl border border-border/80 bg-card p-4 shadow-2xs hover:border-primary/40 transition-colors flex flex-col justify-between gap-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="size-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                          <i className="ph ph-shield text-lg" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-foreground truncate">{role.name}</p>
                          {role.isSystem && (
                            <span className="text-[10px] text-muted-foreground">System Role</span>
                          )}
                        </div>
                      </div>
                      <div className="inline-flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => duplicateRoleMutation.mutate(role.id)}
                          disabled={duplicateRoleMutation.isPending}
                          className="size-7 rounded-md flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                          title="Clone Role"
                        >
                          <i className="ph ph-copy text-base" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditRole(role)}
                          className="size-7 rounded-md flex items-center justify-center text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                          title="Edit Role Permissions"
                        >
                          <i className="ph ph-pencil-simple-line text-base" />
                        </button>
                        {!role.isSystem && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(role)}
                            className="size-7 rounded-md flex items-center justify-center text-rose-600 hover:bg-rose-500/10 transition-colors cursor-pointer"
                            title="Delete Role"
                          >
                            <i className="ph ph-trash text-base" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground font-medium">Permissions</span>
                      <span className="inline-flex items-center justify-center min-w-[28px] px-2 py-0.5 rounded-full text-[11px] font-semibold bg-primary/10 text-primary">
                        {role.permissionsCount}
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      <p className="text-xs text-muted-foreground font-medium">Users</p>
                      <div className="flex items-center -space-x-1.5 min-h-[28px]">
                        {roleUsers.length === 0 ? (
                          <span className="text-[11px] text-muted-foreground/70">No users assigned</span>
                        ) : (
                          <>
                            {roleUsers.slice(0, 4).map((u) => (
                              <Avatar key={u.id} className="size-7 border-2 border-card" title={u.name}>
                                {u.avatarUrl ? <AvatarImage src={u.avatarUrl} alt={u.name} /> : null}
                                <AvatarFallback className="text-[10px] font-semibold bg-muted text-foreground">
                                  {getInitials(u.name)}
                                </AvatarFallback>
                              </Avatar>
                            ))}
                            {extraUsers > 0 && (
                              <span className="size-7 rounded-full border-2 border-card bg-muted text-[10px] font-semibold text-foreground flex items-center justify-center">
                                +{extraUsers}
                              </span>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* ── TABLE LIST VIEW (Screenshot 2) ── */
            <div className="overflow-x-auto border border-border/80 rounded-lg">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-border/70">
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">
                      <button
                        type="button"
                        onClick={() => {
                          setSortKey("name");
                          setSortDir((d) => (d === "asc" ? "desc" : "asc"));
                        }}
                        className="inline-flex items-center gap-1 cursor-pointer hover:text-foreground"
                      >
                        Name
                        <i className="ph ph-arrows-down-up text-xs" />
                      </button>
                    </th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">
                      <button
                        type="button"
                        onClick={() => {
                          setSortKey("label");
                          setSortDir((d) => (d === "asc" ? "desc" : "asc"));
                        }}
                        className="inline-flex items-center gap-1 cursor-pointer hover:text-foreground"
                      >
                        Label
                        <i className="ph ph-arrows-down-up text-xs" />
                      </button>
                    </th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">
                      Permissions
                    </th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">
                      Users
                    </th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {paginatedRoles.map((role) => {
                    const roleUsers = role.users || [];
                    return (
                      <tr key={role.id} className="hover:bg-muted/40 transition-colors">
                        <td className="p-3 font-medium text-foreground">{role.name.toLowerCase().replace(/\s+/g, "-")}</td>
                        <td className="p-3 font-semibold text-foreground">{role.label || role.name}</td>
                        <td className="p-3">
                          <span className="inline-flex items-center justify-center min-w-[28px] px-2 py-0.5 rounded-full text-[11px] font-semibold bg-primary/10 text-primary">
                            {role.permissionsCount}
                          </span>
                        </td>
                        <td className="p-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {roleUsers.length === 0 ? (
                              <span className="text-muted-foreground/70">—</span>
                            ) : (
                              roleUsers.slice(0, 5).map((u) => (
                                <span
                                  key={u.id}
                                  className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20"
                                >
                                  {u.name}
                                </span>
                              ))
                            )}
                          </div>
                        </td>
                        <td className="p-3 text-right">
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => duplicateRoleMutation.mutate(role.id)}
                              disabled={duplicateRoleMutation.isPending}
                              className="size-7 rounded-md inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                              title="Clone Role"
                            >
                              <i className="ph ph-copy text-base" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditRole(role)}
                              className="size-7 rounded-md inline-flex items-center justify-center text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                              title="Edit Role"
                            >
                              <i className="ph ph-pencil-simple-line text-base" />
                            </button>
                            {!role.isSystem && (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(role)}
                                className="size-7 rounded-md inline-flex items-center justify-center text-rose-600 hover:bg-rose-500/10 transition-colors cursor-pointer"
                                title="Delete Role"
                              >
                                <i className="ph ph-trash text-base" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border/60 text-xs text-muted-foreground">
            <span>
              Showing {startIdx} to {endIdx} of {filteredRoles.length} results
            </span>
            <div className="inline-flex items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="h-8 text-xs"
              >
                <i className="ph ph-caret-left mr-1" />
                Previous
              </Button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((pNum) => (
                <Button
                  key={pNum}
                  type="button"
                  size="sm"
                  variant={pNum === safePage ? "default" : "outline"}
                  onClick={() => setPage(pNum)}
                  className={cn(
                    "h-8 w-8 p-0 text-xs",
                    pNum === safePage && "bg-primary hover:bg-primary/90 text-primary-foreground border-primary"
                  )}
                >
                  {pNum}
                </Button>
              ))}
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="h-8 text-xs"
              >
                Next
                <i className="ph ph-caret-right ml-1" />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
        </TabsContent>

        {/* Individual User Permission Overrides Tab */}
        <TabsContent value="overrides" className="mt-0">
          <UserPermissionOverridesPanel permissions={permissions} />
        </TabsContent>

        {/* PAYDESK 16b: Security Policies & Payroll Approval Guardrails */}
        <TabsContent value="guardrails" className="mt-0 space-y-5">
          {/* Active Approvers & 2FA Compliance KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <PaydeskKpiTile
              label="2FA Sign-In Compliance"
              value={`${approverCompliance.twoFaCompliant} of ${approverCompliance.totalApprovers}`}
              delta={`${approverCompliance.compliancePct}%`}
              deltaTone={approverCompliance.compliancePct >= 100 ? "success" : "warning"}
              benchmark={`${approverCompliance.twoFaCompliant} of ${approverCompliance.totalApprovers} use 2-step sign in`}
              progress={{
                percent: approverCompliance.compliancePct,
                tone: approverCompliance.compliancePct >= 100 ? "success" : "amber",
                height: "xs",
              }}
              icon="ph ph-shield-check"
              isLoading={guardrailsLoading}
            />
            <PaydeskKpiTile
              label="Active Approvers"
              value={approverCompliance.totalApprovers}
              benchmark={`Across ${roles.length} configured workspace roles`}
              icon="ph ph-user-check"
              isLoading={rolesLoading}
            />
            <PaydeskKpiTile
              label="Dual-Approval Threshold"
              value={formatCompactCurrency(guardrailsForm.requireTwoApproversAbove, currency)}
              benchmark="Pay runs above this need 2 approvers"
              icon="ph ph-stamp"
              isLoading={guardrailsLoading}
            />
            <PaydeskKpiTile
              label="Bank Change Cooling Hold"
              value={`${guardrailsForm.bankChangeHoldHours}h`}
              delta={guardrailsForm.offCycleRequiresOutsideFinance ? "Off-cycle guarded" : "Standard"}
              deltaTone={guardrailsForm.offCycleRequiresOutsideFinance ? "info" : "neutral"}
              benchmark="Owner sign-off + mandatory wait window"
              icon="ph ph-clock-countdown"
              isLoading={guardrailsLoading}
            />
          </div>

          {guardrailsDirty && (
            <ExplainabilityStrip
              tone="warning"
              title="Unsaved Security Policy Changes"
              description="You have modified workspace security switches or payroll approval guardrails. Save changes to enforce them on upcoming payroll runs."
              action={{
                label: saveGuardrailsMutation.isPending ? "Saving..." : "Save Guardrails",
                onClick: () => saveGuardrailsMutation.mutate(),
                variant: "primary",
                icon: "ph ph-floppy-disk",
              }}
            />
          )}

          {/* 6 Security Policy Switches Card */}
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
            <PaydeskCardHeader
              title="Workspace Security Policies"
              subtitle="Control sign-in enforcement, session timeouts, API credentials, and salary privacy across payroll screens."
              icon="ph ph-lock-key"
              badge={{ label: `${approverCompliance.activePolicyCount} of 6 enabled`, variant: "soft" }}
            />
            <div className="divide-y divide-border/60">
              <PaydeskSettingRow
                icon="ph ph-device-mobile-camera"
                title="Require 2-step sign in"
                description="Enforce TOTP / OTP two-factor authentication for all HR and Finance payroll approvers."
                badge={<Badge variant={guardrailsForm.require2faSignIn ? "success" : "warning"} className="text-[10px]">{guardrailsForm.require2faSignIn ? "Enforced" : "Optional"}</Badge>}
                checked={guardrailsForm.require2faSignIn}
                onCheckedChange={(v) => updateGuardrailField("require2faSignIn", v)}
              />
              <PaydeskSettingRow
                icon="ph ph-key"
                title="Allow API keys"
                description="Permit workspace admins to generate programmatic payroll and accounting webhook API tokens."
                checked={guardrailsForm.allowApiKeys}
                onCheckedChange={(v) => updateGuardrailField("allowApiKeys", v)}
              />
              <PaydeskSettingRow
                icon="ph ph-google-logo"
                title="Sign in with Google Workspace"
                description="Allow employees and approvers to authenticate via your organization's verified Google Workspace domain."
                checked={guardrailsForm.allowGoogleSso}
                onCheckedChange={(v) => updateGuardrailField("allowGoogleSso", v)}
              />
              <PaydeskSettingRow
                icon="ph ph-timer"
                title="Log out after 30 min idle"
                description="Automatically lock and sign out inactive payroll sessions after 30 minutes of zero interaction."
                checked={guardrailsForm.idleLogoutMinutes > 0}
                onCheckedChange={(v) => updateGuardrailField("idleLogoutMinutes", v ? 30 : 0)}
              />
              <PaydeskSettingRow
                icon="ph ph-envelope-simple-open"
                title="Email Owner on a new device sign in"
                description="Send an immediate security alert email to the workspace Owner whenever an approver signs in from an unrecognized device."
                checked={guardrailsForm.emailOwnerOnNewDevice}
                onCheckedChange={(v) => updateGuardrailField("emailOwnerOnNewDevice", v)}
              />
              <PaydeskSettingRow
                icon="ph ph-eye-slash"
                title="Hide salaries in screen share mode"
                description="Mask individual compensation figures and bank balances with privacy blurs during live demos and calls."
                checked={guardrailsForm.hideSalariesInScreenShare}
                onCheckedChange={(v) => updateGuardrailField("hideSalariesInScreenShare", v)}
              />
            </div>
          </Card>

          {/* 3 IF / THEN Payroll Approval Guardrail Cards */}
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
            <PaydeskCardHeader
              title="Payroll Approval Guardrails (IF / THEN Rules)"
              subtitle="Automated dual-control rules enforced before any regular run, bank change, or off-cycle bonus can be disbursed."
              icon="ph ph-shield-warning"
              badge={{ label: "3 Guardrails", variant: "purple" }}
            />
            <CardContent className="p-5 space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {/* Guardrail 1: Dual Approvers Threshold */}
                <div className="rounded-xl border border-border/80 bg-muted/20 p-4 flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="soft" className="text-[10px] font-bold uppercase">
                        Rule 01 · Dual Control
                      </Badge>
                      <Badge variant="success" className="text-[10px]">Active</Badge>
                    </div>
                    <div className="space-y-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex rounded bg-primary/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-primary">
                          IF
                        </span>
                        <span className="font-semibold text-foreground">Pay runs above</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-muted-foreground">{currency}</span>
                        <Input
                          type="number"
                          min={0}
                          step={50000}
                          aria-label="Dual approver threshold amount"
                          value={guardrailsForm.requireTwoApproversAbove}
                          onChange={(e) =>
                            updateGuardrailField(
                              "requireTwoApproversAbove",
                              Math.max(0, Number(e.target.value) || 0)
                            )
                          }
                          className="h-9 font-bold tabular-nums text-xs"
                        />
                      </div>
                      <div className="flex items-center gap-2 pt-1">
                        <span className="inline-flex rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                          THEN
                        </span>
                        <span className="font-semibold text-foreground">Need 2 approvers</span>
                      </div>
                    </div>
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-relaxed border-t border-border/60 pt-2.5">
                    Any run totaling {formatCurrency(guardrailsForm.requireTwoApproversAbove, currency)} or more requires two distinct sign-offs before bank release.
                  </p>
                </div>

                {/* Guardrail 2: Bank Detail Changes Hold */}
                <div className="rounded-xl border border-border/80 bg-muted/20 p-4 flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="warning" className="text-[10px] font-bold uppercase">
                        Rule 02 · Treasury Hold
                      </Badge>
                      <Badge variant="success" className="text-[10px]">Active</Badge>
                    </div>
                    <div className="space-y-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex rounded bg-primary/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-primary">
                          IF
                        </span>
                        <span className="font-semibold text-foreground">Bank detail changes</span>
                      </div>
                      <div className="flex items-center gap-2 pt-1">
                        <span className="inline-flex rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                          THEN
                        </span>
                        <span className="font-semibold text-foreground">Need Owner &amp; wait</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Input
                          type="number"
                          min={0}
                          max={168}
                          step={1}
                          aria-label="Bank change cooling hold hours"
                          value={guardrailsForm.bankChangeHoldHours}
                          onChange={(e) =>
                            updateGuardrailField(
                              "bankChangeHoldHours",
                              Math.max(0, Math.min(168, Number(e.target.value) || 0))
                            )
                          }
                          className="h-9 w-24 font-bold tabular-nums text-xs"
                        />
                        <span className="text-xs font-medium text-muted-foreground">hours cooling hold</span>
                      </div>
                    </div>
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-relaxed border-t border-border/60 pt-2.5">
                    Prevents fraudulent last-minute bank account edits by holding disbursements for {guardrailsForm.bankChangeHoldHours}h pending Owner verification.
                  </p>
                </div>

                {/* Guardrail 3: Off-Cycle Outside Finance Approver */}
                <div className="rounded-xl border border-border/80 bg-muted/20 p-4 flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="purple" className="text-[10px] font-bold uppercase">
                        Rule 03 · Off-Cycle
                      </Badge>
                      <Switch
                        aria-label="Require outside Finance approver for off-cycle runs"
                        checked={guardrailsForm.offCycleRequiresOutsideFinance}
                        onCheckedChange={(v) => updateGuardrailField("offCycleRequiresOutsideFinance", v)}
                      />
                    </div>
                    <div className="space-y-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex rounded bg-primary/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-primary">
                          IF
                        </span>
                        <span className="font-semibold text-foreground">Off-cycle pay</span>
                      </div>
                      <div className="flex items-center gap-2 pt-1">
                        <span className="inline-flex rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                          THEN
                        </span>
                        <span className="font-semibold text-foreground">
                          Needs 1 approver outside Finance
                        </span>
                      </div>
                    </div>
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-relaxed border-t border-border/60 pt-2.5">
                    {guardrailsForm.offCycleRequiresOutsideFinance
                      ? "Bonus, arrears, and special off-cycle runs require an independent HR / Executive sign-off outside Finance."
                      : "Disabled — Finance can approve off-cycle payroll runs without an external approver."}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border/60">
                <span className="text-xs text-muted-foreground">
                  {guardrailsData?.updatedAt
                    ? `Last saved ${new Date(guardrailsData.updatedAt).toLocaleString()}`
                    : "Configured with Master HRMS default payroll protection thresholds."}
                </span>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={saveGuardrailsMutation.isPending}
                  onClick={() => saveGuardrailsMutation.mutate()}
                  className="gap-1.5"
                >
                  <i className={saveGuardrailsMutation.isPending ? "ph ph-spinner-gap animate-spin" : "ph ph-floppy-disk"} />
                  {saveGuardrailsMutation.isPending ? "Saving Guardrails..." : "Save Guardrails"}
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Role &quot;{deleteTarget?.name}&quot;?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove this custom role and its permission assignments. Users assigned to this role should be reassigned first.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-rose-600 hover:bg-rose-700 text-white"
              onClick={() => deleteTarget && deleteRoleMutation.mutate(deleteTarget.id)}
            >
              Delete Role
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
