"use client";

import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Link } from "@/src/lib/router-compat";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { toast } from "sonner";
import { useIndianLocale } from "@/lib/i18n/indian-locales";
import { IndianLocaleSwitcher } from "@/components/layout/IndianLocaleSwitcher";

const OFFLINE_STORAGE_KEY = "masterhrms_kiosk_offline_queue_v1";

interface QueuedKioskPunch {
  offlineClientUuid: string;
  kioskId: string;
  employeeCode: string;
  punchType: "check_in" | "check_out";
  punchTime: string;
  selfiePhotoUrl: string;
}

export default function ShopFloorKioskModePage() {
  const { t: tLocale } = useIndianLocale();
  const queryClient = useQueryClient();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [selectedKioskId, setSelectedKioskId] = useState("");
  const [kioskPin, setKioskPin] = useState("");
  const [employeeCode, setEmployeeCode] = useState("");
  const [capturedSelfie, setCapturedSelfie] = useState("");
  const [cameraActive, setCameraActive] = useState(false);
  const [offlineMode, setOfflineMode] = useState(false);
  const [syncingQueue, setSyncingQueue] = useState(false);
  const [offlineQueue, setOfflineQueue] = useState<QueuedKioskPunch[]>([]);
  const [lastPunchResult, setLastPunchResult] = useState<any>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(OFFLINE_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          // P4-HR02-014: Scrub any legacy plaintext kioskPin if previously persisted
          const sanitized: QueuedKioskPunch[] = parsed.map((item: any) => ({
            offlineClientUuid: String(item.offlineClientUuid || ""),
            kioskId: String(item.kioskId || ""),
            employeeCode: String(item.employeeCode || ""),
            punchType: item.punchType === "check_out" ? "check_out" : "check_in",
            punchTime: String(item.punchTime || ""),
            selfiePhotoUrl: String(item.selfiePhotoUrl || ""),
          }));
          setOfflineQueue(sanitized);
          localStorage.setItem(OFFLINE_STORAGE_KEY, JSON.stringify(sanitized));
        }
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  // Stop webcam tracks cleanly when leaving kiosk mode
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, []);

  const persistQueue = (next: QueuedKioskPunch[]) => {
    setOfflineQueue(next);
    try {
      localStorage.setItem(OFFLINE_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const { data: overviewRes, isLoading, error, refetch } = useQuery<any>({
    queryKey: ["hr-smart-attendance-kiosks-mode"],
    queryFn: async () => {
      const res: any = await api.get("/hr/smart-attendance/overview");
      return res?.data || res || {};
    },
    retry: false,
  });

  const errCode = (error as any)?.code || (error as any)?.data?.code;
  const addonLocked = errCode === "ADDON_REQUIRED" || errCode === "ADDON_EXPIRED_READ_ONLY";
  const kiosks: any[] = (Array.isArray(overviewRes?.kiosks) ? overviewRes.kiosks : []).filter(
    (k: any) => k.status === "active"
  );
  const employees: any[] = Array.isArray(overviewRes?.employees) ? overviewRes.employees : [];
  const selectedKiosk = kiosks.find((k) => k.id === selectedKioskId) || null;

  useEffect(() => {
    if (!selectedKioskId && kiosks.length > 0) {
      setSelectedKioskId(kiosks[0].id);
    }
  }, [kiosks, selectedKioskId]);

  useEffect(() => {
    if (selectedKiosk && !selectedKiosk.allowOfflineQueue && offlineMode) {
      setOfflineMode(false);
    }
  }, [selectedKiosk, offlineMode]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  };

  const startCamera = async () => {
    try {
      stopCamera();
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: 480, height: 360 } });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
    } catch {
      toast.warning("Camera permission unavailable — use Capture Selfie after entering Employee Code for sandbox mode.");
    }
  };

  const captureFrame = () => {
    const code = employeeCode.trim();
    if (videoRef.current && cameraActive) {
      const canvas = document.createElement("canvas");
      canvas.width = 320;
      canvas.height = 240;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
        setCapturedSelfie(canvas.toDataURL("image/jpeg", 0.7));
        toast.success("Selfie frame captured.");
        return;
      }
    }
    if (!code) {
      toast.error("Enter or select an Employee Code before capturing a sandbox snapshot.");
      return;
    }
    setCapturedSelfie(`face-kiosk:${code}|${Date.now()}`);
    toast.success("Sandbox selfie snapshot captured.");
  };

  const invalidateAttendance = () => {
    queryClient.invalidateQueries({ queryKey: ["hr-smart-attendance-overview"] });
    queryClient.invalidateQueries({ queryKey: ["hr-smart-attendance-kiosks-mode"] });
  };

  const punchMut = useMutation({
    mutationFn: async (punchType: "check_in" | "check_out") => {
      const cleanCode = employeeCode.trim();
      const cleanPin = kioskPin.trim();
      if (!selectedKioskId) {
        throw new Error("Select an active kiosk terminal first.");
      }
      if (!cleanCode) {
        throw new Error("Employee code is required.");
      }
      if (!cleanPin) {
        throw new Error("Enter the Kiosk Unlock PIN before punching.");
      }
      if (selectedKiosk?.requireSelfie && !capturedSelfie) {
        throw new Error("This kiosk requires a live selfie capture before clocking in or out.");
      }
      if (offlineMode && selectedKiosk && !selectedKiosk.allowOfflineQueue) {
        throw new Error("Offline queue buffering is disabled on this terminal.");
      }

      const selfie = capturedSelfie || `face-kiosk:${cleanCode}|${Date.now()}`;
      if (offlineMode) {
        // P4-HR02-014: Never persist plaintext kioskPin in localStorage on shared shop-floor tablets
        const queuedItem: QueuedKioskPunch = {
          offlineClientUuid: `kiosk-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          kioskId: selectedKioskId,
          employeeCode: cleanCode,
          punchType,
          punchTime: new Date().toISOString(),
          selfiePhotoUrl: selfie,
        };
        persistQueue([queuedItem, ...offlineQueue]);
        return { offlineQueued: true, queuedItem };
      }
      return api.post(`/hr/smart-attendance/kiosks/${selectedKioskId}/punch`, {
        employeeCode: cleanCode,
        punchType,
        kioskPin: cleanPin,
        selfiePhotoUrl: selfie,
      });
    },
    onSuccess: (res: any) => {
      if (res?.offlineQueued) {
        toast.info(`Buffered offline punch for ${res.queuedItem.employeeCode}.`);
        setEmployeeCode("");
        setCapturedSelfie("");
        return;
      }
      const data = res?.data || res || {};
      setLastPunchResult(data);
      if (data?.syncWarning) {
        toast.warning(data.syncWarning);
      } else {
        toast.success(
          `Punch recorded for ${data?.punch?.employee?.firstName || employeeCode} (${data?.punch?.verificationStatus || "verified"}).`
        );
      }
      setEmployeeCode("");
      setCapturedSelfie("");
      invalidateAttendance();
    },
    onError: (err: any) => toast.error(err?.message || "Kiosk punch failed."),
  });

  const syncOfflineQueue = async () => {
    if (offlineQueue.length === 0 || syncingQueue) return;
    const livePin = kioskPin.trim();
    if (!livePin) {
      toast.error("Enter the Kiosk Unlock PIN above to authenticate offline queue sync.");
      return;
    }
    setSyncingQueue(true);
    let synced = 0;
    const remaining: QueuedKioskPunch[] = [];
    for (const item of offlineQueue) {
      try {
        await api.post(`/hr/smart-attendance/kiosks/${item.kioskId}/punch`, {
          employeeCode: item.employeeCode,
          punchType: item.punchType,
          punchTime: item.punchTime,
          selfiePhotoUrl: item.selfiePhotoUrl,
          offlineClientUuid: item.offlineClientUuid,
          kioskPin: livePin,
        });
        synced++;
      } catch {
        remaining.push(item);
      }
    }
    persistQueue(remaining);
    setSyncingQueue(false);
    if (synced > 0) invalidateAttendance();
    if (synced > 0 && remaining.length === 0) {
      toast.success(`Synced all ${synced} offline kiosk punch(es).`);
    } else if (synced > 0 && remaining.length > 0) {
      toast.warning(`Synced ${synced} punch(es), ${remaining.length} failed (check PIN/connectivity).`);
    } else {
      toast.error(`Failed to sync ${remaining.length} queued punch(es). Verify Kiosk PIN and connection.`);
    }
  };

  return (
    <div className="w-full min-w-0 space-y-4 page-enter">
      <PageHeader
        title={tLocale("kiosk.title", "Shop-Floor Shared Kiosk Mode")}
        description={tLocale("kiosk.subtitle", "Shared tablet check-in/out station for factory gates, plants, and multi-shift sites with live selfie capture and offline buffer sync.")}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <IndianLocaleSwitcher />
            <Button
              size="sm"
              variant={offlineMode ? "warning" : "outline"}
              disabled={Boolean(selectedKiosk && !selectedKiosk.allowOfflineQueue)}
              onClick={() => setOfflineMode((v) => !v)}
            >
              <i className={`ph ${offlineMode ? "ph-wifi-slash" : "ph-wifi-high"} mr-1.5`} />
              {offlineMode ? "Offline Buffer Active" : "Online Mode"}
            </Button>
            {offlineQueue.length > 0 && (
              <Button size="sm" variant="primary" disabled={syncingQueue} onClick={syncOfflineQueue}>
                <i className={`ph ph-arrows-clockwise mr-1.5 ${syncingQueue ? "animate-spin" : ""}`} />
                {syncingQueue ? "Syncing..." : `Sync Queue (${offlineQueue.length})`}
              </Button>
            )}
            <Link href="/hr/attendance/smart">
              <Button size="sm" variant="outline">
                <i className="ph ph-arrow-left mr-1.5" />
                Command Center
              </Button>
            </Link>
          </div>
        }
      />

      {addonLocked ? (
        <Alert variant="ghost-warning">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full">
            <span className="text-xs">
              Activate the <code>smart-attendance</code> add-on from App Marketplace to use Shop-Floor Kiosk Mode.
            </span>
            <Link href="/tenant/addon">
              <Button size="sm" variant="primary">Open Marketplace</Button>
            </Link>
          </div>
        </Alert>
      ) : error ? (
        <Alert variant="ghost-danger">
          <div className="flex items-center justify-between gap-3 w-full">
            <span className="text-xs">{(error as any)?.message || "Failed to load active kiosk terminals."}</span>
            <Button size="xs" variant="outline" onClick={() => refetch()}>Retry</Button>
          </div>
        </Alert>
      ) : isLoading ? (
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-8 text-center text-muted-foreground">
            <i className="ph ph-spinner animate-spin text-2xl mb-2" />
            <p className="text-sm">Loading active kiosk terminals...</p>
          </CardContent>
        </Card>
      ) : kiosks.length === 0 ? (
        <Alert variant="ghost-info">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full">
            <span className="text-xs">
              No active kiosk terminals found. Register a Kiosk Terminal in the Smart Attendance Command Center first.
            </span>
            <Link href="/hr/attendance/smart">
              <Button size="sm" variant="primary">Register Kiosk</Button>
            </Link>
          </div>
        </Alert>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Camera & Selfie Capture */}
          <Card className="lg:col-span-6 border border-border/80 rounded-xl bg-card shadow-xs">
            <CardHeader>
              <CardTitle className="text-base font-semibold">Live Selfie Camera</CardTitle>
              <CardDescription className="text-xs">
                {selectedKiosk?.requireSelfie
                  ? "Selfie capture is required on this terminal before clocking in or out."
                  : "Capture employee face snapshot before clocking in or out."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="aspect-video rounded-xl bg-slate-900 overflow-hidden flex items-center justify-center relative border border-border">
                <video ref={videoRef} className={`w-full h-full object-cover ${cameraActive ? "" : "hidden"}`} muted playsInline />
                {!cameraActive && (
                  <div className="text-center text-slate-300 p-4">
                    <i className="ph ph-camera text-4xl mb-2 opacity-70" />
                    <p className="text-xs">Start webcam or use quick snapshot capture.</p>
                  </div>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {cameraActive ? (
                  <Button size="sm" variant="outline" onClick={stopCamera}>
                    <i className="ph ph-video-camera-slash mr-1.5" />
                    Stop Webcam
                  </Button>
                ) : (
                  <Button size="sm" variant="outline" onClick={startCamera}>
                    <i className="ph ph-video-camera mr-1.5" />
                    Enable Webcam
                  </Button>
                )}
                <Button size="sm" variant="primary" onClick={captureFrame}>
                  <i className="ph ph-aperture mr-1.5" />
                  Capture Selfie
                </Button>
                {capturedSelfie && <Badge variant="success">Snapshot Ready</Badge>}
              </div>
            </CardContent>
          </Card>

          {/* Employee Code & Punch Controls */}
          <Card className="lg:col-span-6 border border-border/80 rounded-xl bg-card shadow-xs">
            <CardHeader>
              <CardTitle className="text-base font-semibold">Terminal &amp; Employee Punch</CardTitle>
            </CardHeader>
            <form onSubmit={(e) => e.preventDefault()} autoComplete="off">
              <input
                type="text"
                name="username"
                autoComplete="username"
                value={selectedKioskId}
                readOnly
                tabIndex={-1}
                aria-hidden="true"
                className="sr-only"
              />
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium block mb-1">Active Terminal *</label>
                    <select
                      value={selectedKioskId}
                      onChange={(e) => setSelectedKioskId(e.target.value)}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                    >
                      {kiosks.map((k) => (
                        <option key={k.id} value={k.id}>
                          {k.name} ({k.kioskCode})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-medium block mb-1">Kiosk Unlock PIN *</label>
                    <input
                      type="password"
                      autoComplete="current-password"
                      required
                      minLength={4}
                      maxLength={6}
                      value={kioskPin}
                      onChange={(e) => setKioskPin(e.target.value)}
                      placeholder="4–6 digit PIN"
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-mono"
                    />
                  </div>
                </div>

              <div>
                <label className="text-xs font-medium block mb-1">Employee Code / Quick Select *</label>
                <input
                  value={employeeCode}
                  onChange={(e) => setEmployeeCode(e.target.value)}
                  placeholder="Enter EMP-001..."
                  className="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-base font-mono"
                />
                {employees.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {employees.slice(0, 6).map((emp) => (
                      <button
                        key={emp.id}
                        type="button"
                        onClick={() => setEmployeeCode(emp.employeeCode)}
                        className="px-2 py-1 text-[11px] rounded-md border border-border hover:bg-muted/50"
                      >
                        {emp.employeeCode} ({emp.firstName})
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2">
                <Button
                  size="lg"
                  variant="success"
                  disabled={!selectedKioskId || !employeeCode.trim() || !kioskPin.trim() || punchMut.isPending}
                  onClick={() => punchMut.mutate("check_in")}
                >
                  <i className="ph ph-sign-in mr-2" />
                  {punchMut.isPending ? "Recording..." : "Clock In"}
                </Button>
                <Button
                  size="lg"
                  variant="primary"
                  disabled={!selectedKioskId || !employeeCode.trim() || !kioskPin.trim() || punchMut.isPending}
                  onClick={() => punchMut.mutate("check_out")}
                >
                  <i className="ph ph-sign-out mr-2" />
                  {punchMut.isPending ? "Recording..." : "Clock Out"}
                </Button>
              </div>

              {lastPunchResult?.punch && (
                <Alert variant={lastPunchResult.punch.verificationStatus === "verified" ? "ghost-success" : "ghost-warning"}>
                  <div className="text-xs">
                    <strong>
                      {lastPunchResult.punch.employee?.firstName} {lastPunchResult.punch.employee?.lastName}
                    </strong>{" "}
                    — {String(lastPunchResult.punch.punchType).replace("_", " ")} ({lastPunchResult.punch.verificationStatus}, Face{" "}
                    {lastPunchResult.punch.faceMatchScore ?? 0}%)
                  </div>
                </Alert>
              )}
              </CardContent>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}
