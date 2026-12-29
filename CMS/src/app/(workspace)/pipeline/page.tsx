'use client';

import { Link } from "@/src/lib/router-compat";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useMemo } from "react";
import { api } from "@/lib/api";
import { useCurrentProfile } from "@/lib/session";
import { formatSystemAmount } from "@/lib/currency";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Plus,
  Search,
  MoreVertical,
  Trash2,
  Edit,
  GitBranch,
  TrendingUp,
  Briefcase,
  Layers,
  Kanban,
  List,
  Building2,
  GripVertical,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "sonner";

interface PipelineRecord {
  id: string;
  name: string;
  source: string;
  totalValue: number;
  dealCount: number;
  stages: string[];
  status: "active" | "inactive";
  createdAt: string;
}

interface PipelineDealItem {
  id: string;
  name?: string;
  title?: string;
  customer?: string;
  companyName?: string;
  stage?: string;
  status?: string;
  value?: number;
  amount?: number;
  probability?: number;
  closeDate?: string;
  owner?: string;
  pipelineId?: string | null;
}

const DEFAULT_STAGES = [
  "New Lead",
  "Contacted",
  "Qualified",
  "Proposal Sent",
  "Contract Won",
  "Closed Lost",
];

const STAGE_DOT_PALETTE = [
  "bg-sky-500",
  "bg-indigo-500",
  "bg-amber-500",
  "bg-violet-500",
  "bg-emerald-600",
  "bg-rose-600",
];

function resolveStageColumn(deal: PipelineDealItem, stages: string[]): string {
  if (!stages.length) return DEFAULT_STAGES[0];
  const raw = String(deal.stage || "").trim().toLowerCase();
  const st = String(deal.status || "").trim().toLowerCase();

  // Exact or substring match against pipeline stages
  const direct = stages.find((label) => label.toLowerCase() === raw);
  if (direct) return direct;

  if (raw === "won" || raw.includes("won") || st === "won") {
    const wonStage = stages.find((s) => s.toLowerCase().includes("won"));
    if (wonStage) return wonStage;
  }
  if (raw === "lost" || raw.includes("lost") || st === "lost") {
    const lostStage = stages.find((s) => s.toLowerCase().includes("lost"));
    if (lostStage) return lostStage;
  }
  if (raw.includes("proposal") || raw.includes("negotiation")) {
    const propStage = stages.find(
      (s) => s.toLowerCase().includes("proposal") || s.toLowerCase().includes("negotiation"),
    );
    if (propStage) return propStage;
  }
  if (raw.includes("qualif")) {
    const qualStage = stages.find((s) => s.toLowerCase().includes("qualif"));
    if (qualStage) return qualStage;
  }
  if (raw.includes("contact")) {
    const contactStage = stages.find((s) => s.toLowerCase().includes("contact"));
    if (contactStage) return contactStage;
  }

  return stages[0];
}

function mapStageToBackend(stageLabel: string): string {
  const lower = stageLabel.toLowerCase();
  if (lower.includes("won")) return "Won";
  if (lower.includes("lost")) return "Lost";
  return stageLabel;
}

function PipelinePage() {
  const qc = useQueryClient();
  const { data: profile } = useCurrentProfile();
  const tenantId = profile?.tenantId;

  const [viewMode, setViewMode] = useState<"board" | "list">("board");
  const [selectedPipelineId, setSelectedPipelineId] = useState<string>("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingPipeline, setEditingPipeline] = useState<PipelineRecord | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");

  // Form states
  const [pipelineName, setPipelineName] = useState("");
  const [pipelineSource, setPipelineSource] = useState("Direct Sales");
  const [selectedStages] = useState<string[]>(DEFAULT_STAGES);

  // Fetch Pipelines from database
  const { data: pipelinesRes, isLoading } = useQuery<{ success?: boolean; data?: PipelineRecord[] }>({
    queryKey: ["crm-pipelines", tenantId],
    queryFn: async () => api.get("/api/crm/pipelines"),
    enabled: !!tenantId,
  });

  // Fetch CRM Deals for interactive Stage Kanban Board
  const { data: deals = [], isLoading: dealsLoading } = useQuery<PipelineDealItem[]>({
    queryKey: ["crm-pipeline-deals", tenantId],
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
    enabled: !!tenantId,
  });

  const pipelines: PipelineRecord[] = useMemo(() => {
    const raw = pipelinesRes?.data || (Array.isArray(pipelinesRes) ? pipelinesRes : []);
    return Array.isArray(raw) ? raw : [];
  }, [pipelinesRes]);

  // Optimistic Deal Stage Mutation
  const moveDealStageMut = useMutation({
    mutationFn: async ({
      dealId,
      stage,
    }: {
      dealId: string;
      stage: string;
      stageLabel: string;
      dealName: string;
    }) => api.patch(`/api/crm/deals/${dealId}/stage`, { stage }),
    onMutate: async ({ dealId, stage }) => {
      const key = ["crm-pipeline-deals", tenantId];
      await qc.cancelQueries({ queryKey: key });
      const previousDeals = qc.getQueryData<PipelineDealItem[]>(key);
      const nextStatus = stage === "Won" ? "Won" : stage === "Lost" ? "Lost" : "Open";

      qc.setQueryData<PipelineDealItem[]>(key, (old = []) =>
        old.map((d) => (d.id === dealId ? { ...d, stage, status: nextStatus } : d)),
      );
      return { previousDeals, key };
    },
    onSuccess: (_res, vars) => {
      const msg = `Moved "${vars.dealName}" to ${vars.stageLabel}`;
      toast.success(msg);
      setLiveAnnouncement(msg);
    },
    onError: (err: any, _vars, ctx) => {
      if (ctx?.previousDeals) {
        qc.setQueryData(ctx.key, ctx.previousDeals);
      }
      toast.error(err?.message || "Failed to update deal stage");
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["crm-pipeline-deals"] });
      qc.invalidateQueries({ queryKey: ["crm-pipelines"] });
      qc.invalidateQueries({ queryKey: ["crm-deals-list"] });
    },
  });

  // Pipeline CRUD Mutations
  const createPipelineMut = useMutation({
    mutationFn: async (payload: { name: string; source: string; stages: string[] }) =>
      api.post("/api/crm/pipelines", payload),
    onSuccess: () => {
      toast.success("Pipeline created successfully");
      qc.invalidateQueries({ queryKey: ["crm-pipelines"] });
      setIsAddOpen(false);
      setPipelineName("");
    },
    onError: (err: any) => toast.error(err.message || "Failed to create pipeline"),
  });

  const updatePipelineMut = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: any }) =>
      api.put(`/api/crm/pipelines/${id}`, data),
    onSuccess: () => {
      toast.success("Pipeline updated successfully");
      qc.invalidateQueries({ queryKey: ["crm-pipelines"] });
      setEditingPipeline(null);
    },
    onError: (err: any) => toast.error(err.message || "Failed to update pipeline"),
  });

  const deletePipelineMut = useMutation({
    mutationFn: async (id: string) => api.delete(`/api/crm/pipelines/${id}`),
    onSuccess: () => {
      toast.success("Pipeline deleted successfully");
      qc.invalidateQueries({ queryKey: ["crm-pipelines"] });
      setDeleteTargetId(null);
    },
    onError: (err: any) => toast.error(err.message || "Failed to delete pipeline"),
  });

  // Filtered pipelines for list view
  const filteredPipelines = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return pipelines;
    return pipelines.filter(
      (p) =>
        p.name.toLowerCase().includes(term) || p.source.toLowerCase().includes(term),
    );
  }, [pipelines, searchTerm]);

  // Active stages & deals for Kanban Board view
  const activePipeline = useMemo(
    () => pipelines.find((p) => p.id === selectedPipelineId) || null,
    [pipelines, selectedPipelineId],
  );

  const activeStages = useMemo(() => {
    if (activePipeline?.stages?.length) return activePipeline.stages;
    if (pipelines[0]?.stages?.length) return pipelines[0].stages;
    return DEFAULT_STAGES;
  }, [activePipeline, pipelines]);

  const filteredBoardDeals = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return deals.filter((d) => {
      const matchesPipeline =
        selectedPipelineId === "all" ||
        d.pipelineId === selectedPipelineId ||
        (!d.pipelineId && selectedPipelineId === "pip-1");
      if (!matchesPipeline) return false;
      if (!term) return true;
      const hay = `${d.name || d.title || ""} ${d.customer || d.companyName || ""} ${d.owner || ""}`.toLowerCase();
      return hay.includes(term);
    });
  }, [deals, selectedPipelineId, searchTerm]);

  const boardColumns: KanbanBoardColumn<PipelineDealItem>[] = useMemo(() => {
    return activeStages.map((stageLabel, idx) => {
      const items = filteredBoardDeals.filter(
        (d) => resolveStageColumn(d, activeStages) === stageLabel,
      );
      const stageTotal = items.reduce(
        (sum, d) => sum + Number(d.value ?? d.amount ?? 0),
        0,
      );
      return {
        id: stageLabel,
        title: stageLabel,
        dotClass: STAGE_DOT_PALETTE[idx % STAGE_DOT_PALETTE.length],
        subtitle: formatSystemAmount(stageTotal),
        items,
      };
    });
  }, [activeStages, filteredBoardDeals]);

  // Aggregate stats
  const totalValue = pipelines.reduce((sum, p) => sum + Number(p.totalValue || 0), 0);
  const totalDeals = pipelines.reduce((sum, p) => sum + Number(p.dealCount || 0), 0);
  const wonRate = useMemo(() => {
    if (deals.length === 0) return "0.0%";
    const won = deals.filter(
      (d) =>
        String(d.status || "").toLowerCase() === "won" ||
        String(d.stage || "").toLowerCase().includes("won"),
    ).length;
    return `${((won / deals.length) * 100).toFixed(1)}%`;
  }, [deals]);

  const handleMoveBoardDeal = (dealId: string, fromStage: string, toStage: string) => {
    if (fromStage === toStage) return;
    const found = deals.find((d) => d.id === dealId);
    const dealName = found?.name || found?.title || "Opportunity";
    moveDealStageMut.mutate({
      dealId,
      stage: mapStageToBackend(toStage),
      stageLabel: toStage,
      dealName,
    });
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pipelineName.trim()) {
      toast.error("Pipeline name is required");
      return;
    }
    createPipelineMut.mutate({
      name: pipelineName,
      source: pipelineSource,
      stages: selectedStages,
    });
  };

  const handleUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPipeline) return;
    updatePipelineMut.mutate({
      id: editingPipeline.id,
      data: {
        name: pipelineName,
        source: pipelineSource,
      },
    });
  };

  const openEdit = (p: PipelineRecord) => {
    setEditingPipeline(p);
    setPipelineName(p.name);
    setPipelineSource(p.source);
  };

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      {/* ── Breadcrumb & Header ── */}
      <PageHeader
        title="Sales Pipelines"
        description="Drag deals across configured funnel stages or manage revenue attribution pipelines and conversion stages."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Pipeline view mode"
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
                <Kanban className="h-3.5 w-3.5" />
                Stage Board
              </Button>
              <Button
                type="button"
                size="xs"
                variant={viewMode === "list" ? "primary" : "ghost"}
                onClick={() => setViewMode("list")}
                aria-pressed={viewMode === "list"}
                className="h-7 px-2.5 text-xs gap-1.5"
              >
                <List className="h-3.5 w-3.5" />
                Pipelines List
              </Button>
            </div>

            <Link to="/crm">
              <Button variant="outline" size="sm" className="gap-1.5">
                <Briefcase className="h-4 w-4" />
                CRM Workspace
              </Button>
            </Link>

            <Button
              type="button"
              size="sm"
              variant="primary"
              onClick={() => {
                setPipelineName("");
                setIsAddOpen(true);
              }}
              className="gap-1.5 shadow-xs"
            >
              <Plus className="h-4 w-4" />
              Add New Pipeline
            </Button>
          </div>
        }
      />

      {/* ── KPI Metric Cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-card border border-border/80 rounded-xl p-4 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider">
              Active Pipelines
            </p>
            <h3 className="text-2xl font-bold mt-1 text-foreground tabular-nums">
              {pipelines.length}
            </h3>
            <span className="text-xs text-muted-foreground">Configured revenue funnels</span>
          </div>
          <div className="h-11 w-11 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
            <GitBranch className="h-5 w-5" />
          </div>
        </div>

        <div className="bg-card border border-border/80 rounded-xl p-4 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider">
              Total Pipeline Value
            </p>
            <h3 className="text-2xl font-bold mt-1 text-emerald-600 dark:text-emerald-400 tabular-nums">
              {formatSystemAmount(totalValue)}
            </h3>
            <span className="text-xs text-muted-foreground">In active negotiation</span>
          </div>
          <div className="h-11 w-11 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
            <TrendingUp className="h-5 w-5" />
          </div>
        </div>

        <div className="bg-card border border-border/80 rounded-xl p-4 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider">
              Total Opportunities
            </p>
            <h3 className="text-2xl font-bold mt-1 text-foreground tabular-nums">
              {totalDeals || deals.length}
            </h3>
            <span className="text-xs text-muted-foreground">Deals across all stages</span>
          </div>
          <div className="h-11 w-11 rounded-lg bg-sky-500/10 text-sky-600 flex items-center justify-center">
            <Briefcase className="h-5 w-5" />
          </div>
        </div>

        <div className="bg-card border border-border/80 rounded-xl p-4 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider">
              Funnel Conversion Rate
            </p>
            <h3 className="text-2xl font-bold mt-1 text-foreground tabular-nums">{wonRate}</h3>
            <span className="text-xs text-muted-foreground">Closed Won share</span>
          </div>
          <div className="h-11 w-11 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center">
            <Layers className="h-5 w-5" />
          </div>
        </div>
      </div>

      {/* ── Filter Toolbar ── */}
      <div className="bg-card border border-border/80 rounded-xl p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder={
                  viewMode === "board"
                    ? "Search deals, accounts, owners..."
                    : "Search pipeline name, channel..."
                }
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9 h-9"
              />
            </div>

            {viewMode === "board" && (
              <Select value={selectedPipelineId} onValueChange={setSelectedPipelineId}>
                <SelectTrigger className="h-9 w-[230px] text-xs" aria-label="Select sales pipeline">
                  <SelectValue placeholder="All Pipelines" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Sales Pipelines</SelectItem>
                  {pipelines.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name} ({p.dealCount})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          <div className="text-xs text-muted-foreground">
            {viewMode === "board" ? (
              <>
                Showing{" "}
                <span className="font-semibold text-foreground tabular-nums">
                  {filteredBoardDeals.length}
                </span>{" "}
                opportunities across{" "}
                <span className="font-semibold text-foreground tabular-nums">
                  {activeStages.length}
                </span>{" "}
                stages
              </>
            ) : (
              <>
                Showing{" "}
                <span className="font-semibold text-foreground tabular-nums">
                  {filteredPipelines.length}
                </span>{" "}
                pipelines
              </>
            )}
          </div>
        </div>
      </div>

      {/* ── STAGE KANBAN BOARD VIEW ── */}
      {viewMode === "board" ? (
        <KanbanBoard
          columns={boardColumns}
          getItemId={(d) => d.id}
          isLoading={isLoading || dealsLoading}
          onMoveItem={handleMoveBoardDeal}
          emptyColumnLabel="Drop opportunities here"
          minColumnWidthClass="min-w-[270px]"
          renderCard={(deal, ctx) => {
            const title = deal.name || deal.title || "Untitled Opportunity";
            const client = deal.customer || deal.companyName || "Enterprise Account";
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
                      {probability}%
                    </Badge>
                  </div>

                  <div className="pt-2 border-t border-border/60 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground truncate">
                      <CalendarDays className="size-3 shrink-0" />
                      {deal.closeDate || deal.owner || "Active"}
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
        /* ── PIPELINES MANAGEMENT TABLE VIEW ── */
        <LiveDataTransition
          isLoading={isLoading}
          skeleton={<TableSkeleton rows={5} cols={7} />}
        >
          <div className="bg-card border border-border/80 rounded-xl shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-muted/50">
                  <TableRow>
                    <TableHead className="text-[11px] uppercase tracking-wider text-muted-foreground">
                      Pipeline Name
                    </TableHead>
                    <TableHead className="text-right text-[11px] uppercase tracking-wider text-muted-foreground">
                      Total Deal Value
                    </TableHead>
                    <TableHead className="text-center text-[11px] uppercase tracking-wider text-muted-foreground">
                      No of Deals
                    </TableHead>
                    <TableHead className="text-[11px] uppercase tracking-wider text-muted-foreground">
                      Configured Stages
                    </TableHead>
                    <TableHead className="text-[11px] uppercase tracking-wider text-muted-foreground">
                      Created Date
                    </TableHead>
                    <TableHead className="text-[11px] uppercase tracking-wider text-muted-foreground">
                      Status
                    </TableHead>
                    <TableHead className="text-right text-[11px] uppercase tracking-wider text-muted-foreground">
                      Actions
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredPipelines.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="p-0">
                        <EmptyState
                          compact
                          illustration="pipelines"
                          title="No sales pipelines configured"
                          description="Create your first deal funnel to start organizing opportunities."
                          className="my-0 border-0 rounded-none bg-transparent"
                        />
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredPipelines.map((pipeline) => (
                      <TableRow
                        key={pipeline.id}
                        className="hover:bg-muted/40 transition-colors"
                      >
                        <TableCell>
                          <div>
                            <p className="font-semibold text-sm text-foreground">
                              {pipeline.name}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              Channel: {pipeline.source}
                            </p>
                          </div>
                        </TableCell>
                        <TableCell className="text-right font-medium text-sm text-foreground font-mono tabular-nums">
                          {formatSystemAmount(pipeline.totalValue)}
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge variant="soft" className="font-mono text-xs tabular-nums">
                            {pipeline.dealCount}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1 max-w-[340px]">
                            {pipeline.stages.map((stage) => (
                              <Badge
                                key={stage}
                                variant="outline"
                                className="text-[10px] py-0 px-1.5"
                              >
                                {stage}
                              </Badge>
                            ))}
                          </div>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                          {new Date(pipeline.createdAt).toLocaleDateString()}
                        </TableCell>
                        <TableCell>
                          <Badge variant="success" className="text-xs">
                            Active
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                aria-label={`Actions for ${pipeline.name}`}
                              >
                                <MoreVertical className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem
                                onClick={() => {
                                  setSelectedPipelineId(pipeline.id);
                                  setViewMode("board");
                                }}
                              >
                                <Kanban className="h-4 w-4 mr-2" />
                                Open Stage Board
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => openEdit(pipeline)}>
                                <Edit className="h-4 w-4 mr-2" />
                                Edit Pipeline
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => setDeleteTargetId(pipeline.id)}
                                className="text-rose-600 focus:text-rose-600"
                              >
                                <Trash2 className="h-4 w-4 mr-2" />
                                Delete Pipeline
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        </LiveDataTransition>
      )}

      {/* ── Add / Edit Dialog ── */}
      <Dialog
        open={isAddOpen || !!editingPipeline}
        onOpenChange={(open) => {
          if (!open) {
            setIsAddOpen(false);
            setEditingPipeline(null);
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editingPipeline ? "Edit Pipeline" : "Add New Pipeline"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={editingPipeline ? handleUpdate : handleCreate} className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <Label>Pipeline Name *</Label>
              <Input
                placeholder="e.g. Enterprise Software Sales"
                value={pipelineName}
                onChange={(e) => setPipelineName(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label>Lead Acquisition Channel</Label>
              <Select value={pipelineSource} onValueChange={setPipelineSource}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Direct Sales">Direct Sales / In-person</SelectItem>
                  <SelectItem value="Website">Inbound Website / Contact Form</SelectItem>
                  <SelectItem value="Referral">Partner / Customer Referral</SelectItem>
                  <SelectItem value="Outbound">Cold Outbound Campaigns</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Default Deal Stages</Label>
              <div className="border rounded-lg p-3 bg-muted/30 space-y-1.5 text-xs">
                {DEFAULT_STAGES.map((s, idx) => (
                  <div key={s} className="flex items-center justify-between text-muted-foreground">
                    <span>
                      {idx + 1}. {s}
                    </span>
                    <Badge variant="outline" className="text-[10px]">
                      Stage {idx + 1}
                    </Badge>
                  </div>
                ))}
              </div>
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setIsAddOpen(false);
                  setEditingPipeline(null);
                }}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                {editingPipeline ? "Save Changes" : "Create Pipeline"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ── Delete Confirmation Dialog ── */}
      <Dialog open={!!deleteTargetId} onOpenChange={(open) => !open && setDeleteTargetId(null)}>
        <DialogContent variant="modal" className="max-w-sm text-center">
          <DialogHeader>
            <div className="mx-auto h-12 w-12 rounded-full bg-rose-500/10 text-rose-600 flex items-center justify-center mb-2">
              <Trash2 className="h-6 w-6" />
            </div>
            <DialogTitle className="text-center">Delete Pipeline</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Are you sure you want to remove this sales pipeline? Deals associated with this pipeline
            will be archived.
          </p>
          <DialogFooter className="mt-4 sm:justify-center gap-2">
            <Button variant="outline" onClick={() => setDeleteTargetId(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (deleteTargetId) {
                  deletePipelineMut.mutate(deleteTargetId);
                }
              }}
            >
              Confirm Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default PipelinePage;
