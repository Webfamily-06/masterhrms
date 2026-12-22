'use client';

import { useState, useMemo } from "react";
import { Link } from "@/src/lib/router-compat";
import { useQuery } from "@tanstack/react-query";
import { api, unwrapArray } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { FilterToolbar } from "@/components/ui/filter-toolbar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Users,
  Building,
  Mail,
  Briefcase,
  CheckCircle2,
  Phone,
} from "lucide-react";

interface TeamMember {
  id: string;
  fullName?: string;
  firstName?: string;
  lastName?: string;
  employeeCode?: string;
  email?: string;
  phone?: string;
  position?: string;
  department?: { id: string; name: string };
  branch?: { id: string; name: string };
  designation?: { id: string; name: string };
  status?: string;
}

function MyTeamPage() {
  const [search, setSearch] = useState("");

  // M-P1-13: Strictly load authenticated employee's actual direct reports (NEVER fall back to company directory)
  const { data: directReports = [], isLoading } = useQuery<TeamMember[]>({
    queryKey: ["my-team-direct-reports"],
    queryFn: async () => {
      try {
        const res = await api.get("/api/v1/me/team");
        return unwrapArray<TeamMember>(res);
      } catch {
        return [];
      }
    },
  });

  const filteredReports = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return directReports;
    return directReports.filter((emp) => {
      const name = (emp.fullName || `${emp.firstName || ""} ${emp.lastName || ""}`).toLowerCase();
      return (
        name.includes(q) ||
        String(emp.employeeCode || "").toLowerCase().includes(q) ||
        String(emp.email || "").toLowerCase().includes(q) ||
        String(emp.department?.name || "").toLowerCase().includes(q) ||
        String(emp.designation?.name || emp.position || "").toLowerCase().includes(q)
      );
    });
  }, [directReports, search]);

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <PageHeader
          title="My Team"
          description="Manage and review your direct reports, attendance statuses, and performance overview."
        />
        <div className="flex items-center gap-2">
          <Link to="/me/team/hub">
            <Button size="sm" variant="outline" className="gap-1.5 h-9 font-semibold text-xs">
              <Users className="size-3.5" />
              Manager Hub
            </Button>
          </Link>
          <Link to="/me/approvals">
            <Button size="sm" className="gap-1.5 h-9 font-semibold text-xs">
              <CheckCircle2 className="size-3.5" />
              Team Approvals
            </Button>
          </Link>
        </div>
      </div>

      {directReports.length > 0 && (
        <FilterToolbar
          searchPlaceholder="Search direct reports by name, code, or department..."
          searchQuery={search}
          onSearchChange={setSearch}
        />
      )}

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <Card key={i} className="animate-pulse">
              <CardContent className="p-5 h-36" />
            </Card>
          ))}
        </div>
      ) : directReports.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="p-10 text-center text-muted-foreground flex flex-col items-center gap-3">
            <div className="size-12 rounded-full bg-muted flex items-center justify-center">
              <Users className="size-6 text-muted-foreground/70" />
            </div>
            <div className="space-y-1 max-w-md">
              <p className="font-semibold text-base text-foreground">
                You currently have no direct reports
              </p>
              <p className="text-xs text-muted-foreground">
                Team members who report directly to you will appear here automatically once assigned in HR. To browse colleagues across the company, visit the Colleague Directory.
              </p>
            </div>
            <Link to="/me/employees">
              <Button variant="outline" size="sm" className="mt-1 text-xs">
                View Colleague Directory
              </Button>
            </Link>
          </CardContent>
        </Card>
      ) : filteredReports.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="p-8 text-center text-muted-foreground flex flex-col items-center gap-2">
            <Users className="size-8 text-muted-foreground/60" />
            <p className="font-semibold text-sm text-foreground">No matching direct reports</p>
            <p className="text-xs">Try clearing or refining your search query.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredReports.map((emp) => {
            const name =
              emp.fullName ||
              `${emp.firstName || ""} ${emp.lastName || ""}`.trim() ||
              "Team Member";
            return (
              <Card key={emp.id} className="hover:border-primary/40 transition-colors">
                <CardContent className="p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="size-10 rounded-full bg-primary/10 text-primary font-bold flex items-center justify-center text-sm border border-primary/20">
                        {name.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <h4 className="font-bold text-sm leading-tight text-foreground">{name}</h4>
                        <p className="text-xs text-muted-foreground">{emp.employeeCode || "EMP"}</p>
                      </div>
                    </div>
                    <Badge
                      variant="outline"
                      className="text-[10px] capitalize bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-200"
                    >
                      {emp.status || "Active"}
                    </Badge>
                  </div>

                  <div className="space-y-1.5 text-xs text-muted-foreground pt-1 border-t border-border/50">
                    <div className="flex items-center gap-2">
                      <Briefcase className="size-3.5 text-muted-foreground/80 shrink-0" />
                      <span className="truncate">
                        {emp.designation?.name || emp.position || "Team Member"}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Building className="size-3.5 text-muted-foreground/80 shrink-0" />
                      <span className="truncate">{emp.department?.name || "Department"}</span>
                    </div>
                    {emp.email && (
                      <div className="flex items-center gap-2">
                        <Mail className="size-3.5 text-muted-foreground/80 shrink-0" />
                        <span className="truncate">{emp.email}</span>
                      </div>
                    )}
                    {emp.phone && (
                      <div className="flex items-center gap-2">
                        <Phone className="size-3.5 text-muted-foreground/80 shrink-0" />
                        <span className="truncate">{emp.phone}</span>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default MyTeamPage;
