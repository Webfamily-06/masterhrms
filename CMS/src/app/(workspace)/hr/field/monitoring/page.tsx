'use client';
import { DatePickerInput } from "@/components/ui/date-picker-input";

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
import { FieldLiveMap, FieldRouteMap } from "@/components/maps/hrms-maps";

type TabKey = "live" | "timeline" | "sos" | "devices";

export default function FieldMonitoringAndSosPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<TabKey>("live");
  const [search, setSearch] = useState("");
  const [timelineDate, setTimelineDate] = useState(new Date().toISOString().slice(0, 10));
  const [selectedEmpId, setSelectedEmpId] = useState("");
  const [sosMessage, setSosMessage] = useState("");
  const [feedback, setFeedback] = useState<{ type: "success" | "danger"; text: string } | null>(null);

  const liveQuery = useQuery<any>({
    queryKey: ["field-ops-live"],
    queryFn: async () => {
      const res: any = await api.get("/v1/field-ops/monitoring/live");
      return res?.data || res || { summary: {}, cards: [], visits: [] };
    },
    refetchInterval: 20_000,
  });

  const timelineQuery = useQuery<any[]>({
    queryKey: ["field-ops-timeline", selectedEmpId, timelineDate],
    queryFn: async () => {
      const qs = new URLSearchParams({ date: timelineDate });
      if (selectedEmpId) qs.set("employeeId", selectedEmpId);
      const res: any = await api.get(`/v1/field-ops/monitoring/timeline?${qs.toString()}`);
      return res?.points || res?.data?.points || [];
    },
    enabled: tab === "timeline",
  });

  const sosQuery = useQuery<any[]>({
    queryKey: ["field-ops-sos"],
    queryFn: async () => {
      const res: any = await api.get("/v1/field-ops/sos");
      return res?.alerts || res?.data?.alerts || [];
    },
    refetchInterval: 15_000,
  });

  const devicesQuery = useQuery<any[]>({
    queryKey: ["field-ops-devices"],
    queryFn: async () => {
      const res: any = await api.get("/v1/field-ops/devices");
      return res?.devices || res?.data?.devices || [];
    },
  });

  const triggerSos = useMutation({
    mutationFn: () =>
      api.post("/v1/field-ops/sos", {
        message: sosMessage || "Emergency SOS triggered from Command Center",
      }),
    onSuccess: () => {
      setFeedback({ type: "success", text: "SOS emergency alert broadcasted to tenant command center." });
      setSosMessage("");
      queryClient.invalidateQueries({ queryKey: ["field-ops-sos"] });
      queryClient.invalidateQueries({ queryKey: ["field-ops-live"] });
    },
    onError: (e: any) => setFeedback({ type: "danger", text: e?.response?.data?.error || e?.message || "Failed to trigger SOS." }),
  });

  const resolveSos = useMutation({
    mutationFn: ({ id, status }: { id: string; status: "acknowledged" | "resolved" }) =>
      api.patch(`/v1/field-ops/sos/${id}/resolve`, { status, resolutionNotes: `Marked ${status} by command center` }),
    onSuccess: () => {
      setFeedback({ type: "success", text: "SOS alert status updated." });
      queryClient.invalidateQueries({ queryKey: ["field-ops-sos"] });
      queryClient.invalidateQueries({ queryKey: ["field-ops-live"] });
    },
  });

  const toggleDevice = useMutation({
    mutationFn: (id: string) => api.patch(`/v1/field-ops/devices/${id}/revoke`, {}),
    onSuccess: () => {
      setFeedback({ type: "success", text: "Device UID binding status toggled." });
      queryClient.invalidateQueries({ queryKey: ["field-ops-devices"] });
      queryClient.invalidateQueries({ queryKey: ["field-ops-live"] });
    },
  });

  const summary = liveQuery.data?.summary || {};
  const cards: any[] = (liveQuery.data?.cards || []).filter((c: any) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return c.name.toLowerCase().includes(q) || c.department.toLowerCase().includes(q) || c.employeeCode.toLowerCase().includes(q);
  });

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Field Workforce Monitoring & SOS Command"
        description="Real-time GPS telemetry cards, daily route timelines, emergency SOS dispatch, and mobile UID device bindings (MasterHRMS Field Ops & Offline GPS Sync)."
        actions={
          <Button type="button" size="sm" variant="outline" onClick={() => liveQuery.refetch()}>
            <i className="ph ph-arrows-clockwise mr-1.5" />
            Refresh Telemetry
          </Button>
        }
      />

      {feedback && (
        <Alert variant={feedback.type} dismissible onDismiss={() => setFeedback(null)}>
          {feedback.text}
        </Alert>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { label: "Online Now", value: summary.onlineNow ?? 0, icon: "ph-broadcast", tone: "bg-emerald-500/10 text-emerald-600" },
          { label: "GPS Tracked", value: summary.totalTracked ?? 0, icon: "ph-map-pin-line", tone: "bg-primary/10 text-primary" },
          { label: "Field Visits", value: summary.visitsLogged ?? 0, icon: "ph-storefront", tone: "bg-sky-500/10 text-sky-600" },
          { label: "Open SOS Alerts", value: summary.openSosAlerts ?? 0, icon: "ph-siren", tone: "bg-rose-500/10 text-rose-600" },
          { label: "Bound Devices", value: summary.registeredDevices ?? 0, icon: "ph-device-mobile", tone: "bg-violet-500/10 text-violet-600" },
        ].map((k) => (
          <Card key={k.label} className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground">{k.label}</p>
                <p className="text-2xl font-bold text-foreground mt-1">{k.value}</p>
              </div>
              <div className={`size-9 rounded-lg flex items-center justify-center ${k.tone}`}>
                <i className={`ph-duotone ${k.icon} text-lg`} />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-border/80 pb-3">
        {[
          { key: "live" as TabKey, label: "Live Card View", icon: "ph-identification-badge" },
          { key: "timeline" as TabKey, label: "GPS Route Timeline", icon: "ph-path" },
          { key: "sos" as TabKey, label: "SOS Emergency Center", icon: "ph-siren" },
          { key: "devices" as TabKey, label: "Registered Devices (UID)", icon: "ph-device-mobile" },
        ].map((t) => (
          <Button
            key={t.key}
            type="button"
            size="sm"
            variant={tab === t.key ? "primary" : "outline"}
            onClick={() => setTab(t.key)}
          >
            <i className={`ph ${t.icon} mr-1.5`} />
            {t.label}
          </Button>
        ))}
      </div>

      {/* TAB 1: LIVE CARD VIEW */}
      {tab === "live" && (
        <div className="space-y-4">
          <div className="relative max-w-md">
            <i className="ph ph-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search field personnel by name, code, or department..."
              className="pl-9 h-9 text-sm"
            />
          </div>

          {liveQuery.isLoading ? (
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-8 text-center text-xs text-muted-foreground">Loading live field workforce telemetry...</CardContent>
            </Card>
          ) : liveQuery.isError ? (
            <Alert variant="ghost-danger">
              <div className="flex items-center justify-between gap-3 w-full">
                <span className="text-xs">{(liveQuery.error as any)?.message || "Failed to load live field telemetry."}</span>
                <Button type="button" size="xs" variant="outline" onClick={() => liveQuery.refetch()}>Retry</Button>
              </div>
            </Alert>
          ) : cards.length === 0 ? (
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-6">
                <EmptyState
                  illustration="teams"
                  title="No field personnel telemetry available"
                  description="Active mobile app users syncing live or offline GPS telemetry pings appear here with battery, GPS, and activity indicators."
                />
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-4">
              <FieldLiveMap
                cards={cards}
                onSelectEmployeeRoute={(employeeId) => {
                  setSelectedEmpId(employeeId);
                  setTab("timeline");
                }}
              />
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {cards.map((c: any) => (
                <Card key={c.employeeId} className="border border-border/80 rounded-xl bg-card shadow-xs">
                  <CardContent className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold text-foreground">{c.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {c.employeeCode} · {c.department}
                        </div>
                      </div>
                      <Badge variant={c.isOnline ? "success" : "soft"}>{c.isOnline ? "Online" : "Idle"}</Badge>
                    </div>
                    <div className="flex flex-wrap gap-1.5 text-xs">
                      <Badge variant="soft">
                        <i className="ph ph-battery-high mr-1" />
                        {c.batteryLevel !== null ? `${c.batteryLevel}%` : "N/A"}
                      </Badge>
                      <Badge variant={c.isGpsOn ? "info" : "destructive"}>
                        <i className="ph ph-navigation-arrow mr-1" />
                        GPS {c.isGpsOn ? "On" : "Off"}
                      </Badge>
                      <Badge variant={c.isWifiOn ? "soft" : "warning"}>
                        <i className="ph ph-wifi-high mr-1" />
                        {c.isWifiOn ? "Wi-Fi" : "Cellular"}
                      </Badge>
                      <Badge variant="purple">{c.activityState}</Badge>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {c.latitude !== null && c.longitude !== null ? (
                        <a
                          href={`https://www.google.com/maps?q=${c.latitude},${c.longitude}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-primary hover:underline inline-flex items-center gap-1"
                        >
                          <i className="ph ph-map-pin" />
                          {c.address || `${Number(c.latitude).toFixed(5)}, ${Number(c.longitude).toFixed(5)}`}
                        </a>
                      ) : (
                        <span>No GPS ping received yet</span>
                      )}
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-border/60 text-[11px] text-muted-foreground">
                      <span>{c.lastSeenAt ? `Seen ${new Date(c.lastSeenAt).toLocaleTimeString()}` : "Never synced"}</span>
                      <Button
                        type="button"
                        size="xs"
                        variant="ghost"
                        onClick={() => {
                          setSelectedEmpId(c.employeeId);
                          setTab("timeline");
                        }}
                      >
                        <i className="ph ph-path mr-1" />
                        Route
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ROUTE TIMELINE */}
      {tab === "timeline" && (
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardHeader className="pb-3 flex flex-wrap flex-row items-center justify-between gap-3">
            <CardTitle className="text-base font-semibold">GPS Route &amp; Activity Timeline</CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedEmpId}
                onChange={(e) => setSelectedEmpId(e.target.value)}
                className="h-9 rounded-lg border border-border bg-background px-3 text-sm"
              >
                <option value="">All Tracked Employees</option>
                {(liveQuery.data?.cards || []).map((c: any) => (
                  <option key={c.employeeId} value={c.employeeId}>
                    {c.name}
                  </option>
                ))}
              </select>
              <DatePickerInput
                value={timelineDate}
                onChange={(e) => setTimelineDate(e.target.value)}
                className="h-9 rounded-lg border border-border bg-background px-3 text-sm"
              />
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {timelineQuery.isLoading ? (
              <div className="p-8 text-center text-xs text-muted-foreground">Loading GPS route breadcrumbs...</div>
            ) : timelineQuery.isError ? (
              <div className="p-4">
                <Alert variant="ghost-danger">
                  <div className="flex items-center justify-between gap-3 w-full">
                    <span className="text-xs">{(timelineQuery.error as any)?.message || "Failed to load GPS timeline."}</span>
                    <Button type="button" size="xs" variant="outline" onClick={() => timelineQuery.refetch()}>Retry</Button>
                  </div>
                </Alert>
              </div>
            ) : (timelineQuery.data || []).length === 0 ? (
              <div className="p-6">
                <EmptyState
                  illustration="audit-logs"
                  title="No GPS route breadcrumbs for this date"
                  description="When field employees sync live or offline GPS logs on this date, chronological route points appear here."
                />
              </div>
            ) : (
              <div>
                <FieldRouteMap points={timelineQuery.data || []} />
                <div className="overflow-x-auto border-t border-border/80">
                <table className="w-full text-sm">
                  <thead>
                    <tr>
                      <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Time</th>
                      <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Coordinates / Address</th>
                      <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Activity</th>
                      <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Battery</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {(timelineQuery.data || []).map((pt: any) => (
                      <tr key={pt.id} className="hover:bg-muted/40 transition-colors">
                        <td className="p-3 text-xs font-mono text-foreground">{new Date(pt.capturedAt).toLocaleTimeString()}</td>
                        <td className="p-3 text-xs">
                          <a
                            href={`https://www.google.com/maps?q=${pt.latitude},${pt.longitude}`}
                            target="_blank"
                            rel="noreferrer"
                            className="text-primary hover:underline"
                          >
                            {pt.address || `${Number(pt.latitude).toFixed(5)}, ${Number(pt.longitude).toFixed(5)}`}
                          </a>
                        </td>
                        <td className="p-3">
                          <Badge variant="soft">{pt.activityState}</Badge>
                        </td>
                        <td className="p-3 text-xs text-muted-foreground">{pt.batteryLevel !== null ? `${pt.batteryLevel}%` : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* TAB 3: SOS CENTER */}
      {tab === "sos" && (
        <div className="space-y-4">
          <Card className="border border-rose-500/30 rounded-xl bg-card shadow-xs">
            <CardContent className="p-4 flex flex-wrap items-center gap-3">
              <Input
                value={sosMessage}
                onChange={(e) => setSosMessage(e.target.value)}
                placeholder="Optional emergency details or test drill message..."
                className="flex-1 min-w-[240px] h-9 text-sm"
              />
              <Button type="button" size="sm" variant="destructive" onClick={() => triggerSos.mutate()} disabled={triggerSos.isPending}>
                <i className="ph ph-siren mr-1.5" />
                Trigger SOS Alert
              </Button>
            </CardContent>
          </Card>

          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardContent className="p-0">
              {sosQuery.isLoading ? (
                <div className="p-8 text-center text-xs text-muted-foreground">Loading emergency SOS alerts...</div>
              ) : sosQuery.isError ? (
                <div className="p-4">
                  <Alert variant="ghost-danger">
                    <div className="flex items-center justify-between gap-3 w-full">
                      <span className="text-xs">
                        {(sosQuery.error as any)?.message || "Failed to load SOS emergency alerts. Do not assume all clear."}
                      </span>
                      <Button type="button" size="xs" variant="outline" onClick={() => sosQuery.refetch()}>Retry</Button>
                    </div>
                  </Alert>
                </div>
              ) : (sosQuery.data || []).length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    illustration="alerts"
                    title="No emergency SOS alerts"
                    description="All clear. Any emergency SOS alerts triggered by field employees will broadcast in real time here."
                  />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr>
                        <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Employee</th>
                        <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Alert Message</th>
                        <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Status</th>
                        <th className="bg-muted/50 text-right text-[11px] uppercase tracking-wider text-muted-foreground p-3">Dispatch Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {(sosQuery.data || []).map((a: any) => (
                        <tr key={a.id} className="hover:bg-muted/40 transition-colors">
                          <td className="p-3">
                            <div className="font-medium text-foreground">{a.employeeName}</div>
                            <div className="text-xs text-muted-foreground">{new Date(a.createdAt).toLocaleString()}</div>
                          </td>
                          <td className="p-3 text-sm text-foreground">{a.message}</td>
                          <td className="p-3">
                            <Badge variant={a.status === "open" ? "destructive" : a.status === "acknowledged" ? "warning" : "success"}>
                              {a.status}
                            </Badge>
                          </td>
                          <td className="p-3 text-right space-x-1.5">
                            {a.status === "open" && (
                              <Button
                                type="button"
                                size="xs"
                                variant="warning"
                                onClick={() => resolveSos.mutate({ id: a.id, status: "acknowledged" })}
                              >
                                Acknowledge
                              </Button>
                            )}
                            {a.status !== "resolved" && (
                              <Button
                                type="button"
                                size="xs"
                                variant="success"
                                onClick={() => resolveSos.mutate({ id: a.id, status: "resolved" })}
                              >
                                Resolve
                              </Button>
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
        </div>
      )}

      {/* TAB 4: DEVICES */}
      {tab === "devices" && (
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-0">
            {devicesQuery.isLoading ? (
              <div className="p-8 text-center text-xs text-muted-foreground">Loading bound mobile devices...</div>
            ) : devicesQuery.isError ? (
              <div className="p-4">
                <Alert variant="ghost-danger">
                  <div className="flex items-center justify-between gap-3 w-full">
                    <span className="text-xs">{(devicesQuery.error as any)?.message || "Failed to load registered mobile devices."}</span>
                    <Button type="button" size="xs" variant="outline" onClick={() => devicesQuery.refetch()}>Retry</Button>
                  </div>
                </Alert>
              </div>
            ) : (devicesQuery.data || []).length === 0 ? (
              <div className="p-6">
                <EmptyState
                  illustration="devices"
                  title="No mobile devices bound yet"
                  description="When employees sign in with UID device binding enabled, registered Android & iOS handsets appear here for security governance."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr>
                      <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Employee</th>
                      <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Device / Platform</th>
                      <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Hardware UID</th>
                      <th className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground p-3">Status</th>
                      <th className="bg-muted/50 text-right text-[11px] uppercase tracking-wider text-muted-foreground p-3">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {(devicesQuery.data || []).map((d: any) => (
                      <tr key={d.id} className="hover:bg-muted/40 transition-colors">
                        <td className="p-3 font-medium text-foreground">{d.employeeName}</td>
                        <td className="p-3 text-muted-foreground">
                          {d.deviceName || "Mobile"} ({d.platform} {d.osVersion || ""})
                        </td>
                        <td className="p-3 font-mono text-xs text-muted-foreground">{d.deviceUid}</td>
                        <td className="p-3">
                          <Badge variant={d.status === "active" ? "success" : "destructive"}>{d.status}</Badge>
                        </td>
                        <td className="p-3 text-right">
                          <Button type="button" size="xs" variant="outline" onClick={() => toggleDevice.mutate(d.id)}>
                            {d.status === "active" ? "Revoke" : "Reactivate"}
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
      )}
    </div>
  );
}
