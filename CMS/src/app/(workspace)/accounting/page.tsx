'use client';
import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useSession, useCurrentProfile } from "@/lib/session";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ChartOfAccountsTable } from "@/components/accounting/chart-of-accounts-table";
import { BankAccountsManager } from "@/components/accounting/bank-accounts-manager";
import { FinancialStatementsView } from "@/components/accounting/financial-statements-view";
import { InstallRetailCoaButton, OpeningBalancesPanel, AccountingAuditLogPanel } from "@/components/accounting/retail-accounting-panels";
import { usePermissions } from "@/lib/permissions";
import { AccessDenied } from "@/components/access-denied";
import { ExcelIcon } from "@/components/ui/document-export-icons";
import {
  Landmark,
  Plus,
  Search,
  Scale,
  TrendingUp,
  TrendingDown,
  Building2,
  FileSpreadsheet,
  Download,
  CheckCircle2,
  Calendar,
  Layers,
  DollarSign,
  ArrowRightLeft,
  Check,
  CreditCard,
  Users,
  ShieldCheck,
  Clock,
  Printer,
  ChevronRight,
  PieChart,
  BarChart3,
  Receipt,
  FileText,
  Percent,
  RefreshCw,
  Wallet,
  ArrowUpRight,
  ArrowDownRight,
  Sliders,
  AlertCircle,
  AlertTriangle,
  Boxes,
  ExternalLink,
  BookOpen,
  Banknote,
  PackageCheck,
  RotateCcw,
  Loader2,
  Coins,
  UserCheck,
} from "lucide-react";
import { PlanGuard } from "@/components/plan-guard";
import { formatSystemAmount, getCurrencySymbol } from "@/lib/currency";
import { toast } from "sonner";
import { EmptyState } from "@/components/system-states/empty-state";

type RunningLedgerRow = {
  id: string;
  journalEntryId: string | null;
  entryNumber: string | null;
  entryDate: string;
  timestamp: string;
  accountId: string | null;
  accountCode: string | null;
  accountName: string | null;
  accountType: string;
  normalSide: "debit" | "credit";
  reference: string | null;
  referenceType: string | null;
  description: string;
  debit: number;
  credit: number;
  delta: number;
  runningBalance: number;
  status: string;
  reconciled: boolean;
};

type RunningLedgerSummaryPayload = {
  accountType: string | null;
  normalSide: "debit" | "credit" | "mixed";
  openingBalance: number;
  totalDebit: number;
  totalCredit: number;
  netMovement: number;
  closingBalance: number;
  balanced: boolean;
  rowCount: number;
  totalRows: number;
  truncated: boolean;
  reconciledCount: number;
  unreconciledCount: number;
  rows: RunningLedgerRow[];
  account: {
    id: string;
    accountCode: string;
    accountName: string;
    accountType: string;
    currentBalance: number;
  } | null;
};

type PettyCashVoucher = {
  id: string;
  voucherNumber: string;
  amount: number;
  category: string;
  description: string;
  receiptRef: string | null;
  voucherDate: string;
  paidTo: string | null;
  balanceBefore: number;
  balanceAfter: number;
  createdAt: string;
};

type PettyCashReplenishment = {
  id: string;
  amount: number;
  reference: string;
  notes: string | null;
  balanceBefore: number;
  balanceAfter: number;
  createdAt: string;
};

type PettyCashFund = {
  id: string;
  tenantId: string;
  name: string;
  custodianEmployeeId: string;
  custodianName: string | null;
  imprestLimit: number;
  currentBalance: number;
  totalDisbursed: number;
  totalReplenished: number;
  replenishmentThreshold: number;
  needsReplenishment: boolean;
  recommendedReplenishmentAmount: number;
  currency: string;
  branchName: string | null;
  status: "active" | "frozen" | "closed";
  vouchers: PettyCashVoucher[];
  replenishments: PettyCashReplenishment[];
  createdAt: string;
  updatedAt: string;
};

type AssetRentalRecord = {
  id: string;
  tenantId: string;
  assetId: string;
  assetName: string;
  borrowerType: "employee" | "customer";
  borrowerId: string;
  borrowerName: string;
  checkedOutAt: string;
  dueDate: string;
  dailyRate: number;
  depositAmount: number;
  status: "checked_out" | "returned";
  notes: string | null;
  returnedAt: string | null;
  condition: "good" | "damaged" | "lost" | null;
  returnNotes: string | null;
  overdueDays: number;
  overdueFee: number;
  lateFee: number;
  damageFee: number;
  totalCharges: number;
  depositRefund: number | null;
  balanceDue: number;
  isOverdue?: boolean;
};

function formatFundAmount(amount: number, currency?: string): string {
  if (currency && currency.trim()) {
    const code = currency.trim().toUpperCase();
    return formatSystemAmount(amount, {
      defaultCurrency: code,
      currencySymbol: getCurrencySymbol(code),
    });
  }
  return formatSystemAmount(amount);
}

function computeUtcOverdueDays(dueDateIso: string, returnDateStr: string): number {
  const due = new Date(dueDateIso);
  const ret = returnDateStr ? new Date(`${returnDateStr}T00:00:00Z`) : new Date();
  if (Number.isNaN(due.getTime()) || Number.isNaN(ret.getTime())) return 0;
  const dueDay = Math.floor(Date.UTC(due.getUTCFullYear(), due.getUTCMonth(), due.getUTCDate()) / 86_400_000);
  const retDay = Math.floor(Date.UTC(ret.getUTCFullYear(), ret.getUTCMonth(), ret.getUTCDate()) / 86_400_000);
  return Math.max(0, retDay - dueDay);
}



function AccountingAppSuite() {
  const qc = useQueryClient();
  const { user } = useSession();
  const { data: profile } = useCurrentProfile();
  const tenantId = profile?.tenant_id || "default";

  const [activeTab, setActiveTab] = useState("overview");
  const [accountFilter, setAccountFilter] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [trialBalanceSearch, setTrialBalanceSearch] = useState("");
  const [inventorySearch, setInventorySearch] = useState("");
  const [selectedLedgerAccount, setSelectedLedgerAccount] = useState<string | null>(null);
  const { hasPermission } = usePermissions();
  const canCreateAccount = hasPermission("finance.accounts.create");
  const canManagePeriods = Boolean((user as any)?.roles?.some((role: string) => ["admin", "super_admin", "Workspace Admin"].includes(role)));

  // Modals
  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);
  const [isJournalModalOpen, setIsJournalModalOpen] = useState(false);
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);

  // New Account Form State
  const [accountForm, setAccountForm] = useState({
    accountCode: "",
    accountName: "",
    accountType: "asset",
    category: "current_asset",
    description: "",
    balance: "0",
  });

  // New Journal Entry Form State
  const [journalForm, setJournalForm] = useState({
    description: "",
    reference: "",
    entryDate: new Date().toISOString().split("T")[0],
    items: [
      { accountId: "", debit: "0", credit: "0", notes: "" },
      { accountId: "", debit: "0", credit: "0", notes: "" },
    ],
  });

  // Transfer Form State
  const [transferForm, setTransferForm] = useState({
    fromAccount: "1020",
    toAccount: "1010",
    amount: "",
    reference: "",
    notes: "",
  });

  // Phase 3.2 Extension 1: Ledger Running Balance State
  const [ledgerSummaryAccount, setLedgerSummaryAccount] = useState<string>("__all__");
  const [ledgerSummaryStartDate, setLedgerSummaryStartDate] = useState<string>("");
  const [ledgerSummaryEndDate, setLedgerSummaryEndDate] = useState<string>("");
  const [ledgerSummaryLimit, setLedgerSummaryLimit] = useState<string>("250");

  // Phase 3.2 Extension 2: Petty Cash Imprest State
  const [isCreateFundModalOpen, setIsCreateFundModalOpen] = useState(false);
  const [selectedVoucherFund, setSelectedVoucherFund] = useState<PettyCashFund | null>(null);
  const [selectedFundHistoryId, setSelectedFundHistoryId] = useState<string>("__all__");
  const [pettyCashFundForm, setPettyCashFundForm] = useState({
    name: "",
    custodianEmployeeId: "",
    custodianName: "",
    imprestLimit: "1000",
    replenishmentThreshold: "200",
    currency: "INR",
    branchName: "",
  });
  const [pettyCashVoucherForm, setPettyCashVoucherForm] = useState({
    amount: "",
    category: "Office Supplies",
    description: "",
    receiptRef: "",
    paidTo: "",
    voucherDate: new Date().toISOString().split("T")[0],
  });

  // Phase 3.2 Extension 3: Asset Borrow & Rent State
  const [rentalStatusFilter, setRentalStatusFilter] = useState<string>("all");
  const [rentalBorrowerTypeFilter, setRentalBorrowerTypeFilter] = useState<string>("all");
  const [rentalSearch, setRentalSearch] = useState<string>("");
  const [isCheckoutAssetModalOpen, setIsCheckoutAssetModalOpen] = useState(false);
  const [returnTargetRental, setReturnTargetRental] = useState<AssetRentalRecord | null>(null);
  const [checkoutAssetForm, setCheckoutAssetForm] = useState({
    assetId: "",
    assetName: "",
    borrowerType: "employee" as "employee" | "customer",
    borrowerId: "",
    borrowerName: "",
    dueDate: new Date(Date.now() + 7 * 86_400_000).toISOString().split("T")[0],
    dailyRate: "25",
    depositAmount: "150",
    notes: "",
  });
  const [returnAssetForm, setReturnAssetForm] = useState({
    returnedAt: new Date().toISOString().split("T")[0],
    condition: "good" as "good" | "damaged" | "lost",
    damageFee: "0",
    notes: "",
  });

  // 1. Fetch Dashboard KPI & Summary
  const { data: dashboardData } = useQuery({
    queryKey: ["accounting-dashboard", tenantId],
    queryFn: async () => {
      try {
        const res = await api.get("/accounting/dashboard");
        return res?.data || null;
      } catch {
        return null;
      }
    },
  });

  // 2. Fetch Chart of Accounts
  const { data: accounts = [], isLoading: isAccountsLoading } = useQuery({
    queryKey: ["accounting-accounts", tenantId],
    queryFn: async () => {
      try {
        const res = await api.get("/accounting/accounts");
        return Array.isArray(res?.data) ? res.data : [];
      } catch {
        return [];
      }
    },
  });

  const { data: fiscalYears = [], isLoading: isFiscalYearsLoading } = useQuery({
    queryKey: ["accounting-fiscal-years", tenantId],
    queryFn: async () => {
      const res = await api.get("/accounting/fiscal-years");
      return Array.isArray(res?.data) ? res.data : [];
    },
  });
  const periodStatusMutation = useMutation({
    mutationFn: ({ id, action }: { id: string; action: "close" | "reopen" }) => api.post(`/accounting/periods/${id}/${action}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["accounting-fiscal-years", tenantId] }); toast.success("Accounting period status updated"); },
    onError: (err: any) => toast.error(err?.response?.data?.error || err.message || "Unable to update period"),
  });

  // 3. Fetch Journal Entries
  const { data: journalEntries = [], isLoading: isJournalsLoading } = useQuery({
    queryKey: ["accounting-journal-entries", tenantId],
    queryFn: async () => {
      try {
        const res = await api.get("/accounting/journal-entries");
        return Array.isArray(res?.data) ? res.data : [];
      } catch {
        return [];
      }
    },
  });

  // 4. Fetch Financial Statements (Balance Sheet & P&L)
  const { data: statementsData } = useQuery({
    queryKey: ["accounting-financial-statements", tenantId],
    queryFn: async () => {
      try {
        const res = await api.get("/accounting/reports/financial-statements");
        return res?.data || null;
      } catch {
        return null;
      }
    },
  });

  // 5. Fetch Aging & Tax Reports
  const { data: agingData } = useQuery({
    queryKey: ["accounting-aging-reports", tenantId],
    queryFn: async () => {
      try {
        const res = await api.get("/accounting/reports/aging");
        return res?.data || null;
      } catch {
        return null;
      }
    },
  });

  // 6. Fetch Trial Balance Report
  const { data: trialBalanceData, isLoading: isTrialBalanceLoading } = useQuery({
    queryKey: ["accounting-trial-balance", tenantId],
    queryFn: async () => {
      try {
        const res = await api.get("/accounting/reports/trial-balance");
        return res?.data || null;
      } catch {
        return null;
      }
    },
  });

  // 7. Fetch Inventory Valuation Report (WAC & GL 1040 Reconciliation)
  const { data: inventoryValuationData, isLoading: isValuationLoading } = useQuery({
    queryKey: ["accounting-inventory-valuation", tenantId],
    queryFn: async () => {
      try {
        const res = await api.get("/accounting/reports/inventory-valuation");
        return res?.data || null;
      } catch {
        return null;
      }
    },
  });

  // 8. Fetch Account Ledger Statement
  const { data: ledgerStatement, isLoading: isLedgerLoading } = useQuery({
    queryKey: ["accounting-account-ledger", tenantId, selectedLedgerAccount],
    queryFn: async () => {
      if (!selectedLedgerAccount) return null;
      try {
        const res = await api.get(`/accounting/reports/ledger/${selectedLedgerAccount}`);
        return res?.data || null;
      } catch {
        return null;
      }
    },
    enabled: !!selectedLedgerAccount,
  });

  // 9. Fetch Chronological Running-Balance Ledger Summary (/accounting/ledger-summary)
  const {
    data: ledgerSummaryData,
    isLoading: isLedgerSummaryLoading,
    refetch: refetchLedgerSummary,
  } = useQuery({
    queryKey: [
      "accounting-ledger-summary",
      tenantId,
      ledgerSummaryAccount,
      ledgerSummaryStartDate,
      ledgerSummaryEndDate,
      ledgerSummaryLimit,
    ],
    queryFn: async () => {
      const params: Record<string, string> = {};
      if (ledgerSummaryAccount && ledgerSummaryAccount !== "__all__") {
        params.accountId = ledgerSummaryAccount;
      }
      if (ledgerSummaryStartDate) params.startDate = ledgerSummaryStartDate;
      if (ledgerSummaryEndDate) params.endDate = ledgerSummaryEndDate;
      if (ledgerSummaryLimit) params.limit = ledgerSummaryLimit;
      const res = await api.get("/accounting/ledger-summary", { params });
      const payload = res?.data || res || {};
      return payload as RunningLedgerSummaryPayload;
    },
  });

  // 10. Fetch Petty Cash Imprest Funds (/accounting/petty-cash/funds)
  const {
    data: pettyCashData,
    isLoading: isPettyCashLoading,
    refetch: refetchPettyCash,
  } = useQuery({
    queryKey: ["accounting-petty-cash-funds", tenantId],
    queryFn: async () => {
      const res = await api.get("/accounting/petty-cash/funds");
      const raw = res || {};
      const funds = (Array.isArray(raw?.data) ? raw.data : Array.isArray(raw) ? raw : []) as PettyCashFund[];
      const summary = raw?.summary || {
        totalFunds: funds.length,
        totalImprestLimit: funds.reduce((sum, f) => sum + Number(f.imprestLimit || 0), 0),
        totalCurrentBalance: funds.reduce((sum, f) => sum + Number(f.currentBalance || 0), 0),
        totalDisbursed: funds.reduce((sum, f) => sum + Number(f.totalDisbursed || 0), 0),
        fundsNeedingReplenishment: funds.filter((f) => f.needsReplenishment).length,
      };
      return { funds, summary };
    },
  });

  const pettyCashFunds = pettyCashData?.funds ?? [];
  const pettyCashSummary = pettyCashData?.summary ?? {
    totalFunds: 0,
    totalImprestLimit: 0,
    totalCurrentBalance: 0,
    totalDisbursed: 0,
    fundsNeedingReplenishment: 0,
  };

  // 11. Fetch Asset Borrow & Rent Ledger (/accounting/asset-rentals)
  const {
    data: assetRentalsData,
    isLoading: isAssetRentalsLoading,
    refetch: refetchAssetRentals,
  } = useQuery({
    queryKey: ["accounting-asset-rentals", tenantId, rentalStatusFilter, rentalBorrowerTypeFilter],
    queryFn: async () => {
      const params: Record<string, string> = {};
      if (rentalStatusFilter !== "all") params.status = rentalStatusFilter;
      if (rentalBorrowerTypeFilter !== "all") params.borrowerType = rentalBorrowerTypeFilter;
      const res = await api.get("/accounting/asset-rentals", { params });
      const raw = res || {};
      const rentals = (Array.isArray(raw?.data) ? raw.data : Array.isArray(raw) ? raw : []) as AssetRentalRecord[];
      const summary = raw?.summary || {
        totalRentals: rentals.length,
        activeCheckouts: rentals.filter((r) => r.status === "checked_out").length,
        returnedCount: rentals.filter((r) => r.status === "returned").length,
        overdueActiveCount: rentals.filter((r) => r.status === "checked_out" && r.isOverdue).length,
        totalFeesCollected: rentals.reduce((s, r) => s + Number(r.totalCharges || 0), 0),
        totalDepositsHeld: rentals
          .filter((r) => r.status === "checked_out")
          .reduce((s, r) => s + Number(r.depositAmount || 0), 0),
      };
      return { rentals, summary };
    },
  });

  const assetRentals = assetRentalsData?.rentals ?? [];
  const assetRentalsSummary = assetRentalsData?.summary ?? {
    totalRentals: 0,
    activeCheckouts: 0,
    returnedCount: 0,
    overdueActiveCount: 0,
    totalFeesCollected: 0,
    totalDepositsHeld: 0,
  };

  const filteredAssetRentals = useMemo(() => {
    const q = rentalSearch.trim().toLowerCase();
    if (!q) return assetRentals;
    return assetRentals.filter(
      (r) =>
        r.assetName.toLowerCase().includes(q) ||
        r.assetId.toLowerCase().includes(q) ||
        r.borrowerName.toLowerCase().includes(q) ||
        r.borrowerId.toLowerCase().includes(q)
    );
  }, [assetRentals, rentalSearch]);

  const allPettyCashVouchers = useMemo(() => {
    const rows: Array<PettyCashVoucher & { fundId: string; fundName: string; currency: string }> = [];
    for (const fund of pettyCashFunds) {
      if (selectedFundHistoryId !== "__all__" && fund.id !== selectedFundHistoryId) continue;
      for (const v of fund.vouchers || []) {
        rows.push({ ...v, fundId: fund.id, fundName: fund.name, currency: fund.currency });
      }
    }
    return rows.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [pettyCashFunds, selectedFundHistoryId]);

  // Petty Cash Mutations
  const createPettyCashFundMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post("/accounting/petty-cash/funds", {
        name: pettyCashFundForm.name.trim(),
        custodianEmployeeId: pettyCashFundForm.custodianEmployeeId.trim(),
        custodianName: pettyCashFundForm.custodianName.trim() || undefined,
        imprestLimit: pettyCashFundForm.imprestLimit,
        replenishmentThreshold: pettyCashFundForm.replenishmentThreshold.trim() || undefined,
        currency: pettyCashFundForm.currency.trim() || "INR",
        branchName: pettyCashFundForm.branchName.trim() || undefined,
      });
      return res?.data || res || {};
    },
    onSuccess: () => {
      toast.success("Petty cash imprest fund created.");
      setIsCreateFundModalOpen(false);
      setPettyCashFundForm({
        name: "",
        custodianEmployeeId: "",
        custodianName: "",
        imprestLimit: "1000",
        replenishmentThreshold: "200",
        currency: "INR",
        branchName: "",
      });
      qc.invalidateQueries({ queryKey: ["accounting-petty-cash-funds", tenantId] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to create petty cash fund");
    },
  });

  const recordPettyCashVoucherMutation = useMutation({
    mutationFn: async () => {
      if (!selectedVoucherFund) throw new Error("No petty cash fund selected");
      const res = await api.post(`/accounting/petty-cash/funds/${selectedVoucherFund.id}/vouchers`, {
        amount: pettyCashVoucherForm.amount,
        category: pettyCashVoucherForm.category.trim(),
        description: pettyCashVoucherForm.description.trim(),
        receiptRef: pettyCashVoucherForm.receiptRef.trim() || undefined,
        paidTo: pettyCashVoucherForm.paidTo.trim() || undefined,
        voucherDate: pettyCashVoucherForm.voucherDate || undefined,
      });
      return res?.data || res || {};
    },
    onSuccess: (data: any) => {
      const needsReplenish = Boolean(data?.needsReplenishment);
      toast.success(
        needsReplenish
          ? "Expense voucher recorded. Fund is now below threshold and needs replenishment."
          : "Petty cash expense voucher recorded."
      );
      setSelectedVoucherFund(null);
      setPettyCashVoucherForm({
        amount: "",
        category: "Office Supplies",
        description: "",
        receiptRef: "",
        paidTo: "",
        voucherDate: new Date().toISOString().split("T")[0],
      });
      qc.invalidateQueries({ queryKey: ["accounting-petty-cash-funds", tenantId] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to record petty cash voucher");
    },
  });

  const replenishPettyCashMutation = useMutation({
    mutationFn: async (fund: PettyCashFund) => {
      const refCode = `IMP-REP-${Date.now().toString().slice(-6)}`;
      const res = await api.post(`/accounting/petty-cash/funds/${fund.id}/replenish`, {
        reference: refCode,
        notes: `One-click imprest replenishment restoring ${fund.name} to limit`,
      });
      return res?.data || res || {};
    },
    onSuccess: (data: any) => {
      const replenishedAmt = Number(data?.replenishedAmount || 0);
      toast.success(`Imprest fund replenished by ${formatSystemAmount(replenishedAmt)}.`);
      qc.invalidateQueries({ queryKey: ["accounting-petty-cash-funds", tenantId] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to replenish petty cash fund");
    },
  });

  // Asset Borrow & Rent Mutations
  const checkoutAssetMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post("/accounting/asset-rentals/checkout", {
        assetId: checkoutAssetForm.assetId.trim(),
        assetName: checkoutAssetForm.assetName.trim(),
        borrowerType: checkoutAssetForm.borrowerType,
        borrowerId: checkoutAssetForm.borrowerId.trim(),
        borrowerName: checkoutAssetForm.borrowerName.trim(),
        dueDate: checkoutAssetForm.dueDate,
        dailyRate: checkoutAssetForm.dailyRate || "0",
        depositAmount: checkoutAssetForm.depositAmount || "0",
        notes: checkoutAssetForm.notes.trim() || undefined,
      });
      return res?.data || res || {};
    },
    onSuccess: () => {
      toast.success("Asset checked out and rental ledger updated.");
      setIsCheckoutAssetModalOpen(false);
      setCheckoutAssetForm({
        assetId: "",
        assetName: "",
        borrowerType: "employee",
        borrowerId: "",
        borrowerName: "",
        dueDate: new Date(Date.now() + 7 * 86_400_000).toISOString().split("T")[0],
        dailyRate: "25",
        depositAmount: "150",
        notes: "",
      });
      qc.invalidateQueries({ queryKey: ["accounting-asset-rentals", tenantId] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to checkout asset");
    },
  });

  const returnAssetMutation = useMutation({
    mutationFn: async () => {
      if (!returnTargetRental) throw new Error("No active rental selected");
      const res = await api.post(`/accounting/asset-rentals/${returnTargetRental.id}/return`, {
        returnedAt: returnAssetForm.returnedAt || undefined,
        condition: returnAssetForm.condition,
        damageFee: returnAssetForm.damageFee || "0",
        notes: returnAssetForm.notes.trim() || undefined,
      });
      return res?.data || res || {};
    },
    onSuccess: (settled: any) => {
      const refund = Number(settled?.depositRefund || 0);
      const due = Number(settled?.balanceDue || 0);
      const late = Number(settled?.lateFee ?? settled?.overdueFee ?? 0);
      toast.success(
        due > 0
          ? `Asset returned (Late fee: ${formatSystemAmount(late)}). Balance due: ${formatSystemAmount(due)}.`
          : `Asset returned (Late fee: ${formatSystemAmount(late)}). Deposit refund: ${formatSystemAmount(refund)}.`
      );
      setReturnTargetRental(null);
      setReturnAssetForm({
        returnedAt: new Date().toISOString().split("T")[0],
        condition: "good",
        damageFee: "0",
        notes: "",
      });
      qc.invalidateQueries({ queryKey: ["accounting-asset-rentals", tenantId] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to complete asset return inspection");
    },
  });

  // Live Return Inspection Preview Math
  const returnSettlementPreview = useMemo(() => {
    if (!returnTargetRental) return null;
    const overdueDays = computeUtcOverdueDays(returnTargetRental.dueDate, returnAssetForm.returnedAt);
    const lateFee = Math.round(overdueDays * Number(returnTargetRental.dailyRate || 0) * 100) / 100;
    const damageFee = Math.max(0, Number(returnAssetForm.damageFee || 0) || 0);
    const totalCharges = Math.round((lateFee + damageFee) * 100) / 100;
    const depositHeld = Number(returnTargetRental.depositAmount || 0);
    const netDelta = Math.round((depositHeld - totalCharges) * 100) / 100;
    return {
      overdueDays,
      lateFee,
      damageFee,
      totalCharges,
      depositHeld,
      depositRefund: netDelta > 0 ? netDelta : 0,
      balanceDue: netDelta < 0 ? Math.abs(netDelta) : 0,
    };
  }, [returnTargetRental, returnAssetForm.returnedAt, returnAssetForm.damageFee]);

  // Bank Transfer Mutation
  const transferMutation = useMutation({
    mutationFn: async (payload: typeof transferForm) => {
      return await api.post("/accounting/transfers", payload);
    },
    onSuccess: () => {
      toast.success("Internal bank/cash transfer executed & posted to General Ledger!");
      setIsTransferModalOpen(false);
      setTransferForm({ fromAccount: "1020", toAccount: "1010", amount: "", reference: "", notes: "" });
      qc.invalidateQueries({ queryKey: ["accounting-accounts", tenantId] });
      qc.invalidateQueries({ queryKey: ["accounting-journal-entries", tenantId] });
      qc.invalidateQueries({ queryKey: ["accounting-dashboard", tenantId] });
      qc.invalidateQueries({ queryKey: ["accounting-financial-statements", tenantId] });
      qc.invalidateQueries({ queryKey: ["accounting-trial-balance", tenantId] });
      qc.invalidateQueries({ queryKey: ["accounting-inventory-valuation", tenantId] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err.message || "Failed to execute transfer");
    },
  });

  // Create Account Mutation
  const createAccountMutation = useMutation({
    mutationFn: async (payload: any) => {
      return await api.post("/accounting/accounts", payload);
    },
    onSuccess: () => {
      toast.success("Account created successfully!");
      setIsAccountModalOpen(false);
      setAccountForm({ accountCode: "", accountName: "", accountType: "asset", category: "current_asset", description: "", balance: "0" });
      qc.invalidateQueries({ queryKey: ["accounting-accounts", tenantId] });
      qc.invalidateQueries({ queryKey: ["accounting-dashboard", tenantId] });
    },
    onError: (err: any) => toast.error(err.message || "Failed to create account"),
  });

  // Create Journal Entry Mutation
  const createJournalMutation = useMutation({
    mutationFn: async (payload: any) => {
      return await api.post("/accounting/journal-entries", payload);
    },
    onSuccess: () => {
      toast.success("Balanced Journal Entry posted successfully!");
      setIsJournalModalOpen(false);
      setJournalForm({
        description: "",
        reference: "",
        entryDate: new Date().toISOString().split("T")[0],
        items: [
          { accountId: "", debit: "0", credit: "0", notes: "" },
          { accountId: "", debit: "0", credit: "0", notes: "" },
        ],
      });
      qc.invalidateQueries({ queryKey: ["accounting-journal-entries", tenantId] });
      qc.invalidateQueries({ queryKey: ["accounting-accounts", tenantId] });
      qc.invalidateQueries({ queryKey: ["accounting-dashboard", tenantId] });
      qc.invalidateQueries({ queryKey: ["accounting-financial-statements", tenantId] });
      qc.invalidateQueries({ queryKey: ["accounting-ledger-summary", tenantId] });
    },
    onError: (err: any) => toast.error(err.message || "Failed to post journal entry"),
  });

  // Calculations for Journal Form Total
  const totalDebit = journalForm.items.reduce((sum, i) => sum + (parseFloat(i.debit) || 0), 0);
  const totalCredit = journalForm.items.reduce((sum, i) => sum + (parseFloat(i.credit) || 0), 0);
  const isJournalBalanced = Math.abs(totalDebit - totalCredit) < 0.01 && totalDebit > 0;

  // Filtered Inventory Valuation Products
  const filteredValuationProducts = (inventoryValuationData?.products || []).filter((p: any) => {
    return (
      p.name.toLowerCase().includes(inventorySearch.toLowerCase()) ||
      p.sku.toLowerCase().includes(inventorySearch.toLowerCase()) ||
      (p.category && p.category.toLowerCase().includes(inventorySearch.toLowerCase()))
    );
  });

  const exportValuationCSV = () => {
    if (!inventoryValuationData?.products?.length) return;
    const headers = ["SKU", "Product Name", "Category", "Unit", "On-Hand Qty", "WAC Unit Cost", "Selling Price", "Asset Valuation", "Sales Valuation", "Gross Margin %"];
    const rows = inventoryValuationData.products.map((p: any) => [
      `"${p.sku}"`,
      `"${p.name.replace(/"/g, '""')}"`,
      `"${p.category}"`,
      `"${p.unit}"`,
      p.onHandQuantity,
      Number(p.weightedAverageCost || 0).toFixed(2),
      Number(p.salePrice || 0).toFixed(2),
      Number(p.assetValuation || 0).toFixed(2),
      Number(p.salesValuation || 0).toFixed(2),
      Number(p.potentialMargin || 0).toFixed(1),
    ]);
    const csv = [headers.join(","), ...rows.map((r: any[]) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `Inventory_Valuation_WAC_${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <PlanGuard moduleName="Double-Entry Accounting" requiredPlan="starter">
      <div className="w-full min-w-0 space-y-6 page-enter">
        <PageHeader
          title="Advanced Accounting & General Ledger"
          description="Double-entry bookkeeping, balanced journal vouchers, chronological running balances, imprest petty cash, asset lending, banking, and financial statements."
          icon={Landmark}
          actions={
            <>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setIsTransferModalOpen(true)}
                className="h-8 text-xs font-semibold gap-1.5"
              >
                <ArrowRightLeft className="size-3.5 text-indigo-500" /> Bank Transfer
              </Button>
              <InstallRetailCoaButton />
              {canCreateAccount && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setIsAccountModalOpen(true)}
                  className="h-8 text-xs font-semibold gap-1.5"
                >
                  <Plus className="size-3.5 text-primary" /> New Account
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="primary"
                onClick={() => setIsJournalModalOpen(true)}
                className="h-8 text-xs font-bold gap-1.5 shadow-sm"
              >
                <Scale className="size-3.5" /> Post Journal Entry
              </Button>
            </>
          }
        />

        {/* Multi-Tab Navigation */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
          <TabsList
            aria-label="Accounting suite modules"
            className="bg-muted/50 p-1 flex flex-nowrap overflow-x-auto max-w-full justify-start h-auto gap-1 border"
          >
            <TabsTrigger value="overview" className="shrink-0 text-xs gap-1.5 py-1.5 data-[state=active]:border-b-2 data-[state=active]:border-primary">
              <BarChart3 className="size-3.5" /> Overview &amp; KPIs
            </TabsTrigger>
            <TabsTrigger value="accounts" className="shrink-0 text-xs gap-1.5 py-1.5 data-[state=active]:border-b-2 data-[state=active]:border-primary">
              <Layers className="size-3.5" /> Chart of Accounts ({accounts.length})
            </TabsTrigger>
            <TabsTrigger value="journals" className="shrink-0 text-xs gap-1.5 py-1.5 data-[state=active]:border-b-2 data-[state=active]:border-primary">
              <Scale className="size-3.5" /> Journal Entries ({journalEntries.length})
            </TabsTrigger>
            <TabsTrigger value="ledger-summary" className="shrink-0 text-xs gap-1.5 py-1.5 data-[state=active]:border-b-2 data-[state=active]:border-primary">
              <BookOpen className="size-3.5 text-primary" /> Ledger Running Balance
            </TabsTrigger>
            <TabsTrigger value="petty-cash" className="shrink-0 text-xs gap-1.5 py-1.5 data-[state=active]:border-b-2 data-[state=active]:border-primary">
              <Banknote className="size-3.5 text-emerald-600" /> Petty Cash Imprest ({pettyCashFunds.length})
            </TabsTrigger>
            <TabsTrigger value="asset-rentals" className="shrink-0 text-xs gap-1.5 py-1.5 data-[state=active]:border-b-2 data-[state=active]:border-primary">
              <PackageCheck className="size-3.5 text-sky-600" /> Asset Borrow &amp; Rent ({assetRentalsSummary.activeCheckouts})
            </TabsTrigger>
            <TabsTrigger value="periods" className="shrink-0 text-xs gap-1.5 py-1.5 data-[state=active]:border-b-2 data-[state=active]:border-primary">
              <Calendar className="size-3.5" /> Fiscal Periods
            </TabsTrigger>
            <TabsTrigger value="banking" className="shrink-0 text-xs gap-1.5 py-1.5 data-[state=active]:border-b-2 data-[state=active]:border-primary">
              <CreditCard className="size-3.5" /> Banking &amp; Transfers
            </TabsTrigger>
            <TabsTrigger value="statements" className="shrink-0 text-xs gap-1.5 py-1.5 data-[state=active]:border-b-2 data-[state=active]:border-primary">
              <FileSpreadsheet className="size-3.5" /> Balance Sheet &amp; P&amp;L
            </TabsTrigger>
            <TabsTrigger value="trial-balance" className="shrink-0 text-xs gap-1.5 py-1.5 data-[state=active]:border-b-2 data-[state=active]:border-primary">
              <Scale className="size-3.5 text-primary" /> Trial Balance
            </TabsTrigger>
            <TabsTrigger value="opening-balances" className="shrink-0 text-xs gap-1.5 py-1.5 data-[state=active]:border-b-2 data-[state=active]:border-primary">
              <Layers className="size-3.5 text-emerald-600" /> Opening Balances
            </TabsTrigger>
            <TabsTrigger value="audit-log" className="shrink-0 text-xs gap-1.5 py-1.5 data-[state=active]:border-b-2 data-[state=active]:border-primary">
              <Clock className="size-3.5 text-indigo-600" /> Audit Trail
            </TabsTrigger>
            <TabsTrigger value="inventory-valuation" className="shrink-0 text-xs gap-1.5 py-1.5 data-[state=active]:border-b-2 data-[state=active]:border-primary">
              <Boxes className="size-3.5 text-amber-500" /> Inventory Valuation (WAC)
            </TabsTrigger>
            <TabsTrigger value="aging" className="shrink-0 text-xs gap-1.5 py-1.5 data-[state=active]:border-b-2 data-[state=active]:border-primary">
              <Clock className="size-3.5" /> Aging &amp; Tax Reports
            </TabsTrigger>
          </TabsList>

          {/* ========================================================= */}
          {/* TAB 1: OVERVIEW & KPIS */}
          {/* ========================================================= */}
          <TabsContent value="opening-balances" className="space-y-4">
            <OpeningBalancesPanel />
          </TabsContent>

          <TabsContent value="audit-log" className="space-y-4">
            <AccountingAuditLogPanel />
          </TabsContent>

          <TabsContent value="overview" className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <Card className="border shadow-2xs">
                <CardHeader className="pb-2 flex flex-row items-center justify-between">
                  <span className="text-xs font-semibold text-muted-foreground">Total Assets</span>
                  <div className="size-7 rounded-lg bg-emerald-500/10 text-emerald-600 grid place-items-center">
                    <TrendingUp className="size-3.5" />
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="text-xl font-black tracking-tight">
                    {formatSystemAmount(dashboardData?.totalAssets || 0)}
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-1">Cash, Bank, Receivables & Equipment</p>
                </CardContent>
              </Card>

              <Card className="border shadow-2xs">
                <CardHeader className="pb-2 flex flex-row items-center justify-between">
                  <span className="text-xs font-semibold text-muted-foreground">Total Liabilities</span>
                  <div className="size-7 rounded-lg bg-rose-500/10 text-rose-600 grid place-items-center">
                    <TrendingDown className="size-3.5" />
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="text-xl font-black tracking-tight">
                    {formatSystemAmount(dashboardData?.totalLiabilities || 0)}
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-1">Accounts Payable, GST & Salaries Due</p>
                </CardContent>
              </Card>

              <Card className="border shadow-2xs">
                <CardHeader className="pb-2 flex flex-row items-center justify-between">
                  <span className="text-xs font-semibold text-muted-foreground">Customer Payments</span>
                  <div className="size-7 rounded-lg bg-sky-500/10 text-sky-600 grid place-items-center">
                    <Users className="size-3.5" />
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="text-xl font-black tracking-tight">
                    {formatSystemAmount(dashboardData?.totalCustomerPayments || 0)}
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-1">
                    {dashboardData?.totalClients ?? 0} Active Clients
                  </p>
                </CardContent>
              </Card>

              <Card className="border shadow-2xs">
                <CardHeader className="pb-2 flex flex-row items-center justify-between">
                  <span className="text-xs font-semibold text-muted-foreground">Vendor Payments</span>
                  <div className="size-7 rounded-lg bg-purple-500/10 text-purple-600 grid place-items-center">
                    <Building2 className="size-3.5" />
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="text-xl font-black tracking-tight">
                    {formatSystemAmount(dashboardData?.totalVendorPayments || 0)}
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-1">
                    {dashboardData?.totalVendors ?? 0} Registered Vendors
                  </p>
                </CardContent>
              </Card>
            </div>

            {/* Recent Revenues & Expenses (Last 5 Days) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <Card className="border shadow-xs">
                <CardHeader className="pb-3 border-b">
                  <CardTitle className="text-sm font-bold flex items-center justify-between">
                    <span className="flex items-center gap-2">
                      <ArrowUpRight className="size-4 text-emerald-500" /> Recent Operating Revenues
                    </span>
                    <Badge variant="outline" className="text-[10px] bg-emerald-50 text-emerald-700">
                      Income Range 4000–4999
                    </Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-0 divide-y text-xs">
                  {dashboardData?.recentRevenues?.map((rev: any, idx: number) => (
                    <div key={idx} className="p-3 flex items-center justify-between hover:bg-muted/30">
                      <div>
                        <div className="font-bold text-foreground">{rev.description}</div>
                        <div className="text-[10px] text-muted-foreground font-mono">
                          {rev.number} • {rev.date}
                        </div>
                      </div>
                      <span className="font-bold text-emerald-600">+{formatSystemAmount(rev.amount)}</span>
                    </div>
                  ))}
                </CardContent>
              </Card>

              <Card className="border shadow-xs">
                <CardHeader className="pb-3 border-b">
                  <CardTitle className="text-sm font-bold flex items-center justify-between">
                    <span className="flex items-center gap-2">
                      <ArrowDownRight className="size-4 text-rose-500" /> Recent Operating Expenses
                    </span>
                    <Badge variant="outline" className="text-[10px] bg-rose-50 text-rose-700">
                      Expense Range 5000–6999
                    </Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-0 divide-y text-xs">
                  {dashboardData?.recentExpenses?.map((exp: any, idx: number) => (
                    <div key={idx} className="p-3 flex items-center justify-between hover:bg-muted/30">
                      <div>
                        <div className="font-bold text-foreground">{exp.description}</div>
                        <div className="text-[10px] text-muted-foreground font-mono">
                          {exp.number} • {exp.date}
                        </div>
                      </div>
                      <span className="font-bold text-rose-600">-{formatSystemAmount(exp.amount)}</span>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="periods" className="space-y-4">
            <Card className="border shadow-xs">
              <CardHeader className="pb-3 border-b">
                <CardTitle className="text-sm">Fiscal Years & Monthly Accounting Periods</CardTitle>
                <CardDescription className="text-xs">Closed periods reject all new and backdated ledger postings.</CardDescription>
              </CardHeader>
              <CardContent className="p-0 divide-y">
                {isFiscalYearsLoading ? <p className="p-4 text-xs text-muted-foreground">Loading fiscal periods…</p> : fiscalYears.length === 0 ? <p className="p-4 text-xs text-muted-foreground">No fiscal year has been configured yet.</p> : fiscalYears.map((year: any) => (
                  <div key={year.id} className="p-4 space-y-3">
                    <div className="flex items-center justify-between gap-3"><div><p className="text-sm font-bold">{year.name}</p><p className="text-xs text-muted-foreground">{new Date(year.startDate).toLocaleDateString()} – {new Date(year.endDate).toLocaleDateString()}</p></div><Badge className={year.status === "closed" ? "bg-rose-600" : "bg-emerald-600"}>{year.status}</Badge></div>
                    <div className="rounded-md border divide-y">{year.periods?.map((period: any) => <div key={period.id} className="flex items-center justify-between p-2.5 text-xs"><span>{period.name} · {new Date(period.startDate).toLocaleDateString()} – {new Date(period.endDate).toLocaleDateString()}</span><div className="flex items-center gap-2"><Badge variant="outline" className={period.status === "closed" ? "border-rose-300 text-rose-700" : "border-emerald-300 text-emerald-700"}>{period.status}</Badge>{canManagePeriods && <Button size="sm" variant="outline" className="h-7 text-[11px]" disabled={periodStatusMutation.isPending} onClick={() => periodStatusMutation.mutate({ id: period.id, action: period.status === "closed" ? "reopen" : "close" })}>{period.status === "closed" ? "Reopen" : "Close"}</Button>}</div></div>)}</div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </TabsContent>

          {/* ========================================================= */}
          {/* TAB 2: CHART OF ACCOUNTS */}
          {/* ========================================================= */}
          <TabsContent value="accounts" className="space-y-4">
            <ChartOfAccountsTable
              accounts={accounts}
              isLoading={isAccountsLoading}
              onSelectLedgerAccount={setSelectedLedgerAccount}
              onCreateAccount={async (data) => createAccountMutation.mutateAsync(data)}
              isCreating={createAccountMutation.isPending}
            />
          </TabsContent>

          {/* ========================================================= */}
          {/* TAB 3: JOURNAL ENTRIES */}
          {/* ========================================================= */}
          <TabsContent value="journals" className="space-y-4">
            <Card className="border shadow-xs overflow-hidden">
              <div className="p-3 border-b bg-muted/20 flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-sm">Double-Entry Journal Postings</h3>
                  <p className="text-[11px] text-muted-foreground">
                    Strict equation enforcement: Total Debits must equal Total Credits.
                  </p>
                </div>
                <Button
                  size="sm"
                  onClick={() => setIsJournalModalOpen(true)}
                  className="h-8 text-xs font-bold gap-1 bg-primary"
                >
                  <Plus className="size-3.5" /> Post Entry
                </Button>
              </div>

              <div className="divide-y text-xs">
                {journalEntries.map((je: any) => (
                  <div key={je.id} className="p-4 space-y-2.5 hover:bg-muted/20">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 border-b pb-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-black text-primary">{je.entryNumber}</span>
                        <span className="text-muted-foreground">•</span>
                        <span className="font-semibold text-foreground">{je.description}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-muted-foreground text-[11px] font-mono">
                          {new Date(je.entryDate).toLocaleDateString()}
                        </span>
                        <Badge className="text-[9px] bg-emerald-500 text-white uppercase font-bold">
                          POSTED
                        </Badge>
                      </div>
                    </div>

                    <div className="grid grid-cols-12 gap-2 bg-muted/40 p-2.5 rounded-lg font-mono text-[11px]">
                      <div className="col-span-6 font-bold text-muted-foreground uppercase">Account</div>
                      <div className="col-span-3 text-right font-bold text-muted-foreground uppercase">Debit</div>
                      <div className="col-span-3 text-right font-bold text-muted-foreground uppercase">Credit</div>

                      {je.items?.map((item: any) => (
                        <div key={item.id} className="col-span-12 grid grid-cols-12 border-t pt-1.5 border-border/40">
                          <div className="col-span-6 truncate font-sans text-foreground">
                            <span className="font-mono font-bold text-primary mr-1.5">
                              {item.account?.accountCode}
                            </span>
                            {item.account?.accountName}
                          </div>
                          <div className="col-span-3 text-right font-mono text-emerald-600 font-semibold">
                            {Number(item.debit) > 0 ? formatSystemAmount(item.debit) : "—"}
                          </div>
                          <div className="col-span-3 text-right font-mono text-rose-600 font-semibold">
                            {Number(item.credit) > 0 ? formatSystemAmount(item.credit) : "—"}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </TabsContent>

          {/* ========================================================= */}
          {/* TAB 4: BANKING & TRANSFERS */}
          {/* ========================================================= */}
          <TabsContent value="banking" className="space-y-4">
            <BankAccountsManager
              accounts={accounts}
              isLoading={isAccountsLoading}
              onExecuteTransfer={async (data) => transferMutation.mutateAsync(data as any)}
              isTransferring={transferMutation.isPending}
            />
          </TabsContent>

          {/* ========================================================= */}
          {/* TAB 5: BALANCE SHEET & PROFIT AND LOSS */}
          {/* ========================================================= */}
          <TabsContent value="statements" className="space-y-4">
            <FinancialStatementsView
              statementsData={statementsData}
              trialBalanceData={trialBalanceData}
              isLoading={isTrialBalanceLoading}
              onSelectLedgerAccount={setSelectedLedgerAccount}
            />
          </TabsContent>

          {/* ========================================================= */}
          {/* TAB 6: AGING & TAX REPORTS */}
          {/* ========================================================= */}
          <TabsContent value="aging" className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <Card className="border shadow-xs">
                <CardHeader className="pb-3 border-b">
                  <CardTitle className="text-sm font-bold">Customer Invoice Aging</CardTitle>
                </CardHeader>
                <CardContent className="p-0 text-xs">
                  <table className="w-full text-left">
                    <thead className="bg-muted/50 border-b font-bold text-[10px] text-muted-foreground uppercase">
                      <tr>
                        <th className="p-2.5">Customer</th>
                        <th className="p-2.5 text-right">Current</th>
                        <th className="p-2.5 text-right">1-30 D</th>
                        <th className="p-2.5 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y font-mono text-[11px]">
                      {agingData?.invoiceAging?.map((row: any, i: number) => (
                        <tr key={i}>
                          <td className="p-2.5 font-sans font-semibold text-foreground">{row.customer}</td>
                          <td className="p-2.5 text-right text-emerald-600">{formatSystemAmount(row.current)}</td>
                          <td className="p-2.5 text-right text-amber-600">{formatSystemAmount(row.days30)}</td>
                          <td className="p-2.5 text-right font-bold">{formatSystemAmount(row.total)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CardContent>
              </Card>

              <Card className="border shadow-xs">
                <CardHeader className="pb-3 border-b">
                  <CardTitle className="text-sm font-bold">Tax & GST Reconciliation Summary</CardTitle>
                </CardHeader>
                <CardContent className="p-4 space-y-3 text-xs">
                  <div className="flex justify-between py-1.5 border-b">
                    <span>GST Output Collected on Sales</span>
                    <span className="font-mono font-bold text-emerald-600">
                      +{formatSystemAmount(agingData?.taxSummary?.salesGstCollected || 0)}
                    </span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b">
                    <span>GST Input Tax Credit (ITC) on Purchases</span>
                    <span className="font-mono font-bold text-rose-600">
                      -{formatSystemAmount(agingData?.taxSummary?.purchaseGstPaid || 0)}
                    </span>
                  </div>
                  <div className="p-3 bg-secondary/60 rounded-xl flex justify-between font-bold text-sm">
                    <span>Net GST Tax Payable to Government</span>
                    <span className="font-mono text-primary">
                      {formatSystemAmount(agingData?.taxSummary?.netGstPayable || 0)}
                    </span>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* ========================================================= */}
          {/* TAB: TRIAL BALANCE */}
          {/* ========================================================= */}
          <TabsContent value="trial-balance" className="space-y-4">
            <FinancialStatementsView
              statementsData={statementsData}
              trialBalanceData={trialBalanceData}
              isLoading={isTrialBalanceLoading}
              onSelectLedgerAccount={setSelectedLedgerAccount}
            />
          </TabsContent>

          {/* ========================================================= */}
          {/* TAB: INVENTORY VALUATION (WAC & GL RECONCILIATION) */}
          {/* ========================================================= */}
          <TabsContent value="inventory-valuation" className="space-y-4">
            {/* KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <Card className="border shadow-2xs">
                <CardHeader className="pb-2 flex flex-row items-center justify-between">
                  <span className="text-xs font-semibold text-muted-foreground">Total Stock Units</span>
                  <div className="size-7 rounded-lg bg-primary/10 text-primary grid place-items-center">
                    <Boxes className="size-3.5" />
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-black tracking-tight font-mono">
                    {inventoryValuationData?.totalStockUnits?.toLocaleString() ?? 0}
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-1">Across all warehouses</p>
                </CardContent>
              </Card>

              <Card className="border shadow-2xs">
                <CardHeader className="pb-2 flex flex-row items-center justify-between">
                  <span className="text-xs font-semibold text-muted-foreground">Asset Valuation (WAC Cost)</span>
                  <div className="size-7 rounded-lg bg-emerald-500/10 text-emerald-600 grid place-items-center">
                    <DollarSign className="size-3.5" />
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-black tracking-tight font-mono text-emerald-600">
                    {formatSystemAmount(inventoryValuationData?.totalAssetValuation || 0)}
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-1">Weighted Average Cost (WAC)</p>
                </CardContent>
              </Card>

              <Card className="border shadow-2xs">
                <CardHeader className="pb-2 flex flex-row items-center justify-between">
                  <span className="text-xs font-semibold text-muted-foreground">Expected Sales Value</span>
                  <div className="size-7 rounded-lg bg-sky-500/10 text-sky-600 grid place-items-center">
                    <TrendingUp className="size-3.5" />
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-black tracking-tight font-mono text-sky-600">
                    {formatSystemAmount(inventoryValuationData?.totalSalesValuation || 0)}
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-1">At active retail catalog prices</p>
                </CardContent>
              </Card>

              <Card className="border shadow-2xs">
                <CardHeader className="pb-2 flex flex-row items-center justify-between">
                  <span className="text-xs font-semibold text-muted-foreground">Unrealized Gross Profit</span>
                  <div className="size-7 rounded-lg bg-purple-500/10 text-purple-600 grid place-items-center">
                    <Percent className="size-3.5" />
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-black tracking-tight font-mono text-purple-600">
                    {formatSystemAmount(inventoryValuationData?.unrealizedGrossProfit || 0)}
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-1">Potential gross retail profit</p>
                </CardContent>
              </Card>
            </div>

            {/* General Ledger Account #1040 Reconciliation Banner */}
            <div className={`p-4 rounded-xl border flex flex-col md:flex-row md:items-center justify-between gap-4 ${
              inventoryValuationData?.isReconciled ? "bg-emerald-50/50 border-emerald-200" : "bg-amber-50/50 border-amber-200"
            }`}>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <ShieldCheck className={`size-5 ${inventoryValuationData?.isReconciled ? "text-emerald-600" : "text-amber-600"}`} />
                  <span className="font-bold text-sm">
                    {inventoryValuationData?.isReconciled
                      ? "General Ledger Account #1040 (Merchandise Inventory) Reconciled"
                      : "General Ledger Reconciliation Variance Detected"}
                  </span>
                  {inventoryValuationData?.isReconciled ? (
                    <Badge className="bg-emerald-600 text-white text-[10px]">100% RECONCILED</Badge>
                  ) : (
                    <Badge className="bg-amber-600 text-white text-[10px]">VARIANCE ALERT</Badge>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  GL Account #{inventoryValuationData?.glInventoryAccount?.accountCode || "1040"} Balance:{" "}
                  <strong className="font-mono text-foreground">
                    {formatSystemAmount(inventoryValuationData?.glInventoryAccount?.balance || 0)}
                  </strong>{" "}
                  vs Physical On-Hand Stock Asset Valuation:{" "}
                  <strong className="font-mono text-foreground">
                    {formatSystemAmount(inventoryValuationData?.totalAssetValuation || 0)}
                  </strong>.
                  {!inventoryValuationData?.isReconciled && (
                    <span className="text-amber-700 ml-1 font-semibold">
                      Discrepancy of {formatSystemAmount(Math.abs(inventoryValuationData?.discrepancy || 0))}. You can post an inventory shrinkage/adjustment journal voucher.
                    </span>
                  )}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={exportValuationCSV}
                  disabled={!inventoryValuationData?.products?.length}
                  className="h-8 text-xs font-semibold gap-1.5"
                >
                  <ExcelIcon className="size-3.5" /> Export Valuation CSV
                </Button>
                <Button
                  size="sm"
                  onClick={() => setIsJournalModalOpen(true)}
                  className="h-8 text-xs font-semibold gap-1.5"
                >
                  <Scale className="size-3.5" /> Post Adjustment Entry
                </Button>
              </div>
            </div>

            {/* Product Valuation Breakdown Table */}
            <Card className="border shadow-xs overflow-hidden">
              <div className="p-3 border-b bg-muted/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="relative w-full sm:w-72">
                  <Search className="absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" />
                  <Input
                    placeholder="Search product, SKU or category..."
                    value={inventorySearch}
                    onChange={(e) => setInventorySearch(e.target.value)}
                    className="pl-8 h-8 text-xs"
                  />
                </div>
                <div className="text-xs text-muted-foreground">
                  Showing {filteredValuationProducts.length} of {inventoryValuationData?.products?.length ?? 0} SKUs
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-muted/50 border-b text-[11px] font-bold text-muted-foreground uppercase">
                    <tr>
                      <th className="p-3">SKU</th>
                      <th className="p-3">Product Name</th>
                      <th className="p-3">Category</th>
                      <th className="p-3 text-right">In-Stock Qty</th>
                      <th className="p-3 text-right">WAC Cost</th>
                      <th className="p-3 text-right">Selling Price</th>
                      <th className="p-3 text-right">Asset Valuation</th>
                      <th className="p-3 text-right">Sales Valuation</th>
                      <th className="p-3 text-right">Margin %</th>
                      <th className="p-3">Warehouse Stock Allocation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y font-sans">
                    {filteredValuationProducts.map((p: any) => (
                      <tr key={p.id} className="hover:bg-muted/20">
                        <td className="p-3 font-mono font-bold text-primary">{p.sku}</td>
                        <td className="p-3 font-semibold text-foreground">{p.name}</td>
                        <td className="p-3 text-muted-foreground text-[11px]">{p.category}</td>
                        <td className="p-3 text-right font-mono font-bold">
                          <span className={p.isLowStock ? "text-amber-600" : ""}>
                            {p.onHandQuantity} {p.unit}
                          </span>
                        </td>
                        <td className="p-3 text-right font-mono text-muted-foreground">
                          {formatSystemAmount(p.weightedAverageCost)}
                        </td>
                        <td className="p-3 text-right font-mono font-medium">
                          {formatSystemAmount(p.salePrice)}
                        </td>
                        <td className="p-3 text-right font-mono font-bold text-emerald-600">
                          {formatSystemAmount(p.assetValuation)}
                        </td>
                        <td className="p-3 text-right font-mono font-bold text-sky-600">
                          {formatSystemAmount(p.salesValuation)}
                        </td>
                        <td className="p-3 text-right font-mono font-semibold text-purple-600">
                          {p.potentialMargin.toFixed(1)}%
                        </td>
                        <td className="p-3">
                          <div className="flex flex-wrap gap-1">
                            {p.warehouseBreakdown?.length > 0 ? (
                              p.warehouseBreakdown.map((wh: any, widx: number) => (
                                <Badge
                                  key={widx}
                                  variant="outline"
                                  className="text-[9px] font-mono py-0 h-4 bg-background"
                                >
                                  {wh.warehouseName}: {wh.quantity}
                                </Badge>
                              ))
                            ) : (
                              <span className="text-[10px] text-muted-foreground italic">No warehouse allocated</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </TabsContent>

          {/* ========================================================= */}
          {/* TAB: LEDGER RUNNING BALANCE (/accounting/ledger-summary)  */}
          {/* ========================================================= */}
          <TabsContent value="ledger-summary" className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <StatCard
                title="Opening Balance"
                value={formatSystemAmount(ledgerSummaryData?.openingBalance || 0)}
                description={ledgerSummaryStartDate ? `Carried forward before ${ledgerSummaryStartDate}` : "Period opening position"}
                icon={BookOpen}
                variant="default"
                isLoading={isLedgerSummaryLoading}
              />
              <StatCard
                title="Total Debits (DR)"
                value={formatSystemAmount(ledgerSummaryData?.totalDebit || 0)}
                description={`${ledgerSummaryData?.rowCount ?? 0} ledger lines shown`}
                icon={ArrowUpRight}
                variant="success"
                isLoading={isLedgerSummaryLoading}
              />
              <StatCard
                title="Total Credits (CR)"
                value={formatSystemAmount(ledgerSummaryData?.totalCredit || 0)}
                description={ledgerSummaryData?.balanced ? "Double-entry balanced" : "Single-account view"}
                icon={ArrowDownRight}
                variant="rose"
                isLoading={isLedgerSummaryLoading}
              />
              <StatCard
                title="Closing Running Balance"
                value={formatSystemAmount(ledgerSummaryData?.closingBalance || 0)}
                description={`${ledgerSummaryData?.reconciledCount ?? 0} reconciled · ${ledgerSummaryData?.unreconciledCount ?? 0} pending`}
                icon={Scale}
                variant="primary"
                isLoading={isLedgerSummaryLoading}
              />
            </div>

            {/* Filter Controls */}
            <Card className="p-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
                <div className="lg:col-span-4 space-y-1">
                  <Label htmlFor="ledger-summary-account" className="text-xs font-semibold">
                    Account Filter
                  </Label>
                  <Select value={ledgerSummaryAccount} onValueChange={setLedgerSummaryAccount}>
                    <SelectTrigger id="ledger-summary-account" className="h-9 text-xs">
                      <SelectValue placeholder="All Accounts" />
                    </SelectTrigger>
                    <SelectContent className="max-h-72">
                      <SelectItem value="__all__" className="text-xs">
                        All Accounts (Per-Account Running Balance)
                      </SelectItem>
                      {accounts.map((acc: any) => (
                        <SelectItem key={acc.id} value={acc.id} className="text-xs">
                          {acc.accountCode} — {acc.accountName} ({acc.accountType})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="lg:col-span-2 space-y-1">
                  <Label htmlFor="ledger-summary-start" className="text-xs font-semibold">
                    Start Date
                  </Label>
                  <Input
                    id="ledger-summary-start"
                    type="date"
                    value={ledgerSummaryStartDate}
                    onChange={(e) => setLedgerSummaryStartDate(e.target.value)}
                    className="h-9 text-xs font-mono"
                  />
                </div>

                <div className="lg:col-span-2 space-y-1">
                  <Label htmlFor="ledger-summary-end" className="text-xs font-semibold">
                    End Date
                  </Label>
                  <Input
                    id="ledger-summary-end"
                    type="date"
                    value={ledgerSummaryEndDate}
                    onChange={(e) => setLedgerSummaryEndDate(e.target.value)}
                    className="h-9 text-xs font-mono"
                  />
                </div>

                <div className="lg:col-span-2 space-y-1">
                  <Label htmlFor="ledger-summary-limit" className="text-xs font-semibold">
                    Row Limit
                  </Label>
                  <Select value={ledgerSummaryLimit} onValueChange={setLedgerSummaryLimit}>
                    <SelectTrigger id="ledger-summary-limit" className="h-9 text-xs font-mono">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="100">100 rows</SelectItem>
                      <SelectItem value="250">250 rows</SelectItem>
                      <SelectItem value="500">500 rows</SelectItem>
                      <SelectItem value="1000">1,000 rows</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="lg:col-span-2 flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="flex-1 h-9 text-xs"
                    onClick={() => {
                      setLedgerSummaryAccount("__all__");
                      setLedgerSummaryStartDate("");
                      setLedgerSummaryEndDate("");
                      setLedgerSummaryLimit("250");
                    }}
                  >
                    Reset
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    className="h-9 px-3"
                    aria-label="Refresh running balance ledger"
                    onClick={() => refetchLedgerSummary()}
                  >
                    <RefreshCw className={`size-3.5 ${isLedgerSummaryLoading ? "animate-spin" : ""}`} />
                  </Button>
                </div>
              </div>
            </Card>

            {ledgerSummaryData?.truncated && (
              <Alert variant="ghost-info" icon={<AlertCircle className="size-4" />}>
                <AlertTitle>Ledger Display Truncated</AlertTitle>
                <AlertDescription>
                  Showing the first {ledgerSummaryData.rowCount} of {ledgerSummaryData.totalRows} chronological
                  postings. Narrow the date range or increase the row limit to inspect additional rows.
                </AlertDescription>
              </Alert>
            )}

            <Card className="border shadow-xs overflow-hidden">
              <div className="p-3.5 border-b bg-muted/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 id="ledger-running-balance-heading" className="font-bold text-sm flex items-center gap-2">
                    <BookOpen className="size-4 text-primary" />
                    Chronological General Ledger Running Balance
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Exact Decimal.js per-line debit/credit running balance audit trail.
                  </p>
                </div>
                {ledgerSummaryData?.account && (
                  <Badge variant="soft" className="font-mono text-xs">
                    {ledgerSummaryData.account.accountCode} · {ledgerSummaryData.account.accountName}
                  </Badge>
                )}
              </div>

              {isLedgerSummaryLoading ? (
                <div className="py-12 text-center text-xs text-muted-foreground">
                  <Loader2 className="size-5 animate-spin mx-auto mb-2 text-primary" />
                  Computing chronological running balances...
                </div>
              ) : (ledgerSummaryData?.rows?.length ?? 0) === 0 ? (
                <EmptyState compact title="No posted ledger rows match these filters" description="Post a journal entry or adjust your account/date filters." />
              ) : (
                <div
                  tabIndex={0}
                  role="region"
                  aria-labelledby="ledger-running-balance-heading"
                  className="overflow-x-auto max-h-[540px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Table className="text-xs border-0 rounded-none">
                    <TableHeader className="sticky top-0 z-10 bg-muted/95 backdrop-blur-xs">
                      <TableRow>
                        <TableHead scope="col">Date</TableHead>
                        <TableHead scope="col">Account</TableHead>
                        <TableHead scope="col">Reference</TableHead>
                        <TableHead scope="col" className="text-right">Debit</TableHead>
                        <TableHead scope="col" className="text-right">Credit</TableHead>
                        <TableHead scope="col" className="text-right">Running Balance</TableHead>
                        <TableHead scope="col">Reconciled</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {ledgerSummaryData?.rows?.map((row) => (
                        <TableRow key={row.id}>
                          <TableCell className="font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                            {row.entryDate}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            <div className="font-semibold text-foreground">
                              <span className="font-mono text-primary mr-1.5">{row.accountCode || "—"}</span>
                              {row.accountName || "Account"}
                            </div>
                            <div className="text-[10px] text-muted-foreground capitalize">{row.accountType}</div>
                          </TableCell>
                          <TableCell className="max-w-xs">
                            <div className="font-mono text-[11px] font-semibold text-foreground">
                              {row.entryNumber || row.reference || "Manual"}
                            </div>
                            <div className="text-[11px] text-muted-foreground truncate" title={row.description}>
                              {row.description}
                            </div>
                          </TableCell>
                          <TableCell className="text-right font-mono font-semibold text-emerald-600 whitespace-nowrap">
                            {row.debit > 0 ? formatSystemAmount(row.debit) : "—"}
                          </TableCell>
                          <TableCell className="text-right font-mono font-semibold text-rose-600 whitespace-nowrap">
                            {row.credit > 0 ? formatSystemAmount(row.credit) : "—"}
                          </TableCell>
                          <TableCell className="text-right font-mono font-black text-foreground whitespace-nowrap bg-muted/20">
                            {formatSystemAmount(row.runningBalance)}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            <Badge variant={row.reconciled ? "success" : "warning"} className="text-[10px] gap-1">
                              {row.reconciled ? (
                                <>
                                  <CheckCircle2 className="size-3" /> Reconciled
                                </>
                              ) : (
                                <>
                                  <Clock className="size-3" /> Unreconciled
                                </>
                              )}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                    <TableFooter>
                      <TableRow className="font-mono text-xs font-bold">
                        <TableCell colSpan={3} className="font-sans">
                          Period Totals ({ledgerSummaryData?.rowCount ?? 0} entries)
                        </TableCell>
                        <TableCell className="text-right text-emerald-600">
                          {formatSystemAmount(ledgerSummaryData?.totalDebit || 0)}
                        </TableCell>
                        <TableCell className="text-right text-rose-600">
                          {formatSystemAmount(ledgerSummaryData?.totalCredit || 0)}
                        </TableCell>
                        <TableCell className="text-right text-primary">
                          {formatSystemAmount(ledgerSummaryData?.closingBalance || 0)}
                        </TableCell>
                        <TableCell />
                      </TableRow>
                    </TableFooter>
                  </Table>
                </div>
              )}
            </Card>
          </TabsContent>

          {/* ========================================================= */}
          {/* TAB: PETTY CASH IMPREST (/accounting/petty-cash/*)        */}
          {/* ========================================================= */}
          <TabsContent value="petty-cash" className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <StatCard
                title="Total Imprest Limit"
                value={formatSystemAmount(pettyCashSummary.totalImprestLimit)}
                description={`${pettyCashSummary.totalFunds} active imprest fund(s)`}
                icon={Wallet}
                variant="primary"
                isLoading={isPettyCashLoading}
              />
              <StatCard
                title="Current Balance"
                value={formatSystemAmount(pettyCashSummary.totalCurrentBalance)}
                description="Available petty cash on hand"
                icon={Banknote}
                variant="success"
                isLoading={isPettyCashLoading}
              />
              <StatCard
                title="Total Disbursed"
                value={formatSystemAmount(pettyCashSummary.totalDisbursed)}
                description="Cumulative vouchered expenses"
                icon={Receipt}
                variant="info"
                isLoading={isPettyCashLoading}
              />
              <StatCard
                title="Needs Replenishment"
                value={pettyCashSummary.fundsNeedingReplenishment}
                description={
                  pettyCashSummary.fundsNeedingReplenishment > 0
                    ? "Funds at or below threshold"
                    : "All funds above threshold"
                }
                icon={AlertTriangle}
                variant={pettyCashSummary.fundsNeedingReplenishment > 0 ? "warning" : "default"}
                isLoading={isPettyCashLoading}
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="font-bold text-sm flex items-center gap-2">
                  <Banknote className="size-4 text-emerald-600" /> Imprest Petty Cash Funds
                </h3>
                <p className="text-xs text-muted-foreground">
                  Overdraft-protected petty cash drawers with threshold alerts and one-click imprest replenishment.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => refetchPettyCash()}
                >
                  <RefreshCw className={`size-3.5 ${isPettyCashLoading ? "animate-spin" : ""}`} /> Refresh
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    setPettyCashFundForm((prev) => ({
                      ...prev,
                      custodianEmployeeId: prev.custodianEmployeeId || profile?.id || (user as any)?.userId || "",
                      custodianName: prev.custodianName || profile?.full_name || "",
                    }));
                    setIsCreateFundModalOpen(true);
                  }}
                >
                  <Plus className="size-3.5" /> Create Fund
                </Button>
              </div>
            </div>

            {isPettyCashLoading ? (
              <Card className="p-10 text-center text-xs text-muted-foreground">
                <Loader2 className="size-5 animate-spin mx-auto mb-2 text-primary" />
                Loading petty cash imprest funds...
              </Card>
            ) : pettyCashFunds.length === 0 ? (
              <Card className="p-12 text-center space-y-2">
                <Wallet className="size-10 mx-auto text-muted-foreground/30" />
                <p className="text-sm font-semibold text-foreground">No petty cash funds established</p>
                <p className="text-xs text-muted-foreground max-w-md mx-auto">
                  Create an imprest petty cash fund with a custodian, float limit, and low-balance replenishment threshold.
                </p>
                <div className="pt-2">
                  <Button type="button" size="sm" variant="primary" onClick={() => setIsCreateFundModalOpen(true)}>
                    <Plus className="size-3.5" /> Create First Imprest Fund
                  </Button>
                </div>
              </Card>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {pettyCashFunds.map((fund) => {
                  const pct =
                    fund.imprestLimit > 0
                      ? Math.max(0, Math.min(100, Math.round((fund.currentBalance / fund.imprestLimit) * 100)))
                      : 0;
                  const canReplenish = fund.recommendedReplenishmentAmount > 0;
                  return (
                    <Card
                      key={fund.id}
                      className={`border ${
                        fund.needsReplenishment ? "border-amber-500/50" : "border-border/80"
                      }`}
                    >
                      <CardHeader className="p-4 pb-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <CardTitle className="text-sm font-bold flex items-center gap-2 flex-wrap">
                              <span>{fund.name}</span>
                              <Badge variant="outline" className="font-mono text-[10px]">
                                {fund.currency}
                              </Badge>
                            </CardTitle>
                            <CardDescription className="text-xs mt-1">
                              Custodian: {fund.custodianName || fund.custodianEmployeeId}
                              {fund.branchName ? ` · ${fund.branchName}` : ""}
                            </CardDescription>
                          </div>

                          {fund.needsReplenishment ? (
                            <Badge variant="warning" className="text-[10px] gap-1 shrink-0">
                              <AlertTriangle className="size-3" /> Needs Replenishment
                            </Badge>
                          ) : (
                            <Badge variant="success" className="text-[10px] gap-1 shrink-0">
                              <CheckCircle2 className="size-3" /> Healthy
                            </Badge>
                          )}
                        </div>
                      </CardHeader>

                      <CardContent className="p-4 pt-2 space-y-3">
                        <div className="grid grid-cols-3 gap-2 text-xs">
                          <div className="p-2.5 rounded-lg bg-muted/40 border">
                            <div className="text-[10px] uppercase font-semibold text-muted-foreground">
                              Imprest Limit
                            </div>
                            <div className="font-mono font-bold text-foreground mt-0.5">
                              {formatFundAmount(fund.imprestLimit, fund.currency)}
                            </div>
                          </div>
                          <div className="p-2.5 rounded-lg bg-muted/40 border">
                            <div className="text-[10px] uppercase font-semibold text-muted-foreground">
                              Current Balance
                            </div>
                            <div
                              className={`font-mono font-black mt-0.5 ${
                                fund.needsReplenishment ? "text-amber-600" : "text-emerald-600"
                              }`}
                            >
                              {formatFundAmount(fund.currentBalance, fund.currency)}
                            </div>
                          </div>
                          <div className="p-2.5 rounded-lg bg-muted/40 border">
                            <div className="text-[10px] uppercase font-semibold text-muted-foreground">
                              Alert Threshold
                            </div>
                            <div className="font-mono font-semibold text-muted-foreground mt-0.5">
                              {formatFundAmount(fund.replenishmentThreshold, fund.currency)}
                            </div>
                          </div>
                        </div>

                        {/* Balance Float Gauge */}
                        <div className="space-y-1">
                          <div className="flex justify-between text-[11px] text-muted-foreground">
                            <span>Available Imprest Float</span>
                            <span className="font-mono font-semibold text-foreground">{pct}%</span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${
                                fund.needsReplenishment ? "bg-amber-500" : "bg-emerald-500"
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </CardContent>

                      <CardFooter className="p-4 pt-2 border-t border-border/50 flex items-center justify-between gap-2 flex-wrap">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setSelectedVoucherFund(fund);
                            setPettyCashVoucherForm({
                              amount: "",
                              category: "Office Supplies",
                              description: "",
                              receiptRef: "",
                              paidTo: "",
                              voucherDate: new Date().toISOString().split("T")[0],
                            });
                          }}
                        >
                          <Receipt className="size-3.5" /> Record Voucher
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant={fund.needsReplenishment ? "warning" : "soft"}
                          disabled={!canReplenish || replenishPettyCashMutation.isPending}
                          onClick={() => replenishPettyCashMutation.mutate(fund)}
                        >
                          {replenishPettyCashMutation.isPending ? (
                            <Loader2 className="size-3.5 animate-spin" />
                          ) : (
                            <Coins className="size-3.5" />
                          )}
                          {canReplenish
                            ? `Replenish (+${formatFundAmount(fund.recommendedReplenishmentAmount, fund.currency)})`
                            : "At Full Limit"}
                        </Button>
                      </CardFooter>
                    </Card>
                  );
                })}
              </div>
            )}

            {/* Petty Cash Voucher Audit Register */}
            <Card className="border shadow-xs overflow-hidden">
              <div className="p-3.5 border-b bg-muted/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h4 id="petty-cash-vouchers-heading" className="font-bold text-sm">
                    Expense Voucher Register ({allPettyCashVouchers.length})
                  </h4>
                  <p className="text-xs text-muted-foreground">
                    Disbursement audit trail with before/after fund balances.
                  </p>
                </div>
                <Select value={selectedFundHistoryId} onValueChange={setSelectedFundHistoryId}>
                  <SelectTrigger className="h-8 w-56 text-xs">
                    <SelectValue placeholder="Filter by Fund" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__all__">All Petty Cash Funds</SelectItem>
                    {pettyCashFunds.map((f) => (
                      <SelectItem key={f.id} value={f.id}>
                        {f.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {allPettyCashVouchers.length === 0 ? (
                <div className="p-8 text-center text-xs text-muted-foreground">
                  No petty cash expense vouchers recorded yet.
                </div>
              ) : (
                <div
                  tabIndex={0}
                  role="region"
                  aria-labelledby="petty-cash-vouchers-heading"
                  className="overflow-x-auto max-h-[420px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Table className="text-xs border-0 rounded-none">
                    <TableHeader className="sticky top-0 z-10 bg-muted/95 backdrop-blur-xs">
                      <TableRow>
                        <TableHead scope="col">Voucher #</TableHead>
                        <TableHead scope="col">Date</TableHead>
                        <TableHead scope="col">Fund</TableHead>
                        <TableHead scope="col">Category</TableHead>
                        <TableHead scope="col">Description &amp; Payee</TableHead>
                        <TableHead scope="col" className="text-right">Amount</TableHead>
                        <TableHead scope="col" className="text-right">Balance After</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {allPettyCashVouchers.map((v) => (
                        <TableRow key={v.id}>
                          <TableCell className="font-mono font-bold text-primary whitespace-nowrap">
                            {v.voucherNumber}
                          </TableCell>
                          <TableCell className="font-mono text-muted-foreground whitespace-nowrap">
                            {v.voucherDate}
                          </TableCell>
                          <TableCell className="font-semibold whitespace-nowrap">{v.fundName}</TableCell>
                          <TableCell>
                            <Badge variant="outline" className="text-[10px]">
                              {v.category}
                            </Badge>
                          </TableCell>
                          <TableCell className="max-w-xs">
                            <div className="font-medium text-foreground truncate">{v.description}</div>
                            {(v.paidTo || v.receiptRef) && (
                              <div className="text-[10px] text-muted-foreground font-mono">
                                {v.paidTo ? `Paid to: ${v.paidTo}` : ""}
                                {v.paidTo && v.receiptRef ? " · " : ""}
                                {v.receiptRef ? `Receipt: ${v.receiptRef}` : ""}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="text-right font-mono font-bold text-rose-600 whitespace-nowrap">
                            -{formatFundAmount(v.amount, v.currency)}
                          </TableCell>
                          <TableCell className="text-right font-mono font-semibold whitespace-nowrap">
                            {formatFundAmount(v.balanceAfter, v.currency)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </Card>
          </TabsContent>

          {/* ========================================================= */}
          {/* TAB: ASSET BORROW & RENT (/accounting/asset-rentals/*)    */}
          {/* ========================================================= */}
          <TabsContent value="asset-rentals" className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <StatCard
                title="Active Checkouts"
                value={assetRentalsSummary.activeCheckouts}
                description={`${assetRentalsSummary.returnedCount} returned historically`}
                icon={PackageCheck}
                variant="primary"
                isLoading={isAssetRentalsLoading}
              />
              <StatCard
                title="Overdue Rentals"
                value={assetRentalsSummary.overdueActiveCount}
                description={
                  assetRentalsSummary.overdueActiveCount > 0
                    ? "Accruing daily late fees"
                    : "All checkouts within due date"
                }
                icon={AlertTriangle}
                variant={assetRentalsSummary.overdueActiveCount > 0 ? "rose" : "success"}
                isLoading={isAssetRentalsLoading}
              />
              <StatCard
                title="Security Deposits Held"
                value={formatSystemAmount(assetRentalsSummary.totalDepositsHeld)}
                description="Held on active checkouts"
                icon={ShieldCheck}
                variant="info"
                isLoading={isAssetRentalsLoading}
              />
              <StatCard
                title="Fees Settled"
                value={formatSystemAmount(assetRentalsSummary.totalFeesCollected)}
                description="Late & damage fees collected"
                icon={DollarSign}
                variant="success"
                isLoading={isAssetRentalsLoading}
              />
            </div>

            {/* Filter & Action Toolbar */}
            <Card className="p-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex items-center gap-2 flex-wrap flex-1">
                  <div className="relative w-full sm:w-64">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                    <Input
                      value={rentalSearch}
                      onChange={(e) => setRentalSearch(e.target.value)}
                      placeholder="Search asset or borrower..."
                      aria-label="Search asset rentals"
                      className="pl-8 h-8 text-xs"
                    />
                  </div>

                  <Select value={rentalStatusFilter} onValueChange={setRentalStatusFilter}>
                    <SelectTrigger className="h-8 w-36 text-xs">
                      <SelectValue placeholder="Status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Statuses</SelectItem>
                      <SelectItem value="checked_out">Checked Out</SelectItem>
                      <SelectItem value="returned">Returned</SelectItem>
                    </SelectContent>
                  </Select>

                  <Select value={rentalBorrowerTypeFilter} onValueChange={setRentalBorrowerTypeFilter}>
                    <SelectTrigger className="h-8 w-36 text-xs">
                      <SelectValue placeholder="Borrower Type" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Borrowers</SelectItem>
                      <SelectItem value="employee">Employee</SelectItem>
                      <SelectItem value="customer">Customer</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => refetchAssetRentals()}
                  >
                    <RefreshCw className={`size-3.5 ${isAssetRentalsLoading ? "animate-spin" : ""}`} /> Refresh
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    onClick={() => setIsCheckoutAssetModalOpen(true)}
                  >
                    <Plus className="size-3.5" /> Checkout Asset
                  </Button>
                </div>
              </div>
            </Card>

            {/* Active & Historical Checkouts Table */}
            <Card className="border shadow-xs overflow-hidden">
              <div className="p-3.5 border-b bg-muted/20">
                <h3 id="asset-rentals-heading" className="font-bold text-sm flex items-center gap-2">
                  <PackageCheck className="size-4 text-sky-600" />
                  Asset Lending &amp; Rental Checkouts ({filteredAssetRentals.length})
                </h3>
                <p className="text-xs text-muted-foreground">
                  Track employee &amp; customer asset checkouts, daily rental rates, overdue late fees, and deposit settlements.
                </p>
              </div>

              {isAssetRentalsLoading ? (
                <div className="py-12 text-center text-xs text-muted-foreground">
                  <Loader2 className="size-5 animate-spin mx-auto mb-2 text-primary" />
                  Loading asset rental register...
                </div>
              ) : filteredAssetRentals.length === 0 ? (
                <EmptyState compact title="No asset checkouts found" description="Checkout an asset to an employee or customer to track rentals and deposits." />
              ) : (
                <div
                  tabIndex={0}
                  role="region"
                  aria-labelledby="asset-rentals-heading"
                  className="overflow-x-auto max-h-[520px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Table className="text-xs border-0 rounded-none">
                    <TableHeader className="sticky top-0 z-10 bg-muted/95 backdrop-blur-xs">
                      <TableRow>
                        <TableHead scope="col">Asset</TableHead>
                        <TableHead scope="col">Borrower</TableHead>
                        <TableHead scope="col">Due Date</TableHead>
                        <TableHead scope="col" className="text-right">Daily Rate</TableHead>
                        <TableHead scope="col" className="text-right">Deposit</TableHead>
                        <TableHead scope="col">Status</TableHead>
                        <TableHead scope="col">Settlement</TableHead>
                        <TableHead scope="col" className="text-right">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredAssetRentals.map((r) => {
                        const dueDateLabel = new Date(r.dueDate).toISOString().slice(0, 10);
                        return (
                          <TableRow key={r.id}>
                            <TableCell className="whitespace-nowrap">
                              <div className="font-semibold text-foreground">{r.assetName}</div>
                              <div className="font-mono text-[10px] text-primary">{r.assetId}</div>
                            </TableCell>
                            <TableCell className="whitespace-nowrap">
                              <div className="font-medium text-foreground flex items-center gap-1.5">
                                <UserCheck className="size-3 text-muted-foreground" />
                                {r.borrowerName}
                              </div>
                              <div className="flex items-center gap-1.5 mt-0.5">
                                <Badge variant="outline" className="text-[9px] capitalize px-1.5 py-0">
                                  {r.borrowerType}
                                </Badge>
                                <span className="font-mono text-[10px] text-muted-foreground">{r.borrowerId}</span>
                              </div>
                            </TableCell>
                            <TableCell className="whitespace-nowrap font-mono">
                              <div className={r.isOverdue ? "text-rose-600 font-bold" : "text-foreground"}>
                                {dueDateLabel}
                              </div>
                              {r.status === "checked_out" && r.overdueDays > 0 && (
                                <div className="text-[10px] text-rose-600 font-semibold">
                                  {r.overdueDays} day(s) overdue
                                </div>
                              )}
                            </TableCell>
                            <TableCell className="text-right font-mono font-semibold whitespace-nowrap">
                              {formatSystemAmount(r.dailyRate)}/d
                            </TableCell>
                            <TableCell className="text-right font-mono text-muted-foreground whitespace-nowrap">
                              {formatSystemAmount(r.depositAmount)}
                            </TableCell>
                            <TableCell className="whitespace-nowrap">
                              {r.status === "returned" ? (
                                <div className="flex items-center gap-1 flex-wrap">
                                  <Badge variant="success" className="text-[10px]">
                                    Returned
                                  </Badge>
                                  {r.condition && (
                                    <Badge
                                      variant={
                                        r.condition === "good"
                                          ? "outline"
                                          : r.condition === "damaged"
                                          ? "warning"
                                          : "destructive"
                                      }
                                      className="text-[9px] capitalize"
                                    >
                                      {r.condition}
                                    </Badge>
                                  )}
                                </div>
                              ) : r.isOverdue ? (
                                <Badge variant="destructive" className="text-[10px]">
                                  Overdue
                                </Badge>
                              ) : (
                                <Badge variant="info" className="text-[10px]">
                                  Checked Out
                                </Badge>
                              )}
                            </TableCell>
                            <TableCell className="whitespace-nowrap font-mono text-[11px]">
                              {r.status === "returned" ? (
                                <div className="space-y-0.5">
                                  <div className="text-muted-foreground">
                                    Fees: {formatSystemAmount(r.totalCharges)}
                                  </div>
                                  {r.balanceDue > 0 ? (
                                    <div className="font-bold text-rose-600">
                                      Due: {formatSystemAmount(r.balanceDue)}
                                    </div>
                                  ) : (
                                    <div className="font-bold text-emerald-600">
                                      Refund: {formatSystemAmount(r.depositRefund || 0)}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <span className="text-muted-foreground">Active</span>
                              )}
                            </TableCell>
                            <TableCell className="text-right whitespace-nowrap">
                              {r.status === "checked_out" ? (
                                <Button
                                  type="button"
                                  size="xs"
                                  variant="outline"
                                  onClick={() => {
                                    setReturnTargetRental(r);
                                    setReturnAssetForm({
                                      returnedAt: new Date().toISOString().split("T")[0],
                                      condition: "good",
                                      damageFee: "0",
                                      notes: "",
                                    });
                                  }}
                                >
                                  <RotateCcw className="size-3" /> Return &amp; Inspect
                                </Button>
                              ) : (
                                <span className="text-[10px] text-muted-foreground">Settled</span>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </Card>
          </TabsContent>
        </Tabs>

        {/* MODAL 1: CREATE ACCOUNT */}
        <Dialog open={isAccountModalOpen} onOpenChange={setIsAccountModalOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="text-base flex items-center gap-2">
                <Plus className="size-4 text-primary" /> Create New Account
              </DialogTitle>
              <DialogDescription className="text-xs">
                Add an account to the 5-tier General Ledger Chart of Accounts.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3 py-2 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label>Account Code *</Label>
                  <Input
                    placeholder="e.g. 1050"
                    value={accountForm.accountCode}
                    onChange={(e) => setAccountForm({ ...accountForm, accountCode: e.target.value })}
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <Label>Account Classification *</Label>
                  <Select
                    value={accountForm.accountType}
                    onValueChange={(val) => setAccountForm({ ...accountForm, accountType: val })}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="asset">Asset (1000–1999)</SelectItem>
                      <SelectItem value="liability">Liability (2000–2999)</SelectItem>
                      <SelectItem value="equity">Equity (3000–3999)</SelectItem>
                      <SelectItem value="revenue">Revenue (4000–4999)</SelectItem>
                      <SelectItem value="expense">Expense (5000–6999)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1">
                <Label>Account Title / Name *</Label>
                <Input
                  placeholder="e.g. ICICI Bank Primary Operating A/C"
                  value={accountForm.accountName}
                  onChange={(e) => setAccountForm({ ...accountForm, accountName: e.target.value })}
                  className="h-8 text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label>Opening Balance</Label>
                <Input
                  type="number"
                  placeholder="0.00"
                  value={accountForm.balance}
                  onChange={(e) => setAccountForm({ ...accountForm, balance: e.target.value })}
                  className="h-8 text-xs font-mono"
                />
              </div>
            </div>

            <DialogFooter>
              <Button size="sm" variant="outline" onClick={() => setIsAccountModalOpen(false)}>
                Cancel
              </Button>
              <Button
                size="sm"
                disabled={createAccountMutation.isPending || !accountForm.accountCode || !accountForm.accountName}
                onClick={() => createAccountMutation.mutate(accountForm)}
              >
                {createAccountMutation.isPending ? "Creating..." : "Save Account"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* MODAL 2: POST BALANCED JOURNAL ENTRY */}
        <Dialog open={isJournalModalOpen} onOpenChange={setIsJournalModalOpen}>
          <DialogContent className="sm:max-w-xl">
            <DialogHeader>
              <DialogTitle className="text-base flex items-center gap-2">
                <Scale className="size-4 text-primary" /> Post Balanced Journal Entry
              </DialogTitle>
              <DialogDescription className="text-xs">
                Every transaction must balance ($Total Debits = Total Credits$).
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3 py-2 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label>Entry Date</Label>
                  <Input
                    type="date"
                    value={journalForm.entryDate}
                    onChange={(e) => setJournalForm({ ...journalForm, entryDate: e.target.value })}
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label>Reference No / Invoice #</Label>
                  <Input
                    placeholder="e.g. INV-2026-001"
                    value={journalForm.reference}
                    onChange={(e) => setJournalForm({ ...journalForm, reference: e.target.value })}
                    className="h-8 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label>Transaction Description *</Label>
                <Input
                  placeholder="e.g. Office rent payment via HDFC Bank"
                  value={journalForm.description}
                  onChange={(e) => setJournalForm({ ...journalForm, description: e.target.value })}
                  className="h-8 text-xs"
                />
              </div>

              {/* Line Items */}
              <div className="space-y-2 border rounded-xl p-3 bg-muted/20">
                <div className="flex justify-between items-center mb-1">
                  <span className="font-bold text-[11px] uppercase text-muted-foreground">Line Items</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      setJournalForm({
                        ...journalForm,
                        items: [...journalForm.items, { accountId: "", debit: "0", credit: "0", notes: "" }],
                      })
                    }
                    className="h-6 text-[10px] text-primary"
                  >
                    + Add Line
                  </Button>
                </div>

                {journalForm.items.map((item, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                    <div className="col-span-6">
                      <Select
                        value={item.accountId}
                        onValueChange={(val) => {
                          const updated = [...journalForm.items];
                          updated[idx].accountId = val;
                          setJournalForm({ ...journalForm, items: updated });
                        }}
                      >
                        <SelectTrigger className="h-7 text-[11px]">
                          <SelectValue placeholder="Select Account" />
                        </SelectTrigger>
                        <SelectContent>
                          {accounts.map((a: any) => (
                            <SelectItem key={a.id} value={a.id} className="text-xs">
                              {a.accountCode} - {a.accountName}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="col-span-3">
                      <Input
                        type="number"
                        placeholder="Debit"
                        value={item.debit}
                        onChange={(e) => {
                          const updated = [...journalForm.items];
                          updated[idx].debit = e.target.value;
                          setJournalForm({ ...journalForm, items: updated });
                        }}
                        className="h-7 text-xs font-mono"
                      />
                    </div>
                    <div className="col-span-3">
                      <Input
                        type="number"
                        placeholder="Credit"
                        value={item.credit}
                        onChange={(e) => {
                          const updated = [...journalForm.items];
                          updated[idx].credit = e.target.value;
                          setJournalForm({ ...journalForm, items: updated });
                        }}
                        className="h-7 text-xs font-mono"
                      />
                    </div>
                  </div>
                ))}

                <div className="flex justify-between items-center pt-2 border-t font-mono text-xs font-bold">
                  <span>Total Equation</span>
                  <div className="flex gap-4">
                    <span className="text-emerald-600">DR: ₹{totalDebit.toFixed(2)}</span>
                    <span className="text-rose-600">CR: ₹{totalCredit.toFixed(2)}</span>
                  </div>
                </div>
              </div>
            </div>

            <DialogFooter>
              <Button size="sm" variant="outline" onClick={() => setIsJournalModalOpen(false)}>
                Cancel
              </Button>
              <Button
                size="sm"
                disabled={createJournalMutation.isPending || !isJournalBalanced || !journalForm.description}
                onClick={() => createJournalMutation.mutate(journalForm)}
                className="bg-primary text-primary-foreground"
              >
                {createJournalMutation.isPending ? "Posting..." : "Post Balanced Entry"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* MODAL 3: BANK TRANSFER */}
        <Dialog open={isTransferModalOpen} onOpenChange={setIsTransferModalOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="text-base flex items-center gap-2">
                <ArrowRightLeft className="size-4 text-primary" /> Internal Bank / Cash Transfer
              </DialogTitle>
              <DialogDescription className="text-xs">
                Transfer funds between checking, savings, and petty cash vaults with double-entry audit.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3 py-2 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label>From Account</Label>
                  <Select
                    value={transferForm.fromAccount}
                    onValueChange={(val) => setTransferForm({ ...transferForm, fromAccount: val })}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder="Source Account" />
                    </SelectTrigger>
                    <SelectContent>
                      {accounts
                        .filter((a: any) => a.accountType === "asset")
                        .map((a: any) => (
                          <SelectItem key={a.id} value={a.id} className="text-xs">
                            {a.accountCode} - {a.accountName}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label>To Account</Label>
                  <Select
                    value={transferForm.toAccount}
                    onValueChange={(val) => setTransferForm({ ...transferForm, toAccount: val })}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder="Target Account" />
                    </SelectTrigger>
                    <SelectContent>
                      {accounts
                        .filter((a: any) => a.accountType === "asset")
                        .map((a: any) => (
                          <SelectItem key={a.id} value={a.id} className="text-xs">
                            {a.accountCode} - {a.accountName}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1">
                <Label>Transfer Amount (₹) *</Label>
                <Input
                  type="number"
                  placeholder="e.g. 25000"
                  value={transferForm.amount}
                  onChange={(e) => setTransferForm({ ...transferForm, amount: e.target.value })}
                  className="h-8 text-xs font-mono"
                />
              </div>

              <div className="space-y-1">
                <Label>Reference Note</Label>
                <Input
                  placeholder="e.g. Weekly Petty Cash Replenishment"
                  value={transferForm.notes}
                  onChange={(e) => setTransferForm({ ...transferForm, notes: e.target.value })}
                  className="h-8 text-xs"
                />
              </div>
            </div>

            <DialogFooter>
              <Button size="sm" variant="outline" onClick={() => setIsTransferModalOpen(false)}>
                Cancel
              </Button>
              <Button
                size="sm"
                disabled={
                  transferMutation.isPending ||
                  !transferForm.amount ||
                  parseFloat(transferForm.amount) <= 0 ||
                  transferForm.fromAccount === transferForm.toAccount
                }
                onClick={() => transferMutation.mutate(transferForm)}
                className="bg-primary text-primary-foreground font-semibold"
              >
                {transferMutation.isPending ? "Executing Transfer..." : "Process Transfer"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* MODAL 4: ACCOUNT GENERAL LEDGER REGISTER */}
        <Dialog open={!!selectedLedgerAccount} onOpenChange={(open) => !open && setSelectedLedgerAccount(null)}>
          <DialogContent className="sm:max-w-4xl max-h-[85vh] flex flex-col">
            <DialogHeader className="border-b pb-3">
              <div className="flex items-center justify-between">
                <div>
                  <DialogTitle className="text-base flex items-center gap-2">
                    <FileSpreadsheet className="size-4 text-primary" />
                    Account Ledger Statement: {ledgerStatement?.account?.accountName} ({ledgerStatement?.account?.accountCode})
                  </DialogTitle>
                  <DialogDescription className="text-xs">
                    Historical double-entry voucher audit register with real-time running balance.
                  </DialogDescription>
                </div>
                {ledgerStatement?.account && (
                  <Badge variant="secondary" className="capitalize text-xs font-bold font-mono">
                    {ledgerStatement.account.accountType} • {ledgerStatement.account.category?.replace("_", " ")}
                  </Badge>
                )}
              </div>
            </DialogHeader>

            {isLedgerLoading ? (
              <div className="py-12 text-center text-xs text-muted-foreground animate-pulse">
                Loading live ledger postings from MySQL...
              </div>
            ) : (
              <div className="space-y-4 overflow-y-auto flex-1 py-2">
                {/* Summary KPI Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 rounded-lg bg-muted/40 border">
                    <span className="text-[10px] text-muted-foreground uppercase font-bold">Total Debits</span>
                    <div className="text-sm font-black font-mono text-emerald-600 mt-0.5">
                      {formatSystemAmount(ledgerStatement?.summary?.totalDebit || 0)}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-muted/40 border">
                    <span className="text-[10px] text-muted-foreground uppercase font-bold">Total Credits</span>
                    <div className="text-sm font-black font-mono text-rose-600 mt-0.5">
                      {formatSystemAmount(ledgerStatement?.summary?.totalCredit || 0)}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-muted/40 border">
                    <span className="text-[10px] text-muted-foreground uppercase font-bold">Closing Balance</span>
                    <div className="text-sm font-black font-mono text-primary mt-0.5">
                      {formatSystemAmount(ledgerStatement?.summary?.closingBalance || 0)}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-muted/40 border">
                    <span className="text-[10px] text-muted-foreground uppercase font-bold">Transactions</span>
                    <div className="text-sm font-black font-mono mt-0.5">
                      {ledgerStatement?.summary?.transactionCount ?? 0} Vouchers
                    </div>
                  </div>
                </div>

                {/* Ledger Register Table */}
                <div className="border rounded-xl overflow-hidden">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-muted/50 border-b text-[10px] font-bold text-muted-foreground uppercase">
                      <tr>
                        <th className="p-2.5">Date</th>
                        <th className="p-2.5">Voucher #</th>
                        <th className="p-2.5">Ref / Source</th>
                        <th className="p-2.5">Description</th>
                        <th className="p-2.5">Offset / Counter-Account</th>
                        <th className="p-2.5 text-right">Debit (DR)</th>
                        <th className="p-2.5 text-right">Credit (CR)</th>
                        <th className="p-2.5 text-right">Running Balance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y font-mono text-[11px]">
                      {ledgerStatement?.transactions?.length > 0 ? (
                        ledgerStatement.transactions.map((txn: any) => (
                          <tr key={txn.id} className="hover:bg-muted/20 font-sans">
                            <td className="p-2.5 font-mono text-[10px] text-muted-foreground whitespace-nowrap">{txn.entryDate}</td>
                            <td className="p-2.5 font-mono font-bold text-primary whitespace-nowrap">{txn.entryNumber}</td>
                            <td className="p-2.5 font-mono text-[10px] text-muted-foreground">{txn.reference || txn.referenceType || "manual"}</td>
                            <td className="p-2.5 text-foreground max-w-xs truncate">{txn.description}</td>
                            <td className="p-2.5 text-muted-foreground text-[11px] italic max-w-[150px] truncate">{txn.counterAccount}</td>
                            <td className="p-2.5 text-right font-mono font-bold text-emerald-600">
                              {txn.debit > 0 ? formatSystemAmount(txn.debit) : "—"}
                            </td>
                            <td className="p-2.5 text-right font-mono font-bold text-rose-600">
                              {txn.credit > 0 ? formatSystemAmount(txn.credit) : "—"}
                            </td>
                            <td className="p-2.5 text-right font-mono font-black text-foreground">
                              {formatSystemAmount(txn.runningBalance)}
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={8} className="p-6 text-center text-xs text-muted-foreground italic"><EmptyState compact title="No journal transactions posted to this ledger account yet." description="" className="my-0 border-0 rounded-none bg-transparent" /></td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <DialogFooter className="border-t pt-3">
              <Button size="sm" variant="outline" onClick={() => setSelectedLedgerAccount(null)}>
                Close Statement
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* MODAL 5: CREATE PETTY CASH IMPREST FUND */}
        <Dialog open={isCreateFundModalOpen} onOpenChange={setIsCreateFundModalOpen}>
          <DialogContent className="sm:max-w-md overscroll-contain">
            <DialogHeader>
              <DialogTitle className="text-base flex items-center gap-2">
                <Wallet className="size-4 text-primary" /> Create Petty Cash Imprest Fund
              </DialogTitle>
              <DialogDescription className="text-xs">
                Initialize a branch or departmental petty cash drawer with automatic low-balance replenishment alerts.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3 py-1 text-xs">
              <div className="space-y-1">
                <Label htmlFor="pcf-name">Fund Name *</Label>
                <Input
                  id="pcf-name"
                  placeholder="e.g. HQ Operations Petty Cash"
                  value={pettyCashFundForm.name}
                  onChange={(e) => setPettyCashFundForm({ ...pettyCashFundForm, name: e.target.value })}
                  className="h-8 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label htmlFor="pcf-cust-id">Custodian Employee ID *</Label>
                  <Input
                    id="pcf-cust-id"
                    placeholder="e.g. EMP-0042"
                    value={pettyCashFundForm.custodianEmployeeId}
                    onChange={(e) =>
                      setPettyCashFundForm({ ...pettyCashFundForm, custodianEmployeeId: e.target.value })
                    }
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="pcf-cust-name">Custodian Name</Label>
                  <Input
                    id="pcf-cust-name"
                    placeholder="e.g. Priya Sharma"
                    value={pettyCashFundForm.custodianName}
                    onChange={(e) => setPettyCashFundForm({ ...pettyCashFundForm, custodianName: e.target.value })}
                    className="h-8 text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label htmlFor="pcf-limit">Imprest Limit *</Label>
                  <Input
                    id="pcf-limit"
                    type="number"
                    min="1"
                    step="0.01"
                    value={pettyCashFundForm.imprestLimit}
                    onChange={(e) => setPettyCashFundForm({ ...pettyCashFundForm, imprestLimit: e.target.value })}
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="pcf-threshold">Replenishment Threshold</Label>
                  <Input
                    id="pcf-threshold"
                    type="number"
                    min="0"
                    step="0.01"
                    value={pettyCashFundForm.replenishmentThreshold}
                    onChange={(e) =>
                      setPettyCashFundForm({ ...pettyCashFundForm, replenishmentThreshold: e.target.value })
                    }
                    className="h-8 text-xs font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label htmlFor="pcf-currency">Currency</Label>
                  <Input
                    id="pcf-currency"
                    placeholder="USD"
                    value={pettyCashFundForm.currency}
                    onChange={(e) => setPettyCashFundForm({ ...pettyCashFundForm, currency: e.target.value.toUpperCase() })}
                    className="h-8 text-xs font-mono uppercase"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="pcf-branch">Branch / Office</Label>
                  <Input
                    id="pcf-branch"
                    placeholder="e.g. Bengaluru HQ"
                    value={pettyCashFundForm.branchName}
                    onChange={(e) => setPettyCashFundForm({ ...pettyCashFundForm, branchName: e.target.value })}
                    className="h-8 text-xs"
                  />
                </div>
              </div>
            </div>

            <DialogFooter>
              <Button type="button" size="sm" variant="outline" onClick={() => setIsCreateFundModalOpen(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                variant="primary"
                disabled={
                  createPettyCashFundMutation.isPending ||
                  !pettyCashFundForm.name.trim() ||
                  !pettyCashFundForm.custodianEmployeeId.trim() ||
                  Number(pettyCashFundForm.imprestLimit) <= 0
                }
                onClick={() => createPettyCashFundMutation.mutate()}
              >
                {createPettyCashFundMutation.isPending ? "Creating..." : "Create Imprest Fund"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* MODAL 6: RECORD PETTY CASH EXPENSE VOUCHER */}
        <Dialog open={Boolean(selectedVoucherFund)} onOpenChange={(open) => !open && setSelectedVoucherFund(null)}>
          <DialogContent className="sm:max-w-md overscroll-contain">
            <DialogHeader>
              <DialogTitle className="text-base flex items-center gap-2">
                <Receipt className="size-4 text-primary" /> Record Petty Cash Voucher
              </DialogTitle>
              <DialogDescription className="text-xs">
                Disburse petty cash from <strong className="text-foreground">{selectedVoucherFund?.name}</strong>.
                Overdrafts beyond current balance are blocked server-side.
              </DialogDescription>
            </DialogHeader>

            {selectedVoucherFund && (
              <div className="space-y-3 py-1 text-xs">
                <div className="p-2.5 rounded-lg bg-muted/40 border flex items-center justify-between font-mono text-[11px]">
                  <span className="font-sans text-muted-foreground">Available Balance:</span>
                  <span className="font-bold text-emerald-600">
                    {formatFundAmount(selectedVoucherFund.currentBalance, selectedVoucherFund.currency)}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label htmlFor="pcv-amount">Amount ({selectedVoucherFund.currency}) *</Label>
                    <Input
                      id="pcv-amount"
                      type="number"
                      min="0.01"
                      step="0.01"
                      placeholder="0.00"
                      value={pettyCashVoucherForm.amount}
                      onChange={(e) => setPettyCashVoucherForm({ ...pettyCashVoucherForm, amount: e.target.value })}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="pcv-date">Voucher Date</Label>
                    <Input
                      id="pcv-date"
                      type="date"
                      value={pettyCashVoucherForm.voucherDate}
                      onChange={(e) =>
                        setPettyCashVoucherForm({ ...pettyCashVoucherForm, voucherDate: e.target.value })
                      }
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="pcv-category">Expense Category *</Label>
                  <Select
                    value={pettyCashVoucherForm.category}
                    onValueChange={(val) => setPettyCashVoucherForm({ ...pettyCashVoucherForm, category: val })}
                  >
                    <SelectTrigger id="pcv-category" className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Office Supplies">Office Supplies</SelectItem>
                      <SelectItem value="Courier & Postage">Courier &amp; Postage</SelectItem>
                      <SelectItem value="Local Travel & Conveyance">Local Travel &amp; Conveyance</SelectItem>
                      <SelectItem value="Pantry & Refreshments">Pantry &amp; Refreshments</SelectItem>
                      <SelectItem value="Repairs & Maintenance">Repairs &amp; Maintenance</SelectItem>
                      <SelectItem value="Miscellaneous">Miscellaneous</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="pcv-desc">Description *</Label>
                  <Input
                    id="pcv-desc"
                    placeholder="e.g. Printer paper reams and courier dispatch"
                    value={pettyCashVoucherForm.description}
                    onChange={(e) =>
                      setPettyCashVoucherForm({ ...pettyCashVoucherForm, description: e.target.value })
                    }
                    className="h-8 text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label htmlFor="pcv-paid-to">Paid To</Label>
                    <Input
                      id="pcv-paid-to"
                      placeholder="Vendor / Employee"
                      value={pettyCashVoucherForm.paidTo}
                      onChange={(e) => setPettyCashVoucherForm({ ...pettyCashVoucherForm, paidTo: e.target.value })}
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="pcv-receipt">Receipt Ref #</Label>
                    <Input
                      id="pcv-receipt"
                      placeholder="e.g. RCP-8821"
                      value={pettyCashVoucherForm.receiptRef}
                      onChange={(e) =>
                        setPettyCashVoucherForm({ ...pettyCashVoucherForm, receiptRef: e.target.value })
                      }
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                </div>
              </div>
            )}

            <DialogFooter>
              <Button type="button" size="sm" variant="outline" onClick={() => setSelectedVoucherFund(null)}>
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                variant="primary"
                disabled={
                  recordPettyCashVoucherMutation.isPending ||
                  !pettyCashVoucherForm.description.trim() ||
                  Number(pettyCashVoucherForm.amount) <= 0
                }
                onClick={() => recordPettyCashVoucherMutation.mutate()}
              >
                {recordPettyCashVoucherMutation.isPending ? "Recording..." : "Post Expense Voucher"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* MODAL 7: CHECKOUT ASSET (BORROW & RENT) */}
        <Dialog open={isCheckoutAssetModalOpen} onOpenChange={setIsCheckoutAssetModalOpen}>
          <DialogContent className="sm:max-w-lg overscroll-contain">
            <DialogHeader>
              <DialogTitle className="text-base flex items-center gap-2">
                <PackageCheck className="size-4 text-primary" /> Checkout Asset (Borrow &amp; Rent)
              </DialogTitle>
              <DialogDescription className="text-xs">
                Assign equipment or company assets to an employee or customer with daily overdue rates and security deposit.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3 py-1 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label htmlFor="ar-asset-id">Asset Code / ID *</Label>
                  <Input
                    id="ar-asset-id"
                    placeholder="e.g. AST-MBP-014"
                    value={checkoutAssetForm.assetId}
                    onChange={(e) => setCheckoutAssetForm({ ...checkoutAssetForm, assetId: e.target.value })}
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ar-asset-name">Asset Name *</Label>
                  <Input
                    id="ar-asset-name"
                    placeholder="e.g. MacBook Pro 16 M3"
                    value={checkoutAssetForm.assetName}
                    onChange={(e) => setCheckoutAssetForm({ ...checkoutAssetForm, assetName: e.target.value })}
                    className="h-8 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1">
                  <Label htmlFor="ar-btype">Borrower Type *</Label>
                  <Select
                    value={checkoutAssetForm.borrowerType}
                    onValueChange={(v) =>
                      setCheckoutAssetForm({ ...checkoutAssetForm, borrowerType: v as "employee" | "customer" })
                    }
                  >
                    <SelectTrigger id="ar-btype" className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="employee">Employee</SelectItem>
                      <SelectItem value="customer">Customer</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ar-bid">Borrower ID *</Label>
                  <Input
                    id="ar-bid"
                    placeholder="EMP-102 / CUST-44"
                    value={checkoutAssetForm.borrowerId}
                    onChange={(e) => setCheckoutAssetForm({ ...checkoutAssetForm, borrowerId: e.target.value })}
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ar-bname">Borrower Name *</Label>
                  <Input
                    id="ar-bname"
                    placeholder="Full name"
                    value={checkoutAssetForm.borrowerName}
                    onChange={(e) => setCheckoutAssetForm({ ...checkoutAssetForm, borrowerName: e.target.value })}
                    className="h-8 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1">
                  <Label htmlFor="ar-due">Due Date *</Label>
                  <Input
                    id="ar-due"
                    type="date"
                    value={checkoutAssetForm.dueDate}
                    onChange={(e) => setCheckoutAssetForm({ ...checkoutAssetForm, dueDate: e.target.value })}
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ar-rate">Daily Late / Rent Rate</Label>
                  <Input
                    id="ar-rate"
                    type="number"
                    min="0"
                    step="0.01"
                    value={checkoutAssetForm.dailyRate}
                    onChange={(e) => setCheckoutAssetForm({ ...checkoutAssetForm, dailyRate: e.target.value })}
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ar-deposit">Security Deposit</Label>
                  <Input
                    id="ar-deposit"
                    type="number"
                    min="0"
                    step="0.01"
                    value={checkoutAssetForm.depositAmount}
                    onChange={(e) => setCheckoutAssetForm({ ...checkoutAssetForm, depositAmount: e.target.value })}
                    className="h-8 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="ar-notes">Checkout Notes</Label>
                <Input
                  id="ar-notes"
                  placeholder="Condition notes, accessories included (charger, case)..."
                  value={checkoutAssetForm.notes}
                  onChange={(e) => setCheckoutAssetForm({ ...checkoutAssetForm, notes: e.target.value })}
                  className="h-8 text-xs"
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" size="sm" variant="outline" onClick={() => setIsCheckoutAssetModalOpen(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                variant="primary"
                disabled={
                  checkoutAssetMutation.isPending ||
                  !checkoutAssetForm.assetId.trim() ||
                  !checkoutAssetForm.assetName.trim() ||
                  !checkoutAssetForm.borrowerId.trim() ||
                  !checkoutAssetForm.borrowerName.trim() ||
                  !checkoutAssetForm.dueDate
                }
                onClick={() => checkoutAssetMutation.mutate()}
              >
                {checkoutAssetMutation.isPending ? "Checking Out..." : "Confirm Checkout"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* MODAL 8: RETURN INSPECTION & DEPOSIT SETTLEMENT */}
        <Dialog open={Boolean(returnTargetRental)} onOpenChange={(open) => !open && setReturnTargetRental(null)}>
          <DialogContent className="sm:max-w-lg overscroll-contain">
            <DialogHeader>
              <DialogTitle className="text-base flex items-center gap-2">
                <RotateCcw className="size-4 text-primary" /> Asset Return Inspection &amp; Settlement
              </DialogTitle>
              <DialogDescription className="text-xs">
                Inspect returned asset condition and settle overdue late fees against the held security deposit.
              </DialogDescription>
            </DialogHeader>

            {returnTargetRental && returnSettlementPreview && (
              <div className="space-y-3 py-1 text-xs">
                <div className="p-3 rounded-lg bg-muted/40 border space-y-1">
                  <div className="font-bold text-foreground">
                    {returnTargetRental.assetName}{" "}
                    <span className="font-mono text-primary font-normal">({returnTargetRental.assetId})</span>
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    Borrower: <strong className="text-foreground">{returnTargetRental.borrowerName}</strong> · Due:{" "}
                    <span className="font-mono">{new Date(returnTargetRental.dueDate).toISOString().slice(0, 10)}</span> ·
                    Rate: <span className="font-mono">{formatSystemAmount(returnTargetRental.dailyRate)}/day</span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="space-y-1">
                    <Label htmlFor="ret-date">Return Date</Label>
                    <Input
                      id="ret-date"
                      type="date"
                      value={returnAssetForm.returnedAt}
                      onChange={(e) => setReturnAssetForm({ ...returnAssetForm, returnedAt: e.target.value })}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="ret-cond">Inspection Condition *</Label>
                    <Select
                      value={returnAssetForm.condition}
                      onValueChange={(v) =>
                        setReturnAssetForm({ ...returnAssetForm, condition: v as "good" | "damaged" | "lost" })
                      }
                    >
                      <SelectTrigger id="ret-cond" className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="good">Good (No Damage)</SelectItem>
                        <SelectItem value="damaged">Damaged</SelectItem>
                        <SelectItem value="lost">Lost / Unrecoverable</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="ret-dmg">Damage / Loss Fee</Label>
                    <Input
                      id="ret-dmg"
                      type="number"
                      min="0"
                      step="0.01"
                      value={returnAssetForm.damageFee}
                      onChange={(e) => setReturnAssetForm({ ...returnAssetForm, damageFee: e.target.value })}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="ret-notes">Inspection Notes</Label>
                  <Input
                    id="ret-notes"
                    placeholder="Note scratches, missing cables, or sign-off confirmation..."
                    value={returnAssetForm.notes}
                    onChange={(e) => setReturnAssetForm({ ...returnAssetForm, notes: e.target.value })}
                    className="h-8 text-xs"
                  />
                </div>

                {/* Live Overdue Late-Fee & Net Deposit Settlement Breakdown */}
                <div className="p-3.5 rounded-xl border border-border/80 bg-muted/30 space-y-1.5 font-mono text-[11px]">
                  <div className="font-sans font-bold text-xs text-foreground pb-1 border-b border-border/60">
                    Estimated Settlement Preview
                  </div>
                  <div className="flex justify-between">
                    <span className="font-sans text-muted-foreground">
                      Overdue Late Fee ({returnSettlementPreview.overdueDays} day(s) &times;{" "}
                      {formatSystemAmount(returnTargetRental.dailyRate)})
                    </span>
                    <span className={returnSettlementPreview.lateFee > 0 ? "text-rose-600 font-bold" : ""}>
                      {formatSystemAmount(returnSettlementPreview.lateFee)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-sans text-muted-foreground">Damage / Loss Fee</span>
                    <span className={returnSettlementPreview.damageFee > 0 ? "text-rose-600 font-bold" : ""}>
                      {formatSystemAmount(returnSettlementPreview.damageFee)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-sans text-muted-foreground">Total Charges</span>
                    <span className="font-bold">{formatSystemAmount(returnSettlementPreview.totalCharges)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-sans text-muted-foreground">Security Deposit Held</span>
                    <span>{formatSystemAmount(returnSettlementPreview.depositHeld)}</span>
                  </div>
                  <div className="pt-2 mt-1 border-t border-border/60 flex justify-between text-xs font-black">
                    {returnSettlementPreview.balanceDue > 0 ? (
                      <>
                        <span className="font-sans text-rose-600">Net Balance Due from Borrower</span>
                        <span className="text-rose-600">
                          {formatSystemAmount(returnSettlementPreview.balanceDue)}
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="font-sans text-emerald-600">Net Deposit Refund to Borrower</span>
                        <span className="text-emerald-600">
                          {formatSystemAmount(returnSettlementPreview.depositRefund)}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            )}

            <DialogFooter>
              <Button type="button" size="sm" variant="outline" onClick={() => setReturnTargetRental(null)}>
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                variant="success"
                disabled={returnAssetMutation.isPending}
                onClick={() => returnAssetMutation.mutate()}
              >
                {returnAssetMutation.isPending ? "Settling Return..." : "Complete Return & Settle"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </PlanGuard>
  );
}
export default function AccountingAppSuiteGuarded() {
  const { can, loading } = usePermissions();
  if (!loading && !can("finance.accounts.view")) {
    return <AccessDenied moduleName="Accounting & General Ledger" requiredPermission="finance.accounts.view" />;
  }
  return <AccountingAppSuite />;
}
