'use client';

import { useState, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { usePermissions } from "@/lib/permissions";
import { BreadcrumbNav } from "@/components/ui/breadcrumb-nav";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/system-states/empty-state";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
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
import {
  Warehouse as WarehouseIcon,
  Plus,
  Search,
  MapPin,
  Trash2,
  Edit2,
  Printer,
  Building,
  Store,
  Save,
} from "lucide-react";
import { toast } from "sonner";
import { confirmAction } from "@/components/providers/GlobalConfirmDialogHost";


export default function WarehousePage() {
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { hasPermission } = usePermissions();

  const initialTab = searchParams?.get("tab") === "stores" ? "stores" : "warehouses";
  const [activeTab, setActiveTab] = useState(initialTab);
  const [search, setSearch] = useState("");

  // Warehouse dialog state
  const [selectedWarehouse, setSelectedWarehouse] = useState<any | null>(null);
  const [isWarehouseDialogOpen, setIsWarehouseDialogOpen] = useState(false);
  const [whForm, setWhForm] = useState({ name: "", location: "", city: "", phone: "", email: "" });

  // Store dialog state
  const [selectedStore, setSelectedStore] = useState<any | null>(null);
  const [isStoreDialogOpen, setIsStoreDialogOpen] = useState(false);
  const [storeForm, setStoreForm] = useState({
    name: "",
    code: "",
    warehouseId: "",
    phone: "",
    email: "",
    address: "",
    city: "",
  });

  const canManageWarehouses = hasPermission("inventory.warehouses.create") || hasPermission("inventory.warehouses.edit");

  // 1. Warehouses query
  const { data: warehouses = [], isLoading: whLoading } = useQuery<any[]>({
    queryKey: ["warehouses-list"],
    queryFn: async () => {
      const res: any = await api.get("/products/warehouses");
      return Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : res?.warehouses || [];
    },
  });

  // 2. Retail Stores query
  const { data: storesPayload, isLoading: storesLoading } = useQuery<any>({
    queryKey: ["retail-stores-list"],
    queryFn: async () => {
      try {
        return await api.get("/stores");
      } catch {
        return { stores: [], storeMode: "multi", defaultStoreId: null, canSaveGlobalSetup: false };
      }
    },
  });

  const stores: any[] = storesPayload?.stores || [];
  const [storeModeDraft, setStoreModeDraft] = useState<string>("");
  const [defaultStoreDraft, setDefaultStoreDraft] = useState<string>("");
  const effectiveStoreMode = storeModeDraft || storesPayload?.storeMode || "multi";
  const effectiveDefaultStore = defaultStoreDraft || storesPayload?.defaultStoreId || "";

  // Warehouse CRUD mutations
  const saveWhMutation = useMutation({
    mutationFn: async () =>
      selectedWarehouse
        ? api.put(`/products/warehouses/${selectedWarehouse.id}`, whForm)
        : api.post("/products/warehouses", whForm),
    onSuccess: () => {
      toast.success(selectedWarehouse ? "Warehouse updated." : "Warehouse created.");
      queryClient.invalidateQueries({ queryKey: ["warehouses-list"] });
      setIsWarehouseDialogOpen(false);
      setSelectedWarehouse(null);
      setWhForm({ name: "", location: "", city: "", phone: "", email: "" });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to save warehouse"),
  });

  const deleteWhMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/products/warehouses/${id}`),
    onSuccess: () => {
      toast.success("Warehouse deleted.");
      queryClient.invalidateQueries({ queryKey: ["warehouses-list"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to delete warehouse"),
  });

  // Store CRUD mutations
  const saveStoreMutation = useMutation({
    mutationFn: async () =>
      selectedStore
        ? api.put(`/stores/${selectedStore.id}`, storeForm)
        : api.post("/stores", storeForm),
    onSuccess: () => {
      toast.success(selectedStore ? "Store updated." : "Retail store created.");
      queryClient.invalidateQueries({ queryKey: ["retail-stores-list"] });
      queryClient.invalidateQueries({ queryKey: ["pos-my-stores"] });
      setIsStoreDialogOpen(false);
      setSelectedStore(null);
      setStoreForm({ name: "", code: "", warehouseId: "", phone: "", email: "", address: "", city: "" });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to save store"),
  });

  const deleteStoreMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/stores/${id}`),
    onSuccess: () => {
      toast.success("Store removed.");
      queryClient.invalidateQueries({ queryKey: ["retail-stores-list"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to delete store"),
  });

  const saveGlobalSetupMutation = useMutation({
    mutationFn: async () =>
      api.put("/stores/setup", {
        storeMode: effectiveStoreMode,
        defaultStoreId: effectiveDefaultStore || undefined,
      }),
    onSuccess: () => {
      toast.success("Global store setup saved.");
      queryClient.invalidateQueries({ queryKey: ["retail-stores-list"] });
    },
    onError: (err: any) => toast.error(err?.message || "Only Workspace Admins can change global store setup"),
  });

  const filteredWarehouses = useMemo(() => {
    const q = search.toLowerCase();
    return warehouses.filter(
      (w) =>
        w.name?.toLowerCase().includes(q) ||
        w.city?.toLowerCase().includes(q) ||
        w.location?.toLowerCase().includes(q)
    );
  }, [warehouses, search]);

  const filteredStores = useMemo(() => {
    const q = search.toLowerCase();
    return stores.filter(
      (s) =>
        s.name?.toLowerCase().includes(q) ||
        s.code?.toLowerCase().includes(q) ||
        s.city?.toLowerCase().includes(q)
    );
  }, [stores, search]);

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <BreadcrumbNav className="mb-1" />

      <PageHeader
        title="Stores & Warehouses"
        description="Manage retail storefronts, linked fulfillment warehouses, and single/multi-store operating mode."
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => window.print()} className="h-9 gap-1.5 text-xs">
              <Printer className="size-4" /> Print
            </Button>
            {canManageWarehouses && activeTab === "stores" && (
              <Button
                size="sm"
                className="h-9 gap-1.5 bg-primary text-primary-foreground text-xs font-bold"
                onClick={() => {
                  setSelectedStore(null);
                  setStoreForm({ name: "", code: "", warehouseId: warehouses[0]?.id || "", phone: "", email: "", address: "", city: "" });
                  setIsStoreDialogOpen(true);
                }}
              >
                <Plus className="size-4" /> Add Store
              </Button>
            )}
            {canManageWarehouses && activeTab === "warehouses" && (
              <Button
                size="sm"
                className="h-9 gap-1.5 bg-primary text-primary-foreground text-xs font-bold"
                onClick={() => {
                  setSelectedWarehouse(null);
                  setWhForm({ name: "", location: "", city: "", phone: "", email: "" });
                  setIsWarehouseDialogOpen(true);
                }}
              >
                <Plus className="size-4" /> Add Warehouse
              </Button>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border-border">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground font-medium uppercase">Retail Stores</p>
              <h3 className="text-2xl font-bold mt-1">{stores.length}</h3>
            </div>
            <Store className="size-6 text-primary" />
          </CardContent>
        </Card>
        <Card className="border-border">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground font-medium uppercase">Warehouses</p>
              <h3 className="text-2xl font-bold mt-1">{warehouses.length}</h3>
            </div>
            <WarehouseIcon className="size-6 text-emerald-600" />
          </CardContent>
        </Card>
        <Card className="border-border">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground font-medium uppercase">Operating Mode</p>
              <h3 className="text-lg font-bold mt-1 uppercase">{effectiveStoreMode === "single" ? "Single Store" : "Multi-Store"}</h3>
            </div>
            <Building className="size-6 text-indigo-600" />
          </CardContent>
        </Card>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="h-10">
          <TabsTrigger value="stores" className="gap-1.5 text-xs font-bold">
            <Store className="size-3.5" /> Retail Stores ({stores.length})
          </TabsTrigger>
          <TabsTrigger value="warehouses" className="gap-1.5 text-xs font-bold">
            <WarehouseIcon className="size-3.5" /> Warehouses ({warehouses.length})
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: RETAIL STORES */}
        <TabsContent value="stores" className="space-y-4 mt-4">
          {/* Admin-Only Store Operating Mode Setup */}
          {storesPayload?.canSaveGlobalSetup && (
            <Card className="p-4 border bg-muted/20">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="flex flex-wrap items-end gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs font-bold">Store Mode</Label>
                    <Select value={effectiveStoreMode} onValueChange={setStoreModeDraft}>
                      <SelectTrigger className="w-44 h-10 text-xs bg-background"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="single" className="text-xs">Single Store</SelectItem>
                        <SelectItem value="multi" className="text-xs">Multi-Store Chain</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  {stores.length > 0 && (
                    <div className="space-y-1">
                      <Label className="text-xs font-bold">Default Store</Label>
                      <Select value={effectiveDefaultStore} onValueChange={setDefaultStoreDraft}>
                        <SelectTrigger className="w-52 h-10 text-xs bg-background"><SelectValue placeholder="Choose default store" /></SelectTrigger>
                        <SelectContent>
                          {stores.map((s) => (
                            <SelectItem key={s.id} value={s.id} className="text-xs">{s.name} ({s.code})</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                </div>
                <Button size="sm" className="h-10 gap-1.5 font-bold text-xs" disabled={saveGlobalSetupMutation.isPending} onClick={() => saveGlobalSetupMutation.mutate()}>
                  <Save className="size-4" /> Save Setup
                </Button>
              </div>
            </Card>
          )}

          <Card className="border overflow-hidden">
            <div className="p-4 border-b">
              <div className="relative max-w-sm">
                <Search className="size-4 absolute left-3 top-3 text-muted-foreground" />
                <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search store name, code, city..." className="pl-9 h-10 text-xs" />
              </div>
            </div>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40">
                    <TableHead>Store</TableHead>
                    <TableHead>Code</TableHead>
                    <TableHead>Linked Warehouse</TableHead>
                    <TableHead>Contact</TableHead>
                    <TableHead className="text-center">Staff / Terminals</TableHead>
                    <TableHead className="text-center">Status</TableHead>
                    {canManageWarehouses && <TableHead className="text-right">Actions</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {storesLoading ? (
                    <TableRow><TableCell colSpan={7} className="h-28 text-center text-muted-foreground">Loading stores...</TableCell></TableRow>
                  ) : filteredStores.length === 0 ? (
                    <TableRow><TableCell colSpan={7} className="h-28 text-center"><EmptyState compact title="No retail stores created yet." description="Create your first store to enable store-level POS scoping." /></TableCell></TableRow>
                  ) : (
                    filteredStores.map((st) => (
                      <TableRow key={st.id}>
                        <TableCell>
                          <div className="font-semibold text-xs">{st.name}</div>
                          <div className="text-[11px] text-muted-foreground">{[st.address, st.city].filter(Boolean).join(", ") || "—"}</div>
                        </TableCell>
                        <TableCell className="font-mono font-bold text-xs">{st.code}</TableCell>
                        <TableCell className="text-xs">{st.warehouse?.name || "Unlinked"}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">{st.phone || st.email || "—"}</TableCell>
                        <TableCell className="text-center font-mono text-xs">
                          {st._count?.userAccesses || 0} / {st._count?.registerLinks || 0}
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge variant={st.isDefault ? "default" : "secondary"} className="text-[10px]">
                            {st.isDefault ? "Default" : st.isActive ? "Active" : "Inactive"}
                          </Badge>
                        </TableCell>
                        {canManageWarehouses && (
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-1">
                              <Button aria-label="Edit"
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                onClick={() => {
                                  setSelectedStore(st);
                                  setStoreForm({
                                    name: st.name || "",
                                    code: st.code || "",
                                    warehouseId: st.warehouseId || "",
                                    phone: st.phone || "",
                                    email: st.email || "",
                                    address: st.address || "",
                                    city: st.city || "",
                                  });
                                  setIsStoreDialogOpen(true);
                                }}
                              >
                                <Edit2 className="size-3.5" />
                              </Button>
                              {storesPayload?.canSaveGlobalSetup && (
                                <Button aria-label="Delete"
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-destructive"
                                  onClick={async () => await confirmAction(`Delete store ${st.name}?`) && deleteStoreMutation.mutate(st.id)}
                                >
                                  <Trash2 className="size-3.5" />
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        )}
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </Card>
        </TabsContent>

        {/* TAB 2: WAREHOUSES */}
        <TabsContent value="warehouses" className="mt-4">
          <Card className="border overflow-hidden">
            <div className="p-4 border-b">
              <div className="relative max-w-sm">
                <Search className="size-4 absolute left-3 top-3 text-muted-foreground" />
                <Input placeholder="Search warehouses..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9 h-10 text-xs" />
              </div>
            </div>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40">
                    <TableHead>Warehouse</TableHead>
                    <TableHead>Location</TableHead>
                    <TableHead>Contact Phone</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead className="text-center">Type</TableHead>
                    {canManageWarehouses && <TableHead className="text-right">Actions</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {whLoading ? (
                    <TableRow><TableCell colSpan={6} className="h-28 text-center text-muted-foreground">Loading warehouses...</TableCell></TableRow>
                  ) : filteredWarehouses.length === 0 ? (
                    <TableRow><TableCell colSpan={6} className="h-28 text-center"><EmptyState compact title="No warehouses configured." description="" /></TableCell></TableRow>
                  ) : (
                    filteredWarehouses.map((w) => (
                      <TableRow key={w.id}>
                        <TableCell className="font-semibold text-xs">{w.name}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="size-3" /> {[w.location, w.city].filter(Boolean).join(", ") || "Central"}
                          </span>
                        </TableCell>
                        <TableCell className="text-xs">{w.phone || "—"}</TableCell>
                        <TableCell className="text-xs">{w.email || "—"}</TableCell>
                        <TableCell className="text-center">
                          <Badge variant={w.isDefault ? "default" : "secondary"} className="text-[10px]">
                            {w.isDefault ? "Primary Hub" : "Branch"}
                          </Badge>
                        </TableCell>
                        {canManageWarehouses && (
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-1">
                              <Button aria-label="Edit"
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                onClick={() => {
                                  setSelectedWarehouse(w);
                                  setWhForm({ name: w.name || "", location: w.location || "", city: w.city || "", phone: w.phone || "", email: w.email || "" });
                                  setIsWarehouseDialogOpen(true);
                                }}
                              >
                                <Edit2 className="size-3.5" />
                              </Button>
                              <Button aria-label="Delete"
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-destructive"
                                onClick={async () => await confirmAction(`Delete warehouse ${w.name}?`) && deleteWhMutation.mutate(w.id)}
                              >
                                <Trash2 className="size-3.5" />
                              </Button>
                            </div>
                          </TableCell>
                        )}
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </Card>
        </TabsContent>
      </Tabs>

      {/* STORE MODAL */}
      <Dialog open={isStoreDialogOpen} onOpenChange={setIsStoreDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{selectedStore ? "Edit Retail Store" : "Add Retail Store"}</DialogTitle>
            <DialogDescription className="text-xs">Link each store to an inventory warehouse for POS stock tracking.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label className="text-xs font-bold">Store Name *</Label>
                <Input value={storeForm.name} onChange={(e) => setStoreForm({ ...storeForm, name: e.target.value })} placeholder="Downtown Flagship" className="h-10" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold">Store Code</Label>
                <Input value={storeForm.code} onChange={(e) => setStoreForm({ ...storeForm, code: e.target.value.toUpperCase() })} placeholder="STR-01" className="h-10 font-mono" />
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold">Fulfillment Warehouse</Label>
              <Select value={storeForm.warehouseId || "__auto__"} onValueChange={(v) => setStoreForm({ ...storeForm, warehouseId: v === "__auto__" ? "" : v })}>
                <SelectTrigger className="h-10 text-xs"><SelectValue placeholder="Auto-create or pick warehouse" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__auto__" className="text-xs">Auto-link / Default Warehouse</SelectItem>
                  {warehouses.map((w) => (
                    <SelectItem key={w.id} value={w.id} className="text-xs">{w.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label className="text-xs font-bold">City</Label>
                <Input value={storeForm.city} onChange={(e) => setStoreForm({ ...storeForm, city: e.target.value })} className="h-10" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold">Phone</Label>
                <Input value={storeForm.phone} onChange={(e) => setStoreForm({ ...storeForm, phone: e.target.value })} className="h-10" />
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold">Address</Label>
              <Input value={storeForm.address} onChange={(e) => setStoreForm({ ...storeForm, address: e.target.value })} className="h-10" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsStoreDialogOpen(false)}>Cancel</Button>
            <Button disabled={saveStoreMutation.isPending || !storeForm.name.trim()} onClick={() => saveStoreMutation.mutate()}>
              Save Store
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* WAREHOUSE MODAL */}
      <Dialog open={isWarehouseDialogOpen} onOpenChange={setIsWarehouseDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{selectedWarehouse ? "Edit Warehouse" : "Add Warehouse"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <div className="space-y-1"><Label className="text-xs font-bold">Warehouse Name *</Label><Input value={whForm.name} onChange={(e) => setWhForm({ ...whForm, name: e.target.value })} className="h-10" /></div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1"><Label className="text-xs font-bold">Location / Area</Label><Input value={whForm.location} onChange={(e) => setWhForm({ ...whForm, location: e.target.value })} className="h-10" /></div>
              <div className="space-y-1"><Label className="text-xs font-bold">City</Label><Input value={whForm.city} onChange={(e) => setWhForm({ ...whForm, city: e.target.value })} className="h-10" /></div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1"><Label className="text-xs font-bold">Phone</Label><Input value={whForm.phone} onChange={(e) => setWhForm({ ...whForm, phone: e.target.value })} className="h-10" /></div>
              <div className="space-y-1"><Label className="text-xs font-bold">Email</Label><Input value={whForm.email} onChange={(e) => setWhForm({ ...whForm, email: e.target.value })} className="h-10" /></div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsWarehouseDialogOpen(false)}>Cancel</Button>
            <Button disabled={saveWhMutation.isPending || !whForm.name.trim()} onClick={() => saveWhMutation.mutate()}>Save Warehouse</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
