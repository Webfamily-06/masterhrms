'use client';
import { MeQueryErrorBanner } from "../../_shared/use-me-hub-tab";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useCurrentProfile, useSession } from "@/lib/session";
import { BreadcrumbNav } from "@/components/ui/breadcrumb-nav";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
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
  Flame,
  HelpCircle,
  LifeBuoy,
  MessageSquare,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Star,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { VideoConferencingSchedulerPanel } from "@/components/meetings/VideoConferencingSchedulerPanel";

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

function HelpdeskPage() {
  const { user } = useSession();
  const { data: profile } = useCurrentProfile(user);
  const tenantId = profile?.tenant_id || "default";
  const qc = useQueryClient();

  const [activeTab, setActiveTab] = useState<"tickets" | "insights" | "sla" | "meetings">("tickets");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>("all");
  const [selectedPriorityFilter, setSelectedPriorityFilter] = useState<string>("all");
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>("all");

  // Modals
  const [isCreateTicketOpen, setIsCreateTicketOpen] = useState(false);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [commentText, setCommentText] = useState("");
  const [csatTicket, setCsatTicket] = useState<any | null>(null);
  const [csatRating, setCsatRating] = useState<number>(5);
  const [csatFeedback, setCsatFeedback] = useState<string>("");

  const [ticketForm, setTicketForm] = useState({
    subject: "",
    category: "IT & Hardware",
    subCategory: "Laptop / Desktop",
    priority: "medium",
    description: "",
  });

  // Wave FS-3: Shared cascading Category -> Sub-Category taxonomy
  const { data: helpdeskTaxonomy } = useQuery<any>({
    queryKey: ["me-helpdesk-taxonomy", tenantId],
    queryFn: async () => {
      return await api.get("/helpdesk/taxonomy");
    },
    staleTime: 10 * 60_000,
  });

  const subCategoriesForSelected: string[] = useMemo(() => {
    const map: Record<string, string[]> = helpdeskTaxonomy?.subCategoriesByCategory || {
      "IT & Hardware": ["Laptop / Desktop", "VPN & Remote Access", "Email & Account Access", "Software License", "Other IT"],
      "Payroll & Salary": ["Payslip Discrepancy", "TDS / Tax Deduction", "EPF / UAN / ESIC", "Reimbursement Payout", "Bank Account Update"],
      "Leave & Attendance": ["Leave Balance Correction", "Biometric / Punch Issue", "Shift / Roster Change", "Regularization Query"],
      "HR Policies": ["HR Letter / NOC", "Benefits & Insurance", "Onboarding / Probation", "Policy Clarification"],
      "Workplace & Facilities": ["ID Card / Access Badge", "Seating & Desk", "Transport & Parking", "Office Maintenance"],
    };
    return map[ticketForm.category] || [];
  }, [helpdeskTaxonomy, ticketForm.category]);

  // Personal tickets query (server-scoped to authenticated employee on ESS)
  const { data: tickets = [], isLoading: isTicketsLoading, isError: isTicketsErr, refetch: refetchTickets } = useQuery<any[]>({
    queryKey: ["me-helpdesk-tickets", tenantId, selectedCategoryFilter, selectedPriorityFilter, selectedStatusFilter, searchQuery],
    queryFn: async () => {
      let url = `/helpdesk/tickets?category=${encodeURIComponent(selectedCategoryFilter)}&priority=${encodeURIComponent(selectedPriorityFilter)}&status=${encodeURIComponent(selectedStatusFilter)}`;
      if (searchQuery.trim()) url += `&search=${encodeURIComponent(searchQuery.trim())}`;
      const res: any = await api.get(url);
      return Array.isArray(res) ? res : [];
    },
  });

  // Read-only DB-backed SLA policies fetched from server
  const { data: slaResponse } = useQuery<any>({
    queryKey: ["me-helpdesk-sla-policies", tenantId],
    queryFn: async () => {
      try {
        const res: any = await api.get("/helpdesk/sla-policies");
        return res?.data || res || { policies: [], tiers: [] };
      } catch {
        return { policies: [], tiers: [] };
      }
    },
    staleTime: 60_000,
  });

  const slaPolicies: any[] = useMemo(() => {
    const list = slaResponse?.policies || slaResponse?.tiers || [];
    return Array.isArray(list) ? list : [];
  }, [slaResponse]);

  const selectedTicket = useMemo(
    () => (selectedTicketId ? tickets.find((t: any) => t.id === selectedTicketId) ?? null : null),
    [tickets, selectedTicketId]
  );

  // Clean personal ticket metrics computed strictly from the employee's actual tickets
  const personalMetrics = useMemo(() => {
    const total = tickets.length;
    const open = tickets.filter((t: any) => t.status === "open").length;
    const inProgress = tickets.filter((t: any) => t.status === "in_progress").length;
    const resolved = tickets.filter((t: any) => t.status === "resolved" || t.status === "closed").length;

    const nowMs = Date.now();
    let withinSla = 0;
    let breached = 0;
    const resHours: number[] = [];
    const byCat = new Map<string, number>();

    for (const t of tickets) {
      const createdMs = new Date(t.createdAt).getTime();
      const slaMs = Math.max(1, Number(t.slaHours || 24)) * 3600000;
      const done = t.status === "resolved" || t.status === "closed";
      const endMs = done && t.resolvedAt ? new Date(t.resolvedAt).getTime() : nowMs;
      if (Number.isFinite(createdMs) && endMs - createdMs > slaMs) breached += 1;
      else withinSla += 1;

      if (done && t.resolvedAt && Number.isFinite(createdMs)) {
        resHours.push(Math.max(0, (new Date(t.resolvedAt).getTime() - createdMs) / 3600000));
      }
      const cat = String(t.category || "General");
      byCat.set(cat, (byCat.get(cat) || 0) + 1);
    }

    const avgResolutionHours =
      resHours.length > 0 ? Math.round((resHours.reduce((a, b) => a + b, 0) / resHours.length) * 10) / 10 : null;
    const onTimePct = total > 0 ? Math.round((withinSla / total) * 100) : 100;
    const categories = Array.from(byCat.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([name, count]) => ({
        name,
        count,
        pct: total > 0 ? Math.round((count / total) * 100) : 0,
      }));

    return { total, open, inProgress, resolved, breached, onTimePct, avgResolutionHours, categories };
  }, [tickets]);

  const createTicketMut = useMutation({
    mutationFn: async (payload: typeof ticketForm) =>
      api.post("/api/v1/me/tickets", {
        subject: payload.subject.trim(),
        category: payload.category,
        subCategory: payload.subCategory || undefined,
        priority: payload.priority,
        description: payload.description.trim(),
      }),
    onSuccess: () => {
      toast.success("Support ticket submitted successfully!");
      qc.invalidateQueries({ queryKey: ["me-helpdesk-tickets"] });
      setIsCreateTicketOpen(false);
      setTicketForm({
        subject: "",
        category: "IT & Hardware",
        subCategory: "Laptop / Desktop",
        priority: "medium",
        description: "",
      });
    },
    onError: (e: any) => toast.error(e?.message || "Failed to create ticket"),
  });

  const addCommentMut = useMutation({
    mutationFn: async ({ ticketId, message }: { ticketId: string; message: string }) =>
      api.post(`/helpdesk/tickets/${ticketId}/comments`, { message, isStaff: false }),
    onSuccess: () => {
      toast.success("Reply added to your ticket thread");
      qc.invalidateQueries({ queryKey: ["me-helpdesk-tickets"] });
      setCommentText("");
    },
    onError: (e: any) => toast.error(e?.message || "Failed to post reply"),
  });

  // FIX-061: Employee CSAT rating submission
  const submitCsatMut = useMutation({
    mutationFn: async ({ ticketId, rating, feedback }: { ticketId: string; rating: number; feedback: string }) =>
      api.post(`/hr/wave4/helpdesk-tickets/${ticketId}/csat`, { rating, feedback }),
    onSuccess: () => {
      toast.success("Thank you! Your support satisfaction rating has been recorded.");
      qc.invalidateQueries({ queryKey: ["me-helpdesk-tickets"] });
      setCsatTicket(null);
      setCsatRating(5);
      setCsatFeedback("");
    },
    onError: (e: any) => toast.error(e?.message || "Failed to submit satisfaction rating"),
  });

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      {isTicketsErr && <MeQueryErrorBanner message="Unable to load helpdesk tickets." onRetry={() => void refetchTickets()} />}
      <BreadcrumbNav className="mb-4" />
      <PageHeader
        title="Internal Helpdesk & Employee Support"
        description="Raise and track your HR, payroll, IT hardware, leave, and workplace support requests."
        actions={
          <Button
            size="sm"
            onClick={() => setIsCreateTicketOpen(true)}
            className="text-xs font-bold h-9 shadow-sm gap-1.5 bg-primary text-primary-foreground"
          >
            <Plus className="size-3.5" />
            <span>Raise Support Ticket</span>
          </Button>
        }
      />

      <Tabs value={activeTab} onValueChange={(v: any) => setActiveTab(v)} className="space-y-6">
        <TabsList className="grid grid-cols-4 w-full sm:w-auto h-11 bg-secondary/50 p-1 border">
          <TabsTrigger value="tickets" className="text-xs font-bold gap-2">
            <LifeBuoy className="size-3.5" /> My Tickets ({tickets.length})
          </TabsTrigger>
          <TabsTrigger value="insights" className="text-xs font-bold gap-2">
            <BarChart3 className="size-3.5" /> My Metrics
          </TabsTrigger>
          <TabsTrigger value="sla" className="text-xs font-bold gap-2">
            <ShieldCheck className="size-3.5" /> Support SLAs
          </TabsTrigger>
          <TabsTrigger value="meetings" className="text-xs font-bold gap-2">
            <MessageSquare className="size-3.5" /> Support Calls
          </TabsTrigger>
        </TabsList>

        {/* ===================== TAB 1: MY TICKETS ===================== */}
        <TabsContent value="tickets" className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Card className="p-3.5 border shadow-2xs bg-card space-y-1">
              <span className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1.5">
                <LifeBuoy className="size-3.5 text-blue-500" /> My Total Tickets
              </span>
              <div className="text-xl font-black tabular-nums text-foreground">{personalMetrics.total}</div>
            </Card>
            <Card className="p-3.5 border shadow-2xs bg-card space-y-1">
              <span className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1.5">
                <Clock className="size-3.5 text-amber-500" /> Open
              </span>
              <div className="text-xl font-black tabular-nums text-amber-600">{personalMetrics.open}</div>
            </Card>
            <Card className="p-3.5 border shadow-2xs bg-card space-y-1">
              <span className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1.5">
                <AlertCircle className="size-3.5 text-blue-500" /> In Progress
              </span>
              <div className="text-xl font-black tabular-nums text-blue-600">{personalMetrics.inProgress}</div>
            </Card>
            <Card className="p-3.5 border shadow-2xs bg-emerald-500/5 border-emerald-500/20 space-y-1">
              <span className="text-[11px] font-bold text-emerald-600 flex items-center gap-1.5">
                <CheckCircle2 className="size-3.5" /> Resolved
              </span>
              <div className="text-xl font-black tabular-nums text-emerald-600">{personalMetrics.resolved}</div>
            </Card>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-muted/40 p-2.5 rounded-xl border">
            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search ticket code or subject..."
                  className="h-8 text-xs pl-8 w-52 bg-background"
                />
              </div>

              <Select value={selectedCategoryFilter} onValueChange={setSelectedCategoryFilter}>
                <SelectTrigger className="h-8 text-xs w-44 bg-background">
                  <SelectValue placeholder="All Categories" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Categories</SelectItem>
                  <SelectItem value="IT & Hardware">IT &amp; Hardware</SelectItem>
                  <SelectItem value="Payroll & Salary">Payroll &amp; Salary</SelectItem>
                  <SelectItem value="Leave & Attendance">Leave &amp; Attendance</SelectItem>
                  <SelectItem value="HR Policies">HR Policies</SelectItem>
                  <SelectItem value="Assets & Equipment">Assets &amp; Equipment</SelectItem>
                  <SelectItem value="Workplace & Facilities">Workplace &amp; Facilities</SelectItem>
                </SelectContent>
              </Select>

              <Select value={selectedPriorityFilter} onValueChange={setSelectedPriorityFilter}>
                <SelectTrigger className="h-8 text-xs w-32 bg-background">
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

            <Select value={selectedStatusFilter} onValueChange={setSelectedStatusFilter}>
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

          <Card className="border shadow-2xs">
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40 text-xs">
                    <TableHead className="text-xs">Ticket Code &amp; Subject</TableHead>
                    <TableHead className="text-xs">Category</TableHead>
                    <TableHead className="text-xs">Priority</TableHead>
                    <TableHead className="text-xs">Assigned Queue</TableHead>
                    <TableHead className="text-xs">Status</TableHead>
                    <TableHead className="text-xs text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isTicketsLoading ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-muted-foreground py-10 text-xs">
                        Loading your tickets...
                      </TableCell>
                    </TableRow>
                  ) : tickets.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-muted-foreground py-10 text-xs">
                        You have not raised any tickets yet. Click &ldquo;Raise Support Ticket&rdquo; to contact HR, Payroll, or IT.
                      </TableCell>
                    </TableRow>
                  ) : (
                    tickets.map((t: any) => {
                      const pri = PRIORITY_CONFIG[t.priority] || PRIORITY_CONFIG.medium;
                      const st = STATUS_CONFIG[t.status] || STATUS_CONFIG.open;
                      const PriIcon = pri.icon;

                      return (
                        <TableRow key={t.id} className="hover:bg-muted/20 text-xs">
                          <TableCell>
                            <span className="tabular-nums font-bold text-primary block">{t.ticketCode}</span>
                            <span className="font-semibold text-foreground block max-w-[280px] truncate">{t.subject}</span>
                            <span className="text-[10px] text-muted-foreground tabular-nums">
                              {new Date(t.createdAt).toLocaleDateString()} · SLA {t.slaHours || 24}h
                            </span>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="text-[10px] font-medium bg-muted/40">
                              {t.category}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className={cn("text-[10px] font-bold capitalize gap-1", pri.bg, pri.text, pri.border)}>
                              <PriIcon className="size-3" /> {t.priority}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-muted-foreground text-xs">
                            {t.assignedAgent || "Pending Assignment"}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className={cn("text-[10px] font-bold", st.bg, st.text, st.border)}>
                              {st.label}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {(t.status === "resolved" || t.status === "closed") && (
                                t.csatRating ? (
                                  <Badge variant="outline" className="text-[10px] font-bold bg-amber-500/10 text-amber-700 border-amber-500/30 gap-1">
                                    <Star className="size-3 fill-amber-500 text-amber-500" /> {t.csatRating}/5
                                  </Badge>
                                ) : (
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    onClick={() => {
                                      setCsatTicket(t);
                                      setCsatRating(5);
                                      setCsatFeedback("");
                                    }}
                                    className="min-h-11 px-2.5 text-[11px] font-semibold gap-1"
                                  >
                                    <Star className="size-3.5 text-amber-500" />
                                    Rate Support
                                  </Button>
                                )
                              )}
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setSelectedTicketId(t.id)}
                                className="min-h-11 text-[11px] font-semibold gap-1"
                              >
                                <MessageSquare className="size-3 text-primary" />
                                Thread ({t.comments?.length || 0})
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

        {/* ===================== TAB 2: PERSONAL TICKET METRICS ===================== */}
        <TabsContent value="insights" className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="p-4 border shadow-2xs space-y-1.5">
              <span className="text-xs text-muted-foreground font-semibold">Your Resolution Rate</span>
              <h3 className="text-2xl font-black text-foreground tabular-nums">
                {personalMetrics.total > 0 ? Math.round((personalMetrics.resolved / personalMetrics.total) * 100) : 0}%
              </h3>
              <p className="text-[11px] text-muted-foreground">
                {personalMetrics.resolved} of {personalMetrics.total} ticket(s) resolved
              </p>
            </Card>
            <Card className="p-4 border shadow-2xs space-y-1.5">
              <span className="text-xs text-muted-foreground font-semibold">Avg Resolution Time</span>
              <h3 className="text-2xl font-black text-foreground tabular-nums">
                {personalMetrics.avgResolutionHours !== null ? `${personalMetrics.avgResolutionHours} hrs` : "—"}
              </h3>
              <p className="text-[11px] text-muted-foreground">Computed from your closed tickets</p>
            </Card>
            <Card className="p-4 border shadow-2xs space-y-1.5">
              <span className="text-xs text-muted-foreground font-semibold">On-Time SLA Tracking</span>
              <h3 className="text-2xl font-black text-emerald-600 tabular-nums">{personalMetrics.onTimePct}%</h3>
              <p className="text-[11px] text-muted-foreground">Based on workspace SLA targets</p>
            </Card>
            <Card className="p-4 border shadow-2xs space-y-1.5">
              <span className="text-xs text-muted-foreground font-semibold">Overdue Tickets</span>
              <h3 className="text-2xl font-black text-rose-600 tabular-nums">{personalMetrics.breached}</h3>
              <p className="text-[11px] text-muted-foreground">Past target resolution window</p>
            </Card>
          </div>

          <Card className="p-5 border">
            <h4 className="font-bold text-sm mb-4">Your Tickets by Category</h4>
            {personalMetrics.categories.length === 0 ? (
              <p className="text-xs text-muted-foreground py-6 text-center">
                No personal ticket history yet. Raise a ticket to see your category breakdown here.
              </p>
            ) : (
              <div className="space-y-3">
                {personalMetrics.categories.map((c) => (
                  <div key={c.name} className="space-y-1">
                    <div className="flex justify-between text-xs font-semibold">
                      <span>{c.name}</span>
                      <span className="tabular-nums text-muted-foreground">
                        {c.count} ticket(s) ({c.pct}%)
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
        </TabsContent>

        {/* ===================== TAB 3: READ-ONLY WORKSPACE SLA TARGETS ===================== */}
        <TabsContent value="sla" className="space-y-4">
          <Card>
            <CardHeader className="pb-3 border-b">
              <CardTitle className="text-base font-bold flex items-center gap-2">
                <ShieldCheck className="size-4 text-primary" /> Support Response &amp; Resolution Targets
              </CardTitle>
              <CardDescription className="text-xs">
                Official workspace SLA commitments configured by HR &amp; IT Operations.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/30">
                    <TableHead className="text-xs font-bold">Priority Tier</TableHead>
                    <TableHead className="text-xs font-bold">Scope</TableHead>
                    <TableHead className="text-xs font-bold">First Response</TableHead>
                    <TableHead className="text-xs font-bold">Resolution Target</TableHead>
                    <TableHead className="text-xs font-bold">Escalation Path</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {slaPolicies.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center py-8 text-xs text-muted-foreground">
                        Standard support SLAs apply (Urgent 4h, High 12h, Medium 24h, Low 48h).
                      </TableCell>
                    </TableRow>
                  ) : (
                    slaPolicies.map((sla: any) => (
                      <TableRow key={sla.id || sla.key}>
                        <TableCell className="text-xs font-bold">{sla.priority}</TableCell>
                        <TableCell className="text-xs text-muted-foreground max-w-xs">{sla.description || "Standard priority tier"}</TableCell>
                        <TableCell className="text-xs tabular-nums font-semibold text-primary">{sla.responseHours}h</TableCell>
                        <TableCell className="text-xs tabular-nums font-semibold text-emerald-600">{sla.resolutionHours}h</TableCell>
                        <TableCell className="text-xs text-foreground">{sla.escalatesTo || "HR & Support Lead"}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ===================== TAB 4: SUPPORT CALLS ===================== */}
        <TabsContent value="meetings" className="space-y-4">
          <VideoConferencingSchedulerPanel
            sourceModule="helpdesk"
            ticketId={tickets[0]?.id || undefined}
            defaultTitle={tickets[0] ? `Support Troubleshooting - ${tickets[0].subject}` : "Live Support Troubleshooting"}
            subTypeOptions={[
              { value: "support_troubleshooting", label: "Live Troubleshooting" },
              { value: "escalation_review", label: "Escalation Review" },
            ]}
          />
        </TabsContent>
      </Tabs>

      {/* Modal: Create Ticket */}
      <Dialog open={isCreateTicketOpen} onOpenChange={setIsCreateTicketOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <LifeBuoy className="size-5 text-primary" /> Raise Support Ticket
            </DialogTitle>
            <DialogDescription className="text-xs">
              Submit your request to Payroll, HR, IT, or Facilities with live SLA tracking.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2">
            <div>
              <Label className="text-xs font-bold">Ticket Subject *</Label>
              <Input
                placeholder="e.g. Payslip tax query / Laptop issue"
                value={ticketForm.subject}
                onChange={(e) => setTicketForm({ ...ticketForm, subject: e.target.value })}
                className="mt-1 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-bold">Category</Label>
                <Select
                  value={ticketForm.category}
                  onValueChange={(val) => {
                    const nextSubs =
                      helpdeskTaxonomy?.subCategoriesByCategory?.[val] || [];
                    setTicketForm({
                      ...ticketForm,
                      category: val,
                      subCategory: nextSubs[0] || "",
                    });
                  }}
                >
                  <SelectTrigger className="mt-1 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="IT & Hardware">IT &amp; Hardware</SelectItem>
                    <SelectItem value="Payroll & Salary">Payroll &amp; Salary</SelectItem>
                    <SelectItem value="Leave & Attendance">Leave &amp; Attendance</SelectItem>
                    <SelectItem value="HR Policies">HR Policies</SelectItem>
                    <SelectItem value="Assets & Equipment">Assets &amp; Equipment</SelectItem>
                    <SelectItem value="Workplace & Facilities">Workplace &amp; Facilities</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label className="text-xs font-bold">Priority</Label>
                <Select value={ticketForm.priority} onValueChange={(val) => setTicketForm({ ...ticketForm, priority: val })}>
                  <SelectTrigger className="mt-1 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="urgent" className="text-rose-600 font-bold">Urgent (SLA 4h)</SelectItem>
                    <SelectItem value="high" className="text-amber-600 font-bold">High (SLA 12h)</SelectItem>
                    <SelectItem value="medium">Medium (SLA 24h)</SelectItem>
                    <SelectItem value="low">Low (SLA 48h)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {subCategoriesForSelected.length > 0 && (
              <div>
                <Label className="text-xs font-bold">Sub-Category</Label>
                <Select
                  value={ticketForm.subCategory}
                  onValueChange={(val) => setTicketForm({ ...ticketForm, subCategory: val })}
                >
                  <SelectTrigger className="mt-1 text-xs">
                    <SelectValue placeholder="Select sub-category" />
                  </SelectTrigger>
                  <SelectContent>
                    {subCategoriesForSelected.map((sub) => (
                      <SelectItem key={sub} value={sub}>
                        {sub}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between">
                <Label className="text-xs font-bold">Description *</Label>
                <span className="text-[11px] tabular-nums text-muted-foreground">
                  {ticketForm.description.length}/500
                </span>
              </div>
              <Textarea
                rows={4}
                maxLength={500}
                placeholder="Describe your question, error details, or request..."
                value={ticketForm.description}
                onChange={(e) => setTicketForm({ ...ticketForm, description: e.target.value })}
                className="mt-1 text-sm"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setIsCreateTicketOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={() => {
                if (ticketForm.subject.trim().length < 3) {
                  toast.error("Ticket subject must be at least 3 characters.");
                  return;
                }
                if (ticketForm.description.trim().length < 5) {
                  toast.error("Ticket description must be at least 5 characters.");
                  return;
                }
                createTicketMut.mutate(ticketForm);
              }}
              disabled={createTicketMut.isPending}
              className="font-bold"
            >
              {createTicketMut.isPending ? "Submitting..." : "Submit Ticket"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog: Ticket Detail Thread */}
      <Dialog open={!!selectedTicket} onOpenChange={(open) => !open && setSelectedTicketId(null)}>
        {selectedTicket && (
          <DialogContent className="max-w-xl">
            <DialogHeader>
              <div className="flex items-center justify-between pr-6">
                <span className="tabular-nums font-black text-primary text-sm">{selectedTicket.ticketCode}</span>
                <Badge variant="outline" className="text-[10px] font-bold capitalize">
                  {selectedTicket.status}
                </Badge>
              </div>
              <DialogTitle className="text-base font-bold text-foreground">{selectedTicket.subject}</DialogTitle>
            </DialogHeader>

            <div className="space-y-4 py-2 text-xs">
              <div className="p-3 bg-muted/40 rounded-lg space-y-1">
                <div className="flex justify-between text-muted-foreground">
                  <span>Category: <strong>{selectedTicket.category}</strong></span>
                  <span>Priority: <strong className="capitalize">{selectedTicket.priority}</strong></span>
                </div>
                {selectedTicket.description && (
                  <p className="text-foreground pt-1 border-t mt-1 leading-relaxed">{selectedTicket.description}</p>
                )}
              </div>

              <div>
                <h4 className="font-bold text-xs mb-2 flex items-center gap-1.5">
                  <MessageSquare className="size-3.5 text-primary" /> Conversation Thread
                </h4>
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {(!selectedTicket.comments || selectedTicket.comments.length === 0) ? (
                    <p className="text-muted-foreground italic text-[11px]">No replies posted yet.</p>
                  ) : (
                    selectedTicket.comments.map((c: any) => (
                      <div key={c.id} className="p-2.5 rounded-lg border bg-card space-y-1">
                        <div className="flex justify-between font-bold text-[11px]">
                          <span>{c.isStaff ? "Support Specialist" : "You"}</span>
                          <span className="text-muted-foreground tabular-nums text-[9px]">
                            {new Date(c.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <p className="text-muted-foreground">{c.message}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="flex gap-2">
                <Input
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Type a follow-up message..."
                  className="text-xs h-9"
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && commentText.trim()) {
                      addCommentMut.mutate({ ticketId: selectedTicket.id, message: commentText.trim() });
                    }
                  }}
                />
                <Button
                  size="sm"
                  onClick={() => {
                    if (!commentText.trim()) return;
                    addCommentMut.mutate({ ticketId: selectedTicket.id, message: commentText.trim() });
                  }}
                  disabled={addCommentMut.isPending || !commentText.trim()}
                  className="h-9 gap-1 font-bold text-xs"
                >
                  <Send className="size-3.5" /> Send
                </Button>
              </div>
            </div>

            <DialogFooter>
              <Button size="sm" onClick={() => setSelectedTicketId(null)}>
                Close
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>

      {/* FIX-061: Employee CSAT Rating Modal */}
      <Dialog open={!!csatTicket} onOpenChange={(open) => !open && setCsatTicket(null)}>
        {csatTicket && (
          <DialogContent variant="modal" className="max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-base font-bold">
                <Star className="size-5 text-amber-500 fill-amber-500" /> Rate Support Experience
              </DialogTitle>
              <DialogDescription className="text-xs">
                How satisfied are you with the resolution of <strong>{csatTicket.ticketCode}</strong> ({csatTicket.subject})?
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-2">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold">Satisfaction Rating (1–5) *</Label>
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      aria-label={`Rate ${star} out of 5`}
                      onClick={() => setCsatRating(star)}
                      className={cn(
                        "min-h-11 min-w-11 rounded-lg border flex items-center justify-center transition-colors",
                        csatRating >= star
                          ? "bg-amber-500/15 border-amber-500 text-amber-600"
                          : "bg-background border-border text-muted-foreground hover:bg-muted"
                      )}
                    >
                      <Star className={cn("size-5", csatRating >= star && "fill-amber-500 text-amber-500")} />
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="csat-feedback" className="text-xs font-bold">
                  Optional Feedback
                </Label>
                <Textarea
                  id="csat-feedback"
                  rows={3}
                  value={csatFeedback}
                  onChange={(e) => setCsatFeedback(e.target.value)}
                  placeholder="Share what went well or how our support team can improve..."
                  className="text-base"
                />
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" className="min-h-11" onClick={() => setCsatTicket(null)}>
                Cancel
              </Button>
              <Button
                className="min-h-11 font-bold"
                disabled={submitCsatMut.isPending}
                onClick={() =>
                  submitCsatMut.mutate({
                    ticketId: csatTicket.id,
                    rating: csatRating,
                    feedback: csatFeedback.trim(),
                  })
                }
              >
                {submitCsatMut.isPending ? "Submitting..." : "Submit Rating"}
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}

export default HelpdeskPage;
