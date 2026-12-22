'use client';

import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { usePermissions } from "@/lib/permissions";
import { BreadcrumbNav } from "@/components/ui/breadcrumb-nav";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/system-states/empty-state";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Scale, Plus, Search, Trash2, Edit2, LayoutGrid, List } from "lucide-react";
import { toast } from "sonner";
import { confirmAction } from "@/components/providers/GlobalConfirmDialogHost";


export default function UnitsPage() {
  const queryClient = useQueryClient();
  const { hasPermission } = usePermissions();
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<"table" | "grid">("table");
  const [selectedUnit, setSelectedUnit] = useState<any | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [formData, setFormData] = useState({ name: "", shortName: "" });

  const canManage = hasPermission("inventory.products.create") || hasPermission("inventory.products.edit");

  const { data: units = [], isLoading } = useQuery<any[]>({
    queryKey: ["units-list"],
    queryFn: async () => {
      const res: any = await api.get("/products/units");
      return Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : res?.units || [];
    },
  });

  const saveMutation = useMutation({
    mutationFn: async (payload: typeof formData) =>
      selectedUnit
        ? api.put(`/products/units/${selectedUnit.id}`, payload)
        : api.post("/products/units", payload),
    onSuccess: () => {
      toast.success(selectedUnit ? "Unit updated." : "Unit created.");
      queryClient.invalidateQueries({ queryKey: ["units-list"] });
      setIsDialogOpen(false);
      setFormData({ name: "", shortName: "" });
      setSelectedUnit(null);
    },
    onError: (err: any) => toast.error(err?.message || "Failed to save unit"),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/products/units/${id}`),
    onSuccess: () => {
      toast.success("Unit deleted.");
      queryClient.invalidateQueries({ queryKey: ["units-list"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to delete unit"),
  });

  const filtered = useMemo(
    () =>
      units.filter(
        (u) =>
          String(u.name || "").toLowerCase().includes(search.toLowerCase()) ||
          String(u.shortName || "").toLowerCase().includes(search.toLowerCase())
      ),
    [units, search]
  );

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <BreadcrumbNav className="mb-1" />

      <PageHeader
        title="Units of Measure (UOM)"
        description="Manage stock units (Pieces, Kilograms, Liters, Boxes) across catalog and POS."
        actions={
          canManage ? (
            <Button
              size="sm"
              className="h-10 gap-1.5 bg-primary text-primary-foreground text-xs font-bold"
              onClick={() => {
                setSelectedUnit(null);
                setFormData({ name: "", shortName: "" });
                setIsDialogOpen(true);
              }}
            >
              <Plus className="size-4" /> Add Unit
            </Button>
          ) : null
        }
      />

      <Card className="border overflow-hidden">
        <div className="p-4 border-b flex items-center justify-between gap-3 flex-wrap">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="size-4 absolute left-3 top-3 text-muted-foreground" />
            <Input placeholder="Search units..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9 h-10 text-xs" />
          </div>
          <div className="flex items-center gap-1 border rounded-lg p-1">
            <Button aria-label="List" size="icon" variant={viewMode === "table" ? "default" : "ghost"} className="h-8 w-8" onClick={() => setViewMode("table")}><List className="size-4" /></Button>
            <Button aria-label="Layout Grid" size="icon" variant={viewMode === "grid" ? "default" : "ghost"} className="h-8 w-8" onClick={() => setViewMode("grid")}><LayoutGrid className="size-4" /></Button>
          </div>
        </div>

        {viewMode === "grid" ? (
          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
            {filtered.map((u) => (
              <Card key={u.id} className="p-4 border space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm flex items-center gap-1.5"><Scale className="size-4 text-primary" /> {u.name}</span>
                  <Badge variant="outline" className="font-mono uppercase">{u.shortName}</Badge>
                </div>
                <div className="text-xs text-muted-foreground">{u._count?.products || 0} products</div>
                {canManage && (
                  <div className="flex justify-end gap-1 pt-2 border-t">
                    <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => { setSelectedUnit(u); setFormData({ name: u.name, shortName: u.shortName || "" }); setIsDialogOpen(true); }}>Edit</Button>
                    <Button variant="ghost" size="sm" className="h-7 text-xs text-destructive" onClick={async () => await confirmAction(`Delete ${u.name}?`) && deleteMutation.mutate(u.id)}>Delete</Button>
                  </div>
                )}
              </Card>
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead>Unit Name</TableHead>
                  <TableHead>Short Code</TableHead>
                  <TableHead className="text-center">Products</TableHead>
                  {canManage && <TableHead className="text-right">Actions</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow><TableCell colSpan={4} className="h-28 text-center text-muted-foreground">Loading...</TableCell></TableRow>
                ) : filtered.length === 0 ? (
                  <TableRow><TableCell colSpan={4} className="h-28 text-center"><EmptyState compact title="No units defined." description="" /></TableCell></TableRow>
                ) : (
                  filtered.map((u) => (
                    <TableRow key={u.id}>
                      <TableCell className="font-semibold text-xs"><div className="flex items-center gap-2"><Scale className="size-4 text-primary" /> {u.name}</div></TableCell>
                      <TableCell className="font-mono font-bold text-xs uppercase">{u.shortName}</TableCell>
                      <TableCell className="text-center"><Badge variant="secondary">{u._count?.products || 0}</Badge></TableCell>
                      {canManage && (
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <Button aria-label="Edit" variant="ghost" size="icon" className="h-8 w-8" onClick={() => { setSelectedUnit(u); setFormData({ name: u.name, shortName: u.shortName || "" }); setIsDialogOpen(true); }}><Edit2 className="size-3.5" /></Button>
                            <Button aria-label="Delete" variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={async () => await confirmAction(`Delete unit ${u.name}?`) && deleteMutation.mutate(u.id)}><Trash2 className="size-3.5" /></Button>
                          </div>
                        </TableCell>
                      )}
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{selectedUnit ? "Edit Unit" : "Add Unit of Measure"}</DialogTitle>
            <DialogDescription className="text-xs">Define inventory measurement name and code.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1"><Label className="text-xs font-bold">Unit Name *</Label><Input value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} placeholder="Kilogram, Box, Piece" className="h-10" /></div>
            <div className="space-y-1"><Label className="text-xs font-bold">Short Code *</Label><Input value={formData.shortName} onChange={(e) => setFormData({ ...formData, shortName: e.target.value })} placeholder="kg, bx, pcs" className="h-10" /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDialogOpen(false)}>Cancel</Button>
            <Button disabled={saveMutation.isPending || !formData.name || !formData.shortName} onClick={() => saveMutation.mutate(formData)}>Save Unit</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
