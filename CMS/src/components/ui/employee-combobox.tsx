"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Input } from "./input";
import { Button } from "./button";
import { cn } from "@/lib/utils";
import { useIndianLocale } from "@/lib/i18n/indian-locales";
import { AlertCircle, Check, ChevronDown, Loader2, RefreshCw, Search, X } from "lucide-react";

export interface EmployeeOption {
  id: string;
  firstName: string;
  lastName: string;
  employeeCode?: string | null;
  email?: string | null;
  status?: string | null;
  department?: { name?: string } | null;
  designation?: { name?: string } | null;
}

export interface EmployeeComboboxProps {
  value?: string;
  onChange: (employeeId: string, employee?: EmployeeOption | null) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  id?: string;
  /** Optional explicit label for edit mode before employee record hydrates. */
  selectedLabel?: string;
  /** Defaults to false (active employees only). Set true only when workflow requires inactive/terminated employees. */
  includeInactive?: boolean;
  /** Optional synthetic "All Employees" option for filter bars (e.g. value="all"). */
  allOptionLabel?: string;
  allOptionValue?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}

interface EmployeePagePayload {
  items: EmployeeOption[];
  hasMore: boolean;
  total: number;
}

function formatEmployeeLabel(emp: EmployeeOption): string {
  const fullName = `${emp.firstName || ""} ${emp.lastName || ""}`.trim() || emp.email || emp.id;
  return emp.employeeCode ? `${fullName} (${emp.employeeCode})` : fullName;
}

const PAGE_SIZE = 25;

/**
 * FIX-042 (GAP-042): Hardened Async Server-Searching & Paginated EmployeeCombobox.
 * - Debounced server search (250ms) across name, code & email via bounded `/hr/employees`.
 * - Server-side pagination (`Load More`), active-only default filter, keyboard navigation,
 *   edit-mode selected employee hydration, error/retry UI, 44px tap targets, 16px text,
 *   and 6-language localization support.
 */
export function EmployeeCombobox({
  value,
  onChange,
  placeholder,
  disabled = false,
  className,
  id,
  selectedLabel,
  includeInactive = false,
  allOptionLabel,
  allOptionValue = "all",
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
}: EmployeeComboboxProps) {
  const { t } = useIndianLocale();
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [debounced, setDebounced] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [accumulated, setAccumulated] = React.useState<EmployeeOption[]>([]);
  const [highlightedIndex, setHighlightedIndex] = React.useState(0);
  const [pickedCache, setPickedCache] = React.useState<EmployeeOption | null>(null);
  const containerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      setDebounced(query.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  React.useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const {
    data: pagePayload,
    isFetching,
    isError,
    refetch,
  } = useQuery<EmployeePagePayload>({
    queryKey: ["employee-combobox", debounced, page, includeInactive],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(PAGE_SIZE),
      });
      if (debounced) params.set("search", debounced);
      if (!includeInactive) params.set("status", "active");

      const res = await api.get<{
        data?: EmployeeOption[] | { data?: EmployeeOption[]; total?: number; meta?: { total?: number; totalPages?: number } };
        total?: number;
        meta?: { total?: number; totalPages?: number; page?: number };
      }>(`/hr/employees?${params.toString()}`);

      const rawData = res?.data;
      const items: EmployeeOption[] = Array.isArray(rawData)
        ? rawData
        : Array.isArray(rawData?.data)
          ? rawData.data
          : [];
      const total =
        Number(res?.meta?.total ?? (rawData && !Array.isArray(rawData) ? rawData.meta?.total ?? rawData.total : undefined) ?? res?.total ?? items.length);
      const totalPages =
        Number(res?.meta?.totalPages ?? (rawData && !Array.isArray(rawData) ? rawData.meta?.totalPages : undefined) ?? Math.ceil(total / PAGE_SIZE));
      const hasMore = page < totalPages && items.length === PAGE_SIZE;

      return { items, hasMore, total };
    },
    enabled: open,
    staleTime: 30_000,
    retry: 1,
  });

  // Merge paginated server pages without mutating query cache
  const employees = React.useMemo(() => {
    const incoming = pagePayload?.items || [];
    if (page === 1) return incoming;
    const seen = new Set(accumulated.map((e) => e.id));
    const merged = [...accumulated];
    for (const item of incoming) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        merged.push(item);
      }
    }
    return merged;
  }, [page, pagePayload, accumulated]);

  // Hydrate selected employee in edit mode when `value` is not yet in loaded pages
  const isAllSelected = Boolean(allOptionLabel && value === allOptionValue);
  const needsHydration =
    Boolean(value) &&
    !isAllSelected &&
    !selectedLabel &&
    pickedCache?.id !== value &&
    !employees.some((e) => e.id === value);

  const { data: hydratedEmployee } = useQuery<EmployeeOption | null>({
    queryKey: ["employee-combobox-selected", value],
    queryFn: async () => {
      if (!value) return null;
      try {
        const res = await api.get<{ data?: EmployeeOption; employee?: EmployeeOption } & Partial<EmployeeOption>>(
          `/hr/employees/${encodeURIComponent(value)}`
        );
        const emp = res?.data || res?.employee || (res?.id ? (res as EmployeeOption) : null);
        return emp?.id ? emp : null;
      } catch {
        return null;
      }
    },
    enabled: needsHydration,
    staleTime: 60_000,
    retry: false,
  });

  const selected = React.useMemo(() => {
    if (!value || isAllSelected) return null;
    return (
      employees.find((e) => e.id === value) ||
      (pickedCache?.id === value ? pickedCache : null) ||
      (hydratedEmployee?.id === value ? hydratedEmployee : null)
    );
  }, [employees, pickedCache, hydratedEmployee, value, isAllSelected]);

  const resolvedPlaceholder =
    placeholder || t("employees.searchPlaceholder", "Search employee by name, code, or email...");

  const displayText = isAllSelected
    ? allOptionLabel
    : selected
      ? formatEmployeeLabel(selected)
      : selectedLabel
        ? selectedLabel
        : value
          ? `Selected (${value.slice(0, 8)}...)`
          : resolvedPlaceholder;

  const handleSelect = (emp: EmployeeOption) => {
    setPickedCache(emp);
    onChange(emp.id, emp);
    setOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!open) return;
    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightedIndex((prev) => Math.min(Math.max(employees.length - 1, 0), prev + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightedIndex((prev) => Math.max(0, prev - 1));
    } else if (e.key === "Enter" && employees[highlightedIndex]) {
      e.preventDefault();
      handleSelect(employees[highlightedIndex]);
    }
  };

  const hasClearableValue = Boolean(value) && !isAllSelected && !disabled;

  return (
    <div ref={containerRef} className={cn("relative w-full", className)} onKeyDown={handleKeyDown}>
      <Button
        id={id}
        type="button"
        variant="outline"
        role="combobox"
        aria-expanded={open}
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        disabled={disabled}
        onClick={() => {
          setOpen((o) => !o);
          setHighlightedIndex(0);
        }}
        className="w-full min-h-11 justify-between font-normal text-base px-3.5"
      >
        <span className={cn("truncate", !selected && !isAllSelected && !selectedLabel && !value && "text-muted-foreground")}>
          {displayText}
        </span>
        <span className="flex items-center gap-1 shrink-0">
          {hasClearableValue ? (
            <span
              role="button"
              tabIndex={0}
              aria-label="Clear employee selection"
              onClick={(e) => {
                e.stopPropagation();
                setPickedCache(null);
                onChange(allOptionLabel ? allOptionValue : "", null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  e.stopPropagation();
                  setPickedCache(null);
                  onChange(allOptionLabel ? allOptionValue : "", null);
                }
              }}
              className="p-1 rounded hover:bg-muted"
            >
              <X className="size-4 text-muted-foreground" />
            </span>
          ) : null}
          <ChevronDown className="size-4 opacity-60" />
        </span>
      </Button>

      {open ? (
        <div className="absolute z-50 mt-1 w-full rounded-lg border border-border bg-popover text-popover-foreground shadow-lg p-2 space-y-2">
          <div className="relative">
            <Search className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setAccumulated([]);
                setHighlightedIndex(0);
              }}
              placeholder={resolvedPlaceholder}
              className="pl-9 min-h-11 text-base"
              autoFocus
            />
          </div>

          <div className="max-h-64 overflow-y-auto divide-y divide-border/50" role="listbox">
            {allOptionLabel && !debounced && (
              <button
                type="button"
                role="option"
                aria-selected={isAllSelected}
                onClick={() => {
                  setPickedCache(null);
                  onChange(allOptionValue, null);
                  setOpen(false);
                }}
                className={cn(
                  "w-full min-h-11 px-3 py-2 text-left flex items-center justify-between gap-2 rounded-md text-base hover:bg-accent transition-colors",
                  isAllSelected && "bg-accent/70 font-medium"
                )}
              >
                <span className="truncate text-foreground">{allOptionLabel}</span>
                {isAllSelected ? <Check className="size-4 text-primary shrink-0" /> : null}
              </button>
            )}

            {isError ? (
              <div className="py-4 px-3 text-center space-y-2">
                <div className="flex items-center justify-center gap-1.5 text-sm text-red-700 dark:text-red-400">
                  <AlertCircle className="size-4" />
                  <span>{t("notify.error", "Something went wrong. Please try again.")}</span>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="min-h-11"
                  onClick={() => refetch()}
                >
                  <RefreshCw className="size-3.5 mr-1.5" />
                  {t("action.retry", "Retry")}
                </Button>
              </div>
            ) : isFetching && employees.length === 0 ? (
              <div className="py-4 flex items-center justify-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" />
                <span>{t("employees.searching", "Searching employees...")}</span>
              </div>
            ) : employees.length === 0 ? (
              <div className="py-4 text-center text-sm text-muted-foreground">
                {t("employees.noMatches", "No matching employees found.")}
              </div>
            ) : (
              <>
                {employees.map((emp, idx) => {
                  const isSelected = emp.id === value;
                  const isHighlighted = idx === highlightedIndex;
                  return (
                    <button
                      key={emp.id}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setHighlightedIndex(idx)}
                      onClick={() => handleSelect(emp)}
                      className={cn(
                        "w-full min-h-11 px-3 py-2 text-left flex items-center justify-between gap-2 rounded-md text-base hover:bg-accent transition-colors",
                        (isSelected || isHighlighted) && "bg-accent/70",
                        isSelected && "font-medium"
                      )}
                    >
                      <div className="min-w-0">
                        <div className="truncate text-foreground">
                          {emp.firstName} {emp.lastName}
                        </div>
                        <div className="truncate text-xs text-muted-foreground">
                          {[emp.employeeCode, emp.department?.name, emp.email].filter(Boolean).join(" · ")}
                        </div>
                      </div>
                      {isSelected ? <Check className="size-4 text-primary shrink-0" /> : null}
                    </button>
                  );
                })}

                {pagePayload?.hasMore && (
                  <div className="pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isFetching}
                      className="w-full min-h-11 text-sm"
                      onClick={() => {
                        setAccumulated(employees);
                        setPage((p) => p + 1);
                      }}
                    >
                      {isFetching ? <Loader2 className="size-4 animate-spin mr-1.5" /> : null}
                      {t("action.loadMore", "Load More")}
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
