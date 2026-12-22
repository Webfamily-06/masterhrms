'use client';

import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/system-states";

interface ColleagueItem {
  id: string;
  userId?: string | null;
  employeeCode?: string | null;
  firstName: string;
  lastName: string;
  fullName?: string;
  email?: string | null;
  phone?: string | null;
  position?: string | null;
  status?: string;
  avatarUrl?: string | null;
  department?: { id: string; name: string } | null;
  branch?: { id: string; name: string } | null;
  designation?: { id: string; name: string } | null;
  manager?: { id: string; firstName: string; lastName: string } | null;
}

export default function EmployeeColleagueDirectoryPage() {
  const [search, setSearch] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("all");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");

  const { data, isLoading, refetch } = useQuery<ColleagueItem[]>({
    queryKey: ["me-colleague-directory", search, departmentFilter],
    queryFn: async () => {
      const qs = new URLSearchParams({ limit: "100" });
      if (search.trim()) qs.set("search", search.trim());
      if (departmentFilter !== "all") qs.set("departmentId", departmentFilter);
      const res: any = await api.get(`/v1/me/employees?${qs.toString()}`);
      const rows = res?.data || res?.items || (Array.isArray(res) ? res : []);
      return Array.isArray(rows) ? rows : [];
    },
    staleTime: 30_000,
  });

  const colleagues = data || [];

  const departments = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of colleagues) {
      if (c.department?.id && c.department?.name) {
        map.set(c.department.id, c.department.name);
      }
    }
    return Array.from(map.entries());
  }, [colleagues]);

  const initials = (c: ColleagueItem) => {
    const f = (c.firstName || "").trim()[0] || "";
    const l = (c.lastName || "").trim()[0] || "";
    return (f + l).toUpperCase() || "EM";
  };

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Colleague Directory"
        description="Browse active teammates across departments and branches. Read-only directory with privacy protection."
        actions={
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg border border-border/80 bg-card p-0.5">
              <Button
                type="button"
                size="sm"
                variant={viewMode === "grid" ? "primary" : "ghost"}
                onClick={() => setViewMode("grid")}
                className="h-7 px-2.5 text-xs"
              >
                <i className="ph ph-squares-four mr-1" />
                Grid
              </Button>
              <Button
                type="button"
                size="sm"
                variant={viewMode === "list" ? "primary" : "ghost"}
                onClick={() => setViewMode("list")}
                className="h-7 px-2.5 text-xs"
              >
                <i className="ph ph-list-bullets mr-1" />
                List
              </Button>
            </div>
            <Button type="button" size="sm" variant="outline" onClick={() => refetch()}>
              <i className="ph ph-arrows-clockwise mr-1.5" />
              Refresh
            </Button>
          </div>
        }
      />

      {/* Search & Filter Toolbar */}
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardContent className="p-4 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <i className="ph ph-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search colleagues by name, email, role, or employee code..."
              className="pl-9 h-9 text-sm"
            />
          </div>
          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            aria-label="Filter by department"
            className="h-9 rounded-lg border border-border bg-background px-3 text-sm text-foreground"
          >
            <option value="all">All Departments</option>
            {departments.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
          <Badge variant="soft" className="text-xs px-2.5 py-1">
            {colleagues.length} Active {colleagues.length === 1 ? "Colleague" : "Colleagues"}
          </Badge>
        </CardContent>
      </Card>

      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Card key={i} className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-5 space-y-3 animate-pulse">
                <div className="flex items-center gap-3">
                  <div className="size-12 rounded-full bg-muted" />
                  <div className="space-y-1.5 flex-1">
                    <div className="h-3.5 bg-muted rounded w-3/4" />
                    <div className="h-3 bg-muted rounded w-1/2" />
                  </div>
                </div>
                <div className="h-3 bg-muted rounded w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : colleagues.length === 0 ? (
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-6">
            <EmptyState
              illustration="teams"
              title="No colleagues matched your search"
              description="Try clearing the search text or switching the department filter."
            />
          </CardContent>
        </Card>
      ) : viewMode === "grid" ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {colleagues.map((c) => {
            const fullName = c.fullName || `${c.firstName || ""} ${c.lastName || ""}`.trim();
            const roleLabel = c.designation?.name || c.position || "Team Member";
            return (
              <Card
                key={c.id}
                className="border border-border/80 rounded-xl bg-card shadow-xs hover:border-primary/40 transition-colors"
              >
                <CardContent className="p-5 space-y-3.5">
                  <div className="flex items-start gap-3">
                    {c.avatarUrl ? (
                      <img
                        src={c.avatarUrl}
                        alt={fullName}
                        className="size-12 rounded-full object-cover border border-border shrink-0"
                        loading="lazy"
                      />
                    ) : (
                      <div className="size-12 rounded-full bg-primary/10 text-primary border border-primary/20 flex items-center justify-center text-sm font-bold shrink-0">
                        {initials(c)}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-semibold text-foreground truncate">{fullName}</h3>
                      <p className="text-xs text-muted-foreground truncate">{roleLabel}</p>
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {c.department?.name ? (
                          <Badge variant="soft" className="text-[10px]">
                            {c.department.name}
                          </Badge>
                        ) : null}
                        {c.branch?.name ? (
                          <Badge variant="info" className="text-[10px]">
                            {c.branch.name}
                          </Badge>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5 pt-2 border-t border-border/60 text-xs text-muted-foreground">
                    {c.email ? (
                      <div className="flex items-center gap-2 truncate">
                        <i className="ph ph-envelope-simple text-sm shrink-0" />
                        <a href={`mailto:${c.email}`} className="truncate hover:text-primary">
                          {c.email}
                        </a>
                      </div>
                    ) : null}
                    {c.phone ? (
                      <div className="flex items-center gap-2 truncate">
                        <i className="ph ph-phone text-sm shrink-0" />
                        <a href={`tel:${c.phone}`} className="truncate hover:text-primary">
                          {c.phone}
                        </a>
                      </div>
                    ) : null}
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <Link href={`/me/chat?userId=${encodeURIComponent(c.userId || c.id)}`} className="flex-1">
                      <Button type="button" size="sm" variant="outline" className="w-full text-xs">
                        <i className="ph ph-chat-circle-dots mr-1.5" />
                        Message
                      </Button>
                    </Link>
                    {c.email ? (
                      <a href={`mailto:${c.email}`}>
                        <Button type="button" size="sm" variant="ghost" className="h-8 px-2.5" aria-label="Email colleague">
                          <i className="ph ph-envelope-simple text-base" />
                        </Button>
                      </a>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border/80">
                  <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">
                    Employee
                  </th>
                  <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">
                    Department
                  </th>
                  <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">
                    Branch
                  </th>
                  <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">
                    Contact
                  </th>
                  <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">
                    Connect
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {colleagues.map((c) => {
                  const fullName = c.fullName || `${c.firstName || ""} ${c.lastName || ""}`.trim();
                  return (
                    <tr key={c.id} className="hover:bg-muted/40 transition-colors">
                      <td className="p-3">
                        <div className="flex items-center gap-2.5">
                          {c.avatarUrl ? (
                            <img src={c.avatarUrl} alt={fullName} className="size-8 rounded-full object-cover" loading="lazy" />
                          ) : (
                            <div className="size-8 rounded-full bg-primary/10 text-primary flex items-center justify-center text-xs font-bold">
                              {initials(c)}
                            </div>
                          )}
                          <div>
                            <div className="font-medium text-foreground">{fullName}</div>
                            <div className="text-xs text-muted-foreground">
                              {c.designation?.name || c.position || "Team Member"}
                              {c.employeeCode ? ` • ${c.employeeCode}` : ""}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="p-3 text-xs text-muted-foreground">{c.department?.name || "—"}</td>
                      <td className="p-3 text-xs text-muted-foreground">{c.branch?.name || "—"}</td>
                      <td className="p-3 text-xs text-muted-foreground">
                        <div>{c.email || "—"}</div>
                        {c.phone ? <div className="text-[11px]">{c.phone}</div> : null}
                      </td>
                      <td className="p-3 text-right">
                        <Link href={`/me/chat?userId=${encodeURIComponent(c.userId || c.id)}`}>
                          <Button type="button" size="xs" variant="outline">
                            <i className="ph ph-chat-circle-dots mr-1" />
                            Chat
                          </Button>
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
