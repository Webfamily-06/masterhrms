"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Link } from "@/src/lib/router-compat";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { toast } from "sonner";

export default function HrSuccessionSkillsPage() {
  const queryClient = useQueryClient();
  const [roleOpen, setRoleOpen] = useState(false);
  const [nomRole, setNomRole] = useState<any>(null);
  const [skillOpen, setSkillOpen] = useState(false);
  const [assessOpen, setAssessOpen] = useState(false);

  // Critical role form
  const [roleTitle, setRoleTitle] = useState("");
  const [roleDeptId, setRoleDeptId] = useState("");
  const [roleIncumbentId, setRoleIncumbentId] = useState("");
  const [roleRisk, setRoleRisk] = useState("high");

  // Nomination form
  const [nomEmpId, setNomEmpId] = useState("");
  const [nomHorizon, setNomHorizon] = useState("ready_now");
  const [nomPlan, setNomPlan] = useState("");

  // Skill & assessment forms
  const [skillName, setSkillName] = useState("");
  const [skillCat, setSkillCat] = useState("technical");
  const [assessEmpId, setAssessEmpId] = useState("");
  const [assessSkillId, setAssessSkillId] = useState("");
  const [assessCurrent, setAssessCurrent] = useState("3");
  const [assessTarget, setAssessTarget] = useState("5");

  const { data: overviewRes, isLoading, error } = useQuery<any>({
    queryKey: ["hr-succession-skills"],
    queryFn: async () => {
      const res: any = await api.get("/hr/succession-skills/overview");
      return res?.data || res || {};
    },
    retry: false,
  });

  const addonLocked = (error as any)?.status === 403 || (error as any)?.code === "ADDON_REQUIRED";
  const bench = overviewRes?.benchMetrics || { totalRoles: 0, readyNowCovered: 0, benchStrengthPct: 0, highRiskUncovered: 0 };
  const stats = overviewRes?.stats || { totalSkills: 0, totalAssessments: 0, criticalSkillGaps: 0 };
  const criticalRoles: any[] = Array.isArray(overviewRes?.criticalRoles) ? overviewRes.criticalRoles : [];
  const skills: any[] = Array.isArray(overviewRes?.skills) ? overviewRes.skills : [];
  const assessments: any[] = Array.isArray(overviewRes?.assessments) ? overviewRes.assessments : [];
  const departments: any[] = Array.isArray(overviewRes?.departments) ? overviewRes.departments : [];
  const employees: any[] = Array.isArray(overviewRes?.employees) ? overviewRes.employees : [];

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["hr-succession-skills"] });

  const addRoleMut = useMutation({
    mutationFn: async () =>
      api.post("/hr/succession-skills/critical-roles", {
        roleTitle,
        departmentId: roleDeptId || undefined,
        incumbentEmployeeId: roleIncumbentId || undefined,
        riskOfLoss: roleRisk,
      }),
    onSuccess: () => {
      toast.success("Critical role added to succession registry.");
      setRoleOpen(false);
      setRoleTitle("");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to add critical role."),
  });

  const nomMut = useMutation({
    mutationFn: async () =>
      api.post(`/hr/succession-skills/critical-roles/${nomRole.id}/nominate`, {
        candidateEmployeeId: nomEmpId,
        readinessHorizon: nomHorizon,
        developmentPlanNotes: nomPlan,
      }),
    onSuccess: () => {
      toast.success("Successor nominated.");
      setNomRole(null);
      setNomEmpId("");
      setNomPlan("");
      invalidate();
    },
  });

  const addSkillMut = useMutation({
    mutationFn: async () => api.post("/hr/succession-skills/skills", { name: skillName, category: skillCat }),
    onSuccess: () => {
      toast.success("Competency skill added.");
      setSkillOpen(false);
      setSkillName("");
      invalidate();
    },
  });

  const assessMut = useMutation({
    mutationFn: async () =>
      api.post("/hr/succession-skills/assessments", {
        employeeId: assessEmpId,
        skillId: assessSkillId,
        currentLevel: Number(assessCurrent),
        targetLevel: Number(assessTarget),
      }),
    onSuccess: () => {
      toast.success("Skill proficiency assessment saved.");
      setAssessOpen(false);
      invalidate();
    },
  });

  return (
    <div className="p-4 lg:p-6 space-y-6 max-w-7xl mx-auto">
      <PageHeader
        title="Succession Planning & Skills Matrix"
        description="Track leadership bench strength across mission-critical roles, nominate Ready-Now successors, and close organization-wide competency gaps."
        actions={
          !addonLocked && (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => setSkillOpen(true)}><i className="ph ph-star mr-1.5" />Add Skill</Button>
              <Button variant="outline" size="sm" disabled={skills.length === 0} onClick={() => { setAssessSkillId(skills[0]?.id || ""); setAssessOpen(true); }}><i className="ph ph-sliders mr-1.5" />Assess Skill</Button>
              <Button variant="primary" size="sm" onClick={() => setRoleOpen(true)}><i className="ph ph-crown mr-1.5" />Add Critical Role</Button>
            </div>
          )
        }
      />

      {addonLocked ? (
        <Alert variant="warning">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span>Activate the <code>succession-skills</code> add-on from the App Marketplace to unlock bench-strength &amp; skills matrix tracking.</span>
            <Link href="/tenant/addon"><Button size="sm" variant="primary">Open Marketplace</Button></Link>
          </div>
        </Alert>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Bench Strength</p>
                  <p className="text-2xl font-bold text-primary mt-1">{bench.benchStrengthPct}%</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{bench.readyNowCovered}/{bench.totalRoles} Ready-Now</p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center"><i className="ph ph-crown text-xl" /></div>
              </CardContent>
            </Card>
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">High-Risk Uncovered</p>
                  <p className={`text-2xl font-bold mt-1 ${bench.highRiskUncovered > 0 ? "text-rose-600" : "text-emerald-600"}`}>{bench.highRiskUncovered}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Needs immediate successor</p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-rose-500/10 text-rose-600 flex items-center justify-center"><i className="ph ph-warning-circle text-xl" /></div>
              </CardContent>
            </Card>
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Skills Tracked</p>
                  <p className="text-2xl font-bold text-foreground mt-1">{stats.totalSkills}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{stats.totalAssessments} employee ratings</p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-sky-500/10 text-sky-600 flex items-center justify-center"><i className="ph ph-blueprint text-xl" /></div>
              </CardContent>
            </Card>
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Critical Skill Gaps</p>
                  <p className="text-2xl font-bold text-amber-600 mt-1">{stats.criticalSkillGaps}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">LMS upskilling priorities</p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center"><i className="ph ph-graduation-cap text-xl" /></div>
              </CardContent>
            </Card>
          </div>

          {isLoading ? (
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs"><CardContent className="p-8 text-center text-muted-foreground text-sm">Loading succession matrix...</CardContent></Card>
          ) : (
            <div className="space-y-6">
              <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                <CardHeader><CardTitle className="text-base font-semibold">Mission-Critical Roles &amp; Nominated Successors</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  {criticalRoles.length === 0 ? (
                    <p className="text-xs text-muted-foreground text-center py-6">No critical leadership roles defined yet.</p>
                  ) : (
                    criticalRoles.map((r) => (
                      <div key={r.id} className="p-4 rounded-xl border border-border/80 space-y-2.5">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-semibold text-sm text-foreground">{r.roleTitle}</span>
                              <Badge variant={r.riskOfLoss === "high" ? "warning" : "soft"}>Loss Risk: {r.riskOfLoss}</Badge>
                              {r.department?.name && <Badge variant="info">{r.department.name}</Badge>}
                            </div>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              Incumbent: {r.incumbent ? `${r.incumbent.firstName} ${r.incumbent.lastName}` : "Vacant / TBD"}
                            </p>
                          </div>
                          <Button size="xs" variant="outline" onClick={() => setNomRole(r)}>+ Nominate Successor</Button>
                        </div>
                        {Array.isArray(r.nominations) && r.nominations.length > 0 && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            {r.nominations.map((n: any) => (
                              <div key={n.id} className="px-3 py-1.5 rounded-lg bg-muted/50 text-xs flex items-center gap-2">
                                <span className="font-medium">{n.candidate?.firstName} {n.candidate?.lastName}</span>
                                <Badge variant={n.readinessHorizon === "ready_now" ? "success" : "info"}>
                                  {String(n.readinessHorizon).replace(/_/g, " ")}
                                </Badge>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>

              <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                <CardHeader>
                  <CardTitle className="text-base font-semibold">Employee Competency &amp; Skill Gap Register</CardTitle>
                  <CardDescription className="text-xs">Current proficiency vs target role benchmark (1–5 scale).</CardDescription>
                </CardHeader>
                <CardContent>
                  {assessments.length === 0 ? (
                    <p className="text-xs text-muted-foreground text-center py-6">No skill assessments recorded yet.</p>
                  ) : (
                    <div className="overflow-x-auto border border-border/80 rounded-lg">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="border-b border-border/80">
                            <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-left">Employee</th>
                            <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-left">Skill</th>
                            <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-right">Current / Target</th>
                            <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-left">Readiness</th>
                          </tr>
                        </thead>
                        <tbody>
                          {assessments.map((a) => (
                            <tr key={a.id} className="border-b border-border/60 hover:bg-muted/40">
                              <td className="p-2.5 font-medium">{a.employee?.firstName} {a.employee?.lastName}</td>
                              <td className="p-2.5">{a.skill?.name} <span className="text-muted-foreground">({a.skill?.category})</span></td>
                              <td className="p-2.5 text-right font-semibold">{a.currentLevel} / {a.targetLevel}</td>
                              <td className="p-2.5">
                                <Badge variant={a.gapInfo?.status === "proficient" ? "success" : a.gapInfo?.status === "developing" ? "info" : "warning"}>
                                  {a.gapInfo?.gap === 0 ? "Proficient" : `Gap -${a.gapInfo?.gap}`}
                                </Badge>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )}
        </>
      )}

      <Dialog open={roleOpen} onOpenChange={setRoleOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add Mission-Critical Role</DialogTitle></DialogHeader>
          <div className="space-y-3 py-2">
            <input value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} placeholder="VP Plant Operations" className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
            <div className="grid grid-cols-2 gap-2.5">
              <select value={roleDeptId} onChange={(e) => setRoleDeptId(e.target.value)} className="rounded-lg border border-border bg-background px-3 py-2 text-sm"><option value="">Department...</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
              <select value={roleRisk} onChange={(e) => setRoleRisk(e.target.value)} className="rounded-lg border border-border bg-background px-3 py-2 text-sm"><option value="high">High Risk of Loss</option><option value="medium">Medium Risk</option><option value="low">Low Risk</option></select>
            </div>
            <select value={roleIncumbentId} onChange={(e) => setRoleIncumbentId(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"><option value="">Current Incumbent (Optional)</option>{employees.map((e) => <option key={e.id} value={e.id}>{e.employeeCode} — {e.firstName} {e.lastName}</option>)}</select>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRoleOpen(false)}>Cancel</Button>
            <Button variant="primary" disabled={!roleTitle.trim() || addRoleMut.isPending} onClick={() => addRoleMut.mutate()}>Save Role</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(nomRole)} onOpenChange={(o) => !o && setNomRole(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Nominate Successor — {nomRole?.roleTitle}</DialogTitle></DialogHeader>
          <div className="space-y-3 py-2">
            <select value={nomEmpId} onChange={(e) => setNomEmpId(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"><option value="">Select successor candidate...</option>{employees.map((e) => <option key={e.id} value={e.id}>{e.employeeCode} — {e.firstName} {e.lastName}</option>)}</select>
            <select value={nomHorizon} onChange={(e) => setNomHorizon(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm">
              <option value="ready_now">Ready Now</option>
              <option value="1_2_years">Ready in 1–2 Years</option>
              <option value="2_plus_years">Ready in 2+ Years</option>
            </select>
            <textarea rows={2} value={nomPlan} onChange={(e) => setNomPlan(e.target.value)} placeholder="Development / LMS mentoring milestones..." className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNomRole(null)}>Cancel</Button>
            <Button variant="primary" disabled={!nomEmpId || nomMut.isPending} onClick={() => nomMut.mutate()}>Nominate</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={skillOpen} onOpenChange={setSkillOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add Organization Competency Skill</DialogTitle></DialogHeader>
          <div className="space-y-3 py-2">
            <input value={skillName} onChange={(e) => setSkillName(e.target.value)} placeholder="Lean Six Sigma / PLC Automation" className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
            <select value={skillCat} onChange={(e) => setSkillCat(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm">
              <option value="technical">Technical</option>
              <option value="leadership">Leadership</option>
              <option value="domain">Domain / Manufacturing</option>
              <option value="safety">Safety &amp; Compliance</option>
            </select>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSkillOpen(false)}>Cancel</Button>
            <Button variant="primary" disabled={!skillName.trim() || addSkillMut.isPending} onClick={() => addSkillMut.mutate()}>Save Skill</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={assessOpen} onOpenChange={setAssessOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Record Employee Skill Assessment</DialogTitle></DialogHeader>
          <div className="space-y-3 py-2">
            <select value={assessEmpId} onChange={(e) => setAssessEmpId(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"><option value="">Select employee...</option>{employees.map((e) => <option key={e.id} value={e.id}>{e.employeeCode} — {e.firstName} {e.lastName}</option>)}</select>
            <select value={assessSkillId} onChange={(e) => setAssessSkillId(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm">{skills.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
            <div className="grid grid-cols-2 gap-2.5">
              <div><label className="text-xs block mb-1">Current (1-5)</label><input type="number" min="1" max="5" value={assessCurrent} onChange={(e) => setAssessCurrent(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" /></div>
              <div><label className="text-xs block mb-1">Target (1-5)</label><input type="number" min="1" max="5" value={assessTarget} onChange={(e) => setAssessTarget(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" /></div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAssessOpen(false)}>Cancel</Button>
            <Button variant="primary" disabled={!assessEmpId || !assessSkillId || assessMut.isPending} onClick={() => assessMut.mutate()}>Save Assessment</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
