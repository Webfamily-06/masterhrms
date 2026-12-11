'use client';

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { EmptyState } from "@/components/system-states";

type TabKey = "geofences" | "ip-groups" | "qr-groups" | "sites";

export default function AttendanceVerificationMastersPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<TabKey>("geofences");
  const [feedback, setFeedback] = useState<{ type: "success" | "danger" | "info"; text: string } | null>(null);

  // Geofence Form
  const [geoName, setGeoName] = useState("");
  const [geoCode, setGeoCode] = useState("");
  const [geoLat, setGeoLat] = useState("");
  const [geoLng, setGeoLng] = useState("");
  const [geoRadius, setGeoRadius] = useState("150");
  const [blockMock, setBlockMock] = useState(true);

  // IP Form
  const [ipName, setIpName] = useState("");
  const [ipDesc, setIpDesc] = useState("");
  const [ipRanges, setIpRanges] = useState("");

  // QR Form
  const [qrName, setQrName] = useState("");
  const [qrCode, setQrCode] = useState("");
  const [qrMode, setQrMode] = useState<"dynamic" | "static">("dynamic");
  const [qrInterval, setQrInterval] = useState("60");
  const [qrLocation, setQrLocation] = useState("");
  const [verifyToken, setVerifyToken] = useState("");

  // Site Form
  const [siteName, setSiteName] = useState("");
  const [siteCode, setSiteCode] = useState("");
  const [siteClient, setSiteClient] = useState("");
  const [siteAddress, setSiteAddress] = useState("");
  const [siteLat, setSiteLat] = useState("");
  const [siteLng, setSiteLng] = useState("");
  const [siteRadius, setSiteRadius] = useState("200");

  const geoQuery = useQuery<any[]>({
    queryKey: ["av-geofences"],
    queryFn: async () => {
      const res: any = await api.get("/v1/attendance-verification/geofences");
      return res?.geofences || res?.data?.geofences || [];
    },
  });

  const ipQuery = useQuery<{ detectedIp: string; ipGroups: any[] }>({
    queryKey: ["av-ip-groups"],
    queryFn: async () => {
      const res: any = await api.get("/v1/attendance-verification/ip-groups");
      const d = res?.data || res || {};
      return { detectedIp: d.detectedIp || "127.0.0.1", ipGroups: d.ipGroups || [] };
    },
  });

  const qrQuery = useQuery<any[]>({
    queryKey: ["av-qr-groups"],
    queryFn: async () => {
      const res: any = await api.get("/v1/attendance-verification/qr-groups");
      return res?.qrGroups || res?.data?.qrGroups || [];
    },
    refetchInterval: tab === "qr-groups" ? 15_000 : false,
  });

  const sitesQuery = useQuery<any[]>({
    queryKey: ["av-sites"],
    queryFn: async () => {
      const res: any = await api.get("/v1/attendance-verification/sites");
      return res?.sites || res?.data?.sites || [];
    },
  });

  const createGeo = useMutation({
    mutationFn: () =>
      api.post("/v1/attendance-verification/geofences", {
        name: geoName,
        code: geoCode || undefined,
        latitude: Number(geoLat),
        longitude: Number(geoLng),
        radiusMeters: Number(geoRadius || 150),
        blockMockLocations: blockMock,
      }),
    onSuccess: () => {
      setFeedback({ type: "success", text: "Geofence zone created." });
      setGeoName("");
      setGeoCode("");
      queryClient.invalidateQueries({ queryKey: ["av-geofences"] });
    },
    onError: (e: any) => setFeedback({ type: "danger", text: e?.response?.data?.error || e?.message || "Failed to create geofence." }),
  });

  const deleteGeo = useMutation({
    mutationFn: (id: string) => api.delete(`/v1/attendance-verification/geofences/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["av-geofences"] }),
  });

  const testCurrentLocation = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setFeedback({ type: "danger", text: "Browser Geolocation API is unavailable." });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const res: any = await api.post("/v1/attendance-verification/geofences/validate", {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracyMeters: pos.coords.accuracy,
          });
          const d = res?.data || res || {};
          setFeedback({
            type: d.valid ? "success" : "danger",
            text: d.valid
              ? `Inside geofence "${d.matchedGeofence?.name || "Default"}" (${d.distanceMeters ?? 0}m from center).`
              : d.reason || "Outside all configured geofences.",
          });
        } catch (err: any) {
          setFeedback({ type: "danger", text: err?.message || "Geofence validation failed." });
        }
      },
      (err) => setFeedback({ type: "danger", text: `GPS error: ${err.message}` })
    );
  };

  const fillMyCoords = (setterLat: (v: string) => void, setterLng: (v: string) => void) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      setterLat(pos.coords.latitude.toFixed(6));
      setterLng(pos.coords.longitude.toFixed(6));
    });
  };

  const createIp = useMutation({
    mutationFn: () => api.post("/v1/attendance-verification/ip-groups", { name: ipName, description: ipDesc, ipRanges }),
    onSuccess: () => {
      setFeedback({ type: "success", text: "Office IP whitelist group created." });
      setIpName("");
      setIpDesc("");
      setIpRanges("");
      queryClient.invalidateQueries({ queryKey: ["av-ip-groups"] });
    },
    onError: (e: any) => setFeedback({ type: "danger", text: e?.response?.data?.error || e?.message || "Failed to create IP group." }),
  });

  const deleteIp = useMutation({
    mutationFn: (id: string) => api.delete(`/v1/attendance-verification/ip-groups/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["av-ip-groups"] }),
  });

  const validateMyIp = async () => {
    try {
      const res: any = await api.post("/v1/attendance-verification/ip-groups/validate", {});
      const d = res?.data || res || {};
      setFeedback({
        type: d.valid ? "success" : "danger",
        text: d.valid
          ? `IP ${d.clientIp} is authorized (${d.matchedGroup || "No restriction configured"}).`
          : `IP ${d.clientIp} is NOT in any active office IP group.`,
      });
    } catch (e: any) {
      setFeedback({ type: "danger", text: e?.message || "IP check failed." });
    }
  };

  const createQr = useMutation({
    mutationFn: () =>
      api.post("/v1/attendance-verification/qr-groups", {
        name: qrName,
        code: qrCode || undefined,
        mode: qrMode,
        rotationIntervalSec: Number(qrInterval || 60),
        locationName: qrLocation || undefined,
      }),
    onSuccess: () => {
      setFeedback({ type: "success", text: "QR checkpoint created." });
      setQrName("");
      setQrCode("");
      setQrLocation("");
      queryClient.invalidateQueries({ queryKey: ["av-qr-groups"] });
    },
    onError: (e: any) => setFeedback({ type: "danger", text: e?.response?.data?.error || e?.message || "Failed to create QR group." }),
  });

  const deleteQr = useMutation({
    mutationFn: (id: string) => api.delete(`/v1/attendance-verification/qr-groups/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["av-qr-groups"] }),
  });

  const verifyQr = async () => {
    try {
      const res: any = await api.post("/v1/attendance-verification/qr-groups/verify", { token: verifyToken });
      const d = res?.data || res || {};
      setFeedback({
        type: d.valid ? "success" : "danger",
        text: d.valid ? `Valid ${d.mode} QR token for checkpoint "${d.checkpoint}".` : d.error || "Token expired or invalid.",
      });
    } catch (e: any) {
      setFeedback({ type: "danger", text: e?.response?.data?.error || e?.message || "Verification failed." });
    }
  };

  const createSite = useMutation({
    mutationFn: () =>
      api.post("/v1/attendance-verification/sites", {
        name: siteName,
        code: siteCode || undefined,
        clientName: siteClient || undefined,
        address: siteAddress || undefined,
        latitude: siteLat || undefined,
        longitude: siteLng || undefined,
        radiusMeters: Number(siteRadius || 200),
      }),
    onSuccess: () => {
      setFeedback({ type: "success", text: "Work site created." });
      setSiteName("");
      setSiteCode("");
      setSiteClient("");
      setSiteAddress("");
      queryClient.invalidateQueries({ queryKey: ["av-sites"] });
    },
    onError: (e: any) => setFeedback({ type: "danger", text: e?.response?.data?.error || e?.message || "Failed to create work site." }),
  });

  const deleteSite = useMutation({
    mutationFn: (id: string) => api.delete(`/v1/attendance-verification/sites/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["av-sites"] }),
  });

  const tabs: Array<{ key: TabKey; label: string; icon: string; count: number }> = [
    { key: "geofences", label: "Geofence Zones", icon: "ph-map-pin-area", count: (geoQuery.data || []).length },
    { key: "ip-groups", label: "IP / Network Rules", icon: "ph-globe-hemisphere-west", count: (ipQuery.data?.ipGroups || []).length },
    { key: "qr-groups", label: "QR & Dynamic QR", icon: "ph-qr-code", count: (qrQuery.data || []).length },
    { key: "sites", label: "Work Sites", icon: "ph-buildings", count: (sitesQuery.data || []).length },
  ];

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Attendance Verification Masters"
        description="Configure GeofenceSystem zones, Office IP whitelists, Static & Rotating Dynamic QR checkpoints, and multi-client Work Sites."
      />

      {feedback && (
        <Alert variant={feedback.type} dismissible onDismiss={() => setFeedback(null)}>
          {feedback.text}
        </Alert>
      )}

      {/* Tab Navigation */}
      <div className="flex flex-wrap gap-2 border-b border-border/80 pb-3">
        {tabs.map((t) => (
          <Button
            key={t.key}
            type="button"
            size="sm"
            variant={tab === t.key ? "primary" : "outline"}
            onClick={() => setTab(t.key)}
          >
            <i className={`ph ${t.icon} mr-1.5`} />
            {t.label}
            <span className="ml-1.5 px-1.5 py-0.2 rounded-full text-[10px] bg-black/10 dark:bg-white/15">{t.count}</span>
          </Button>
        ))}
      </div>

      {/* TAB 1: GEOFENCES */}
      {tab === "geofences" && (
        <div className="space-y-6">
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardHeader className="pb-3 flex flex-row items-center justify-between">
              <CardTitle className="text-base font-semibold">Add Geofence Zone</CardTitle>
              <div className="flex items-center gap-2">
                <Button type="button" size="xs" variant="outline" onClick={() => fillMyCoords(setGeoLat, setGeoLng)}>
                  <i className="ph ph-crosshair mr-1" />
                  Use My GPS
                </Button>
                <Button type="button" size="xs" variant="soft" onClick={testCurrentLocation}>
                  <i className="ph ph-radar mr-1" />
                  Test My Location
                </Button>
              </div>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-6 gap-3 items-end">
              <div className="md:col-span-2 space-y-1">
                <label className="text-xs font-medium">Zone Name *</label>
                <Input value={geoName} onChange={(e) => setGeoName(e.target.value)} placeholder="HQ Main Campus" className="h-9 text-sm" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium">Latitude *</label>
                <Input value={geoLat} onChange={(e) => setGeoLat(e.target.value)} placeholder="13.0827" className="h-9 text-sm" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium">Longitude *</label>
                <Input value={geoLng} onChange={(e) => setGeoLng(e.target.value)} placeholder="80.2707" className="h-9 text-sm" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium">Radius (m)</label>
                <Input value={geoRadius} onChange={(e) => setGeoRadius(e.target.value)} type="number" className="h-9 text-sm" />
              </div>
              <div className="flex items-center gap-2">
                <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
                  <input type="checkbox" checked={blockMock} onChange={(e) => setBlockMock(e.target.checked)} />
                  Block Mock
                </label>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={() => createGeo.mutate()}
                  disabled={!geoName || !geoLat || !geoLng || createGeo.isPending}
                >
                  <i className="ph ph-plus mr-1" />
                  Add
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardContent className="p-0">
              {(geoQuery.data || []).length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    illustration="appointments"
                    title="No geofence zones configured"
                    description="Create GPS perimeter zones with radius and anti-spoofing rules to validate mobile attendance punches."
                  />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr>
                        <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Zone</th>
                        <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Coordinates</th>
                        <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Radius</th>
                        <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Anti-Spoof</th>
                        <th className="bg-muted/50 text-right text-[11px] uppercase tracking-wider text-muted-foreground p-3">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {(geoQuery.data || []).map((g: any) => (
                        <tr key={g.id} className="hover:bg-muted/40 transition-colors">
                          <td className="p-3 font-medium text-foreground">{g.name}</td>
                          <td className="p-3 text-xs font-mono text-muted-foreground">
                            {Number(g.latitude).toFixed(5)}, {Number(g.longitude).toFixed(5)}
                          </td>
                          <td className="p-3">
                            <Badge variant="info">{g.radiusMeters} m</Badge>
                          </td>
                          <td className="p-3">
                            <Badge variant={g.blockMockLocations ? "success" : "warning"}>
                              {g.blockMockLocations ? "Mock GPS Blocked" : "Permissive"}
                            </Badge>
                          </td>
                          <td className="p-3 text-right">
                            <Button type="button" size="xs" variant="destructive" onClick={() => deleteGeo.mutate(g.id)}>
                              <i className="ph ph-trash" />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 2: IP GROUPS */}
      {tab === "ip-groups" && (
        <div className="space-y-6">
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardHeader className="pb-3 flex flex-row items-center justify-between">
              <div className="flex items-center gap-2">
                <CardTitle className="text-base font-semibold">Office Network / IP Whitelist</CardTitle>
                <Badge variant="soft">Your IP: {ipQuery.data?.detectedIp || "..."}</Badge>
              </div>
              <Button type="button" size="xs" variant="soft" onClick={validateMyIp}>
                <i className="ph ph-shield-check mr-1" />
                Validate My Current IP
              </Button>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
              <div className="space-y-1">
                <label className="text-xs font-medium">Group Name *</label>
                <Input value={ipName} onChange={(e) => setIpName(e.target.value)} placeholder="Corporate Wi-Fi" className="h-9 text-sm" />
              </div>
              <div className="md:col-span-2 space-y-1">
                <label className="text-xs font-medium">IP Addresses / CIDR Ranges (comma separated) *</label>
                <Input
                  value={ipRanges}
                  onChange={(e) => setIpRanges(e.target.value)}
                  placeholder={`${ipQuery.data?.detectedIp || "192.168.1.0/24"}, 10.0.0.0/8`}
                  className="h-9 text-sm"
                />
              </div>
              <Button
                type="button"
                size="sm"
                variant="primary"
                onClick={() => createIp.mutate()}
                disabled={!ipName || !ipRanges || createIp.isPending}
              >
                <i className="ph ph-plus mr-1.5" />
                Create IP Group
              </Button>
            </CardContent>
          </Card>

          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardContent className="p-0">
              {(ipQuery.data?.ipGroups || []).length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    illustration="permissions"
                    title="No office IP whitelist rules configured"
                    description="Restrict web and mobile check-ins to approved corporate static IPs or CIDR subnets."
                  />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr>
                        <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Group</th>
                        <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Allowed IPs / CIDR</th>
                        <th className="bg-muted/50 text-right text-[11px] uppercase tracking-wider text-muted-foreground p-3">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {(ipQuery.data?.ipGroups || []).map((g: any) => (
                        <tr key={g.id} className="hover:bg-muted/40 transition-colors">
                          <td className="p-3 font-medium text-foreground">{g.name}</td>
                          <td className="p-3">
                            <div className="flex flex-wrap gap-1.5">
                              {(Array.isArray(g.ipRangesJson) ? g.ipRangesJson : []).map((ip: string) => (
                                <Badge key={ip} variant="soft" className="font-mono text-xs">
                                  {ip}
                                </Badge>
                              ))}
                            </div>
                          </td>
                          <td className="p-3 text-right">
                            <Button type="button" size="xs" variant="destructive" onClick={() => deleteIp.mutate(g.id)}>
                              <i className="ph ph-trash" />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 3: QR & DYNAMIC QR */}
      {tab === "qr-groups" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Card className="lg:col-span-2 border border-border/80 rounded-xl bg-card shadow-xs">
              <CardHeader className="pb-3">
                <CardTitle className="text-base font-semibold">Create QR / Dynamic Rotating QR Checkpoint</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                <div className="space-y-1">
                  <label className="text-xs font-medium">Checkpoint Name *</label>
                  <Input value={qrName} onChange={(e) => setQrName(e.target.value)} placeholder="Lobby Gate A" className="h-9 text-sm" />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium">Mode</label>
                  <select
                    value={qrMode}
                    onChange={(e) => setQrMode(e.target.value as "dynamic" | "static")}
                    className="w-full h-9 rounded-lg border border-border bg-background px-2.5 text-sm"
                  >
                    <option value="dynamic">Dynamic Rotating (HMAC)</option>
                    <option value="static">Static Printable QR</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium">Rotate Sec</label>
                  <Input value={qrInterval} onChange={(e) => setQrInterval(e.target.value)} type="number" disabled={qrMode === "static"} className="h-9 text-sm" />
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={() => createQr.mutate()}
                  disabled={!qrName || createQr.isPending}
                >
                  <i className="ph ph-qr-code mr-1.5" />
                  Generate
                </Button>
              </CardContent>
            </Card>

            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardHeader className="pb-3">
                <CardTitle className="text-base font-semibold">Test / Verify QR Token</CardTitle>
              </CardHeader>
              <CardContent className="flex gap-2">
                <Input
                  value={verifyToken}
                  onChange={(e) => setVerifyToken(e.target.value)}
                  placeholder="MHRMS-QR:..."
                  className="h-9 text-xs font-mono"
                />
                <Button type="button" size="sm" variant="outline" onClick={verifyQr} disabled={!verifyToken.trim()}>
                  Verify
                </Button>
              </CardContent>
            </Card>
          </div>

          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardContent className="p-0">
              {(qrQuery.data || []).length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    illustration="secrets"
                    title="No QR attendance checkpoints configured"
                    description="Create static entrance posters or dynamic rotating HMAC-SHA256 QR kiosks that refresh automatically every 60 seconds."
                  />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr>
                        <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Checkpoint</th>
                        <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Mode</th>
                        <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Live Token (Auto-Refreshes)</th>
                        <th className="bg-muted/50 text-right text-[11px] uppercase tracking-wider text-muted-foreground p-3">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {(qrQuery.data || []).map((q: any) => (
                        <tr key={q.id} className="hover:bg-muted/40 transition-colors">
                          <td className="p-3">
                            <div className="font-medium text-foreground">{q.name}</div>
                            <div className="text-xs text-muted-foreground">{q.code}</div>
                          </td>
                          <td className="p-3">
                            <Badge variant={q.mode === "dynamic" ? "purple" : "soft"}>
                              {q.mode === "dynamic" ? `Dynamic (${q.rotationIntervalSec}s)` : "Static"}
                            </Badge>
                          </td>
                          <td className="p-3">
                            <code className="px-2 py-1 rounded bg-muted text-xs font-mono text-foreground">{q.currentToken}</code>
                          </td>
                          <td className="p-3 text-right space-x-1.5">
                            <Button type="button" size="xs" variant="outline" onClick={() => setVerifyToken(q.currentToken)}>
                              Use in Tester
                            </Button>
                            <Button type="button" size="xs" variant="destructive" onClick={() => deleteQr.mutate(q.id)}>
                              <i className="ph ph-trash" />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 4: WORK SITES */}
      {tab === "sites" && (
        <div className="space-y-6">
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardHeader className="pb-3 flex flex-row items-center justify-between">
              <CardTitle className="text-base font-semibold">Add Client / Project Work Site</CardTitle>
              <Button type="button" size="xs" variant="outline" onClick={() => fillMyCoords(setSiteLat, setSiteLng)}>
                <i className="ph ph-crosshair mr-1" />
                Fill My GPS
              </Button>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-6 gap-3 items-end">
              <div className="space-y-1">
                <label className="text-xs font-medium">Site Name *</label>
                <Input value={siteName} onChange={(e) => setSiteName(e.target.value)} placeholder="Warehouse B" className="h-9 text-sm" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium">Client</label>
                <Input value={siteClient} onChange={(e) => setSiteClient(e.target.value)} placeholder="Acme Corp" className="h-9 text-sm" />
              </div>
              <div className="md:col-span-2 space-y-1">
                <label className="text-xs font-medium">Address</label>
                <Input value={siteAddress} onChange={(e) => setSiteAddress(e.target.value)} placeholder="Industrial Estate, Phase 2" className="h-9 text-sm" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium">Radius (m)</label>
                <Input value={siteRadius} onChange={(e) => setSiteRadius(e.target.value)} type="number" className="h-9 text-sm" />
              </div>
              <Button
                type="button"
                size="sm"
                variant="primary"
                onClick={() => createSite.mutate()}
                disabled={!siteName || createSite.isPending}
              >
                <i className="ph ph-plus mr-1.5" />
                Add Site
              </Button>
            </CardContent>
          </Card>

          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardContent className="p-0">
              {(sitesQuery.data || []).length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    illustration="departments"
                    title="No work sites registered"
                    description="Register branch offices, construction sites, or client premises for SiteAttendance check-ins."
                  />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr>
                        <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Work Site</th>
                        <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Client</th>
                        <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Address</th>
                        <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Radius</th>
                        <th className="bg-muted/50 text-right text-[11px] uppercase tracking-wider text-muted-foreground p-3">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {(sitesQuery.data || []).map((s: any) => (
                        <tr key={s.id} className="hover:bg-muted/40 transition-colors">
                          <td className="p-3 font-medium text-foreground">{s.name}</td>
                          <td className="p-3 text-muted-foreground">{s.clientName || "Internal"}</td>
                          <td className="p-3 text-xs text-muted-foreground">{s.address || "—"}</td>
                          <td className="p-3">
                            <Badge variant="soft">{s.radiusMeters} m</Badge>
                          </td>
                          <td className="p-3 text-right">
                            <Button type="button" size="xs" variant="destructive" onClick={() => deleteSite.mutate(s.id)}>
                              <i className="ph ph-trash" />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
