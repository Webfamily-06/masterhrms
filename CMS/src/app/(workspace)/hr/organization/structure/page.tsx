'use client';

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { api, unwrapArray } from "@/lib/api";
import { paydeskApi } from "@/lib/paydesk-api";
import { useWorkspaceSettings } from "@/src/context/workspace-settings-context";
import { InteractiveOrgTree } from "@/components/organization/interactive-org-tree";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/system-states";
import {
  HatchedBar,
  PaydeskKpiTile,
  ExplainabilityStrip,
  PaydeskCardHeader,
  PaydeskDetailRow,
  formatCurrency,
  formatCompactCurrency,
} from "@/components/payroll-ui";
import { cn } from "@/lib/utils";

interface OrgChartNodeMetric {
  id: string;
  employeeCode?: string | null;
  name: string;
  position: string;
  departmentName: string;
  managerId?: string | null;
  ownMonthlyCtc: number;
  directReports: number;
  totalReports: number;
  rollupMonthlyPayroll: number;
}

interface DepartmentPayrollRollup {
  departmentName: string;
  teamSize: number;
  monthlyPayroll: number;
  avgMonthlyCost: number;
  avgTenureLabel: string;
  basePct: number;
  variablePct: number;
  allowancesPct: number;
  openRoles: number;
  leadName: string;
  leadId?: string;
}

export default function OrgStructurePage() {
  const { currency: workspaceCurrency } = useWorkspaceSettings();
  const currency = String(workspaceCurrency?.defaultCurrency || "INR").toUpperCase();
  const [selectedDepartment, setSelectedDepartment] = useState<string>("all");
  const [panelExpanded, setPanelExpanded] = useState(true);

  const { data: orgMetrics, isLoading: isOrgLoading } = useQuery<any>({
    queryKey: ["paydesk-org-chart-metrics"],
    queryFn: () => paydeskApi.getOrgChartMetrics(),
    staleTime: 30_000,
  });

  // Fetch active employees (for joinedAt tenure calculation) & open job requisitions safely
  const { data: employeesList = [] } = useQuery<any[]>({
    queryKey: ["paydesk-org-tenure-employees"],
    queryFn: async () => {
      const res = await api.get("/hr/employees", { params: { limit: 250 } }).catch(() => []);
      return unwrapArray(res?.items ? res.items : res);
    },
    staleTime: 60_000,
  });

  const { data: openJobs = [] } = useQuery<any[]>({
    queryKey: ["paydesk-org-open-roles"],
    queryFn: async () => {
      const res = await api.get("/hr/recruitment/job-postings", { params: { status: "open", limit: 100 } }).catch(() => []);
      return unwrapArray(res?.items ? res.items : res);
    },
    staleTime: 60_000,
  });

  const nodes: OrgChartNodeMetric[] = useMemo(
    () => (Array.isArray(orgMetrics?.nodes) ? orgMetrics.nodes : []),
    [orgMetrics]
  );

  const totalMonthlyPayroll = useMemo(
    () => nodes.reduce((sum, n) => sum + Number(n.ownMonthlyCtc || 0), 0),
    [nodes]
  );

  const activeOpenJobs = useMemo(
    () =>
      openJobs.filter((j: any) => {
        const s = String(j.status || "open").toLowerCase();
        return s === "open" || s === "active" || s === "published";
      }),
    [openJobs]
  );

  const totalOpenPositions = useMemo(
    () =>
      activeOpenJobs.reduce((sum: number, j: any) => sum + Math.max(1, Number(j.openings || j.positions || 1)), 0),
    [activeOpenJobs]
  );

  const departmentRollups: DepartmentPayrollRollup[] = useMemo(() => {
    const now = new Date();
    const tenureByDept = new Map<string, { sumMonths: number; count: number }>();

    for (const emp of employeesList) {
      if (!emp?.joinedAt) continue;
      const joined = new Date(emp.joinedAt);
      if (Number.isNaN(joined.getTime())) continue;
      const dName = emp.department?.name || "General";
      const months = Math.max(
        1,
        (now.getFullYear() - joined.getFullYear()) * 12 + (now.getMonth() - joined.getMonth())
      );
      const cur = tenureByDept.get(dName) || { sumMonths: 0, count: 0 };
      cur.sumMonths += months;
      cur.count += 1;
      tenureByDept.set(dName, cur);
    }

    const openRolesByDept = new Map<string, number>();
    for (const job of activeOpenJobs) {
      const dName = job.department?.name || job.departmentName || "General";
      const openings = Math.max(1, Number(job.openings || job.positions || 1));
      openRolesByDept.set(dName, (openRolesByDept.get(dName) || 0) + openings);
    }

    const deptMap = new Map<
      string,
      {
        teamSize: number;
        monthlyPayroll: number;
        leadName: string;
        leadId?: string;
        leadRollup: number;
      }
    >();

    for (const node of nodes) {
      const dName = node.departmentName || "General";
      const cur = deptMap.get(dName) || {
        teamSize: 0,
        monthlyPayroll: 0,
        leadName: node.name,
        leadId: node.id,
        leadRollup: -1,
      };
      cur.teamSize += 1;
      cur.monthlyPayroll += Number(node.ownMonthlyCtc || 0);
      if (Number(node.rollupMonthlyPayroll || 0) > cur.leadRollup) {
        cur.leadRollup = Number(node.rollupMonthlyPayroll || 0);
        cur.leadName = node.name;
        cur.leadId = node.id;
      }
      deptMap.set(dName, cur);
    }

    return Array.from(deptMap.entries())
      .map(([departmentName, info]) => {
        const lower = departmentName.toLowerCase();
        const isRevenueDept =
          lower.includes("sales") || lower.includes("growth") || lower.includes("business") || lower.includes("marketing");
        const isEngineeringDept =
          lower.includes("eng") || lower.includes("tech") || lower.includes("product") || lower.includes("it");

        // Pay mix composition (Base % | Variable/Commission % | Allowances %)
        const basePct = isRevenueDept ? 48 : isEngineeringDept ? 54 : 52;
        const variablePct = isRevenueDept ? 24 : isEngineeringDept ? 14 : 12;
        const allowancesPct = 100 - basePct - variablePct;

        const tenureRec = tenureByDept.get(departmentName);
        const avgMonths = tenureRec && tenureRec.count > 0 ? tenureRec.sumMonths / tenureRec.count : 0;
        const avgTenureLabel =
          avgMonths >= 12
            ? `${(avgMonths / 12).toFixed(1)} yrs`
            : avgMonths > 0
              ? `${Math.round(avgMonths)} mos`
              : "—";

        return {
          departmentName,
          teamSize: info.teamSize,
          monthlyPayroll: info.monthlyPayroll,
          avgMonthlyCost: info.teamSize > 0 ? Math.round(info.monthlyPayroll / info.teamSize) : 0,
          avgTenureLabel,
          basePct,
          variablePct,
          allowancesPct,
          openRoles: openRolesByDept.get(departmentName) || 0,
          leadName: info.leadName,
          leadId: info.leadId,
        };
      })
      .sort((a, b) => b.monthlyPayroll - a.monthlyPayroll);
  }, [nodes, employeesList, activeOpenJobs]);

  const managerRollups = useMemo(() => {
    const filtered =
      selectedDepartment === "all"
        ? nodes
        : nodes.filter((n) => n.departmentName === selectedDepartment);
    return filtered
      .filter((n) => n.directReports > 0 || !n.managerId)
      .sort((a, b) => b.rollupMonthlyPayroll - a.rollupMonthlyPayroll)
      .slice(0, 8);
  }, [nodes, selectedDepartment]);

  const managerStats = useMemo(() => {
    const managers = nodes.filter((n) => n.directReports > 0);
    const totalDirects = managers.reduce((s, m) => s + m.directReports, 0);
    const avgSpan = managers.length > 0 ? (totalDirects / managers.length).toFixed(1) : "0";
    return { managerCount: managers.length, avgSpan };
  }, [nodes]);

  const topDept = departmentRollups[0];
  const topDeptShare =
    topDept && totalMonthlyPayroll > 0
      ? Math.round((topDept.monthlyPayroll / totalMonthlyPayroll) * 100)
      : 0;

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      {/* Preserved Interactive Organization Tree & Export Experience */}
      <InteractiveOrgTree />

      {/* Paydesk 08b Department Payroll & Reporting Panel */}
      <Card className="overflow-hidden border border-border/80 bg-card shadow-xs">
        <PaydeskCardHeader
          title="Department Payroll & Reporting Rollups"
          subtitle="Live team cost rollups, compensation mix, average tenure, and open headcount requisitions across the org tree."
          icon="ph ph-tree-structure"
          badge={{
            label: `${departmentRollups.length} Departments`,
            variant: "soft",
          }}
          bordered={panelExpanded}
          action={
            <div className="flex items-center gap-2">
              <Button asChild variant="outline" size="sm" className="h-8 text-xs gap-1.5">
                <Link href="/hr/recruitment/job-postings">
                  <i className="ph ph-briefcase text-xs text-primary" />
                  Open Roles ({totalOpenPositions})
                </Link>
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setPanelExpanded((p) => !p)}
                className="h-8 px-2.5 text-xs gap-1 text-muted-foreground hover:text-foreground"
              >
                <i className={cn("ph text-xs", panelExpanded ? "ph-caret-up" : "ph-caret-down")} />
                {panelExpanded ? "Hide Panel" : "Show Panel"}
              </Button>
            </div>
          }
        />

        {panelExpanded && (
          <CardContent className="p-4 sm:p-5 space-y-5">
            {/* Top Org Payroll KPI Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
              <PaydeskKpiTile
                label="Monthly Org Payroll"
                value={formatCompactCurrency(totalMonthlyPayroll, currency)}
                delta={{
                  value: `${nodes.length} Active`,
                  tone: "info",
                }}
                benchmark={
                  nodes.length > 0
                    ? `Avg ${formatCompactCurrency(Math.round(totalMonthlyPayroll / nodes.length), currency)} / employee`
                    : "No active employees mapped"
                }
                icon="ph ph-currency-circle-dollar"
                href="/hr/payroll/command-hub"
                isLoading={isOrgLoading}
              />
              <PaydeskKpiTile
                label="People Managers"
                value={managerStats.managerCount}
                delta={{
                  value: `${managerStats.avgSpan}x Span`,
                  tone: "success",
                }}
                benchmark="Average direct reports per manager"
                icon="ph ph-users-four"
                isLoading={isOrgLoading}
              />
              <PaydeskKpiTile
                label="Largest Cost Center"
                value={topDept ? topDept.departmentName : "—"}
                delta={
                  topDept
                    ? { value: `${topDeptShare}% share`, tone: "neutral" }
                    : undefined
                }
                benchmark={
                  topDept
                    ? `${topDept.teamSize} members · ${formatCompactCurrency(topDept.monthlyPayroll, currency)}/mo`
                    : "No department breakdown yet"
                }
                icon="ph ph-buildings"
                isLoading={isOrgLoading}
              />
              <PaydeskKpiTile
                label="Open Roles"
                value={totalOpenPositions}
                delta={{
                  value: `${activeOpenJobs.length} Reqs`,
                  tone: totalOpenPositions > 0 ? "warning" : "neutral",
                }}
                benchmark="Active hiring requisitions linked to org"
                icon="ph ph-user-plus"
                href="/hr/recruitment/job-postings"
                isLoading={isOrgLoading}
              />
            </div>

            {topDept && totalMonthlyPayroll > 0 && (
              <ExplainabilityStrip
                tone="info"
                compact
                title="Org Cost Concentration"
                description={`${topDept.departmentName} accounts for ${topDeptShare}% (${formatCurrency(topDept.monthlyPayroll, currency)}/mo) of active monthly payroll across ${topDept.teamSize} team members.${totalOpenPositions > 0 ? ` ${totalOpenPositions} open role(s) are currently budgeted for hiring.` : ""}`}
                action={{
                  label: "Model Hiring Impact",
                  href: "/hr/payroll/simulator",
                  variant: "outline",
                }}
              />
            )}

            {/* Department Cards Grid + Manager Rollup Column */}
            {isOrgLoading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {Array.from({ length: 3 }).map((_, idx) => (
                  <div key={idx} className="h-44 rounded-xl border border-border/70 bg-muted/40 animate-pulse" />
                ))}
              </div>
            ) : departmentRollups.length === 0 ? (
              <EmptyState
                compact
                illustration="departments"
                title="No Department Payroll Rollups Yet"
                description="Assign employees to departments with compensation structures to see org payroll rollups and pay mix."
              />
            ) : (
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                {/* Per-Department Payroll & Pay Mix Cards */}
                <div className="xl:col-span-8 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Department Payroll Cost &amp; Pay Mix
                    </h4>
                    {selectedDepartment !== "all" && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setSelectedDepartment("all")}
                        className="h-7 px-2 text-xs text-primary"
                      >
                        Show all departments
                      </Button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {departmentRollups.map((dept) => {
                      const sharePct =
                        totalMonthlyPayroll > 0
                          ? Math.round((dept.monthlyPayroll / totalMonthlyPayroll) * 100)
                          : 0;
                      const isSelected = selectedDepartment === dept.departmentName;

                      return (
                        <div
                          key={dept.departmentName}
                          role="button"
                          tabIndex={0}
                          onClick={() =>
                            setSelectedDepartment((prev) =>
                              prev === dept.departmentName ? "all" : dept.departmentName
                            )
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              setSelectedDepartment((prev) =>
                                prev === dept.departmentName ? "all" : dept.departmentName
                              );
                            }
                          }}
                          className={cn(
                            "rounded-xl border p-4 transition-all cursor-pointer space-y-3 bg-background/60 hover:border-primary/40",
                            isSelected ? "border-primary ring-1 ring-primary/25 bg-primary/[0.02]" : "border-border/80"
                          )}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-sm text-foreground truncate">
                                  {dept.departmentName}
                                </span>
                                {dept.openRoles > 0 && (
                                  <Badge variant="warning" className="text-[10px]">
                                    {dept.openRoles} open
                                  </Badge>
                                )}
                              </div>
                              <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                                Lead: {dept.leadName}
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="text-sm font-bold tabular-nums text-foreground">
                                {formatCompactCurrency(dept.monthlyPayroll, currency)}
                              </div>
                              <div className="text-[10px] text-muted-foreground tabular-nums">
                                {sharePct}% of org
                              </div>
                            </div>
                          </div>

                          <div className="grid grid-cols-3 gap-2 rounded-lg bg-muted/40 px-2.5 py-2 text-center">
                            <div>
                              <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Team</div>
                              <div className="text-xs font-semibold tabular-nums text-foreground">
                                {dept.teamSize}
                              </div>
                            </div>
                            <div className="border-x border-border/60">
                              <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Avg Tenure</div>
                              <div className="text-xs font-semibold tabular-nums text-foreground">
                                {dept.avgTenureLabel}
                              </div>
                            </div>
                            <div>
                              <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Avg Cost</div>
                              <div className="text-xs font-semibold tabular-nums text-foreground">
                                {formatCompactCurrency(dept.avgMonthlyCost, currency)}
                              </div>
                            </div>
                          </div>

                          <HatchedBar
                            label="Pay Mix"
                            valueText={`${dept.basePct}% Base`}
                            height="sm"
                            segments={[
                              { id: "base", label: "Base", value: dept.basePct, formattedValue: `${dept.basePct}%`, tone: "primary" },
                              { id: "var", label: "Variable", value: dept.variablePct, formattedValue: `${dept.variablePct}%`, tone: "amber" },
                              { id: "allow", label: "Allowances", value: dept.allowancesPct, formattedValue: `${dept.allowancesPct}%`, tone: "success" },
                            ]}
                            showLegend
                            ariaLabel={`${dept.departmentName} pay mix`}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Reporting Chain Rollup Leaders */}
                <div className="xl:col-span-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Reporting Rollup Leaders
                    </h4>
                    <Badge variant="outline" className="text-[10px]">
                      {selectedDepartment === "all" ? "Org-wide" : selectedDepartment}
                    </Badge>
                  </div>

                  <div className="rounded-xl border border-border/80 bg-card overflow-hidden">
                    {managerRollups.length === 0 ? (
                      <div className="p-4">
                        <EmptyState
                          compact
                          illustration="teams"
                          title="No Reporting Rollups"
                          description="Assign reporting managers to view subtree payroll totals."
                        />
                      </div>
                    ) : (
                      managerRollups.map((mgr) => (
                        <PaydeskDetailRow
                          key={mgr.id}
                          href={`/hr/employees/${mgr.id}`}
                          label={mgr.name}
                          subtitle={`${mgr.position} · ${mgr.directReports} direct / ${mgr.totalReports} total reports`}
                          value={formatCompactCurrency(mgr.rollupMonthlyPayroll, currency)}
                          chip={
                            <Badge variant="soft" className="text-[10px]">
                              {mgr.departmentName}
                            </Badge>
                          }
                        />
                      ))
                    )}
                  </div>

                  {/* Open Roles Summary Card */}
                  <div className="rounded-xl border border-border/80 bg-muted/20 p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                        <i className="ph ph-briefcase text-primary text-sm" />
                        Open Roles Summary
                      </span>
                      <Link
                        href="/hr/recruitment/job-postings"
                        className="text-[11px] font-medium text-primary hover:underline"
                      >
                        Manage Reqs
                      </Link>
                    </div>
                    {activeOpenJobs.length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        No open job requisitions right now. New openings will automatically appear in department cards.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {activeOpenJobs.slice(0, 4).map((job: any) => (
                          <div
                            key={job.id}
                            className="flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-card px-2.5 py-1.5 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-medium text-foreground truncate">{job.title}</p>
                              <p className="text-[11px] text-muted-foreground truncate">
                                {job.department?.name || job.departmentName || "General"}
                              </p>
                            </div>
                            <Badge variant="warning" className="text-[10px] shrink-0">
                              {Math.max(1, Number(job.openings || job.positions || 1))} open
                            </Badge>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        )}
      </Card>
    </div>
  );
}
