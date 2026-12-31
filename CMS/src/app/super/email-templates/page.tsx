'use client';
import { BreadcrumbNav } from "@/components/ui/breadcrumb-nav";
import {  createFileRoute  } from "@/src/lib/router-compat";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useState, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { toast } from "sonner";
import Link from "next/link";
import { Mail, Code, Eye, Save, RefreshCw, Loader2, Send, RotateCcw } from "lucide-react";
import { UNIVERSAL_SUPER_ADMIN_TEMPLATES } from "@/lib/super-universal-templates";
import { substituteUniversalEmailVars } from "@/lib/email-design-system";
import { useAppConfig } from "@/lib/useAppConfig";

import { PageHeader } from "@/components/ui/page-header";
import { Alert } from "@/components/ui/alert";
import { confirmAction } from "@/components/providers/GlobalConfirmDialogHost";
const MOVED_TO_TENANT_CATEGORIES = new Set(["HR", "Calendar", "Tasks", "Invoices", "Payroll"]);



export type EmailTemplate = {
  id: string;
  name: string;
  subject: string;
  category: "HR" | "Subscription" | "Onboarding" | "Payroll" | "Security" | "Invoices" | "Calendar" | "Tasks" | string;
  html_body: string;
  variables: string[];
};

const SAMPLE_VARS: Record<string, string> = {
  company_name: "Acme Global Solutions",
  tenant_name: "Acme Global Solutions",
  tenant_id: "ten_acme_891",
  plan_name: "Enterprise Tier",
  expiry_date: "Oct 18, 2026",
  days_remaining: "15",
  suspension_date: "Oct 3, 2026, 02:00 UTC",
  suspension_reason: "Billing cycle overdue beyond permitted grace period",
  support_email: "support@example.com",
  renewal_url: "https://example.com/subscription",
  storage_used: "10.4 GB",
  storage_limit: "10.0 GB",
  usage_percent: "104%",
  storage_url: "https://acme.masterhrms.com/tenant/storage",
  addon_name: "WhatsApp ESS Bot & Broadcast Suite",
  invoice_number: "INV-ADDON-2026-0092",
  billing_cycle: "Monthly Add-on",
  total_amount: "INR 2,358.82",
  payment_method: "Razorpay (UPI / NetBanking)",
  renews_at: "Nov 30, 2026",
  billing_url: "https://acme.masterhrms.com/tenant/addon",
  user_role: "HR Executive",
  department_name: "People Operations",
  admin_name: "Sarah Jenkins",
  user_name: "Sarah Jenkins",
  login_url: "https://acme.masterhrms.com/auth",
  workspace_url: "https://acme.masterhrms.com",
  activation_url: "https://www.masterhrms.com/tenant/activate?token=demo_a9f82c10e7b44f91d8c2",
  expires_in_hours: "72",
  admin_email: "admin@acmeglobal.com",
  login_email: "admin@acmeglobal.com",
  username: "admin@acmeglobal.com",
  email: "admin@acmeglobal.com",
  password: "Welcome@2026#9x",
  employee_name: "Alex Morgan",
  month: "September 2026",
  net_pay: "$5,420.00",
  payslip_url: "https://example.com/payroll",
  COMPANY_NAME: "Enterprise ERP Platform",
  COMPANY_ADDRESS: "Technology Park, Suite 400",
  CONTACT_NUMBER: "+1 (555) 019-2834",
  SUPPORT_EMAIL: "billing@example.com",
  INVOICE_NUMBER: "INV-2026-0042",
  INVOICE_DATE: "03 Oct 2026",
  TENANT_NAME: "Acme Cloud Corp",
  TENANT_EMAIL: "admin@acmecloud.com",
  PAYMENT_METHOD: "Razorpay (UPI / NetBanking)",
  RAZORPAY_PAYMENT_ID: "pay_Oz92B450Kx71",
  PAYMENT_STATUS: "PAID",
  PLAN_NAME: "Growth Enterprise Plan",
  PLAN_DESCRIPTION: "Complete 16-Module HRM Suite, Advanced Accounting, CRM & 500+ Ecosystem Addons",
  SUBTOTAL: "₹3,990.00",
  TAX_AMOUNT: "₹718.20",
  TOTAL_AMOUNT: "₹4,708.20",
  reset_url: "https://example.com/auth?mode=reset&token=sec_tok_9918bc42",
  expiry_minutes: "60",
  recipientName: "Alex Morgan",
  eventTitle: "Quarterly Strategy Review & KPI Planning",
  eventDate: "Friday, October 24, 2026",
  eventStartTime: "10:00 AM",
  eventEndTime: "11:30 AM",
  eventLocation: "Conference Room B / Google Meet",
  eventCategory: "Strategy",
  organizerName: "Sarah Jenkins",
  eventDescription: "Reviewing Q3 business performance and aligning team targets for the upcoming quarter.",
  reminderText: "Event starts in 1 hour",
  calendarUrl: "/calendar",
  task_title: "Q4 Performance Benchmarking & Team Audit",
  taskTitle: "Q4 Performance Benchmarking & Team Audit",
  task_description: "Complete cross-department benchmarking analysis with assigned leads.",
  taskDescription: "Complete cross-department benchmarking analysis with assigned leads.",
  assigner_name: "Sarah Jenkins (HR Director)",
  assignerName: "Sarah Jenkins (HR Director)",
  assignee_name: "Alex Morgan",
  assigneeName: "Alex Morgan",
  priority: "High",
  start_date: "26 Oct 2026",
  startDate: "26 Oct 2026",
  due_date: "31 Oct 2026",
  dueDate: "31 Oct 2026",
  task_url: "/hr/todo?taskId=task-bench-402",
  taskUrl: "/hr/todo?taskId=task-bench-402",
  app_name: "Master HRMS & ERP",
  appName: "Master HRMS & ERP",
  // HR Workflow Email Template Sample Variables
  employee_code: "EMP-1024",
  employee_email: "alex.morgan@company.com",
  candidate_name: "Priya Sharma",
  recipient_name: "HR Manager",
  user_email: "alex.morgan@company.com",
  role_name: "HR Executive",
  portal_url: "https://app.masterhrms.com",
  document_title: "Employee Code of Conduct 2026",
  document_category: "Compliance Documents",
  assigned_by: "Sarah Jenkins",
  note: "Please review and acknowledge before the due date.",
  award_type: "Employee of the Quarter",
  award_date: "2026-11-25",
  award_gift: "Trophy + Gift Voucher",
  award_description: "For exceptional leadership and timely project delivery.",
  job_title: "Senior Full-Stack Engineer",
  status: "Approved",
  stage: "Technical Interview",
  updated_date: "2026-11-25",
  remarks: "Proceeding to the next step.",
  complaint_id: "CMP-204",
  complaint_title: "Shift Allocation Concern",
  submitted_by: "Elena Rostova",
  against_employee: "Operations Desk",
  complaint_date: "2026-11-25",
  description: "Detailed summary logged in HR portal.",
  contract_number: "EMP-2026-1105",
  contract_type: "Permanent Full-time",
  end_date: "2028-11-30",
  salary: "₹12,00,000.00",
  updated_by: "HR Admin",
  department: "Engineering",
  designation: "Software Engineer",
  branch: "Headquarters",
  joining_date: "2026-12-01",
  from_branch: "Chennai Branch",
  from_department: "Support",
  to_branch: "Bengaluru HQ",
  to_department: "Engineering",
  transfer_date: "2026-12-15",
  reason: "Role progression and team alignment",
  interview_date: "2026-11-28",
  interview_time: "11:00 AM",
  interviewer_name: "Marcus Vance",
  location: "Zoom Video Call",
  meeting_link: "https://meet.masterhrms.com/m/abc-123",
  feedback: "Strong technical and communication skills.",
  application_id: "APP-8842",
  applied_date: "2026-11-24",
  leave_type: "Annual Leave",
  total_days: "3",
  approver_name: "Sarah Jenkins",
  offered_salary: "₹15,00,000.00",
  pay_period: "November 2026",
  pay_date: "2026-11-30",
  net_salary: "₹95,000.00",
  previous_designation: "Software Engineer",
  new_designation: "Senior Software Engineer",
  promotion_date: "2026-12-01",
  salary_adjustment: "+15%",
  resignation_date: "2026-11-25",
  last_working_day: "2026-12-25",
  termination_type: "Voluntary / Mutual",
  notice_date: "2026-11-25",
  termination_date: "2026-12-15",
  trip_purpose: "Annual Client Summit",
  destination: "Mumbai",
  advance_amount: "₹25,000.00",
  warning_type: "Written",
  warning_date: "2026-11-25",
  warning_subject: "Attendance Policy Compliance",
  severity: "Medium",
  tenant_logo_url: "/logo.webp",
  tenant_tagline: "Smart HR. Better Workforce.",
  tenant_brand_color: "#1d4ed8",
  platform_logo_url: "/logo.webp",
  platform_support_email: "support@masterhrms.com",
  platform_website: "https://masterhrms.com",
  platform_website_label: "masterhrms.com",
  platform_copyright: "© 2026 MasterHRMS. All rights reserved.",
  platform_playstore_url: "https://play.google.com/store",
  platform_appstore_url: "https://apps.apple.com",
  platform_privacy_url: "https://masterhrms.com/privacy-policy",
  platform_social_facebook: "https://facebook.com",
  platform_social_x: "https://x.com",
  platform_social_instagram: "https://instagram.com",
  platform_social_linkedin: "https://linkedin.com",
  platform_social_youtube: "https://youtube.com",
};

const SUPER_DEFAULT_TEMPLATES: EmailTemplate[] = UNIVERSAL_SUPER_ADMIN_TEMPLATES;

function EmailTemplatesAdmin() {
  const qc = useQueryClient();
  const { appConfig } = useAppConfig();
  const [selectedId, setSelectedId] = useState("subscription-reminder-15d");
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [activeView, setActiveView] = useState<"code" | "preview">("preview");
  const [testModalOpen, setTestModalOpen] = useState(false);
  const [testEmailAddress, setTestEmailAddress] = useState("");
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [draftTemplates, setDraftTemplates] = useState<EmailTemplate[] | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  // 1. Fetch email templates from CMS API
  const {
    data: templates,
    isLoading,
    isError,
    error: templatesError,
    refetch,
  } = useQuery({
    queryKey: ["realtime-email-templates"],
    queryFn: async () => {
      try {
        const page = await api.get("/cms/pages/system-email-templates");
        if (page?.content && Array.isArray(page.content.templates) && page.content.templates.length > 0) {
          // Keep only Super Admin platform templates (HR, Calendar, Tasks, Invoices, Payroll live in /tenant/mail-templates)
          const fetchedMap = new Map(
            (page.content.templates as EmailTemplate[])
              .filter((t) => !MOVED_TO_TENANT_CATEGORIES.has(t.category))
              .map((t) => [t.id, t])
          );
          const merged: EmailTemplate[] = [];
          for (const def of SUPER_DEFAULT_TEMPLATES) {
            const saved = fetchedMap.get(def.id);
            // Automatically upgrade legacy et-1 Welcome Email if it does not yet contain account access credentials
            if (
              def.id === "et-1" &&
              saved &&
              (!String(saved.html_body || "").includes("{{login_email}}") ||
                !String(saved.html_body || "").includes("{{password}}"))
            ) {
              merged.push(def);
            } else {
              merged.push(saved || def);
            }
            fetchedMap.delete(def.id);
          }
          // append custom ones
          for (const remaining of fetchedMap.values()) {
            merged.push(remaining);
          }
          return merged;
        }
        return SUPER_DEFAULT_TEMPLATES;
      } catch (err) {
        throw err;
      }
    },
  });

  useEffect(() => {
    if (templates && !hasUnsavedChanges) {
      setDraftTemplates(templates);
    }
  }, [templates, hasUnsavedChanges]);

  const list = draftTemplates ?? templates ?? SUPER_DEFAULT_TEMPLATES;
  const current = list.find((t) => t.id === selectedId) ?? list[0];

  // 2. Save mutation
  const saveMutation = useMutation({
    mutationFn: async (updatedList: EmailTemplate[]) => {
      await api.put("/cms/pages/system-email-templates", {
        title: "System Email Templates",
        meta_description: "Realtime transactional HTML email templates",
        content: { templates: updatedList },
        published: true,
      });
    },
    onSuccess: () => {
      setHasUnsavedChanges(false);
      toast.success(`Saved HTML email template "${current.name}"`);
      qc.invalidateQueries({ queryKey: ["realtime-email-templates"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  // Local draft update only (eliminates per-keystroke PUT storm)
  function updateCurrent(field: keyof EmailTemplate, val: any) {
    setDraftTemplates((prev) => {
      const base = prev ?? templates ?? SUPER_DEFAULT_TEMPLATES;
      return base.map((t) => (t.id === current.id ? { ...t, [field]: val } : t));
    });
    setHasUnsavedChanges(true);
  }

  // Render preview with substituted sample vars (Universal Design System)
  const publicAppUrl = (
    process.env.NEXT_PUBLIC_APP_URL ||
    (typeof window !== "undefined" ? window.location.origin : "http://localhost:3000")
  ).replace(/\/+$/, "");

  const platformCompanyName = appConfig?.appName || "MasterHRMS";
  const platformHeaderLogo = appConfig?.logoLightUrl || appConfig?.logoDarkUrl || "/logo.webp";

  const effectiveSampleVars: Record<string, string> = {
    ...SAMPLE_VARS,
    company_name: platformCompanyName,
    COMPANY_NAME: platformCompanyName,
    tenant_logo_url: platformHeaderLogo,
    tenant_tagline: "Smart HR. Better Workforce.",
    platform_logo_url: platformHeaderLogo,
    portal_url: publicAppUrl,
    login_url: `${publicAppUrl}/auth`,
    renewal_url: `${publicAppUrl}/tenant/subscription`,
    reset_url: `${publicAppUrl}/auth?mode=reset&token=sec_tok_9918bc42`,
  };

  const renderedPreviewHtml = substituteUniversalEmailVars(
    current.html_body || "",
    effectiveSampleVars
  );

  async function handleSendTestEmail() {
    if (!testEmailAddress || !testEmailAddress.includes("@")) {
      toast.error("Please enter a valid recipient email address.");
      return;
    }

    setIsSendingTest(true);
    try {
      const res = await api.post("/super/email-templates/test", {
        templateId: current.id,
        toEmail: testEmailAddress,
        subject: current.subject,
        htmlBody: current.html_body,
      });

      if (res?.success) {
        toast.success(res.message || `Test email dispatched to ${testEmailAddress}`);
        setTestModalOpen(false);
      } else {
        toast.error(res?.error || "Failed to dispatch test email.");
      }
    } catch (err: any) {
      toast.error(err.message || "Test email delivery encountered an error.");
    } finally {
      setIsSendingTest(false);
    }
  }

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <BreadcrumbNav className="mb-4" />
      {/* Header */}
      <PageHeader title="HTML Email Templates" description="Customize platform-level SaaS email templates for subscription lifecycle reminders, onboarding, and security. Organization templates (HR, Calendar, Tasks, Invoices, Payroll) are managed in Tenant Mail Templates." badge={<><Badge variant="secondary" className="gap-1 text-xs">
              <Mail className="size-3 text-primary" /> Lifecycle & System ({list.length})
            </Badge></>} actions={<><div className="flex items-center gap-2 flex-wrap">
          <Link href="/super/whatsapp-templates">
            <Button variant="outline" size="sm" className="gap-2 border-emerald-500/30 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10">
              <i className="ph ph-whatsapp-logo text-base" /> WhatsApp Templates
            </Button>
          </Link>

          <Button
            variant="outline"
            size="sm"
            onClick={async () => {
              const def = SUPER_DEFAULT_TEMPLATES.find((d) => d.id === current.id);
              if (!def) return toast.info("No system default available for this custom template.");
              const ok = await confirmAction(`Reset "${current.name}" to the factory default HTML template? Unsaved custom edits will be overwritten.`);
              if (!ok) return;
              const updated = list.map((t) => (t.id === current.id ? def : t));
              setDraftTemplates(updated);
              saveMutation.mutate(updated);
            }}
            className="gap-2"
          >
            <RotateCcw className="size-3.5" /> Reset Default
          </Button>

          <Button variant="outline" size="sm" onClick={() => refetch()} className="gap-2">
            <RefreshCw className="size-4" /> Refresh
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => setTestModalOpen(true)}
            className="gap-2"
          >
            <Send className="size-3.5" /> Send Test Email
          </Button>

          <Button
            onClick={() => saveMutation.mutate(list)}
            disabled={saveMutation.isPending || !hasUnsavedChanges}
            className="gap-2 min-h-11"
          >
            {saveMutation.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Save className="size-4" />
            )}
            {hasUnsavedChanges ? "Save Changes *" : "Saved"}
          </Button>
        </div></>} />

      {isError && (
        <Alert variant="destructive" className="flex items-center justify-between gap-4">
          <span className="text-xs">Failed to load email templates: {(templatesError as any)?.message || "Request failed."}</span>
          <Button variant="outline" size="sm" onClick={() => refetch()} className="min-h-11 shrink-0">Retry</Button>
        </Alert>
      )}

      {isLoading ? (
        <div className="py-20 grid place-items-center">
          <Loader2 className="size-8 animate-spin text-primary" />
        </div>
      ) : (
        <div className="grid lg:grid-cols-[320px_1fr] gap-6 items-start">
          {/* Template Selector Sidebar */}
          <Card className="p-2 border shadow-xs">
            <div className="p-3 text-xs font-bold text-muted-foreground uppercase border-b mb-2 flex items-center justify-between">
              <span>Templates</span>
              <span className="text-[10px] tabular-nums text-muted-foreground">{list.length} Total</span>
            </div>

            {/* Category Filter Pills */}
            <div className="flex flex-wrap gap-1 p-1.5 mb-2 bg-muted/40 rounded-lg border border-border/50 text-[11px]">
              {Array.from(new Set(["All", "Subscription", "Onboarding", "Security", ...list.map((t) => t.category)])).map((cat) => {
                const count = cat === "All" ? list.length : list.filter((t) => t.category === cat).length;
                if (count === 0 && cat !== "All") return null;
                const isSelected = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    onClick={() => {
                      setSelectedCategory(cat);
                      const firstInCat = cat === "All" ? list[0] : list.find((t) => t.category === cat);
                      if (firstInCat) setSelectedId(firstInCat.id);
                    }}
                    className={`px-2 py-0.5 rounded-md font-medium transition-colors flex items-center gap-1 ${
                      isSelected
                        ? "bg-background text-foreground shadow-xs font-semibold"
                        : "text-muted-foreground hover:text-foreground hover:bg-background/50"
                    }`}
                  >
                    <span>{cat}</span>
                    <span className={`text-[9px] px-1 rounded-full ${isSelected ? "bg-primary/10 text-primary font-bold" : "text-muted-foreground"}`}>
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="space-y-1 max-h-[700px] overflow-y-auto pr-1">
              {list
                .filter((t) => selectedCategory === "All" || t.category === selectedCategory)
                .map((t) => (
                <button
                  key={t.id}
                  onClick={() => setSelectedId(t.id)}
                  className={`w-full text-left p-3 rounded-lg text-xs transition-all ${
                    current.id === t.id
                      ? "bg-primary text-primary-foreground font-semibold shadow-xs"
                      : "hover:bg-secondary/70 text-foreground"
                  }`}
                >
                  <div className="truncate font-medium">{t.name}</div>
                  <div className="flex items-center justify-between mt-1">
                    <span
                      className={`text-[10px] ${
                        current.id === t.id ? "text-primary-foreground/80" : "text-muted-foreground"
                      }`}
                    >
                      {t.category}
                    </span>
                    {t.category === "HR" ? (
                      <span className={`text-[9px] px-1.5 py-0.5 rounded ${current.id === t.id ? "bg-white/20 text-white" : "bg-emerald-500/10 text-emerald-600"}`}>
                        HR HTML
                      </span>
                    ) : t.category === "Invoices" ? (
                      <span className={`text-[9px] px-1.5 py-0.5 rounded ${current.id === t.id ? "bg-white/20 text-white" : "bg-emerald-500/10 text-emerald-600"}`}>
                        HTML Invoice
                      </span>
                    ) : t.category === "Subscription" ? (
                      <span className={`text-[9px] px-1.5 py-0.5 rounded ${current.id === t.id ? "bg-white/20 text-white" : "bg-primary/10 text-primary"}`}>
                        Lifecycle
                      </span>
                    ) : t.category === "Tasks" ? (
                      <span className={`text-[9px] px-1.5 py-0.5 rounded ${current.id === t.id ? "bg-white/20 text-white" : "bg-indigo-500/10 text-indigo-600"}`}>
                        Tasks
                      </span>
                    ) : t.category === "Calendar" ? (
                      <span className={`text-[9px] px-1.5 py-0.5 rounded ${current.id === t.id ? "bg-white/20 text-white" : "bg-amber-500/10 text-amber-600"}`}>
                        Calendar
                      </span>
                    ) : null}
                  </div>
                </button>
              ))}
            </div>
          </Card>

          {/* Editor & Previewer Studio */}
          <Card className="border shadow-xs p-6 space-y-6">
            <div className="grid md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Template Name</Label>
                <Input
                  value={current.name}
                  onChange={(e) => updateCurrent("name", e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Email Subject Line</Label>
                <Input
                  value={current.subject}
                  onChange={(e) => updateCurrent("subject", e.target.value)}
                />
              </div>
            </div>

            {/* Dynamic Variables list */}
            <div className="p-3 rounded-lg border bg-secondary/20 space-y-1.5">
              <div className="text-xs font-bold text-muted-foreground flex items-center justify-between">
                <span>Safe Template Variables:</span>
                <span className="text-[10px] text-muted-foreground font-normal">Substituted from live tenant database records</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {(current.variables ?? []).map((v) => (
                  <Badge key={v} variant="outline"className="text-[11px] bg-background">
                    {v}
                  </Badge>
                ))}
              </div>
            </div>

            {/* View Mode Switcher */}
            <div className="flex items-center justify-between border-b pb-3">
              <Tabs value={activeView} onValueChange={(v) => setActiveView(v as any)}>
                <TabsList className="grid grid-cols-2 w-[220px]">
                  <TabsTrigger value="code" className="gap-1.5 text-xs">
                    <Code className="size-3.5" /> HTML Code
                  </TabsTrigger>
                  <TabsTrigger value="preview" className="gap-1.5 text-xs">
                    <Eye className="size-3.5" /> Live Preview
                  </TabsTrigger>
                </TabsList>
              </Tabs>

              {activeView === "preview" && (
                <span className="text-[11px] text-muted-foreground italic">
                  Preview rendered with verified sample data
                </span>
              )}
            </div>

            {/* Code vs Live Preview */}
            {activeView === "code" ? (
              <div className="space-y-2">
                <Textarea
                  value={current.html_body}
                  onChange={(e) => updateCurrent("html_body", e.target.value)}
                  rows={20}
                  className="text-xs leading-relaxed bg-slate-950 text-slate-100 p-4 rounded-xl"
                />
                <p className="text-[11px] text-muted-foreground">
                  Inline CSS is strongly recommended for broad compatibility across web, Outlook, and mobile mail clients.
                </p>
              </div>
            ) : (
              <div className="border rounded-xl p-4 bg-slate-100 dark:bg-slate-900 min-h-[460px]">
                <div className="bg-white dark:bg-slate-950 border rounded-t-lg p-3 text-xs text-muted-foreground border-b flex items-center gap-2">
                  <span className="font-semibold text-foreground">Subject:</span>
                  <span>{substituteUniversalEmailVars(current.subject || "", effectiveSampleVars)}</span>
                </div>
                <iframe
                  title="Email Preview"
                  sandbox=""
                  srcDoc={renderedPreviewHtml}
                  className="w-full h-[450px] border-0 rounded-b-lg bg-white shadow-xs"
                />
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Send Test Email Modal */}
      <Dialog open={testModalOpen} onOpenChange={setTestModalOpen}>
        <DialogContent variant="modal" className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Send Test Email</DialogTitle>
            <DialogDescription>
              Dispatch a real test of &quot;{current.name}&quot; to any verified inbox to confirm formatting and deliverability.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="test-email" className="text-xs font-semibold">Recipient Email Address</Label>
              <Input
                id="test-email"
                type="email"
                placeholder="you@domain.com"
                value={testEmailAddress}
                onChange={(e) => setTestEmailAddress(e.target.value)}
              />
            </div>
            <div className="text-xs text-muted-foreground bg-secondary/40 p-3 rounded-lg border">
              Sample variables such as <strong>{SAMPLE_VARS.company_name}</strong> and plan <strong>{SAMPLE_VARS.plan_name}</strong> will be substituted into the test message.
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setTestModalOpen(false)}>Cancel</Button>
            <Button onClick={handleSendTestEmail} disabled={isSendingTest} className="gap-2">
              {isSendingTest ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-3.5" />}
              Send Now
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default EmailTemplatesAdmin;
