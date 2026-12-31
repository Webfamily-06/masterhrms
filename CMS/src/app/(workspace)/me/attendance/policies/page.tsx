"use client";

import { MeQueryErrorBanner } from "../../_shared/use-me-hub-tab";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, unwrapData } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ShieldCheck, Clock, Timer, CalendarCheck, RefreshCw } from "lucide-react";

export default function MeAttendancePoliciesPage() {
  const { data: mePolicyRaw, isLoading: loadingPolicy, isFetching, isError: isPolicyErr, refetch } = useQuery({
    queryKey: ["me-attendance-policy"],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/me/attendance/policies");
      return unwrapData<any>(res) || null;
    },
  });

  // Also load tenant-resolved attendancePolicy from /api/v1/me/dashboard so synthetic fallback never hides real tenant policy (e.g. "DEMO")
  const { data: dashboardData, isLoading: loadingDash } = useQuery({
    queryKey: ["me-attendance-policy-dashboard"],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/me/dashboard");
      return unwrapData<any>(res) || null;
    },
    staleTime: 60_000,
  });

  // M-P1-16: Prefer real DB tenant policy (with `id`) over synthetic fallback, never fabricate ₹150/hr
  const activePolicy = useMemo(() => {
    const mePol = Array.isArray(mePolicyRaw) ? mePolicyRaw[0] : mePolicyRaw;
    if (mePol && mePol.id) return mePol;
    if (dashboardData?.attendancePolicy?.id) return dashboardData.attendancePolicy;
    return mePol || dashboardData?.attendancePolicy || null;
  }, [mePolicyRaw, dashboardData]);

  const isLoading = loadingPolicy && loadingDash;
  const overtimeRate =
    activePolicy?.overtimeRatePerHour != null && Number.isFinite(Number(activePolicy.overtimeRatePerHour))
      ? Number(activePolicy.overtimeRatePerHour)
      : null;

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      {isPolicyErr && <MeQueryErrorBanner message="Unable to load attendance policies." onRetry={() => void refetch()} />}
      <PageHeader
        title="My Attendance Policy"
        description="Review the active attendance, grace-time, working-hours, and overtime rules applicable to your role."
        actions={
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
        }
      />

      {isLoading ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            Loading your attendance policy...
          </CardContent>
        </Card>
      ) : !activePolicy ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            No attendance policy is currently configured for your workspace.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          <Card className="border-primary/25">
            <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="size-5 text-primary" />
                  <CardTitle className="text-lg">{activePolicy.name || "Attendance Policy"}</CardTitle>
                </div>
                <CardDescription className="text-xs">
                  {activePolicy.description ||
                    "Active company attendance rules governing daily check-in, half-day thresholds, and overtime."}
                </CardDescription>
              </div>
              <Badge className="w-fit bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border-emerald-200 capitalize">
                {activePolicy.status || "Active"}
              </Badge>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-xl border border-border/80 bg-muted/20 p-4 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Clock className="size-3.5 text-primary" />
                    Grace Period
                  </div>
                  <p className="text-xl font-bold text-foreground">
                    {Number(activePolicy.graceMinutes ?? 15)} mins
                  </p>
                  <p className="text-[11px] text-muted-foreground">Allowed after shift start</p>
                </div>

                <div className="rounded-xl border border-border/80 bg-muted/20 p-4 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <CalendarCheck className="size-3.5 text-emerald-600" />
                    Full-Day Requirement
                  </div>
                  <p className="text-xl font-bold text-foreground">
                    {Number(activePolicy.fullDayHours ?? 8)} hrs
                  </p>
                  <p className="text-[11px] text-muted-foreground">Minimum for full attendance</p>
                </div>

                <div className="rounded-xl border border-border/80 bg-muted/20 p-4 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Timer className="size-3.5 text-amber-600" />
                    Half-Day Threshold
                  </div>
                  <p className="text-xl font-bold text-foreground">
                    {Number(activePolicy.halfDayHours ?? 4)} hrs
                  </p>
                  <p className="text-[11px] text-muted-foreground">Minimum for half-day credit</p>
                </div>

                <div className="rounded-xl border border-border/80 bg-muted/20 p-4 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <ShieldCheck className="size-3.5 text-sky-600" />
                    Overtime Rate
                  </div>
                  <p className="text-xl font-bold text-foreground">
                    {overtimeRate !== null ? `₹${overtimeRate.toLocaleString("en-IN")}/hr` : "Per Policy"}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {activePolicy.overtimeThresholdHours
                      ? `After ${Number(activePolicy.overtimeThresholdHours)}h/day`
                      : "Standard overtime rules apply"}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
