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
import { Tag, Plus, Search, Trash2, Edit2, LayoutGrid, List } from "lucide-react";
import { toast } from "sonner";
import { confirmAction } from "@/components/providers/GlobalConfirmDialogHost";


export default function BrandsPage() {
  const queryClient = useQueryClient();
  const { hasPermission } = usePermissions();
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<"table" | "grid">("table");
  const [selectedBrand, setSelectedBrand] = useState<any | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [name, setName] = useState("");

  const canManage = hasPermission("inventory.products.create") || hasPermission("inventory.products.edit");

  const { data: brands = [], isLoading } = useQuery<any[]>({
    queryKey: ["brands-list"],
    queryFn: async () => {
      const res: any = await api.get("/products/brands");
      return Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : res?.brands || [];
    },
  });

  const saveMutation = useMutation({
    mutationFn: async (brandName: string) =>
      selectedBrand
        ? api.put(`/products/brands/${selectedBrand.id}`, { name: brandName })
        : api.post("/products/brands", { name: brandName }),
    onSuccess: () => {
      toast.success(selectedBrand ? "Brand updated." : "Brand created.");
      queryClient.invalidateQueries({ queryKey: ["brands-list"] });
      setIsDialogOpen(false);
      setName("");
      setSelectedBrand(null);
    },
    onError: (err: any) => toast.error(err?.message || "Failed to save brand"),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/products/brands/${id}`),
    onSuccess: () => {
      toast.success("Brand deleted.");
      queryClient.invalidateQueries({ queryKey: ["brands-list"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to delete brand"),
  });

  const filtered = useMemo(
    () => brands.filter((b) => String(b.name || "").toLowerCase().includes(search.toLowerCase())),
    [brands, search]
  );

  const totalLinked = brands.reduce((acc, b) => acc + Number(b._count?.products || 0), 0);

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <BreadcrumbNav className="mb-1" />

      <PageHeader
        title="Product Brands"
        description="Manage OEM labels, manufacturers, and brand catalogs."
        actions={
          canManage ? (
            <Button
              size="sm"
              className="h-10 gap-1.5 bg-primary text-primary-foreground text-xs font-bold"
              onClick={() => {
                setSelectedBrand(null);
                setName("");
                setIsDialogOpen(true);
              }}
            >
              <Plus className="size-4" /> Add Brand
            </Button>
          ) : null
        }
      />

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <Card className="p-4 border">
          <p className="text-[11px] font-bold uppercase text-muted-foreground">Total Brands</p>
          <p className="text-2xl font-black font-mono mt-1">{brands.length}</p>
        </Card>
        <Card className="p-4 border">
          <p className="text-[11px] font-bold uppercase text-muted-foreground">Products Linked</p>
          <p className="text-2xl font-black font-mono text-primary mt-1">{totalLinked}</p>
        </Card>
        <Card className="p-4 border">
          <p className="text-[11px] font-bold uppercase text-muted-foreground">Access</p>
          <p className="text-sm font-bold mt-2">{canManage ? "Manage Enabled" : "Read-Only"}</p>
        </Card>
      </div>

      <Card className="border overflow-hidden">
        <div className="p-4 border-b flex items-center justify-between gap-3 flex-wrap">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="size-4 absolute left-3 top-3 text-muted-foreground" />
            <Input placeholder="Search brand name..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9 h-10 text-xs" />
          </div>
          <div className="flex items-center gap-1 border rounded-lg p-1">
            <Button aria-label="List" size="icon" variant={viewMode === "table" ? "default" : "ghost"} className="h-8 w-8" onClick={() => setViewMode("table")}>
              <List className="size-4" />
            </Button>
            <Button aria-label="Layout Grid" size="icon" variant={viewMode === "grid" ? "default" : "ghost"} className="h-8 w-8" onClick={() => setViewMode("grid")}>
              <LayoutGrid className="size-4" />
            </Button>
          </div>
        </div>

        {viewMode === "grid" ? (
          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {filtered.map((b) => (
              <Card key={b.id} className="p-4 border flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-bold text-sm">
                    <Tag className="size-4 text-primary" /> {b.name}
                  </div>
                  <Badge variant="secondary">{b._count?.products || 0} SKUs</Badge>
                </div>
                {canManage && (
                  <div className="flex justify-end gap-1 pt-2 border-t">
                    <Button variant="ghost" size="sm" className="h-8 text-xs" onClick={() => { setSelectedBrand(b); setName(b.name); setIsDialogOpen(true); }}>Edit</Button>
                    <Button variant="ghost" size="sm" className="h-8 text-xs text-destructive" onClick={async () => await confirmAction(`Delete ${b.name}?`) && deleteMutation.mutate(b.id)}>Delete</Button>
                  </div>
                )}
              </Card>
            ))}
            {!isLoading && filtered.length === 0 && <div className="col-span-full"><EmptyState compact title="No brands registered." description="" /></div>}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead>Brand Name</TableHead>
                  <TableHead className="text-center">Products Linked</TableHead>
                  <TableHead className="text-center">Status</TableHead>
                  {canManage && <TableHead className="text-right">Actions</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow><TableCell colSpan={4} className="h-28 text-center text-muted-foreground">Loading brands...</TableCell></TableRow>
                ) : filtered.length === 0 ? (
                  <TableRow><TableCell colSpan={4} className="h-28 text-center"><EmptyState compact title="No brands registered." description="" /></TableCell></TableRow>
                ) : (
                  filtered.map((b) => (
                    <TableRow key={b.id}>
                      <TableCell className="font-semibold text-xs">
                        <div className="flex items-center gap-2"><Tag className="size-4 text-primary" /> {b.name}</div>
                      </TableCell>
                      <TableCell className="text-center"><Badge variant="secondary">{b._count?.products || 0}</Badge></TableCell>
                      <TableCell className="text-center"><Badge variant="default" className="text-[10px]">ACTIVE</Badge></TableCell>
                      {canManage && (
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <Button aria-label="Edit" variant="ghost" size="icon" className="h-8 w-8" onClick={() => { setSelectedBrand(b); setName(b.name); setIsDialogOpen(true); }}><Edit2 className="size-3.5" /></Button>
                            <Button aria-label="Delete" variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={async () => await confirmAction(`Delete brand ${b.name}?`) && deleteMutation.mutate(b.id)}><Trash2 className="size-3.5" /></Button>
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
            <DialogTitle>{selectedBrand ? "Edit Brand" : "Add Brand"}</DialogTitle>
            <DialogDescription className="text-xs">Enter manufacturer or brand name.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label className="text-xs font-bold">Brand Name *</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Sony, Apple, Nike" className="h-10" />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDialogOpen(false)}>Cancel</Button>
            <Button disabled={saveMutation.isPending || !name.trim()} onClick={() => saveMutation.mutate(name)}>Save Brand</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
