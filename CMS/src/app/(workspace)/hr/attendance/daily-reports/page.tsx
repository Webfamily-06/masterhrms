'use client';
import { DatePickerInput } from "@/components/ui/date-picker-input";

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { FileText } from 'lucide-react';

import { PageHeader } from '@/components/ui/page-header';
import { Alert } from '@/components/ui/alert';
import { ExcelIcon } from '@/components/ui/document-export-icons';
import { StatCard, StatsOverviewGrid } from '@/components/ui/stat-card';
import { FilterToolbar } from '@/components/ui/filter-toolbar';
import { LoadingState } from '@/components/system-states/loading-state';
import { EmptyState } from '@/components/system-states/empty-state';

function fmtReportDate(d: string | null | undefined) {
  if (!d) return '-';
  try {
    return format(new Date(d), 'dd MMM yyyy');
  } catch {
    return String(d);
  }
}

function sanitizeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  // Neutralize CSV formula injection (Excel/Sheets DDE/formula execution)
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export default function HrDailyReportsPage() {
  const currentYear = new Date().getFullYear();
  const yearOptions = Array.from({ length: 6 }, (_, i) => String(currentYear + 1 - i));
  const [selectedDate, setSelectedDate] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [search, setSearch] = useState('');
  const [selectedYear, setSelectedYear] = useState(() => String(currentYear));

  // ─── Query (M-P1-11: Canonical HR Daily Reports including ESS Daily Work Reports & late-inclusive present count) ───
  const { data: reportData, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['hr-attendance-daily-report', selectedDate, statusFilter, sortOrder, selectedYear],
    queryFn: async () => {
      const p = new URLSearchParams();
      if (selectedDate) p.append('date', selectedDate);
      if (statusFilter && statusFilter !== 'all') p.append('status', statusFilter);
      if (selectedYear) p.append('year', selectedYear);
      p.append('sort', sortOrder);
      const res = await api.get(`/api/v1/hr/attendance/daily-reports?${p.toString()}`);
      return res?.data || res || {};
    },
  });

  const metrics = reportData?.metrics || {
    totalPresent: 0,
    completedTasks: 0,
    totalAbsent: 0,
    pendingTasks: 0,
  };

  const records: any[] = Array.isArray(reportData?.records) ? reportData.records : [];

  const monthlyTrends: any[] = Array.isArray(reportData?.monthlyTrends)
    ? reportData.monthlyTrends
    : ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map((month) => ({
        month,
        present: 0,
        absent: 0,
      }));
  const maxTrendVal = Math.max(
    1,
    ...monthlyTrends.map((t: any) => Math.max(Number(t.present || 0), Number(t.absent || 0)))
  );

  const filteredRecords = records.filter((r) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      r.name?.toLowerCase().includes(q) ||
      r.department?.toLowerCase().includes(q) ||
      r.email?.toLowerCase().includes(q)
    );
  });

  const handleExportCSV = () => {
    const headers = ['Employee Name', 'Email', 'Department', 'Date', 'Status', 'Hours'];
    const rows = filteredRecords.map((r) => [
      sanitizeCsvCell(r.name),
      sanitizeCsvCell(r.email),
      sanitizeCsvCell(r.department),
      sanitizeCsvCell(fmtReportDate(r.date)),
      sanitizeCsvCell(r.status),
      sanitizeCsvCell(r.hours ?? 0),
    ]);
    const csvText = [headers.map(sanitizeCsvCell).join(','), ...rows.map((e) => e.join(','))].join('\n');
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `daily_attendance_report_${selectedDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success('Daily report exported successfully');
  };

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      {/* ─── PageHeader with Breadcrumb and Actions ────────────────────────── */}
      <PageHeader
        title="Daily Attendance Reports"
        description="Cross-departmental daily operational status, employee attendance records, and task execution progress."
        breadcrumbs={[
          { label: 'HR', href: '/hr' },
          { label: 'Attendance', href: '/hr/attendance' },
          { label: 'Daily Reports' },
        ]}
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportCSV}
              className="gap-1.5 h-9"
            >
              <ExcelIcon className="size-4" />
              <span>Export CSV</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              className="gap-1.5 h-9"
            >
              <i className="ph ph-arrows-clockwise text-base" />
              <span>Refresh</span>
            </Button>
          </div>
        }
      />

      {/* ─── Error Banner (P4-HR02-014) ──────────────────────────────────── */}
      {isError && (
        <Alert variant="ghost-danger">
          <div className="flex items-center justify-between gap-3 w-full">
            <span className="text-xs">
              {(error as any)?.response?.data?.error ||
                (error as any)?.message ||
                'Failed to load daily attendance reports.'}
            </span>
            <Button type="button" size="xs" variant="outline" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        </Alert>
      )}

      {/* ─── Standardized KPI Cards ────────────────────────────────────────── */}
      <StatsOverviewGrid columns={4}>
        <StatCard
          label="Total Present"
          value={metrics.totalPresent}
          variant="success"
          icon={<i className="ph-duotone ph-user-check text-xl text-emerald-600" />}
          description="Active personnel today"
        />
        <StatCard
          label="Completed Tasks"
          value={metrics.completedTasks}
          variant="primary"
          icon={<i className="ph-duotone ph-check-square text-xl text-primary" />}
          description="Tasks marked done"
        />
        <StatCard
          label="Total Absent"
          value={metrics.totalAbsent}
          variant="rose"
          icon={<i className="ph-duotone ph-user-minus text-xl text-rose-600" />}
          description="Unexcused & on leave"
        />
        <StatCard
          label="Pending Tasks"
          value={metrics.pendingTasks}
          variant="warning"
          icon={<i className="ph-duotone ph-clock text-xl text-amber-600" />}
          description="Ongoing & queued items"
        />
      </StatsOverviewGrid>

      {/* ─── Daily Attendance Trends Visual Card ───────────────────────────── */}
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardHeader className="p-4 sm:p-5 pb-2 border-b flex flex-row items-center justify-between">
          <div className="flex items-center gap-2">
            <i className="ph ph-chart-bar text-primary text-lg" />
            <CardTitle className="text-sm font-semibold">Daily Attendance Trends</CardTitle>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <div className="flex items-center gap-1.5 font-medium">
              <span className="size-2.5 rounded bg-emerald-500" />
              <span>Present</span>
            </div>
            <div className="flex items-center gap-1.5 font-medium">
              <span className="size-2.5 rounded bg-rose-500" />
              <span>Absent</span>
            </div>
            <Select value={selectedYear} onValueChange={setSelectedYear}>
              <SelectTrigger className="h-7 text-xs w-24">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {yearOptions.map((y) => (
                  <SelectItem key={y} value={y}>
                    {y}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent className="p-4 sm:p-5 pt-3">
          <div className="grid grid-cols-6 sm:grid-cols-12 gap-1.5 text-center pt-2">
            {monthlyTrends.map((t: any) => {
              const presentH = Math.round((Number(t.present || 0) / maxTrendVal) * 90);
              const absentH = Math.round((Number(t.absent || 0) / maxTrendVal) * 90);

              return (
                <div key={t.month} className="flex flex-col items-center">
                  <div className="h-[95px] w-full flex items-end justify-center gap-0.5 pb-1">
                    <div
                      className="w-2 sm:w-2.5 bg-emerald-500 rounded-t-sm"
                      style={{ height: `${presentH}px` }}
                      title={`Present: ${t.present}`}
                    />
                    <div
                      className="w-2 sm:w-2.5 bg-rose-500 rounded-t-sm"
                      style={{ height: `${absentH}px` }}
                      title={`Absent: ${t.absent}`}
                    />
                  </div>
                  <span className="text-[10px] font-medium text-muted-foreground mt-0.5">
                    {t.month}
                  </span>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* ─── FilterToolbar with Search, Date Picker, Status, and Sort ──────── */}
      <FilterToolbar
        search={{
          value: search,
          onChange: setSearch,
          placeholder: 'Search employee by name, department, or email...',
        }}
        filters={
          <div className="flex flex-wrap items-center gap-2">
            {/* Date Picker */}
            <div className="flex items-center gap-1.5 bg-background border border-border/80 rounded-md px-2 h-8.5">
              <i className="ph ph-calendar text-muted-foreground text-sm shrink-0" />
              <DatePickerInput
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="bg-transparent border-0 text-xs focus:outline-hidden p-0 text-foreground"
              />
            </div>

            {/* Status Filter */}
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="h-8.5 text-xs w-32">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="present">Present</SelectItem>
                <SelectItem value="absent">Absent</SelectItem>
                <SelectItem value="late">Late</SelectItem>
                <SelectItem value="half_day">Half Day</SelectItem>
              </SelectContent>
            </Select>

            {/* Sort Order */}
            <Select value={sortOrder} onValueChange={(v: 'desc' | 'asc') => setSortOrder(v)}>
              <SelectTrigger className="h-8.5 text-xs w-32">
                <SelectValue placeholder="Sort" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="desc">Sort: Newest</SelectItem>
                <SelectItem value="asc">Sort: Oldest</SelectItem>
              </SelectContent>
            </Select>
          </div>
        }
        actions={
          <div className="text-xs text-muted-foreground font-medium">
            {filteredRecords.length} {filteredRecords.length === 1 ? 'record' : 'records'}
          </div>
        }
      />

      {/* ─── Daily Attendance Table ────────────────────────────────────────── */}
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
        <CardHeader className="p-4 sm:p-5 border-b bg-muted/20">
          <CardTitle className="text-sm font-semibold">Daily Attendance Log</CardTitle>
        </CardHeader>

        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6">
              <LoadingState variant="table" rows={6} message="Loading attendance records..." />
            </div>
          ) : filteredRecords.length === 0 ? (
            <div className="py-12">
              <EmptyState
                icon={FileText}
                title="No attendance records found"
                description={
                  search || statusFilter !== 'all'
                    ? 'Try adjusting your search terms or filters.'
                    : 'No employee attendance records logged for this date.'
                }
              />
            </div>
          ) : (
            <div className="overflow-x-auto border-t border-border/60">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50 hover:bg-muted/50">
                    <TableHead className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold p-3">
                      Employee Name
                    </TableHead>
                    <TableHead className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold p-3">
                      Date
                    </TableHead>
                    <TableHead className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold p-3">
                      Department
                    </TableHead>
                    <TableHead className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold p-3">
                      Working Hours
                    </TableHead>
                    <TableHead className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold p-3">
                      Tasks Completed
                    </TableHead>
                    <TableHead className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold p-3">
                      Status
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredRecords.map((r) => {
                    const isPresent = r.status === 'present';
                    const isAbsent = r.status === 'absent';
                    const isLate = r.status === 'late';

                    return (
                      <TableRow
                        key={r.id || r.email || r.name}
                        className="hover:bg-muted/40 transition-colors"
                      >
                        <TableCell className="p-3">
                          <div className="flex items-center gap-2.5">
                            <div className="size-8 rounded-full bg-primary/10 text-primary flex items-center justify-center font-semibold text-xs border border-primary/20">
                              {r.name?.charAt(0) || 'E'}
                            </div>
                            <div>
                              <div className="text-xs font-semibold text-foreground">
                                {r.name}
                              </div>
                              <span className="text-[11px] text-muted-foreground">
                                {r.email || r.position || '-'}
                              </span>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground p-3">
                          {fmtReportDate(r.date)}
                        </TableCell>
                        <TableCell className="text-xs font-medium text-foreground p-3">
                          {r.department || '-'}
                        </TableCell>
                        <TableCell className="text-xs tabular-nums text-muted-foreground p-3">
                          {r.hours ? `${r.hours} hrs` : '-'}
                        </TableCell>
                        <TableCell className="text-xs font-medium text-foreground p-3 max-w-xs">
                          <div>{r.tasksCompleted ?? '-'}</div>
                          {r.reportSummary && (
                            <p className="text-[11px] text-muted-foreground font-normal truncate mt-0.5" title={r.reportSummary}>
                              {r.reportSummary}
                            </p>
                          )}
                        </TableCell>
                        <TableCell className="p-3">
                          <Badge
                            variant="outline"
                            className={cn(
                              'text-[10px] px-2 py-0.5 font-medium gap-1',
                              isPresent &&
                                'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800',
                              isAbsent &&
                                'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-800',
                              isLate &&
                                'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-800',
                              !isPresent &&
                                !isAbsent &&
                                !isLate &&
                                'bg-blue-50 text-blue-700 border-blue-200'
                            )}
                          >
                            <span
                              className={cn(
                                'size-1.5 rounded-full',
                                isPresent && 'bg-emerald-500',
                                isAbsent && 'bg-rose-500',
                                isLate && 'bg-amber-500'
                              )}
                            />
                            <span className="capitalize">{r.status}</span>
                          </Badge>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
