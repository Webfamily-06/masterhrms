"use client";

import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Search, ShieldCheck, Eye, RefreshCw, CalendarDays, Clock, CheckCircle2 } from "lucide-react";

interface EssPolicyRow {
  rowKey: string;
  id: string;
  leaveTypeId: string;
  leaveTypeName: string;
  policyName: string;
  code: string;
  description: string;
  color: string;
  isPaid: boolean;
  daysPerYear: number;
  minDays: number;
  maxConsecutiveDays: number;
  noticeDays: number;
  carryForwardEnabled: boolean;
  maxCarryForwardDays: number;
  halfDayAllowed: boolean;
  requiresApproval: boolean;
  probationAllowed: boolean;
  requiresDocument: boolean;
  accrualType: string;
  createdAt: string | null;
}

export default function MeLeavePoliciesPage() {
  const currentYear = new Date().getUTCFullYear();
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [search, setSearch] = useState("");
  const [selectedPolicy, setSelectedPolicy] = useState<EssPolicyRow | null>(null);

  const { data: catalogPayload, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["me-leave-policies-catalog", selectedYear],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/me/leave/catalog", {
        params: { year: selectedYear },
      });
      return res?.data ?? res ?? {};
    },
    staleTime: 30_000,
  });

  // M-P1-14: Guaranteed unique composite keys (`policy.id + leaveTypeId + idx`) & proper `maxCarryForwardDays` mapping
  const policies: EssPolicyRow[] = useMemo(() => {
    const rawTypes: any[] = Array.isArray(catalogPayload?.leaveTypes)
      ? catalogPayload.leaveTypes
      : Array.isArray(catalogPayload)
        ? catalogPayload
        : [];

    return rawTypes
      .filter((item: any) => {
        const st = String(item?.status || "active").toLowerCase();
        if (st === "inactive" || st === "disabled" || st === "archived") return false;
        const label = String(item?.name || item?.leaveTypeName || "");
        return !/\btest\b|-\d{10,}|_\d{10,}/i.test(label);
      })
      .map((item: any, idx: number) => {
        const pol = item.policy || {};
        const policyId = pol.id || item.id || `pol-${idx}`;
        const leaveTypeId = item.id || item.leaveTypeId || `lt-${idx}`;
        const maxCarry = Number(
          pol.maxCarryForwardDays ??
            item.maxCarryForwardDays ??
            pol.carryForwardDays ??
            pol.carryForward ??
            item.carryForwardDays ??
            0
        );
        const cfEnabled =
          pol.carryForwardEnabled !== undefined
            ? Boolean(pol.carryForwardEnabled)
            : maxCarry > 0;

        return {
          rowKey: `${policyId}-${leaveTypeId}-${idx}`,
          id: policyId,
          leaveTypeId,
          leaveTypeName: item.name || item.leaveTypeName || "Leave Type",
          policyName: pol.name || `${item.name || "Standard"} Policy`,
          code: pol.code || item.code || "STD",
          description: pol.description || item.description || "",
          color: item.color || "#3B82F6",
          isPaid: item.isPaid !== false,
          daysPerYear: Number(item.daysPerYear ?? item.allocated ?? item.entitled ?? pol.annualEntitlement ?? 0),
          minDays: Number(pol.minDays ?? 0.5),
          maxConsecutiveDays: Number(pol.maxConsecutiveDays ?? item.maxConsecutiveDays ?? 0),
          noticeDays: Number(pol.noticeDays ?? item.noticeDays ?? 0),
          carryForwardEnabled: cfEnabled,
          maxCarryForwardDays: cfEnabled ? maxCarry : 0,
          halfDayAllowed: Boolean(pol.halfDayAllowed ?? item.halfDayAllowed ?? true),
          requiresApproval: pol.requiresApproval !== false,
          probationAllowed: pol.probationAllowed !== false,
          requiresDocument: Boolean(pol.requiresDocument ?? item.requiresDocument),
          accrualType: String(pol.accrualType || pol.accrualFrequency || "Annual"),
          createdAt: pol.createdAt || item.createdAt || null,
        };
      });
  }, [catalogPayload]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return policies;
    return policies.filter(
      (p) =>
        p.leaveTypeName.toLowerCase().includes(q) ||
        p.policyName.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
    );
  }, [policies, search]);

  const carryForwardCount = policies.filter((p) => p.maxCarryForwardDays > 0).length;
  const halfDayCount = policies.filter((p) => p.halfDayAllowed).length;

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="My Leave Policies"
        description="Review the leave rules, notice requirements, and carry-forward limits applicable to your profile."
        actions={
          <div className="flex items-center gap-2">
            <select
              aria-label="Select policy year"
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="h-9 rounded-lg border border-input bg-background px-3 text-xs font-medium"
            >
              {[currentYear - 1, currentYear, currentYear + 1].map((yr) => (
                <option key={yr} value={yr}>
                  Year {yr}
                </option>
              ))}
            </select>
            <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching} className="h-9 text-xs gap-1.5">
              <RefreshCw className={`size-3.5 ${isFetching ? "animate-spin" : ""}`} />
              Refresh
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Applicable Policies</p>
              <p className="text-2xl font-bold mt-0.5">{policies.length}</p>
            </div>
            <ShieldCheck className="size-6 text-primary/70" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Carry Forward Eligible</p>
              <p className="text-2xl font-bold mt-0.5">{carryForwardCount}</p>
            </div>
            <CalendarDays className="size-6 text-emerald-600/80" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Half-Day Supported</p>
              <p className="text-2xl font-bold mt-0.5">{halfDayCount}</p>
            </div>
            <Clock className="size-6 text-sky-600/80" />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4">
          <div>
            <CardTitle className="text-base">Leave Rules &amp; Entitlements ({filtered.length})</CardTitle>
            <CardDescription className="text-xs">
              Effective company policies mapped to your active leave types.
            </CardDescription>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search leave type or policy..."
              className="pl-9 h-9 text-xs"
            />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              Loading your leave policies...
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              No leave policies found matching your search.
            </div>
          ) : (
            <>
              <div className="hidden md:block overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Leave Type</TableHead>
                      <TableHead>Policy Name</TableHead>
                      <TableHead>Annual Quota</TableHead>
                      <TableHead>Carry Forward</TableHead>
                      <TableHead>Notice Period</TableHead>
                      <TableHead>Max Consecutive</TableHead>
                      <TableHead>Half-Day</TableHead>
                      <TableHead className="text-right">Details</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filtered.map((pol) => (
                      <TableRow key={pol.rowKey}>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <span
                              className="size-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: pol.color }}
                            />
                            <span className="font-semibold text-sm">{pol.leaveTypeName}</span>
                            <Badge variant="outline" className="text-[10px]">
                              {pol.isPaid ? "Paid" : "Unpaid"}
                            </Badge>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="text-sm font-medium">{pol.policyName}</div>
                          <div className="text-[11px] text-muted-foreground">{pol.code}</div>
                        </TableCell>
                        <TableCell className="font-semibold">
                          {pol.daysPerYear > 0 ? `${pol.daysPerYear} days` : "As per policy"}
                        </TableCell>
                        <TableCell>
                          {pol.maxCarryForwardDays > 0 ? (
                            <Badge variant="secondary" className="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                              Up to {pol.maxCarryForwardDays} days
                            </Badge>
                          ) : (
                            <span className="text-xs text-muted-foreground">Not allowed (0 days)</span>
                          )}
                        </TableCell>
                        <TableCell className="text-sm">
                          {pol.noticeDays > 0 ? `${pol.noticeDays} day(s)` : "No advance notice"}
                        </TableCell>
                        <TableCell className="text-sm">
                          {pol.maxConsecutiveDays > 0 ? `${pol.maxConsecutiveDays} days` : "No cap"}
                        </TableCell>
                        <TableCell>
                          <Badge variant={pol.halfDayAllowed ? "outline" : "secondary"} className="text-[11px]">
                            {pol.halfDayAllowed ? "Allowed" : "Full-day only"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setSelectedPolicy(pol)}
                            className="h-8 gap-1 text-xs"
                          >
                            <Eye className="size-3.5" />
                            View
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="md:hidden divide-y divide-border">
                {filtered.map((pol) => (
                  <div key={`card-${pol.rowKey}`} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="size-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: pol.color }}
                        />
                        <div>
                          <p className="font-semibold text-sm">{pol.leaveTypeName}</p>
                          <p className="text-xs text-muted-foreground">{pol.policyName}</p>
                        </div>
                      </div>
                      <Badge variant="outline" className="text-[10px]">
                        {pol.isPaid ? "Paid" : "Unpaid"}
                      </Badge>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
                      <div>Carry Forward: <strong className="text-foreground">{pol.maxCarryForwardDays} days</strong></div>
                      <div>Notice: <strong className="text-foreground">{pol.noticeDays} day(s)</strong></div>
                      <div>Max Consecutive: <strong className="text-foreground">{pol.maxConsecutiveDays || "—"}</strong></div>
                      <div>Half-Day: <strong className="text-foreground">{pol.halfDayAllowed ? "Yes" : "No"}</strong></div>
                    </div>
                    <div className="flex justify-end">
                      <Button variant="outline" size="sm" onClick={() => setSelectedPolicy(pol)} className="h-8 text-xs gap-1">
                        <Eye className="size-3.5" />
                        View Details
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Dialog open={Boolean(selectedPolicy)} onOpenChange={(o) => !o && setSelectedPolicy(null)}>
        <DialogContent className="sm:max-w-lg rounded-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CheckCircle2 className="size-4 text-primary" />
              {selectedPolicy?.leaveTypeName} — {selectedPolicy?.policyName}
            </DialogTitle>
            <DialogDescription>
              {selectedPolicy?.description || "Official company leave rules applicable to your assignment."}
            </DialogDescription>
          </DialogHeader>
          {selectedPolicy && (
            <div className="grid grid-cols-2 gap-3 py-2 text-xs">
              <div className="p-3 rounded-lg bg-muted/40">
                <p className="text-muted-foreground">Policy Code</p>
                <p className="font-semibold mt-0.5">{selectedPolicy.code}</p>
              </div>
              <div className="p-3 rounded-lg bg-muted/40">
                <p className="text-muted-foreground">Accrual Schedule</p>
                <p className="font-semibold mt-0.5 capitalize">{selectedPolicy.accrualType}</p>
              </div>
              <div className="p-3 rounded-lg bg-muted/40">
                <p className="text-muted-foreground">Max Carry Forward</p>
                <p className="font-semibold mt-0.5">
                  {selectedPolicy.maxCarryForwardDays > 0
                    ? `${selectedPolicy.maxCarryForwardDays} days`
                    : "0 days (No carry forward)"}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-muted/40">
                <p className="text-muted-foreground">Advance Notice Required</p>
                <p className="font-semibold mt-0.5">
                  {selectedPolicy.noticeDays > 0 ? `${selectedPolicy.noticeDays} day(s)` : "None"}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-muted/40">
                <p className="text-muted-foreground">Max Consecutive Days</p>
                <p className="font-semibold mt-0.5">
                  {selectedPolicy.maxConsecutiveDays > 0 ? `${selectedPolicy.maxConsecutiveDays} days` : "No cap"}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-muted/40">
                <p className="text-muted-foreground">Probation / Half-Day</p>
                <p className="font-semibold mt-0.5">
                  {selectedPolicy.probationAllowed ? "Probation OK" : "Post-probation"} ·{" "}
                  {selectedPolicy.halfDayAllowed ? "Half-day OK" : "Full-day"}
                </p>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setSelectedPolicy(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
