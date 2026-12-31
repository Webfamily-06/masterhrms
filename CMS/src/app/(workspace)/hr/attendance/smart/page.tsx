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
import { EmployeeCombobox } from "@/components/ui/employee-combobox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { SmartAttendanceGeoMap } from "@/components/maps/hrms-maps";

type TabId = "punches" | "flagged" | "field" | "kiosks" | "faces";

function formatDateTime(d: string | Date | null | undefined) {
  if (!d) return "—";
  const parsed = new Date(d);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

export default function HrSmartAttendancePage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<TabId>("punches");

  // New Kiosk modal state
  const [kioskOpen, setKioskOpen] = useState(false);
  const [kioskName, setKioskName] = useState("");
  const [kioskCode, setKioskCode] = useState("");
  const [kioskPin, setKioskPin] = useState("1234");
  const [kioskBranchId, setKioskBranchId] = useState("");
  const [kioskLocation, setKioskLocation] = useState("");
  const [requireSelfie, setRequireSelfie] = useState(true);
  const [allowOfflineQueue, setAllowOfflineQueue] = useState(true);

  // HR Face Enrollment modal state (P4-HR02-003: real image upload/capture only — never synthetic tokens)
  const [enrollOpen, setEnrollOpen] = useState(false);
  const [enrollEmpId, setEnrollEmpId] = useState("");
  const [enrollPhotoDataUrl, setEnrollPhotoDataUrl] = useState("");

  const { data: overviewRes, isLoading, error, refetch } = useQuery<any>({
    queryKey: ["hr-smart-attendance-overview"],
    queryFn: async () => {
      const res: any = await api.get("/hr/smart-attendance/overview");
      return res?.data || res || {};
    },
    retry: false,
  });

  const errCode = (error as any)?.code || (error as any)?.data?.code;
  const addonLocked = errCode === "ADDON_REQUIRED" || errCode === "ADDON_EXPIRED_READ_ONLY";
  const stats = overviewRes?.stats || {
    todayPunches: 0,
    totalPunches: 0,
    flaggedCount: 0,
    faceMatchRatePct: 100,
    enrolledFaces: 0,
    activeKiosks: 0,
    activeFieldVisits: 0,
    totalFieldDistanceKm: 0,
  };
  const punches: any[] = Array.isArray(overviewRes?.punches) ? overviewRes.punches : [];
  const flaggedPunches = punches.filter((p) => p.verificationStatus === "flagged");
  const kiosks: any[] = Array.isArray(overviewRes?.kiosks) ? overviewRes.kiosks : [];
  const fieldVisits: any[] = Array.isArray(overviewRes?.fieldVisits) ? overviewRes.fieldVisits : [];
  const faceProfiles: any[] = Array.isArray(overviewRes?.faceProfiles) ? overviewRes.faceProfiles : [];
  const branches: any[] = Array.isArray(overviewRes?.branches) ? overviewRes.branches : [];
  const employees: any[] = Array.isArray(overviewRes?.employees) ? overviewRes.employees : [];

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["hr-smart-attendance-overview"] });
    queryClient.invalidateQueries({ queryKey: ["hr-smart-attendance-kiosks-mode"] });
  };

  const reviewPunchMut = useMutation({
    mutationFn: async ({ id, decision }: { id: string; decision: "approved" | "rejected" }) =>
      api.post(`/hr/smart-attendance/punches/${id}/review`, { decision }),
    onSuccess: (res: any, vars) => {
      const data = res?.data || res || {};
      if (data?.syncWarning) {
        toast.warning(data.syncWarning);
      } else {
        toast.success(`Punch ${vars.decision} and synced.`);
      }
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to review punch."),
  });

  const createKioskMut = useMutation({
    mutationFn: async () =>
      api.post("/hr/smart-attendance/kiosks", {
        name: kioskName.trim(),
        kioskCode: kioskCode.trim().toUpperCase(),
        pin: kioskPin.trim(),
        branchId: kioskBranchId || undefined,
        locationLabel: kioskLocation.trim() || undefined,
        requireSelfie,
        allowOfflineQueue,
      }),
    onSuccess: () => {
      toast.success("Shop-floor Kiosk terminal registered.");
      setKioskOpen(false);
      setKioskName("");
      setKioskCode("");
      setKioskPin("1234");
      setKioskBranchId("");
      setKioskLocation("");
      setRequireSelfie(true);
      setAllowOfflineQueue(true);
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to register kiosk."),
  });

  const toggleKioskMut = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: "active" | "inactive" }) =>
      api.patch(`/hr/smart-attendance/kiosks/${id}`, { status }),
    onSuccess: () => {
      toast.success("Kiosk status updated.");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to update kiosk."),
  });

  const enrollFaceMut = useMutation({
    mutationFn: async () => {
      if (!enrollPhotoDataUrl || !enrollPhotoDataUrl.startsWith("data:image/")) {
        throw new Error("Please capture or upload a real reference photo before enrolling.");
      }
      return api.post(`/hr/smart-attendance/employees/${enrollEmpId}/enroll-face`, {
        selfiePhotoUrl: enrollPhotoDataUrl,
      });
    },
    onSuccess: () => {
      toast.success("Employee reference face profile enrolled.");
      setEnrollOpen(false);
      setEnrollEmpId("");
      setEnrollPhotoDataUrl("");
      invalidate();
    },
    onError: (err: any) =>
      toast.error(
        err?.response?.data?.error ||
          err?.message ||
          "Failed to enroll face profile. Ensure the employee has granted active DPDP biometric consent."
      ),
  });

  const handleKioskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!kioskName.trim() || !kioskCode.trim()) {
      toast.error("Terminal name and unique kiosk code are required.");
      return;
    }
    if (!/^\d{4,6}$/.test(kioskPin.trim())) {
      toast.error("Unlock PIN must be 4 to 6 digits.");
      return;
    }
    createKioskMut.mutate();
  };

  const handleEnrollSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!enrollEmpId) {
      toast.error("Please select an employee to enroll.");
      return;
    }
    if (!enrollPhotoDataUrl || !enrollPhotoDataUrl.startsWith("data:image/")) {
      toast.error("A real live camera snapshot or uploaded reference photo (JPEG/PNG/WebP) is required.");
      return;
    }
    enrollFaceMut.mutate();
  };

  const handleEnrollFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      toast.error("Only JPEG, PNG, or WebP face reference images are accepted.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Reference photo must be 2 MB or smaller.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string" && reader.result.startsWith("data:image/")) {
        setEnrollPhotoDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="w-full min-w-0 space-y-4 page-enter">
      <PageHeader
        title="Smart Attendance Command Center"
        description="Monitor selfie face-match check-ins, branch geofence compliance, field-force GPS visits, and shared shop-floor kiosk terminals."
        actions={
          !addonLocked && (
            <div className="flex flex-wrap gap-2">
              <Link href="/hr/attendance/kiosk">
                <Button variant="outline" size="sm">
                  <i className="ph ph-device-tablet-camera mr-1.5" />
                  Launch Kiosk Mode
                </Button>
              </Link>
              <Button variant="outline" size="sm" onClick={() => setEnrollOpen(true)}>
                <i className="ph ph-scan-smiley mr-1.5" />
                Enroll Face
              </Button>
              <Button variant="primary" size="sm" onClick={() => setKioskOpen(true)}>
                <i className="ph ph-plus mr-1.5" />
                Add Kiosk Terminal
              </Button>
            </div>
          )
        }
      />

      {addonLocked ? (
        <Alert variant="ghost-warning">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full">
            <div className="flex items-start gap-2.5">
              <i className="ph ph-lock-key text-lg mt-0.5" />
              <div>
                <p className="font-semibold">Smart Attendance Add-on Required</p>
                <p className="text-xs opacity-90">
                  Activate the <code>smart-attendance</code> add-on from the App Marketplace to unlock selfie face matching, field-force GPS logs, and shop-floor Kiosk Mode.
                </p>
              </div>
            </div>
            <Link href="/tenant/addon">
              <Button variant="primary" size="sm">
                <i className="ph ph-storefront mr-1.5" />
                Open Marketplace
              </Button>
            </Link>
          </div>
        </Alert>
      ) : (
        <>
          {error && (
            <Alert variant="ghost-danger">
              <div className="flex items-center justify-between gap-3 w-full">
                <span className="text-xs">{(error as any)?.message || "Failed to load smart attendance telemetry."}</span>
                <Button size="xs" variant="outline" onClick={() => refetch()}>Retry</Button>
              </div>
            </Alert>
          )}

          {/* KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Smart Punches Today</p>
                  <p className="text-2xl font-bold text-foreground mt-1">{stats.todayPunches}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{stats.faceMatchRatePct}% face match rate</p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                  <i className="ph ph-camera text-xl" />
                </div>
              </CardContent>
            </Card>

            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Flagged Exceptions</p>
                  <p className="text-2xl font-bold text-amber-600 mt-1">{stats.flaggedCount}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Geofence / face mismatch review</p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center">
                  <i className="ph ph-warning-octagon text-xl" />
                </div>
              </CardContent>
            </Card>

            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Field Visits Active</p>
                  <p className="text-2xl font-bold text-emerald-600 mt-1">{stats.activeFieldVisits}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{stats.totalFieldDistanceKm} km logged</p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                  <i className="ph ph-map-pin-line text-xl" />
                </div>
              </CardContent>
            </Card>

            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Kiosks &amp; Faces</p>
                  <p className="text-2xl font-bold text-foreground mt-1">{stats.activeKiosks}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{stats.enrolledFaces} face profile(s) enrolled</p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-sky-500/10 text-sky-600 flex items-center justify-center">
                  <i className="ph ph-device-tablet text-xl" />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Tabs */}
          <div className="flex flex-wrap gap-2 border-b border-border/80 pb-2">
            {(
              [
                { id: "punches", label: "Live Smart Punches", icon: "ph-clock-user", count: punches.length },
                { id: "flagged", label: "Flagged Queue", icon: "ph-warning", count: flaggedPunches.length },
                { id: "field", label: "Field Force Visits", icon: "ph-map-trifold", count: fieldVisits.length },
                { id: "kiosks", label: "Shop-Floor Kiosks", icon: "ph-device-tablet-camera", count: kiosks.length },
                { id: "faces", label: "Enrolled Face Profiles", icon: "ph-scan-smiley", count: faceProfiles.length },
              ] as const
            ).map((t) => (
              <Button
                key={t.id}
                size="sm"
                variant={activeTab === t.id ? "primary" : "ghost"}
                onClick={() => setActiveTab(t.id)}
              >
                <i className={`ph ${t.icon} mr-1.5`} />
                {t.label}
                {t.count > 0 && (
                  <span className="ml-1.5 px-1.5 py-0.5 text-[10px] rounded-full bg-background/20">{t.count}</span>
                )}
              </Button>
            ))}
          </div>

          {isLoading ? (
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-8 text-center text-muted-foreground">
                <i className="ph ph-spinner animate-spin text-2xl mb-2" />
                <p className="text-sm">Loading smart attendance telemetry...</p>
              </CardContent>
            </Card>
          ) : (
            <>
              {(activeTab === "punches" || activeTab === "flagged") && (
                <>
                  <SmartAttendanceGeoMap
                    mode={activeTab}
                    punches={activeTab === "flagged" ? flaggedPunches : punches}
                    fieldVisits={[]}
                    branches={branches}
                    onReviewPunch={(id, decision) => reviewPunchMut.mutate({ id, decision })}
                    isReviewing={reviewPunchMut.isPending}
                  />
                  <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                  <CardHeader>
                    <CardTitle className="text-base font-semibold">
                      {activeTab === "flagged" ? "Flagged Anomaly Review Queue" : "Recent Smart Attendance Punches"}
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Verified punches automatically update the core Attendance register; flagged exceptions require HR approval.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    {((activeTab === "flagged" ? flaggedPunches : punches).length === 0) ? (
                      <p className="text-sm text-muted-foreground text-center py-8">
                        {activeTab === "flagged" ? "No pending geofence or face-match flags." : "No smart punches recorded yet."}
                      </p>
                    ) : (
                      <div className="overflow-x-auto border border-border/80 rounded-lg">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="border-b border-border/80">
                              <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Employee</th>
                              <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Punch &amp; Mode</th>
                              <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Geofence</th>
                              <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Face Match</th>
                              <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Status</th>
                              <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            {(activeTab === "flagged" ? flaggedPunches : punches).map((p) => (
                              <tr key={p.id} className="border-b border-border/60 hover:bg-muted/40 transition-colors">
                                <td className="p-3">
                                  <p className="font-medium text-foreground">
                                    {p.employee?.firstName} {p.employee?.lastName}
                                  </p>
                                  <p className="text-[11px] text-muted-foreground">
                                    {p.employee?.employeeCode} • {p.branch?.name || p.kiosk?.name || "—"}
                                  </p>
                                </td>
                                <td className="p-3">
                                  <div className="font-medium capitalize">{String(p.punchType).replace("_", " ")} • {formatDateTime(p.punchTime)}</div>
                                  <div className="text-[11px] text-muted-foreground capitalize">{String(p.captureMode).replace("_", " ")}</div>
                                </td>
                                <td className="p-3">
                                  <Badge
                                    variant={
                                      p.geofenceStatus === "inside" || p.geofenceStatus === "field_exempt"
                                        ? "success"
                                        : p.geofenceStatus === "outside"
                                        ? "warning"
                                        : "soft"
                                    }
                                    className="capitalize"
                                  >
                                    {String(p.geofenceStatus).replace("_", " ")}
                                    {p.distanceFromBranchMeters != null ? ` (${Math.round(p.distanceFromBranchMeters)}m)` : ""}
                                  </Badge>
                                </td>
                                <td className="p-3">
                                  <Badge
                                    variant={
                                      p.faceMatchStatus === "matched"
                                        ? "success"
                                        : p.faceMatchStatus === "mismatch"
                                        ? "warning"
                                        : "soft"
                                    }
                                  >
                                    {p.faceMatchStatus} {p.faceMatchScore != null ? `(${Number(p.faceMatchScore).toFixed(1)}%)` : ""}
                                  </Badge>
                                </td>
                                <td className="p-3">
                                  <Badge
                                    variant={
                                      p.verificationStatus === "verified" || p.verificationStatus === "approved"
                                        ? "success"
                                        : p.verificationStatus === "flagged"
                                        ? "warning"
                                        : "soft"
                                    }
                                    className="capitalize"
                                  >
                                    {p.verificationStatus}
                                  </Badge>
                                  {p.flagReason && (
                                    <p className="text-[11px] text-amber-700 mt-0.5 max-w-[240px]">{p.flagReason}</p>
                                  )}
                                </td>
                                <td className="p-3 text-right space-x-1.5">
                                  {p.verificationStatus === "flagged" && (
                                    <>
                                      <Button
                                        size="xs"
                                        variant="success"
                                        disabled={reviewPunchMut.isPending}
                                        onClick={() => reviewPunchMut.mutate({ id: p.id, decision: "approved" })}
                                      >
                                        Approve
                                      </Button>
                                      <Button
                                        size="xs"
                                        variant="outline"
                                        disabled={reviewPunchMut.isPending}
                                        onClick={() => reviewPunchMut.mutate({ id: p.id, decision: "rejected" })}
                                      >
                                        Reject
                                      </Button>
                                    </>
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
                </>
              )}

              {activeTab === "field" && (
                <>
                  <SmartAttendanceGeoMap
                    mode="field"
                    punches={[]}
                    fieldVisits={fieldVisits}
                    branches={branches}
                  />
                  <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                  <CardHeader>
                    <CardTitle className="text-base font-semibold">Field Force Customer / Site Visit Logs</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {fieldVisits.length === 0 ? (
                      <p className="text-sm text-muted-foreground text-center py-8">No field visits logged yet.</p>
                    ) : (
                      <div className="overflow-x-auto border border-border/80 rounded-lg">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="border-b border-border/80">
                              <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Employee</th>
                              <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Client / Site</th>
                              <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Check-In / Out</th>
                              <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">Distance</th>
                              <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {fieldVisits.map((v) => (
                              <tr key={v.id} className="border-b border-border/60 hover:bg-muted/40">
                                <td className="p-3 font-medium text-foreground">
                                  {v.employee?.firstName} {v.employee?.lastName}
                                </td>
                                <td className="p-3">
                                  <p className="font-medium text-foreground">{v.clientName}</p>
                                  <p className="text-[11px] text-muted-foreground">{v.siteAddress || v.purpose || "—"}</p>
                                </td>
                                <td className="p-3">
                                  <div>In: {formatDateTime(v.checkInAt)}</div>
                                  {v.checkOutAt && <div>Out: {formatDateTime(v.checkOutAt)}</div>}
                                </td>
                                <td className="p-3 text-right font-semibold">
                                  {v.distanceKm != null ? `${Number(v.distanceKm).toFixed(2)} km` : "—"}
                                </td>
                                <td className="p-3">
                                  <Badge variant={v.status === "checked_out" ? "success" : "info"} className="capitalize">
                                    {String(v.status).replace("_", " ")}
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
                </>
              )}

              {activeTab === "kiosks" && (
                <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                  <CardHeader>
                    <CardTitle className="text-base font-semibold">Shop-Floor &amp; Gate Kiosk Terminals</CardTitle>
                    <CardDescription className="text-xs">
                      Register shared tablets for factory gates and warehouse floors. Supports selfie verification and offline queues.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    {kiosks.length === 0 ? (
                      <p className="text-sm text-muted-foreground text-center py-8">No kiosk terminals registered yet.</p>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {kiosks.map((k) => (
                          <div key={k.id} className="p-4 rounded-xl border border-border/80 flex items-start justify-between gap-3">
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-semibold text-sm text-foreground">{k.name}</span>
                                <Badge variant="soft">{k.kioskCode}</Badge>
                                <Badge variant={k.status === "active" ? "success" : "warning"}>{k.status}</Badge>
                              </div>
                              <p className="text-xs text-muted-foreground mt-1">
                                Branch: {k.branch?.name || "All Branches"} • {k.locationLabel || "Main Gate"}
                              </p>
                              <p className="text-[11px] text-muted-foreground mt-1">
                                Selfie Required: {k.requireSelfie ? "Yes" : "No"} • Offline Buffer: {k.allowOfflineQueue ? "Enabled" : "Off"}
                              </p>
                            </div>
                            <Button
                              size="xs"
                              variant="outline"
                              disabled={toggleKioskMut.isPending}
                              onClick={() =>
                                toggleKioskMut.mutate({
                                  id: k.id,
                                  status: k.status === "active" ? "inactive" : "active",
                                })
                              }
                            >
                              {k.status === "active" ? "Pause" : "Activate"}
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              {activeTab === "faces" && (
                <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                  <CardHeader>
                    <CardTitle className="text-base font-semibold">Enrolled Employee Face Profiles</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {faceProfiles.length === 0 ? (
                      <p className="text-sm text-muted-foreground text-center py-8">No employee face profiles enrolled yet.</p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {faceProfiles.map((fp) => (
                          <div key={fp.id} className="p-3 rounded-lg border border-border/80 flex items-center justify-between gap-2">
                            <div>
                              <p className="font-medium text-sm text-foreground">
                                {fp.employee?.firstName} {fp.employee?.lastName}
                              </p>
                              <p className="text-[11px] text-muted-foreground">
                                {fp.employee?.employeeCode} • {fp.provider}
                              </p>
                            </div>
                            <Badge variant={fp.status === "revoked" || fp.status === "inactive" ? "warning" : "success"} className="capitalize">
                              {fp.status || "active"}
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

      {/* Register Kiosk Modal */}
      <Dialog open={kioskOpen} onOpenChange={setKioskOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Register Shop-Floor Kiosk Terminal</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleKioskSubmit} className="space-y-3 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium block mb-1">Terminal Name *</label>
                <input required maxLength={120} value={kioskName} onChange={(e) => setKioskName(e.target.value)} placeholder="Plant A Main Gate" className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">Unique Kiosk Code *</label>
                <input required maxLength={40} value={kioskCode} onChange={(e) => setKioskCode(e.target.value.toUpperCase())} placeholder="KIOSK-GATE-01" className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-mono" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium block mb-1">Assigned Branch</label>
                <select value={kioskBranchId} onChange={(e) => setKioskBranchId(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm">
                  <option value="">All Branches</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">Unlock PIN (4–6 digits) *</label>
                <input
                  required
                  type="password"
                  inputMode="numeric"
                  pattern="\d{4,6}"
                  minLength={4}
                  maxLength={6}
                  value={kioskPin}
                  onChange={(e) => setKioskPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Physical Location Label</label>
              <input maxLength={120} value={kioskLocation} onChange={(e) => setKioskLocation(e.target.value)} placeholder="Assembly Floor Entrance" className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
            </div>
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={requireSelfie} onChange={(e) => setRequireSelfie(e.target.checked)} />
              Require live selfie verification on every kiosk punch
            </label>
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={allowOfflineQueue} onChange={(e) => setAllowOfflineQueue(e.target.checked)} />
              Allow offline buffer queue syncing when network drops
            </label>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setKioskOpen(false)}>Cancel</Button>
              <Button type="submit" variant="primary" disabled={!kioskName.trim() || !kioskCode.trim() || createKioskMut.isPending}>
                {createKioskMut.isPending ? "Registering..." : "Register Kiosk"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* HR Face Enrollment Modal */}
      <Dialog
        open={enrollOpen}
        onOpenChange={(open) => {
          setEnrollOpen(open);
          if (!open) setEnrollPhotoDataUrl("");
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Enroll Employee Reference Face Profile</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleEnrollSubmit} className="space-y-3 py-2">
            <div>
              <label className="text-xs font-medium block mb-1">Employee *</label>
              <EmployeeCombobox
                value={enrollEmpId}
                onChange={(val) => setEnrollEmpId(val)}
                placeholder="Select employee..."
              />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Reference Selfie Image (JPEG / PNG / WebP) *</label>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleEnrollFileChange}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs"
              />
              {enrollPhotoDataUrl && (
                <div className="mt-2 flex items-center gap-3">
                  <img
                    src={enrollPhotoDataUrl}
                    alt="Face enrollment preview"
                    className="h-14 w-14 rounded-lg object-cover border border-border"
                  />
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() => setEnrollPhotoDataUrl("")}
                  >
                    Remove Photo
                  </Button>
                </div>
              )}
            </div>
            <Alert variant="ghost-info">
              <p className="text-xs">
                Requires active DPDP biometric consent from the employee and a live captured or uploaded reference photo. Synthetic tokens are rejected fail-closed in production.
              </p>
            </Alert>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEnrollOpen(false)}>Cancel</Button>
              <Button
                type="submit"
                variant="primary"
                disabled={!enrollEmpId || !enrollPhotoDataUrl || enrollFaceMut.isPending}
              >
                {enrollFaceMut.isPending ? "Enrolling..." : "Enroll Reference Photo"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
