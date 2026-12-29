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
import {
  DpdpBiometricConsentModal,
  NonBiometricFallbackCard,
} from "@/components/privacy/dpdp-biometric-consent-modal";
import type { BiometricConsentNotice, BiometricConsentRecord } from "@/lib/constants/biometric-consent";
import { useIndianLocale } from "@/lib/i18n/indian-locales";

const ME_OFFLINE_KEY = "masterhrms_me_offline_punches_v1";

function formatDateTime(d: string | Date | null | undefined) {
  if (!d) return "—";
  const parsed = new Date(d);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

export default function MeSmartAttendancePage() {
  const { t } = useIndianLocale();
  const queryClient = useQueryClient();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [selfieData, setSelfieData] = useState("");
  const [coords, setCoords] = useState<{ lat: number; lng: number; accuracy?: number } | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [offlineQueue, setOfflineQueue] = useState<any[]>([]);
  const [consentModalOpen, setConsentModalOpen] = useState(false);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, []);

  // Field visit form
  const [clientName, setClientName] = useState("");
  const [siteAddress, setSiteAddress] = useState("");
  const [purpose, setPurpose] = useState("");
  const [outcomeNotes, setOutcomeNotes] = useState("");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(ME_OFFLINE_KEY);
      if (saved) setOfflineQueue(JSON.parse(saved));
    } catch {
      // ignore
    }
  }, []);

  const saveOfflineQueue = (next: any[]) => {
    setOfflineQueue(next);
    try {
      localStorage.setItem(ME_OFFLINE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const { data: statusRes, isLoading, error } = useQuery<any>({
    queryKey: ["me-smart-attendance-status"],
    queryFn: async () => {
      const res: any = await api.get("/me/smart-attendance/my-status");
      return res?.data || res || {};
    },
    retry: false,
  });

  const addonLocked = (error as any)?.status === 403 || (error as any)?.code === "ADDON_REQUIRED";
  const employee = statusRes?.employee || null;
  const faceProfile = statusRes?.faceProfile || null;
  const biometricConsent: BiometricConsentRecord | null = statusRes?.biometricConsent || null;
  const biometricConsentNotice: BiometricConsentNotice | null = statusRes?.biometricConsentNotice || null;
  const hasBiometricConsent = biometricConsent?.status === "granted";
  const recentPunches: any[] = Array.isArray(statusRes?.recentPunches) ? statusRes.recentPunches : [];
  const fieldVisits: any[] = Array.isArray(statusRes?.fieldVisits) ? statusRes.fieldVisits : [];
  const activeVisit = fieldVisits.find((v) => v.status === "checked_in") || null;

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["me-smart-attendance-status"] });
  };

  const captureGps = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      const msg =
        "Browser geolocation is unavailable on this device. Use a GPS-capable browser over HTTPS to record verified smart attendance.";
      setCoords(null);
      setGpsError(msg);
      toast.error(msg);
      return;
    }
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsError(null);
        setCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        });
        toast.success("GPS location locked.");
      },
      (err) => {
        setCoords(null);
        const msg =
          err?.code === 1
            ? "Location permission was denied. Enable Location access for this site in your browser settings, then click 'Lock GPS' again."
            : err?.code === 3
              ? "GPS location request timed out. Move near a window or enable high-accuracy location and retry."
              : "Unable to determine your current GPS location. Check device location services and retry.";
        setGpsError(msg);
        toast.error(msg);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const startWebcam = async () => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      const msg =
        "Webcam access is unavailable in this browser context. Open the portal over HTTPS (or localhost) on a device with a camera.";
      setCameraActive(false);
      setCameraError(msg);
      toast.error(msg);
      return;
    }
    try {
      setCameraError(null);
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: 480, height: 360 },
      });
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
    } catch (err: any) {
      setCameraActive(false);
      setSelfieData("");
      const msg =
        err?.name === "NotAllowedError" || err?.name === "PermissionDeniedError"
          ? "Camera permission was denied. Allow camera access in your browser site settings and click 'Webcam' again."
          : "No camera device was detected or camera access failed. Connect/enable a webcam and retry.";
      setCameraError(msg);
      toast.error(msg);
    }
  };

  const snapSelfie = () => {
    if (!videoRef.current || !cameraActive) {
      const msg = "Start your webcam first so a real live selfie can be captured for verification.";
      setCameraError(msg);
      toast.error(msg);
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = 240;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      const msg = "Unable to capture frame from webcam. Please retry.";
      setCameraError(msg);
      toast.error(msg);
      return;
    }
    ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.7);
    if (!dataUrl || !dataUrl.startsWith("data:image/")) {
      const msg = "Captured selfie image was invalid. Please retry.";
      setCameraError(msg);
      toast.error(msg);
      return;
    }
    setCameraError(null);
    setSelfieData(dataUrl);
    toast.success("Selfie snapshot captured.");
  };

  const enrollMut = useMutation({
    mutationFn: async () => {
      if (!selfieData || !selfieData.startsWith("data:image/")) {
        throw new Error("Capture a live webcam selfie before enrolling your face baseline.");
      }
      return api.post("/me/smart-attendance/enroll-face", {
        selfiePhotoUrl: selfieData,
      });
    },
    onSuccess: () => {
      toast.success("Face baseline enrolled successfully.");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Face enrollment failed."),
  });

  const punchMut = useMutation({
    mutationFn: async (punchType: "check_in" | "check_out") => {
      if (!coords) {
        const msg = "Live GPS location is required. Click 'Lock GPS' and allow location access before punching.";
        setGpsError(msg);
        throw new Error(msg);
      }
      if (!selfieData || !selfieData.startsWith("data:image/")) {
        const msg = "A live webcam selfie is required. Start Webcam and click 'Capture Selfie' before punching.";
        setCameraError(msg);
        throw new Error(msg);
      }
      return api.post("/me/smart-attendance/punch", {
        punchType,
        captureMode: "selfie_mobile",
        latitude: coords.lat,
        longitude: coords.lng,
        accuracyMeters: coords.accuracy ?? null,
        selfiePhotoUrl: selfieData,
      });
    },
    onSuccess: (res: any) => {
      const data = res?.data || res || {};
      toast.success(
        `Smart ${String(data?.punch?.punchType || "").replace("_", " ")} recorded (${data?.punch?.verificationStatus || "verified"}).`
      );
      setSelfieData("");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Smart punch failed."),
  });

  const queueOfflinePunch = (punchType: "check_in" | "check_out") => {
    if (!coords) {
      const msg = "Lock your live GPS coordinates before queueing an offline punch.";
      setGpsError(msg);
      toast.error(msg);
      return;
    }
    if (!selfieData || !selfieData.startsWith("data:image/")) {
      const msg = "Capture a live webcam selfie before queueing an offline punch.";
      setCameraError(msg);
      toast.error(msg);
      return;
    }
    const entry = {
      offlineClientUuid: `me-off-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      punchType,
      punchTime: new Date().toISOString(),
      latitude: coords.lat,
      longitude: coords.lng,
      selfiePhotoUrl: selfieData,
    };
    saveOfflineQueue([entry, ...offlineQueue]);
    setSelfieData("");
    toast.info("Queued punch locally for offline batch sync.");
  };

  const syncOfflineMut = useMutation({
    mutationFn: async () => api.post("/me/smart-attendance/offline-sync", { punches: offlineQueue }),
    onSuccess: (res: any) => {
      const data = res?.data || res || {};
      toast.success(`Synced ${data.syncedCount || 0} offline punch(es) (${data.skippedDuplicates || 0} duplicates skipped).`);
      saveOfflineQueue([]);
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Offline sync failed."),
  });

  const fieldCheckInMut = useMutation({
    mutationFn: async () =>
      api.post("/me/smart-attendance/field-visits/check-in", {
        clientName,
        siteAddress,
        purpose,
        latitude: coords?.lat ?? null,
        longitude: coords?.lng ?? null,
        selfiePhotoUrl: selfieData || null,
      }),
    onSuccess: () => {
      toast.success("Checked in at client site.");
      setClientName("");
      setSiteAddress("");
      setPurpose("");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Field check-in failed."),
  });

  const fieldCheckOutMut = useMutation({
    mutationFn: async (visitId: string) =>
      api.post(`/me/smart-attendance/field-visits/${visitId}/check-out`, {
        latitude: coords?.lat ?? null,
        longitude: coords?.lng ?? null,
        outcomeNotes,
      }),
    onSuccess: () => {
      toast.success("Field visit checked out.");
      setOutcomeNotes("");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Field check-out failed."),
  });

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title={t("attendance.smartTitle", "Smart Selfie Punch & Field Force Visits")}
        description="Verify your daily attendance with selfie face matching & branch geofence, queue offline punches, and log GPS client site visits."
        actions={
          !addonLocked && offlineQueue.length > 0 && (
            <Button variant="primary" size="sm" disabled={syncOfflineMut.isPending} onClick={() => syncOfflineMut.mutate()}>
              <i className="ph ph-arrows-clockwise mr-1.5" />
              Sync Offline Punches ({offlineQueue.length})
            </Button>
          )
        }
      />

      {addonLocked ? (
        <Alert variant="warning">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span>
              The <code>smart-attendance</code> add-on is not enabled for your organization yet. Contact your HR or workspace administrator to activate it.
            </span>
          </div>
        </Alert>
      ) : isLoading ? (
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-8 text-center text-muted-foreground">
            <i className="ph ph-spinner animate-spin text-2xl mb-2" />
            <p className="text-sm">Loading smart attendance...</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          <NonBiometricFallbackCard
            consent={biometricConsent}
            notice={biometricConsentNotice}
            onOpenConsentModal={() => setConsentModalOpen(true)}
          />

          <DpdpBiometricConsentModal
            open={consentModalOpen}
            onOpenChange={setConsentModalOpen}
            consent={biometricConsent}
            notice={biometricConsentNotice}
          />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Selfie + Geofence Check-in */}
          <Card className="lg:col-span-6 border border-border/80 rounded-xl bg-card shadow-xs">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base font-semibold">Selfie &amp; Geofence Punch</CardTitle>
                  <CardDescription className="text-xs">
                    Branch: {employee?.branch?.name || "Corporate Default"} (Radius {employee?.branch?.geofenceRadius ?? 500}m)
                  </CardDescription>
                </div>
                <Badge variant={faceProfile ? "success" : "warning"}>
                  {faceProfile ? "Face Enrolled" : "Not Enrolled"}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="aspect-video rounded-xl bg-slate-900 overflow-hidden flex items-center justify-center border border-border">
                <video ref={videoRef} className={`w-full h-full object-cover ${cameraActive ? "" : "hidden"}`} muted playsInline />
                {!cameraActive && (
                  <div className="text-center text-slate-300 p-4">
                    <i className="ph ph-scan-smiley text-4xl mb-2 opacity-70" />
                    <p className="text-xs">Start webcam and allow camera access to capture your live verification selfie.</p>
                  </div>
                )}
              </div>

              {cameraError && (
                <Alert variant="destructive">
                  <p className="text-xs">{cameraError}</p>
                </Alert>
              )}

              {gpsError && (
                <Alert variant="destructive">
                  <p className="text-xs">{gpsError}</p>
                </Alert>
              )}

              <div className="flex flex-wrap gap-2">
                <Button size="xs" variant="outline" onClick={startWebcam}>
                  <i className="ph ph-video-camera mr-1" />
                  Webcam
                </Button>
                <Button size="xs" variant="outline" disabled={!cameraActive} onClick={snapSelfie}>
                  <i className="ph ph-aperture mr-1" />
                  Capture Selfie
                </Button>
                <Button size="xs" variant="outline" onClick={captureGps}>
                  <i className="ph ph-crosshair mr-1" />
                  Lock GPS
                </Button>
                {!faceProfile && (
                  <Button
                    size="sm"
                    variant="primary"
                    className="min-h-11"
                    disabled={enrollMut.isPending || (hasBiometricConsent && !selfieData)}
                    onClick={() => {
                      if (!hasBiometricConsent) {
                        setConsentModalOpen(true);
                        return;
                      }
                      enrollMut.mutate();
                    }}
                  >
                    <i className="ph ph-user-focus mr-1" />
                    {hasBiometricConsent ? "Enroll Face Baseline" : "Review Consent to Enroll"}
                  </Button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                {coords ? (
                  <span className="font-mono text-emerald-700 dark:text-emerald-400">
                    GPS Locked: {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
                  </span>
                ) : (
                  <span>GPS not locked yet</span>
                )}
                {selfieData ? (
                  <Badge variant="success">Live Selfie Ready</Badge>
                ) : (
                  <Badge variant="outline">Selfie Required</Badge>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <Button
                  variant="success"
                  disabled={punchMut.isPending || !coords || !selfieData}
                  onClick={() => punchMut.mutate("check_in")}
                >
                  <i className="ph ph-sign-in mr-1.5" />
                  Smart Check-In
                </Button>
                <Button
                  variant="primary"
                  disabled={punchMut.isPending || !coords || !selfieData}
                  onClick={() => punchMut.mutate("check_out")}
                >
                  <i className="ph ph-sign-out mr-1.5" />
                  Smart Check-Out
                </Button>
              </div>

              <div className="pt-2 border-t border-border/60 flex items-center justify-between gap-2 text-xs">
                <span className="text-muted-foreground">No signal? Buffer punch offline:</span>
                <Button size="xs" variant="ghost" onClick={() => queueOfflinePunch("check_in")}>
                  <i className="ph ph-cloud-slash mr-1" />
                  Queue Offline In
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Right: Field Force GPS Visits */}
          <Card className="lg:col-span-6 border border-border/80 rounded-xl bg-card shadow-xs">
            <CardHeader>
              <CardTitle className="text-base font-semibold">Field Force Customer Visit Tracker</CardTitle>
              <CardDescription className="text-xs">
                Log GPS-stamped client meetings, site inspections, and route distance automatically.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {activeVisit ? (
                <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm text-foreground">{activeVisit.clientName}</span>
                    <Badge variant="success">Checked In</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Since {formatDateTime(activeVisit.checkInAt)} • {activeVisit.siteAddress || activeVisit.purpose || "Client Site"}
                  </p>
                  <textarea
                    rows={2}
                    value={outcomeNotes}
                    onChange={(e) => setOutcomeNotes(e.target.value)}
                    placeholder="Meeting outcome / delivery summary..."
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs"
                  />
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={fieldCheckOutMut.isPending}
                    onClick={() => fieldCheckOutMut.mutate(activeVisit.id)}
                  >
                    <i className="ph ph-check-circle mr-1.5" />
                    Check Out from Site
                  </Button>
                </div>
              ) : (
                <div className="space-y-3">
                  <input
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="Client / Factory / Distributor Name"
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      value={siteAddress}
                      onChange={(e) => setSiteAddress(e.target.value)}
                      placeholder="Site Address / City"
                      className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
                    />
                    <input
                      value={purpose}
                      onChange={(e) => setPurpose(e.target.value)}
                      placeholder="Purpose (Audit, Sales, Installation)"
                      className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
                    />
                  </div>
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={!clientName.trim() || fieldCheckInMut.isPending}
                    onClick={() => fieldCheckInMut.mutate()}
                  >
                    <i className="ph ph-map-pin-plus mr-1.5" />
                    Check In to Field Site
                  </Button>
                </div>
              )}

              {/* Recent Smart Punches */}
              <div className="pt-3 border-t border-border/60 space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Recent Smart Punches</p>
                {recentPunches.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No smart punches yet.</p>
                ) : (
                  <div className="space-y-1.5 max-h-52 overflow-y-auto">
                    {recentPunches.slice(0, 8).map((p) => (
                      <div key={p.id} className="flex items-center justify-between text-xs p-2 rounded-lg bg-muted/40">
                        <div>
                          <span className="font-medium capitalize">{String(p.punchType).replace("_", " ")}</span>
                          <span className="text-muted-foreground"> • {formatDateTime(p.punchTime)}</span>
                        </div>
                        <Badge variant={p.verificationStatus === "verified" || p.verificationStatus === "approved" ? "success" : "warning"}>
                          {p.verificationStatus}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
        </div>
      )}
    </div>
  );
}
