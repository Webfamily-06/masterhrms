'use client';

import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { api } from "@/lib/api";
import { formatSystemAmount } from "@/lib/currency";
import { cn } from "@/lib/utils";
import { BreadcrumbNav } from "@/components/ui/breadcrumb-nav";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { KanbanBoard, type KanbanBoardColumn } from "@/components/ui/kanban-board";
import { LiveDataTransition, TableSkeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/system-states";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";
import {
  Plus,
  Search,
  Kanban,
  List,
  Building2,
  CalendarDays,
  GripVertical,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  Trophy,
  Briefcase,
  Target,
} from "lucide-react";

interface DealRecord {
  id: string;
  name?: string;
  title?: string;
  customer?: string;
  companyName?: string;
  clientName?: string;
  stage?: string;
  status?: string;
  value?: number;
  amount?: number;
  probability?: number;
  closeDate?: string;
  owner?: string;
}

const DEAL_STAGES = [
  { id: "Lead", title: "Discovery / Lead", dotClass: "bg-sky-500" },
  { id: "Qualified", title: "Qualified", dotClass: "bg-indigo-500" },
  { id: "Proposal", title: "Proposal", dotClass: "bg-amber-500" },
  { id: "Negotiation", title: "Negotiation", dotClass: "bg-violet-500" },
  { id: "Won", title: "Closed Won", dotClass: "bg-emerald-600" },
  { id: "Lost", title: "Closed Lost", dotClass: "bg-rose-600" },
] as const;

function normalizeDealStage(rawStage?: string, rawStatus?: string): string {
  const s = String(rawStage || "").trim().toLowerCase();
  const st = String(rawStatus || "").trim().toLowerCase();
  if (s === "won" || s.includes("won") || st === "won") return "Won";
  if (s === "lost" || s.includes("lost") || st === "lost") return "Lost";
  if (s.includes("negotiation") || s.includes("follow")) return "Negotiation";
  if (s.includes("proposal") || s.includes("quote")) return "Proposal";
  if (s.includes("qualif")) return "Qualified";
  return "Lead";
}

function getStageBadgeVariant(stageId: string): "success" | "destructive" | "warning" | "purple" | "info" | "soft" {
  switch (stageId) {
    case "Won":
      return "success";
    case "Lost":
      return "destructive";
    case "Proposal":
      return "warning";
    case "Negotiation":
      return "purple";
    case "Qualified":
      return "info";
    default:
      return "soft";
  }
}

export default function DealsPage() {
  const queryClient = useQueryClient();
  const [viewMode, setViewMode] = useState<"board" | "list">("board");
  const [searchQuery, setSearchQuery] = useState("");
  const [liveAnnouncement, setLiveAnnouncement] = useState("");

  const { data: deals = [], isLoading } = useQuery<DealRecord[]>({
    queryKey: ["crm-deals-list"],
    queryFn: async () => {
      const res = await api.get<any>("/api/crm/deals?limit=200");
      const rows =
        res?.items ||
        res?.deals ||
        res?.data?.items ||
        res?.data?.deals ||
        (Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : []);
      return Array.isArray(rows) ? rows : [];
    },
  });

  const moveStageMutation = useMutation({
    mutationFn: async ({
      dealId,
      targetStage,
    }: {
      dealId: string;
      targetStage: string;
      dealName: string;
    }) => {
      return await api.patch(`/api/crm/deals/${dealId}/stage`, { stage: targetStage });
    },
    onMutate: async ({ dealId, targetStage }) => {
      await queryClient.cancelQueries({ queryKey: ["crm-deals-list"] });
      const previousDeals = queryClient.getQueryData<DealRecord[]>(["crm-deals-list"]);
      const nextStatus =
        targetStage === "Won" ? "Won" : targetStage === "Lost" ? "Lost" : "Open";

      queryClient.setQueryData<DealRecord[]>(["crm-deals-list"], (old = []) =>
        old.map((d) =>
          d.id === dealId ? { ...d, stage: targetStage, status: nextStatus } : d,
        ),
      );
      return { previousDeals };
    },
    onSuccess: (_data, vars) => {
      const stageLabel =
        DEAL_STAGES.find((s) => s.id === vars.targetStage)?.title || vars.targetStage;
      const msg = `Moved "${vars.dealName}" to ${stageLabel}`;
      toast.success(msg);
      setLiveAnnouncement(msg);
    },
    onError: (err: any, _vars, ctx) => {
      if (ctx?.previousDeals) {
        queryClient.setQueryData(["crm-deals-list"], ctx.previousDeals);
      }
      toast.error(err?.message || "Failed to update deal stage");
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["crm-deals-list"] });
      queryClient.invalidateQueries({ queryKey: ["crm-pipelines"] });
    },
  });

  const filteredDeals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return deals;
    return deals.filter((d) => {
      const hay = `${d.name || d.title || ""} ${d.customer || d.companyName || d.clientName || ""} ${d.owner || ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [deals, searchQuery]);

  const metrics = useMemo(() => {
    const won = filteredDeals.filter(
      (d) => normalizeDealStage(d.stage, d.status) === "Won",
    );
    const open = filteredDeals.filter((d) => {
      const norm = normalizeDealStage(d.stage, d.status);
      return norm !== "Won" && norm !== "Lost";
    });
    const openValue = open.reduce((sum, d) => sum + Number(d.value ?? d.amount ?? 0), 0);
    const wonValue = won.reduce((sum, d) => sum + Number(d.value ?? d.amount ?? 0), 0);
    const avgProb =
      filteredDeals.length > 0
        ? Math.round(
            filteredDeals.reduce((sum, d) => sum + Number(d.probability ?? 50), 0) /
              filteredDeals.length,
          )
        : 0;
    return {
      openValue,
      wonValue,
      openCount: open.length,
      avgProb,
    };
  }, [filteredDeals]);

  const boardColumns: KanbanBoardColumn<DealRecord>[] = useMemo(() => {
    return DEAL_STAGES.map((st) => {
      const items = filteredDeals.filter(
        (d) => normalizeDealStage(d.stage, d.status) === st.id,
      );
      const stageTotal = items.reduce(
        (sum, d) => sum + Number(d.value ?? d.amount ?? 0),
        0,
      );
      return {
        id: st.id,
        title: st.title,
        dotClass: st.dotClass,
        subtitle: formatSystemAmount(stageTotal),
        items,
      };
    });
  }, [filteredDeals]);

  const handleMoveDeal = (dealId: string, fromStage: string, toStage: string) => {
    if (fromStage === toStage) return;
    const target = deals.find((d) => d.id === dealId);
    const dealName = target?.name || target?.title || "Deal";
    moveStageMutation.mutate({ dealId, targetStage: toStage, dealName });
  };

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      <BreadcrumbNav className="mb-2" />

      <PageHeader
        title="CRM Deals & Opportunities"
        description="Drag opportunities across deal stages or switch to table view for pipeline valuation and closing forecasts."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-52">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search deals..."
                aria-label="Search deals"
                className="h-8 pl-8 text-xs"
              />
            </div>

            <div
              role="group"
              aria-label="Deals view mode"
              className="inline-flex items-center rounded-lg border border-border bg-muted/40 p-0.5"
            >
              <Button
                type="button"
                size="xs"
                variant={viewMode === "board" ? "primary" : "ghost"}
                onClick={() => setViewMode("board")}
                aria-pressed={viewMode === "board"}
                className="h-7 px-2.5 text-xs gap-1.5"
              >
                <Kanban className="size-3.5" />
                Board
              </Button>
              <Button
                type="button"
                size="xs"
                variant={viewMode === "list" ? "primary" : "ghost"}
                onClick={() => setViewMode("list")}
                aria-pressed={viewMode === "list"}
                className="h-7 px-2.5 text-xs gap-1.5"
              >
                <List className="size-3.5" />
                List
              </Button>
            </div>

            <Link href="/crm">
              <Button size="sm" variant="primary" className="gap-1.5">
                <Plus className="w-4 h-4" /> New Opportunity
              </Button>
            </Link>
          </div>
        }
      />

      {/* Summary KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Open Pipeline</p>
              <p className="text-xl font-bold text-foreground mt-1 tabular-nums">
                {formatSystemAmount(metrics.openValue)}
              </p>
            </div>
            <div className="size-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
              <TrendingUp className="size-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Closed Won</p>
              <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
                {formatSystemAmount(metrics.wonValue)}
              </p>
            </div>
            <div className="size-10 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
              <Trophy className="size-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Active Opportunities</p>
              <p className="text-xl font-bold text-foreground mt-1 tabular-nums">
                {metrics.openCount}
              </p>
            </div>
            <div className="size-10 rounded-lg bg-sky-500/10 text-sky-600 flex items-center justify-center">
              <Briefcase className="size-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Avg. Probability</p>
              <p className="text-xl font-bold text-foreground mt-1 tabular-nums">
                {metrics.avgProb}%
              </p>
            </div>
            <div className="size-10 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center">
              <Target className="size-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Board View (Drag & Drop Kanban) */}
      {viewMode === "board" ? (
        <KanbanBoard
          columns={boardColumns}
          getItemId={(d) => d.id}
          isLoading={isLoading}
          onMoveItem={handleMoveDeal}
          emptyColumnLabel="Drop deals into this stage"
          minColumnWidthClass="min-w-[270px]"
          renderCard={(deal, ctx) => {
            const title = deal.name || deal.title || "Untitled Opportunity";
            const client =
              deal.customer || deal.companyName || deal.clientName || "Prospective Enterprise";
            const value = Number(deal.value ?? deal.amount ?? 0);
            const probability = Number(deal.probability ?? 50);

            return (
              <Card
                data-testid={`kanban-card-${deal.id}`}
                className="border border-border/80 bg-card shadow-xs hover:shadow-md hover:border-primary/35 transition-all rounded-xl"
              >
                <CardContent className="p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="font-semibold text-sm text-foreground leading-snug line-clamp-2">
                        {title}
                      </h4>
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground mt-1">
                        <Building2 className="size-3.5 shrink-0 text-primary/70" />
                        <span className="truncate">{client}</span>
                      </div>
                    </div>
                    <GripVertical
                      aria-hidden="true"
                      className="size-4 shrink-0 text-muted-foreground/45 select-none [-webkit-user-select:none] touch-none"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {formatSystemAmount(value)}
                    </span>
                    <Badge variant="soft" className="text-[11px] tabular-nums">
                      {probability}% prob
                    </Badge>
                  </div>

                  <div className="pt-2 border-t border-border/60 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground truncate">
                      <CalendarDays className="size-3 shrink-0" />
                      {deal.closeDate || "Open close date"}
                    </span>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={!ctx.canMovePrev}
                        onClick={ctx.movePrev}
                        aria-label={`Move ${title} to previous stage`}
                        className="size-6 rounded-md"
                      >
                        <ChevronLeft className="size-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={!ctx.canMoveNext}
                        onClick={ctx.moveNext}
                        aria-label={`Move ${title} to next stage`}
                        className="size-6 rounded-md"
                      >
                        <ChevronRight className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          }}
        />
      ) : (
        /* List View */
        <LiveDataTransition
          isLoading={isLoading}
          skeleton={<TableSkeleton rows={6} cols={5} />}
        >
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50">
                    <TableHead className="text-[11px] uppercase tracking-wider text-muted-foreground">
                      Deal Title
                    </TableHead>
                    <TableHead className="text-[11px] uppercase tracking-wider text-muted-foreground">
                      Client / Account
                    </TableHead>
                    <TableHead className="text-right text-[11px] uppercase tracking-wider text-muted-foreground">
                      Deal Value
                    </TableHead>
                    <TableHead className="text-center text-[11px] uppercase tracking-wider text-muted-foreground">
                      Stage
                    </TableHead>
                    <TableHead className="text-center text-[11px] uppercase tracking-wider text-muted-foreground">
                      Probability
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredDeals.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="p-0">
                        <EmptyState
                          compact
                          illustration="deals"
                          title="No CRM opportunities in pipeline"
                          description="Create an opportunity or clear your search filter to view active deals."
                          className="my-0 border-0 rounded-none bg-transparent"
                        />
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredDeals.map((d) => {
                      const normStage = normalizeDealStage(d.stage, d.status);
                      return (
                        <TableRow
                          key={d.id}
                          className="hover:bg-muted/40 transition-colors"
                        >
                          <TableCell className="font-semibold text-foreground">
                            {d.name || d.title}
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {d.customer || d.companyName || d.clientName || "Prospective Enterprise"}
                          </TableCell>
                          <TableCell className="text-right font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                            {formatSystemAmount(Number(d.value ?? d.amount ?? 0))}
                          </TableCell>
                          <TableCell className="text-center">
                            <Badge variant={getStageBadgeVariant(normStage)}>
                              {d.stage || normStage}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-center font-mono text-xs font-bold tabular-nums">
                            {d.probability ?? 50}%
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </Card>
        </LiveDataTransition>
      )}
    </div>
  );
}
