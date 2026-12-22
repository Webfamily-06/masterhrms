"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Scale, TrendingUp, TrendingDown, Lock, SlidersHorizontal } from "lucide-react";
import PostFnfDrawer from "./post-fnf-drawer";

function formatInr(amount: number | string | null | undefined) {
  const num = Number(amount || 0);
  const abs = Math.abs(num).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return num < 0 ? `-₹${abs}` : `₹${abs}`;
}

export default function PostFnfAdjustmentsTab() {
  const [search, setSearch] = useState("");
  const [drawerExit, setDrawerExit] = useState<{
    exitId: string;
    exitCode: string;
    employeeName: string;
  } | null>(null);

  const { data, isLoading } = useQuery<any>({
    queryKey: ["hr-post-fnf-summary"],
    queryFn: async () => {
      const res: any = await api.get("/v1/hr/lifecycle/post-fnf/summary");
      return res?.data ?? res;
    },
  });

  const exits: any[] = data?.exits || [];
  const totals = data?.totals || {};

  const filtered = exits.filter((row) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    const empName = `${row.employee?.firstName || ""} ${row.employee?.lastName || ""}`.toLowerCase();
    return (
      empName.includes(q) ||
      String(row.exitCode || "").toLowerCase().includes(q) ||
      String(row.employee?.employeeCode || "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Tracked Exit Cases"
          value={String(exits.length)}
          icon={Lock}
          description="Closed F&F preserved immutably"
        />
        <StatCard
          title="Post-F&F Credits"
          value={`+${formatInr(totals.positiveTotal || 0)}`}
          icon={TrendingUp}
          description="Bonuses, commissions & reimbursements"
        />
        <StatCard
          title="Clawbacks & Recoveries"
          value={`-${formatInr(totals.negativeTotal || 0)}`}
          icon={TrendingDown}
          description="Post-exit negative adjustments"
        />
        <StatCard
          title="Net Post-F&F Delta"
          value={formatInr(totals.netAdjustmentDelta || 0)}
          icon={Scale}
          description={`${totals.paidCount || 0} paid · ${totals.approvedCount || 0} approved · ${totals.draftCount || 0} draft`}
        />
      </div>

      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <CardTitle className="text-base">Post-F&amp;F Additional Settlements Ledger</CardTitle>
            <CardDescription className="text-xs">
              Record trailing bonuses, commissions, delayed reimbursements, or clawback recoveries without reopening settled F&amp;F statements.
            </CardDescription>
          </div>
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search exit code or employee..."
            className="h-9 text-xs sm:w-64"
          />
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Exit &amp; Employee</TableHead>
                <TableHead>Closed F&amp;F</TableHead>
                <TableHead className="text-center">Adjustments</TableHead>
                <TableHead className="text-right">Post-F&amp;F Net Delta</TableHead>
                <TableHead className="text-right">Combined Total</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-xs text-muted-foreground">
                    Loading Post-F&amp;F summary...
                  </TableCell>
                </TableRow>
              ) : filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-xs text-muted-foreground">
                    No exit records found.
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((row: any) => {
                  const empName =
                    `${row.employee?.firstName || ""} ${row.employee?.lastName || ""}`.trim() ||
                    "Former Employee";
                  const netDelta = Number(row.summary?.netAdjustmentDelta || 0);
                  return (
                    <TableRow key={row.exitId}>
                      <TableCell>
                        <div className="font-mono text-xs font-semibold text-primary">
                          {row.exitCode}
                        </div>
                        <div className="font-medium text-sm">{empName}</div>
                        <div className="text-xs text-muted-foreground">
                          {row.employee?.employeeCode} · {row.employee?.department?.name || "General"}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="font-semibold text-xs tabular-nums">
                          {formatInr(row.fnfSettlementAmount)}
                        </div>
                        <Badge variant="outline" className="text-[10px] capitalize mt-0.5">
                          {row.fnfSettlementStatus || "pending"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge variant="secondary" className="text-xs tabular-nums">
                          {row.summary?.totalCount || 0}
                        </Badge>
                      </TableCell>
                      <TableCell
                        className={`text-right tabular-nums text-xs font-bold ${
                          netDelta > 0
                            ? "text-emerald-700 dark:text-emerald-400"
                            : netDelta < 0
                            ? "text-rose-600"
                            : "text-muted-foreground"
                        }`}
                      >
                        {netDelta > 0 ? "+" : ""}
                        {formatInr(netDelta)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-xs font-semibold">
                        {formatInr(row.summary?.combinedEffectiveSettlement || 0)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 gap-1.5 text-xs"
                          onClick={() =>
                            setDrawerExit({
                              exitId: row.exitId,
                              exitCode: row.exitCode,
                              employeeName: empName,
                            })
                          }
                        >
                          <SlidersHorizontal className="size-3.5" />
                          Manage Adjustments
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <PostFnfDrawer
        exitId={drawerExit?.exitId || null}
        exitCode={drawerExit?.exitCode}
        employeeName={drawerExit?.employeeName}
        open={Boolean(drawerExit)}
        onOpenChange={(open) => !open && setDrawerExit(null)}
      />
    </div>
  );
}
