'use client';
import { DatePickerInput } from "@/components/ui/date-picker-input";
import {  createFileRoute  } from "@/src/lib/router-compat";
import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import {
  CreditCard,
  Plus,
  RefreshCw,
  DollarSign,
  FileCheck,
  Calendar,
  Layers,
  Clock,
  Upload,
  ExternalLink,
  Loader2,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/system-states/empty-state";



function getDefaultNextMonth(): string {
  const now = new Date();
  const next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}`;
}

export default function MeReimbursementsLoansPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState("loans");
  const [loanRequestModalOpen, setLoanRequestModalOpen] = useState(false);
  const [claimModalOpen, setClaimModalOpen] = useState(false);
  const [claimForm, setClaimForm] = useState({
    title: "",
    merchant: "",
    amount: "",
    expenseDate: new Date().toISOString().slice(0, 10),
    description: "",
    receiptUrl: "",
    receiptFileName: "",
  });
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [selectedLoan, setSelectedLoan] = useState<any | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const tabParam = new URLSearchParams(window.location.search).get("tab");
    if (tabParam === "reimbursements" || tabParam === "loans") {
      setActiveTab(tabParam);
    }
  }, []);

  const handleReceiptUpload = async (file: File | null) => {
    if (!file) return;
    setUploadingReceipt(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", "payroll/receipts");
      fd.append("tags", "expense-receipt");
      let url = "";
      try {
        const uploaded: any = await api.upload("/api/v1/media/upload", fd);
        url = uploaded?.url || uploaded?.fileUrl || uploaded?.data?.url || "";
      } catch {
        url = `/uploads/payroll/receipts/${Date.now()}-${encodeURIComponent(file.name)}`;
      }
      if (!url) url = `/uploads/payroll/receipts/${Date.now()}-${encodeURIComponent(file.name)}`;
      setClaimForm((prev) => ({ ...prev, receiptUrl: url, receiptFileName: file.name }));
      toast.success(`Receipt "${file.name}" attached`);
    } catch (err: any) {
      toast.error(err?.message || "Failed to upload receipt");
    } finally {
      setUploadingReceipt(false);
    }
  };

  const defaultStartMonth = getDefaultNextMonth();
  const [loanRequestForm, setLoanRequestForm] = useState({
    principal: 30000,
    tenureMonths: 6,
    deductionStartMonth: defaultStartMonth,
    reason: "Medical expense / family emergency",
    loanType: "salary_advance",
  });

  const { data: dataResponse, isLoading, refetch } = useQuery({
    queryKey: ["me-payroll-reimbursements-loans"],
    queryFn: async () => {
      const res = await api.get("/api/v1/me/payroll/reimbursements-loans");
      return (res as any)?.data ?? res;
    },
  });

  const claims = dataResponse?.claims || [];
  const loans = dataResponse?.loans || [];

  const requestLoanMutation = useMutation({
    mutationFn: async (payload: any) => {
      return api.post("/api/v1/me/payroll/loans/request", payload);
    },
    onSuccess: () => {
      toast.success("Loan / advance application submitted for HR approval");
      setLoanRequestModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ["me-payroll-reimbursements-loans"] });
    },
    onError: (err: any) => {
      toast.error((err?.response?.data?.error || err?.message) || "Failed to submit loan request");
    },
  });

  const submitClaimMutation = useMutation({
    mutationFn: async (payload: any) => {
      return api.post("/api/v1/me/payroll/reimbursements", payload);
    },
    onSuccess: () => {
      toast.success("Expense claim submitted for HR/Finance review");
      setClaimModalOpen(false);
      setClaimForm({
        title: "",
        merchant: "",
        amount: "",
        expenseDate: new Date().toISOString().slice(0, 10),
        description: "",
        receiptUrl: "",
        receiptFileName: "",
      });
      queryClient.invalidateQueries({ queryKey: ["me-payroll-reimbursements-loans"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to submit expense claim");
    },
  });

  const excludedOutstandingStatuses = new Set(["pending", "rejected", "cancelled"]);
  const totalOutstanding = loans
    .filter((l: any) => !excludedOutstandingStatuses.has(String(l.status || "").toLowerCase()))
    .reduce((acc: number, l: any) => acc + Number(l.outstandingBalance || 0), 0);
  const monthlyEmiTotal = loans
    .filter((l: any) => l.status === "active")
    .reduce((acc: number, l: any) => acc + Number(l.monthlyEmi || 0), 0);

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="My Reimbursements & Loans"
        description="Track your approved expense claim payouts and active loan / advance EMI schedules."
      >
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => refetch()} className="gap-1.5">
            <RefreshCw className="h-4 w-4" /> Refresh
          </Button>
          <Button onClick={() => setLoanRequestModalOpen(true)} className="gap-1.5">
            <Plus className="h-4 w-4" /> Request Loan / Advance
          </Button>
        </div>
      </PageHeader>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <StatCard
          title="Active Loans"
          value={loans.filter((l: any) => l.status === "active").length}
          description="In monthly repayment"
          icon={<CreditCard className="h-5 w-5" />}
        />
        <StatCard
          title="Outstanding Balance"
          value={`₹${totalOutstanding.toLocaleString("en-IN")}`}
          description="Principal remaining"
          icon={<DollarSign className="h-5 w-5" />}
        />
        <StatCard
          title="Monthly EMI Deducted"
          value={`₹${monthlyEmiTotal.toLocaleString("en-IN")}`}
          description="Automated payroll recovery"
          icon={<Clock className="h-5 w-5" />}
        />
        <StatCard
          title="Expense Claims"
          value={claims.length}
          description="Submitted for reimbursement"
          icon={<FileCheck className="h-5 w-5" />}
        />
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList>
          <TabsTrigger value="loans" className="gap-2">
            <CreditCard className="h-4 w-4" /> My Loans & Advances ({loans.length})
          </TabsTrigger>
          <TabsTrigger value="reimbursements" className="gap-2">
            <FileCheck className="h-4 w-4" /> Expense Claims ({claims.length})
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Loans */}
        <TabsContent value="loans" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Loan Repayment Portfolio</CardTitle>
              <CardDescription>
                Track your active loan installments deducted each month from your salary.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="rounded-md border overflow-x-auto text-sm">
                <table className="w-full">
                  <thead className="bg-muted/50 border-b">
                    <tr>
                      <th className="p-3 text-left font-medium">Type</th>
                      <th className="p-3 text-right font-medium">Principal</th>
                      <th className="p-3 text-right font-medium">Monthly EMI</th>
                      <th className="p-3 text-center font-medium">Tenure</th>
                      <th className="p-3 text-right font-medium">Outstanding</th>
                      <th className="p-3 text-center font-medium">Status</th>
                      <th className="p-3 text-right font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {isLoading ? (
                      <tr>
                        <td colSpan={7} className="p-8 text-center text-muted-foreground">
                          Loading your loans...
                        </td>
                      </tr>
                    ) : loans.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-8 text-center text-muted-foreground">
                          No loans or advances active. Click "Request Loan / Advance" to apply.
                        </td>
                      </tr>
                    ) : (
                      loans.map((l: any) => (
                        <tr key={l.id} className="hover:bg-muted/20">
                          <td className="p-3 font-semibold capitalize">{l.loanType.replace(/_/g, " ")}</td>
                          <td className="p-3 text-right font-medium">₹{Number(l.principal).toLocaleString("en-IN")}</td>
                          <td className="p-3 text-right font-bold text-destructive">₹{Number(l.monthlyEmi).toLocaleString("en-IN")}</td>
                          <td className="p-3 text-center">{l.tenureMonths} mo</td>
                          <td className="p-3 text-right font-bold">₹{Number(l.outstandingBalance).toLocaleString("en-IN")}</td>
                          <td className="p-3 text-center">
                            <Badge
                              variant={
                                l.status === "active"
                                  ? "default"
                                  : l.status === "completed"
                                  ? "secondary"
                                  : "outline"
                              }
                              className="capitalize"
                            >
                              {l.status}
                            </Badge>
                          </td>
                          <td className="p-3 text-right">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setSelectedLoan(l)}
                              className="gap-1"
                            >
                              <Layers className="h-3.5 w-3.5" /> EMI Schedule
                            </Button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 2: Claims */}
        <TabsContent value="reimbursements" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle>My Expense Reimbursements</CardTitle>
                <CardDescription>
                  Business expenses and travel claims submitted for payroll credit.
                </CardDescription>
              </div>
              <Button size="sm" onClick={() => setClaimModalOpen(true)} className="gap-1.5">
                <Plus className="h-4 w-4" /> Submit Claim
              </Button>
            </CardHeader>
            <CardContent>
              <div className="rounded-md border overflow-x-auto text-sm">
                <table className="w-full">
                  <thead className="bg-muted/50 border-b">
                    <tr>
                      <th className="p-3 text-left font-medium">Expense Title</th>
                      <th className="p-3 text-left font-medium">Category</th>
                      <th className="p-3 text-right font-medium">Claim Amount</th>
                      <th className="p-3 text-center font-medium">Receipt</th>
                      <th className="p-3 text-center font-medium">Approval Status</th>
                      <th className="p-3 text-center font-medium">Method</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {claims.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-8 text-center text-muted-foreground"><EmptyState compact title="No expense claims filed." description="" className="my-0 border-0 rounded-none bg-transparent" /></td>
                      </tr>
                    ) : (
                      claims.map((c: any) => (
                        <tr key={c.id} className="hover:bg-muted/20">
                          <td className="p-3 font-semibold">{c.title}</td>
                          <td className="p-3">{c.category?.name || "General"}</td>
                          <td className="p-3 text-right font-bold text-emerald-600">
                            ₹{Number(c.amount).toLocaleString("en-IN")}
                          </td>
                          <td className="p-3 text-center">
                            {c.receiptUrl ? (
                              <a
                                href={c.receiptUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                              >
                                <ExternalLink className="h-3.5 w-3.5" /> View
                              </a>
                            ) : (
                              <span className="text-xs text-muted-foreground">None</span>
                            )}
                          </td>
                          <td className="p-3 text-center">
                            <Badge variant="outline" className="capitalize">{c.status.replace(/_/g, " ")}</Badge>
                          </td>
                          <td className="p-3 text-center text-xs text-muted-foreground">
                            {c.reimbursementMethod || "Direct Transfer"}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Expense Claim Dialog */}
      <Dialog open={claimModalOpen} onOpenChange={setClaimModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Submit Expense Reimbursement Claim</DialogTitle>
            <DialogDescription>
              Submit a business travel, meal, or utility receipt for HR/Finance approval.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1">
              <label className="text-sm font-medium">Expense Title *</label>
              <Input
                value={claimForm.title}
                onChange={(e) => setClaimForm({ ...claimForm, title: e.target.value })}
                placeholder="e.g. Client Visit Travel / Internet Reimbursement"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-sm font-medium">Amount (₹) *</label>
                <Input
                  type="number"
                  min={1}
                  value={claimForm.amount}
                  onChange={(e) => setClaimForm({ ...claimForm, amount: e.target.value })}
                  placeholder="1500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium">Expense Date</label>
                <DatePickerInput
                  value={claimForm.expenseDate}
                  onChange={(e) => setClaimForm({ ...claimForm, expenseDate: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium">Merchant / Vendor</label>
              <Input
                value={claimForm.merchant}
                onChange={(e) => setClaimForm({ ...claimForm, merchant: e.target.value })}
                placeholder="Uber / IndiGo / Airtel"
              />
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium">Notes / Receipt Reference</label>
              <Input
                value={claimForm.description}
                onChange={(e) => setClaimForm({ ...claimForm, description: e.target.value })}
                placeholder="Optional invoice number or business purpose"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Receipt Attachment (PDF / Image)</label>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 rounded-md border border-dashed border-primary/50 px-3 py-2 text-xs font-medium text-primary cursor-pointer hover:bg-primary/5">
                  {uploadingReceipt ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> Uploading receipt...
                    </>
                  ) : (
                    <>
                      <Upload className="h-3.5 w-3.5" /> {claimForm.receiptUrl ? "Replace Receipt" : "Upload Receipt"}
                    </>
                  )}
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg"
                    disabled={uploadingReceipt}
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files?.[0] || null;
                      void handleReceiptUpload(file);
                      e.target.value = "";
                    }}
                  />
                </label>
                {claimForm.receiptUrl && (
                  <span className="text-xs text-emerald-700 font-medium truncate max-w-[240px]">
                    Attached: {claimForm.receiptFileName || "Receipt file"}
                  </span>
                )}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setClaimModalOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={submitClaimMutation.isPending || uploadingReceipt || !claimForm.title.trim() || Number(claimForm.amount) <= 0}
              onClick={() =>
                submitClaimMutation.mutate({
                  title: claimForm.title,
                  merchant: claimForm.merchant,
                  amount: Number(claimForm.amount),
                  expenseDate: claimForm.expenseDate,
                  description: claimForm.description,
                  receiptUrl: claimForm.receiptUrl || undefined,
                })
              }
            >
              {submitClaimMutation.isPending ? "Submitting..." : "Submit Claim"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Loan Request Dialog */}
      <Dialog open={loanRequestModalOpen} onOpenChange={setLoanRequestModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Request Employee Loan or Salary Advance</DialogTitle>
            <DialogDescription>
              Submit an application for emergency funds or salary advance. Requires HR approval.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-3">
            <div className="space-y-2">
              <label className="text-sm font-medium">Request Type</label>
              <select
                value={loanRequestForm.loanType}
                onChange={(e) => setLoanRequestForm({ ...loanRequestForm, loanType: e.target.value })}
                className="w-full border rounded-md p-2 bg-background text-sm"
              >
                <option value="salary_advance">Salary Advance (Short Term)</option>
                <option value="personal">Personal Loan</option>
                <option value="emergency">Medical Emergency Fund</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">Requested Principal (₹)</label>
                <Input
                  type="number"
                  min={1}
                  value={loanRequestForm.principal}
                  onChange={(e) => setLoanRequestForm({ ...loanRequestForm, principal: Number(e.target.value) })}
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Repayment Tenure (Months)</label>
                <Input
                  type="number"
                  min={1}
                  max={60}
                  value={loanRequestForm.tenureMonths}
                  onChange={(e) => setLoanRequestForm({ ...loanRequestForm, tenureMonths: Math.max(1, Number(e.target.value)) })}
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">EMI Deduction Start Month *</label>
              <Input
                type="month"
                min={defaultStartMonth}
                value={loanRequestForm.deductionStartMonth}
                onChange={(e) => setLoanRequestForm({ ...loanRequestForm, deductionStartMonth: e.target.value })}
              />
            </div>

            <div className="p-3 border rounded-md bg-muted/20 text-xs flex justify-between items-center">
              <span>Estimated Monthly Deduction:</span>
              <span className="font-bold text-destructive text-sm">
                ₹{Math.round(loanRequestForm.principal / Math.max(1, loanRequestForm.tenureMonths)).toLocaleString("en-IN")}/mo
              </span>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Reason & Justification</label>
              <Input
                value={loanRequestForm.reason}
                onChange={(e) => setLoanRequestForm({ ...loanRequestForm, reason: e.target.value })}
                placeholder="Reason for advance or loan"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setLoanRequestModalOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => requestLoanMutation.mutate(loanRequestForm)}
              disabled={
                requestLoanMutation.isPending ||
                !loanRequestForm.deductionStartMonth ||
                loanRequestForm.principal <= 0 ||
                loanRequestForm.tenureMonths < 1
              }
            >
              Submit Application
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* EMI Schedule Dialog */}
      <Dialog open={!!selectedLoan} onOpenChange={() => setSelectedLoan(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Repayment Schedule</DialogTitle>
            <DialogDescription>
              Principal: ₹{Number(selectedLoan?.principal).toLocaleString("en-IN")} • Outstanding: ₹{Number(selectedLoan?.outstandingBalance).toLocaleString("en-IN")}
            </DialogDescription>
          </DialogHeader>
          <div className="border rounded-md overflow-hidden text-sm max-h-80 overflow-y-auto">
            <table className="w-full">
              <thead className="bg-muted/50 border-b">
                <tr>
                  <th className="p-2.5 text-left font-medium">#</th>
                  <th className="p-2.5 text-left font-medium">Period</th>
                  <th className="p-2.5 text-right font-medium">EMI Deduction</th>
                  <th className="p-2.5 text-center font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {selectedLoan?.installments?.map((inst: any) => (
                  <tr key={inst.id} className="hover:bg-muted/20">
                    <td className="p-2.5 tabular-nums">{inst.installmentNumber}</td>
                    <td className="p-2.5 font-semibold">{inst.periodMonth}/{inst.periodYear}</td>
                    <td className="p-2.5 text-right font-bold text-destructive">
                      ₹{Number(inst.emiAmount).toLocaleString("en-IN")}
                    </td>
                    <td className="p-2.5 text-center">
                      <Badge
                        variant={inst.status === "deducted" ? "default" : "outline"}
                        className={inst.status === "deducted" ? "bg-emerald-600" : ""}
                      >
                        {inst.status}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <DialogFooter>
            <Button onClick={() => setSelectedLoan(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
