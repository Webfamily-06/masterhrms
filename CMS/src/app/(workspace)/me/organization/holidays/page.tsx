"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { format } from "date-fns";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Calendar, MapPin, Search, RefreshCw, ChevronLeft, ChevronRight, LayoutGrid, Table as TableIcon, CalendarClock } from "lucide-react";

const MONTH_CHIPS = [
  { key: "all", label: "All" },
  { key: "1", label: "Jan" },
  { key: "2", label: "Feb" },
  { key: "3", label: "Mar" },
  { key: "4", label: "Apr" },
  { key: "5", label: "May" },
  { key: "6", label: "Jun" },
  { key: "7", label: "Jul" },
  { key: "8", label: "Aug" },
  { key: "9", label: "Sep" },
  { key: "10", label: "Oct" },
  { key: "11", label: "Nov" },
  { key: "12", label: "Dec" },
] as const;

interface UpcomingEventItem {
  id: string;
  title: string;
  description?: string | null;
  startDate: string;
  endDate?: string;
  category?: string;
  location?: string | null;
  allDay?: boolean;
}

interface HolidayItem {
  id: string;
  name: string;
  date: string;
  type: string;
  year: number;
  description?: string | null;
  branch?: { id: string; name: string } | null;
  branchName?: string;
  branchNames?: string[];
  branchIds?: string[];
}

function formatHolidayDate(val?: string) {
  if (!val) return "—";
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? String(val).slice(0, 10) : format(d, "EEE, dd MMM yyyy");
}

function resolveBranchLabel(h: HolidayItem): string {
  if (h.branchName && h.branchName.trim()) return h.branchName;
  if (Array.isArray(h.branchNames) && h.branchNames.length > 0) return h.branchNames.join(", ");
  if (h.branch?.name) return h.branch.name;
  return "All Branches";
}

export default function MeHolidaysPage() {
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState<string>(String(currentYear));
  const [monthFilter, setMonthFilter] = useState<string>("all");
  const [activeTab, setActiveTab] = useState<"holidays" | "events">("holidays");
  const [layoutMode, setLayoutMode] = useState<"cards" | "table">("cards");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [search, setSearch] = useState<string>("");
  const [page, setPage] = useState<number>(1);
  const limit = 24;

  // Wave FS-1: Server-side search, month, type, year, monthCounts & upcomingEvents parity with Mobile
  const { data: payload, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["me-org-holidays", year, monthFilter, typeFilter, search, page],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/me/organization/holidays", {
        params: {
          year: year === "all" ? "all" : Number(year),
          month: monthFilter !== "all" ? Number(monthFilter) : undefined,
          type: typeFilter !== "all" ? typeFilter : undefined,
          search: search.trim() || undefined,
          includeEvents: "true",
          page,
          limit,
          sortBy: "date",
          sortOrder: "asc",
        },
      });
      const list = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
      return {
        data: list as HolidayItem[],
        total: Number(res?.total ?? list.length),
        totalPages: Number(res?.totalPages ?? 1),
        monthCounts: (res?.monthCounts && typeof res.monthCounts === "object" ? res.monthCounts : {}) as Record<string, number>,
        upcomingCount: Number(res?.upcomingCount ?? list.length),
        upcomingEvents: (Array.isArray(res?.upcomingEvents) ? res.upcomingEvents : []) as UpcomingEventItem[],
      };
    },
    staleTime: 30_000,
  });

  const holidays = payload?.data || [];
  const total = payload?.total || 0;
  const totalPages = payload?.totalPages || 1;
  const monthCounts = payload?.monthCounts || {};
  const upcomingEvents = payload?.upcomingEvents || [];

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Company Holidays"
        description="View upcoming public, national, and regional holidays applicable to your workplace branch."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter holiday year"
              value={year}
              onChange={(e) => {
                setYear(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-lg border border-input bg-background px-3 text-xs font-medium"
            >
              <option value={String(currentYear - 1)}>Year {currentYear - 1}</option>
              <option value={String(currentYear)}>Year {currentYear}</option>
              <option value={String(currentYear + 1)}>Year {currentYear + 1}</option>
              <option value="all">All Years</option>
            </select>
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              disabled={isFetching}
              className="h-9 text-xs gap-1.5"
            >
              <RefreshCw className={`size-3.5 ${isFetching ? "animate-spin" : ""}`} />
              Refresh
            </Button>
          </div>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-xl border border-border bg-muted/40 p-1">
          <button
            type="button"
            onClick={() => setActiveTab("holidays")}
            className={`min-h-11 px-4 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
              activeTab === "holidays"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Holidays ({total})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("events")}
            className={`min-h-11 px-4 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
              activeTab === "events"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Upcoming Events ({upcomingEvents.length})
          </button>
        </div>

        {activeTab === "holidays" && (
          <div className="inline-flex items-center gap-1 rounded-xl border border-border bg-muted/40 p-1">
            <button
              type="button"
              onClick={() => setLayoutMode("cards")}
              className={`min-h-11 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                layoutMode === "cards" ? "bg-background text-foreground shadow-xs" : "text-muted-foreground"
              }`}
            >
              <LayoutGrid className="size-4" />
              Cards
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode("table")}
              className={`min-h-11 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                layoutMode === "table" ? "bg-background text-foreground shadow-xs" : "text-muted-foreground"
              }`}
            >
              <TableIcon className="size-4" />
              Table
            </button>
          </div>
        )}
      </div>

      {activeTab === "events" ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <CalendarClock className="size-4 text-primary" />
              Upcoming Workspace Events ({upcomingEvents.length})
            </CardTitle>
            <CardDescription className="text-xs">
              Scheduled meetings and organization-wide calendar milestones.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {isLoading ? (
              <div className="py-10 text-center text-sm text-muted-foreground">Loading upcoming events...</div>
            ) : upcomingEvents.length === 0 ? (
              <div className="py-10 text-center text-sm text-muted-foreground">
                No upcoming calendar events found.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {upcomingEvents.map((ev) => (
                  <div key={ev.id} className="rounded-xl border border-border/80 p-4 flex items-start gap-3">
                    <div className="rounded-lg bg-primary/10 text-primary px-3 py-2 text-center shrink-0">
                      <div className="text-base font-bold tabular-nums">
                        {format(new Date(ev.startDate), "dd")}
                      </div>
                      <div className="text-[11px] font-semibold uppercase">
                        {format(new Date(ev.startDate), "MMM")}
                      </div>
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="font-semibold text-sm text-foreground">{ev.title}</div>
                      <div className="text-xs text-muted-foreground">
                        {formatHolidayDate(ev.startDate)} · {ev.location || ev.category || "Workspace"}
                      </div>
                      {ev.description ? (
                        <p className="text-xs text-muted-foreground line-clamp-2">{ev.description}</p>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
      <Card>
        <CardHeader className="space-y-4 pb-4">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Calendar className="size-4 text-primary" />
                Holiday Calendar ({total})
              </CardTitle>
              <CardDescription className="text-xs">
                Showing holidays filtered by year, month, category, and your assigned office branch.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-60">
                <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search holiday name..."
                  className="pl-9 h-11 text-base"
                />
              </div>
              <select
                aria-label="Filter holiday type"
                value={typeFilter}
                onChange={(e) => {
                  setTypeFilter(e.target.value);
                  setPage(1);
                }}
                className="h-11 rounded-lg border border-input bg-background px-3 text-sm font-medium"
              >
                <option value="all">All Categories</option>
                <option value="National">National Holiday</option>
                <option value="Public">Public Holiday</option>
                <option value="Company">Company Holiday</option>
                <option value="Optional">Optional / Restricted</option>
                <option value="Religious">Religious</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {MONTH_CHIPS.map((m) => {
              const count = m.key === "all" ? total : monthCounts[m.key];
              const active = monthFilter === m.key;
              return (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => {
                    setMonthFilter(m.key);
                    setPage(1);
                  }}
                  className={`min-h-11 px-3.5 rounded-full text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
                    active
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-background text-foreground border-border hover:border-primary/40"
                  }`}
                >
                  <span>{m.label}</span>
                  {typeof count === "number" && count > 0 ? (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[11px] tabular-nums ${
                        active ? "bg-white/20 text-primary-foreground" : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {count}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </CardHeader>

        <CardContent className={layoutMode === "cards" ? "p-4 pt-0" : "p-0"}>
          {isLoading ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              Loading holiday calendar...
            </div>
          ) : holidays.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              No holidays found matching your selected filters.
            </div>
          ) : layoutMode === "cards" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {holidays.map((h) => {
                const dt = h.date ? new Date(h.date) : null;
                const validDt = dt && !Number.isNaN(dt.getTime());
                return (
                  <div
                    key={h.id}
                    className="rounded-xl border border-border/80 bg-card p-4 flex flex-col justify-between gap-3 hover:border-primary/40 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="rounded-lg bg-primary/10 text-primary px-3 py-2 text-center shrink-0">
                        <div className="text-lg font-bold tabular-nums leading-tight">
                          {validDt ? format(dt, "dd") : "--"}
                        </div>
                        <div className="text-[11px] font-semibold uppercase">
                          {validDt ? format(dt, "MMM") : "---"}
                        </div>
                      </div>
                      <Badge variant="secondary" className="capitalize text-xs">
                        {h.type || "Public"}
                      </Badge>
                    </div>
                    <div className="space-y-1">
                      <div className="font-semibold text-base text-foreground">{h.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {validDt ? format(dt, "EEEE, dd MMM yyyy") : formatHolidayDate(h.date)}
                      </div>
                      {h.description ? (
                        <p className="text-xs text-muted-foreground line-clamp-2">{h.description}</p>
                      ) : null}
                    </div>
                    <div className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground pt-1 border-t border-border/50">
                      <MapPin className="size-3.5 text-primary/70 shrink-0" />
                      {resolveBranchLabel(h)}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12">#</TableHead>
                    <TableHead>Holiday</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Applicable Branch</TableHead>
                    <TableHead>Notes</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {holidays.map((h, idx) => (
                    <TableRow key={h.id}>
                      <TableCell className="text-muted-foreground tabular-nums">
                        {(page - 1) * limit + idx + 1}
                      </TableCell>
                      <TableCell className="font-semibold text-sm">{h.name}</TableCell>
                      <TableCell className="text-sm tabular-nums">{formatHolidayDate(h.date)}</TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="capitalize text-xs">
                          {h.type || "Public"}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
                          <MapPin className="size-3.5 text-primary/70 shrink-0" />
                          {resolveBranchLabel(h)}
                        </span>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground max-w-xs truncate">
                        {h.description || "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          {totalPages > 1 && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-border/60 text-xs">
              <span className="text-muted-foreground">
                Page {page} of {totalPages} ({total} holidays)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="h-8 text-xs gap-1"
                >
                  <ChevronLeft className="size-3.5" />
                  Prev
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="h-8 text-xs gap-1"
                >
                  Next
                  <ChevronRight className="size-3.5" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
      )}
    </div>
  );
}
