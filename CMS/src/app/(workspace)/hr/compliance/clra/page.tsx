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
import { useWorkspaceSettings } from "@/src/context/workspace-settings-context";
import { toast } from "sonner";

export default function HrClraManagementPage() {
  const queryClient = useQueryClient();
  const { formatCurrency } = useWorkspaceSettings();
  const [agencyOpen, setAgencyOpen] = useState(false);
  const [workerOpen, setWorkerOpen] = useState(false);

  // Agency form
  const [agencyName, setAgencyName] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [agencyPhone, setAgencyPhone] = useState("");
  const [licenseNo, setLicenseNo] = useState("");
  const [maxWorkers, setMaxWorkers] = useState("50");
  const [estId, setEstId] = useState("");

  // Worker form
  const [workerAgencyId, setWorkerAgencyId] = useState("");
  const [workerName, setWorkerName] = useState("");
  const [skillCat, setSkillCat] = useState("semi_skilled");
  const [stateCode, setStateCode] = useState("TN");
  const [dailyWage, setDailyWage] = useState("600");
  const [daysWorked, setDaysWorked] = useState("26");

  const { data: overviewRes, isLoading, error, refetch } = useQuery<any>({
    queryKey: ["hr-clra-management"],
    queryFn: async () => {
      const res: any = await api.get("/hr/clra/overview");
      return res?.data || res || {};
    },
    retry: false,
  });

  const errCode = (error as any)?.code;
  const addonLocked = errCode === "ADDON_REQUIRED" || errCode === "ADDON_EXPIRED_READ_ONLY";
  const stats = overviewRes?.stats || { totalAgencies: 0, totalWorkers: 0, nonCompliantWages: 0, expiredGatePasses: 0, expiringLicenses: 0, monthlyContractWageBillInr: 0 };
  const agencies: any[] = Array.isArray(overviewRes?.agencies) ? overviewRes.agencies : [];
  const workers: any[] = Array.isArray(overviewRes?.workers) ? overviewRes.workers : [];
  const establishments: any[] = Array.isArray(overviewRes?.establishments) ? overviewRes.establishments : [];

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["hr-clra-management"] });

  const createAgencyMut = useMutation({
    mutationFn: async () =>
      api.post("/hr/clra/agencies", {
        establishmentId: estId || undefined,
        agencyName: agencyName.trim(),
        contactPerson: contactPerson.trim(),
        phone: agencyPhone.trim() || undefined,
        clraLicenseNumber: licenseNo.trim(),
        maxLicensedWorkers: Math.round(Number(maxWorkers)),
      }),
    onSuccess: () => {
      toast.success("Contractor agency registered in Form XIII Master.");
      setAgencyOpen(false);
      setAgencyName("");
      setContactPerson("");
      setAgencyPhone("");
      setLicenseNo("");
      setMaxWorkers("50");
      setEstId("");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to register agency."),
  });

  const createWorkerMut = useMutation({
    mutationFn: async () =>
      api.post("/hr/clra/workers", {
        contractorAgencyId: workerAgencyId,
        fullName: workerName.trim(),
        skillCategory: skillCat,
        workStateCode: stateCode,
        dailyWageInr: Number(dailyWage),
        daysWorkedCurrentMonth: Math.round(Number(daysWorked)),
      }),
    onSuccess: (res: any) => {
      const data = res?.data || res || {};
      if (data.audit?.wageCompliant === false) {
        toast.warning(`Worker enrolled with Gate Pass ${data.worker?.gatePassNumber} — flagged BELOW statutory minimum wage!`);
      } else {
        toast.success(`Contract worker enrolled with Gate Pass ${data.worker?.gatePassNumber}.`);
      }
      setWorkerOpen(false);
      setWorkerName("");
      setDailyWage("600");
      setDaysWorked("26");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to register contract worker."),
  });

  const handleAgencySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!agencyName.trim() || !contactPerson.trim() || !licenseNo.trim()) {
      return toast.error("Agency name, contact person, and CLRA license number are required.");
    }
    const maxW = Number(maxWorkers);
    if (!Number.isInteger(maxW) || maxW < 1) {
      return toast.error("Max licensed workers must be a positive integer.");
    }
    createAgencyMut.mutate();
  };

  const handleWorkerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!workerAgencyId || !workerName.trim()) {
      return toast.error("Contractor agency and worker full name are required.");
    }
    const wageNum = Number(dailyWage);
    const daysNum = Number(daysWorked);
    if (!Number.isFinite(wageNum) || wageNum <= 0) {
      return toast.error("Paid daily wage must be greater than 0.");
    }
    if (!Number.isInteger(daysNum) || daysNum < 0 || daysNum > 31) {
      return toast.error("Days worked must be a whole number between 0 and 31.");
    }
    createWorkerMut.mutate();
  };

  return (
    <div className="w-full min-w-0 space-y-4 page-enter">
      <PageHeader
        title="Contract Labour (CLRA) & Principal Employer Compliance"
        description="Manage contractor agency licenses & worker caps, issue plant gate passes, audit daily wages against state statutory minimums, and maintain Form XIII registers."
        actions={
          !addonLocked && (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => setAgencyOpen(true)}>
                <i className="ph ph-buildings mr-1.5" />
                Add Contractor Agency
              </Button>
              <Button variant="primary" size="sm" disabled={agencies.length === 0} onClick={() => { setWorkerAgencyId(agencies[0]?.id || ""); setWorkerOpen(true); }}>
                <i className="ph ph-identification-badge mr-1.5" />
                Enroll Worker &amp; Gate Pass
              </Button>
            </div>
          )
        }
      />

      {addonLocked ? (
        <Alert variant="ghost-warning">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span>Activate the <code>clra-management</code> add-on from the App Marketplace to manage CLRA contractors, gate passes, and minimum wage audits.</span>
            <Link href="/tenant/addon"><Button size="sm" variant="primary">Open Marketplace</Button></Link>
          </div>
        </Alert>
      ) : error ? (
        <Alert variant="ghost-danger">
          <div className="flex items-center justify-between gap-3 text-xs">
            <span>{(error as any)?.message || "Failed to load CLRA management register."}</span>
            <Button size="xs" variant="outline" onClick={() => refetch()}>Retry</Button>
          </div>
        </Alert>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Licensed Agencies</p>
                  <p className="text-2xl font-bold text-foreground mt-1">{stats.totalAgencies}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{stats.expiringLicenses} license expiring &lt;30d</p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center"><i className="ph ph-buildings text-xl" /></div>
              </CardContent>
            </Card>
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Contract Workmen</p>
                  <p className="text-2xl font-bold text-foreground mt-1">{stats.totalWorkers}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{stats.expiredGatePasses} expired gate pass(es)</p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-sky-500/10 text-sky-600 flex items-center justify-center"><i className="ph ph-hard-hat text-xl" /></div>
              </CardContent>
            </Card>
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Min-Wage Violations</p>
                  <p className={`text-2xl font-bold mt-1 ${stats.nonCompliantWages > 0 ? "text-rose-600" : "text-emerald-600"}`}>{stats.nonCompliantWages}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">State statutory floor audit</p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-rose-500/10 text-rose-600 flex items-center justify-center"><i className="ph ph-shield-warning text-xl" /></div>
              </CardContent>
            </Card>
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Est. Monthly Wage Bill</p>
                  <p className="text-xl font-bold text-emerald-600 mt-1">{formatCurrency(stats.monthlyContractWageBillInr || 0)}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Principal employer verification</p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center"><i className="ph ph-currency-inr text-xl" /></div>
              </CardContent>
            </Card>
          </div>

          {isLoading ? (
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs"><CardContent className="p-8 text-center text-muted-foreground text-sm">Loading CLRA register...</CardContent></Card>
          ) : (
            <div className="space-y-4">
              <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                <CardHeader><CardTitle className="text-base font-semibold">Contractor Agencies (CLRA Form XII / License Master)</CardTitle></CardHeader>
                <CardContent>
                  {agencies.length === 0 ? (
                    <p className="text-xs text-muted-foreground text-center py-6">No contractor agencies registered yet.</p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {agencies.map((a) => (
                        <div key={a.id} className="p-4 rounded-xl border border-border/80 flex items-start justify-between gap-3">
                          <div>
                            <p className="font-semibold text-sm text-foreground">{a.agencyName}</p>
                            <p className="text-xs text-muted-foreground">License: <strong className="font-mono">{a.clraLicenseNumber}</strong> • Valid until {new Date(a.licenseValidUntil).toLocaleDateString("en-IN")}</p>
                            <p className="text-[11px] text-muted-foreground mt-0.5">Contact: {a.contactPerson} ({a.phone})</p>
                          </div>
                          <Badge variant="info">{a._count?.workers || 0} / {a.maxLicensedWorkers} workers</Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                <CardHeader>
                  <CardTitle className="text-base font-semibold">Contract Worker Register (Form XIII), Gate Passes &amp; Minimum Wage Audit</CardTitle>
                  <CardDescription className="text-xs">Automatically audits paid daily wages against state statutory benchmarks (TN, MH, KA, DL, GJ, TS).</CardDescription>
                </CardHeader>
                <CardContent>
                  {workers.length === 0 ? (
                    <p className="text-xs text-muted-foreground text-center py-6">Enroll contract workers to issue gate passes and run minimum wage verification.</p>
                  ) : (
                    <div className="overflow-x-auto border border-border/80 rounded-lg">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="border-b border-border/80">
                            <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-left">Worker &amp; Agency</th>
                            <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-left">Gate Pass</th>
                            <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-left">Skill / State</th>
                            <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-right">Daily Wage vs Min</th>
                            <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-left">Audit Verdict</th>
                          </tr>
                        </thead>
                        <tbody>
                          {workers.map((w) => (
                            <tr key={w.id} className="border-b border-border/60 hover:bg-muted/40">
                              <td className="p-2.5"><div className="font-semibold">{w.fullName}</div><div className="text-[10px] text-muted-foreground">{w.workerCode} • {w.contractorAgency?.agencyName}</div></td>
                              <td className="p-2.5"><div className="font-mono font-semibold">{w.gatePassNumber}</div><div className="text-[10px] text-muted-foreground">Exp {new Date(w.gatePassValidUntil).toLocaleDateString("en-IN")}</div></td>
                              <td className="p-2.5 capitalize">{String(w.skillCategory).replace("_", " ")} ({w.workStateCode})</td>
                              <td className="p-2.5 text-right"><strong>{formatCurrency(Number(w.dailyWageInr || 0))}</strong> / min {formatCurrency(Number(w.statutoryMinDailyWageInr || 0))}</td>
                              <td className="p-2.5">
                                <div className="flex flex-wrap gap-1">
                                  {w.audit?.wageCompliant ? (
                                    <Badge variant="success">Wage Compliant</Badge>
                                  ) : (
                                    <Badge variant="warning">Shortfall {formatCurrency(Number(w.audit?.dailyShortfallInr || 0))}/day</Badge>
                                  )}
                                  {w.audit?.gatePassValid === false && <Badge variant="destructive">Pass Expired</Badge>}
                                </div>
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

      <Dialog open={agencyOpen} onOpenChange={setAgencyOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Register CLRA Contractor Agency</DialogTitle></DialogHeader>
          <form onSubmit={handleAgencySubmit} className="space-y-3 py-2">
            <div>
              <label className="text-xs font-medium block mb-1">Agency Name *</label>
              <input required value={agencyName} onChange={(e) => setAgencyName(e.target.value)} placeholder="Sri Murugan Industrial Manpower Services" className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-xs font-medium block mb-1">Contact Person *</label>
                <input required value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} placeholder="Contact Person" className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">Phone</label>
                <input value={agencyPhone} onChange={(e) => setAgencyPhone(e.target.value)} placeholder="+91 98765 43210" className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-xs font-medium block mb-1">CLRA License Number *</label>
                <input required value={licenseNo} onChange={(e) => setLicenseNo(e.target.value.toUpperCase())} placeholder="CLRA-TN-2026-0091" className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-mono" />
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">Max Licensed Workers *</label>
                <input required type="number" min={1} max={100000} step={1} value={maxWorkers} onChange={(e) => setMaxWorkers(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
              </div>
            </div>
            {establishments.length > 0 && (
              <div>
                <label className="text-xs font-medium block mb-1">Principal Employer Establishment</label>
                <select value={estId} onChange={(e) => setEstId(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm">
                  <option value="">Link Principal Employer Establishment...</option>
                  {establishments.map((est) => <option key={est.id} value={est.id}>{est.name} ({est.stateCode})</option>)}
                </select>
              </div>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAgencyOpen(false)}>Cancel</Button>
              <Button type="submit" variant="primary" disabled={!agencyName.trim() || !contactPerson.trim() || !licenseNo.trim() || createAgencyMut.isPending}>Register Agency</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={workerOpen} onOpenChange={setWorkerOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Enroll Contract Worker &amp; Issue Gate Pass</DialogTitle></DialogHeader>
          <form onSubmit={handleWorkerSubmit} className="space-y-3 py-2">
            <div>
              <label className="text-xs font-medium block mb-1">Contractor Agency *</label>
              <select required value={workerAgencyId} onChange={(e) => setWorkerAgencyId(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm">
                <option value="">Select contractor agency...</option>
                {agencies.map((a) => <option key={a.id} value={a.id}>{a.agencyName} ({a.clraLicenseNumber})</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Worker Full Name *</label>
              <input required value={workerName} onChange={(e) => setWorkerName(e.target.value)} placeholder="Worker Full Name" className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-xs font-medium block mb-1">Skill Category</label>
                <select value={skillCat} onChange={(e) => setSkillCat(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm">
                  <option value="unskilled">Unskilled</option>
                  <option value="semi_skilled">Semi-Skilled</option>
                  <option value="skilled">Skilled</option>
                  <option value="highly_skilled">Highly Skilled</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">Work State</label>
                <select value={stateCode} onChange={(e) => setStateCode(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm">
                  <option value="TN">Tamil Nadu (TN)</option>
                  <option value="MH">Maharashtra (MH)</option>
                  <option value="KA">Karnataka (KA)</option>
                  <option value="DL">Delhi (DL)</option>
                  <option value="GJ">Gujarat (GJ)</option>
                  <option value="TS">Telangana (TS)</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div><label className="text-xs font-medium block mb-1">Paid Daily Wage *</label><input required type="number" min={1} step="0.01" value={dailyWage} onChange={(e) => setDailyWage(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" /></div>
              <div><label className="text-xs font-medium block mb-1">Days Worked (Month) *</label><input required type="number" min={0} max={31} step={1} value={daysWorked} onChange={(e) => setDaysWorked(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" /></div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setWorkerOpen(false)}>Cancel</Button>
              <Button type="submit" variant="primary" disabled={!workerAgencyId || !workerName.trim() || createWorkerMut.isPending}>Enroll &amp; Issue Gate Pass</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
