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

type TabId = "visitors" | "canteen" | "ppe";

export default function HrPlantOperationsPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<TabId>("visitors");
  const [visOpen, setVisOpen] = useState(false);
  const [mealOpen, setMealOpen] = useState(false);
  const [ppeOpen, setPpeOpen] = useState(false);

  // Visitor form
  const [visName, setVisName] = useState("");
  const [visCompany, setVisCompany] = useState("");
  const [visPhone, setVisPhone] = useState("");
  const [visPurpose, setVisPurpose] = useState("Factory Audit / Supplier Visit");

  // Canteen form
  const [mealEmpId, setMealEmpId] = useState("");
  const [mealType, setMealType] = useState("lunch");
  const [mealPrice, setMealPrice] = useState("80");
  const [mealSubsidy, setMealSubsidy] = useState("50");

  // PPE form
  const [ppeEmpId, setPpeEmpId] = useState("");
  const [ppeType, setPpeType] = useState("safety_shoes");
  const [ppeSize, setPpeSize] = useState("UK 9");

  const { data: resData, isLoading, error } = useQuery<any>({
    queryKey: ["hr-plant-ops"],
    queryFn: async () => {
      const res: any = await api.get("/hr/plant-ops/overview");
      return res?.data || res || {};
    },
    retry: false,
  });

  const addonLocked = (error as any)?.status === 403 || (error as any)?.code === "ADDON_REQUIRED";
  const stats = resData?.stats || { activeVisitorsOnSite: 0, totalMealsThisMonth: 0, canteenPayrollDeductionInr: 0, canteenEmployerSubsidyInr: 0, ppeDueForRenewal: 0 };
  const visitors: any[] = Array.isArray(resData?.visitors) ? resData.visitors : [];
  const meals: any[] = Array.isArray(resData?.meals) ? resData.meals : [];
  const ppeIssues: any[] = Array.isArray(resData?.ppeIssues) ? resData.ppeIssues : [];
  const employees: any[] = Array.isArray(resData?.employees) ? resData.employees : [];

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["hr-plant-ops"] });

  const addVisMut = useMutation({
    mutationFn: async () => api.post("/hr/plant-ops/visitors", { visitorName: visName, companyName: visCompany, phone: visPhone, purpose: visPurpose }),
    onSuccess: () => { toast.success("Visitor gate pass issued."); setVisOpen(false); setVisName(""); setVisPhone(""); invalidate(); },
  });

  const checkoutVisMut = useMutation({
    mutationFn: async (id: string) => api.post(`/hr/plant-ops/visitors/${id}/checkout`, {}),
    onSuccess: () => { toast.success("Visitor checked out."); invalidate(); },
  });

  const addMealMut = useMutation({
    mutationFn: async () => api.post("/hr/plant-ops/canteen", { employeeId: mealEmpId, mealType, fullPriceInr: Number(mealPrice), subsidyInr: Number(mealSubsidy) }),
    onSuccess: () => { toast.success("Canteen meal logged for monthly payroll recovery."); setMealOpen(false); invalidate(); },
  });

  const addPpeMut = useMutation({
    mutationFn: async () => api.post("/hr/plant-ops/ppe", { employeeId: ppeEmpId, itemType: ppeType, sizeLabel: ppeSize }),
    onSuccess: () => { toast.success("PPE / Uniform kit issued."); setPpeOpen(false); invalidate(); },
  });

  return (
    <div className="p-4 lg:p-6 space-y-6 max-w-7xl mx-auto">
      <PageHeader
        title="Plant Operations — Visitor Gate, Canteen & Uniform / PPE"
        description="Manage factory visitor safety gate passes, subsidized canteen meal payroll deductions, and worker uniform / PPE renewal schedules."
        actions={
          !addonLocked && (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => setMealOpen(true)}><i className="ph ph-fork-knife mr-1.5" />Log Canteen Meal</Button>
              <Button size="sm" variant="outline" onClick={() => setPpeOpen(true)}><i className="ph ph-hard-hat mr-1.5" />Issue PPE / Uniform</Button>
              <Button size="sm" variant="primary" onClick={() => setVisOpen(true)}><i className="ph ph-identification-badge mr-1.5" />Check-In Visitor</Button>
            </div>
          )
        }
      />

      {addonLocked ? (
        <Alert variant="warning">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span>Activate the <code>plant-operations</code> add-on from the App Marketplace to manage factory visitor passes, canteen deductions, and PPE.</span>
            <Link href="/tenant/addon"><Button size="sm" variant="primary">Open Marketplace</Button></Link>
          </div>
        </Alert>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground uppercase">Visitors On-Site Now</p>
                <p className="text-2xl font-bold text-primary mt-1">{stats.activeVisitorsOnSite}</p>
              </CardContent>
            </Card>
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground uppercase">Canteen Meals ({resData?.billingMonth || "Month"})</p>
                <p className="text-2xl font-bold text-foreground mt-1">{stats.totalMealsThisMonth}</p>
              </CardContent>
            </Card>
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground uppercase">Canteen Payroll Deduction</p>
                <p className="text-2xl font-bold text-emerald-600 mt-1">INR {Number(stats.canteenPayrollDeductionInr || 0).toLocaleString("en-IN")}</p>
                <p className="text-xs text-muted-foreground">Employer subsidy: INR {Number(stats.canteenEmployerSubsidyInr || 0).toLocaleString("en-IN")}</p>
              </CardContent>
            </Card>
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground uppercase">PPE Renewals Due</p>
                <p className={`text-2xl font-bold mt-1 ${stats.ppeDueForRenewal > 0 ? "text-amber-600" : "text-emerald-600"}`}>{stats.ppeDueForRenewal}</p>
              </CardContent>
            </Card>
          </div>

          <div className="flex flex-wrap gap-2 border-b border-border/80 pb-2">
            {(
              [
                { id: "visitors", label: "Visitor Gate Register", icon: "ph-identification-badge" },
                { id: "canteen", label: "Canteen Meal Deductions", icon: "ph-fork-knife" },
                { id: "ppe", label: "Uniform & PPE Safety Register", icon: "ph-hard-hat" },
              ] as const
            ).map((t) => (
              <Button key={t.id} size="sm" variant={activeTab === t.id ? "primary" : "ghost"} onClick={() => setActiveTab(t.id)}>
                <i className={`ph ${t.icon} mr-1.5`} />{t.label}
              </Button>
            ))}
          </div>

          {!isLoading && (
            <>
              {activeTab === "visitors" && (
                <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                  <CardContent className="p-4 space-y-2.5">
                    {visitors.length === 0 ? (
                      <p className="text-xs text-muted-foreground text-center py-6">No visitors logged yet.</p>
                    ) : (
                      visitors.map((v) => (
                        <div key={v.id} className="p-3.5 rounded-lg border border-border/80 flex items-center justify-between text-xs">
                          <div>
                            <p className="font-semibold text-foreground">{v.visitorName} <span className="font-mono text-muted-foreground">({v.passNumber})</span></p>
                            <p className="text-muted-foreground">{v.companyName || "Visitor"} • {v.purpose} • {v.phone}</p>
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge variant={v.status === "checked_in" ? "info" : "success"}>{String(v.status).replace("_", " ")}</Badge>
                            {v.status === "checked_in" && (
                              <Button size="xs" variant="outline" onClick={() => checkoutVisMut.mutate(v.id)}>Check Out</Button>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>
              )}

              {activeTab === "canteen" && (
                <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                  <CardHeader>
                    <CardTitle className="text-base font-semibold">Canteen Meal Ledger ({resData?.billingMonth})</CardTitle>
                    <CardDescription className="text-xs">Employee share aggregates automatically for monthly payroll deduction.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {meals.length === 0 ? (
                      <p className="text-xs text-muted-foreground text-center py-6">No canteen meals logged this month.</p>
                    ) : (
                      meals.map((m) => (
                        <div key={m.id} className="p-3 rounded-lg bg-muted/40 flex items-center justify-between text-xs">
                          <div><p className="font-semibold">{m.employee?.firstName} {m.employee?.lastName}</p><p className="text-muted-foreground capitalize">{m.mealType} • {new Date(m.mealDate).toLocaleDateString("en-IN")}</p></div>
                          <div className="text-right"><strong>Deduction INR {Number(m.employeeDeductionInr)}</strong><div className="text-[10px] text-emerald-600">Subsidy INR {Number(m.subsidyInr)}</div></div>
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>
              )}

              {activeTab === "ppe" && (
                <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                  <CardContent className="p-4 space-y-2.5">
                    {ppeIssues.length === 0 ? (
                      <p className="text-xs text-muted-foreground text-center py-6">No PPE or uniform items issued yet.</p>
                    ) : (
                      ppeIssues.map((p) => (
                        <div key={p.id} className="p-3.5 rounded-lg border border-border/80 flex items-center justify-between text-xs">
                          <div>
                            <p className="font-semibold capitalize">{String(p.itemType).replace(/_/g, " ")} {p.sizeLabel ? `(${p.sizeLabel})` : ""}</p>
                            <p className="text-muted-foreground">{p.employee?.firstName} {p.employee?.lastName} • Renewal Due: {new Date(p.renewalDueAt).toLocaleDateString("en-IN")}</p>
                          </div>
                          <Badge variant={p.renewal?.status === "valid" ? "success" : "warning"}>{String(p.renewal?.status || "valid").replace("_", " ")}</Badge>
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>
              )}
            </>
          )}
        </>
      )}

      <Dialog open={visOpen} onOpenChange={setVisOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Check-In Plant Visitor</DialogTitle></DialogHeader>
          <div className="space-y-3 py-2">
            <input value={visName} onChange={(e) => setVisName(e.target.value)} placeholder="Visitor Full Name" className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
            <div className="grid grid-cols-2 gap-2.5">
              <input value={visCompany} onChange={(e) => setVisCompany(e.target.value)} placeholder="Company" className="rounded-lg border border-border bg-background px-3 py-2 text-sm" />
              <input value={visPhone} onChange={(e) => setVisPhone(e.target.value)} placeholder="Mobile Phone" className="rounded-lg border border-border bg-background px-3 py-2 text-sm" />
            </div>
            <input value={visPurpose} onChange={(e) => setVisPurpose(e.target.value)} placeholder="Purpose of Visit" className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setVisOpen(false)}>Cancel</Button>
            <Button variant="primary" disabled={!visName || !visPhone || addVisMut.isPending} onClick={() => addVisMut.mutate()}>Issue Gate Pass</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={mealOpen} onOpenChange={setMealOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Log Subsidized Canteen Meal</DialogTitle></DialogHeader>
          <div className="space-y-3 py-2">
            <select value={mealEmpId} onChange={(e) => setMealEmpId(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"><option value="">Select employee...</option>{employees.map((e) => <option key={e.id} value={e.id}>{e.employeeCode} — {e.firstName} {e.lastName}</option>)}</select>
            <div className="grid grid-cols-3 gap-2">
              <select value={mealType} onChange={(e) => setMealType(e.target.value)} className="rounded-lg border border-border bg-background px-2 py-2 text-sm"><option value="breakfast">Breakfast</option><option value="lunch">Lunch</option><option value="dinner">Dinner</option><option value="snacks">Snacks</option></select>
              <input type="number" value={mealPrice} onChange={(e) => setMealPrice(e.target.value)} placeholder="Price" className="rounded-lg border border-border bg-background px-2.5 py-2 text-sm" />
              <input type="number" value={mealSubsidy} onChange={(e) => setMealSubsidy(e.target.value)} placeholder="Subsidy" className="rounded-lg border border-border bg-background px-2.5 py-2 text-sm" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMealOpen(false)}>Cancel</Button>
            <Button variant="primary" disabled={!mealEmpId || addMealMut.isPending} onClick={() => addMealMut.mutate()}>Log Meal</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={ppeOpen} onOpenChange={setPpeOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Issue Factory Uniform / PPE Safety Kit</DialogTitle></DialogHeader>
          <div className="space-y-3 py-2">
            <select value={ppeEmpId} onChange={(e) => setPpeEmpId(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"><option value="">Select worker...</option>{employees.map((e) => <option key={e.id} value={e.id}>{e.employeeCode} — {e.firstName} {e.lastName}</option>)}</select>
            <div className="grid grid-cols-2 gap-2.5">
              <select value={ppeType} onChange={(e) => setPpeType(e.target.value)} className="rounded-lg border border-border bg-background px-3 py-2 text-sm">
                <option value="safety_shoes">Safety Shoes</option>
                <option value="safety_helmet">Safety Helmet</option>
                <option value="factory_uniform">Factory Uniform</option>
                <option value="reflective_vest">Reflective Vest</option>
                <option value="gloves">Protective Gloves</option>
              </select>
              <input value={ppeSize} onChange={(e) => setPpeSize(e.target.value)} placeholder="Size (L / UK 9)" className="rounded-lg border border-border bg-background px-3 py-2 text-sm" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPpeOpen(false)}>Cancel</Button>
            <Button variant="primary" disabled={!ppeEmpId || addPpeMut.isPending} onClick={() => addPpeMut.mutate()}>Issue PPE</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
