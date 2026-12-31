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
  Plus,
  AlertTriangle,
  ExternalLink,
} from 'lucide-react';
import Link from 'next/link';

import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/system-states/empty-state";

function normalizeTicketPriority(priority?: string | null): string {
  return String(priority || 'NORMAL').trim().toUpperCase();
}

function normalizeTicketStatus(status?: string | null): string {
  return String(status || 'OPEN').trim().toUpperCase();
}

export default function TicketsPage() {
  const { data: ticketsData, isLoading, isError, error, refetch } = useQuery<any>({
    queryKey: ['helpdesk-tickets-list'],
    queryFn: async () => {
      const res = await api.get<any>('/api/helpdesk/tickets?limit=50');
      return (res as any)?.data ?? res;
    },
    retry: false,
  });

  const tickets = Array.isArray(ticketsData?.tickets)
    ? ticketsData.tickets
    : Array.isArray(ticketsData)
    ? ticketsData
    : [];

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <BreadcrumbNav className="mb-2" />

      <PageHeader
        title="Support Desk & Service Tickets"
        description="Manage customer support requests, engineer dispatch, and ticket resolution times."
        actions={
          <Link href="/me/helpdesk?action=new">
            <Button size="sm" className="min-h-11 gap-1.5 bg-primary">
              <Plus className="w-4 h-4" /> New Ticket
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
              <p className="font-bold">Failed to load support tickets</p>
              <p className="text-destructive/90">
                {(error as any)?.message || 'Unable to retrieve helpdesk tickets right now.'}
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
                <TableHead>Ticket Ref</TableHead>
                <TableHead>Subject</TableHead>
                <TableHead>Priority</TableHead>
                <TableHead>Created</TableHead>
                <TableHead className="text-center">Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-32 text-center text-muted-foreground">Loading tickets...</TableCell>
                </TableRow>
              ) : tickets.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-32 text-center text-muted-foreground">
                    <EmptyState compact title="No support tickets opened." description="" className="my-0 border-0 rounded-none bg-transparent" />
                  </TableCell>
                </TableRow>
              ) : (
                tickets.map((t: any) => {
                  const priority = normalizeTicketPriority(t.priority);
                  const status = normalizeTicketStatus(t.status);
                  const isHighPriority = priority === 'HIGH' || priority === 'URGENT' || priority === 'CRITICAL';
                  const isResolved = status === 'RESOLVED' || status === 'CLOSED';
                  const ticketRef = t.ticketCode || t.ticketNo || `TKT-${String(t.id || '').slice(0, 6)}`;
                  return (
                    <TableRow key={t.id}>
                      <TableCell className="font-mono font-bold text-primary">{ticketRef}</TableCell>
                      <TableCell className="font-medium text-foreground">{t.subject || t.title}</TableCell>
                      <TableCell>
                        <Badge variant={isHighPriority ? 'destructive' : 'secondary'}>
                          {priority}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {t.createdAt ? new Date(t.createdAt).toLocaleDateString() : '—'}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge variant={isResolved ? 'default' : 'outline'}>
                          {status.replace(/_/g, ' ')}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button asChild size="sm" variant="ghost" className="min-h-11 gap-1.5 text-xs text-primary">
                          <Link href={`/me/helpdesk?ticket=${encodeURIComponent(String(t.id))}`}>
                            Manage <ExternalLink className="w-3.5 h-3.5" />
                          </Link>
                        </Button>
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
