"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, unwrapArray } from "@/lib/api";
import { HrHubTabLoader, HrSubTabBar } from "@/src/app/(workspace)/hr/_shared/use-hr-hub-tab";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import { EmptyState } from "@/components/system-states/empty-state";
import { toast } from "sonner";
import {
  Layers,
  Users,
  Building2,
  Plus,
  Pencil,
  Search,
  Briefcase,
  Loader2,
  ArrowUpRight,
} from "lucide-react";

const ManagerChangesPage = dynamic(() => import("../manager-changes/page"), {
  ssr: false,
  loading: () => <HrHubTabLoader label="Loading Reporting Manager Changes..." />,
});

type GradesSubTab = "pay-grades" | "grades" | "manager-changes";

export default function OrganizationGradesTab({
  initialSubTab = "pay-grades",
}: {
  initialSubTab?: GradesSubTab;
}) {
  const queryClient = useQueryClient();
  const [subTab, setSubTab] = useState<GradesSubTab>(initialSubTab);
  const [gradeCode, setGradeCode] = useState("");
  const [gradeName, setGradeName] = useState("");
  const [gradeRank, setGradeRank] = useState("1");
  const [gradeMinCtc, setGradeMinCtc] = useState("400000");
  const [gradeMaxCtc, setGradeMaxCtc] = useState("900000");
  const [editingGradeId, setEditingGradeId] = useState<string | null>(null);

  const { data: jobGrades = [], isLoading: loadingJobGrades } = useQuery<any[]>({
    queryKey: ["wave4-job-grades"],
    queryFn: async () => {
      const res: any = await api.get("/hr/wave4/job-grades");
      return Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
    },
    enabled: subTab === "pay-grades",
  });

  const saveJobGradeMut = useMutation({
    mutationFn: async () => {
      const payload = {
        code: gradeCode.trim().toUpperCase(),
        name: gradeName.trim(),
        rank: Number(gradeRank) || 1,
        minCtc: Number(gradeMinCtc) || 0,
        maxCtc: Number(gradeMaxCtc) || 0,
        currency: "INR",
      };
      if (editingGradeId) {
        return api.put(`/hr/wave4/job-grades/${editingGradeId}`, payload);
      }
      return api.post("/hr/wave4/job-grades", payload);
    },
    onSuccess: () => {
      toast.success(editingGradeId ? "Job grade updated." : "Job grade created.");
      setEditingGradeId(null);
      setGradeCode("");
      setGradeName("");
      setGradeRank("1");
      queryClient.invalidateQueries({ queryKey: ["wave4-job-grades"] });
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Failed to save job grade."),
  });

  const deleteJobGradeMut = useMutation({
    mutationFn: async (id: string) => api.delete(`/hr/wave4/job-grades/${id}`),
    onSuccess: () => {
      toast.success("Job grade deleted.");
      queryClient.invalidateQueries({ queryKey: ["wave4-job-grades"] });
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Failed to delete job grade."),
  });
  const [search, setSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<any | null>(null);
  const [form, setForm] = useState({
    name: "",
    departmentId: "none",
    description: "",
    status: "active" as "active" | "inactive",
  });

  const { data: designations = [], isLoading: loadingDesigs } = useQuery({
    queryKey: ["org-grades-designations"],
    queryFn: async () => {
      const res = await api.get("/hr/organization/designations", { params: { limit: 250 } });
      return unwrapArray<any>(res);
    },
    enabled: subTab === "grades",
  });

  const { data: departments = [] } = useQuery({
    queryKey: ["org-grades-departments"],
    queryFn: async () => {
      const res = await api.get("/hr/organization/departments", { params: { limit: 150 } });
      return unwrapArray<any>(res);
    },
    enabled: subTab === "grades",
  });

  const { data: employees = [], isLoading: loadingEmps } = useQuery({
    queryKey: ["org-grades-employees"],
    queryFn: async () => {
      try {
        const res = await api.get("/hr/employees", { params: { limit: 500 } });
        const list = unwrapArray<any>(res);
        if (list.length > 0) return list;
      } catch {}
      try {
        const res = await api.get("/employees", { params: { limit: 500 } });
        return unwrapArray<any>(res);
      } catch {
        return [];
      }
    },
    enabled: subTab === "grades",
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        name: form.name.trim(),
        departmentId: form.departmentId === "none" ? null : form.departmentId,
        description: form.description.trim() || undefined,
        status: form.status,
      };
      if (editing?.id) {
        return api.put(`/hr/organization/designations/${editing.id}`, payload);
      }
      return api.post("/hr/organization/designations", payload);
    },
    onSuccess: () => {
      toast.success(editing ? "Job level / grade updated" : "Job level / grade created");
      queryClient.invalidateQueries({ queryKey: ["org-grades-designations"] });
      setModalOpen(false);
      setEditing(null);
      setForm({ name: "", departmentId: "none", description: "", status: "active" });
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.error || err?.message || "Failed to save grade / level"),
  });

  const empStatsByDesig = useMemo(() => {
    const map = new Map<string, { count: number; managers: number }>();
    for (const emp of employees) {
      const key = emp.designationId || emp.designation?.id || emp.position || "";
      if (!key) continue;
      const cur = map.get(key) || { count: 0, managers: 0 };
      cur.count += 1;
      if (emp.managerId) cur.managers += 1;
      map.set(key, cur);
    }
    return map;
  }, [employees]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return designations
      .map((d: any) => {
        const stats = empStatsByDesig.get(d.id) || empStatsByDesig.get(d.name) || { count: 0, managers: 0 };
        return {
          ...d,
          headcount: stats.count,
          withManagerCount: stats.managers,
        };
      })
      .filter((d: any) => {
        if (deptFilter !== "all" && (d.departmentId || d.department?.id) !== deptFilter) return false;
        if (!q) return true;
        return (
          String(d.name || "").toLowerCase().includes(q) ||
          String(d.description || "").toLowerCase().includes(q) ||
          String(d.department?.name || "").toLowerCase().includes(q)
        );
      });
  }, [designations, empStatsByDesig, search, deptFilter]);

  const totalMappedEmployees = rows.reduce((s: number, r: any) => s + r.headcount, 0);
  const coveredDepartments = new Set(rows.map((r: any) => r.department?.id || r.departmentId).filter(Boolean)).size;
  const activeLevels = designations.filter((d: any) => (d.status || "active") === "active").length;

  const openCreate = () => {
    setEditing(null);
    setForm({ name: "", departmentId: "none", description: "", status: "active" });
    setModalOpen(true);
  };

  const openEdit = (row: any) => {
    setEditing(row);
    setForm({
      name: row.name || "",
      departmentId: row.departmentId || row.department?.id || "none",
      description: row.description || "",
      status: row.status === "inactive" ? "inactive" : "active",
    });
    setModalOpen(true);
  };

  return (
    <div className="space-y-5">
      <HrSubTabBar
        items={[
          { id: "pay-grades" as const, label: "Job Grades (Pay Bands)" },
          { id: "grades" as const, label: "Designation Levels" },
          { id: "manager-changes" as const, label: "Reporting Manager Changes" },
        ]}
        active={subTab}
        onChange={setSubTab}
        extra={
          subTab === "grades" ? (
            <div className="flex items-center gap-2">
              <Button asChild variant="outline" size="sm" className="h-8 text-xs">
                <Link href="/hr/payroll/people?tab=salaries">
                  Salary Bands <ArrowUpRight className="ml-1 h-3.5 w-3.5" />
                </Link>
              </Button>
              <Button size="sm" className="h-8 text-xs" onClick={openCreate}>
                <Plus className="mr-1.5 h-3.5 w-3.5" />
                Add Job Level / Grade
              </Button>
            </div>
          ) : null
        }
      />

      {subTab === "pay-grades" ? (
        <div className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {editingGradeId ? "Edit Job Grade & CTC Band" : "Add Job Grade & CTC Band"}
              </CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-6 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Code *</Label>
                <Input
                  value={gradeCode}
                  onChange={(e) => setGradeCode(e.target.value.toUpperCase())}
                  placeholder="L1"
                  className="min-h-11 text-base font-mono"
                />
              </div>
              <div className="md:col-span-2 space-y-1">
                <Label className="text-xs font-semibold">Grade Name *</Label>
                <Input
                  value={gradeName}
                  onChange={(e) => setGradeName(e.target.value)}
                  placeholder="Associate / Junior"
                  className="min-h-11 text-base"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Rank</Label>
                <Input
                  type="number"
                  min={1}
                  value={gradeRank}
                  onChange={(e) => setGradeRank(e.target.value)}
                  className="min-h-11 text-base"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Min CTC (INR)</Label>
                <Input
                  type="number"
                  min={0}
                  value={gradeMinCtc}
                  onChange={(e) => setGradeMinCtc(e.target.value)}
                  className="min-h-11 text-base"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Max CTC (INR)</Label>
                <Input
                  type="number"
                  min={0}
                  value={gradeMaxCtc}
                  onChange={(e) => setGradeMaxCtc(e.target.value)}
                  className="min-h-11 text-base"
                />
              </div>
              <div className="md:col-span-6 flex items-center gap-2 justify-end">
                {editingGradeId && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setEditingGradeId(null);
                      setGradeCode("");
                      setGradeName("");
                    }}
                  >
                    Cancel Edit
                  </Button>
                )}
                <Button
                  type="button"
                  disabled={saveJobGradeMut.isPending || !gradeCode.trim() || !gradeName.trim()}
                  onClick={() => saveJobGradeMut.mutate()}
                >
                  {saveJobGradeMut.isPending && <Loader2 className="size-4 animate-spin mr-1.5" />}
                  {editingGradeId ? "Update Job Grade" : "Create Job Grade"}
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Configured Job Grades ({jobGrades.length})</CardTitle>
            </CardHeader>
            <CardContent className="divide-y">
              {loadingJobGrades ? (
                <div className="py-6 text-xs text-muted-foreground">Loading job grades...</div>
              ) : jobGrades.length === 0 ? (
                <div className="py-6 text-xs text-muted-foreground">
                  No pay-banded job grades configured yet. Create your first grade above (e.g. L1, L2, M1).
                </div>
              ) : (
                jobGrades.map((g: any) => (
                  <div key={g.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="font-mono">{g.code}</Badge>
                        <span className="font-semibold text-sm">{g.name}</span>
                        <span className="text-xs text-muted-foreground">Rank #{g.rank}</span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        CTC Band: ₹{Number(g.minCtc || 0).toLocaleString("en-IN")} – ₹{Number(g.maxCtc || 0).toLocaleString("en-IN")} ({g.currency || "INR"})
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setEditingGradeId(g.id);
                          setGradeCode(g.code || "");
                          setGradeName(g.name || "");
                          setGradeRank(String(g.rank || 1));
                          setGradeMinCtc(String(g.minCtc ?? 0));
                          setGradeMaxCtc(String(g.maxCtc ?? 0));
                        }}
                      >
                        <Pencil className="size-3.5 mr-1" /> Edit
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="text-rose-600"
                        disabled={deleteJobGradeMut.isPending}
                        onClick={() => deleteJobGradeMut.mutate(g.id)}
                      >
                        Delete
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      ) : subTab === "manager-changes" ? (
        <ManagerChangesPage />
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard label="Job Levels / Grades" value={designations.length} icon={<Layers className="h-5 w-5 text-primary" />} />
            <StatCard label="Active Grades" value={activeLevels} icon={<Briefcase className="h-5 w-5 text-emerald-500" />} />
            <StatCard label="Mapped Employees" value={totalMappedEmployees} icon={<Users className="h-5 w-5 text-blue-500" />} />
            <StatCard label="Departments Covered" value={coveredDepartments} icon={<Building2 className="h-5 w-5 text-amber-500" />} />
          </div>

          <Card>
            <CardHeader className="pb-3 border-b">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <CardTitle className="text-base font-semibold">Pay Grades &amp; Job Level Matrix</CardTitle>
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="relative">
                    <Search className="h-4 w-4 absolute left-2.5 top-2.5 text-muted-foreground" />
                    <Input
                      placeholder="Search grade, role, band..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="pl-8 h-9 w-56 text-xs"
                    />
                  </div>
                  <Select value={deptFilter} onValueChange={setDeptFilter}>
                    <SelectTrigger className="h-9 w-44 text-xs">
                      <SelectValue placeholder="All Departments" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Departments</SelectItem>
                      {departments.map((dept: any) => (
                        <SelectItem key={dept.id} value={dept.id}>
                          {dept.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {loadingDesigs || loadingEmps ? (
                <div className="p-10 flex items-center justify-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin text-primary" /> Loading job levels...
                </div>
              ) : rows.length === 0 ? (
                <EmptyState
                  compact
                  title="No job levels or grades found"
                  description="Create your first job level or grade to organize designations, reporting lines, and salary bands."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/40 text-xs font-medium text-muted-foreground border-b">
                      <tr>
                        <th className="py-3 px-4 text-left">Grade / Job Level</th>
                        <th className="py-3 px-4 text-left">Department</th>
                        <th className="py-3 px-4 text-left">Band Notes / Scope</th>
                        <th className="py-3 px-4 text-center">Employees</th>
                        <th className="py-3 px-4 text-left">Status</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {rows.map((row: any) => (
                        <tr key={row.id} className="hover:bg-muted/30">
                          <td className="py-3 px-4 font-semibold">{row.name}</td>
                          <td className="py-3 px-4 text-xs text-muted-foreground">
                            {row.department?.name || "All Departments"}
                          </td>
                          <td className="py-3 px-4 text-xs text-muted-foreground max-w-sm truncate" title={row.description}>
                            {row.description || "Standard role grade"}
                          </td>
                          <td className="py-3 px-4 text-center tabular-nums font-medium">
                            <Badge variant="secondary" className="text-xs">
                              {row.headcount}
                            </Badge>
                          </td>
                          <td className="py-3 px-4">
                            <Badge variant={row.status === "inactive" ? "secondary" : "default"} className="capitalize text-xs">
                              {row.status || "active"}
                            </Badge>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => openEdit(row)}>
                              <Pencil className="h-3 w-3 mr-1" /> Edit
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          <Dialog open={modalOpen} onOpenChange={setModalOpen}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>{editing ? "Edit Job Level / Grade" : "Create Job Level / Grade"}</DialogTitle>
                <DialogDescription>
                  Grades map directly to organizational designations and reporting structure levels.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-2">
                <div className="space-y-1.5">
                  <Label>Grade / Designation Title *</Label>
                  <Input
                    placeholder="e.g. L5 — Senior Software Engineer"
                    value={form.name}
                    onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>Department</Label>
                    <Select
                      value={form.departmentId}
                      onValueChange={(val) => setForm((p) => ({ ...p, departmentId: val }))}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="All Departments" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Cross-Functional / All</SelectItem>
                        {departments.map((dept: any) => (
                          <SelectItem key={dept.id} value={dept.id}>
                            {dept.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Status</Label>
                    <Select
                      value={form.status}
                      onValueChange={(val) => setForm((p) => ({ ...p, status: val as "active" | "inactive" }))}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="active">Active</SelectItem>
                        <SelectItem value="inactive">Inactive</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label>Grade Scope / Band Description</Label>
                  <Textarea
                    rows={3}
                    placeholder="e.g. Pay Band G5, IC track, reports to Engineering Manager..."
                    value={form.description}
                    onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                  />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setModalOpen(false)}>
                  Cancel
                </Button>
                <Button
                  onClick={() => saveMutation.mutate()}
                  disabled={!form.name.trim() || saveMutation.isPending}
                >
                  {saveMutation.isPending ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> Saving...
                    </>
                  ) : editing ? (
                    "Save Changes"
                  ) : (
                    "Create Level"
                  )}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      )}
    </div>
  );
}
