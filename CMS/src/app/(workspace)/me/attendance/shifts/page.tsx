"use client";

import { MeQueryErrorBanner } from "../../_shared/use-me-hub-tab";
import { useMemo } from "react";
import { Link } from "@/src/lib/router-compat";
import { useQuery } from "@tanstack/react-query";
import { api, unwrapData } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Clock, Calendar, ArrowLeftRight, RefreshCw, CheckCircle2 } from "lucide-react";

function formatDate(val?: string | null) {
  if (!val) return "—";
  const d = new Date(val);
  return Number.isNaN(d.getTime())
    ? String(val).slice(0, 10)
    : d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" });
}

export default function MeShiftsPage() {
  const { data: shiftPayload, isLoading: loadingShifts, isFetching, isError: isShiftsErr, refetch } = useQuery({
    queryKey: ["me-attendance-shifts"],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/me/attendance/shifts");
      return unwrapData<any>(res) || {};
    },
  });

  // Also load active default shift from /api/v1/me/dashboard so employees with default shift assignments never see "0 shifts"
  const { data: dashboardData, isLoading: loadingDash } = useQuery({
    queryKey: ["me-attendance-shifts-dashboard"],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/me/dashboard");
      return unwrapData<any>(res) || {};
    },
    staleTime: 60_000,
  });

  const rosters: any[] = useMemo(() => {
    if (Array.isArray(shiftPayload?.rosters)) return shiftPayload.rosters;
    if (Array.isArray(shiftPayload?.shifts)) return shiftPayload.shifts;
    if (Array.isArray(shiftPayload)) return shiftPayload;
    return [];
  }, [shiftPayload]);

  const swaps: any[] = useMemo(() => {
    return Array.isArray(shiftPayload?.swaps) ? shiftPayload.swaps : [];
  }, [shiftPayload]);

  const activeDefaultShift = useMemo(() => {
    if (rosters.length > 0 && rosters[0]?.shift) {
      return rosters[0].shift;
    }
    return dashboardData?.shiftToday || null;
  }, [rosters, dashboardData]);

  // Build normalized display list of assigned shifts (rosters + active default shift)
  const assignedShiftRows = useMemo(() => {
    if (rosters.length > 0) {
      return rosters.map((r: any) => ({
        id: r.id,
        dateLabel: formatDate(r.rosterDate || r.date),
        shiftName: r.shift?.name || r.shiftName || "Assigned Shift",
        startTime: r.shift?.startTime || r.startTime || "09:30",
        endTime: r.shift?.endTime || r.endTime || "18:30",
        graceMinutes: Number(r.shift?.graceMinutes ?? dashboardData?.shiftToday?.graceMinutes ?? 15),
        source: "Roster Schedule",
      }));
    }
    if (activeDefaultShift) {
      return [
        {
          id: activeDefaultShift.id || "default-assigned-shift",
          dateLabel: "Recurring Workweek",
          shiftName: activeDefaultShift.name || "General Shift",
          startTime: activeDefaultShift.startTime || "09:30",
          endTime: activeDefaultShift.endTime || "18:30",
          graceMinutes: Number(activeDefaultShift.graceMinutes ?? 15),
          source: "Primary Assigned Shift",
        },
      ];
    }
    return [];
  }, [rosters, activeDefaultShift, dashboardData]);

  const isLoading = loadingShifts && loadingDash;

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      {isShiftsErr && <MeQueryErrorBanner message="Unable to load shift schedule." onRetry={() => void refetch()} />}
      <PageHeader
        title="My Shifts & Work Schedule"
        description="View your assigned shift timing, grace window, upcoming roster entries, and shift swap activity."
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              disabled={isFetching}
              className="h-9 text-xs gap-1.5"
            >
              <RefreshCw className={`size-3.5 ${isFetching ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Link to="/me/attendance/shift-swaps">
              <Button size="sm" className="h-9 text-xs gap-1.5">
                <ArrowLeftRight className="size-3.5" />
                Request Shift Swap
              </Button>
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Primary Shift</p>
              <p className="text-lg font-bold mt-0.5 truncate">
                {activeDefaultShift?.name || "Not Assigned"}
              </p>
              {activeDefaultShift && (
                <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">
                  {activeDefaultShift.startTime || "09:30"} – {activeDefaultShift.endTime || "18:30"}
                </p>
              )}
            </div>
            <Clock className="size-6 text-primary/70 shrink-0" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Assigned Shifts</p>
              <p className="text-2xl font-bold mt-0.5">{assignedShiftRows.length}</p>
            </div>
            <Calendar className="size-6 text-emerald-600/80 shrink-0" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Shift Swap Requests</p>
              <p className="text-2xl font-bold mt-0.5">{swaps.length}</p>
            </div>
            <ArrowLeftRight className="size-6 text-sky-600/80 shrink-0" />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">My Assigned Shift Schedule ({assignedShiftRows.length})</CardTitle>
          <CardDescription className="text-xs">
            Your active shift timings and any date-specific roster schedules published by HR.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="py-10 text-center text-sm text-muted-foreground">
              Loading your shift schedule...
            </div>
          ) : assignedShiftRows.length === 0 ? (
            <div className="py-10 text-center text-sm text-muted-foreground">
              No shift schedule has been assigned to your profile yet. Please contact HR.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Shift Name</TableHead>
                    <TableHead>Schedule / Date</TableHead>
                    <TableHead>Working Hours</TableHead>
                    <TableHead>Grace Window</TableHead>
                    <TableHead>Assignment Type</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {assignedShiftRows.map((row: any) => (
                    <TableRow key={row.id}>
                      <TableCell className="font-semibold text-sm flex items-center gap-2">
                        <CheckCircle2 className="size-4 text-emerald-600 shrink-0" />
                        {row.shiftName}
                      </TableCell>
                      <TableCell className="text-xs">{row.dateLabel}</TableCell>
                      <TableCell className="text-xs font-medium tabular-nums">
                        {row.startTime} – {row.endTime}
                      </TableCell>
                      <TableCell className="text-xs">
                        {row.graceMinutes} min
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="text-xs">
                          {row.source}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
