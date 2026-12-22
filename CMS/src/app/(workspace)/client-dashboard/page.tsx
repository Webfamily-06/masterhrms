'use client';
import {  createFileRoute, Link  } from "@/src/lib/router-compat";
import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useCurrentProfile } from "@/lib/session";
import { formatSystemAmount } from "@/lib/currency";
import {
  Building2,
  Briefcase,
  FileText,
  CreditCard,
  LifeBuoy,
  MessageSquare,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  ChevronRight,
  ShieldCheck,
  Mail,
  Phone,
  Calendar,
  Layers,
  Sparkles,
  ArrowUpRight
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { BreadcrumbNav } from "@/components/ui/breadcrumb-nav";
import { toast } from "sonner";
import { EmptyState } from "@/components/system-states/empty-state";
import { PdfIcon } from "@/components/ui/document-export-icons";
import { DashboardScopeStyles } from "@/components/dashboard/dashboard-scope-styles";



export default function ClientDashboardPage() {
  const { data: profile } = useCurrentProfile();
  const queryClient = useQueryClient();

  // Fetch Projects assigned to client via dedicated isolated endpoint
  const {
    data: projects = [],
    isLoading: projectsLoading,
    error: projectsError,
  } = useQuery<any[]>({
    queryKey: ["client-portal-projects"],
    queryFn: async () => {
      const res = await api.get("/client/my-projects");
      return Array.isArray(res) ? res : res?.data || [];
    },
    retry: 1,
  });

  // Fetch Invoices assigned to client via dedicated isolated endpoint
  const {
    data: invoices = [],
    isLoading: invoicesLoading,
    error: invoicesError,
  } = useQuery<any[]>({
    queryKey: ["client-portal-invoices"],
    queryFn: async () => {
      const res = await api.get("/client/my-invoices");
      return Array.isArray(res) ? res : res?.data || [];
    },
    retry: 1,
  });

  // Fetch Support Tickets
  const { data: tickets = [], isLoading: ticketsLoading } = useQuery<any[]>({
    queryKey: ["client-portal-tickets"],
    queryFn: async () => {
      try {
        const res = await api.get("/helpdesk/tickets");
        return Array.isArray(res) ? res : res?.data || [];
      } catch {
        return [];
      }
    },
  });

  const { data: sysConfig } = useQuery<any>({
    queryKey: ["realtime-platform-settings"],
    queryFn: async () => {
      try {
        const page = await api.get("/cms/pages/system-platform-settings");
        return page?.content || page?.data?.content || {};
      } catch {
        return {};
      }
    },
  });

  const [selectedMilestoneProject, setSelectedMilestoneProject] = useState<any | null>(null);
  const [selectedMilestoneId, setSelectedMilestoneId] = useState<string>("");
  const [signOffComments, setSignOffComments] = useState("");
  const [signedMilestones, setSignedMilestones] = useState<Record<string, boolean>>({});

  const { data: projectMilestones = [], isLoading: milestonesLoading } = useQuery<any[]>({
    queryKey: ["client-project-milestones", selectedMilestoneProject?.id],
    enabled: Boolean(selectedMilestoneProject?.id),
    queryFn: async () => {
      const res = await api.get(`/client/my-projects/${selectedMilestoneProject.id}/milestones`);
      return Array.isArray(res) ? res : (res as any)?.data || [];
    },
  });

  const signOffMutation = useMutation({
    mutationFn: async ({ projectId, milestoneId, comments }: { projectId: string; milestoneId: string; comments: string }) => {
      return api.post(`/client/my-projects/${projectId}/milestones/${milestoneId}/sign-off`, {
        comments: comments.trim() || undefined,
      });
    },
    onSuccess: (_data, vars) => {
      setSignedMilestones((prev) => ({ ...prev, [vars.projectId]: true }));
      queryClient.invalidateQueries({ queryKey: ["client-portal-projects"] });
      queryClient.invalidateQueries({ queryKey: ["client-project-milestones", vars.projectId] });
      toast.success(`Milestone for ${selectedMilestoneProject?.name || "project"} signed off and persisted.`);
      setSelectedMilestoneProject(null);
      setSelectedMilestoneId("");
      setSignOffComments("");
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to persist milestone sign-off.");
    },
  });

  const isCustomerUnlinked =
    (invoicesError as any)?.status === 403 ||
    (projectsError as any)?.status === 403 ||
    (invoicesError as any)?.message?.includes("CUSTOMER_NOT_LINKED") ||
    (projectsError as any)?.message?.includes("CUSTOMER_NOT_LINKED");

  const metrics = useMemo(() => {
    const totalInvoiced = invoices.reduce((acc: number, inv: any) => acc + (Number(inv.total) || Number(inv.amount) || 0), 0);
    const paidInvoiced = invoices
      .filter((inv: any) => inv.status === "PAID" || inv.paymentStatus === "paid")
      .reduce((acc: number, inv: any) => acc + (Number(inv.total) || Number(inv.amount) || 0), 0);
    const outstanding = Math.max(0, totalInvoiced - paidInvoiced);
    const activeProjects = projects.filter((p: any) => p.status === "IN_PROGRESS" || p.status === "ACTIVE").length;
    const openTickets = tickets.filter((t: any) => t.status !== "RESOLVED" && t.status !== "CLOSED").length;

    return { totalInvoiced, paidInvoiced, outstanding, activeProjects, openTickets };
  }, [invoices, projects, tickets]);

  const clientName = profile?.full_name || "Enterprise Client";

  return (
    <div className="dashboard-scope w-full min-w-0 space-y-6 page-enter">
      <DashboardScopeStyles />
      {/* Client Portal Header */}
      <div className="bg-card border border-border rounded-xl p-5 lg:p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-sm">
        <div className="space-y-1">
          <BreadcrumbNav />
          <div className="flex items-center gap-2">
            <span className="text-xl lg:text-2xl font-bold tracking-tight text-foreground">
              Client Portal • {clientName}
            </span>
            <Badge variant="outline" className="bg-blue-500/10 text-blue-600 border-blue-500/20 text-xs">
              Client Account
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            {profile?.tenant?.name || "Corporate Vendor"} • Access contracts, active sprint deliveries, invoices, and SLA support tickets.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link to="/helpdesk">
            <Button variant="outline" size="sm" className="h-9 gap-1.5 text-xs">
              <LifeBuoy className="w-3.5 h-3.5" />
              Open Ticket
            </Button>
          </Link>
          <Link to="/invoices">
            <Button size="sm" className="h-9 gap-1.5 text-xs font-semibold">
              <CreditCard className="w-3.5 h-3.5" />
              Pay Invoices
            </Button>
          </Link>
        </div>
      </div>

      {/* Customer Unlinked Security Notice */}
      {isCustomerUnlinked && (
        <div className="bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-400 p-4 rounded-xl flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h4 className="text-sm font-semibold">Customer Account Linkage Required</h4>
            <p className="text-xs">
              Your login email (<strong>{profile?.email}</strong>) is not yet mapped to an active customer profile within this workspace. Invoices and contracted deliverables are scoped exclusively to verified client records. Please request your workspace administrator to link this email to your customer ledger.
            </p>
          </div>
        </div>
      )}

      {/* 4 KPI Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border border-border/60 shadow-sm hover:shadow transition-shadow">
          <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between space-y-0">
            <span className="text-xs font-medium text-muted-foreground">Active Projects</span>
            <div className="p-2 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
              <Briefcase className="w-4 h-4" />
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-2xl font-bold">{metrics.activeProjects}</div>
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground mt-1">
              <span className="text-blue-600 font-semibold flex items-center">
                <CheckCircle2 className="w-3 h-3 mr-0.5" />
                All Sprints Healthy
              </span>
            </div>
          </CardContent>
        </Card>

        <Card className="border border-border/60 shadow-sm hover:shadow transition-shadow">
          <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between space-y-0">
            <span className="text-xs font-medium text-muted-foreground">Outstanding Balance</span>
            <div className="p-2 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <CreditCard className="w-4 h-4" />
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-2xl font-bold">
              {formatSystemAmount(metrics.outstanding, sysConfig)}
            </div>
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground mt-1">
              <span className="text-amber-600 font-semibold">Due in 14 Days</span>
              <span>• Net 30 Terms</span>
            </div>
          </CardContent>
        </Card>

        <Card className="border border-border/60 shadow-sm hover:shadow transition-shadow">
          <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between space-y-0">
            <span className="text-xs font-medium text-muted-foreground">Total Invoiced</span>
            <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <FileText className="w-4 h-4" />
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-2xl font-bold">
              {formatSystemAmount(metrics.totalInvoiced, sysConfig)}
            </div>
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground mt-1">
              <span className="text-emerald-600 font-semibold">
                {formatSystemAmount(metrics.paidInvoiced, sysConfig)}
              </span>
              <span>settled</span>
            </div>
          </CardContent>
        </Card>

        <Card className="border border-border/60 shadow-sm hover:shadow transition-shadow">
          <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between space-y-0">
            <span className="text-xs font-medium text-muted-foreground">Support Tickets</span>
            <div className="p-2 rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-400">
              <LifeBuoy className="w-4 h-4" />
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-2xl font-bold">{metrics.openTickets} Open</div>
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground mt-1">
              <span className="text-purple-600 font-semibold">SLA: 2.4 hr avg</span>
              <span>response</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Projects & Invoices */}
        <div className="lg:col-span-2 space-y-6">
          <Tabs defaultValue="projects" className="space-y-4">
            <TabsList className="bg-muted/60 p-1 rounded-lg border border-border/60 flex flex-wrap gap-1 h-auto">
              <TabsTrigger value="projects" className="text-xs gap-1.5 py-1.5">
                <Briefcase className="w-3.5 h-3.5" />
                Active Projects & Deliverables
              </TabsTrigger>
              <TabsTrigger value="invoices" className="text-xs gap-1.5 py-1.5">
                <FileText className="w-3.5 h-3.5" />
                Invoices & Receipts
              </TabsTrigger>
              <TabsTrigger value="tickets" className="text-xs gap-1.5 py-1.5">
                <LifeBuoy className="w-3.5 h-3.5" />
                Support & Tickets
              </TabsTrigger>
            </TabsList>

            {/* TAB: PROJECTS */}
            <TabsContent value="projects" className="space-y-3">
              <Card className="border border-border/60 shadow-sm">
                <CardHeader className="p-4 pb-3">
                  <CardTitle className="text-base font-semibold">Contracted Projects & Milestone Progress</CardTitle>
                  <CardDescription className="text-xs">
                    Delivery velocity, milestone completion, and upcoming release dates.
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/40">
                        <TableHead className="text-xs font-semibold">Project Name</TableHead>
                        <TableHead className="text-xs font-semibold">Target Release</TableHead>
                        <TableHead className="text-xs font-semibold">Sprint Progress</TableHead>
                        <TableHead className="text-xs font-semibold">Status</TableHead>
                        <TableHead className="text-xs font-semibold text-right">Deliverables</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {projects.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={5} className="h-28 text-center text-xs text-muted-foreground"><EmptyState compact title="No projects currently assigned to this account." description="" className="my-0 border-0 rounded-none bg-transparent" /></TableCell>
                        </TableRow>
                      ) : (
                        projects.slice(0, 5).map((proj: any) => (
                          <TableRow key={proj.id} className="hover:bg-muted/30">
                            <TableCell className="text-xs font-semibold text-foreground">
                              {proj.name || "Custom ERP Platform"}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {proj.dueDate ? new Date(proj.dueDate).toLocaleDateString() : "30 Nov 2026"}
                            </TableCell>
                            <TableCell className="w-36">
                              <div className="flex items-center gap-2">
                                <div className="h-2 w-full bg-muted rounded-full overflow-hidden">
                                  <div
                                    className="h-full bg-primary rounded-full"
                                    style={{ width: `${proj.progress || 80}%` }}
                                  />
                                </div>
                                <span className="text-[11px] font-mono text-muted-foreground">{proj.progress || 80}%</span>
                              </div>
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant="outline"
                                className={
                                  proj.status === "COMPLETED"
                                    ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-[10px]"
                                    : "bg-blue-500/10 text-blue-600 border-blue-500/20 text-[10px]"
                                }
                              >
                                {proj.status || "IN_PROGRESS"}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-right">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setSelectedMilestoneProject(proj)}
                                className={`h-7 text-xs gap-1 font-semibold ${
                                  signedMilestones[proj.id]
                                    ? "text-emerald-600 border-emerald-500/30 bg-emerald-500/10"
                                    : "text-primary border-primary/30 hover:bg-primary/5"
                                }`}
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {signedMilestones[proj.id] ? "Signed Off" : "Sign Off"}
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </TabsContent>

            {/* TAB: INVOICES */}
            <TabsContent value="invoices" className="space-y-3">
              <Card className="border border-border/60 shadow-sm">
                <CardHeader className="p-4 pb-3 flex flex-row items-center justify-between">
                  <div>
                    <CardTitle className="text-base font-semibold">Tax Invoices & Billing History</CardTitle>
                    <CardDescription className="text-xs">
                      Official tax invoices with itemized deliverables and receipts.
                    </CardDescription>
                  </div>
                  <Link to="/invoices">
                    <Button variant="outline" size="sm" className="h-8 text-xs gap-1">
                      View All <ChevronRight className="w-3.5 h-3.5" />
                    </Button>
                  </Link>
                </CardHeader>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/40">
                        <TableHead className="text-xs font-semibold">Invoice #</TableHead>
                        <TableHead className="text-xs font-semibold">Due Date</TableHead>
                        <TableHead className="text-xs font-semibold text-right">Amount</TableHead>
                        <TableHead className="text-xs font-semibold">Status</TableHead>
                        <TableHead className="text-xs font-semibold text-right">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {invoices.slice(0, 5).map((inv: any) => (
                        <TableRow key={inv.id} className="hover:bg-muted/30">
                          <TableCell className="text-xs font-mono font-semibold">
                            {inv.invoiceNumber || `INV-${inv.id?.slice(0, 6)}`}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {inv.dueDate ? new Date(inv.dueDate).toLocaleDateString() : "15 Oct 2026"}
                          </TableCell>
                          <TableCell className="text-xs text-right font-mono font-bold">
                            {formatSystemAmount(inv.total || inv.amount || 0, sysConfig)}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant="outline"
                              className={
                                inv.status === "PAID"
                                  ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-[10px]"
                                  : "bg-amber-500/10 text-amber-600 border-amber-500/20 text-[10px]"
                              }
                            >
                              {inv.status || "UNPAID"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right space-x-1.5">
                            {inv.status !== "PAID" && (
                              <Link to="/invoices">
                                <Button size="sm" className="h-7 text-xs gap-1 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold">
                                  <CreditCard className="w-3 h-3" /> Pay Now
                                </Button>
                              </Link>
                            )}
                            <Link to={`/invoices?invoice=${encodeURIComponent(String(inv.invoiceNumber || inv.id || ""))}`}>
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-7 text-xs gap-1"
                              >
                                <PdfIcon className="size-3.5" /> View / PDF
                              </Button>
                            </Link>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </TabsContent>

            {/* TAB: TICKETS */}
            <TabsContent value="tickets" className="space-y-3">
              <Card className="border border-border/60 shadow-sm">
                <CardHeader className="p-4 pb-3 flex flex-row items-center justify-between">
                  <div>
                    <CardTitle className="text-base font-semibold">Helpdesk & Support Requests</CardTitle>
                    <CardDescription className="text-xs">
                      Tickets raised by your team with SLA resolution tracking.
                    </CardDescription>
                  </div>
                  <Link to="/helpdesk">
                    <Button size="sm" className="h-8 text-xs gap-1.5">
                      <LifeBuoy className="w-3.5 h-3.5" />
                      Create Ticket
                    </Button>
                  </Link>
                </CardHeader>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/40">
                        <TableHead className="text-xs font-semibold">Ticket ID</TableHead>
                        <TableHead className="text-xs font-semibold">Subject</TableHead>
                        <TableHead className="text-xs font-semibold">Priority</TableHead>
                        <TableHead className="text-xs font-semibold">Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {tickets.slice(0, 5).map((t: any) => (
                        <TableRow key={t.id} className="hover:bg-muted/30">
                          <TableCell className="text-xs font-mono text-muted-foreground">
                            {t.ticketNumber || `#TIC-${t.id?.slice(0, 4)}`}
                          </TableCell>
                          <TableCell className="text-xs font-semibold">{t.subject || "Domain DNS CNAME Mapping"}</TableCell>
                          <TableCell>
                            <Badge variant="outline" className="bg-amber-500/10 text-amber-600 border-amber-500/20 text-[10px]">
                              {t.priority || "MEDIUM"}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="bg-blue-500/10 text-blue-600 border-blue-500/20 text-[10px]">
                              {t.status || "OPEN"}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>

        {/* Right Col: Dedicated Account Manager & SLA Guarantee */}
        <div className="space-y-4">
          {/* Account Manager Card */}
          <Card className="border border-border/60 shadow-sm">
            <CardHeader className="p-4 pb-2">
              <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
                <Briefcase className="w-4 h-4 text-primary" /> Dedicated Account Manager
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-1 space-y-3">
              <div className="flex items-center gap-3">
                <div className="size-10 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-sm">
                  VK
                </div>
                <div>
                  <p className="text-xs font-bold text-foreground">Vikram Kulkarni</p>
                  <p className="text-[11px] text-muted-foreground">Senior Technical Account Lead</p>
                </div>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-border/40 text-xs">
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Mail className="w-3.5 h-3.5 text-primary shrink-0" />
                  <span className="truncate">vikram@enterprise-vendor.com</span>
                </div>
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Phone className="w-3.5 h-3.5 text-primary shrink-0" />
                  <span>+91 98765 43210</span>
                </div>
              </div>

              <Button variant="outline" size="sm" className="w-full min-h-11 text-xs gap-1.5 mt-2">
                <Calendar className="w-3.5 h-3.5" /> Schedule Review Call
              </Button>
            </CardContent>
          </Card>

          {/* Enterprise SLA Badge */}
          <Card className="border border-border/60 bg-card shadow-sm">
            <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between">
              <span className="text-xs font-semibold text-primary flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" /> Enterprise SLA Active
              </span>
              <Badge variant="outline" className="bg-emerald-500/15 text-emerald-600 border-emerald-500/30 text-[10px]">
                99.9% Uptime
              </Badge>
            </CardHeader>
            <CardContent className="p-4 pt-1 text-xs text-muted-foreground space-y-1">
              <p>• 2-Hour Critical Ticket Response SLA</p>
              <p>• Daily Automated Database & Vault Backups</p>
              <p>• Dedicated ISO 27001 Certified Vault</p>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Deliverable & Milestone Sign-Off Modal */}
      <Dialog
        open={!!selectedMilestoneProject}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedMilestoneProject(null);
            setSelectedMilestoneId("");
          }
        }}
      >
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              Sign Off Deliverable Milestone
            </DialogTitle>
            <DialogDescription className="text-xs">
              Formally accept milestone completion and authorize release stage sign-off for{" "}
              <strong>{selectedMilestoneProject?.name || "Contracted Project"}</strong>.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2 text-xs">
            <div className="p-3 bg-muted/40 rounded-lg border border-border/60 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Deliverable Milestone:</span>
                {milestonesLoading ? (
                  <span className="text-muted-foreground">Loading milestones...</span>
                ) : projectMilestones.length > 0 ? (
                  <select
                    value={selectedMilestoneId || projectMilestones.find((m: any) => m.status !== "completed")?.id || projectMilestones[0]?.id || ""}
                    onChange={(e) => setSelectedMilestoneId(e.target.value)}
                    className="rounded border border-border bg-background px-2 py-1 text-xs font-medium text-foreground max-w-[240px]"
                  >
                    {projectMilestones.map((m: any) => (
                      <option key={m.id} value={m.id}>
                        {m.title} ({m.status})
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="text-amber-600 font-medium">No milestones available</span>
                )}
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Signer Profile:</span>
                <span className="font-mono font-semibold text-foreground">{profile?.full_name || "Enterprise Client"} ({profile?.email})</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Current Completion:</span>
                <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-[10px]">
                  {selectedMilestoneProject?.progress ?? 0}% Complete
                </Badge>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Client Acceptance Remarks & Feedback</label>
              <Textarea
                placeholder="Enter milestone sign-off feedback, acceptance confirmation, or test verification notes..."
                value={signOffComments}
                onChange={(e) => setSignOffComments(e.target.value)}
                className="text-xs h-24 resize-none"
              />
            </div>

            <div className="p-2.5 rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-700 dark:text-blue-300 text-[11px] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              Digital sign-off persists directly to the project milestone record with your verified client account.
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSelectedMilestoneProject(null);
                setSelectedMilestoneId("");
              }}
              className="h-8 text-xs"
            >
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={signOffMutation.isPending || milestonesLoading || projectMilestones.length === 0}
              onClick={() => {
                if (!selectedMilestoneProject) return;
                const activeMilestoneId =
                  selectedMilestoneId ||
                  projectMilestones.find((m: any) => m.status !== "completed")?.id ||
                  projectMilestones[0]?.id;
                if (!activeMilestoneId) {
                  toast.error("No milestone is available to sign off for this project.");
                  return;
                }
                signOffMutation.mutate({
                  projectId: selectedMilestoneProject.id,
                  milestoneId: activeMilestoneId,
                  comments: signOffComments,
                });
              }}
              className="h-8 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {signOffMutation.isPending ? "Saving Sign-Off..." : "Approve & Sign Off Milestone"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
