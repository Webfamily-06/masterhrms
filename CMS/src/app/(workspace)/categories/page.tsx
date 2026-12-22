'use client';

import { useState, useMemo } from "react";
import { useSearchParams } from "next/navigation";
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
import { FolderTree, Plus, Search, Trash2, Edit2, Layers } from "lucide-react";
import { toast } from "sonner";
import { confirmAction } from "@/components/providers/GlobalConfirmDialogHost";


export default function CategoriesPage() {
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { hasPermission } = usePermissions();

  const initialTab = searchParams?.get("tab") === "subcategories" ? "subcategories" : "categories";
  const [activeTab, setActiveTab] = useState(initialTab);
  const [search, setSearch] = useState("");
  const [selectedCat, setSelectedCat] = useState<any | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [name, setName] = useState("");
  const [parentId, setParentId] = useState<string>("__none__");
  const [description, setDescription] = useState("");

  const canManage = hasPermission("inventory.products.create") || hasPermission("inventory.products.edit");

  const { data: categories = [], isLoading } = useQuery<any[]>({
    queryKey: ["categories-list"],
    queryFn: async () => {
      const res: any = await api.get("/products/categories");
      return Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : res?.categories || [];
    },
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        name: name.trim(),
        parentId: parentId === "__none__" ? null : parentId,
        description: description.trim() || undefined,
      };
      return selectedCat
        ? api.put(`/products/categories/${selectedCat.id}`, payload)
        : api.post("/products/categories", payload);
    },
    onSuccess: () => {
      toast.success(selectedCat ? "Category updated." : "Category created.");
      queryClient.invalidateQueries({ queryKey: ["categories-list"] });
      setIsDialogOpen(false);
      setSelectedCat(null);
      setName("");
      setParentId("__none__");
      setDescription("");
    },
    onError: (err: any) => toast.error(err?.message || "Failed to save category"),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/products/categories/${id}`),
    onSuccess: () => {
      toast.success("Category deleted.");
      queryClient.invalidateQueries({ queryKey: ["categories-list"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to delete category"),
  });

  const topLevel = useMemo(() => categories.filter((c) => !c.parentId), [categories]);
  const subcategories = useMemo(() => categories.filter((c) => !!c.parentId), [categories]);

  const catNameById = useMemo(() => {
    const m = new Map<string, string>();
    categories.forEach((c) => m.set(c.id, c.name));
    return m;
  }, [categories]);

  const displayed = useMemo(() => {
    const list = activeTab === "subcategories" ? subcategories : topLevel;
    const q = search.toLowerCase();
    return list.filter((c) => String(c.name || "").toLowerCase().includes(q));
  }, [activeTab, topLevel, subcategories, search]);

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <BreadcrumbNav className="mb-1" />

      <PageHeader
        title="Product Categories & Subcategories"
        description="Organize parent departments and nested subcategories for POS filtering and reporting."
        actions={
          canManage ? (
            <Button
              size="sm"
              className="h-10 gap-1.5 bg-primary text-primary-foreground text-xs font-bold"
              onClick={() => {
                setSelectedCat(null);
                setName("");
                setParentId(activeTab === "subcategories" && topLevel[0] ? topLevel[0].id : "__none__");
                setDescription("");
                setIsDialogOpen(true);
              }}
            >
              <Plus className="size-4" /> {activeTab === "subcategories" ? "Add Subcategory" : "Add Category"}
            </Button>
          ) : null
        }
      />

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="h-10">
          <TabsTrigger value="categories" className="gap-1.5 text-xs font-bold">
            <FolderTree className="size-3.5" /> Categories ({topLevel.length})
          </TabsTrigger>
          <TabsTrigger value="subcategories" className="gap-1.5 text-xs font-bold">
            <Layers className="size-3.5" /> Subcategories ({subcategories.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value={activeTab} className="mt-4">
          <Card className="border overflow-hidden">
            <div className="p-4 border-b">
              <div className="relative max-w-sm">
                <Search className="size-4 absolute left-3 top-3 text-muted-foreground" />
                <Input placeholder="Search category name..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9 h-10 text-xs" />
              </div>
            </div>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40">
                    <TableHead>Name</TableHead>
                    {activeTab === "subcategories" && <TableHead>Parent Category</TableHead>}
                    <TableHead className="text-center">Products</TableHead>
                    <TableHead className="text-center">Status</TableHead>
                    {canManage && <TableHead className="text-right">Actions</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoading ? (
                    <TableRow><TableCell colSpan={5} className="h-28 text-center text-muted-foreground">Loading...</TableCell></TableRow>
                  ) : displayed.length === 0 ? (
                    <TableRow><TableCell colSpan={5} className="h-28 text-center"><EmptyState compact title={`No ${activeTab} found.`} description="" /></TableCell></TableRow>
                  ) : (
                    displayed.map((c) => (
                      <TableRow key={c.id}>
                        <TableCell className="font-semibold text-xs">
                          <div className="flex items-center gap-2">
                            <FolderTree className="size-4 text-primary" />
                            <div>
                              <div>{c.name}</div>
                              {c.description && <div className="text-[11px] text-muted-foreground font-normal">{c.description}</div>}
                            </div>
                          </div>
                        </TableCell>
                        {activeTab === "subcategories" && (
                          <TableCell className="text-xs">
                            <Badge variant="outline">{c.parentName || catNameById.get(c.parentId) || "Parent"}</Badge>
                          </TableCell>
                        )}
                        <TableCell className="text-center"><Badge variant="secondary">{c._count?.products || c.productCount || 0}</Badge></TableCell>
                        <TableCell className="text-center"><Badge variant="default" className="text-[10px]">ACTIVE</Badge></TableCell>
                        {canManage && (
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-1">
                              <Button aria-label="Edit"
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                onClick={() => {
                                  setSelectedCat(c);
                                  setName(c.name || "");
                                  setParentId(c.parentId || "__none__");
                                  setDescription(c.description || "");
                                  setIsDialogOpen(true);
                                }}
                              >
                                <Edit2 className="size-3.5" />
                              </Button>
                              <Button aria-label="Delete"
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-destructive"
                                onClick={async () => await confirmAction(`Delete ${c.name}?`) && deleteMutation.mutate(c.id)}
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

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{selectedCat ? "Edit Category" : "Create Category"}</DialogTitle>
            <DialogDescription className="text-xs">Select a parent category to make this a subcategory.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <div className="space-y-1">
              <Label className="text-xs font-bold">Name *</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Footwear, Running Shoes" className="h-10" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold">Parent Category (Optional)</Label>
              <Select value={parentId} onValueChange={setParentId}>
                <SelectTrigger className="h-10 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__" className="text-xs">None (Top-Level Category)</SelectItem>
                  {topLevel
                    .filter((t) => t.id !== selectedCat?.id)
                    .map((t) => (
                      <SelectItem key={t.id} value={t.id} className="text-xs">{t.name}</SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold">Description</Label>
              <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Optional notes" className="h-10" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDialogOpen(false)}>Cancel</Button>
            <Button disabled={saveMutation.isPending || !name.trim()} onClick={() => saveMutation.mutate()}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
