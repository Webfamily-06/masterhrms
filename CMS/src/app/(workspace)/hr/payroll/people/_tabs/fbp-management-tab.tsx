"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { Check, Gift, Loader2, Receipt, Save, Users, X } from "lucide-react";

const formatINR = (val: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(
    Number(val) || 0
  );

export default function FbpManagementTab() {
  const queryClient = useQueryClient();
  const [subTab, setSubTab] = useState<"claims" | "config" | "declarations">("claims");
  const [claimFilter, setClaimFilter] = useState<"all" | "pending" | "approved" | "rejected">("pending");
  const [reviewNotesMap, setReviewNotesMap] = useState<Record<string, string>>({});

  const { data: cfgRes, isLoading: cfgLoading } = useQuery<any>({
    queryKey: ["hr-payroll-phase3-fbp-config"],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/hr/payroll/phase3/fbp/config");
      return res?.data ?? res ?? {};
    },
  });

  const { data: claimsRes, isLoading: claimsLoading } = useQuery<any>({
    queryKey: ["hr-payroll-phase3-fbp-claims", claimFilter],
    queryFn: async () => {
      const res: any = await api.get(`/api/v1/hr/payroll/phase3/fbp/claims?status=${claimFilter}`);
      return res?.data ?? res ?? { claims: [] };
    },
  });

  const { data: declRes, isLoading: declLoading } = useQuery<any>({
    queryKey: ["hr-payroll-phase3-fbp-declarations"],
    enabled: subTab === "declarations",
    queryFn: async () => {
      const res: any = await api.get("/api/v1/hr/payroll/phase3/fbp/declarations");
      return res?.data ?? res ?? { declarations: [] };
    },
  });

  const [enabled, setEnabled] = useState(true);
  const [declarationWindowOpen, setDeclarationWindowOpen] = useState(true);
  const [envelopePctOfCtc, setEnvelopePctOfCtc] = useState("20");
  const [minAnnualEnvelope, setMinAnnualEnvelope] = useState("60000");
  const [maxAnnualEnvelope, setMaxAnnualEnvelope] = useState("300000");
  const [components, setComponents] = useState<any[]>([]);

  useEffect(() => {
    const c = cfgRes?.config;
    if (!c) return;
    setEnabled(c.enabled !== false);
    setDeclarationWindowOpen(c.declarationWindowOpen !== false);
    setEnvelopePctOfCtc(String(c.envelopePctOfCtc ?? 20));
    setMinAnnualEnvelope(String(c.minAnnualEnvelope ?? 60000));
    setMaxAnnualEnvelope(String(c.maxAnnualEnvelope ?? 300000));
    setComponents(Array.isArray(c.components) ? c.components : []);
  }, [cfgRes?.config]);

  const saveConfigMutation = useMutation({
    mutationFn: () =>
      api.put("/api/v1/hr/payroll/phase3/fbp/config", {
        enabled,
        declarationWindowOpen,
        envelopePctOfCtc: Number(envelopePctOfCtc) || 20,
        minAnnualEnvelope: Number(minAnnualEnvelope) || 60000,
        maxAnnualEnvelope: Number(maxAnnualEnvelope) || 300000,
        components: components.map((comp) => ({
          ...comp,
          annualCap: Number(comp.annualCap) || 0,
          taxExemptCeiling: Number(comp.taxExemptCeiling) || 0,
        })),
      }),
    onSuccess: () => {
      toast.success("Flexible Benefit Plan (FBP) policy saved");
      queryClient.invalidateQueries({ queryKey: ["hr-payroll-phase3-fbp-config"] });
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Failed to save FBP config"),
  });

  const reviewClaimMutation = useMutation({
    mutationFn: ({ id, status, amount }: { id: string; status: "approved" | "rejected"; amount?: number }) =>
      api.patch(`/api/v1/hr/payroll/phase3/fbp/claims/${id}`, {
        status,
        approvedAmount: status === "approved" ? amount : undefined,
        reviewNotes: reviewNotesMap[id] || undefined,
      }),
    onSuccess: (_, vars) => {
      toast.success(`FBP claim ${vars.status}`);
      queryClient.invalidateQueries({ queryKey: ["hr-payroll-phase3-fbp-claims"] });
      queryClient.invalidateQueries({ queryKey: ["hr-payroll-phase3-fbp-config"] });
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Claim review failed"),
  });

  const summary = cfgRes?.summary || {};
  const claims: any[] = Array.isArray(claimsRes?.claims) ? claimsRes.claims : [];
  const declarations: any[] = Array.isArray(declRes?.declarations) ? declRes.declarations : [];

  return (
    <div className="space-y-5">
      {/* KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Financial Year</div>
            <div className="text-lg font-bold mt-1">{cfgRes?.financialYear || "Current FY"}</div>
            <div className="text-[11px] text-muted-foreground">
              {declarationWindowOpen ? "Declaration window OPEN" : "Declaration window CLOSED"}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Active FBP Declarations</div>
            <div className="text-lg font-bold tabular-nums mt-1">{summary.totalDeclarations || 0}</div>
            <div className="text-[11px] text-muted-foreground">
              Total Allocated: {formatINR(summary.totalDeclaredAnnual || 0)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Pending Claims Queue</div>
            <div className="text-lg font-bold text-amber-600 tabular-nums mt-1">{summary.pendingClaimsCount || 0}</div>
            <div className="text-[11px] text-muted-foreground">Awaiting HR verification</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Approved Tax-Exempt Claims</div>
            <div className="text-lg font-bold text-emerald-600 tabular-nums mt-1">
              {formatINR(summary.approvedClaimsTotal || 0)}
            </div>
            <div className="text-[11px] text-muted-foreground">{summary.approvedClaimsCount || 0} approved bill(s)</div>
          </CardContent>
        </Card>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant={subTab === "claims" ? "default" : "outline"} onClick={() => setSubTab("claims")} className="gap-1.5">
          <Receipt className="h-3.5 w-3.5" /> Claims Review Queue
        </Button>
        <Button size="sm" variant={subTab === "config" ? "default" : "outline"} onClick={() => setSubTab("config")} className="gap-1.5">
          <Gift className="h-3.5 w-3.5" /> FBP Components &amp; Caps
        </Button>
        <Button size="sm" variant={subTab === "declarations" ? "default" : "outline"} onClick={() => setSubTab("declarations")} className="gap-1.5">
          <Users className="h-3.5 w-3.5" /> Employee Declarations
        </Button>
      </div>

      {/* Sub-tab 1: Claims Review Queue */}
      {subTab === "claims" && (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">Employee FBP Claims Review Queue</CardTitle>
              <CardDescription>Verify monthly Fuel, Meal, LTA, Books, Telecom &amp; Gadget reimbursement receipts.</CardDescription>
            </div>
            <div className="flex items-center gap-1.5">
              {(["pending", "approved", "rejected", "all"] as const).map((st) => (
                <Button
                  key={st}
                  size="xs"
                  variant={claimFilter === st ? "default" : "outline"}
                  onClick={() => setClaimFilter(st)}
                  className="capitalize"
                >
                  {st}
                </Button>
              ))}
            </div>
          </CardHeader>
          <CardContent>
            <div className="rounded-lg border overflow-x-auto text-xs">
              <table className="w-full">
                <thead className="bg-muted/50 border-b">
                  <tr>
                    <th className="p-2.5 text-left font-semibold">Employee</th>
                    <th className="p-2.5 text-left font-semibold">Component</th>
                    <th className="p-2.5 text-left font-semibold">Bill / Receipt</th>
                    <th className="p-2.5 text-right font-semibold">Amount</th>
                    <th className="p-2.5 text-center font-semibold">Status</th>
                    <th className="p-2.5 text-right font-semibold">Decision</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {claimsLoading ? (
                    <tr><td colSpan={6} className="p-6 text-center text-muted-foreground">Loading FBP claims...</td></tr>
                  ) : claims.length === 0 ? (
                    <tr><td colSpan={6} className="p-6 text-center text-muted-foreground">No FBP claims in this filter.</td></tr>
                  ) : (
                    claims.map((cl: any) => (
                      <tr key={cl.id} className="hover:bg-muted/20">
                        <td className="p-2.5 font-medium">
                          {cl.employeeName}
                          {cl.employeeCode && <span className="ml-1 text-muted-foreground">({cl.employeeCode})</span>}
                        </td>
                        <td className="p-2.5">
                          <div className="font-semibold">{cl.componentCode}</div>
                          <div className="text-[11px] text-muted-foreground">{cl.componentName}</div>
                        </td>
                        <td className="p-2.5">
                          <div>{cl.billNumber || "No bill #"}</div>
                          <div className="text-[11px] text-muted-foreground">{cl.billDate}</div>
                        </td>
                        <td className="p-2.5 text-right font-bold tabular-nums">{formatINR(cl.amount)}</td>
                        <td className="p-2.5 text-center">
                          <Badge
                            variant={cl.status === "approved" ? "default" : cl.status === "rejected" ? "destructive" : "secondary"}
                            className="capitalize text-[10px]"
                          >
                            {cl.status}
                          </Badge>
                        </td>
                        <td className="p-2.5 text-right">
                          {cl.status === "pending" ? (
                            <div className="flex items-center justify-end gap-1.5">
                              <Input
                                value={reviewNotesMap[cl.id] || ""}
                                onChange={(e) => setReviewNotesMap((p) => ({ ...p, [cl.id]: e.target.value }))}
                                placeholder="Note..."
                                className="h-7 w-28 text-[11px]"
                              />
                              <Button
                                size="xs"
                                className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
                                disabled={reviewClaimMutation.isPending}
                                onClick={() => reviewClaimMutation.mutate({ id: cl.id, status: "approved", amount: cl.amount })}
                              >
                                <Check className="h-3 w-3" /> Approve
                              </Button>
                              <Button
                                size="xs"
                                variant="destructive"
                                className="gap-1"
                                disabled={reviewClaimMutation.isPending}
                                onClick={() => reviewClaimMutation.mutate({ id: cl.id, status: "rejected" })}
                              >
                                <X className="h-3 w-3" /> Reject
                              </Button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-muted-foreground">{cl.reviewNotes || cl.reviewerEmail || "Reviewed"}</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Sub-tab 2: FBP Envelope & Components Configuration */}
      {subTab === "config" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Tenant FBP Envelope &amp; Tax-Exempt Component Caps</CardTitle>
            <CardDescription>Configure annual ceilings and receipt requirements for flexible benefit components.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {cfgLoading ? (
              <div className="py-6 text-xs text-muted-foreground">Loading FBP configuration...</div>
            ) : (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
                  <div className="flex items-center justify-between rounded-lg border p-2.5">
                    <span className="text-xs font-semibold">FBP Enabled</span>
                    <Switch checked={enabled} onCheckedChange={setEnabled} aria-label="FBP Enabled" />
                  </div>
                  <div className="flex items-center justify-between rounded-lg border p-2.5">
                    <span className="text-xs font-semibold">Window Open</span>
                    <Switch checked={declarationWindowOpen} onCheckedChange={setDeclarationWindowOpen} aria-label="Declaration Window Open" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Envelope % of CTC</Label>
                    <Input type="number" value={envelopePctOfCtc} onChange={(e) => setEnvelopePctOfCtc(e.target.value)} className="h-9 text-xs" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Min Annual Envelope (₹)</Label>
                    <Input type="number" value={minAnnualEnvelope} onChange={(e) => setMinAnnualEnvelope(e.target.value)} className="h-9 text-xs" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Max Annual Envelope (₹)</Label>
                    <Input type="number" value={maxAnnualEnvelope} onChange={(e) => setMaxAnnualEnvelope(e.target.value)} className="h-9 text-xs" />
                  </div>
                </div>

                <div className="rounded-lg border overflow-x-auto text-xs">
                  <table className="w-full">
                    <thead className="bg-muted/50 border-b">
                      <tr>
                        <th className="p-2.5 text-left">Code</th>
                        <th className="p-2.5 text-left">Component Name</th>
                        <th className="p-2.5 text-right">Annual Cap (₹)</th>
                        <th className="p-2.5 text-right">Tax-Exempt Ceiling (₹)</th>
                        <th className="p-2.5 text-center">Receipt Req.</th>
                        <th className="p-2.5 text-center">Active</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {components.map((comp, idx) => (
                        <tr key={comp.code}>
                          <td className="p-2.5 font-mono font-semibold">{comp.code}</td>
                          <td className="p-2.5">{comp.name}</td>
                          <td className="p-2.5 text-right">
                            <Input
                              type="number"
                              value={comp.annualCap}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setComponents((prev) =>
                                  prev.map((c, i) => (i === idx ? { ...c, annualCap: val } : c))
                                );
                              }}
                              className="h-8 w-28 ml-auto text-right text-xs"
                            />
                          </td>
                          <td className="p-2.5 text-right">
                            <Input
                              type="number"
                              value={comp.taxExemptCeiling}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setComponents((prev) =>
                                  prev.map((c, i) => (i === idx ? { ...c, taxExemptCeiling: val } : c))
                                );
                              }}
                              className="h-8 w-28 ml-auto text-right text-xs"
                            />
                          </td>
                          <td className="p-2.5 text-center">
                            <Switch
                              checked={comp.requiresReceipt !== false}
                              onCheckedChange={(checked) =>
                                setComponents((prev) =>
                                  prev.map((c, i) => (i === idx ? { ...c, requiresReceipt: checked } : c))
                                )
                              }
                            />
                          </td>
                          <td className="p-2.5 text-center">
                            <Switch
                              checked={comp.enabled !== false}
                              onCheckedChange={(checked) =>
                                setComponents((prev) =>
                                  prev.map((c, i) => (i === idx ? { ...c, enabled: checked } : c))
                                )
                              }
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <Button
                  type="button"
                  size="sm"
                  disabled={saveConfigMutation.isPending}
                  onClick={() => saveConfigMutation.mutate()}
                  className="gap-1.5"
                >
                  {saveConfigMutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                  Save FBP Component Policy
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* Sub-tab 3: Employee Declarations */}
      {subTab === "declarations" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Employee Annual FBP Declarations</CardTitle>
            <CardDescription>Snapshot of active FBP envelope utilization across employees.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="rounded-lg border overflow-x-auto text-xs">
              <table className="w-full">
                <thead className="bg-muted/50 border-b">
                  <tr>
                    <th className="p-2.5 text-left">Employee</th>
                    <th className="p-2.5 text-right">Annual Envelope</th>
                    <th className="p-2.5 text-right">Total Declared</th>
                    <th className="p-2.5 text-right">Unallocated</th>
                    <th className="p-2.5 text-left">Components</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {declLoading ? (
                    <tr><td colSpan={5} className="p-6 text-center text-muted-foreground">Loading declarations...</td></tr>
                  ) : declarations.length === 0 ? (
                    <tr><td colSpan={5} className="p-6 text-center text-muted-foreground">No employee FBP declarations submitted yet.</td></tr>
                  ) : (
                    declarations.map((d: any) => (
                      <tr key={d.employeeId}>
                        <td className="p-2.5 font-medium">
                          {d.employeeName} {d.employeeCode ? `(${d.employeeCode})` : ""}
                        </td>
                        <td className="p-2.5 text-right tabular-nums">{formatINR(d.annualEnvelope)}</td>
                        <td className="p-2.5 text-right font-bold tabular-nums text-emerald-600">{formatINR(d.totalDeclared)}</td>
                        <td className="p-2.5 text-right tabular-nums text-muted-foreground">{formatINR(d.remainingUnallocated)}</td>
                        <td className="p-2.5">
                          <div className="flex flex-wrap gap-1">
                            {(d.allocations || []).map((a: any) => (
                              <Badge key={a.componentCode} variant="outline" className="text-[10px]">
                                {a.componentCode}: {formatINR(a.annualAmount)}
                              </Badge>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
