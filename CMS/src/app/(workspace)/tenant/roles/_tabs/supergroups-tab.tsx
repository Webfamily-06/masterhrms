"use client";
import { DatePickerInput } from "@/components/ui/date-picker-input";

import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { toast } from "sonner";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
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
  Network,
  Plus,
  Eye,
  Save,
  Trash2,
  Pencil,
  Users,
  ShieldCheck,
  GitBranch,
  Laptop,
  GraduationCap,
  RefreshCw,
  CalendarClock,
  ArrowRight,
  UserCheck,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  X,
} from "lucide-react";

interface SupergroupPredicates {
  departmentIds: string[];
  branchIds: string[];
  designationIds: string[];
  employmentTypes: string[];
  statuses: string[];
  minTenureDays: number | null;
  maxTenureDays: number | null;
  workModes: string[];
  locations: string[];
  excludeEmployeeIds: string[];
  includeEmployeeIds: string[];
}

interface SupergroupPolicyBindings {
  roleIds: string[];
  approvalWorkflowIds: string[];
  assetKitNames: string[];
  lmsPlanIds: string[];
  scimGroupSync: boolean;
}

interface MatchedMember {
  id: string;
  employeeCode: string;
  fullName: string;
  email: string;
  status: string;
  employmentType: string;
  departmentName: string | null;
  branchName: string | null;
  designationName: string | null;
  workMode: string;
  location: string | null;
  tenureDays: number | null;
  matchSource: "rule" | "manual_include";
}

interface SupergroupItem {
  id: string;
  name: string;
  slug: string;
  description: string;
  isActive: boolean;
  predicates: SupergroupPredicates;
  policyBindings: SupergroupPolicyBindings;
  matchedCount: number;
  members: MatchedMember[];
  updatedAt: string;
}

interface BuilderOptions {
  departments: Array<{ id: string; name: string }>;
  branches: Array<{ id: string; name: string; code?: string | null }>;
  designations: Array<{ id: string; name: string }>;
  roles: Array<{ id: string; name: string }>;
  workflows: Array<{ id: string; name: string; module?: string }>;
  lmsCourses: Array<{ id: string; title: string }>;
  assetKits: string[];
  employmentTypes: string[];
  statuses: string[];
  workModes: string[];
  employees: Array<{
    id: string;
    employeeCode: string;
    fullName: string;
    email: string;
    departmentName: string | null;
    designationName: string | null;
    status: string;
  }>;
}

const EMPTY_PREDICATES: SupergroupPredicates = {
  departmentIds: [],
  branchIds: [],
  designationIds: [],
  employmentTypes: [],
  statuses: ["active"],
  minTenureDays: null,
  maxTenureDays: null,
  workModes: [],
  locations: [],
  excludeEmployeeIds: [],
  includeEmployeeIds: [],
};

const EMPTY_BINDINGS: SupergroupPolicyBindings = {
  roleIds: [],
  approvalWorkflowIds: [],
  assetKitNames: [],
  lmsPlanIds: [],
  scimGroupSync: true,
};

function toggleArrayValue(arr: string[], value: string): string[] {
  return arr.includes(value) ? arr.filter((v) => v !== value) : [...arr, value];
}

function formatLabel(raw: string): string {
  return raw
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function SupergroupsTab() {
  const queryClient = useQueryClient();

  // Rule Builder Form State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showBuilder, setShowBuilder] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [predicates, setPredicates] = useState<SupergroupPredicates>(EMPTY_PREDICATES);
  const [locationsText, setLocationsText] = useState("");
  const [bindings, setBindings] = useState<SupergroupPolicyBindings>(EMPTY_BINDINGS);
  const [previewResult, setPreviewResult] = useState<{
    matchedCount: number;
    totalEvaluated: number;
    members: MatchedMember[];
  } | null>(null);

  // OOO Delegation Form State
  const [delManagerId, setDelManagerId] = useState("");
  const [delDelegateId, setDelDelegateId] = useState("");
  const [delStartDate, setDelStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [delEndDate, setDelEndDate] = useState(() => {
    const dt = new Date();
    dt.setDate(dt.getDate() + 7);
    return dt.toISOString().slice(0, 10);
  });
  const [delAutoLeave, setDelAutoLeave] = useState(true);
  const [delReason, setDelReason] = useState("Annual Leave / OOO Backup");

  // Implicit Role Resolver Simulator State
  const [simEmployeeId, setSimEmployeeId] = useState("");
  const [simRole, setSimRole] = useState<
    "manager" | "skip_level_manager" | "department_head" | "hrbp"
  >("manager");
  const [simResult, setSimResult] = useState<any>(null);

  // Destructive delete confirmation targets (P3-CA04-003)
  const [deleteGroupTarget, setDeleteGroupTarget] = useState<SupergroupItem | null>(null);
  const [deleteDelegationTarget, setDeleteDelegationTarget] = useState<any | null>(null);

  const {
    data: optionsData,
    isError: isOptionsError,
    refetch: refetchOptions,
  } = useQuery<BuilderOptions>({
    queryKey: ["supergroups-options"],
    queryFn: async () => {
      const res = await api.get("/v1/supergroups/options");
      return res?.data ?? res;
    },
    staleTime: 60_000,
  });

  const {
    data: sgResponse,
    isLoading: loadingGroups,
    isError: isGroupsError,
    error: groupsError,
    refetch: refetchGroups,
  } = useQuery<{ data: SupergroupItem[]; summary?: any }>({
    queryKey: ["supergroups-list"],
    queryFn: () => api.get("/v1/supergroups"),
    staleTime: 15_000,
  });

  const {
    data: delegationsResponse,
    isLoading: loadingDelegations,
    isError: isDelegationsError,
    error: delegationsError,
    refetch: refetchDelegations,
  } = useQuery<{
    data: any[];
  }>({
    queryKey: ["supergroups-delegations"],
    queryFn: () => api.get("/v1/supergroups/delegations"),
    staleTime: 15_000,
  });

  const supergroups = sgResponse?.data ?? [];
  const summary = sgResponse?.summary ?? {
    totalSupergroups: supergroups.length,
    activeSupergroups: supergroups.filter((s) => s.isActive).length,
    scimSyncedCount: supergroups.filter((s) => s.isActive && s.policyBindings?.scimGroupSync).length,
    totalEmployees: optionsData?.employees?.length ?? 0,
    uniqueCoveredEmployees: 0,
  };
  const delegations = delegationsResponse?.data ?? [];

  const roleNameMap = useMemo(
    () => new Map((optionsData?.roles || []).map((r) => [r.id, r.name])),
    [optionsData?.roles]
  );
  const workflowNameMap = useMemo(
    () => new Map((optionsData?.workflows || []).map((w) => [w.id, w.name])),
    [optionsData?.workflows]
  );
  const lmsNameMap = useMemo(
    () => new Map((optionsData?.lmsCourses || []).map((c) => [c.id, c.title])),
    [optionsData?.lmsCourses]
  );
  const deptNameMap = useMemo(
    () => new Map((optionsData?.departments || []).map((d) => [d.id, d.name])),
    [optionsData?.departments]
  );
  const branchNameMap = useMemo(
    () => new Map((optionsData?.branches || []).map((b) => [b.id, b.name])),
    [optionsData?.branches]
  );

  const buildPayloadPredicates = (): SupergroupPredicates => ({
    ...predicates,
    locations: locationsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  });

  const resetBuilder = () => {
    setEditingId(null);
    setName("");
    setDescription("");
    setIsActive(true);
    setPredicates(EMPTY_PREDICATES);
    setLocationsText("");
    setBindings(EMPTY_BINDINGS);
    setPreviewResult(null);
  };

  const openCreateBuilder = () => {
    resetBuilder();
    setShowBuilder(true);
  };

  const openEditBuilder = (sg: SupergroupItem) => {
    setEditingId(sg.id);
    setName(sg.name);
    setDescription(sg.description || "");
    setIsActive(sg.isActive !== false);
    const p: SupergroupPredicates = {
      ...EMPTY_PREDICATES,
      ...(sg.predicates || {}),
    };
    setPredicates(p);
    setLocationsText((p.locations || []).join(", "));
    setBindings({ ...EMPTY_BINDINGS, ...(sg.policyBindings || {}) });
    setPreviewResult({
      matchedCount: sg.matchedCount,
      totalEvaluated: summary.totalEmployees || sg.matchedCount,
      members: sg.members || [],
    });
    setShowBuilder(true);
  };

  const previewMutation = useMutation({
    mutationFn: () =>
      api.post("/v1/supergroups/preview", { predicates: buildPayloadPredicates() }),
    onSuccess: (res: any) => {
      const data = res?.data ?? res;
      setPreviewResult(data);
      toast.success(`Live preview matched ${data?.matchedCount ?? 0} employee(s).`);
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to preview matching employees.");
    },
  });

  const saveGroupMutation = useMutation({
    mutationFn: () => {
      const payload = {
        name: name.trim(),
        description: description.trim(),
        isActive,
        predicates: buildPayloadPredicates(),
        policyBindings: bindings,
      };
      return editingId
        ? api.put(`/v1/supergroups/${editingId}`, payload)
        : api.post("/v1/supergroups", payload);
    },
    onSuccess: () => {
      toast.success(editingId ? "Supergroup updated." : "Dynamic Supergroup created.");
      queryClient.invalidateQueries({ queryKey: ["supergroups-list"] });
      setShowBuilder(false);
      resetBuilder();
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to save Supergroup.");
    },
  });

  const deleteGroupMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/v1/supergroups/${id}`),
    onSuccess: () => {
      toast.success("Supergroup deleted.");
      setDeleteGroupTarget(null);
      queryClient.invalidateQueries({ queryKey: ["supergroups-list"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to delete Supergroup.");
    },
  });

  const createDelegationMutation = useMutation({
    mutationFn: () =>
      api.post("/v1/supergroups/delegations", {
        managerId: delManagerId,
        delegateId: delDelegateId,
        startDate: delStartDate,
        endDate: delEndDate,
        modules: ["all"],
        autoTriggerOnLeave: delAutoLeave,
        reason: delReason.trim(),
      }),
    onSuccess: () => {
      toast.success("OOO Approval Delegation rule saved.");
      queryClient.invalidateQueries({ queryKey: ["supergroups-delegations"] });
      setDelManagerId("");
      setDelDelegateId("");
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to create OOO delegation.");
    },
  });

  const deleteDelegationMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/v1/supergroups/delegations/${id}`),
    onSuccess: () => {
      toast.success("OOO Delegation rule revoked.");
      setDeleteDelegationTarget(null);
      queryClient.invalidateQueries({ queryKey: ["supergroups-delegations"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to revoke OOO delegation.");
    },
  });

  const resolveApproverMutation = useMutation({
    mutationFn: () =>
      api.post("/v1/supergroups/resolve-approver", {
        employeeId: simEmployeeId,
        implicitRole: simRole,
      }),
    onSuccess: (res: any) => {
      setSimResult(res?.data ?? res);
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to resolve approver.");
    },
  });

  return (
    <div className="space-y-6">
      {(isGroupsError || isOptionsError) && (
        <div
          role="alert"
          className="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm text-destructive"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span className="font-medium">
              {(groupsError as any)?.response?.data?.error ||
                (groupsError as any)?.message ||
                "Failed to load dynamic supergroups or builder metadata."}
            </span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              refetchGroups();
              refetchOptions();
            }}
            className="min-h-11 px-4 border-destructive/40 text-destructive hover:bg-destructive/10 text-xs font-semibold gap-1.5"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Retry
          </Button>
        </div>
      )}

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4">
            <div className="text-[11px] font-medium text-muted-foreground">Active Supergroups</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-foreground">{summary.activeSupergroups}</span>
              <span className="text-[11px] text-muted-foreground">of {summary.totalSupergroups} rules</span>
            </div>
          </CardContent>
        </Card>
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4">
            <div className="text-[11px] font-medium text-muted-foreground">Covered Active Employees</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-foreground">
                {summary.uniqueCoveredEmployees}
              </span>
              <span className="text-[11px] text-muted-foreground">
                / {summary.totalEmployees} active
              </span>
            </div>
          </CardContent>
        </Card>
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4">
            <div className="text-[11px] font-medium text-muted-foreground">SCIM-Synced Groups</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-primary">{summary.scimSyncedCount}</span>
              <span className="text-[11px] text-muted-foreground">exposed on /api/scim/v2</span>
            </div>
          </CardContent>
        </Card>
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4">
            <div className="text-[11px] font-medium text-muted-foreground">OOO Approval Delegations</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-foreground">{delegations.length}</span>
              <span className="text-[11px] text-muted-foreground">
                {delegations.filter((d) => d.isCurrentlyActive).length} active today
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Section 1: Dynamic Attribute-Based Supergroups */}
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <Network className="h-4 w-4 text-primary" />
              Dynamic Attribute-Based Supergroups
            </CardTitle>
            <CardDescription className="text-xs">
              Define real-time employee graph segments by Department, Branch, Designation, Tenure, Work Mode &amp; Location to drive RBAC, Approvals, Asset Kits, LMS &amp; SCIM Groups automatically.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => refetchGroups()}
              className="text-xs gap-1.5"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh Live Counts
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={openCreateBuilder}
              className="text-xs gap-1.5"
            >
              <Plus className="h-3.5 w-3.5" /> New Supergroup
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-5">
          {/* Visual Rule Builder Panel */}
          {showBuilder && (
            <div className="rounded-xl border border-primary/30 bg-muted/20 p-4 space-y-5">
              <div className="flex items-center justify-between gap-2 border-b border-border/70 pb-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-primary" />
                  <h3 className="text-sm font-bold">
                    {editingId ? "Edit Supergroup Rule" : "Visual Supergroup Rule Builder"}
                  </h3>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setShowBuilder(false);
                    resetBuilder();
                  }}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>

              {/* Basic Info */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="space-y-1.5 md:col-span-1">
                  <Label className="text-xs font-semibold">Supergroup Name *</Label>
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Bengaluru Engineering Full-Time"
                  />
                </div>
                <div className="space-y-1.5 md:col-span-1">
                  <Label className="text-xs font-semibold">Description</Label>
                  <Input
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Auto-assigns Engineering Kit, GitHub & POSH LMS"
                  />
                </div>
                <div className="flex items-end justify-between rounded-lg border border-border/70 bg-background px-3 py-2">
                  <div>
                    <div className="text-xs font-semibold">Active Rule</div>
                    <div className="text-[11px] text-muted-foreground">Evaluated live &amp; synced</div>
                  </div>
                  <Switch checked={isActive} onCheckedChange={setIsActive} />
                </div>
              </div>

              {/* Combinable Attribute Predicates */}
              <div className="space-y-4">
                <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  1. Attribute Predicates (Logical AND across selected filters)
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {/* Departments */}
                  <div className="rounded-lg border border-border/70 bg-background p-3 space-y-2">
                    <Label className="text-xs font-semibold">Departments</Label>
                    <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                      {(optionsData?.departments || []).map((d) => {
                        const selected = predicates.departmentIds.includes(d.id);
                        return (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() =>
                              setPredicates((prev) => ({
                                ...prev,
                                departmentIds: toggleArrayValue(prev.departmentIds, d.id),
                              }))
                            }
                            className={`rounded-full px-2.5 py-1 text-[11px] font-medium border transition-colors cursor-pointer ${
                              selected
                                ? "bg-primary text-primary-foreground border-primary"
                                : "bg-muted/40 text-foreground border-border hover:bg-muted"
                            }`}
                          >
                            {d.name}
                          </button>
                        );
                      })}
                      {(optionsData?.departments || []).length === 0 && (
                        <span className="text-[11px] text-muted-foreground">No departments</span>
                      )}
                    </div>
                  </div>

                  {/* Branches */}
                  <div className="rounded-lg border border-border/70 bg-background p-3 space-y-2">
                    <Label className="text-xs font-semibold">Branches</Label>
                    <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                      {(optionsData?.branches || []).map((b) => {
                        const selected = predicates.branchIds.includes(b.id);
                        return (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() =>
                              setPredicates((prev) => ({
                                ...prev,
                                branchIds: toggleArrayValue(prev.branchIds, b.id),
                              }))
                            }
                            className={`rounded-full px-2.5 py-1 text-[11px] font-medium border transition-colors cursor-pointer ${
                              selected
                                ? "bg-primary text-primary-foreground border-primary"
                                : "bg-muted/40 text-foreground border-border hover:bg-muted"
                            }`}
                          >
                            {b.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Designations */}
                  <div className="rounded-lg border border-border/70 bg-background p-3 space-y-2">
                    <Label className="text-xs font-semibold">Designations</Label>
                    <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                      {(optionsData?.designations || []).map((d) => {
                        const selected = predicates.designationIds.includes(d.id);
                        return (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() =>
                              setPredicates((prev) => ({
                                ...prev,
                                designationIds: toggleArrayValue(prev.designationIds, d.id),
                              }))
                            }
                            className={`rounded-full px-2.5 py-1 text-[11px] font-medium border transition-colors cursor-pointer ${
                              selected
                                ? "bg-primary text-primary-foreground border-primary"
                                : "bg-muted/40 text-foreground border-border hover:bg-muted"
                            }`}
                          >
                            {d.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Employment Types & Statuses */}
                  <div className="rounded-lg border border-border/70 bg-background p-3 space-y-2.5">
                    <Label className="text-xs font-semibold">Employment Types</Label>
                    <div className="flex flex-wrap gap-1.5">
                      {(optionsData?.employmentTypes || ["full_time", "part_time", "contract", "intern", "fixed_term"]).map(
                        (et) => {
                          const selected = predicates.employmentTypes.includes(et);
                          return (
                            <button
                              key={et}
                              type="button"
                              onClick={() =>
                                setPredicates((prev) => ({
                                  ...prev,
                                  employmentTypes: toggleArrayValue(prev.employmentTypes, et),
                                }))
                              }
                              className={`rounded-full px-2.5 py-1 text-[11px] font-medium border cursor-pointer ${
                                selected
                                  ? "bg-primary text-primary-foreground border-primary"
                                  : "bg-muted/40 text-foreground border-border"
                              }`}
                            >
                              {formatLabel(et)}
                            </button>
                          );
                        }
                      )}
                    </div>
                    <Label className="text-xs font-semibold pt-1 block">Work Modes</Label>
                    <div className="flex flex-wrap gap-1.5">
                      {["onsite", "hybrid", "remote"].map((wm) => {
                        const selected = predicates.workModes.includes(wm);
                        return (
                          <button
                            key={wm}
                            type="button"
                            onClick={() =>
                              setPredicates((prev) => ({
                                ...prev,
                                workModes: toggleArrayValue(prev.workModes, wm),
                              }))
                            }
                            className={`rounded-full px-2.5 py-1 text-[11px] font-medium border cursor-pointer ${
                              selected
                                ? "bg-primary text-primary-foreground border-primary"
                                : "bg-muted/40 text-foreground border-border"
                            }`}
                          >
                            {formatLabel(wm)}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Tenure & Locations */}
                  <div className="rounded-lg border border-border/70 bg-background p-3 space-y-2.5">
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label className="text-xs font-semibold">Min Tenure (Days)</Label>
                        <Input
                          type="number"
                          min={0}
                          placeholder="0"
                          value={predicates.minTenureDays ?? ""}
                          onChange={(e) =>
                            setPredicates((prev) => ({
                              ...prev,
                              minTenureDays: e.target.value === "" ? null : Number(e.target.value),
                            }))
                          }
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs font-semibold">Max Tenure (Days)</Label>
                        <Input
                          type="number"
                          min={0}
                          placeholder="Any"
                          value={predicates.maxTenureDays ?? ""}
                          onChange={(e) =>
                            setPredicates((prev) => ({
                              ...prev,
                              maxTenureDays: e.target.value === "" ? null : Number(e.target.value),
                            }))
                          }
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs font-semibold">Locations (comma-separated)</Label>
                      <Input
                        value={locationsText}
                        onChange={(e) => setLocationsText(e.target.value)}
                        placeholder="e.g. Bengaluru, Mumbai, KA"
                      />
                    </div>
                  </div>

                  {/* Statuses & Manual Include/Exclude */}
                  <div className="rounded-lg border border-border/70 bg-background p-3 space-y-2.5">
                    <Label className="text-xs font-semibold">Employee Statuses</Label>
                    <div className="flex flex-wrap gap-1.5">
                      {["active", "on_leave", "inactive", "terminated"].map((st) => {
                        const selected = predicates.statuses.includes(st);
                        return (
                          <button
                            key={st}
                            type="button"
                            onClick={() =>
                              setPredicates((prev) => ({
                                ...prev,
                                statuses: toggleArrayValue(prev.statuses, st),
                              }))
                            }
                            className={`rounded-full px-2.5 py-1 text-[11px] font-medium border cursor-pointer ${
                              selected
                                ? "bg-primary text-primary-foreground border-primary"
                                : "bg-muted/40 text-foreground border-border"
                            }`}
                          >
                            {formatLabel(st)}
                          </button>
                        );
                      })}
                    </div>
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <div className="space-y-1">
                        <Label className="text-[11px] font-semibold">Force Include</Label>
                        <Select
                          value=""
                          onValueChange={(val) =>
                            setPredicates((prev) => ({
                              ...prev,
                              includeEmployeeIds: toggleArrayValue(prev.includeEmployeeIds, val),
                            }))
                          }
                        >
                          <SelectTrigger className="h-8 text-xs">
                            <SelectValue placeholder={`+${predicates.includeEmployeeIds.length} selected`} />
                          </SelectTrigger>
                          <SelectContent>
                            {(optionsData?.employees || []).map((emp) => (
                              <SelectItem key={emp.id} value={emp.id}>
                                {emp.fullName} ({emp.employeeCode})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px] font-semibold">Exclude</Label>
                        <Select
                          value=""
                          onValueChange={(val) =>
                            setPredicates((prev) => ({
                              ...prev,
                              excludeEmployeeIds: toggleArrayValue(prev.excludeEmployeeIds, val),
                            }))
                          }
                        >
                          <SelectTrigger className="h-8 text-xs">
                            <SelectValue placeholder={`-${predicates.excludeEmployeeIds.length} excluded`} />
                          </SelectTrigger>
                          <SelectContent>
                            {(optionsData?.employees || []).map((emp) => (
                              <SelectItem key={emp.id} value={emp.id}>
                                {emp.fullName} ({emp.employeeCode})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Policy Bindings */}
              <div className="space-y-3">
                <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  2. Downstream Policy Bindings
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="rounded-lg border border-border/70 bg-background p-3 space-y-2">
                    <Label className="text-xs font-semibold flex items-center gap-1.5">
                      <ShieldCheck className="h-3.5 w-3.5 text-primary" /> RBAC Roles
                    </Label>
                    <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                      {(optionsData?.roles || []).map((r) => {
                        const sel = bindings.roleIds.includes(r.id);
                        return (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() =>
                              setBindings((prev) => ({
                                ...prev,
                                roleIds: toggleArrayValue(prev.roleIds, r.id),
                              }))
                            }
                            className={`rounded-md px-2 py-0.5 text-[11px] border cursor-pointer ${
                              sel
                                ? "bg-primary/15 text-primary border-primary/50 font-semibold"
                                : "bg-muted/30 text-muted-foreground border-border"
                            }`}
                          >
                            {r.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="rounded-lg border border-border/70 bg-background p-3 space-y-2">
                    <Label className="text-xs font-semibold flex items-center gap-1.5">
                      <Laptop className="h-3.5 w-3.5 text-emerald-600" /> Day-1 Asset Kits
                    </Label>
                    <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                      {(optionsData?.assetKits || []).map((kit) => {
                        const sel = bindings.assetKitNames.includes(kit);
                        return (
                          <button
                            key={kit}
                            type="button"
                            onClick={() =>
                              setBindings((prev) => ({
                                ...prev,
                                assetKitNames: toggleArrayValue(prev.assetKitNames, kit),
                              }))
                            }
                            className={`rounded-md px-2 py-0.5 text-[11px] border cursor-pointer ${
                              sel
                                ? "bg-emerald-500/15 text-emerald-700 border-emerald-500/40 font-semibold"
                                : "bg-muted/30 text-muted-foreground border-border"
                            }`}
                          >
                            {kit}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="rounded-lg border border-border/70 bg-background p-3 space-y-2">
                    <Label className="text-xs font-semibold flex items-center gap-1.5">
                      <GraduationCap className="h-3.5 w-3.5 text-amber-600" /> LMS Plans / Courses
                    </Label>
                    <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                      {(optionsData?.lmsCourses || []).map((c) => {
                        const sel = bindings.lmsPlanIds.includes(c.id);
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() =>
                              setBindings((prev) => ({
                                ...prev,
                                lmsPlanIds: toggleArrayValue(prev.lmsPlanIds, c.id),
                              }))
                            }
                            className={`rounded-md px-2 py-0.5 text-[11px] border cursor-pointer ${
                              sel
                                ? "bg-amber-500/15 text-amber-700 border-amber-500/40 font-semibold"
                                : "bg-muted/30 text-muted-foreground border-border"
                            }`}
                          >
                            {c.title}
                          </button>
                        );
                      })}
                      {(optionsData?.lmsCourses || []).length === 0 && (
                        <span className="text-[11px] text-muted-foreground">No LMS courses yet</span>
                      )}
                    </div>
                  </div>

                  <div className="rounded-lg border border-border/70 bg-background p-3 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold">SCIM 2.0 Group Sync</div>
                        <div className="text-[11px] text-muted-foreground">
                          Publish to /api/scim/v2/Groups
                        </div>
                      </div>
                      <Switch
                        checked={bindings.scimGroupSync}
                        onCheckedChange={(v) => setBindings((prev) => ({ ...prev, scimGroupSync: v }))}
                      />
                    </div>
                    {(optionsData?.workflows || []).length > 0 && (
                      <div className="space-y-1">
                        <Label className="text-[11px] font-semibold flex items-center gap-1">
                          <GitBranch className="h-3 w-3" /> Approval Workflows
                        </Label>
                        <div className="flex flex-wrap gap-1">
                          {(optionsData?.workflows || []).map((wf) => {
                            const sel = bindings.approvalWorkflowIds.includes(wf.id);
                            return (
                              <button
                                key={wf.id}
                                type="button"
                                onClick={() =>
                                  setBindings((prev) => ({
                                    ...prev,
                                    approvalWorkflowIds: toggleArrayValue(
                                      prev.approvalWorkflowIds,
                                      wf.id
                                    ),
                                  }))
                                }
                                className={`rounded-md px-2 py-0.5 text-[11px] border cursor-pointer ${
                                  sel
                                    ? "bg-blue-500/15 text-blue-700 border-blue-500/40 font-semibold"
                                    : "bg-muted/30 text-muted-foreground border-border"
                                }`}
                              >
                                {wf.name}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Action Bar + Live Preview Results */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border/70">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={previewMutation.isPending}
                  onClick={() => previewMutation.mutate()}
                  className="text-xs gap-1.5"
                >
                  <Eye className="h-3.5 w-3.5" />
                  {previewMutation.isPending ? "Evaluating..." : "Preview Matching Employees"}
                </Button>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setShowBuilder(false);
                      resetBuilder();
                    }}
                    className="text-xs"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={!name.trim() || saveGroupMutation.isPending}
                    onClick={() => saveGroupMutation.mutate()}
                    className="text-xs gap-1.5"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {saveGroupMutation.isPending
                      ? "Saving..."
                      : editingId
                      ? "Update Supergroup"
                      : "Save Supergroup"}
                  </Button>
                </div>
              </div>

              {previewResult && (
                <div className="rounded-lg border border-border bg-background p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="text-xs font-bold flex items-center gap-2">
                      <Users className="h-4 w-4 text-primary" />
                      Live Rule Preview
                      <Badge variant="secondary" className="text-[11px]">
                        {previewResult.matchedCount} matched / {previewResult.totalEvaluated} evaluated
                      </Badge>
                    </div>
                  </div>
                  {previewResult.members.length === 0 ? (
                    <div className="text-xs text-muted-foreground py-3 text-center">
                      No employees currently match this combination of predicates.
                    </div>
                  ) : (
                    <div className="max-h-52 overflow-y-auto divide-y divide-border/60">
                      {previewResult.members.map((m) => (
                        <div
                          key={m.id}
                          className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div>
                            <span className="font-semibold">{m.fullName}</span>{" "}
                            <span className="text-muted-foreground">({m.employeeCode})</span>
                            <div className="text-[11px] text-muted-foreground">
                              {m.email}
                              {m.departmentName ? ` · ${m.departmentName}` : ""}
                              {m.branchName ? ` · ${m.branchName}` : ""}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Badge variant="outline" className="text-[10px]">
                              {formatLabel(m.employmentType)}
                            </Badge>
                            <Badge variant="outline" className="text-[10px]">
                              {formatLabel(m.workMode)}
                            </Badge>
                            {m.tenureDays !== null && (
                              <Badge variant="secondary" className="text-[10px]">
                                {m.tenureDays}d tenure
                              </Badge>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Saved Supergroups Grid */}
          {loadingGroups ? (
            <div className="py-8 text-center text-xs text-muted-foreground">
              Evaluating dynamic supergroups...
            </div>
          ) : supergroups.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-8 text-center space-y-2">
              <Network className="h-8 w-8 text-muted-foreground/60 mx-auto" />
              <div className="text-sm font-semibold">No Dynamic Supergroups configured yet</div>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                Create attribute-based employee segments to automatically bind RBAC roles, asset kits, LMS plans, and live SCIM 2.0 groups.
              </p>
              <Button type="button" size="sm" onClick={openCreateBuilder} className="text-xs gap-1.5 mt-2">
                <Plus className="h-3.5 w-3.5" /> Create First Supergroup
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {supergroups.map((sg) => (
                <div
                  key={sg.id}
                  className="rounded-xl border border-border/80 bg-background p-4 space-y-3 hover:border-primary/40 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-bold text-foreground">{sg.name}</h4>
                        <Badge
                          variant={sg.isActive ? "default" : "secondary"}
                          className="text-[10px]"
                        >
                          {sg.isActive ? "Live" : "Paused"}
                        </Badge>
                        <Badge variant="outline" className="text-[10px] gap-1">
                          <Users className="h-3 w-3" /> {sg.matchedCount} matched
                        </Badge>
                      </div>
                      {sg.description && (
                        <p className="text-xs text-muted-foreground mt-1">{sg.description}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => openEditBuilder(sg)}
                        aria-label={`Edit ${sg.name}`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="min-h-11 min-w-11 text-destructive hover:text-destructive"
                        onClick={() => setDeleteGroupTarget(sg)}
                        aria-label={`Delete ${sg.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>

                  {/* Predicate Summary Pills */}
                  <div className="flex flex-wrap gap-1.5">
                    {(sg.predicates?.departmentIds || []).map((id) => (
                      <Badge key={`d-${id}`} variant="secondary" className="text-[10px]">
                        Dept: {deptNameMap.get(id) || id}
                      </Badge>
                    ))}
                    {(sg.predicates?.branchIds || []).map((id) => (
                      <Badge key={`b-${id}`} variant="secondary" className="text-[10px]">
                        Branch: {branchNameMap.get(id) || id}
                      </Badge>
                    ))}
                    {(sg.predicates?.employmentTypes || []).map((et) => (
                      <Badge key={`et-${et}`} variant="secondary" className="text-[10px]">
                        Type: {formatLabel(et)}
                      </Badge>
                    ))}
                    {(sg.predicates?.workModes || []).map((wm) => (
                      <Badge key={`wm-${wm}`} variant="secondary" className="text-[10px]">
                        Mode: {formatLabel(wm)}
                      </Badge>
                    ))}
                    {(sg.predicates?.locations || []).map((loc) => (
                      <Badge key={`loc-${loc}`} variant="secondary" className="text-[10px]">
                        Loc: {loc}
                      </Badge>
                    ))}
                    {sg.predicates?.minTenureDays !== null &&
                      sg.predicates?.minTenureDays !== undefined && (
                        <Badge variant="secondary" className="text-[10px]">
                          Tenure &ge; {sg.predicates.minTenureDays}d
                        </Badge>
                      )}
                  </div>

                  {/* Policy Bindings Badges */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-border/60">
                    {(sg.policyBindings?.roleIds || []).map((rid) => (
                      <Badge
                        key={`r-${rid}`}
                        className="text-[10px] bg-primary/10 text-primary hover:bg-primary/15 border border-primary/20 gap-1"
                      >
                        <ShieldCheck className="h-3 w-3" /> {roleNameMap.get(rid) || "Role"}
                      </Badge>
                    ))}
                    {(sg.policyBindings?.approvalWorkflowIds || []).map((wid) => (
                      <Badge
                        key={`w-${wid}`}
                        className="text-[10px] bg-blue-500/10 text-blue-700 hover:bg-blue-500/15 border border-blue-500/20 gap-1"
                      >
                        <GitBranch className="h-3 w-3" /> {workflowNameMap.get(wid) || "Workflow"}
                      </Badge>
                    ))}
                    {(sg.policyBindings?.assetKitNames || []).map((kit) => (
                      <Badge
                        key={`k-${kit}`}
                        className="text-[10px] bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/15 border border-emerald-500/20 gap-1"
                      >
                        <Laptop className="h-3 w-3" /> {kit}
                      </Badge>
                    ))}
                    {(sg.policyBindings?.lmsPlanIds || []).map((lid) => (
                      <Badge
                        key={`l-${lid}`}
                        className="text-[10px] bg-amber-500/10 text-amber-700 hover:bg-amber-500/15 border border-amber-500/20 gap-1"
                      >
                        <GraduationCap className="h-3 w-3" /> {lmsNameMap.get(lid) || "LMS Plan"}
                      </Badge>
                    ))}
                    {sg.policyBindings?.scimGroupSync !== false && (
                      <Badge
                        variant="outline"
                        className="text-[10px] border-violet-500/40 text-violet-700 dark:text-violet-300"
                      >
                        SCIM 2.0 Synced
                      </Badge>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Section 2: Implicit Org Roles Simulator + OOO Approval Delegation Manager */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* OOO Approval Delegation Manager */}
        <Card className="xl:col-span-7 border border-border/80 rounded-xl bg-card shadow-xs">
          <CardHeader>
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-primary" />
              Out-of-Office (OOO) Approval Delegations
            </CardTitle>
            <CardDescription className="text-xs">
              Configure automatic approval handoffs when managers are out of office or on an approved Leave Request.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-xl border border-border/70 bg-muted/20 p-3.5 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Primary Approver / Manager *</Label>
                  <Select value={delManagerId} onValueChange={setDelManagerId}>
                    <SelectTrigger className="h-9 text-xs bg-background">
                      <SelectValue placeholder="Select manager..." />
                    </SelectTrigger>
                    <SelectContent>
                      {(optionsData?.employees || []).map((e) => (
                        <SelectItem key={e.id} value={e.id}>
                          {e.fullName} ({e.employeeCode})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Backup Delegate *</Label>
                  <Select value={delDelegateId} onValueChange={setDelDelegateId}>
                    <SelectTrigger className="h-9 text-xs bg-background">
                      <SelectValue placeholder="Select backup delegate..." />
                    </SelectTrigger>
                    <SelectContent>
                      {(optionsData?.employees || [])
                        .filter((e) => e.id !== delManagerId)
                        .map((e) => (
                          <SelectItem key={e.id} value={e.id}>
                            {e.fullName} ({e.employeeCode})
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Start Date</Label>
                  <DatePickerInput
                    value={delStartDate}
                    onChange={(e) => setDelStartDate(e.target.value)}
                    className="h-9 text-xs bg-background"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">End Date</Label>
                  <DatePickerInput
                    value={delEndDate}
                    onChange={(e) => setDelEndDate(e.target.value)}
                    className="h-9 text-xs bg-background"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <Input
                  value={delReason}
                  onChange={(e) => setDelReason(e.target.value)}
                  placeholder="Delegation note (e.g. PTO Backup)"
                  className="h-9 text-xs bg-background"
                />
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-xs cursor-pointer">
                    <Switch checked={delAutoLeave} onCheckedChange={setDelAutoLeave} />
                    <span>Auto-trigger on Approved Leave</span>
                  </label>
                  <Button
                    type="button"
                    size="sm"
                    disabled={!delManagerId || !delDelegateId || createDelegationMutation.isPending}
                    onClick={() => createDelegationMutation.mutate()}
                    className="text-xs gap-1"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Rule
                  </Button>
                </div>
              </div>
            </div>

            {isDelegationsError ? (
              <div
                role="alert"
                className="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm text-destructive"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span className="font-medium">
                    {(delegationsError as any)?.response?.data?.error ||
                      (delegationsError as any)?.message ||
                      "Failed to load OOO delegation rules."}
                  </span>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => refetchDelegations()}
                  className="min-h-11 px-4 border-destructive/40 text-destructive hover:bg-destructive/10 text-xs font-semibold gap-1.5"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Retry
                </Button>
              </div>
            ) : loadingDelegations ? (
              <div className="text-xs text-muted-foreground text-center py-4">
                Loading OOO delegation rules...
              </div>
            ) : delegations.length === 0 ? (
              <div className="text-xs text-muted-foreground text-center py-4 border border-dashed border-border rounded-lg">
                No OOO delegation rules configured. Managers on approved leave will auto-escalate to their skip-level manager.
              </div>
            ) : (
              <div className="divide-y divide-border/70 rounded-xl border border-border/70">
                {delegations.map((d) => (
                  <div
                    key={d.id}
                    className="p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 font-semibold">
                        <span>{d.manager?.fullName || d.managerId}</span>
                        <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                        <span className="text-primary">{d.delegate?.fullName || d.delegateId}</span>
                        {d.isCurrentlyActive && (
                          <Badge className="text-[10px] bg-emerald-500/15 text-emerald-700 border border-emerald-500/30">
                            Active Today
                          </Badge>
                        )}
                        {d.managerOnApprovedLeaveToday && (
                          <Badge variant="outline" className="text-[10px] border-amber-500/50 text-amber-700">
                            On Approved Leave
                          </Badge>
                        )}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {d.startDate} to {d.endDate}
                        {d.autoTriggerOnLeave ? " · Auto-hands off on approved leave" : ""}
                        {d.reason ? ` · ${d.reason}` : ""}
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="min-h-11 min-w-11 text-destructive hover:text-destructive"
                      onClick={() => setDeleteDelegationTarget(d)}
                      aria-label="Revoke OOO Delegation"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Live Implicit Org Role Approver Resolver */}
        <Card className="xl:col-span-5 border border-border/80 rounded-xl bg-card shadow-xs">
          <CardHeader>
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-primary" />
              Implicit Org Role &amp; Delegation Tester
            </CardTitle>
            <CardDescription className="text-xs">
              Verify live org-graph traversal (`manager`, `skip_level_manager`, `department_head`, `hrbp`) and automatic OOO / Leave handoff trails.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3.5">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Subject Employee</Label>
              <Select value={simEmployeeId} onValueChange={setSimEmployeeId}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Choose employee to trace..." />
                </SelectTrigger>
                <SelectContent>
                  {(optionsData?.employees || []).map((e) => (
                    <SelectItem key={e.id} value={e.id}>
                      {e.fullName} ({e.employeeCode})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Implicit Org Role</Label>
              <Select value={simRole} onValueChange={(v: any) => setSimRole(v)}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="manager">Direct Reporting Manager</SelectItem>
                  <SelectItem value="skip_level_manager">Skip-Level (L2) Manager</SelectItem>
                  <SelectItem value="department_head">Department Head</SelectItem>
                  <SelectItem value="hrbp">HR Business Partner (HRBP)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button
              type="button"
              size="sm"
              className="w-full text-xs gap-1.5"
              disabled={!simEmployeeId || resolveApproverMutation.isPending}
              onClick={() => resolveApproverMutation.mutate()}
            >
              <GitBranch className="h-3.5 w-3.5" />
              {resolveApproverMutation.isPending ? "Tracing Graph..." : "Resolve Effective Approver"}
            </Button>

            {simResult && (
              <div className="rounded-xl border border-border/80 bg-muted/20 p-3.5 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold">Resolution Result</span>
                  {simResult.effectiveApprover ? (
                    <Badge
                      className={
                        simResult.delegated
                          ? "bg-amber-500/15 text-amber-700 border border-amber-500/30 text-[10px]"
                          : "bg-emerald-500/15 text-emerald-700 border border-emerald-500/30 text-[10px]"
                      }
                    >
                      {simResult.delegated ? "Delegated (OOO / Leave)" : "Direct Match"}
                    </Badge>
                  ) : (
                    <Badge variant="destructive" className="text-[10px]">
                      Unresolved
                    </Badge>
                  )}
                </div>

                {simResult.effectiveApprover ? (
                  <>
                    <div className="rounded-lg bg-background border border-border/70 p-2.5 space-y-1">
                      <div className="text-[11px] text-muted-foreground">Effective Approver</div>
                      <div className="font-bold text-sm flex items-center gap-1.5">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        {simResult.effectiveApprover.fullName}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {simResult.effectiveApprover.email}
                        {simResult.effectiveApprover.designationName
                          ? ` · ${simResult.effectiveApprover.designationName}`
                          : ""}
                      </div>
                    </div>
                    {simResult.delegationTrail?.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-semibold text-muted-foreground">
                          Delegation Audit Trail
                        </div>
                        {simResult.delegationTrail.map((step: any) => (
                          <div
                            key={step.step}
                            className="rounded-md border border-amber-500/30 bg-amber-500/5 p-2 text-[11px]"
                          >
                            <div className="font-semibold">
                              Step {step.step}: {step.fromName} &rarr; {step.toName}
                            </div>
                            <div className="text-muted-foreground mt-0.5">{step.reason}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" />
                    No active employee found for implicit role &ldquo;{simResult.implicitRole}&rdquo;.
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
      {/* Destructive Delete Confirmation Dialogs (P3-CA04-003) */}
      <AlertDialog
        open={Boolean(deleteGroupTarget)}
        onOpenChange={(open) => !open && setDeleteGroupTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Supergroup &quot;{deleteGroupTarget?.name}&quot;?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes this dynamic rule and detaches its downstream RBAC, Asset Kit, LMS, and SCIM 2.0 group bindings.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-11">Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="min-h-11 bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleteGroupMutation.isPending}
              onClick={() => deleteGroupTarget && deleteGroupMutation.mutate(deleteGroupTarget.id)}
            >
              {deleteGroupMutation.isPending ? "Deleting..." : "Delete Supergroup"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={Boolean(deleteDelegationTarget)}
        onOpenChange={(open) => !open && setDeleteDelegationTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Revoke OOO Approval Delegation?</AlertDialogTitle>
            <AlertDialogDescription>
              Approvals from{" "}
              <strong>{deleteDelegationTarget?.manager?.fullName || deleteDelegationTarget?.managerId}</strong>{" "}
              will no longer automatically route to{" "}
              <strong>{deleteDelegationTarget?.delegate?.fullName || deleteDelegationTarget?.delegateId}</strong>.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-11">Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="min-h-11 bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleteDelegationMutation.isPending}
              onClick={() =>
                deleteDelegationTarget && deleteDelegationMutation.mutate(deleteDelegationTarget.id)
              }
            >
              {deleteDelegationMutation.isPending ? "Revoking..." : "Revoke Delegation"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
