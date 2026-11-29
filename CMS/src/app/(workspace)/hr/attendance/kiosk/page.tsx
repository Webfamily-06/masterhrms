"use client";

import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Link } from "@/src/lib/router-compat";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { toast } from "sonner";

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
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [selectedKioskId, setSelectedKioskId] = useState("");
  const [kioskPin, setKioskPin] = useState("");
  const [employeeCode, setEmployeeCode] = useState("");
  const [capturedSelfie, setCapturedSelfie] = useState("");
  const [cameraActive, setCameraActive] = useState(false);
  const [offlineMode, setOfflineMode] = useState(false);
  const [offlineQueue, setOfflineQueue] = useState<QueuedKioskPunch[]>([]);
  const [lastPunchResult, setLastPunchResult] = useState<any>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(OFFLINE_STORAGE_KEY);
      if (saved) setOfflineQueue(JSON.parse(saved));
    } catch {
      // ignore storage errors
    }
  }, []);

  const persistQueue = (next: QueuedKioskPunch[]) => {
    setOfflineQueue(next);
    try {
      localStorage.setItem(OFFLINE_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const { data: overviewRes, error } = useQuery<any>({
    queryKey: ["hr-smart-attendance-kiosks-mode"],
    queryFn: async () => {
      const res: any = await api.get("/hr/smart-attendance/overview");
      return res?.data || res || {};
    },
    retry: false,
  });

  const addonLocked = (error as any)?.status === 403 || (error as any)?.code === "ADDON_REQUIRED";
  const kiosks: any[] = (Array.isArray(overviewRes?.kiosks) ? overviewRes.kiosks : []).filter(
    (k: any) => k.status === "active"
  );
  const employees: any[] = Array.isArray(overviewRes?.employees) ? overviewRes.employees : [];

  useEffect(() => {
    if (!selectedKioskId && kiosks.length > 0) {
      setSelectedKioskId(kiosks[0].id);
    }
  }, [kiosks, selectedKioskId]);

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: 480, height: 360 } });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
    } catch {
      toast.error("Camera permission unavailable — using sandbox capture frame.");
      setCapturedSelfie(`face-kiosk:${employeeCode || "emp"}|${Date.now()}`);
    }
  };

  const captureFrame = () => {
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
    setCapturedSelfie(`face-kiosk:${employeeCode || "emp"}|${Date.now()}`);
    toast.success("Sandbox selfie snapshot captured.");
  };

  const punchMut = useMutation({
    mutationFn: async (punchType: "check_in" | "check_out") => {
      const selfie = capturedSelfie || `face-kiosk:${employeeCode}|${Date.now()}`;
      if (offlineMode) {
        const queuedItem: QueuedKioskPunch = {
          offlineClientUuid: `kiosk-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          kioskId: selectedKioskId,
          employeeCode: employeeCode.trim(),
          punchType,
          punchTime: new Date().toISOString(),
          selfiePhotoUrl: selfie,
        };
        persistQueue([queuedItem, ...offlineQueue]);
        return { offlineQueued: true, queuedItem };
      }
      return api.post(`/hr/smart-attendance/kiosks/${selectedKioskId}/punch`, {
        employeeCode: employeeCode.trim(),
        punchType,
        kioskPin: kioskPin || undefined,
        selfiePhotoUrl: selfie,
      });
    },
    onSuccess: (res: any) => {
      if (res?.offlineQueued) {
        toast.info(`Buffered offline punch for ${res.queuedItem.employeeCode}.`);
        setEmployeeCode("");
        return;
      }
      const data = res?.data || res || {};
      setLastPunchResult(data);
      toast.success(
        `Punch recorded for ${data?.punch?.employee?.firstName || employeeCode} (${data?.punch?.verificationStatus || "verified"}).`
      );
      setEmployeeCode("");
      setCapturedSelfie("");
    },
    onError: (err: any) => toast.error(err?.message || "Kiosk punch failed."),
  });

  const syncOfflineQueue = async () => {
    if (offlineQueue.length === 0) return;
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
          kioskPin: kioskPin || undefined,
        });
        synced++;
      } catch {
        remaining.push(item);
      }
    }
    persistQueue(remaining);
    toast.success(`Synced ${synced} offline kiosk punch(es).`);
  };

  return (
    <div className="p-4 lg:p-6 space-y-6 max-w-7xl mx-auto">
      <PageHeader
        title="Shop-Floor Shared Kiosk Mode"
        description="Shared tablet check-in/out station for factory gates, plants, and multi-shift sites with live selfie capture and offline buffer sync."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant={offlineMode ? "warning" : "outline"}
              onClick={() => setOfflineMode((v) => !v)}
            >
              <i className={`ph ${offlineMode ? "ph-wifi-slash" : "ph-wifi-high"} mr-1.5`} />
              {offlineMode ? "Offline Buffer Active" : "Online Mode"}
            </Button>
            {offlineQueue.length > 0 && (
              <Button size="sm" variant="primary" onClick={syncOfflineQueue}>
                <i className="ph ph-arrows-clockwise mr-1.5" />
                Sync Queue ({offlineQueue.length})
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
        <Alert variant="warning">
          <span>Activate the <code>smart-attendance</code> add-on from App Marketplace to use Shop-Floor Kiosk Mode.</span>
        </Alert>
      ) : kiosks.length === 0 ? (
        <Alert variant="info">
          <div className="flex items-center justify-between gap-3">
            <span>No active kiosk terminals found. Register a Kiosk Terminal in the Smart Attendance Command Center first.</span>
            <Link href="/hr/attendance/smart">
              <Button size="sm" variant="primary">Register Kiosk</Button>
            </Link>
          </div>
        </Alert>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Camera & Selfie Capture */}
          <Card className="lg:col-span-6 border border-border/80 rounded-xl bg-card shadow-xs">
            <CardHeader>
              <CardTitle className="text-base font-semibold">Live Selfie Camera</CardTitle>
              <CardDescription className="text-xs">Capture employee face snapshot before clocking in or out.</CardDescription>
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
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={startCamera}>
                  <i className="ph ph-video-camera mr-1.5" />
                  Enable Webcam
                </Button>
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
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium block mb-1">Active Terminal</label>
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
                  <label className="text-xs font-medium block mb-1">Kiosk PIN (Optional)</label>
                  <input
                    type="password"
                    value={kioskPin}
                    onChange={(e) => setKioskPin(e.target.value)}
                    placeholder="****"
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-medium block mb-1">Employee Code / Quick Select</label>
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
                  disabled={!employeeCode.trim() || punchMut.isPending}
                  onClick={() => punchMut.mutate("check_in")}
                >
                  <i className="ph ph-sign-in mr-2" />
                  Clock In
                </Button>
                <Button
                  size="lg"
                  variant="primary"
                  disabled={!employeeCode.trim() || punchMut.isPending}
                  onClick={() => punchMut.mutate("check_out")}
                >
                  <i className="ph ph-sign-out mr-2" />
                  Clock Out
                </Button>
              </div>

              {lastPunchResult?.punch && (
                <Alert variant={lastPunchResult.punch.verificationStatus === "verified" ? "success" : "warning"}>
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
          </Card>
        </div>
      )}
    </div>
  );
}
