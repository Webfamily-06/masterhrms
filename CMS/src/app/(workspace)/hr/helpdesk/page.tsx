'use client';

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useCurrentProfile, useSession } from "@/lib/session";
import { BreadcrumbNav } from "@/components/ui/breadcrumb-nav";
import { PageHeader } from "@/components/ui/page-header";
import { ModuleEmailSendDialog } from "@/components/email/module-email-send-dialog";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Clock,
  Edit2,
  Flame,
  HelpCircle,
  LifeBuoy,
  Mail,
  MessageSquare,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  UserCheck,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { confirmAction } from "@/components/providers/GlobalConfirmDialogHost";


type SlaPolicyTier = {
  id: string;
  key: string;
  priority: string;
  description: string;
  responseHours: number;
  resolutionHours: number;
  escalationHours: number;
  escalatesTo: string;
  targetCompliancePct: number;
  active: boolean;
};

const DESK_FILTERS = [
  { key: "all", label: "All Desks" },
  { key: "payroll", label: "Payroll" },
  { key: "hr", label: "HR & Leave" },
  { key: "it", label: "IT & Hardware" },
  { key: "assets", label: "Assets & Facilities" },
];

const AGENT_PRESETS = [
  "People Operations (HR)",
  "Finance & Payroll Dept",
  "IT Support Desk",
  "Assets & Facilities Team",
  "Helpdesk Support Agent",
];

const PRIORITY_CONFIG: Record<string, { bg: string; text: string; border: string; icon: any }> = {
  urgent: { bg: "bg-rose-500/10", text: "text-rose-600 dark:text-rose-400", border: "border-rose-500/30", icon: Flame },
  high: { bg: "bg-amber-500/10", text: "text-amber-600 dark:text-amber-400", border: "border-amber-500/30", icon: AlertCircle },
  medium: { bg: "bg-blue-500/10", text: "text-blue-600 dark:text-blue-400", border: "border-blue-500/30", icon: Clock },
  low: { bg: "bg-muted", text: "text-muted-foreground", border: "border-border", icon: HelpCircle },
};

const STATUS_CONFIG: Record<string, { bg: string; text: string; border: string; label: string }> = {
  open: { bg: "bg-amber-500/10", text: "text-amber-600 dark:text-amber-400", border: "border-amber-500/30", label: "Open" },
  in_progress: { bg: "bg-blue-500/10", text: "text-blue-600 dark:text-blue-400", border: "border-blue-500/30", label: "In Progress" },
  resolved: { bg: "bg-emerald-500/10", text: "text-emerald-600 dark:text-emerald-400", border: "border-emerald-500/30", label: "Resolved" },
  closed: { bg: "bg-muted", text: "text-muted-foreground", border: "border-border", label: "Closed" },
};

function isTicketBreached(ticket: any): boolean {
  const createdMs = new Date(ticket.createdAt).getTime();
  if (!Number.isFinite(createdMs)) return false;
  const slaMs = Math.max(1, Number(ticket.slaHours || 24)) * 3600000;
  const isCompleted = ticket.status === "resolved" || ticket.status === "closed";
  const endMs = isCompleted && ticket.resolvedAt ? new Date(ticket.resolvedAt).getTime() : Date.now();
  return endMs - createdMs > slaMs;
}

export default function HrHelpdeskWorkbenchPage() {
  const { user } = useSession();
  const { data: profile } = useCurrentProfile(user);
  const tenantId = profile?.tenant_id || "default";
  const qc = useQueryClient();

  const [activeTab, setActiveTab] = useState<"queue" | "analytics" | "sla">("queue");
  const [selectedDesk, setSelectedDesk] = useState<string>("all");
  const [selectedPriority, setSelectedPriority] = useState<string>("all");
  const [selectedStatus, setSelectedStatus] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Ticket modals
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [commentText, setCommentText] = useState("");
  const [emailTargetTicket, setEmailTargetTicket] = useState<any>(null);
  const [statusModalTicket, setStatusModalTicket] = useState<any>(null);
  const [statusForm, setStatusForm] = useState({ status: "in_progress", assignedAgent: "", resolutionNotes: "" });

  // Create Ticket Modal (on behalf of employee)
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    employeeId: "",
    subject: "",
    category: "Payroll & Salary",
    priority: "medium",
    assignedAgent: "Finance & Payroll Dept",
    description: "",
  });

  // DB-Backed SLA Policy Modal
  const [isSlaModalOpen, setIsSlaModalOpen] = useState(false);
  const [editingSla, setEditingSla] = useState<SlaPolicyTier | null>(null);
  const [slaForm, setSlaForm] = useState({
    key: "medium",
    priority: "P3 - Medium Operational",
    description: "",
    responseHours: 4,
    resolutionHours: 24,
    escalationHours: 8,
    escalatesTo: "HR Operations Lead",
    targetCompliancePct: 95,
  });

  const { data: employees = [] } = useQuery({
    queryKey: ["hr-helpdesk-employees", tenantId],
    queryFn: async () => {
      try {
        const res: any = await api.get("/employees?limit=200");
        const list = res?.data || res?.employees || res;
        return Array.isArray(list) ? list : [];
      } catch {
        return [];
      }
    },
  });

  const { data: tickets = [], isLoading: isTicketsLoading } = useQuery<any[]>({
    queryKey: ["hr-helpdesk-tickets", tenantId, selectedDesk, selectedPriority, selectedStatus, searchQuery],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (selectedDesk !== "all") params.set("desk", selectedDesk);
      if (selectedPriority !== "all") params.set("priority", selectedPriority);
      if (selectedStatus !== "all") params.set("status", selectedStatus);
      if (searchQuery.trim()) params.set("search", searchQuery.trim());
      const res: any = await api.get(`/helpdesk/tickets?${params.toString()}`);
      return Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
    },
  });

  const { data: stats } = useQuery<any>({
    queryKey: ["hr-helpdesk-stats", tenantId],
    queryFn: async () => {
      const res: any = await api.get("/helpdesk/stats");
      return res?.data || res || {
        totalTickets: 0,
        openCount: 0,
        inProgressCount: 0,
        resolvedCount: 0,
        breachedCount: 0,
        slaCompliance: 100,
        avgResponseHours: 0,
        avgResolutionHours: 0,
        byCategory: [],
        byPriority: [],
        agentWorkload: [],
      };
    },
  });

  const { data: slaData, isLoading: isSlaLoading } = useQuery<any>({
    queryKey: ["hr-helpdesk-sla-policies", tenantId],
    queryFn: async () => {
      const res: any = await api.get("/helpdesk/sla-policies");
      return res?.data || res || { policies: [], tiers: [] };
    },
  });

  const slaPolicies: SlaPolicyTier[] = useMemo(() => {
    const list = slaData?.policies || slaData?.tiers || [];
    return Array.isArray(list) ? list : [];
  }, [slaData]);

  const selectedTicket = useMemo(
    () => (selectedTicketId ? tickets.find((t: any) => t.id === selectedTicketId) ?? null : null),
    [tickets, selectedTicketId]
  );

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ["hr-helpdesk-tickets"] });
    qc.invalidateQueries({ queryKey: ["hr-helpdesk-stats"] });
    qc.invalidateQueries({ queryKey: ["hr-helpdesk-sla-policies"] });
  };

  const createTicketMut = useMutation({
    mutationFn: async (payload: any) => api.post("/helpdesk/tickets", payload),
    onSuccess: () => {
      toast.success("Service desk ticket created.");
      setIsCreateOpen(false);
      setCreateForm({
        employeeId: "",
        subject: "",
        category: "Payroll & Salary",
        priority: "medium",
        assignedAgent: "Finance & Payroll Dept",
        description: "",
      });
      invalidateAll();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to create ticket."),
  });

  const addReplyMut = useMutation({
    mutationFn: async ({ ticketId, message }: { ticketId: string; message: string }) =>
      api.post(`/helpdesk/tickets/${ticketId}/comments`, { message, isStaff: true }),
    onSuccess: () => {
      toast.success("Reply sent and employee notified.");
      setCommentText("");
      invalidateAll();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to send reply."),
  });

  const updateTicketStatusMut = useMutation({
    mutationFn: async ({
      id,
      status,
      assignedAgent,
      resolutionNotes,
    }: {
      id: string;
      status: string;
      assignedAgent?: string;
      resolutionNotes?: string;
    }) => api.put(`/helpdesk/tickets/${id}/status`, { status, assignedAgent, resolutionNotes }),
    onSuccess: () => {
      toast.success("Ticket updated and employee notified.");
      setStatusModalTicket(null);
      invalidateAll();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to update ticket."),
  });

  const deleteTicketMut = useMutation({
    mutationFn: async (id: string) => api.delete(`/helpdesk/tickets/${id}`),
    onSuccess: () => {
      toast.success("Ticket deleted.");
      invalidateAll();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to delete ticket."),
  });

  const saveSlaMut = useMutation({
    mutationFn: async (payload: { id?: string; data: any }) => {
      if (payload.id) {
        return api.put(`/helpdesk/sla-policies/${encodeURIComponent(payload.id)}`, payload.data);
      }
      return api.post("/helpdesk/sla-policies", payload.data);
    },
    onSuccess: () => {
      toast.success(editingSla ? "SLA policy updated in database." : "SLA policy created in database.");
      setIsSlaModalOpen(false);
      setEditingSla(null);
      invalidateAll();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to save SLA policy."),
  });

  const deleteSlaMut = useMutation({
    mutationFn: async (id: string) => api.delete(`/helpdesk/sla-policies/${encodeURIComponent(id)}`),
    onSuccess: () => {
      toast.success("SLA policy removed.");
      invalidateAll();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to delete SLA policy."),
  });

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <BreadcrumbNav className="mb-2" />
      <PageHeader
        title="HR & Payroll Service Desk"
        description="Triage employee payroll, HR policy, IT, and asset tickets, assign agents, reply with instant notifications, and govern DB-backed SLAs."
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            {activeTab === "sla" ? (
              <Button
                size="sm"
                onClick={() => {
                  setEditingSla(null);
                  setSlaForm({
                    key: "medium",
                    priority: "Standard Tier",
                    description: "",
                    responseHours: 4,
                    resolutionHours: 24,
                    escalationHours: 8,
                    escalatesTo: "HR Operations Lead",
                    targetCompliancePct: 95,
                  });
                  setIsSlaModalOpen(true);
                }}
                className="gap-1.5"
              >
                <Plus className="size-3.5" />
                Add SLA Policy
              </Button>
            ) : (
              <Button size="sm" onClick={() => setIsCreateOpen(true)} className="gap-1.5">
                <Plus className="size-3.5" />
                Log Ticket
              </Button>
            )}
          </div>
        }
      />

      {/* Live KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <Card className="p-4 border shadow-2xs">
          <span className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
            <LifeBuoy className="size-3.5 text-primary" /> Total Tickets
          </span>
          <div className="text-2xl font-bold tabular-nums mt-1">{stats?.totalTickets ?? tickets.length}</div>
        </Card>
        <Card className="p-4 border shadow-2xs">
          <span className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
            <Clock className="size-3.5 text-amber-500" /> Open / Active
          </span>
          <div className="text-2xl font-bold tabular-nums text-amber-600 mt-1">
            {(stats?.openCount ?? 0) + (stats?.inProgressCount ?? 0)}
          </div>
        </Card>
        <Card className="p-4 border shadow-2xs">
          <span className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
            <CheckCircle2 className="size-3.5 text-emerald-600" /> Resolved
          </span>
          <div className="text-2xl font-bold tabular-nums text-emerald-600 mt-1">{stats?.resolvedCount ?? 0}</div>
        </Card>
        <Card className="p-4 border shadow-2xs">
          <span className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
            <AlertCircle className="size-3.5 text-rose-600" /> SLA Breached
          </span>
          <div className="text-2xl font-bold tabular-nums text-rose-600 mt-1">{stats?.breachedCount ?? 0}</div>
        </Card>
        <Card className="p-4 border shadow-2xs bg-emerald-500/5 border-emerald-500/20">
          <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
            <ShieldCheck className="size-3.5" /> Live SLA Compliance
          </span>
          <div className="text-2xl font-bold tabular-nums text-emerald-600 mt-1">{stats?.slaCompliance ?? 100}%</div>
        </Card>
      </div>

      <Tabs value={activeTab} onValueChange={(v: any) => setActiveTab(v)} className="space-y-5">
        <TabsList className="grid grid-cols-3 w-full sm:w-auto h-10 bg-secondary/50 p-1 border">
          <TabsTrigger value="queue" className="text-xs font-semibold gap-1.5">
            <LifeBuoy className="size-3.5" /> Service Desk Queue ({tickets.length})
          </TabsTrigger>
          <TabsTrigger value="analytics" className="text-xs font-semibold gap-1.5">
            <BarChart3 className="size-3.5" /> Live SLA Analytics
          </TabsTrigger>
          <TabsTrigger value="sla" className="text-xs font-semibold gap-1.5">
            <ShieldCheck className="size-3.5" /> SLA Policies ({slaPolicies.length})
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: SERVICE DESK QUEUE */}
        <TabsContent value="queue" className="space-y-4">
          {/* Desk Filter Pills */}
          <div className="flex flex-wrap items-center gap-2">
            {DESK_FILTERS.map((d) => (
              <Button
                key={d.key}
                size="sm"
                variant={selectedDesk === d.key ? "primary" : "outline"}
                onClick={() => setSelectedDesk(d.key)}
                className="h-8 text-xs font-semibold"
              >
                {d.label}
              </Button>
            ))}
          </div>

          {/* Search & Filter Toolbar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-muted/40 p-2.5 rounded-xl border">
            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search ticket code, subject, employee..."
                  className="h-8 text-xs pl-8 w-56 bg-background"
                />
              </div>
              <Select value={selectedPriority} onValueChange={setSelectedPriority}>
                <SelectTrigger className="h-8 text-xs w-36 bg-background">
                  <SelectValue placeholder="All Priorities" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Priorities</SelectItem>
                  <SelectItem value="urgent">Urgent</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="low">Low</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Select value={selectedStatus} onValueChange={setSelectedStatus}>
              <SelectTrigger className="h-8 text-xs w-36 bg-background">
                <SelectValue placeholder="All Statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="open">Open</SelectItem>
                <SelectItem value="in_progress">In Progress</SelectItem>
                <SelectItem value="resolved">Resolved</SelectItem>
                <SelectItem value="closed">Closed</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Tickets Table */}
          <Card className="border shadow-2xs">
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40 text-xs">
                    <TableHead>Ticket</TableHead>
                    <TableHead>Employee</TableHead>
                    <TableHead>Desk / Category</TableHead>
                    <TableHead>Priority &amp; SLA</TableHead>
                    <TableHead>Assigned Agent</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isTicketsLoading ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-10 text-xs text-muted-foreground">
                        Loading service desk queue...
                      </TableCell>
                    </TableRow>
                  ) : tickets.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-10 text-xs text-muted-foreground">
                        No tickets match the current desk and status filters.
                      </TableCell>
                    </TableRow>
                  ) : (
                    tickets.map((t: any) => {
                      const pri = PRIORITY_CONFIG[t.priority] || PRIORITY_CONFIG.medium;
                      const st = STATUS_CONFIG[t.status] || STATUS_CONFIG.open;
                      const PriIcon = pri.icon;
                      const breached = isTicketBreached(t);

                      return (
                        <TableRow key={t.id} className="hover:bg-muted/20 text-xs">
                          <TableCell>
                            <span className="tabular-nums font-bold text-primary block">{t.ticketCode}</span>
                            <span className="font-semibold text-foreground block max-w-[240px] truncate">{t.subject}</span>
                            <span className="text-[11px] text-muted-foreground">
                              {new Date(t.createdAt).toLocaleDateString()}
                            </span>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <Avatar className="size-6 border">
                                <AvatarFallback className="text-[10px] font-bold bg-primary/10 text-primary">
                                  {t.employee?.firstName?.[0] || "E"}
                                  {t.employee?.lastName?.[0] || ""}
                                </AvatarFallback>
                              </Avatar>
                              <div>
                                <span className="font-medium block">
                                  {t.employee?.firstName} {t.employee?.lastName}
                                </span>
                                <span className="text-[10px] text-muted-foreground">
                                  {t.employee?.department?.name || "General"}
                                </span>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="text-[10px] font-medium">
                              {t.category}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col gap-1">
                              <Badge variant="outline" className={cn("w-fit text-[10px] font-bold capitalize gap-1", pri.bg, pri.text, pri.border)}>
                                <PriIcon className="size-3" /> {t.priority}
                              </Badge>
                              <span className={cn("text-[10px] font-semibold", breached ? "text-rose-600" : "text-muted-foreground")}>
                                SLA {t.slaHours || 24}h · {breached ? "Breached" : "On Track"}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="text-xs font-medium">{t.assignedAgent || "Unassigned"}</TableCell>
                          <TableCell>
                            <Badge variant="outline" className={cn("text-[10px] font-bold", st.bg, st.text, st.border)}>
                              {st.label}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                size="xs"
                                variant="outline"
                                onClick={() => setSelectedTicketId(t.id)}
                                className="gap-1"
                              >
                                <MessageSquare className="size-3 text-primary" />
                                Reply ({t.comments?.length || 0})
                              </Button>
                              <Button
                                size="xs"
                                variant="outline"
                                onClick={() => {
                                  setStatusModalTicket(t);
                                  setStatusForm({
                                    status: t.status || "in_progress",
                                    assignedAgent: t.assignedAgent || "People Operations (HR)",
                                    resolutionNotes: t.resolutionNotes || "",
                                  });
                                }}
                                className="gap-1"
                              >
                                <UserCheck className="size-3" />
                                Assign / Status
                              </Button>
                              <Button aria-label="Delete"
                                size="icon"
                                variant="ghost"
                                onClick={async () => {
                                  if (await confirmAction(`Delete ticket ${t.ticketCode}?`)) {
                                    deleteTicketMut.mutate(t.id);
                                  }
                                }}
                                className="size-7 text-rose-600 hover:bg-rose-500/10"
                              >
                                <Trash2 className="size-3.5" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: LIVE SLA ANALYTICS */}
        <TabsContent value="analytics" className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="p-4 border">
              <span className="text-xs text-muted-foreground font-semibold">Avg First Staff Response</span>
              <h3 className="text-2xl font-bold tabular-nums mt-1">
                {stats?.avgResponseHours ? `${stats.avgResponseHours} hrs` : "—"}
              </h3>
              <p className="text-[11px] text-muted-foreground mt-1">Computed from live ticket replies</p>
            </Card>
            <Card className="p-4 border">
              <span className="text-xs text-muted-foreground font-semibold">Avg Resolution Time</span>
              <h3 className="text-2xl font-bold tabular-nums mt-1">
                {stats?.avgResolutionHours ? `${stats.avgResolutionHours} hrs` : "—"}
              </h3>
              <p className="text-[11px] text-muted-foreground mt-1">Across resolved tickets</p>
            </Card>
            <Card className="p-4 border">
              <span className="text-xs text-muted-foreground font-semibold">Within SLA Target</span>
              <h3 className="text-2xl font-bold text-emerald-600 tabular-nums mt-1">
                {stats?.withinSlaCount ?? 0} / {stats?.totalTickets ?? 0}
              </h3>
              <p className="text-[11px] text-emerald-600 font-semibold mt-1">{stats?.slaCompliance ?? 100}% compliant</p>
            </Card>
            <Card className="p-4 border">
              <span className="text-xs text-muted-foreground font-semibold">Overdue / Breached</span>
              <h3 className="text-2xl font-bold text-rose-600 tabular-nums mt-1">{stats?.breachedCount ?? 0} Tickets</h3>
              <p className="text-[11px] text-muted-foreground mt-1">Requires immediate escalation</p>
            </Card>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <Card className="p-5 border">
              <h4 className="font-bold text-sm mb-4">Live Volume by Desk / Category</h4>
              {!stats?.byCategory?.length ? (
                <p className="text-xs text-muted-foreground py-6 text-center">No tickets recorded yet.</p>
              ) : (
                <div className="space-y-3">
                  {stats.byCategory.map((c: any) => (
                    <div key={c.category} className="space-y-1">
                      <div className="flex justify-between text-xs font-semibold">
                        <span>{c.category}</span>
                        <span className="tabular-nums text-muted-foreground">
                          {c.count} ticket(s) · {c.resolvedCount} resolved ({c.pct}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-muted overflow-hidden">
                        <div className="h-full bg-primary rounded-full" style={{ width: `${c.pct}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card className="p-5 border">
              <h4 className="font-bold text-sm mb-4">Live Agent &amp; Queue Workload</h4>
              {!stats?.agentWorkload?.length ? (
                <p className="text-xs text-muted-foreground py-6 text-center">No agent assignments recorded yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {stats.agentWorkload.map((a: any) => (
                    <div key={a.agent} className="p-3 bg-muted/40 rounded-lg flex items-center justify-between text-xs">
                      <div>
                        <span className="font-bold block text-foreground">{a.agent}</span>
                        <span className="text-[11px] text-muted-foreground">
                          {a.resolved} resolved · {a.total} total assigned
                        </span>
                      </div>
                      <Badge variant="outline" className="tabular-nums">
                        {a.open + a.inProgress} active
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </TabsContent>

        {/* TAB 3: DB-BACKED SLA POLICIES */}
        <TabsContent value="sla" className="space-y-4">
          <Card className="border">
            <CardHeader className="pb-3 border-b">
              <CardTitle className="text-base font-bold flex items-center gap-2">
                <ShieldCheck className="size-4 text-primary" /> Tenant SLA Policy Matrix (Database-Backed)
              </CardTitle>
              <CardDescription className="text-xs">
                Persisted in tenant configuration and automatically applied to incoming employee tickets.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/30">
                    <TableHead>Tier / Key</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead>First Response</TableHead>
                    <TableHead>Resolution Target</TableHead>
                    <TableHead>Escalation</TableHead>
                    <TableHead>Target %</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isSlaLoading ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-8 text-xs text-muted-foreground">
                        Loading SLA policies...
                      </TableCell>
                    </TableRow>
                  ) : slaPolicies.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-8 text-xs text-muted-foreground">
                        No SLA policies configured yet. Click &ldquo;Add SLA Policy&rdquo; above.
                      </TableCell>
                    </TableRow>
                  ) : (
                    slaPolicies.map((sla) => (
                      <TableRow key={sla.id} className="text-xs">
                        <TableCell className="font-semibold">
                          <div>{sla.priority}</div>
                          <span className="text-[10px] uppercase text-muted-foreground">{sla.key}</span>
                        </TableCell>
                        <TableCell className="max-w-xs text-muted-foreground">{sla.description || "—"}</TableCell>
                        <TableCell className="tabular-nums font-semibold text-primary">{sla.responseHours}h</TableCell>
                        <TableCell className="tabular-nums font-semibold text-emerald-600">{sla.resolutionHours}h</TableCell>
                        <TableCell className="text-xs">
                          <span className="tabular-nums font-medium">{sla.escalationHours}h</span>
                          <span className="block text-[10px] text-muted-foreground">{sla.escalatesTo}</span>
                        </TableCell>
                        <TableCell className="tabular-nums font-semibold">{sla.targetCompliancePct}%</TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button aria-label="Edit"
                              size="icon"
                              variant="ghost"
                              className="size-7"
                              onClick={() => {
                                setEditingSla(sla);
                                setSlaForm({
                                  key: sla.key,
                                  priority: sla.priority,
                                  description: sla.description || "",
                                  responseHours: sla.responseHours,
                                  resolutionHours: sla.resolutionHours,
                                  escalationHours: sla.escalationHours || Math.max(1, Math.round(sla.resolutionHours / 2)),
                                  escalatesTo: sla.escalatesTo || "HR Operations Lead",
                                  targetCompliancePct: sla.targetCompliancePct || 95,
                                });
                                setIsSlaModalOpen(true);
                              }}
                            >
                              <Edit2 className="size-3.5" />
                            </Button>
                            <Button aria-label="Delete"
                              size="icon"
                              variant="ghost"
                              className="size-7 text-rose-600"
                              onClick={async () => {
                                if (await confirmAction(`Delete SLA policy "${sla.priority}"?`)) {
                                  deleteSlaMut.mutate(sla.id);
                                }
                              }}
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Dialog: Ticket Reply Thread */}
      <Dialog open={!!selectedTicket} onOpenChange={(open) => !open && setSelectedTicketId(null)}>
        {selectedTicket && (
          <DialogContent className="max-w-xl">
            <DialogHeader>
              <div className="flex items-center justify-between pr-6">
                <span className="tabular-nums font-bold text-primary text-sm">{selectedTicket.ticketCode}</span>
                <Badge variant="outline" className="capitalize text-[10px]">{selectedTicket.status}</Badge>
              </div>
              <DialogTitle className="text-base font-bold">{selectedTicket.subject}</DialogTitle>
              <DialogDescription className="text-xs">
                Requester: {selectedTicket.employee?.firstName} {selectedTicket.employee?.lastName} · Desk: {selectedTicket.category} · Assigned: {selectedTicket.assignedAgent || "Unassigned"}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-2 text-xs">
              <div className="p-3 bg-muted/40 rounded-lg">{selectedTicket.description}</div>

              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {(!selectedTicket.comments || selectedTicket.comments.length === 0) ? (
                  <p className="text-muted-foreground italic">No replies yet.</p>
                ) : (
                  selectedTicket.comments.map((c: any) => (
                    <div
                      key={c.id}
                      className={cn(
                        "p-2.5 rounded-lg border space-y-1",
                        c.isStaff ? "bg-primary/5 border-primary/20" : "bg-card"
                      )}
                    >
                      <div className="flex justify-between font-semibold text-[11px]">
                        <span>{c.isStaff ? `${c.authorName || "HR/Support"} (Staff)` : c.authorName || "Employee"}</span>
                        <span className="text-muted-foreground tabular-nums text-[10px]">
                          {new Date(c.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-foreground/90">{c.message}</p>
                    </div>
                  ))
                )}
              </div>

              <div className="flex gap-2">
                <Input
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Write an official staff reply (notifies employee)..."
                  className="text-xs h-9"
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && commentText.trim()) {
                      addReplyMut.mutate({ ticketId: selectedTicket.id, message: commentText.trim() });
                    }
                  }}
                />
                <Button
                  size="sm"
                  onClick={() => {
                    if (!commentText.trim()) return;
                    addReplyMut.mutate({ ticketId: selectedTicket.id, message: commentText.trim() });
                  }}
                  disabled={addReplyMut.isPending || !commentText.trim()}
                  className="gap-1"
                >
                  <Send className="size-3.5" /> Reply
                </Button>
              </div>
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setEmailTargetTicket(selectedTicket)}
                className="gap-1.5"
              >
                <Mail className="size-3.5" /> Email Requester
              </Button>
              {selectedTicket.status !== "resolved" && selectedTicket.status !== "closed" && (
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={() =>
                    updateTicketStatusMut.mutate({
                      id: selectedTicket.id,
                      status: "resolved",
                      assignedAgent: selectedTicket.assignedAgent,
                    })
                  }
                  disabled={updateTicketStatusMut.isPending}
                >
                  Mark Resolved
                </Button>
              )}
              <Button size="sm" variant="outline" onClick={() => setSelectedTicketId(null)}>
                Close
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>

      {/* Dialog: Assign Agent & Update Status */}
      <Dialog open={!!statusModalTicket} onOpenChange={(open) => !open && setStatusModalTicket(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">
              Assign Agent &amp; Update Status — {statusModalTicket?.ticketCode}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Changes notify the employee immediately in their Notifications Center.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <Label className="text-xs font-semibold">Status</Label>
              <Select value={statusForm.status} onValueChange={(v) => setStatusForm({ ...statusForm, status: v })}>
                <SelectTrigger className="mt-1 h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="open">Open</SelectItem>
                  <SelectItem value="in_progress">In Progress</SelectItem>
                  <SelectItem value="resolved">Resolved</SelectItem>
                  <SelectItem value="closed">Closed</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs font-semibold">Assigned Agent / Desk Queue</Label>
              <Input
                value={statusForm.assignedAgent}
                onChange={(e) => setStatusForm({ ...statusForm, assignedAgent: e.target.value })}
                placeholder="e.g. Finance & Payroll Dept"
                className="mt-1 h-9 text-xs"
                list="hr-helpdesk-agent-presets"
              />
              <datalist id="hr-helpdesk-agent-presets">
                {AGENT_PRESETS.map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>
            </div>
            <div>
              <Label className="text-xs font-semibold">Resolution / Update Notes</Label>
              <Textarea
                rows={3}
                value={statusForm.resolutionNotes}
                onChange={(e) => setStatusForm({ ...statusForm, resolutionNotes: e.target.value })}
                placeholder="Optional note shared with the employee..."
                className="mt-1 text-xs"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setStatusModalTicket(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={updateTicketStatusMut.isPending}
              onClick={() => {
                if (!statusModalTicket) return;
                updateTicketStatusMut.mutate({
                  id: statusModalTicket.id,
                  status: statusForm.status,
                  assignedAgent: statusForm.assignedAgent.trim() || undefined,
                  resolutionNotes: statusForm.resolutionNotes.trim() || undefined,
                });
              }}
            >
              Save &amp; Notify
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog: Create Ticket on Behalf of Employee */}
      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">Log Service Desk Ticket</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <Label className="text-xs font-semibold">Employee *</Label>
              <Select value={createForm.employeeId} onValueChange={(v) => setCreateForm({ ...createForm, employeeId: v })}>
                <SelectTrigger className="mt-1 h-9 text-xs">
                  <SelectValue placeholder="Select employee..." />
                </SelectTrigger>
                <SelectContent>
                  {employees.map((e: any) => (
                    <SelectItem key={e.id} value={e.id}>
                      {e.firstName} {e.lastName} ({e.employeeCode || e.email})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs font-semibold">Subject *</Label>
              <Input
                value={createForm.subject}
                onChange={(e) => setCreateForm({ ...createForm, subject: e.target.value })}
                placeholder="Summary of issue or request"
                className="mt-1 h-9 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-semibold">Desk / Category</Label>
                <Select value={createForm.category} onValueChange={(v) => setCreateForm({ ...createForm, category: v })}>
                  <SelectTrigger className="mt-1 h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Payroll & Salary">Payroll &amp; Salary</SelectItem>
                    <SelectItem value="HR Policies">HR Policies</SelectItem>
                    <SelectItem value="Leave & Attendance">Leave &amp; Attendance</SelectItem>
                    <SelectItem value="IT & Hardware">IT &amp; Hardware</SelectItem>
                    <SelectItem value="Assets & Equipment">Assets &amp; Equipment</SelectItem>
                    <SelectItem value="Workplace & Facilities">Workplace &amp; Facilities</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs font-semibold">Priority</Label>
                <Select value={createForm.priority} onValueChange={(v) => setCreateForm({ ...createForm, priority: v })}>
                  <SelectTrigger className="mt-1 h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="urgent">Urgent (4h)</SelectItem>
                    <SelectItem value="high">High (12h)</SelectItem>
                    <SelectItem value="medium">Medium (24h)</SelectItem>
                    <SelectItem value="low">Low (48h)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label className="text-xs font-semibold">Assigned Agent</Label>
              <Input
                value={createForm.assignedAgent}
                onChange={(e) => setCreateForm({ ...createForm, assignedAgent: e.target.value })}
                className="mt-1 h-9 text-xs"
              />
            </div>
            <div>
              <Label className="text-xs font-semibold">Description *</Label>
              <Textarea
                rows={3}
                value={createForm.description}
                onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
                className="mt-1 text-xs"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setIsCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={createTicketMut.isPending}
              onClick={() => {
                if (!createForm.employeeId || !createForm.subject.trim() || !createForm.description.trim()) {
                  toast.error("Employee, subject, and description are required.");
                  return;
                }
                createTicketMut.mutate(createForm);
              }}
            >
              Create Ticket
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog: DB-Backed SLA Policy CRUD */}
      <Dialog open={isSlaModalOpen} onOpenChange={setIsSlaModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">
              {editingSla ? "Edit SLA Policy" : "Create SLA Policy"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-semibold">Priority Key *</Label>
                <Select value={slaForm.key} onValueChange={(v) => setSlaForm({ ...slaForm, key: v })}>
                  <SelectTrigger className="mt-1 h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="urgent">urgent</SelectItem>
                    <SelectItem value="high">high</SelectItem>
                    <SelectItem value="medium">medium</SelectItem>
                    <SelectItem value="low">low</SelectItem>
                    <SelectItem value="payroll">payroll</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs font-semibold">Display Label *</Label>
                <Input
                  value={slaForm.priority}
                  onChange={(e) => setSlaForm({ ...slaForm, priority: e.target.value })}
                  className="mt-1 h-9 text-xs"
                />
              </div>
            </div>
            <div>
              <Label className="text-xs font-semibold">Scope &amp; Description</Label>
              <Input
                value={slaForm.description}
                onChange={(e) => setSlaForm({ ...slaForm, description: e.target.value })}
                placeholder="e.g. Payroll discrepancy or critical IT blocker"
                className="mt-1 h-9 text-xs"
              />
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <Label className="text-xs font-semibold">Response (h)</Label>
                <Input
                  type="number"
                  min={1}
                  value={slaForm.responseHours}
                  onChange={(e) => setSlaForm({ ...slaForm, responseHours: Number(e.target.value) })}
                  className="mt-1 h-9 text-xs"
                />
              </div>
              <div>
                <Label className="text-xs font-semibold">Resolution (h)</Label>
                <Input
                  type="number"
                  min={1}
                  value={slaForm.resolutionHours}
                  onChange={(e) => setSlaForm({ ...slaForm, resolutionHours: Number(e.target.value) })}
                  className="mt-1 h-9 text-xs"
                />
              </div>
              <div>
                <Label className="text-xs font-semibold">Target %</Label>
                <Input
                  type="number"
                  min={50}
                  max={100}
                  value={slaForm.targetCompliancePct}
                  onChange={(e) => setSlaForm({ ...slaForm, targetCompliancePct: Number(e.target.value) })}
                  className="mt-1 h-9 text-xs"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-semibold">Escalation (h)</Label>
                <Input
                  type="number"
                  min={1}
                  value={slaForm.escalationHours}
                  onChange={(e) => setSlaForm({ ...slaForm, escalationHours: Number(e.target.value) })}
                  className="mt-1 h-9 text-xs"
                />
              </div>
              <div>
                <Label className="text-xs font-semibold">Escalates To</Label>
                <Input
                  value={slaForm.escalatesTo}
                  onChange={(e) => setSlaForm({ ...slaForm, escalatesTo: e.target.value })}
                  className="mt-1 h-9 text-xs"
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setIsSlaModalOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={saveSlaMut.isPending}
              onClick={() => {
                if (!slaForm.priority.trim()) {
                  toast.error("Display label is required.");
                  return;
                }
                saveSlaMut.mutate({ id: editingSla?.id, data: slaForm });
              }}
            >
              {saveSlaMut.isPending ? "Saving..." : "Save Policy"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ModuleEmailSendDialog
        open={Boolean(emailTargetTicket)}
        onOpenChange={(o) => !o && setEmailTargetTicket(null)}
        module="helpdesk"
        title={`Email Ticket ${emailTargetTicket?.ticketCode || ""}`}
        description="Send an official helpdesk update to the employee."
        defaultTo={emailTargetTicket?.employee?.email || ""}
        defaultSubject={
          emailTargetTicket ? `[${emailTargetTicket.ticketCode}] ${emailTargetTicket.subject}` : "Ticket Update"
        }
        defaultBody={
          emailTargetTicket
            ? `Hello,\n\nUpdate on your ticket [${emailTargetTicket.ticketCode}]: ${emailTargetTicket.subject}\nStatus: ${emailTargetTicket.status}`
            : ""
        }
        sourceResourceId={emailTargetTicket?.id}
        endpoint={emailTargetTicket ? `/api/helpdesk/tickets/${emailTargetTicket.id}/email-update` : undefined}
        idPrefix="hr-helpdesk-email"
      />
    </div>
  );
}
