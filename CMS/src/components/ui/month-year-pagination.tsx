"use client";

import * as React from "react";
import { format } from "date-fns";
import { ChevronLeft, ChevronRight, Calendar } from "lucide-react";
import { Button } from "@/components/ui/button";

export const MONTH_OPTIONS = [
  { value: "ALL", label: "All Months" },
  { value: "1", label: "January" },
  { value: "2", label: "February" },
  { value: "3", label: "March" },
  { value: "4", label: "April" },
  { value: "5", label: "May" },
  { value: "6", label: "June" },
  { value: "7", label: "July" },
  { value: "8", label: "August" },
  { value: "9", label: "September" },
  { value: "10", label: "October" },
  { value: "11", label: "November" },
  { value: "12", label: "December" },
] as const;

export function getMonthYearKey(dateInput?: string | Date | null): { key: string; label: string; sortTs: number } {
  const d = dateInput ? new Date(dateInput) : new Date();
  if (Number.isNaN(d.getTime())) {
    return { key: "unknown", label: "Other Dates", sortTs: 0 };
  }
  const year = d.getFullYear();
  const month = d.getMonth() + 1;
  return {
    key: `${year}-${String(month).padStart(2, "0")}`,
    label: format(d, "MMMM yyyy"),
    sortTs: new Date(year, month - 1, 1).getTime(),
  };
}

export function groupItemsByMonthYear<T>(
  items: T[],
  getDate: (item: T) => string | Date | null | undefined
): Array<{ key: string; label: string; items: T[] }> {
  const map = new Map<string, { key: string; label: string; sortTs: number; items: T[] }>();
  for (const item of items) {
    const info = getMonthYearKey(getDate(item));
    const bucket = map.get(info.key);
    if (bucket) {
      bucket.items.push(item);
    } else {
      map.set(info.key, { ...info, items: [item] });
    }
  }
  return Array.from(map.values())
    .sort((a, b) => b.sortTs - a.sortTs)
    .map(({ key, label, items: groupItems }) => ({ key, label, items: groupItems }));
}

export function extractAvailableYears(
  dates: Array<string | Date | null | undefined>,
  includeCurrentYear = true
): string[] {
  const years = new Set<string>();
  if (includeCurrentYear) {
    years.add(String(new Date().getFullYear()));
  }
  for (const dt of dates) {
    if (!dt) continue;
    const d = new Date(dt);
    if (!Number.isNaN(d.getTime())) {
      years.add(String(d.getFullYear()));
    }
  }
  return Array.from(years).sort((a, b) => Number(b) - Number(a));
}

export function matchesMonthYearFilter(
  dateInput: string | Date | null | undefined,
  yearFilter: string,
  monthFilter: string
): boolean {
  if (yearFilter === "ALL" && monthFilter === "ALL") return true;
  if (!dateInput) return false;
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return false;
  if (yearFilter !== "ALL" && String(d.getFullYear()) !== yearFilter) return false;
  if (monthFilter !== "ALL" && String(d.getMonth() + 1) !== monthFilter) return false;
  return true;
}

export function MonthYearFilterBar({
  yearFilter,
  monthFilter,
  availableYears,
  onYearChange,
  onMonthChange,
}: {
  yearFilter: string;
  monthFilter: string;
  availableYears: string[];
  onYearChange: (year: string) => void;
  onMonthChange: (month: string) => void;
}) {
  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted-foreground mr-0.5">
        <Calendar className="size-3.5" />
        Period:
      </span>
      <select
        aria-label="Filter by Year"
        value={yearFilter}
        onChange={(e) => onYearChange(e.target.value)}
        className="h-8 rounded-md border border-input bg-background px-2 text-xs font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
      >
        <option value="ALL">All Years</option>
        {availableYears.map((yr) => (
          <option key={yr} value={yr}>
            {yr}
          </option>
        ))}
      </select>
      <select
        aria-label="Filter by Month"
        value={monthFilter}
        onChange={(e) => onMonthChange(e.target.value)}
        className="h-8 rounded-md border border-input bg-background px-2 text-xs font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
      >
        {MONTH_OPTIONS.map((m) => (
          <option key={m.value} value={m.value}>
            {m.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function TablePaginationBar({
  page,
  pageSize,
  totalItems,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 15, 25, 50],
  itemLabel = "records",
}: {
  page: number;
  pageSize: number;
  totalItems: number;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange?: (nextSize: number) => void;
  pageSizeOptions?: number[];
  itemLabel?: string;
}) {
  if (totalItems <= 0) return null;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * pageSize + 1;
  const end = Math.min(safePage * pageSize, totalItems);

  const visiblePages: number[] = [];
  const startPage = Math.max(1, safePage - 2);
  const endPage = Math.min(totalPages, startPage + 4);
  for (let p = Math.max(1, endPage - 4); p <= endPage; p++) {
    visiblePages.push(p);
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 bg-muted/20 px-4 py-3 text-xs text-muted-foreground">
      <div className="flex flex-wrap items-center gap-3">
        <span>
          Showing <strong className="text-foreground">{start}</strong>–
          <strong className="text-foreground">{end}</strong> of{" "}
          <strong className="text-foreground">{totalItems}</strong> {itemLabel}
        </span>
        {onPageSizeChange && (
          <label className="inline-flex items-center gap-1.5">
            <span>Rows:</span>
            <select
              aria-label="Rows per page"
              value={String(pageSize)}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="h-7 rounded-md border border-input bg-background px-1.5 text-xs font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            >
              {pageSizeOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className="flex items-center gap-1">
        <Button
          size="xs"
          variant="outline"
          disabled={safePage <= 1}
          onClick={() => onPageChange(Math.max(1, safePage - 1))}
          className="h-7 px-2 gap-1"
        >
          <ChevronLeft className="size-3.5" />
          Prev
        </Button>
        {visiblePages.map((p) => (
          <Button
            key={p}
            size="xs"
            variant={p === safePage ? "default" : "outline"}
            onClick={() => onPageChange(p)}
            className="h-7 w-7 p-0 text-xs tabular-nums"
          >
            {p}
          </Button>
        ))}
        <Button
          size="xs"
          variant="outline"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
          className="h-7 px-2 gap-1"
        >
          Next
          <ChevronRight className="size-3.5" />
        </Button>
      </div>
    </div>
  );
}
