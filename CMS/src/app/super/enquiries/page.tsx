'use client';

import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { BreadcrumbNav } from '@/components/ui/breadcrumb-nav';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from 'sonner';

import { PageHeader } from "@/components/ui/page-header";
import { ExcelIcon } from "@/components/ui/document-export-icons";
import { confirmAction } from "@/components/providers/GlobalConfirmDialogHost";

interface EnquiryRecord {
  id: string;
  refId: string;
  mode: 'contact' | 'demo';
  name: string;
  email: string;
  company: string;
  phone: string;
  headcount: string;
  interest: string;
  message: string;
  sourceUrl: string;
  status: 'NEW' | 'CONTACTED' | 'DEMO_SCHEDULED' | 'QUALIFIED' | 'CLOSED';
  adminNotes: string;
  assignedTo: string;
  submittedAt: string;
  updatedAt: string;
}

const STATUS_BADGE: Record<EnquiryRecord['status'], string> = {
  NEW: 'bg-sky-500/10 text-sky-600 border-sky-500/20',
  CONTACTED: 'bg-amber-500/10 text-amber-600 border-amber-500/20',
  DEMO_SCHEDULED: 'bg-violet-500/10 text-violet-600 border-violet-500/20',
  QUALIFIED: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20',
  CLOSED: 'bg-slate-500/10 text-slate-600 border-slate-500/20',
};

const STATUS_LABELS: Record<EnquiryRecord['status'], string> = {
  NEW: 'New',
  CONTACTED: 'Contacted',
  DEMO_SCHEDULED: 'Demo Scheduled',
  QUALIFIED: 'Qualified',
  CLOSED: 'Closed',
};

export default function SuperEnquiriesPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [modeFilter, setModeFilter] = useState<string>('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 15;
  const [activeEnquiry, setActiveEnquiry] = useState<EnquiryRecord | null>(null);
  const [editStatus, setEditStatus] = useState<EnquiryRecord['status']>('NEW');
  const [editNotes, setEditNotes] = useState('');
  const [editAssignedTo, setEditAssignedTo] = useState('');

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['super-cms-enquiries'],
    queryFn: async () => {
      const res: any = await api.get('/cms/enquiries');
      const payload = res?.data || res || {};
      return {
        enquiries: Array.isArray(payload.enquiries) ? (payload.enquiries as EnquiryRecord[]) : [],
        stats: payload.stats || { total: 0, newCount: 0, demoCount: 0, closedCount: 0 },
      };
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({
      id,
      status,
      adminNotes,
      assignedTo,
    }: {
      id: string;
      status: EnquiryRecord['status'];
      adminNotes: string;
      assignedTo: string;
    }) => {
      return api.patch(`/cms/enquiries/${id}`, { status, adminNotes, assignedTo });
    },
    onSuccess: () => {
      toast.success('Enquiry updated successfully');
      qc.invalidateQueries({ queryKey: ['super-cms-enquiries'] });
      setActiveEnquiry(null);
    },
    onError: (err: any) => {
      toast.error(err?.message || 'Failed to update enquiry');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/cms/enquiries/${id}`),
    onSuccess: () => {
      toast.success('Enquiry deleted');
      qc.invalidateQueries({ queryKey: ['super-cms-enquiries'] });
      setActiveEnquiry(null);
    },
    onError: (err: any) => {
      toast.error(err?.message || 'Failed to delete enquiry');
    },
  });

  const enquiries = data?.enquiries || [];
  const stats = data?.stats || { total: 0, newCount: 0, demoCount: 0, closedCount: 0 };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enquiries.filter((item) => {
      const statusOk = statusFilter === 'ALL' || item.status === statusFilter;
      const modeOk = modeFilter === 'ALL' || item.mode === modeFilter;
      const qOk =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.email.toLowerCase().includes(q) ||
        item.company.toLowerCase().includes(q) ||
        item.refId.toLowerCase().includes(q) ||
        item.interest.toLowerCase().includes(q) ||
        item.message.toLowerCase().includes(q);
      return statusOk && modeOk && qOk;
    });
  }, [enquiries, search, statusFilter, modeFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedEnquiries = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, safePage]);

  const openDetails = (item: EnquiryRecord) => {
    setActiveEnquiry(item);
    setEditStatus(item.status);
    setEditNotes(item.adminNotes || '');
    setEditAssignedTo(item.assignedTo || '');
  };

  const handleExportCsv = () => {
    if (filtered.length === 0) {
      toast.info('No enquiries to export');
      return;
    }
    const headers = [
      'Ref ID',
      'Type',
      'Status',
      'Name',
      'Email',
      'Company',
      'Phone',
      'Headcount',
      'Interest',
      'Message',
      'Submitted At',
    ];
    const rows = filtered.map((e) =>
      [
        e.refId,
        e.mode,
        e.status,
        e.name,
        e.email,
        e.company,
        e.phone,
        e.headcount,
        e.interest,
        (e.message || '').replace(/\r?\n/g, ' '),
        e.submittedAt,
      ]
        .map((val) => {
          const raw = String(val ?? '');
          const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
          return `"${safe.replace(/"/g, '""')}"`;
        })
        .join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `masterhrms-enquiries-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      {/* Header */}
      <PageHeader title={<><span className="p-1.5 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
              <i className="ph-duotone ph-envelope-open text-xl" />
            </span>
            Contact Us &amp; Demo Enquiries</>} description="Inbound leads submitted from the public Contact Us (`/contact`) and Book Demo (`/book-demo`) pages." actions={<><div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
            <i className={`ph ph-arrows-clockwise mr-1.5 ${isFetching ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportCsv}>
            <ExcelIcon className="size-3.5 mr-1.5" />
            Export CSV
          </Button>
          <BreadcrumbNav
            items={[
              { label: 'Dashboard', href: '/super' },
              { label: 'CMS', href: '/super/cms' },
              { label: 'Enquiries', href: '/super/enquiries' },
            ]}
          />
        </div></>} />

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: 'Total Enquiries',
            value: stats.total,
            icon: 'ph-duotone ph-tray',
            tone: 'bg-primary/10 text-primary border-primary/20',
          },
          {
            label: 'New / Unreviewed',
            value: stats.newCount,
            icon: 'ph-duotone ph-bell-ringing',
            tone: 'bg-sky-500/10 text-sky-600 border-sky-500/20',
          },
          {
            label: 'Demo Requests',
            value: stats.demoCount,
            icon: 'ph-duotone ph-calendar-check',
            tone: 'bg-violet-500/10 text-violet-600 border-violet-500/20',
          },
          {
            label: 'Actioned / Closed',
            value: stats.closedCount,
            icon: 'ph-duotone ph-check-circle',
            tone: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20',
          },
        ].map((kpi) => (
          <Card key={kpi.label} className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardContent className="p-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">
                  {kpi.label}
                </p>
                <p className="text-2xl font-bold text-foreground mt-1">{kpi.value}</p>
              </div>
              <span
                className={`size-10 rounded-xl border flex items-center justify-center ${kpi.tone}`}
              >
                <i className={`${kpi.icon} text-xl`} />
              </span>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Filter Bar */}
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardContent className="p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <i className="ph ph-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, company, email, ref ID, interest..."
              className="pl-9 text-xs h-9"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Select value={modeFilter} onValueChange={setModeFilter}>
              <SelectTrigger className="w-[140px] h-9 text-xs">
                <SelectValue placeholder="Source Type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Sources</SelectItem>
                <SelectItem value="demo">Book Demo</SelectItem>
                <SelectItem value="contact">Contact Us</SelectItem>
              </SelectContent>
            </Select>

            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[155px] h-9 text-xs">
                <SelectValue placeholder="Lead Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Statuses</SelectItem>
                <SelectItem value="NEW">New</SelectItem>
                <SelectItem value="CONTACTED">Contacted</SelectItem>
                <SelectItem value="DEMO_SCHEDULED">Demo Scheduled</SelectItem>
                <SelectItem value="QUALIFIED">Qualified</SelectItem>
                <SelectItem value="CLOSED">Closed</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Enquiries Data Table */}
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-border/70 bg-muted/50">
                <th className="p-3 text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
                  Ref &amp; Lead
                </th>
                <th className="p-3 text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
                  Company &amp; Size
                </th>
                <th className="p-3 text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
                  Source &amp; Focus
                </th>
                <th className="p-3 text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
                  Status
                </th>
                <th className="p-3 text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
                  Received
                </th>
                <th className="p-3 text-right text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60 text-xs">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="p-10 text-center text-muted-foreground">
                    <i className="ph ph-spinner-gap animate-spin text-lg mr-2 inline-block" />
                    Loading live enquiries...
                  </td>
                </tr>
              ) : isError ? (
                <tr>
                  <td colSpan={6} className="p-10 text-center text-destructive space-y-2">
                    <p className="font-semibold">Failed to load enquiries</p>
                    <p className="text-xs text-muted-foreground">{(error as any)?.message || 'Request failed'}</p>
                    <Button size="sm" variant="outline" onClick={() => refetch()}>Retry</Button>
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-10 text-center text-muted-foreground">
                    <i className="ph-duotone ph-tray text-3xl block mx-auto mb-2 opacity-50" />
                    No contact or demo enquiries found yet. Submissions from `/contact` and
                    `/book-demo` will appear here automatically.
                  </td>
                </tr>
              ) : (
                paginatedEnquiries.map((item) => (
                  <tr
                    key={item.id}
                    className="hover:bg-muted/40 transition-colors cursor-pointer"
                    onClick={() => openDetails(item)}
                  >
                    <td className="p-3">
                      <div className="font-semibold text-foreground">{item.name}</div>
                      <div className="text-[11px] text-muted-foreground">{item.email}</div>
                      <span className="font-mono text-[10px] text-primary">{item.refId}</span>
                    </td>
                    <td className="p-3">
                      <div className="font-medium text-foreground">{item.company || '—'}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {item.headcount ? `${item.headcount} employees` : '—'}
                      </div>
                    </td>
                    <td className="p-3">
                      <Badge
                        variant="outline"
                        className={
                          item.mode === 'demo'
                            ? 'bg-violet-500/10 text-violet-600 border-violet-500/20 text-[10px]'
                            : 'bg-primary/10 text-primary border-primary/20 text-[10px]'
                        }
                      >
                        {item.mode === 'demo' ? 'Book Demo' : 'Contact Us'}
                      </Badge>
                      <div className="text-[11px] text-muted-foreground mt-1 max-w-[220px] truncate">
                        {item.interest || 'General Inquiry'}
                      </div>
                    </td>
                    <td className="p-3">
                      <Badge
                        variant="outline"
                        className={`text-[10px] ${STATUS_BADGE[item.status] || STATUS_BADGE.NEW}`}
                      >
                        {STATUS_LABELS[item.status] || item.status}
                      </Badge>
                    </td>
                    <td className="p-3 text-[11px] text-muted-foreground whitespace-nowrap">
                      {item.submittedAt
                        ? new Date(item.submittedAt).toLocaleString('en-IN', {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          })
                        : '—'}
                    </td>
                    <td className="p-3 text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="inline-flex items-center gap-1.5">
                        <Button
                          size="xs"
                          variant="outline"
                          onClick={() => openDetails(item)}
                        >
                          <i className="ph ph-eye mr-1" />
                          View
                        </Button>
                        <Button
                          size="xs"
                          variant="destructive"
                          disabled={deleteMutation.isPending}
                          onClick={async () => {
                            if (await confirmAction(`Delete enquiry ${item.refId}?`)) {
                              deleteMutation.mutate(item.id);
                            }
                          }}
                        >
                          <i className="ph ph-trash" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-border/60 bg-muted/20 text-xs text-muted-foreground">
            <div>
              Showing {(safePage - 1) * pageSize + 1} to {Math.min(safePage * pageSize, filtered.length)} of {filtered.length} enquiries
            </div>
            <div className="flex items-center gap-1.5">
              <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => setCurrentPage((p) => Math.max(1, p - 1))} disabled={safePage <= 1}>
                Previous
              </Button>
              <span className="text-[11px] px-2 font-medium">Page {safePage} of {totalPages}</span>
              <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))} disabled={safePage >= totalPages}>
                Next
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Enquiry Detail & Follow-up Modal */}
      <Dialog open={Boolean(activeEnquiry)} onOpenChange={(open) => !open && setActiveEnquiry(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <i className="ph-duotone ph-envelope-open text-primary text-xl" />
              {activeEnquiry?.mode === 'demo' ? 'Demo Request Details' : 'Contact Enquiry Details'}
            </DialogTitle>
            <DialogDescription className="text-xs font-mono">
              Ref: {activeEnquiry?.refId} · Source: {activeEnquiry?.sourceUrl}
            </DialogDescription>
          </DialogHeader>

          {activeEnquiry && (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-border/70 bg-muted/30 p-3.5">
                <div>
                  <p className="text-[10px] uppercase text-muted-foreground">Full Name</p>
                  <p className="font-semibold text-foreground mt-0.5">{activeEnquiry.name}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-muted-foreground">Company</p>
                  <p className="font-semibold text-foreground mt-0.5">
                    {activeEnquiry.company || '—'}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-muted-foreground">Work Email</p>
                  <a
                    href={`mailto:${activeEnquiry.email}`}
                    className="font-medium text-primary hover:underline block mt-0.5"
                  >
                    {activeEnquiry.email}
                  </a>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-muted-foreground">Phone / WhatsApp</p>
                  <p className="font-medium text-foreground mt-0.5">
                    {activeEnquiry.phone || '—'}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-muted-foreground">Headcount</p>
                  <p className="font-medium text-foreground mt-0.5">
                    {activeEnquiry.headcount || '—'}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-muted-foreground">Primary Focus</p>
                  <p className="font-medium text-foreground mt-0.5">
                    {activeEnquiry.interest || '—'}
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Message / Requirements</Label>
                <div className="rounded-xl border border-border/70 bg-background p-3 whitespace-pre-wrap text-foreground leading-relaxed min-h-[70px]">
                  {activeEnquiry.message || 'No additional message provided.'}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Lead Status</Label>
                  <Select
                    value={editStatus}
                    onValueChange={(v) => setEditStatus(v as EnquiryRecord['status'])}
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NEW">New</SelectItem>
                      <SelectItem value="CONTACTED">Contacted</SelectItem>
                      <SelectItem value="DEMO_SCHEDULED">Demo Scheduled</SelectItem>
                      <SelectItem value="QUALIFIED">Qualified</SelectItem>
                      <SelectItem value="CLOSED">Closed</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Assigned Owner</Label>
                  <Input
                    value={editAssignedTo}
                    onChange={(e) => setEditAssignedTo(e.target.value)}
                    placeholder="e.g. Sales Lead / Solutions Eng"
                    className="h-9 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Internal Follow-up Notes</Label>
                <Textarea
                  rows={3}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Log call summary, scheduled demo link, or proposal status..."
                  className="text-xs resize-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <a
                  href={`mailto:${activeEnquiry.email}?subject=${encodeURIComponent(
                    `Re: MasterHRMS ${activeEnquiry.mode === 'demo' ? 'Demo Request' : 'Enquiry'} (${activeEnquiry.refId})`
                  )}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium hover:bg-muted"
                >
                  <i className="ph ph-envelope-simple text-primary" />
                  Reply via Email
                </a>
                {activeEnquiry.phone && (
                  <a
                    href={`https://wa.me/${activeEnquiry.phone.replace(/[^0-9]/g, '')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 px-3 py-1.5 text-xs font-medium hover:bg-emerald-500/20"
                  >
                    <i className="ph ph-whatsapp-logo" />
                    Message on WhatsApp
                  </a>
                )}
              </div>
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button variant="outline" size="sm" onClick={() => setActiveEnquiry(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={updateMutation.isPending || !activeEnquiry}
              onClick={() => {
                if (!activeEnquiry) return;
                updateMutation.mutate({
                  id: activeEnquiry.id,
                  status: editStatus,
                  adminNotes: editNotes,
                  assignedTo: editAssignedTo,
                });
              }}
            >
              {updateMutation.isPending ? 'Saving...' : 'Save Follow-up'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
