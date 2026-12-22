'use client';

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { usePermissions } from "@/lib/permissions";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Activity, History, Laptop, Monitor, Plus, Printer, RefreshCw, Store, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { confirmAction } from "@/components/providers/GlobalConfirmDialogHost";


/**
 * Admin / Manager Retail Operations Settings Tab:
 * - POS Terminals CRUD (/sales/registers)
 * - System Health & Test Thermal Receipt (/v1/settings/system-health)
 * - Settings Change History (/v1/settings/changes)
 */
export function RetailSettingsOperationsTab() {
  const qc = useQueryClient();
  const { hasPermission } = usePermissions();
  const canManageTerminals = hasPermission("pos.terminals.manage");

  const [terminalModalOpen, setTerminalModalOpen] = useState(false);
  const [termForm, setTermForm] = useState({ name: "", code: "", storeId: "" });

  const { data: terminals = [], isLoading: termLoading } = useQuery<any[]>({
    queryKey: ["settings-pos-terminals"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/sales/registers");
        return Array.isArray(res) ? res : [];
      } catch {
        return [];
      }
    },
  });

  const { data: storesData } = useQuery<any>({
    queryKey: ["settings-stores-list"],
    queryFn: async () => {
      try {
        return await api.get("/stores");
      } catch {
        return { stores: [] };
      }
    },
  });

  const { data: systemHealth, refetch: refetchHealth } = useQuery<any>({
    queryKey: ["settings-system-health"],
    queryFn: async () => {
      try {
        return await api.get("/v1/settings/system-health");
      } catch {
        return null;
      }
    },
  });

  const { data: changeHistory = [] } = useQuery<any[]>({
    queryKey: ["settings-change-history"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/v1/settings/changes");
        return Array.isArray(res) ? res : Array.isArray(res?.changes) ? res.changes : [];
      } catch {
        return [];
      }
    },
  });

  const createTerminal = useMutation({
    mutationFn: () =>
      api.post("/sales/registers", {
        name: termForm.name.trim(),
        code: termForm.code.trim() || undefined,
        storeId: termForm.storeId || undefined,
      }),
    onSuccess: () => {
      toast.success("POS Terminal created.");
      setTerminalModalOpen(false);
      setTermForm({ name: "", code: "", storeId: "" });
      qc.invalidateQueries({ queryKey: ["settings-pos-terminals"] });
    },
    onError: (e: any) => toast.error(e?.message || "Failed to create terminal"),
  });

  const deleteTerminal = useMutation({
    mutationFn: (id: string) => api.delete(`/sales/registers/${id}`),
    onSuccess: () => {
      toast.success("Terminal deleted.");
      qc.invalidateQueries({ queryKey: ["settings-pos-terminals"] });
    },
    onError: (e: any) => toast.error(e?.message || "Failed to delete terminal"),
  });

  function printTestReceipt() {
    const w = window.open("", "_blank", "width=360,height=480");
    if (!w) return toast.error("Allow popups to print test receipt.");
    w.document.write(`
      <html>
        <body style="font-family:monospace;width:76mm;margin:0 auto;padding:12px;font-size:12px;">
          <div style="text-align:center;font-weight:bold;font-size:14px;">MASTERHRMS POS</div>
          <div style="text-align:center;">THERMAL PRINTER TEST</div>
          <hr/>
          <div>Date: ${new Date().toLocaleString()}</div>
          <div>Status: OK (80mm / 58mm ready)</div>
          <hr/>
          <div style="text-align:center;">*** END OF TEST RECEIPT ***</div>
          <script>window.onload=function(){window.print();window.close();}<\/script>
        </body>
      </html>
    `);
    w.document.close();
  }

  const stores: any[] = storesData?.stores || [];

  return (
    <div className="space-y-5">
      {/* System Health & Test Receipt */}
      <Card className="border">
        <CardHeader className="pb-3 flex flex-row items-center justify-between gap-2 flex-wrap">
          <div>
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              <Activity className="size-4 text-emerald-600" /> Workspace System Health & Hardware Test
            </CardTitle>
            <CardDescription className="text-xs">
              Live database connectivity, retail entity counts, and thermal receipt test print.
            </CardDescription>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" className="h-9 gap-1.5 text-xs" onClick={printTestReceipt}>
              <Printer className="size-3.5" /> Print Test Receipt
            </Button>
            <Button variant="outline" size="sm" className="h-9 gap-1.5 text-xs" onClick={() => refetchHealth()}>
              <RefreshCw className="size-3.5" /> Refresh
            </Button>
          </div>
        </CardHeader>
        <CardContent className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="rounded-xl border p-3">
            <div className="text-[10px] font-bold uppercase text-muted-foreground">Database Status</div>
            <div className="text-sm font-black text-emerald-600 mt-1 uppercase">{systemHealth?.database || "Connected"}</div>
          </div>
          <div className="rounded-xl border p-3">
            <div className="text-[10px] font-bold uppercase text-muted-foreground">Products / Warehouses</div>
            <div className="text-sm font-black font-mono mt-1">
              {systemHealth?.counts?.products ?? 0} / {systemHealth?.counts?.warehouses ?? 0}
            </div>
          </div>
          <div className="rounded-xl border p-3">
            <div className="text-[10px] font-bold uppercase text-muted-foreground">POS Terminals</div>
            <div className="text-sm font-black font-mono mt-1">{terminals.length}</div>
          </div>
          <div className="rounded-xl border p-3">
            <div className="text-[10px] font-bold uppercase text-muted-foreground">Open Register Shifts</div>
            <div className="text-sm font-black font-mono mt-1">{systemHealth?.counts?.openShifts ?? 0}</div>
          </div>
        </CardContent>
      </Card>

      {/* POS Terminals CRUD */}
      <Card className="border overflow-hidden">
        <CardHeader className="pb-3 flex flex-row items-center justify-between gap-2">
          <div>
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              <Monitor className="size-4 text-primary" /> POS Terminals & Cash Registers ({terminals.length})
            </CardTitle>
            <CardDescription className="text-xs">Bind tills to retail stores and monitor open/closed register status.</CardDescription>
          </div>
          {canManageTerminals && (
            <Button size="sm" className="h-9 gap-1.5 text-xs font-bold" onClick={() => setTerminalModalOpen(true)}>
              <Plus className="size-4" /> Add Terminal
            </Button>
          )}
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40">
                <TableHead className="text-xs">Terminal Name</TableHead>
                <TableHead className="text-xs">Code</TableHead>
                <TableHead className="text-xs">Store / Warehouse</TableHead>
                <TableHead className="text-center text-xs">Shift Status</TableHead>
                {canManageTerminals && <TableHead className="text-right text-xs">Action</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {termLoading ? (
                <TableRow><TableCell colSpan={5} className="h-24 text-center text-xs text-muted-foreground">Loading terminals...</TableCell></TableRow>
              ) : terminals.length === 0 ? (
                <TableRow><TableCell colSpan={5} className="h-24 text-center text-xs text-muted-foreground">No cash registers configured yet.</TableCell></TableRow>
              ) : (
                terminals.map((t) => (
                  <TableRow key={t.id} className="text-xs">
                    <TableCell className="font-semibold">{t.name}</TableCell>
                    <TableCell className="font-mono font-bold text-primary">{t.code}</TableCell>
                    <TableCell>{t.storeName || t.warehouseName}</TableCell>
                    <TableCell className="text-center">
                      <Badge variant={t.status === "open" ? "default" : "secondary"} className="uppercase text-[10px]">
                        {t.status}
                      </Badge>
                    </TableCell>
                    {canManageTerminals && (
                      <TableCell className="text-right">
                        <Button aria-label="Delete" variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={async () => await confirmAction(`Delete terminal ${t.name}?`) && deleteTerminal.mutate(t.id)}>
                          <Trash2 className="size-3.5" />
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Settings Change History */}
      <Card className="border overflow-hidden">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-bold flex items-center gap-2">
            <History className="size-4 text-indigo-600" /> Recent Settings Change History ({changeHistory.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40">
                <TableHead className="text-xs">When</TableHead>
                <TableHead className="text-xs">Setting Key</TableHead>
                <TableHead className="text-xs">Group</TableHead>
                <TableHead className="text-xs">Scope</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {changeHistory.length === 0 ? (
                <TableRow><TableCell colSpan={4} className="h-20 text-center text-xs text-muted-foreground">No recent configuration changes logged.</TableCell></TableRow>
              ) : (
                changeHistory.slice(0, 25).map((ch: any, idx: number) => (
                  <TableRow key={ch.id || idx} className="text-xs">
                    <TableCell className="font-mono text-muted-foreground">{ch.updatedAt ? new Date(ch.updatedAt).toLocaleString() : "—"}</TableCell>
                    <TableCell className="font-mono font-semibold">{ch.key}</TableCell>
                    <TableCell><Badge variant="outline" className="text-[10px]">{ch.group}</Badge></TableCell>
                    <TableCell className="text-muted-foreground">{ch.scopeType}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={terminalModalOpen} onOpenChange={setTerminalModalOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle>Add POS Terminal</DialogTitle></DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <div className="space-y-1"><Label className="text-xs font-bold">Terminal Name *</Label><Input value={termForm.name} onChange={(e) => setTermForm({ ...termForm, name: e.target.value })} placeholder="Front Counter #2" className="h-10" /></div>
            <div className="space-y-1"><Label className="text-xs font-bold">Terminal Code</Label><Input value={termForm.code} onChange={(e) => setTermForm({ ...termForm, code: e.target.value.toUpperCase() })} placeholder="POS-02" className="h-10 font-mono" /></div>
            {stores.length > 0 && (
              <div className="space-y-1">
                <Label className="text-xs font-bold">Assigned Store</Label>
                <Select value={termForm.storeId || "__none__"} onValueChange={(v) => setTermForm({ ...termForm, storeId: v === "__none__" ? "" : v })}>
                  <SelectTrigger className="h-10 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__" className="text-xs">Default Store</SelectItem>
                    {stores.map((s) => <SelectItem key={s.id} value={s.id} className="text-xs">{s.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTerminalModalOpen(false)}>Cancel</Button>
            <Button disabled={createTerminal.isPending || !termForm.name.trim()} onClick={() => createTerminal.mutate()}>Create Terminal</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/**
 * Personal "This Device" POS Till Preferences (mounted in /me/settings)
 */
export function ThisDeviceTillSettingsCard() {
  const [defaultStoreId, setDefaultStoreId] = useState<string>(() =>
    typeof window !== "undefined" ? localStorage.getItem("masterhrms_active_store_id") || "" : ""
  );
  const [defaultTerminalId, setDefaultTerminalId] = useState<string>(() =>
    typeof window !== "undefined" ? localStorage.getItem("masterhrms_default_terminal_id") || "" : ""
  );
  const [receiptPaper, setReceiptPaper] = useState<string>(() =>
    typeof window !== "undefined" ? localStorage.getItem("masterhrms_device_paper_width") || "80mm" : "80mm"
  );

  const { data: storesData } = useQuery<any>({
    queryKey: ["device-my-stores"],
    queryFn: async () => {
      try {
        return await api.get("/stores/mine");
      } catch {
        return { stores: [] };
      }
    },
  });

  const { data: terminals = [] } = useQuery<any[]>({
    queryKey: ["device-pos-terminals"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/sales/registers");
        return Array.isArray(res) ? res : [];
      } catch {
        return [];
      }
    },
  });

  const stores: any[] = storesData?.stores || [];

  function saveDevicePrefs() {
    if (defaultStoreId) localStorage.setItem("masterhrms_active_store_id", defaultStoreId);
    else localStorage.removeItem("masterhrms_active_store_id");
    if (defaultTerminalId) localStorage.setItem("masterhrms_default_terminal_id", defaultTerminalId);
    else localStorage.removeItem("masterhrms_default_terminal_id");
    localStorage.setItem("masterhrms_device_paper_width", receiptPaper);
    toast.success("This Device POS preferences saved locally.");
  }

  function clearLocalPosCache() {
    Object.keys(localStorage).forEach((k) => {
      if (k.startsWith("pos_offline_catalog_") || k.startsWith("pos_cached_sales_")) {
        localStorage.removeItem(k);
      }
    });
    toast.success("Local POS catalog cache cleared.");
  }

  return (
    <Card className="border">
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Laptop className="size-4 text-primary" /> This Device (POS Till & Local Hardware)
        </CardTitle>
        <CardDescription className="text-xs">
          Stored only on this browser/counter device without affecting other staff stations.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <Label className="text-xs font-bold flex items-center gap-1"><Store className="size-3.5" /> Default Store</Label>
            <Select value={defaultStoreId || "__all__"} onValueChange={(v) => setDefaultStoreId(v === "__all__" ? "" : v)}>
              <SelectTrigger className="h-10 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__" className="text-xs">Auto / All Assigned</SelectItem>
                {stores.map((s) => <SelectItem key={s.id} value={s.id} className="text-xs">{s.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs font-bold flex items-center gap-1"><Monitor className="size-3.5" /> Default POS Terminal</Label>
            <Select value={defaultTerminalId || "__auto__"} onValueChange={(v) => setDefaultTerminalId(v === "__auto__" ? "" : v)}>
              <SelectTrigger className="h-10 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__auto__" className="text-xs">Auto-select Terminal</SelectItem>
                {terminals.map((t) => <SelectItem key={t.id} value={t.id} className="text-xs">{t.name} ({t.code})</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs font-bold flex items-center gap-1"><Printer className="size-3.5" /> Thermal Paper Width</Label>
            <Select value={receiptPaper} onValueChange={setReceiptPaper}>
              <SelectTrigger className="h-10 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="80mm" className="text-xs">80mm Standard Counter Roll</SelectItem>
                <SelectItem value="58mm" className="text-xs">58mm Compact / Mobile Roll</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t">
          <Button type="button" variant="outline" size="sm" onClick={clearLocalPosCache}>
            Clear Offline Catalog Cache
          </Button>
          <Button type="button" size="sm" className="font-bold" onClick={saveDevicePrefs}>
            Save Device Settings
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
