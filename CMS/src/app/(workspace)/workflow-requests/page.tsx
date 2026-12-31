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
  Printer,
  AlertTriangle,
} from 'lucide-react';

import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/system-states/empty-state";

export default function WorkflowRequestsPage() {
  const { data: logs = [], isLoading, isError, error, refetch } = useQuery<any[]>({
    queryKey: ['workflow-requests-list'],
    queryFn: async () => {
      const res = await api.get<any>('/api/workflows/logs?limit=50');
      if (Array.isArray(res)) return res;
      if (Array.isArray(res?.logs)) return res.logs;
      if (Array.isArray(res?.data)) return res.data;
      if (Array.isArray(res?.data?.logs)) return res.data.logs;
      return [];
    },
    retry: false,
  });

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <BreadcrumbNav className="mb-2" />

      <PageHeader
        title="Workflow Execution Logs"
        description="Audit automated workflow rule triggers, execution details, and delivery states."
        actions={
          <Button variant="outline" size="sm" onClick={() => window.print()} className="min-h-11 gap-1.5">
            <Printer className="w-4 h-4" /> Print Log
          </Button>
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
              <p className="font-bold">Unable to load workflow execution logs</p>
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
                <TableHead>Execution ID</TableHead>
                <TableHead>Rule &amp; Trigger</TableHead>
                <TableHead>Details</TableHead>
                <TableHead>Executed On</TableHead>
                <TableHead className="text-center">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={5} className="h-32 text-center text-muted-foreground">Loading workflow logs...</TableCell>
                </TableRow>
              ) : logs.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="h-32 text-center text-muted-foreground">
                    <EmptyState compact title="No workflow execution records found." description="" className="my-0 border-0 rounded-none bg-transparent" />
                  </TableCell>
                </TableRow>
              ) : (
                logs.map((l) => {
                  const statusUpper = String(l.status || 'SUCCESS').toUpperCase();
                  const isFailed = statusUpper.includes('FAIL') || statusUpper.includes('ERR');
                  const timestamp = l.executedAt || l.createdAt;
                  return (
                    <TableRow key={l.id}>
                      <TableCell className="font-mono font-semibold text-primary">
                        LOG-{String(l.id || '').slice(0, 8)}
                      </TableCell>
                      <TableCell className="font-medium">
                        <div>{l.ruleName || l.rule?.name || l.module || 'Automated Rule'}</div>
                        {l.triggerEvent && (
                          <div className="text-xs font-mono text-muted-foreground">{l.triggerEvent}</div>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground max-w-xs truncate" title={l.entityDetails || ''}>
                        {l.entityDetails || '—'}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                        {timestamp ? new Date(timestamp).toLocaleString() : '—'}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge variant={isFailed ? 'destructive' : 'default'}>
                          {statusUpper}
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
