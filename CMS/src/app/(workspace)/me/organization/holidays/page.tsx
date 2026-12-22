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
import { Calendar, MapPin, Search, RefreshCw, ChevronLeft, ChevronRight } from "lucide-react";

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
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [search, setSearch] = useState<string>("");
  const [page, setPage] = useState<number>(1);
  const limit = 20;

  // M-P1-14: Real server-side search, type, year & pagination + resolved branch names
  const { data: payload, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["me-org-holidays", year, typeFilter, search, page],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/me/organization/holidays", {
        params: {
          year: year === "all" ? "all" : Number(year),
          type: typeFilter !== "all" ? typeFilter : undefined,
          search: search.trim() || undefined,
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
      };
    },
    staleTime: 30_000,
  });

  const holidays = payload?.data || [];
  const total = payload?.total || 0;
  const totalPages = payload?.totalPages || 1;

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

      <Card>
        <CardHeader className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 pb-4">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <Calendar className="size-4 text-primary" />
              Holiday Calendar ({total})
            </CardTitle>
            <CardDescription className="text-xs">
              Showing holidays filtered by year, category, and your assigned office branch.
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
                className="pl-9 h-9 text-xs"
              />
            </div>
            <select
              aria-label="Filter holiday type"
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-lg border border-input bg-background px-3 text-xs font-medium"
            >
              <option value="all">All Categories</option>
              <option value="National">National Holiday</option>
              <option value="Public">Public Holiday</option>
              <option value="Company">Company Holiday</option>
              <option value="Optional">Optional / Restricted</option>
              <option value="Religious">Religious</option>
            </select>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {isLoading ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              Loading holiday calendar...
            </div>
          ) : holidays.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              No holidays found matching your selected filters.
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
    </div>
  );
}
