'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { BreadcrumbNav } from '@/components/ui/breadcrumb-nav';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Zap,
  Plus,
  AlertTriangle,
} from 'lucide-react';
import Link from 'next/link';

import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/system-states/empty-state";

export default function WorkflowActionsPage() {
  const { data: rules = [], isLoading, isError, error, refetch } = useQuery<any[]>({
    queryKey: ['workflow-actions-list'],
    queryFn: async () => {
      const res = await api.get<any>('/api/workflows/rules');
      if (Array.isArray(res)) return res;
      if (Array.isArray(res?.rules)) return res.rules;
      if (Array.isArray(res?.data)) return res.data;
      if (Array.isArray(res?.data?.rules)) return res.data.rules;
      return [];
    },
    retry: false,
  });

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <BreadcrumbNav className="mb-2" />

      <PageHeader
        title="Automated Workflow Actions"
        description="Trigger webhooks, send email notifications, and dispatch system alerts automatically."
        actions={
          <Link href="/workflows">
            <Button size="sm" className="min-h-11 gap-1.5 bg-primary">
              <Plus className="w-4 h-4" /> Configure Trigger
            </Button>
          </Link>
        }
      />

      {isError && (
        <div
          role="alert"
          className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-destructive flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Unable to load automated workflow actions</p>
              <p className="text-destructive/90">
                {(error as any)?.message || 'Administrator or HR workflow permissions are required.'}
              </p>
            </div>
          </div>
          <Button size="sm" variant="outline" className="min-h-11 shrink-0" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      )}

      <Card className="border-border">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40">
                <TableHead>Workflow Action</TableHead>
                <TableHead>Event Trigger</TableHead>
                <TableHead>Destination Action</TableHead>
                <TableHead className="text-center">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={4} className="h-32 text-center text-muted-foreground">Loading workflow actions...</TableCell>
                </TableRow>
              ) : rules.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="h-32 text-center text-muted-foreground">
                    <EmptyState compact title="No automated workflow actions configured." description="" className="my-0 border-0 rounded-none bg-transparent" />
                  </TableCell>
                </TableRow>
              ) : (
                rules.map((r) => {
                  const isActive = r.isActive !== false;
                  const eventLabel = r.triggerEvent || r.event || 'EVENT_TRIGGER';
                  const actionLabel = r.actionDescription || r.actionType || r.action || 'Automated Action';
                  return (
                    <TableRow key={r.id}>
                      <TableCell className="font-medium">
                        <div className="flex items-center gap-2">
                          <Zap className="w-4 h-4 text-amber-500 shrink-0" />
                          <span>{r.name}</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-sm font-mono">{eventLabel}</TableCell>
                      <TableCell className="text-sm">
                        <span className="font-medium">{r.actionType || 'Action'}</span>
                        {r.actionDescription ? (
                          <span className="block text-xs text-muted-foreground">{r.actionDescription}</span>
                        ) : actionLabel !== r.actionType ? (
                          <span className="block text-xs text-muted-foreground">{actionLabel}</span>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge variant={isActive ? 'default' : 'secondary'}>
                          {isActive ? 'ACTIVE' : 'PAUSED'}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </Card>
    </div>
  );
}
