"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Link } from "@/src/lib/router-compat";
import { PageHeader } from "@/components/ui/page-header";
import { DocIcon } from "@/components/ui/document-export-icons";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { toast } from "sonner";

type TabId = "calendar" | "posh" | "icc";

export default function HrPoshComplianceCalendarPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<TabId>("calendar");
  const [iccOpen, setIccOpen] = useState(false);

  // ICC form
  const [selectedEmpId, setSelectedEmpId] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [iccRole, setIccRole] = useState("presiding_officer");
  const [orgName, setOrgName] = useState("");

  const { data: overviewRes, isLoading, error, refetch } = useQuery<any>({
    queryKey: ["hr-posh-compliance"],
    queryFn: async () => {
      const res: any = await api.get("/hr/posh-compliance/overview");
      return res?.data || res || {};
    },
    retry: false,
  });

  const errCode = (error as any)?.code;
  const addonLocked = errCode === "ADDON_REQUIRED" || errCode === "ADDON_EXPIRED_READ_ONLY";
  const quorum = overviewRes?.quorum || { isCompliant: false, presidingCount: 0, externalCount: 0, internalCount: 0, gaps: [] };
  const section21 = overviewRes?.section21Report || { calendarYear: new Date().getFullYear(), complaintsReceived: 0, complaintsDisposed: 0, pendingBeyond90Days: 0 };
  const iccMembers: any[] = Array.isArray(overviewRes?.iccMembers) ? overviewRes.iccMembers : [];
  const cases: any[] = Array.isArray(overviewRes?.cases) ? overviewRes.cases : [];
  const calendarTasks: any[] = Array.isArray(overviewRes?.calendarTasks) ? overviewRes.calendarTasks : [];
  const employees: any[] = Array.isArray(overviewRes?.employees) ? overviewRes.employees : [];
  const stats = overviewRes?.stats || { activeIccMembers: 0, openPoshCases: 0, upcomingFilings: 0, filedTasks: 0 };

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["hr-posh-compliance"] });

  const genMonthMut = useMutation({
    mutationFn: async () => api.post("/hr/posh-compliance/calendar/generate-month", {}),
    onSuccess: (res: any) => {
      const data = res?.data || res || {};
      toast.success(`Generated ${data.createdCount || 0} Indian statutory deadline(s) for current cycle.`);
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to generate statutory deadlines."),
  });

  const markFiledMut = useMutation({
    mutationFn: async (id: string) => api.post(`/hr/posh-compliance/calendar/${id}/mark-filed`, {}),
    onSuccess: () => {
      toast.success("Statutory return marked filed with challan TRRN reference.");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to mark statutory filing completed."),
  });

  const addIccMut = useMutation({
    mutationFn: async () =>
      api.post("/hr/posh-compliance/icc-members", {
        employeeId: selectedEmpId || undefined,
        fullName: fullName.trim(),
        email: email.trim(),
        iccRole,
        organizationName: orgName.trim() || undefined,
      }),
    onSuccess: () => {
      toast.success("ICC member appointed.");
      setIccOpen(false);
      setSelectedEmpId("");
      setFullName("");
      setEmail("");
      setIccRole("presiding_officer");
      setOrgName("");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to add ICC member."),
  });

  const updateCaseMut = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) =>
      api.patch(`/hr/posh-compliance/cases/${id}`, { status }),
    onSuccess: () => {
      toast.success("POSH inquiry stage updated.");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to update POSH case."),
  });

  const handleAppointIccSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return toast.error("Member full name is required.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return toast.error("Enter a valid email address.");
    if (iccRole === "external_ngo_member" && !orgName.trim()) {
      return toast.error("NGO / Legal organization name is required for External NGO Members.");
    }
    addIccMut.mutate();
  };

  return (
    <div className="w-full min-w-0 space-y-4 page-enter">
      <PageHeader
        title="POSH / ICC Governance & India Statutory Compliance Calendar"
        description="Track PF, ESIC, TDS u/s 392, PT, and Form 138 due dates alongside POSH Act 2013 ICC quorum, 90-day inquiry SLAs, and Section 21 annual disclosures."
        actions={
          !addonLocked && (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => setIccOpen(true)}>
                <i className="ph ph-users-three mr-1.5" />
                Appoint ICC Member
              </Button>
              <Button variant="primary" size="sm" disabled={genMonthMut.isPending} onClick={() => genMonthMut.mutate()}>
                <i className="ph ph-calendar-plus mr-1.5" />
                Generate Monthly Filings
              </Button>
            </div>
          )
        }
      />

      {addonLocked ? (
        <Alert variant="ghost-warning">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span>Activate the <code>posh-compliance</code> add-on from the App Marketplace to unlock POSH ICC tracking and the India Statutory Calendar.</span>
            <Link href="/tenant/addon"><Button size="sm" variant="primary">Open Marketplace</Button></Link>
          </div>
        </Alert>
      ) : error ? (
        <Alert variant="ghost-danger">
          <div className="flex items-center justify-between gap-3 text-xs">
            <span>{(error as any)?.message || "Failed to load POSH compliance overview."}</span>
            <Button size="xs" variant="outline" onClick={() => refetch()}>Retry</Button>
          </div>
        </Alert>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">ICC Quorum Status</p>
                  <p className={`text-lg font-bold mt-1 ${quorum.isCompliant ? "text-emerald-600" : "text-amber-600"}`}>
                    {quorum.isCompliant ? "POSH Compliant" : "Quorum Gap"}
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">{stats.activeIccMembers} active ICC member(s)</p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center"><i className="ph ph-scales text-xl" /></div>
              </CardContent>
            </Card>
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Open POSH Inquiries</p>
                  <p className="text-2xl font-bold text-foreground mt-1">{stats.openPoshCases}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Strict 90-day statutory SLA</p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-rose-500/10 text-rose-600 flex items-center justify-center"><i className="ph ph-shield-warning text-xl" /></div>
              </CardContent>
            </Card>
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Pending Filings</p>
                  <p className="text-2xl font-bold text-amber-600 mt-1">{stats.upcomingFilings}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{stats.filedTasks} completed</p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center"><i className="ph ph-calendar-check text-xl" /></div>
              </CardContent>
            </Card>
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Section 21 ({section21.calendarYear})</p>
                  <p className="text-2xl font-bold text-foreground mt-1">{section21.complaintsDisposed}/{section21.complaintsReceived}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{section21.pendingBeyond90Days} overdue &gt;90d</p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center"><DocIcon className="size-5" /></div>
              </CardContent>
            </Card>
          </div>

          <div className="flex flex-wrap gap-2 border-b border-border/80 pb-2">
            {(
              [
                { id: "calendar", label: "India Statutory Due-Date Calendar", icon: "ph-calendar-check" },
                { id: "posh", label: "Confidential POSH Cases (90-Day SLA)", icon: "ph-shield-warning" },
                { id: "icc", label: "ICC Committee Governance", icon: "ph-scales" },
              ] as const
            ).map((t) => (
              <Button key={t.id} size="sm" variant={activeTab === t.id ? "primary" : "ghost"} onClick={() => setActiveTab(t.id)}>
                <i className={`ph ${t.icon} mr-1.5`} />{t.label}
              </Button>
            ))}
          </div>

          {isLoading ? (
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs"><CardContent className="p-8 text-center text-muted-foreground text-sm">Loading compliance register...</CardContent></Card>
          ) : (
            <>
              {activeTab === "calendar" && (
                <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                  <CardHeader>
                    <CardTitle className="text-base font-semibold">Statutory Returns &amp; Challan Calendar</CardTitle>
                    <CardDescription className="text-xs">EPF ECR (15th), ESIC (15th), Salary TDS u/s 392 (7th), PT (20th), and Quarterly Form 138.</CardDescription>
                  </CardHeader>
                  <CardContent>
                    {calendarTasks.length === 0 ? (
                      <p className="text-xs text-muted-foreground text-center py-6">Click &ldquo;Generate Monthly Filings&rdquo; above to populate statutory due dates.</p>
                    ) : (
                      <div className="overflow-x-auto border border-border/80 rounded-lg">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="border-b border-border/80">
                              <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-left">Filing</th>
                              <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-left">Period</th>
                              <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-left">Due Date</th>
                              <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-left">Status</th>
                              <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            {calendarTasks.map((t) => (
                              <tr key={t.id} className="border-b border-border/60 hover:bg-muted/40">
                                <td className="p-2.5 font-medium text-foreground">{t.title}</td>
                                <td className="p-2.5">{t.periodLabel}</td>
                                <td className="p-2.5">{new Date(t.dueDate).toLocaleDateString("en-IN")}</td>
                                <td className="p-2.5">
                                  <Badge variant={t.status === "filed" ? "success" : "warning"}>{t.status}</Badge>
                                  {t.challanRef && <span className="ml-1.5 font-mono text-[10px] text-muted-foreground">{t.challanRef}</span>}
                                </td>
                                <td className="p-2.5 text-right">
                                  {t.status !== "filed" && (
                                    <Button size="xs" variant="success" disabled={markFiledMut.isPending} onClick={() => markFiledMut.mutate(t.id)}>Mark Filed</Button>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              {activeTab === "posh" && (
                <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                  <CardContent className="p-4">
                    {cases.length === 0 ? (
                      <p className="text-xs text-muted-foreground text-center py-6">No POSH cases lodged. Employees can submit confidentially via /me/posh.</p>
                    ) : (
                      <div className="space-y-3">
                        {cases.map((c) => (
                          <div key={c.id} className="p-4 rounded-xl border border-border/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-mono font-bold text-sm">{c.caseCode}</span>
                                <Badge variant={c.status === "closed" ? "success" : "warning"}>{c.status}</Badge>
                                <Badge variant={c.sla?.isOverdue ? "warning" : "info"}>
                                  {c.sla?.isOverdue ? "Overdue >90d" : `${c.sla?.daysRemaining}d left in 90d SLA`}
                                </Badge>
                              </div>
                              <p className="text-xs text-muted-foreground">
                                Respondent: <strong>{c.respondentName}</strong> • Complainant: {c.isAnonymous ? "Confidential / Anonymous" : `${c.complainant?.firstName || "Employee"} ${c.complainant?.lastName || ""}`}
                              </p>
                              {c.summary && <p className="text-xs text-foreground/90">{c.summary}</p>}
                            </div>
                            <div className="flex gap-1.5">
                              {(c.status === "received" || c.status === "reported") && (
                                <Button size="xs" variant="primary" disabled={updateCaseMut.isPending} onClick={() => updateCaseMut.mutate({ id: c.id, status: "inquiry_in_progress" })}>Start Inquiry</Button>
                              )}
                              {c.status !== "closed" && (
                                <Button size="xs" variant="success" disabled={updateCaseMut.isPending} onClick={() => updateCaseMut.mutate({ id: c.id, status: "closed" })}>Close Case</Button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              {activeTab === "icc" && (
                <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                  <CardContent className="p-4 space-y-4">
                    {!quorum.isCompliant && (
                      <Alert variant="ghost-warning">
                        <ul className="list-disc pl-4 text-xs space-y-0.5">
                          {(quorum.gaps || []).map((g: string, i: number) => <li key={i}>{g}</li>)}
                        </ul>
                      </Alert>
                    )}
                    {iccMembers.length === 0 ? (
                      <p className="text-xs text-muted-foreground text-center py-6">No ICC committee members appointed yet. Appoint a Presiding Officer, Internal Members, and an External NGO/Legal Member.</p>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {iccMembers.map((m) => (
                          <div key={m.id} className="p-3.5 rounded-lg border border-border/80 flex items-center justify-between">
                            <div>
                              <p className="font-semibold text-sm text-foreground">{m.fullName}</p>
                              <p className="text-xs text-muted-foreground">{m.email} {m.organizationName ? `• ${m.organizationName}` : ""}</p>
                            </div>
                            <Badge variant={m.iccRole === "presiding_officer" ? "purple" : m.iccRole === "external_ngo_member" ? "info" : "soft"}>
                              {String(m.iccRole).replace(/_/g, " ")}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}
            </>
          )}
        </>
      )}

      <Dialog open={iccOpen} onOpenChange={setIccOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Appoint POSH ICC Committee Member</DialogTitle></DialogHeader>
          <form onSubmit={handleAppointIccSubmit} className="space-y-3 py-2">
            <div>
              <label className="text-xs font-medium block mb-1">ICC Role</label>
              <select value={iccRole} onChange={(e) => setIccRole(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm">
                <option value="presiding_officer">Presiding Officer (Senior Woman Employee)</option>
                <option value="internal_member">Internal Committee Member</option>
                <option value="external_ngo_member">External NGO / Legal Member</option>
              </select>
            </div>
            {iccRole !== "external_ngo_member" && employees.length > 0 && (
              <div>
                <label className="text-xs font-medium block mb-1">Pick Existing Employee (Optional)</label>
                <select
                  value={selectedEmpId}
                  onChange={(e) => {
                    const empId = e.target.value;
                    setSelectedEmpId(empId);
                    const found = employees.find((emp) => emp.id === empId);
                    if (found) {
                      setFullName(`${found.firstName || ""} ${found.lastName || ""}`.trim());
                      if (found.email) setEmail(found.email);
                    }
                  }}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                >
                  <option value="">Manual entry or pick employee...</option>
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.employeeCode} — {emp.firstName} {emp.lastName}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="text-xs font-medium block mb-1">Member Full Name *</label>
              <input required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Member Full Name" className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Email Address *</label>
              <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="member@company.com" className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">
                NGO / Law Firm {iccRole === "external_ngo_member" ? "*" : "(Optional)"}
              </label>
              <input
                required={iccRole === "external_ngo_member"}
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                placeholder="NGO / Law Firm (for External Member)"
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIccOpen(false)}>Cancel</Button>
              <Button type="submit" variant="primary" disabled={!fullName.trim() || !email.trim() || addIccMut.isPending}>Appoint Member</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
