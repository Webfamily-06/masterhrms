'use client';

import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { BreadcrumbNav } from '@/components/ui/breadcrumb-nav';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  FolderTree,
  Plus,
  Search,
  Trash2,
  Edit2,
} from 'lucide-react';
import { toast } from 'sonner';

import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/system-states/empty-state";
import { confirmAction } from "@/components/providers/GlobalConfirmDialogHost";

export default function ExpenseCategoryPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [selectedCat, setSelectedCat] = useState<any | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');

  const { data: categories = [], isLoading } = useQuery<any[]>({
    queryKey: ['expense-categories-list'],
    queryFn: async () => {
      const res = await api.get<any>('/api/expenses/categories');
      return Array.isArray(res)
        ? res
        : Array.isArray(res?.data)
          ? res.data
          : res?.categories || res?.data?.categories || res?.data?.data || [];
    },
  });

  const createMutation = useMutation({
    mutationFn: async (payload: { name: string; code: string }) => {
      const normalizedCode = payload.code.trim() || payload.name.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 24) || 'EXP';
      if (selectedCat) {
        return api.put(`/api/expenses/categories/${selectedCat.id}`, { name: payload.name.trim(), code: normalizedCode });
      }
      return api.post('/api/expenses/categories', { name: payload.name.trim(), code: normalizedCode });
    },
    onSuccess: () => {
      toast.success(selectedCat ? 'Expense category updated' : 'Expense category created');
      queryClient.invalidateQueries({ queryKey: ['expense-categories-list'] });
      setIsDialogOpen(false);
      setName('');
      setCode('');
      setSelectedCat(null);
    },
    onError: (err: any) => {
      toast.error((err?.response?.data?.error || err?.message) || 'Failed to save category');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      return api.delete(`/api/expenses/categories/${id}`);
    },
    onSuccess: () => {
      toast.success('Category deleted');
      queryClient.invalidateQueries({ queryKey: ['expense-categories-list'] });
    },
    onError: (err: any) => {
      toast.error((err?.response?.data?.error || err?.message) || 'Failed to delete category');
    },
  });

  const filtered = useMemo(() => {
    return categories.filter((c) => c.name?.toLowerCase().includes(search.toLowerCase()));
  }, [categories, search]);

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <BreadcrumbNav className="mb-2" />

      <PageHeader title="Expense Categories" description="Manage operational spend accounts (Travel, Utilities, Office, Payroll)." actions={<><Button size="sm" onClick={() => { setSelectedCat(null); setName(''); setCode(''); setIsDialogOpen(true); }} className="gap-1.5 bg-primary">
          <Plus className="w-4 h-4" /> Add Expense Category
        </Button></>} />

      <Card className="border-border">
        <div className="p-4 border-b border-border">
          <div className="relative max-w-sm">
            <Search className="w-4 h-4 absolute left-3 top-3 text-muted-foreground" />
            <Input
              placeholder="Search categories..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-9"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40">
                <TableHead>Category Name</TableHead>
                <TableHead className="text-center">Active Claims</TableHead>
                <TableHead className="text-center">Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={4} className="h-32 text-center text-muted-foreground">Loading categories...</TableCell>
                </TableRow>
              ) : filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="h-32 text-center text-muted-foreground"><EmptyState compact title="No expense categories defined." description="" className="my-0 border-0 rounded-none bg-transparent" /></TableCell>
                </TableRow>
              ) : (
                filtered.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-medium text-gray-900 dark:text-gray-100">
                      <div className="flex items-center gap-2">
                        <FolderTree className="w-4 h-4 text-primary" />
                        {c.name}
                      </div>
                    </TableCell>
                    <TableCell className="text-center">
                      <Badge variant="secondary">{c._count?.claims || 0}</Badge>
                    </TableCell>
                    <TableCell className="text-center">
                      <Badge variant="default">ACTIVE</Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button aria-label="Edit"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          onClick={() => {
                            setSelectedCat(c);
                            setName(c.name);
                            setCode(c.code || '');
                            setIsDialogOpen(true);
                          }}
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </Button>
                        <Button aria-label="Delete"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-red-500 hover:text-red-700"
                          onClick={async () => {
                            if (await confirmAction(`Delete category ${c.name}?`)) {
                              deleteMutation.mutate(c.id);
                            }
                          }}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </Card>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{selectedCat ? 'Edit Category' : 'Add Expense Category'}</DialogTitle>
            <DialogDescription>Define an expense classification head.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1">
              <Label>Category Name *</Label>
              <Input className="text-base min-h-11" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Travel & Lodging, Hardware" />
            </div>
            <div className="space-y-1">
              <Label>Category Code *</Label>
              <Input className="text-base min-h-11" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Auto-generated if left blank (e.g. TRAVEL)" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDialogOpen(false)}>Cancel</Button>
            <Button
              disabled={createMutation.isPending || !name.trim()}
              onClick={() => createMutation.mutate({ name, code })}
            >
              Save Category
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
