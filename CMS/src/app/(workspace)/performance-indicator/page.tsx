'use client';
import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAddon } from "@/hooks/use-addon";
import { useCurrentProfile } from "@/lib/session";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Progress } from "@/components/ui/progress";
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
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { toast } from "sonner";
import {
  Sliders,
  Plus,
  Search,
  Download,
  Edit2,
  Trash2,
  Eye,
  CheckCircle2,
  Building2,
  Briefcase,
  ShieldCheck,
  Zap,
  Target,
  Award,
  Sparkles,
  Trophy,
  Medal,
  Crown,
  Coins,
  ArrowRightLeft,
  Send,
  Settings2,
  History,
  TrendingUp,
  Info,
  AlertTriangle,
} from "lucide-react";

const COMPETENCY_LEVELS = ["None", "Beginner", "Intermediate", "Advanced", "Expert"];

const TECHNICAL_COMPETENCIES = [
  { key: "customerExperience", label: "Customer Experience" },
  { key: "marketing", label: "Marketing" },
  { key: "management", label: "Management" },
  { key: "administration", label: "Administration" },
  { key: "presentationSkills", label: "Presentation Skills" },
  { key: "qualityOfWork", label: "Quality of Work" },
  { key: "efficiency", label: "Efficiency" },
];

const ORGANIZATIONAL_COMPETENCIES = [
  { key: "integrity", label: "Integrity" },
  { key: "professionalism", label: "Professionalism" },
  { key: "teamWork", label: "Team Work" },
  { key: "criticalThinking", label: "Critical Thinking" },
  { key: "conflictManagement", label: "Conflict Management" },
  { key: "attendance", label: "Attendance" },
  { key: "abilityToMeetDeadline", label: "Ability To Meet Deadline" },
];

const RECOGNITION_CATEGORIES = [
  "Collaboration",
  "Delivery Excellence",
  "Innovation",
  "Mentorship",
  "Customer Impact",
  "Leadership",
];

type GamificationTier = "Bronze" | "Silver" | "Gold" | "Platinum" | "Apex";

interface GamificationLevelThresholds {
  Bronze: number;
  Silver: number;
  Gold: number;
  Platinum: number;
  Apex: number;
}

interface GamificationBudgetConfig {
  tenantId: string;
  monthlyTeamPointBudget: number;
  xpConversionRate: number;
  maxPointsPerAward: number;
  levelThresholds: GamificationLevelThresholds;
  updatedAt: string | null;
}

interface GamificationWallet {
  employeeId: string;
  employee: {
    id: string;
    fullName: string;
    departmentName: string | null;
    designationName: string | null;
    avatarUrl: string | null;
  } | null;
  teamPointsBalance: number;
  xpTotal: number;
  level: GamificationTier;
  levelNumber: number;
  nextLevel: GamificationTier | null;
  xpForCurrentLevel: number;
  xpForNextLevel: number | null;
  xpToNextLevel: number;
  levelProgressPercent: number;
  lifetimePointsReceived: number;
  lifetimePointsAwarded: number;
  lifetimePointsConverted: number;
  monthlyBudget: {
    monthKey: string;
    limit: number;
    spent: number;
    remaining: number;
    maxPointsPerAward: number;
  };
  xpConversionRate: number;
}

interface LeaderboardEntry {
  rank: number;
  employeeId: string;
  employeeName: string;
  email: string | null;
  employeeCode: string | null;
  departmentId: string | null;
  departmentName: string | null;
  designationName: string | null;
  avatarUrl: string | null;
  xpTotal: number;
  teamPointsBalance: number;
  lifetimePointsReceived: number;
  lifetimePointsAwarded: number;
  awardsReceivedCount: number;
  level: GamificationTier;
  levelNumber: number;
  nextLevel: GamificationTier | null;
  xpToNextLevel: number;
  levelProgressPercent: number;
}

interface GamificationTransaction {
  id: string;
  type: "AWARD_POINTS" | "CONVERT_XP";
  monthKey: string;
  fromEmployeeId: string | null;
  fromEmployeeName?: string | null;
  toEmployeeId: string;
  toEmployeeName?: string;
  points: number;
  xpDelta: number;
  conversionRateApplied: number | null;
  category: string;
  reason: string;
  createdAt: string;
}

interface LeaderboardPayload {
  period: string;
  departmentId: string | null;
  config: GamificationBudgetConfig;
  summary: {
    totalParticipants: number;
    totalXpAwarded: number;
    totalPointsCirculating: number;
    totalPointsAwarded: number;
    totalAwardsCount: number;
    totalConversionsCount: number;
    topPerformer: LeaderboardEntry | null;
  };
  entries: LeaderboardEntry[];
  recentTransactions: GamificationTransaction[];
}

const DEFAULT_THRESHOLDS: GamificationLevelThresholds = {
  Bronze: 0,
  Silver: 500,
  Gold: 1500,
  Platinum: 3500,
  Apex: 7500,
};

function getTierBadgeVariant(tier: GamificationTier): "purple" | "info" | "warning" | "secondary" | "outline" {
  switch (tier) {
    case "Apex":
      return "purple";
    case "Platinum":
      return "info";
    case "Gold":
      return "warning";
    case "Silver":
      return "secondary";
    default:
      return "outline";
  }
}

function TierIcon({ tier, className = "h-3.5 w-3.5" }: { tier: GamificationTier; className?: string }) {
  switch (tier) {
    case "Apex":
      return <Crown className={className} />;
    case "Platinum":
      return <Sparkles className={className} />;
    case "Gold":
      return <Trophy className={className} />;
    case "Silver":
      return <Medal className={className} />;
    default:
      return <Award className={className} />;
  }
}

function projectTier(xp: number, thresholds: GamificationLevelThresholds): GamificationTier {
  if (xp >= thresholds.Apex) return "Apex";
  if (xp >= thresholds.Platinum) return "Platinum";
  if (xp >= thresholds.Gold) return "Gold";
  if (xp >= thresholds.Silver) return "Silver";
  return "Bronze";
}

function getInitials(name: string): string {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "EM";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const ADMIN_ROLE_KEYS = new Set([
  "superadmin",
  "admin",
  "tenantadmin",
  "workspaceadmin",
  "organizationadmin",
  "companyadmin",
  "owner",
  "hradmin",
  "hrmanager",
]);

function PerformanceIndicatorPage() {
  const queryClient = useQueryClient();
  const { data: profile } = useCurrentProfile();
  const { isEntitled, startTrial, isStartingTrial, subscribe, isSubscribing } =
    useAddon("okr-performance");

  const [activeTab, setActiveTab] = useState<"indicators" | "gamification">("indicators");

  // KPI Indicators state
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDepartment, setSelectedDepartment] = useState("all");
  const [selectedStatus, setSelectedStatus] = useState("all");

  // KPI Indicators modals state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isPassportModalOpen, setIsPassportModalOpen] = useState(false);
  const [selectedIndicator, setSelectedIndicator] = useState<any>(null);

  // Gamification filters & modals state
  const [lbSearch, setLbSearch] = useState("");
  const [lbDepartment, setLbDepartment] = useState("all");
  const [lbPeriod, setLbPeriod] = useState("all");
  const [lbTierFilter, setLbTierFilter] = useState("all");

  const [isAwardDialogOpen, setIsAwardDialogOpen] = useState(false);
  const [awardForm, setAwardForm] = useState({
    toEmployeeId: "",
    points: "25",
    category: "Collaboration",
    reason: "",
  });

  const [isConvertDialogOpen, setIsConvertDialogOpen] = useState(false);
  const [convertForm, setConvertForm] = useState({
    employeeId: "",
    points: "10",
  });

  const [isBudgetDialogOpen, setIsBudgetDialogOpen] = useState(false);
  const [budgetForm, setBudgetForm] = useState({
    monthlyTeamPointBudget: "500",
    xpConversionRate: "10",
    maxPointsPerAward: "100",
    silverThreshold: "500",
    goldThreshold: "1500",
    platinumThreshold: "3500",
    apexThreshold: "7500",
  });

  const isTenantAdmin = useMemo(() => {
    const roles = [...(profile?.roles || [])];
    if (profile?.workspaceRole?.name) roles.push(profile.workspaceRole.name);
    return roles.some((r) =>
      ADMIN_ROLE_KEYS.has(String(r).toLowerCase().replace(/[-_\s]/g, ""))
    );
  }, [profile]);

  // KPI Indicator form state
  const initialForm = {
    designationName: "",
    departmentName: "",
    approvedById: "",
    status: "active",
    customerExperience: "Intermediate",
    marketing: "Intermediate",
    management: "Intermediate",
    administration: "Intermediate",
    presentationSkills: "Intermediate",
    qualityOfWork: "Intermediate",
    efficiency: "Intermediate",
    integrity: "Intermediate",
    professionalism: "Intermediate",
    teamWork: "Intermediate",
    criticalThinking: "Intermediate",
    conflictManagement: "Intermediate",
    attendance: "Intermediate",
    abilityToMeetDeadline: "Intermediate",
  };
  const [formData, setFormData] = useState(initialForm);

  // KPI Queries (preserved)
  const { data: indicatorsData, isLoading } = useQuery({
    queryKey: ["performance-indicators", selectedDepartment, selectedStatus, searchQuery],
    queryFn: async () => {
      try {
        const params = new URLSearchParams();
        if (selectedDepartment && selectedDepartment !== "all") params.append("department", selectedDepartment);
        if (selectedStatus && selectedStatus !== "all") params.append("status", selectedStatus);
        if (searchQuery.trim()) params.append("search", searchQuery.trim());
        const res = await api.get(`/addons/okr/indicators?${params.toString()}`);
        const unwrapped = res?.data || res || {};
        return unwrapped?.indicators || res?.indicators || (Array.isArray(unwrapped) ? unwrapped : []);
      } catch (err: any) {
        toast.error("Failed to load performance indicators: " + (err?.message || "Unexpected error"));
        return [];
      }
    },
    enabled: isEntitled,
  });

  const { data: employeesData } = useQuery({
    queryKey: ["employees-lookup"],
    queryFn: async () => {
      try {
        const res = await api.get("/employees");
        const unwrapped = res?.data || res || {};
        if (Array.isArray(unwrapped)) return unwrapped;
        return unwrapped?.employees || res?.employees || [];
      } catch {
        return [];
      }
    },
    enabled: isEntitled,
  });

  const { data: departmentsData } = useQuery({
    queryKey: ["departments-lookup"],
    queryFn: async () => {
      try {
        const res = await api.get("/employees/departments");
        const unwrapped = res?.data || res || {};
        if (Array.isArray(unwrapped)) return unwrapped;
        return unwrapped?.departments || res?.departments || [];
      } catch {
        return [];
      }
    },
    enabled: isEntitled,
  });

  // Gamification Queries (exact live mount: /api/hr/performance/gamification/*)
  const {
    data: leaderboardData,
    isLoading: isLeaderboardLoading,
  } = useQuery<LeaderboardPayload>({
    queryKey: ["gamification-leaderboard", lbDepartment, lbPeriod],
    queryFn: async () => {
      const params: Record<string, string> = { period: lbPeriod, limit: "100" };
      if (lbDepartment && lbDepartment !== "all") {
        params.departmentId = lbDepartment;
      }
      const res = await api.get("/hr/performance/gamification/leaderboard", { params });
      return (res?.data || res || {}) as LeaderboardPayload;
    },
    enabled: isEntitled,
  });

  const {
    data: walletData,
    isLoading: isWalletLoading,
  } = useQuery<GamificationWallet>({
    queryKey: ["gamification-wallet-me"],
    queryFn: async () => {
      const res = await api.get("/hr/performance/gamification/wallet/me");
      return (res?.data || res || {}) as GamificationWallet;
    },
    enabled: isEntitled,
  });

  const { data: budgetConfigData } = useQuery<GamificationBudgetConfig>({
    queryKey: ["gamification-budget"],
    queryFn: async () => {
      const res = await api.get("/hr/performance/gamification/budget");
      return (res?.data || res || {}) as GamificationBudgetConfig;
    },
    enabled: isEntitled,
  });

  // KPI Mutations (preserved)
  const createMutation = useMutation({
    mutationFn: async (payload: typeof initialForm) => {
      return await api.post("/addons/okr/indicators", payload);
    },
    onSuccess: () => {
      toast.success("Performance Indicator established successfully.");
      setIsAddModalOpen(false);
      setFormData(initialForm);
      queryClient.invalidateQueries({ queryKey: ["performance-indicators"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to create indicator.");
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, payload }: { id: string; payload: typeof initialForm }) => {
      return await api.put(`/addons/okr/indicators/${id}`, payload);
    },
    onSuccess: () => {
      toast.success("Performance Indicator updated successfully.");
      setIsEditModalOpen(false);
      setSelectedIndicator(null);
      queryClient.invalidateQueries({ queryKey: ["performance-indicators"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to update indicator.");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      return await api.delete(`/addons/okr/indicators/${id}`);
    },
    onSuccess: () => {
      toast.success("Indicator removed successfully.");
      queryClient.invalidateQueries({ queryKey: ["performance-indicators"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to delete indicator.");
    },
  });

  // Gamification Mutations
  const awardPointsMutation = useMutation({
    mutationFn: async (payload: {
      toEmployeeId: string;
      points: number;
      category: string;
      reason: string;
    }) => {
      const res = await api.post("/hr/performance/gamification/award-points", payload);
      return res?.data || res || {};
    },
    onSuccess: (data: any) => {
      const awarded = data?.transaction?.points ?? awardForm.points;
      toast.success(`Awarded ${awarded} Team Points successfully.`);
      setIsAwardDialogOpen(false);
      setAwardForm({ toEmployeeId: "", points: "25", category: "Collaboration", reason: "" });
      queryClient.invalidateQueries({ queryKey: ["gamification-leaderboard"] });
      queryClient.invalidateQueries({ queryKey: ["gamification-wallet-me"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to award Team Points.");
    },
  });

  const convertXpMutation = useMutation({
    mutationFn: async (payload: { employeeId?: string; points: number }) => {
      const res = await api.post("/hr/performance/gamification/convert-xp", payload);
      return res?.data || res || {};
    },
    onSuccess: (data: any) => {
      const xpGained = data?.xpGained ?? 0;
      const tier = data?.wallet?.level;
      toast.success(
        `Converted Team Points into +${xpGained.toLocaleString()} XP${tier ? ` (${tier} Tier)` : ""}.`
      );
      setIsConvertDialogOpen(false);
      setConvertForm({ employeeId: "", points: "10" });
      queryClient.invalidateQueries({ queryKey: ["gamification-leaderboard"] });
      queryClient.invalidateQueries({ queryKey: ["gamification-wallet-me"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to convert Team Points to XP.");
    },
  });

  const updateBudgetMutation = useMutation({
    mutationFn: async (payload: {
      monthlyTeamPointBudget: number;
      xpConversionRate: number;
      maxPointsPerAward: number;
      levelThresholds: GamificationLevelThresholds;
    }) => {
      const res = await api.put("/hr/performance/gamification/budget", payload);
      return res?.data || res || {};
    },
    onSuccess: () => {
      toast.success("Gamification budget policy updated prospectively.");
      setIsBudgetDialogOpen(false);
      queryClient.invalidateQueries({ queryKey: ["gamification-budget"] });
      queryClient.invalidateQueries({ queryKey: ["gamification-leaderboard"] });
      queryClient.invalidateQueries({ queryKey: ["gamification-wallet-me"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to update gamification budget settings.");
    },
  });

  const indicatorsList: any[] = Array.isArray(indicatorsData) ? indicatorsData : [];
  const employeesList: any[] = Array.isArray(employeesData) ? employeesData : [];
  const departmentsList: any[] = Array.isArray(departmentsData) ? departmentsData : [];

  // KPI Metrics
  const totalIndicators = indicatorsList.length;
  const activeIndicators = indicatorsList.filter((i) => i.status === "active").length;
  const departmentsCovered = new Set(indicatorsList.map((i) => i.departmentName).filter(Boolean)).size;
  const approvedCount = indicatorsList.filter((i) => i.approvedBy).length;

  // Gamification Derived State
  const budgetConfig: GamificationBudgetConfig = budgetConfigData ||
    leaderboardData?.config || {
      tenantId: "",
      monthlyTeamPointBudget: 500,
      xpConversionRate: 10,
      maxPointsPerAward: 100,
      levelThresholds: DEFAULT_THRESHOLDS,
      updatedAt: null,
    };

  const myEmployeeId = walletData?.employeeId || "";
  const myTeamPoints = Number(walletData?.teamPointsBalance || 0);
  const myXpTotal = Number(walletData?.xpTotal || 0);
  const myTier: GamificationTier = walletData?.level || "Bronze";
  const myRemainingBudget = Number(
    walletData?.monthlyBudget?.remaining ?? budgetConfig.monthlyTeamPointBudget
  );
  const myBudgetLimit = Number(
    walletData?.monthlyBudget?.limit ?? budgetConfig.monthlyTeamPointBudget
  );
  const myBudgetSpent = Number(walletData?.monthlyBudget?.spent ?? 0);
  const maxPointsPerAward = Number(budgetConfig.maxPointsPerAward || 100);
  const conversionRate = Number(budgetConfig.xpConversionRate || 10);

  const leaderboardEntries: LeaderboardEntry[] = Array.isArray(leaderboardData?.entries)
    ? leaderboardData.entries
    : [];
  const recentTransactions: GamificationTransaction[] = Array.isArray(leaderboardData?.recentTransactions)
    ? leaderboardData.recentTransactions
    : [];

  const filteredLeaderboard = useMemo(() => {
    const q = lbSearch.trim().toLowerCase();
    return leaderboardEntries.filter((entry) => {
      if (lbTierFilter !== "all" && entry.level !== lbTierFilter) return false;
      if (!q) return true;
      return (
        entry.employeeName.toLowerCase().includes(q) ||
        String(entry.employeeCode || "").toLowerCase().includes(q) ||
        String(entry.departmentName || "").toLowerCase().includes(q) ||
        String(entry.designationName || "").toLowerCase().includes(q)
      );
    });
  }, [leaderboardEntries, lbSearch, lbTierFilter]);

  const awardableRecipients = useMemo(() => {
    const map = new Map<
      string,
      { id: string; name: string; subtitle: string }
    >();
    for (const emp of employeesList) {
      if (!emp?.id || emp.id === myEmployeeId) continue;
      const fullName = `${emp.firstName || ""} ${emp.lastName || ""}`.trim() || emp.email || emp.id;
      map.set(emp.id, {
        id: emp.id,
        name: fullName,
        subtitle: emp.position || emp.designation?.name || emp.department?.name || "Team Member",
      });
    }
    for (const entry of leaderboardEntries) {
      if (!entry.employeeId || entry.employeeId === myEmployeeId || map.has(entry.employeeId)) continue;
      map.set(entry.employeeId, {
        id: entry.employeeId,
        name: entry.employeeName,
        subtitle: entry.designationName || entry.departmentName || "Team Member",
      });
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [employeesList, leaderboardEntries, myEmployeeId]);

  const convertTargetEntry = useMemo(() => {
    const targetId = convertForm.employeeId || myEmployeeId;
    const found = leaderboardEntries.find((e) => e.employeeId === targetId);
    if (found) {
      return {
        employeeId: found.employeeId,
        name: found.employeeName,
        teamPointsBalance: found.teamPointsBalance,
        xpTotal: found.xpTotal,
        level: found.level,
      };
    }
    return {
      employeeId: myEmployeeId,
      name: walletData?.employee?.fullName || profile?.full_name || "My Wallet",
      teamPointsBalance: myTeamPoints,
      xpTotal: myXpTotal,
      level: myTier,
    };
  }, [convertForm.employeeId, myEmployeeId, leaderboardEntries, walletData, profile, myTeamPoints, myXpTotal, myTier]);

  const parsedConvertPoints = Math.max(0, Math.floor(Number(convertForm.points) || 0));
  const previewXpGain = Math.round(parsedConvertPoints * conversionRate);
  const previewNewXpTotal = convertTargetEntry.xpTotal + previewXpGain;
  const previewProjectedTier = projectTier(
    previewNewXpTotal,
    budgetConfig.levelThresholds || DEFAULT_THRESHOLDS
  );

  // Handlers
  const handleOpenEdit = (indicator: any) => {
    setSelectedIndicator(indicator);
    setFormData({
      designationName: indicator.designationName || "",
      departmentName: indicator.departmentName || "",
      approvedById: indicator.approvedBy?.id || "",
      status: indicator.status || "active",
      customerExperience: indicator.technical?.customerExperience || "Intermediate",
      marketing: indicator.technical?.marketing || "Intermediate",
      management: indicator.technical?.management || "Intermediate",
      administration: indicator.technical?.administration || "Intermediate",
      presentationSkills: indicator.technical?.presentationSkills || "Intermediate",
      qualityOfWork: indicator.technical?.qualityOfWork || "Intermediate",
      efficiency: indicator.technical?.efficiency || "Intermediate",
      integrity: indicator.organizational?.integrity || "Intermediate",
      professionalism: indicator.organizational?.professionalism || "Intermediate",
      teamWork: indicator.organizational?.teamWork || "Intermediate",
      criticalThinking: indicator.organizational?.criticalThinking || "Intermediate",
      conflictManagement: indicator.organizational?.conflictManagement || "Intermediate",
      attendance: indicator.organizational?.attendance || "Intermediate",
      abilityToMeetDeadline: indicator.organizational?.abilityToMeetDeadline || "Intermediate",
    });
    setIsEditModalOpen(true);
  };

  const handleOpenPassport = (indicator: any) => {
    setSelectedIndicator(indicator);
    setIsPassportModalOpen(true);
  };

  const handleOpenAwardDialog = (recipientId = "") => {
    const defaultPts = Math.min(25, maxPointsPerAward, Math.max(1, myRemainingBudget));
    setAwardForm({
      toEmployeeId: recipientId,
      points: String(defaultPts > 0 ? defaultPts : 10),
      category: "Collaboration",
      reason: "",
    });
    setIsAwardDialogOpen(true);
  };

  const handleOpenConvertDialog = (employeeId?: string, availablePoints?: number) => {
    const targetId = employeeId || myEmployeeId;
    const avail = availablePoints !== undefined ? availablePoints : myTeamPoints;
    setConvertForm({
      employeeId: targetId,
      points: String(avail > 0 ? Math.min(avail, Math.max(1, avail)) : 0),
    });
    setIsConvertDialogOpen(true);
  };

  const handleOpenBudgetDialog = () => {
    const th = budgetConfig.levelThresholds || DEFAULT_THRESHOLDS;
    setBudgetForm({
      monthlyTeamPointBudget: String(budgetConfig.monthlyTeamPointBudget),
      xpConversionRate: String(budgetConfig.xpConversionRate),
      maxPointsPerAward: String(budgetConfig.maxPointsPerAward),
      silverThreshold: String(th.Silver),
      goldThreshold: String(th.Gold),
      platinumThreshold: String(th.Platinum),
      apexThreshold: String(th.Apex),
    });
    setIsBudgetDialogOpen(true);
  };

  const handleExportCSV = () => {
    if (!indicatorsList.length) {
      toast.error("No indicators to export.");
      return;
    }
    const headers = ["Designation", "Department", "Approved By", "Status", "Created Date"];
    const rows = indicatorsList.map((i) => [
      `"${i.designationName || ""}"`,
      `"${i.departmentName || ""}"`,
      `"${i.approvedBy ? `${i.approvedBy.firstName} ${i.approvedBy.lastName}` : "Pending"}"`,
      `"${i.status}"`,
      `"${new Date(i.createdAt).toLocaleDateString()}"`,
    ]);
    const csvContent =
      "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `performance_indicators_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("Exported performance indicators to CSV.");
  };

  if (!isEntitled) {
    return (
      <div className="p-4 lg:p-6 space-y-6 max-w-7xl mx-auto animate-in fade-in duration-300">
        <PageHeader
          title="Performance Indicators"
          description="Standardized Role Competency KPIs, Team Points & XP Gamification Benchmarks"
          icon={Sliders}
        />

        <Card className="border border-amber-500/30 bg-amber-500/5 rounded-xl shadow-xs">
          <CardContent className="p-8 text-center space-y-4">
            <Target className="h-12 w-12 mx-auto text-amber-500" />
            <h2 className="text-lg font-bold">OKR & Performance Add-On Required</h2>
            <p className="text-muted-foreground max-w-lg mx-auto text-sm">
              Define comprehensive technical and organizational competency indicators and activate Team Points, XP conversion budgets, and department leaderboards across your workspace.
            </p>
            <div className="flex justify-center gap-3 pt-2">
              <Button variant="warning" onClick={() => startTrial()} disabled={isStartingTrial}>
                Start 14-Day Free Trial
              </Button>
              <Button variant="outline" onClick={() => subscribe("pro_annual")} disabled={isSubscribing}>
                Subscribe to Module
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="p-4 lg:p-6 space-y-6 max-w-7xl mx-auto animate-in fade-in duration-200">
      <PageHeader
        title="Performance Indicator"
        description="Manage role competency KPI benchmarks alongside dual-currency Team Points, XP conversion budgets, and live department leaderboards."
        icon={Sliders}
        breadcrumbs={[
          { label: "Performance", href: "/okr" },
          { label: "Performance Indicator" },
        ]}
        actions={
          activeTab === "indicators" ? (
            <>
              <Button variant="outline" size="sm" onClick={handleExportCSV}>
                <Download className="h-4 w-4" />
                Export CSV
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setFormData(initialForm);
                  setIsAddModalOpen(true);
                }}
              >
                <Plus className="h-4 w-4" />
                Add Indicator
              </Button>
            </>
          ) : (
            <>
              {isTenantAdmin && (
                <Button variant="outline" size="sm" onClick={handleOpenBudgetDialog}>
                  <Settings2 className="h-4 w-4" />
                  Budget Policy
                </Button>
              )}
              <Button
                variant="soft"
                size="sm"
                onClick={() => handleOpenConvertDialog(myEmployeeId, myTeamPoints)}
              >
                <ArrowRightLeft className="h-4 w-4" />
                Convert Points to XP
              </Button>
              <Button variant="primary" size="sm" onClick={() => handleOpenAwardDialog()}>
                <Send className="h-4 w-4" />
                Award Team Points
              </Button>
            </>
          )
        }
      />

      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as "indicators" | "gamification")}
        className="space-y-6"
      >
        <div className="overflow-x-auto pb-1">
          <TabsList
            aria-label="Performance Indicator Workspace Views"
            className="inline-flex flex-nowrap w-auto"
          >
            <TabsTrigger
              value="indicators"
              className="gap-2 border-b-2 border-transparent data-[state=active]:border-primary"
            >
              <Sliders className="h-4 w-4 shrink-0" />
              <span>KPI Indicators</span>
              <Badge variant="soft" className="ml-1 px-1.5 py-0 text-[10px]">
                {totalIndicators}
              </Badge>
            </TabsTrigger>
            <TabsTrigger
              value="gamification"
              className="gap-2 border-b-2 border-transparent data-[state=active]:border-primary"
            >
              <Trophy className="h-4 w-4 shrink-0" />
              <span>Team Points & XP Leaderboard</span>
              <Badge variant="warning" className="ml-1 px-1.5 py-0 text-[10px]">
                {myXpTotal.toLocaleString()} XP
              </Badge>
            </TabsTrigger>
          </TabsList>
        </div>

        {/* ================================================================= */}
        {/* TAB 1: KPI INDICATORS (PRESERVED CRUD)                            */}
        {/* ================================================================= */}
        <TabsContent value="indicators" className="space-y-6 mt-0">
          {/* KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Total Indicators"
              value={totalIndicators}
              description="Configured roles"
              icon={Sliders}
              variant="primary"
            />
            <StatCard
              title="Active Roles"
              value={activeIndicators}
              description="Enforced in appraisals"
              icon={CheckCircle2}
              variant="success"
            />
            <StatCard
              title="Departments Covered"
              value={departmentsCovered}
              description="Organizational units"
              icon={Building2}
              variant="info"
            />
            <StatCard
              title="Executive Approvals"
              value={approvedCount}
              description="HOD certified"
              icon={ShieldCheck}
              variant="purple"
            />
          </div>

          {/* Filter Toolbar */}
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardContent className="p-4 flex flex-col md:flex-row items-center justify-between gap-4">
              <div className="relative w-full md:w-80">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search designation, department..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 h-9 text-xs"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
                <Select value={selectedDepartment} onValueChange={setSelectedDepartment}>
                  <SelectTrigger className="w-[180px] h-9 text-xs">
                    <SelectValue placeholder="Department" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Departments</SelectItem>
                    {departmentsList.map((d: any) => (
                      <SelectItem key={d.id} value={d.name}>
                        {d.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select value={selectedStatus} onValueChange={setSelectedStatus}>
                  <SelectTrigger className="w-[130px] h-9 text-xs">
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Status</SelectItem>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="inactive">Inactive</SelectItem>
                  </SelectContent>
                </Select>

                {(searchQuery || selectedDepartment !== "all" || selectedStatus !== "all") && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setSearchQuery("");
                      setSelectedDepartment("all");
                      setSelectedStatus("all");
                    }}
                    className="text-xs h-9 text-muted-foreground hover:text-foreground"
                  >
                    Reset
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Data Table */}
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
            <CardContent className="p-0">
              <div
                tabIndex={0}
                role="region"
                aria-label="Role Competency Performance Indicators"
                className="overflow-x-auto"
              >
                <Table>
                  <TableHeader className="bg-muted/50 sticky top-0 z-10">
                    <TableRow>
                      <TableHead scope="col" className="text-[11px] uppercase tracking-wider text-muted-foreground p-3">
                        Designation
                      </TableHead>
                      <TableHead scope="col" className="text-[11px] uppercase tracking-wider text-muted-foreground p-3">
                        Department
                      </TableHead>
                      <TableHead scope="col" className="text-[11px] uppercase tracking-wider text-muted-foreground p-3">
                        Approved By
                      </TableHead>
                      <TableHead scope="col" className="text-[11px] uppercase tracking-wider text-muted-foreground p-3">
                        Created Date
                      </TableHead>
                      <TableHead scope="col" className="text-[11px] uppercase tracking-wider text-muted-foreground p-3">
                        Status
                      </TableHead>
                      <TableHead scope="col" className="text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">
                        Action
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {isLoading ? (
                      <TableRow>
                        <TableCell colSpan={6} className="h-32 text-center text-xs text-muted-foreground">
                          Loading indicators...
                        </TableCell>
                      </TableRow>
                    ) : indicatorsList.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={6} className="h-32 text-center text-xs text-muted-foreground">
                          No performance indicators found matching your filters.
                        </TableCell>
                      </TableRow>
                    ) : (
                      indicatorsList.map((ind) => (
                        <TableRow key={ind.id} className="hover:bg-muted/40 transition-colors">
                          <TableCell className="font-medium text-xs">
                            <div className="flex items-center gap-2">
                              <div className="h-8 w-8 rounded-md bg-primary/10 text-primary flex items-center justify-center font-bold text-xs shrink-0">
                                <Briefcase className="h-4 w-4" />
                              </div>
                              <div>
                                <div className="font-semibold text-foreground">{ind.designationName}</div>
                                <div className="text-[11px] text-muted-foreground">7 Tech & 7 Org Competencies</div>
                              </div>
                            </div>
                          </TableCell>

                          <TableCell className="text-xs">
                            <Badge variant="outline" className="text-[11px] font-normal border-border/80">
                              {ind.departmentName}
                            </Badge>
                          </TableCell>

                          <TableCell className="text-xs">
                            {ind.approvedBy ? (
                              <div className="flex items-center gap-2">
                                <Avatar className="h-7 w-7">
                                  <AvatarImage src={ind.approvedBy.avatar} />
                                  <AvatarFallback className="text-[10px] bg-muted">
                                    {ind.approvedBy.firstName?.[0]}
                                    {ind.approvedBy.lastName?.[0]}
                                  </AvatarFallback>
                                </Avatar>
                                <div>
                                  <div className="font-medium">
                                    {ind.approvedBy.firstName} {ind.approvedBy.lastName}
                                  </div>
                                  <div className="text-[10px] text-muted-foreground">
                                    {ind.approvedBy.position || "Head of Department"}
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <span className="text-muted-foreground italic text-[11px]">Pending Review</span>
                            )}
                          </TableCell>

                          <TableCell className="text-xs text-muted-foreground">
                            {new Date(ind.createdAt).toLocaleDateString("en-GB", {
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                            })}
                          </TableCell>

                          <TableCell className="text-xs">
                            <Badge variant={ind.status === "active" ? "success" : "secondary"} className="text-[10px]">
                              {ind.status === "active" ? "Active" : "Inactive"}
                            </Badge>
                          </TableCell>

                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-muted-foreground hover:text-foreground"
                                onClick={() => handleOpenPassport(ind)}
                                title="View Competencies"
                                aria-label={`View competencies for ${ind.designationName}`}
                              >
                                <Eye className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-muted-foreground hover:text-foreground"
                                onClick={() => handleOpenEdit(ind)}
                                title="Edit Indicator"
                                aria-label={`Edit ${ind.designationName}`}
                              >
                                <Edit2 className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-muted-foreground hover:text-destructive"
                                onClick={() => {
                                  if (confirm(`Remove performance indicator for ${ind.designationName}?`)) {
                                    deleteMutation.mutate(ind.id);
                                  }
                                }}
                                title="Delete Indicator"
                                aria-label={`Delete ${ind.designationName}`}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ================================================================= */}
        {/* TAB 2: TEAM POINTS, XP BUDGETS & LEADERBOARD                      */}
        {/* ================================================================= */}
        <TabsContent value="gamification" className="space-y-6 mt-0">
          {/* Gamification KPI Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="My Team Points"
              value={`${myTeamPoints.toLocaleString()} pts`}
              description={`Convertible at 1 pt = ${conversionRate} XP`}
              icon={Coins}
              variant="warning"
              isLoading={isWalletLoading}
            />
            <StatCard
              title="My XP & Tier"
              value={`${myXpTotal.toLocaleString()} XP`}
              description={
                walletData?.nextLevel
                  ? `${walletData.xpToNextLevel.toLocaleString()} XP to ${walletData.nextLevel}`
                  : "Maximum Apex Tier Achieved"
              }
              badge={
                <Badge variant={getTierBadgeVariant(myTier)} className="gap-1 text-[10px]">
                  <TierIcon tier={myTier} className="h-3 w-3" />
                  {myTier}
                </Badge>
              }
              icon={Trophy}
              variant="purple"
              isLoading={isWalletLoading}
            />
            <StatCard
              title="Monthly Award Budget"
              value={`${myRemainingBudget.toLocaleString()} / ${myBudgetLimit.toLocaleString()}`}
              description={`Max ${maxPointsPerAward} pts per award (${walletData?.monthlyBudget?.monthKey || "Current Month"})`}
              icon={Send}
              variant={myRemainingBudget > 0 ? "info" : "rose"}
              isLoading={isWalletLoading}
            />
            <StatCard
              title="Workspace Total XP"
              value={`${Number(leaderboardData?.summary?.totalXpAwarded || 0).toLocaleString()} XP`}
              description={`${leaderboardData?.summary?.totalParticipants || 0} ranked members · ${leaderboardData?.summary?.totalAwardsCount || 0} awards`}
              icon={TrendingUp}
              variant="success"
              isLoading={isLeaderboardLoading}
            />
          </div>

          {/* Personal Progression & Conversion Banner */}
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardContent className="p-4 lg:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-2 flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge variant={getTierBadgeVariant(myTier)} className="gap-1.5 px-2.5 py-1">
                    <TierIcon tier={myTier} className="h-3.5 w-3.5" />
                    <span>
                      Level {walletData?.levelNumber || 1}: {myTier}
                    </span>
                  </Badge>
                  <span className="text-xs text-muted-foreground">
                    {walletData?.nextLevel
                      ? `${walletData.levelProgressPercent || 0}% toward ${walletData.nextLevel} (${walletData.xpToNextLevel.toLocaleString()} XP remaining)`
                      : "Apex Tier reached — top recognition milestone"}
                  </span>
                </div>
                <Progress value={walletData?.levelProgressPercent ?? 0} className="h-2" />
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                  <span>
                    Monthly Budget Used:{" "}
                    <strong className="text-foreground">{myBudgetSpent.toLocaleString()} pts</strong>
                  </span>
                  <span>
                    Conversion Rate:{" "}
                    <strong className="text-foreground">1 Team Point = {conversionRate} XP</strong>
                  </span>
                  <span>
                    Anti-Self-Award Guard:{" "}
                    <strong className="text-emerald-600 dark:text-emerald-400">Enforced</strong>
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                  variant="soft"
                  size="sm"
                  disabled={myTeamPoints <= 0 && !isTenantAdmin}
                  onClick={() => handleOpenConvertDialog(myEmployeeId, myTeamPoints)}
                >
                  <ArrowRightLeft className="h-4 w-4" />
                  Convert Points to XP
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  disabled={myRemainingBudget <= 0}
                  onClick={() => handleOpenAwardDialog()}
                >
                  <Send className="h-4 w-4" />
                  Award Team Points
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Leaderboard Filter Toolbar */}
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardContent className="p-4 flex flex-col md:flex-row items-center justify-between gap-4">
              <div className="relative w-full md:w-80">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search ranked employee, code, role..."
                  value={lbSearch}
                  onChange={(e) => setLbSearch(e.target.value)}
                  className="pl-9 h-9 text-xs"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
                <Select value={lbDepartment} onValueChange={setLbDepartment}>
                  <SelectTrigger className="w-[180px] h-9 text-xs">
                    <SelectValue placeholder="Department" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Departments (Global)</SelectItem>
                    {departmentsList.map((d: any) => (
                      <SelectItem key={d.id} value={d.id}>
                        {d.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select value={lbPeriod} onValueChange={setLbPeriod}>
                  <SelectTrigger className="w-[150px] h-9 text-xs">
                    <SelectValue placeholder="Period" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Time</SelectItem>
                    <SelectItem value="month">This Month</SelectItem>
                    <SelectItem value="quarter">This Quarter</SelectItem>
                    <SelectItem value="year">This Year</SelectItem>
                  </SelectContent>
                </Select>

                <Select value={lbTierFilter} onValueChange={setLbTierFilter}>
                  <SelectTrigger className="w-[140px] h-9 text-xs">
                    <SelectValue placeholder="Tier" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Tiers</SelectItem>
                    <SelectItem value="Apex">Apex</SelectItem>
                    <SelectItem value="Platinum">Platinum</SelectItem>
                    <SelectItem value="Gold">Gold</SelectItem>
                    <SelectItem value="Silver">Silver</SelectItem>
                    <SelectItem value="Bronze">Bronze</SelectItem>
                  </SelectContent>
                </Select>

                {(lbSearch || lbDepartment !== "all" || lbPeriod !== "all" || lbTierFilter !== "all") && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setLbSearch("");
                      setLbDepartment("all");
                      setLbPeriod("all");
                      setLbTierFilter("all");
                    }}
                    className="text-xs h-9 text-muted-foreground hover:text-foreground"
                  >
                    Reset
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Main Leaderboard + Recent Ledger Grid */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            {/* Ranked Leaderboard Table */}
            <Card className="xl:col-span-2 border border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
              <CardHeader className="pb-3 border-b border-border/60">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-base font-semibold flex items-center gap-2">
                      <Trophy className="h-4 w-4 text-amber-500" />
                      <span>
                        {lbDepartment === "all" ? "Global XP Leaderboard" : "Department XP Leaderboard"}
                      </span>
                    </CardTitle>
                    <CardDescription className="text-xs mt-0.5">
                      Ranked deterministically by Total XP, then active Team Points balance.
                    </CardDescription>
                  </div>
                  <Badge variant="soft" className="text-[11px]">
                    {filteredLeaderboard.length} Members
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                <div
                  tabIndex={0}
                  role="region"
                  aria-label="Team Points and XP Leaderboard"
                  className="overflow-x-auto"
                >
                  <Table>
                    <TableHeader className="bg-muted/50 sticky top-0 z-10">
                      <TableRow>
                        <TableHead scope="col" className="text-[11px] uppercase tracking-wider text-muted-foreground p-3 w-16">
                          Rank
                        </TableHead>
                        <TableHead scope="col" className="text-[11px] uppercase tracking-wider text-muted-foreground p-3">
                          Employee
                        </TableHead>
                        <TableHead scope="col" className="text-[11px] uppercase tracking-wider text-muted-foreground p-3">
                          Department
                        </TableHead>
                        <TableHead scope="col" className="text-[11px] uppercase tracking-wider text-muted-foreground p-3">
                          XP Tier
                        </TableHead>
                        <TableHead scope="col" className="text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">
                          Team Points
                        </TableHead>
                        <TableHead scope="col" className="text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">
                          Total XP
                        </TableHead>
                        <TableHead scope="col" className="text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">
                          Actions
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {isLeaderboardLoading ? (
                        <TableRow>
                          <TableCell colSpan={7} className="h-32 text-center text-xs text-muted-foreground">
                            Loading leaderboard rankings...
                          </TableCell>
                        </TableRow>
                      ) : filteredLeaderboard.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={7} className="h-32 text-center text-xs text-muted-foreground">
                            No ranked employees match the selected filters. Award Team Points to kick off the board.
                          </TableCell>
                        </TableRow>
                      ) : (
                        filteredLeaderboard.map((entry) => {
                          const isSelf = entry.employeeId === myEmployeeId;
                          const canConvert = (isSelf || isTenantAdmin) && entry.teamPointsBalance > 0;
                          return (
                            <TableRow
                              key={entry.employeeId}
                              className="hover:bg-muted/40 transition-colors"
                            >
                              <TableCell className="p-3 font-bold text-xs tabular-nums">
                                <div className="flex items-center gap-1.5">
                                  {entry.rank === 1 ? (
                                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-amber-500/15 text-amber-600 border border-amber-500/30">
                                      <Crown className="h-3.5 w-3.5" />
                                    </span>
                                  ) : entry.rank === 2 ? (
                                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-slate-500/15 text-slate-600 dark:text-slate-300 border border-slate-500/30">
                                      <Medal className="h-3.5 w-3.5" />
                                    </span>
                                  ) : entry.rank === 3 ? (
                                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-orange-500/15 text-orange-600 border border-orange-500/30">
                                      <Award className="h-3.5 w-3.5" />
                                    </span>
                                  ) : (
                                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-muted text-muted-foreground text-[11px]">
                                      #{entry.rank}
                                    </span>
                                  )}
                                </div>
                              </TableCell>

                              <TableCell className="p-3 text-xs">
                                <div className="flex items-center gap-2.5">
                                  <Avatar className="h-8 w-8">
                                    <AvatarImage src={entry.avatarUrl || undefined} />
                                    <AvatarFallback className="text-[11px] bg-primary/10 text-primary font-semibold">
                                      {getInitials(entry.employeeName)}
                                    </AvatarFallback>
                                  </Avatar>
                                  <div className="min-w-0">
                                    <div className="font-semibold text-foreground flex items-center gap-1.5">
                                      <span className="truncate">{entry.employeeName}</span>
                                      {isSelf && (
                                        <Badge variant="soft" className="text-[9px] px-1.5 py-0">
                                          You
                                        </Badge>
                                      )}
                                    </div>
                                    <div className="text-[11px] text-muted-foreground truncate">
                                      {entry.designationName || "Team Member"}
                                      {entry.employeeCode ? ` · ${entry.employeeCode}` : ""}
                                    </div>
                                  </div>
                                </div>
                              </TableCell>

                              <TableCell className="p-3 text-xs">
                                <Badge variant="outline" className="text-[11px] font-normal">
                                  {entry.departmentName || "General"}
                                </Badge>
                              </TableCell>

                              <TableCell className="p-3 text-xs">
                                <div className="space-y-1">
                                  <Badge
                                    variant={getTierBadgeVariant(entry.level)}
                                    className="gap-1 text-[10px]"
                                  >
                                    <TierIcon tier={entry.level} className="h-3 w-3" />
                                    <span>{entry.level}</span>
                                  </Badge>
                                  <Progress
                                    value={entry.levelProgressPercent}
                                    className="h-1.5 w-20"
                                  />
                                </div>
                              </TableCell>

                              <TableCell className="p-3 text-right text-xs font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                                {entry.teamPointsBalance.toLocaleString()} pts
                              </TableCell>

                              <TableCell className="p-3 text-right text-xs font-bold tabular-nums text-foreground">
                                {entry.xpTotal.toLocaleString()} XP
                              </TableCell>

                              <TableCell className="p-3 text-right">
                                <div className="flex items-center justify-end gap-1.5">
                                  <Button
                                    variant="outline"
                                    size="xs"
                                    disabled={isSelf || myRemainingBudget <= 0}
                                    title={
                                      isSelf
                                        ? "Anti-self-award guard prevents awarding points to yourself"
                                        : myRemainingBudget <= 0
                                        ? "Monthly point budget exhausted"
                                        : `Award Team Points to ${entry.employeeName}`
                                    }
                                    onClick={() => handleOpenAwardDialog(entry.employeeId)}
                                  >
                                    <Send className="h-3 w-3" />
                                    Award
                                  </Button>
                                  {canConvert && (
                                    <Button
                                      variant="soft"
                                      size="xs"
                                      title={`Convert ${entry.employeeName}'s Team Points into XP`}
                                      onClick={() =>
                                        handleOpenConvertDialog(
                                          entry.employeeId,
                                          entry.teamPointsBalance
                                        )
                                      }
                                    >
                                      <ArrowRightLeft className="h-3 w-3" />
                                      Convert
                                    </Button>
                                  )}
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        })
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>

            {/* Immutable Ledger Activity Panel */}
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardHeader className="pb-3 border-b border-border/60">
                <CardTitle className="text-base font-semibold flex items-center gap-2">
                  <History className="h-4 w-4 text-primary" />
                  <span>Recognition Ledger</span>
                </CardTitle>
                <CardDescription className="text-xs">
                  Append-only audit trail of Team Points awards and XP conversions.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4">
                {recentTransactions.length === 0 ? (
                  <div className="py-10 text-center space-y-2">
                    <Sparkles className="h-8 w-8 mx-auto text-muted-foreground/60" />
                    <p className="text-xs text-muted-foreground">
                      No gamification transactions recorded yet for this period.
                    </p>
                  </div>
                ) : (
                  <ul className="space-y-3 max-h-[480px] overflow-y-auto pr-1">
                    {recentTransactions.map((tx) => (
                      <li
                        key={tx.id}
                        className="p-3 rounded-lg border border-border/60 bg-muted/20 space-y-1.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <Badge
                            variant={tx.type === "AWARD_POINTS" ? "warning" : "info"}
                            className="text-[10px] gap-1"
                          >
                            {tx.type === "AWARD_POINTS" ? (
                              <>
                                <Coins className="h-3 w-3" />
                                <span>+{tx.points} pts</span>
                              </>
                            ) : (
                              <>
                                <ArrowRightLeft className="h-3 w-3" />
                                <span>+{tx.xpDelta} XP</span>
                              </>
                            )}
                          </Badge>
                          <span className="text-[10px] text-muted-foreground">
                            {new Date(tx.createdAt).toLocaleDateString("en-GB", {
                              day: "2-digit",
                              month: "short",
                            })}
                          </span>
                        </div>
                        <div className="text-foreground font-medium leading-snug">
                          {tx.type === "AWARD_POINTS" ? (
                            <span>
                              {tx.fromEmployeeName || "Manager"} recognized{" "}
                              <strong>{tx.toEmployeeName || tx.toEmployeeId}</strong>
                            </span>
                          ) : (
                            <span>
                              <strong>{tx.toEmployeeName || tx.toEmployeeId}</strong> converted{" "}
                              {tx.points} pts at {tx.conversionRateApplied}x
                            </span>
                          )}
                        </div>
                        {tx.reason && (
                          <p className="text-[11px] text-muted-foreground line-clamp-2">
                            {tx.category}: {tx.reason}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>

      {/* ================================================================= */}
      {/* AWARD TEAM POINTS DIALOG                                          */}
      {/* ================================================================= */}
      <Dialog open={isAwardDialogOpen} onOpenChange={setIsAwardDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Send className="h-4 w-4 text-primary" />
              Award Team Points
            </DialogTitle>
            <DialogDescription>
              Recognize a colleague from your monthly Team Points allocation. Self-awards are automatically blocked.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <Alert
              variant={myRemainingBudget <= 0 ? "ghost-danger" : "ghost-info"}
              icon={
                myRemainingBudget <= 0 ? (
                  <AlertTriangle className="h-4 w-4" />
                ) : (
                  <Info className="h-4 w-4" />
                )
              }
            >
              <AlertTitle className="text-xs">
                Monthly Budget Remaining: {myRemainingBudget.toLocaleString()} /{" "}
                {myBudgetLimit.toLocaleString()} pts
              </AlertTitle>
              <AlertDescription className="text-[11px]">
                Single award cap: {maxPointsPerAward} pts. Recipient can convert earned points at 1 pt ={" "}
                {conversionRate} XP.
              </AlertDescription>
            </Alert>

            <div className="space-y-1.5">
              <Label htmlFor="award-recipient" className="text-xs">
                Recipient Employee *
              </Label>
              <Select
                value={awardForm.toEmployeeId}
                onValueChange={(val) => setAwardForm({ ...awardForm, toEmployeeId: val })}
              >
                <SelectTrigger id="award-recipient" className="h-9 text-xs">
                  <SelectValue placeholder="Select colleague to recognize" />
                </SelectTrigger>
                <SelectContent>
                  {awardableRecipients.map((emp) => (
                    <SelectItem key={emp.id} value={emp.id}>
                      {emp.name} ({emp.subtitle})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="award-points" className="text-xs">
                  Team Points *
                </Label>
                <Input
                  id="award-points"
                  type="number"
                  min={1}
                  max={Math.max(1, Math.min(maxPointsPerAward, myRemainingBudget))}
                  value={awardForm.points}
                  onChange={(e) => setAwardForm({ ...awardForm, points: e.target.value })}
                  className="h-9 text-xs"
                />
                <div className="flex items-center gap-1.5 pt-1">
                  {[10, 25, 50, maxPointsPerAward]
                    .filter((v, idx, arr) => v > 0 && v <= maxPointsPerAward && arr.indexOf(v) === idx)
                    .map((preset) => (
                      <Button
                        key={preset}
                        type="button"
                        variant="outline"
                        size="xs"
                        disabled={preset > myRemainingBudget}
                        onClick={() => setAwardForm({ ...awardForm, points: String(preset) })}
                        className="h-6 px-2 text-[10px]"
                      >
                        +{preset}
                      </Button>
                    ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="award-category" className="text-xs">
                  Recognition Category
                </Label>
                <Select
                  value={awardForm.category}
                  onValueChange={(val) => setAwardForm({ ...awardForm, category: val })}
                >
                  <SelectTrigger id="award-category" className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {RECOGNITION_CATEGORIES.map((cat) => (
                      <SelectItem key={cat} value={cat}>
                        {cat}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="award-reason" className="text-xs">
                Recognition Note *
              </Label>
              <Textarea
                id="award-reason"
                rows={3}
                placeholder="Describe the concrete contribution or milestone being recognized..."
                value={awardForm.reason}
                onChange={(e) => setAwardForm({ ...awardForm, reason: e.target.value })}
                className="text-xs resize-none"
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsAwardDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={awardPointsMutation.isPending || myRemainingBudget <= 0}
              onClick={() => {
                const pts = Math.floor(Number(awardForm.points));
                if (!awardForm.toEmployeeId) {
                  toast.error("Please select a recipient employee.");
                  return;
                }
                if (!Number.isFinite(pts) || pts <= 0) {
                  toast.error("Please enter a positive number of Team Points.");
                  return;
                }
                if (!awardForm.reason.trim()) {
                  toast.error("Please provide a short recognition reason.");
                  return;
                }
                awardPointsMutation.mutate({
                  toEmployeeId: awardForm.toEmployeeId,
                  points: pts,
                  category: awardForm.category,
                  reason: awardForm.reason.trim(),
                });
              }}
            >
              {awardPointsMutation.isPending ? "Awarding..." : "Confirm Award"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ================================================================= */}
      {/* CONVERT TEAM POINTS TO XP DIALOG                                  */}
      {/* ================================================================= */}
      <Dialog open={isConvertDialogOpen} onOpenChange={setIsConvertDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ArrowRightLeft className="h-4 w-4 text-primary" />
              Convert Team Points to XP
            </DialogTitle>
            <DialogDescription>
              Convert accumulated Team Points into permanent Experience Points (XP) at the current workspace rate of{" "}
              {conversionRate} XP per point.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {isTenantAdmin && leaderboardEntries.length > 0 && (
              <div className="space-y-1.5">
                <Label htmlFor="convert-employee" className="text-xs">
                  Employee Wallet
                </Label>
                <Select
                  value={convertForm.employeeId || myEmployeeId}
                  onValueChange={(val) => {
                    const entry = leaderboardEntries.find((e) => e.employeeId === val);
                    setConvertForm({
                      employeeId: val,
                      points: String(entry?.teamPointsBalance ?? 0),
                    });
                  }}
                >
                  <SelectTrigger id="convert-employee" className="h-9 text-xs">
                    <SelectValue placeholder="Select employee wallet" />
                  </SelectTrigger>
                  <SelectContent>
                    {leaderboardEntries.map((entry) => (
                      <SelectItem key={entry.employeeId} value={entry.employeeId}>
                        {entry.employeeName} ({entry.teamPointsBalance} pts available)
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="p-3 rounded-lg bg-muted/40 border border-border/60 flex items-center justify-between text-xs">
              <div>
                <div className="text-muted-foreground">Available Team Points</div>
                <div className="text-base font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                  {convertTargetEntry.teamPointsBalance.toLocaleString()} pts
                </div>
              </div>
              <div className="text-right">
                <div className="text-muted-foreground">Current Standing</div>
                <Badge variant={getTierBadgeVariant(convertTargetEntry.level)} className="gap-1 mt-0.5">
                  <TierIcon tier={convertTargetEntry.level} className="h-3 w-3" />
                  {convertTargetEntry.level} ({convertTargetEntry.xpTotal.toLocaleString()} XP)
                </Badge>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="convert-points-input" className="text-xs">
                Points to Convert *
              </Label>
              <Input
                id="convert-points-input"
                type="number"
                min={1}
                max={Math.max(1, convertTargetEntry.teamPointsBalance)}
                value={convertForm.points}
                onChange={(e) => setConvertForm({ ...convertForm, points: e.target.value })}
                className="h-9 text-xs"
              />
              {convertTargetEntry.teamPointsBalance > 0 && (
                <div className="flex items-center gap-1.5 pt-1">
                  {[0.25, 0.5, 1].map((ratio) => {
                    const qty = Math.max(1, Math.floor(convertTargetEntry.teamPointsBalance * ratio));
                    return (
                      <Button
                        key={ratio}
                        type="button"
                        variant="outline"
                        size="xs"
                        onClick={() => setConvertForm({ ...convertForm, points: String(qty) })}
                        className="h-6 px-2 text-[10px]"
                      >
                        {ratio === 1 ? "Max" : `${Math.round(ratio * 100)}%`} ({qty})
                      </Button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="p-3 rounded-lg border border-primary/20 bg-primary/5 space-y-1 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">XP Gained ({conversionRate}x rate)</span>
                <span className="font-bold text-primary tabular-nums">
                  +{previewXpGain.toLocaleString()} XP
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Projected Total XP & Tier</span>
                <span className="font-semibold text-foreground tabular-nums">
                  {previewNewXpTotal.toLocaleString()} XP · {previewProjectedTier}
                </span>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsConvertDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={
                convertXpMutation.isPending ||
                convertTargetEntry.teamPointsBalance <= 0 ||
                parsedConvertPoints <= 0
              }
              onClick={() => {
                if (parsedConvertPoints <= 0) {
                  toast.error("Enter a positive whole number of Team Points.");
                  return;
                }
                if (parsedConvertPoints > convertTargetEntry.teamPointsBalance) {
                  toast.error("Requested conversion exceeds available Team Points.");
                  return;
                }
                convertXpMutation.mutate({
                  employeeId: convertTargetEntry.employeeId || undefined,
                  points: parsedConvertPoints,
                });
              }}
            >
              {convertXpMutation.isPending ? "Converting..." : "Convert to XP"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ================================================================= */}
      {/* GAMIFICATION BUDGET & TIER POLICY DIALOG (ADMIN ONLY)             */}
      {/* ================================================================= */}
      <Dialog open={isBudgetDialogOpen} onOpenChange={setIsBudgetDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Settings2 className="h-4 w-4 text-primary" />
              Gamification Budget & XP Policy
            </DialogTitle>
            <DialogDescription>
              Configure monthly point caps, per-award limits, and prospective Points-to-XP conversion rates. Historical XP balances are never modified.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="cfg-monthly-budget" className="text-xs">
                  Monthly Budget (pts)
                </Label>
                <Input
                  id="cfg-monthly-budget"
                  type="number"
                  min={1}
                  value={budgetForm.monthlyTeamPointBudget}
                  onChange={(e) =>
                    setBudgetForm({ ...budgetForm, monthlyTeamPointBudget: e.target.value })
                  }
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cfg-max-per-award" className="text-xs">
                  Max Per Award (pts)
                </Label>
                <Input
                  id="cfg-max-per-award"
                  type="number"
                  min={1}
                  value={budgetForm.maxPointsPerAward}
                  onChange={(e) =>
                    setBudgetForm({ ...budgetForm, maxPointsPerAward: e.target.value })
                  }
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cfg-xp-rate" className="text-xs">
                  XP per Point
                </Label>
                <Input
                  id="cfg-xp-rate"
                  type="number"
                  min={1}
                  value={budgetForm.xpConversionRate}
                  onChange={(e) =>
                    setBudgetForm({ ...budgetForm, xpConversionRate: e.target.value })
                  }
                  className="h-9 text-xs"
                />
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <div className="text-xs font-semibold text-foreground border-b border-border/60 pb-1">
                XP Level Thresholds (Bronze starts at 0 XP)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="cfg-silver" className="text-[11px]">
                    Silver XP
                  </Label>
                  <Input
                    id="cfg-silver"
                    type="number"
                    min={1}
                    value={budgetForm.silverThreshold}
                    onChange={(e) =>
                      setBudgetForm({ ...budgetForm, silverThreshold: e.target.value })
                    }
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="cfg-gold" className="text-[11px]">
                    Gold XP
                  </Label>
                  <Input
                    id="cfg-gold"
                    type="number"
                    min={2}
                    value={budgetForm.goldThreshold}
                    onChange={(e) =>
                      setBudgetForm({ ...budgetForm, goldThreshold: e.target.value })
                    }
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="cfg-platinum" className="text-[11px]">
                    Platinum XP
                  </Label>
                  <Input
                    id="cfg-platinum"
                    type="number"
                    min={3}
                    value={budgetForm.platinumThreshold}
                    onChange={(e) =>
                      setBudgetForm({ ...budgetForm, platinumThreshold: e.target.value })
                    }
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="cfg-apex" className="text-[11px]">
                    Apex XP
                  </Label>
                  <Input
                    id="cfg-apex"
                    type="number"
                    min={4}
                    value={budgetForm.apexThreshold}
                    onChange={(e) =>
                      setBudgetForm({ ...budgetForm, apexThreshold: e.target.value })
                    }
                    className="h-8 text-xs"
                  />
                </div>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsBudgetDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={updateBudgetMutation.isPending}
              onClick={() => {
                updateBudgetMutation.mutate({
                  monthlyTeamPointBudget: Math.round(Number(budgetForm.monthlyTeamPointBudget)),
                  xpConversionRate: Number(budgetForm.xpConversionRate),
                  maxPointsPerAward: Math.round(Number(budgetForm.maxPointsPerAward)),
                  levelThresholds: {
                    Bronze: 0,
                    Silver: Math.round(Number(budgetForm.silverThreshold)),
                    Gold: Math.round(Number(budgetForm.goldThreshold)),
                    Platinum: Math.round(Number(budgetForm.platinumThreshold)),
                    Apex: Math.round(Number(budgetForm.apexThreshold)),
                  },
                });
              }}
            >
              {updateBudgetMutation.isPending ? "Saving..." : "Save Policy"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ================================================================= */}
      {/* PRESERVED KPI INDICATOR DIALOGS (ADD / EDIT / PASSPORT)           */}
      {/* ================================================================= */}
      {/* Add Indicator Dialog */}
      <Dialog open={isAddModalOpen} onOpenChange={setIsAddModalOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add Performance Indicator</DialogTitle>
            <DialogDescription>
              Define required technical and organizational benchmarks for this designation.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs">Designation *</Label>
                <Input
                  placeholder="e.g. Senior Software Engineer"
                  value={formData.designationName}
                  onChange={(e) => setFormData({ ...formData, designationName: e.target.value })}
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Department *</Label>
                <Input
                  placeholder="e.g. Engineering"
                  value={formData.departmentName}
                  onChange={(e) => setFormData({ ...formData, departmentName: e.target.value })}
                  className="h-9 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs">Approved By (Evaluator)</Label>
                <Select
                  value={formData.approvedById}
                  onValueChange={(val) => setFormData({ ...formData, approvedById: val })}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Select Evaluator" />
                  </SelectTrigger>
                  <SelectContent>
                    {employeesList.map((emp: any) => (
                      <SelectItem key={emp.id} value={emp.id}>
                        {emp.firstName} {emp.lastName} ({emp.position || "Staff"})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Status</Label>
                <Select
                  value={formData.status}
                  onValueChange={(val) => setFormData({ ...formData, status: val })}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Select Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="inactive">Inactive</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Technical Competencies */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center gap-2 border-b pb-1 text-xs font-semibold text-foreground">
                <Zap className="h-4 w-4 text-amber-500" />
                Technical Competencies
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {TECHNICAL_COMPETENCIES.map((comp) => (
                  <div key={comp.key} className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">{comp.label}</span>
                    <Select
                      value={(formData as any)[comp.key]}
                      onValueChange={(val) => setFormData({ ...formData, [comp.key]: val })}
                    >
                      <SelectTrigger className="w-32 h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {COMPETENCY_LEVELS.map((lvl) => (
                          <SelectItem key={lvl} value={lvl}>
                            {lvl}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ))}
              </div>
            </div>

            {/* Organizational Competencies */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center gap-2 border-b pb-1 text-xs font-semibold text-foreground">
                <ShieldCheck className="h-4 w-4 text-primary" />
                Organizational Competencies
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {ORGANIZATIONAL_COMPETENCIES.map((comp) => (
                  <div key={comp.key} className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">{comp.label}</span>
                    <Select
                      value={(formData as any)[comp.key]}
                      onValueChange={(val) => setFormData({ ...formData, [comp.key]: val })}
                    >
                      <SelectTrigger className="w-32 h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {COMPETENCY_LEVELS.map((lvl) => (
                          <SelectItem key={lvl} value={lvl}>
                            {lvl}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => setIsAddModalOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={createMutation.isPending}
              onClick={() => {
                if (!formData.designationName || !formData.departmentName) {
                  toast.error("Please enter designation and department.");
                  return;
                }
                createMutation.mutate(formData);
              }}
            >
              {createMutation.isPending ? "Saving..." : "Save Indicator"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Indicator Dialog */}
      <Dialog open={isEditModalOpen} onOpenChange={setIsEditModalOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Performance Indicator</DialogTitle>
            <DialogDescription>Update benchmarks and competencies for this role.</DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs">Designation *</Label>
                <Input
                  value={formData.designationName}
                  onChange={(e) => setFormData({ ...formData, designationName: e.target.value })}
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Department *</Label>
                <Input
                  value={formData.departmentName}
                  onChange={(e) => setFormData({ ...formData, departmentName: e.target.value })}
                  className="h-9 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs">Approved By</Label>
                <Select
                  value={formData.approvedById}
                  onValueChange={(val) => setFormData({ ...formData, approvedById: val })}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Select Evaluator" />
                  </SelectTrigger>
                  <SelectContent>
                    {employeesList.map((emp: any) => (
                      <SelectItem key={emp.id} value={emp.id}>
                        {emp.firstName} {emp.lastName} ({emp.position || "Staff"})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Status</Label>
                <Select
                  value={formData.status}
                  onValueChange={(val) => setFormData({ ...formData, status: val })}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="inactive">Inactive</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Technical Competencies */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center gap-2 border-b pb-1 text-xs font-semibold text-foreground">
                <Zap className="h-4 w-4 text-amber-500" />
                Technical Competencies
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {TECHNICAL_COMPETENCIES.map((comp) => (
                  <div key={comp.key} className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">{comp.label}</span>
                    <Select
                      value={(formData as any)[comp.key]}
                      onValueChange={(val) => setFormData({ ...formData, [comp.key]: val })}
                    >
                      <SelectTrigger className="w-32 h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {COMPETENCY_LEVELS.map((lvl) => (
                          <SelectItem key={lvl} value={lvl}>
                            {lvl}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ))}
              </div>
            </div>

            {/* Organizational Competencies */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center gap-2 border-b pb-1 text-xs font-semibold text-foreground">
                <ShieldCheck className="h-4 w-4 text-primary" />
                Organizational Competencies
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {ORGANIZATIONAL_COMPETENCIES.map((comp) => (
                  <div key={comp.key} className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">{comp.label}</span>
                    <Select
                      value={(formData as any)[comp.key]}
                      onValueChange={(val) => setFormData({ ...formData, [comp.key]: val })}
                    >
                      <SelectTrigger className="w-32 h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {COMPETENCY_LEVELS.map((lvl) => (
                          <SelectItem key={lvl} value={lvl}>
                            {lvl}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => setIsEditModalOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={updateMutation.isPending}
              onClick={() => {
                if (!selectedIndicator?.id) return;
                updateMutation.mutate({ id: selectedIndicator.id, payload: formData });
              }}
            >
              {updateMutation.isPending ? "Updating..." : "Update Indicator"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Indicator Passport Modal */}
      <Dialog open={isPassportModalOpen} onOpenChange={setIsPassportModalOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          {selectedIndicator && (
            <>
              <DialogHeader>
                <div className="flex items-center justify-between pr-4">
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center font-bold text-base">
                      <Briefcase className="h-5 w-5" />
                    </div>
                    <div>
                      <DialogTitle className="text-base font-bold">
                        {selectedIndicator.designationName}
                      </DialogTitle>
                      <DialogDescription className="text-xs">
                        {selectedIndicator.departmentName} Department
                      </DialogDescription>
                    </div>
                  </div>
                  <Badge variant={selectedIndicator.status === "active" ? "success" : "secondary"}>
                    {selectedIndicator.status === "active" ? "Active" : "Inactive"}
                  </Badge>
                </div>
              </DialogHeader>

              <div className="space-y-5 py-3">
                <div className="p-3 rounded-lg bg-muted/40 border border-border/60 flex items-center justify-between text-xs">
                  <div>
                    <span className="text-muted-foreground">Certified By: </span>
                    <span className="font-semibold text-foreground">
                      {selectedIndicator.approvedBy
                        ? `${selectedIndicator.approvedBy.firstName} ${selectedIndicator.approvedBy.lastName} (${selectedIndicator.approvedBy.position})`
                        : "Pending Approval"}
                    </span>
                  </div>
                  <div className="text-muted-foreground text-[11px]">
                    Created: {new Date(selectedIndicator.createdAt).toLocaleDateString()}
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2.5 flex items-center gap-1.5">
                    <Zap className="h-3.5 w-3.5 text-amber-500" />
                    Technical Competencies (Expected Benchmarks)
                  </h4>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    {TECHNICAL_COMPETENCIES.map((comp) => {
                      const val = selectedIndicator.technical?.[comp.key] || "Intermediate";
                      return (
                        <div
                          key={comp.key}
                          className="flex items-center justify-between p-2 rounded border border-border/40 bg-card"
                        >
                          <span className="text-foreground">{comp.label}</span>
                          <Badge variant="outline" className="text-[10px] font-semibold">
                            {val}
                          </Badge>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2.5 flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                    Organizational Competencies (Culture & Values)
                  </h4>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    {ORGANIZATIONAL_COMPETENCIES.map((comp) => {
                      const val = selectedIndicator.organizational?.[comp.key] || "Intermediate";
                      return (
                        <div
                          key={comp.key}
                          className="flex items-center justify-between p-2 rounded border border-border/40 bg-card"
                        >
                          <span className="text-foreground">{comp.label}</span>
                          <Badge variant="outline" className="text-[10px] font-semibold">
                            {val}
                          </Badge>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <DialogFooter>
                <Button type="button" size="sm" onClick={() => setIsPassportModalOpen(false)}>
                  Close
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default PerformanceIndicatorPage;
