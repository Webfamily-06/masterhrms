"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  Fingerprint,
  Wifi,
  WifiOff,
  Server,
  Plus,
  RefreshCw,
  Search,
  Pencil,
  Trash2,
  Power,
  AlertTriangle,
  Loader2,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EmptyState } from "@/components/system-states/empty-state";

export default function HrAttendanceDevicesPage() {
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDevice, setEditingDevice] = useState<any | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [deviceForm, setDeviceForm] = useState({
    deviceName: "",
    deviceModel: "ZKTeco MB20",
    deviceType: "hybrid",
    ipAddress: "192.168.1.100",
    port: 4370,
    serialNumber: "",
    location: "Main Entrance",
    status: "online",
  });

  const resetForm = () =>
    setDeviceForm({
      deviceName: "",
      deviceModel: "ZKTeco MB20",
      deviceType: "hybrid",
      ipAddress: "192.168.1.100",
      port: 4370,
      serialNumber: "",
      location: "Main Entrance",
      status: "online",
    });

  const openAddModal = () => {
    setEditingDevice(null);
    resetForm();
    setModalOpen(true);
  };

  const openEditModal = (d: any) => {
    setEditingDevice(d);
    setDeviceForm({
      deviceName: d.deviceName || "",
      deviceModel: d.deviceModel || "ZKTeco MB20",
      deviceType: d.deviceType || "hybrid",
      ipAddress: d.ipAddress || "",
      port: Number(d.port) || 4370,
      serialNumber: d.serialNumber || "",
      location: d.location || "Main Entrance",
      status: d.status || "online",
    });
    setModalOpen(true);
  };

  const { data: devices = [], isLoading, refetch } = useQuery({
    queryKey: ["hr-biometric-devices"],
    queryFn: async () => {
      const res = await api.get("/api/v1/hr/attendance/devices");
      return (res as any)?.data ?? res;
    },
  });

  const createMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res = await api.post("/api/v1/hr/attendance/devices", payload);
      return (res as any)?.data ?? res;
    },
    onSuccess: () => {
      toast.success("Biometric device registered successfully");
      queryClient.invalidateQueries({ queryKey: ["hr-biometric-devices"] });
      setModalOpen(false);
      resetForm();
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.error || err?.message || "Failed to register device"),
  });

  // M-P2-13: Edit / Enable / Disable device via PUT /api/biometric/devices/:id
  const updateMutation = useMutation({
    mutationFn: async ({
      id,
      payload,
    }: {
      id: string;
      payload: Record<string, any>;
      successMessage?: string;
    }) => {
      const res = await api.put(`/api/biometric/devices/${id}`, payload);
      return (res as any)?.data ?? res;
    },
    onSuccess: (_, vars) => {
      toast.success(vars.successMessage || "Biometric terminal updated");
      queryClient.invalidateQueries({ queryKey: ["hr-biometric-devices"] });
      if (editingDevice) {
        setModalOpen(false);
        setEditingDevice(null);
        resetForm();
      }
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.error || err?.message || "Failed to update device"),
  });

  // M-P2-13: Delete device via DELETE /api/biometric/devices/:id
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await api.delete(`/api/biometric/devices/${id}`);
      return (res as any)?.data ?? res;
    },
    onSuccess: () => {
      toast.success("Biometric terminal deleted");
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ["hr-biometric-devices"] });
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.error || err?.message || "Failed to delete device"),
  });

  const syncMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await api.post(`/api/v1/hr/attendance/devices/${id}/sync`, {});
      return (res as any)?.data ?? res;
    },
    onSuccess: () => {
      toast.success("Device sync triggered successfully");
      queryClient.invalidateQueries({ queryKey: ["hr-biometric-devices"] });
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.error || err?.message || "Device sync failed"),
  });

  const onlineCount = devices.filter((d: any) => d.status === "online").length;
  const offlineCount = devices.filter((d: any) => d.status !== "online").length;
  const totalPunches = devices.reduce((acc: number, d: any) => acc + (d.totalPunchLogs || 0), 0);

  const filtered = devices.filter((d: any) => {
    if (searchTerm) {
      const name = (d.deviceName || "").toLowerCase();
      const loc = (d.location || "").toLowerCase();
      const sn = (d.serialNumber || "").toLowerCase();
      const s = searchTerm.toLowerCase();
      if (!name.includes(s) && !loc.includes(s) && !sn.includes(s)) return false;
    }
    return true;
  });

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Biometric Devices & Hardware"
        description="Monitor physical biometric attendance terminals, network health, and sync logs."
      >
        <div className="flex items-center gap-2">
          <Button size="sm" onClick={openAddModal}>
            <Plus className="w-4 h-4 mr-2" />
            Add Terminal
          </Button>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isLoading}>
            <RefreshCw className={`w-4 h-4 mr-2 ${isLoading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </PageHeader>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <StatCard label="Registered Devices" value={devices.length} icon={<Server className="w-5 h-5 text-blue-500" />} />
        <StatCard
          label="Online Terminals"
          value={onlineCount}
          icon={<Wifi className="w-5 h-5 text-emerald-500" />}
          className="border-emerald-200 bg-emerald-50/20"
        />
        <StatCard
          label="Offline / Disabled"
          value={offlineCount}
          icon={<WifiOff className="w-5 h-5 text-rose-500" />}
          className="border-rose-200 bg-rose-50/20"
        />
        <StatCard
          label="Total Logged Punches"
          value={totalPunches}
          icon={<Fingerprint className="w-5 h-5 text-purple-500" />}
        />
      </div>

      <Card>
        <CardHeader className="pb-3 border-b">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <CardTitle className="text-base font-semibold">Terminal Network Registry</CardTitle>
            <div className="relative">
              <Search className="w-4 h-4 absolute left-2.5 top-2.5 text-muted-foreground" />
              <Input
                placeholder="Search device name, location, serial..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-8 h-9 w-64 text-sm"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-xs font-medium text-muted-foreground border-b">
                <tr>
                  <th className="py-3 px-4 text-left">Device</th>
                  <th className="py-3 px-4 text-left">Type / Model</th>
                  <th className="py-3 px-4 text-left">Location</th>
                  <th className="py-3 px-4 text-left">IP &amp; Port</th>
                  <th className="py-3 px-4 text-left">Serial No.</th>
                  <th className="py-3 px-4 text-left">Status</th>
                  <th className="py-3 px-4 text-left">Last Sync</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-muted-foreground">
                      <EmptyState
                        compact
                        title="No biometric devices found"
                        description=""
                        className="my-0 border-0 rounded-none bg-transparent"
                      />
                    </td>
                  </tr>
                ) : (
                  filtered.map((d: any) => {
                    const isDisabled = String(d.status || "").toLowerCase() === "disabled";
                    return (
                      <tr key={d.id} className="hover:bg-muted/30">
                        <td className="py-3 px-4 font-medium">{d.deviceName}</td>
                        <td className="py-3 px-4">
                          <div>{d.deviceModel}</div>
                          <div className="text-xs text-muted-foreground capitalize">{d.deviceType}</div>
                        </td>
                        <td className="py-3 px-4 text-xs">{d.location}</td>
                        <td className="py-3 px-4 tabular-nums text-xs">
                          {d.ipAddress || "Cloud Push"}
                          {d.ipAddress ? `:${d.port}` : ""}
                        </td>
                        <td className="py-3 px-4 tabular-nums text-xs text-muted-foreground">{d.serialNumber}</td>
                        <td className="py-3 px-4">
                          <Badge
                            variant={
                              d.status === "online"
                                ? "default"
                                : isDisabled
                                ? "secondary"
                                : "destructive"
                            }
                            className="capitalize text-xs"
                          >
                            {d.status || "offline"}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 text-xs text-muted-foreground">
                          {d.lastSyncAt ? new Date(d.lastSyncAt).toLocaleString() : "Never"}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs px-2"
                              onClick={() => syncMutation.mutate(d.id)}
                              disabled={syncMutation.isPending || isDisabled}
                              title="Sync punch logs"
                            >
                              <RefreshCw className={`w-3.5 h-3.5 mr-1 ${syncMutation.isPending ? "animate-spin" : ""}`} />
                              Sync
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs px-2"
                              onClick={() => openEditModal(d)}
                              title="Edit terminal configuration"
                            >
                              <Pencil className="w-3.5 h-3.5 mr-1" />
                              Edit
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className={`h-7 text-xs px-2 ${
                                isDisabled
                                  ? "text-emerald-600 border-emerald-200 hover:bg-emerald-50"
                                  : "text-amber-600 border-amber-200 hover:bg-amber-50"
                              }`}
                              disabled={updateMutation.isPending}
                              onClick={() => {
                                const nextStatus = isDisabled ? "online" : "disabled";
                                updateMutation.mutate({
                                  id: d.id,
                                  payload: {
                                    deviceName: d.deviceName,
                                    deviceModel: d.deviceModel,
                                    deviceType: d.deviceType,
                                    ipAddress: d.ipAddress || undefined,
                                    port: Number(d.port) || 4370,
                                    location: d.location,
                                    status: nextStatus,
                                  },
                                  successMessage:
                                    nextStatus === "disabled"
                                      ? `${d.deviceName} disabled`
                                      : `${d.deviceName} enabled`,
                                });
                              }}
                              title={isDisabled ? "Enable terminal" : "Disable terminal"}
                            >
                              <Power className="w-3.5 h-3.5 mr-1" />
                              {isDisabled ? "Enable" : "Disable"}
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 w-7 p-0 text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive"
                              onClick={() => setDeleteTarget(d)}
                              aria-label={`Delete ${d.deviceName}`}
                              title="Delete terminal"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Modal: Add / Edit Terminal (M-P2-13) */}
      <Dialog
        open={modalOpen}
        onOpenChange={(open) => {
          setModalOpen(open);
          if (!open) {
            setEditingDevice(null);
            resetForm();
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingDevice ? "Edit Biometric Terminal" : "Register Biometric Terminal"}
            </DialogTitle>
            <DialogDescription>
              {editingDevice
                ? "Update device network configuration, type, location, or operational status."
                : "Connect a physical biometric attendance terminal to your workspace."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label className="text-xs font-semibold">Device Name *</label>
              <Input
                placeholder="e.g. Ground Floor Turnstile"
                value={deviceForm.deviceName}
                onChange={(e) => setDeviceForm({ ...deviceForm, deviceName: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold">Model</label>
                <Input
                  value={deviceForm.deviceModel}
                  onChange={(e) => setDeviceForm({ ...deviceForm, deviceModel: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Device Type</label>
                <Select
                  value={deviceForm.deviceType}
                  onValueChange={(val) => setDeviceForm({ ...deviceForm, deviceType: val })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="hybrid">Hybrid (Face + Finger)</SelectItem>
                    <SelectItem value="face">Face Recognition</SelectItem>
                    <SelectItem value="fingerprint">Fingerprint</SelectItem>
                    <SelectItem value="rfid">RFID / Card Reader</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold">Serial Number</label>
                <Input
                  placeholder="e.g. SN-883921"
                  value={deviceForm.serialNumber}
                  onChange={(e) => setDeviceForm({ ...deviceForm, serialNumber: e.target.value })}
                />
              </div>
              {editingDevice && (
                <div>
                  <label className="text-xs font-semibold">Status</label>
                  <Select
                    value={deviceForm.status}
                    onValueChange={(val) => setDeviceForm({ ...deviceForm, status: val })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="online">Online</SelectItem>
                      <SelectItem value="offline">Offline</SelectItem>
                      <SelectItem value="disabled">Disabled</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold">IP Address</label>
                <Input
                  placeholder="192.168.1.100"
                  value={deviceForm.ipAddress}
                  onChange={(e) => setDeviceForm({ ...deviceForm, ipAddress: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Port</label>
                <Input
                  type="number"
                  value={deviceForm.port}
                  onChange={(e) => setDeviceForm({ ...deviceForm, port: Number(e.target.value) })}
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold">Physical Location</label>
              <Input
                placeholder="e.g. Server Room Entrance"
                value={deviceForm.location}
                onChange={(e) => setDeviceForm({ ...deviceForm, location: e.target.value })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                if (editingDevice) {
                  updateMutation.mutate({
                    id: editingDevice.id,
                    payload: {
                      deviceName: deviceForm.deviceName,
                      deviceModel: deviceForm.deviceModel,
                      deviceType: deviceForm.deviceType,
                      ipAddress: deviceForm.ipAddress || undefined,
                      port: Number(deviceForm.port) || 4370,
                      serialNumber: deviceForm.serialNumber || undefined,
                      location: deviceForm.location,
                      status: deviceForm.status,
                    },
                    successMessage: "Biometric terminal updated",
                  });
                } else {
                  createMutation.mutate(deviceForm);
                }
              }}
              disabled={!deviceForm.deviceName || createMutation.isPending || updateMutation.isPending}
            >
              {createMutation.isPending || updateMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> Saving...
                </>
              ) : editingDevice ? (
                "Save Changes"
              ) : (
                "Register Terminal"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal: Delete Terminal Confirmation (M-P2-13) */}
      <Dialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent variant="modal" className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="w-5 h-5" />
              Delete Biometric Terminal
            </DialogTitle>
            <DialogDescription>
              Are you sure you want to permanently remove{" "}
              <span className="font-semibold text-foreground">{deleteTarget?.deviceName}</span>
              {deleteTarget?.serialNumber ? ` (${deleteTarget.serialNumber})` : ""}?
            </DialogDescription>
          </DialogHeader>
          <p className="text-xs text-muted-foreground">
            Existing attendance logs already synced from this device will remain intact, but the terminal will stop pushing future punches.
          </p>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteTarget(null)}
              disabled={deleteMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
              disabled={deleteMutation.isPending}
            >
              {deleteMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> Deleting...
                </>
              ) : (
                <>
                  <Trash2 className="w-4 h-4 mr-1.5" /> Delete Terminal
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
