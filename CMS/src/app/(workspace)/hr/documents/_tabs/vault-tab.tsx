"use client";
import { MeQueryErrorBanner } from "../../../me/_shared/use-me-hub-tab";
import { DatePickerInput } from "@/components/ui/date-picker-input";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouterState } from "@/lib/router-compat";
import { api, unwrapArray } from "@/lib/api";
import { sanitizeHtml } from "@/lib/html-sanitizer";
import { PageHeader } from "@/components/ui/page-header";
import { HzKpiCard, HzKpiStrip, HzPageHeader, HzStatusPill } from "@/components/humanizen/hz-ui";
import { HzDocumentReviewDrawer } from "@/components/humanizen/hz-document-review-drawer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
  DialogDescription,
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import {
  Plus,
  Search,
  Filter,
  Box,
  Globe,
  Clock,
  Bell,
  Eye,
  Calendar,
  Download,
  MoreVertical,
  Edit,
  RefreshCw,
  Trash2,
  FileText,
  CheckCircle2,
  Archive,
  XCircle,
  AlertTriangle,
  LayoutGrid,
  RotateCcw,
  ShieldCheck,
  Mail,
  Printer,
  FileCheck2,
  ClipboardList,
} from "lucide-react";
import { AnimatedFileUpload } from "@/components/file-upload";
import {
  CanonicalFileIcon,
  FolderIcon,
  resolveCanonicalFileKind,
} from "@/components/ui/document-export-icons";

interface CategoryOption {
  id: string;
  name: string;
  color?: string;
  icon?: string;
}

interface HrDocumentItem {
  id: string;
  documentCode?: string;
  title: string;
  description?: string;
  notes?: string;
  categoryId?: string | null;
  category: string;
  categoryColor?: string;
  categoryIcon?: string;
  fileUrl?: string;
  fileName?: string;
  fileSize?: string;
  fileType?: string;
  status: "draft" | "under_review" | "approved" | "published" | "archived" | "expired" | string;
  requiresAcknowledgment: boolean;
  version: string;
  downloadCount: number;
  effectiveDate?: string;
  expiryDate?: string;
  lastUpdate?: string;
  uploadedByName?: string;
  uploadedByEmail?: string;
  uploadedByAvatar?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

const STATUS_OPTIONS = [
  { key: "draft", label: "Draft", icon: FileText },
  { key: "under_review", label: "Under Review", icon: Clock },
  { key: "pending_verification", label: "Pending Verification", icon: Clock },
  { key: "pending_signature", label: "Pending Signature", icon: Clock },
  { key: "approved", label: "Approved", icon: CheckCircle2 },
  { key: "verified", label: "Verified", icon: CheckCircle2 },
  { key: "signed", label: "Signed", icon: FileCheck2 },
  { key: "published", label: "Published", icon: Eye },
  { key: "rejected", label: "Rejected", icon: XCircle },
  { key: "superseded", label: "Superseded", icon: Archive },
  { key: "archived", label: "Archived", icon: Archive },
  { key: "expired", label: "Expired", icon: AlertTriangle },
] as const;

export function isSafeDocumentOpenUrl(rawUrl?: string | null): boolean {
  if (!rawUrl || typeof rawUrl !== "string") return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || /[\u0000-\u001f\u007f]/.test(trimmed)) return false;
  if (trimmed.startsWith("/")) {
    return !trimmed.startsWith("//") && !trimmed.includes("..") && !trimmed.includes("\\");
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function getInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "C";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function isImageUrl(url?: string, fileName?: string, fileType?: string) {
  if (fileType?.startsWith("image/")) return true;
  const target = (fileName || url || "").toLowerCase();
  return /\.(png|jpe?g|gif|webp|svg)$/.test(target);
}

function DocStatusBadge({ status }: { status: string }) {
  const s = String(status || "published").toLowerCase().trim();
  const map: Record<string, { label: string; cls: string }> = {
    published: {
      label: "Published",
      cls: "bg-blue-500/10 text-blue-600 border-blue-500/20",
    },
    verified: {
      label: "Verified",
      cls: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
    },
    signed: {
      label: "Signed",
      cls: "bg-emerald-500/10 text-emerald-700 border-emerald-500/25",
    },
    expired: {
      label: "Expired",
      cls: "bg-rose-500/10 text-rose-600 border-rose-500/20",
    },
    rejected: {
      label: "Rejected",
      cls: "bg-rose-500/10 text-rose-700 border-rose-500/30",
    },
    superseded: {
      label: "Superseded",
      cls: "bg-zinc-500/10 text-zinc-600 border-zinc-500/25",
    },
    draft: {
      label: "Draft",
      cls: "bg-slate-500/10 text-slate-600 border-slate-500/20",
    },
    under_review: {
      label: "Under Review",
      cls: "bg-amber-500/10 text-amber-600 border-amber-500/20",
    },
    pending_verification: {
      label: "Pending Verification",
      cls: "bg-amber-500/10 text-amber-700 border-amber-500/30",
    },
    pending_signature: {
      label: "Pending Signature",
      cls: "bg-amber-500/10 text-amber-700 border-amber-500/30",
    },
    approved: {
      label: "Approved",
      cls: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
    },
    archived: {
      label: "Archived",
      cls: "bg-zinc-500/10 text-zinc-600 border-zinc-500/20",
    },
  };
  const info = map[s] || {
    label: s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
    cls: "bg-slate-500/10 text-slate-600 border-slate-500/20",
  };
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${info.cls}`}
    >
      {info.label}
    </span>
  );
}

interface ComplianceChecklistItem {
  documentTypeId: string;
  documentTypeName: string;
  documentTypeCode: string;
  description?: string | null;
  isRequired: boolean;
  fulfillmentStatus:
    | "COMPLIANT"
    | "EXPIRING_SOON"
    | "EXPIRED"
    | "PENDING_VERIFICATION"
    | "REJECTED"
    | "MISSING"
    | string;
  document?: {
    id: string;
    documentCode?: string;
    title?: string;
    status?: string;
    expiryDate?: string | null;
    daysRemaining?: number | null;
    fileUrl?: string | null;
    notes?: string | null;
  } | null;
}

interface EmployeeCompliancePayload {
  totalRequired: number;
  compliantCount: number;
  complianceRate: number;
  checklist: ComplianceChecklistItem[];
}

interface GeneratedLetterItem {
  id: string;
  title: string;
  letterType: string;
  contentHtml?: string | null;
  issuedAt?: string | null;
  createdAt?: string | null;
}

interface DocumentRequestItem {
  id: string;
  letterType: string;
  purpose: string;
  status: "PENDING" | "ISSUED" | "REJECTED" | string;
  rejectionNotes?: string | null;
  issuedMediaId?: string | null;
  issuedAt?: string | null;
  createdAt?: string | null;
  employee?: {
    id: string;
    firstName?: string;
    lastName?: string;
    employeeCode?: string;
  } | null;
}

export default function HrDocumentsPage() {
  const currentPath = useRouterState({ select: (r) => r.location.pathname });
  const isEmployeePortal = currentPath.startsWith("/me");
  const queryClient = useQueryClient();

  const [meSection, setMeSection] = useState<"vault" | "compliance" | "letters">("vault");
  const [hrSection, setHrSection] = useState<"vault" | "requests">("vault");
  const [selectedLetter, setSelectedLetter] = useState<GeneratedLetterItem | null>(null);
  const [requestStatusFilter, setRequestStatusFilter] = useState<string>("ALL");
  const [rejectTarget, setRejectTarget] = useState<DocumentRequestItem | null>(null);
  const [rejectNotes, setRejectNotes] = useState("");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const tabParam = new URLSearchParams(window.location.search).get("tab")?.toLowerCase();
    if (isEmployeePortal) {
      if (tabParam === "compliance" || tabParam === "letters" || tabParam === "vault") {
        setMeSection(tabParam);
      }
    } else if (tabParam === "requests" || tabParam === "vault") {
      setHrSection(tabParam);
    }
  }, [isEmployeePortal, currentPath]);

  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [activeTab, setActiveTab] = useState<
    | "all"
    | "draft"
    | "under_review"
    | "pending_verification"
    | "approved"
    | "verified"
    | "signed"
    | "published"
    | "rejected"
    | "superseded"
    | "archived"
    | "expired"
  >("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);

  // Modals
  const [formOpen, setFormOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<HrDocumentItem | null>(null);
  const [viewTarget, setViewTarget] = useState<HrDocumentItem | null>(null);
  const [reviewTarget, setReviewTarget] = useState<HrDocumentItem | null>(null);
  const [statusTarget, setStatusTarget] = useState<HrDocumentItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<HrDocumentItem | null>(null);

  // Form state
  const [formTitle, setFormTitle] = useState("");
  const [formCategoryId, setFormCategoryId] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formFileName, setFormFileName] = useState("");
  const [formFileUrl, setFormFileUrl] = useState("");
  const [formFileSize, setFormFileSize] = useState("");
  const [formFileType, setFormFileType] = useState("");
  const [formEffectiveDate, setFormEffectiveDate] = useState("");
  const [formExpiryDate, setFormExpiryDate] = useState("");
  const [formRequiresAck, setFormRequiresAck] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [nextStatus, setNextStatus] = useState("published");

  const { data: rawDocuments = [], isLoading, isError: isDocsErr, refetch: refetchDocs } = useQuery<HrDocumentItem[]>({
    queryKey: ["hr-company-documents", isEmployeePortal ? "me" : "hr"],
    queryFn: async () => {
      const res = await api.get(isEmployeePortal ? "/me/documents" : "/hr/documents");
      return unwrapArray<HrDocumentItem>(res);
    },
  });

  const documents = useMemo<HrDocumentItem[]>(() => {
    if (!isEmployeePortal) return rawDocuments;
    return rawDocuments
      .filter((doc) => {
        const notesText = String(doc.notes || doc.description || "").toLowerCase();
        const titleText = String(doc.title || "").toLowerCase();
        if (notesText.includes("[private]") || titleText.includes("[private]")) return false;
        const st = String(doc.status || "").toLowerCase();
        if (st === "draft" || st === "under_review" || st === "archived") return false;
        return true;
      })
      .map((doc: any) => ({
        ...doc,
        category: doc.category || "General",
        requiresAcknowledgment: Boolean(doc.requiresAcknowledgment || doc.requiresSignature),
        status: doc.status || "published",
        lastUpdate:
          doc.lastUpdate ||
          (doc.updatedAt
            ? new Date(doc.updatedAt).toLocaleDateString()
            : doc.createdAt
              ? new Date(doc.createdAt).toLocaleDateString()
              : "-"),
      }));
  }, [rawDocuments, isEmployeePortal]);

  const { data: categories = [] } = useQuery<CategoryOption[]>({
    queryKey: ["hr-document-categories-for-vault"],
    enabled: !isEmployeePortal,
    queryFn: async () => {
      const res = await api.get("/hr/documents/categories");
      return unwrapArray<CategoryOption>(res);
    },
  });

  const { data: meCompliance, isLoading: isComplianceLoading } = useQuery<EmployeeCompliancePayload | null>({
    queryKey: ["me-documents-compliance"],
    enabled: isEmployeePortal,
    queryFn: async () => {
      const res: any = await api.get("/me/documents/compliance");
      const payload = res?.data ?? res;
      if (!payload || typeof payload !== "object") return null;
      return {
        totalRequired: Number(payload.totalRequired ?? 0),
        compliantCount: Number(payload.compliantCount ?? 0),
        complianceRate: Number(payload.complianceRate ?? 0),
        checklist: Array.isArray(payload.checklist) ? payload.checklist : [],
      };
    },
  });

  const { data: meLetters = [], isLoading: isLettersLoading } = useQuery<GeneratedLetterItem[]>({
    queryKey: ["me-documents-letters"],
    enabled: isEmployeePortal,
    queryFn: async () => {
      const res: any = await api.get("/me/documents/letters");
      return unwrapArray<GeneratedLetterItem>(res);
    },
  });

  const { data: hrLetterRequests = [], isLoading: isRequestsLoading } = useQuery<DocumentRequestItem[]>({
    queryKey: ["hr-document-requests"],
    enabled: !isEmployeePortal,
    queryFn: async () => {
      const res: any = await api.get("/hr/documents/requests");
      return unwrapArray<DocumentRequestItem>(res);
    },
  });

  const acknowledgeMutation = useMutation({
    mutationFn: async (docId: string) => api.post(`/me/documents/acknowledgements/${docId}`, {}),
    onSuccess: () => {
      toast.success("Document acknowledged successfully.");
      queryClient.invalidateQueries({ queryKey: ["hr-company-documents"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to acknowledge document.");
    },
  });

  const resolveRequestMutation = useMutation({
    mutationFn: async ({
      id,
      status,
      rejectionNotes,
    }: {
      id: string;
      status: "ISSUED" | "REJECTED";
      rejectionNotes?: string;
    }) =>
      api.patch(`/hr/documents/requests/${id}`, {
        status,
        ...(rejectionNotes ? { rejectionNotes } : {}),
      }),
    onSuccess: (_data, vars) => {
      toast.success(
        vars.status === "ISSUED"
          ? "Letter request approved & marked issued."
          : "Letter request rejected."
      );
      queryClient.invalidateQueries({ queryKey: ["hr-document-requests"] });
      setRejectTarget(null);
      setRejectNotes("");
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to update letter request.");
    },
  });

  const saveMutation = useMutation({
    mutationFn: async (payload: {
      id?: string;
      title: string;
      categoryId: string;
      description?: string;
      fileName: string;
      fileUrl?: string;
      fileSize?: string;
      fileType?: string;
      effectiveDate?: string;
      expiryDate?: string;
      requiresAcknowledgment: boolean;
    }) => {
      if (payload.id) {
        return api.put(`/hr/documents/${payload.id}`, payload);
      }
      return api.post("/hr/documents", payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hr-company-documents"] });
      toast.success(editTarget ? "Document updated." : "Document uploaded.");
      setFormOpen(false);
      setEditTarget(null);
      resetForm();
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to save document.");
    },
  });

  const statusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      return api.patch(`/hr/documents/${id}/status`, { status });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hr-company-documents"] });
      toast.success("Document status updated.");
      setStatusTarget(null);
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to update status.");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      return api.delete(`/hr/documents/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hr-company-documents"] });
      toast.success("Document deleted.");
      setDeleteTarget(null);
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to delete document.");
    },
  });

  function resetForm() {
    setFormTitle("");
    setFormCategoryId("");
    setFormDescription("");
    setFormFileName("");
    setFormFileUrl("");
    setFormFileSize("");
    setFormFileType("");
    setFormEffectiveDate("");
    setFormExpiryDate("");
    setFormRequiresAck(false);
  }

  function openUpload() {
    resetForm();
    setEditTarget(null);
    setFormOpen(true);
  }

  function openEdit(doc: HrDocumentItem) {
    setEditTarget(doc);
    setFormTitle(doc.title || "");
    const matchedCat =
      doc.categoryId ||
      categories.find((c) => c.name.toLowerCase() === (doc.category || "").toLowerCase())?.id ||
      "";
    setFormCategoryId(matchedCat);
    setFormDescription(doc.description || doc.notes || "");
    setFormFileName(doc.fileName || "");
    setFormFileUrl(doc.fileUrl || "");
    setFormFileSize(doc.fileSize || "");
    setFormFileType(doc.fileType || "");
    setFormEffectiveDate(doc.effectiveDate || "");
    setFormExpiryDate(doc.expiryDate || "");
    setFormRequiresAck(Boolean(doc.requiresAcknowledgment));
    setFormOpen(true);
  }

  async function handleFileSelect(file: File) {
    setUploadingFile(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", "hr-documents");
      const uploaded: any = await api.upload("/v1/media/upload", fd);
      const url = uploaded?.url || uploaded?.fileUrl || uploaded?.data?.url || "";
      setFormFileName(file.name);
      setFormFileUrl(url);
      setFormFileSize(`${(file.size / (1024 * 1024)).toFixed(2)} MB`);
      setFormFileType(file.type || "application/octet-stream");
      toast.success(`${file.name} uploaded.`);
      return uploaded;
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.message || "File upload failed.");
      throw err;
    } finally {
      setUploadingFile(false);
    }
  }

  async function handleDownload(doc: HrDocumentItem) {
    if (!isEmployeePortal) {
      try {
        await api.post(`/hr/documents/${doc.id}/download`, {});
        queryClient.invalidateQueries({ queryKey: ["hr-company-documents"] });
      } catch {
        // non-blocking counter update
      }
    }
    if (doc.fileUrl) {
      if (!isSafeDocumentOpenUrl(doc.fileUrl)) {
        toast.error("Blocked unsafe document URL.");
        return;
      }
      window.open(doc.fileUrl, "_blank", "noopener,noreferrer");
    } else {
      toast.info("No downloadable file attached to this document.");
    }
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!formTitle.trim()) {
      toast.error("Document Title is required.");
      return;
    }
    if (!formCategoryId) {
      toast.error("Please select a category.");
      return;
    }
    if (!editTarget && !formFileName.trim()) {
      toast.error("Please select a document file.");
      return;
    }
    saveMutation.mutate({
      id: editTarget?.id,
      title: formTitle.trim(),
      categoryId: formCategoryId,
      description: formDescription.trim() || undefined,
      fileName: formFileName.trim() || `${formTitle.trim().replace(/\s+/g, "_")}.pdf`,
      fileUrl: formFileUrl || undefined,
      fileSize: formFileSize || undefined,
      fileType: formFileType || undefined,
      effectiveDate: formEffectiveDate || undefined,
      expiryDate: formExpiryDate || undefined,
      requiresAcknowledgment: formRequiresAck,
    });
  }

  function clearFilters() {
    setSearch("");
    setSelectedCategory("all");
    setActiveTab("all");
    setPage(1);
  }

  // KPI metrics
  const kpis = useMemo(() => {
    const total = documents.length;
    const now = Date.now();
    const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
    let published = 0;
    let expiringSoon = 0;
    let needsAck = 0;

    for (const d of documents) {
      const s = String(d.status || "").toLowerCase();
      if (s === "published") published += 1;
      if (d.requiresAcknowledgment) needsAck += 1;
      if (d.expiryDate && s !== "expired" && s !== "archived") {
        const expMs = new Date(d.expiryDate).getTime();
        if (!Number.isNaN(expMs) && expMs >= now && expMs - now <= thirtyDaysMs) {
          expiringSoon += 1;
        }
      }
    }

    const publishedPct = total > 0 ? Math.round((published / total) * 100) : 0;
    const ackPct = total > 0 ? Math.round((needsAck / total) * 100) : 0;
    return { total, published, publishedPct, expiringSoon, needsAck, ackPct };
  }, [documents]);

  const baseFiltered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documents.filter((d) => {
      if (selectedCategory !== "all") {
        const catMatch =
          d.categoryId === selectedCategory ||
          d.category.toLowerCase() ===
            (categories.find((c) => c.id === selectedCategory)?.name || "").toLowerCase();
        if (!catMatch) return false;
      }
      if (q) {
        const hay = `${d.title} ${d.description || ""} ${d.category} ${d.fileName || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [documents, search, selectedCategory, categories]);

  const tabCounts = useMemo(() => {
    const counts = {
      all: baseFiltered.length,
      draft: 0,
      under_review: 0,
      pending_verification: 0,
      approved: 0,
      verified: 0,
      signed: 0,
      published: 0,
      rejected: 0,
      superseded: 0,
      archived: 0,
      expired: 0,
    };
    for (const d of baseFiltered) {
      const s = String(d.status || "published").toLowerCase() as keyof typeof counts;
      if (s in counts && s !== "all") {
        counts[s] += 1;
      }
    }
    return counts;
  }, [baseFiltered]);

  const filteredDocs = useMemo(() => {
    if (activeTab === "all") return baseFiltered;
    return baseFiltered.filter((d) => String(d.status || "").toLowerCase() === activeTab);
  }, [baseFiltered, activeTab]);

  const activeFilterCount =
    (search.trim() ? 1 : 0) +
    (selectedCategory !== "all" ? 1 : 0) +
    (activeTab !== "all" ? 1 : 0);

  const totalPages = Math.max(1, Math.ceil(filteredDocs.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredDocs.slice(start, start + pageSize);
  }, [filteredDocs, safePage, pageSize]);

  const startIdx = filteredDocs.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endIdx = Math.min(safePage * pageSize, filteredDocs.length);

  const tabs: Array<{
    key:
      | "all"
      | "draft"
      | "under_review"
      | "pending_verification"
      | "approved"
      | "verified"
      | "signed"
      | "published"
      | "rejected"
      | "superseded"
      | "archived"
      | "expired";
    label: string;
    count: number;
    icon: React.ReactNode;
  }> = [
    { key: "all", label: "All", count: tabCounts.all, icon: <LayoutGrid className="h-3.5 w-3.5" /> },
    { key: "draft", label: "Draft", count: tabCounts.draft, icon: <FileText className="h-3.5 w-3.5" /> },
    {
      key: "under_review",
      label: "Under Review",
      count: tabCounts.under_review,
      icon: <Search className="h-3.5 w-3.5" />,
    },
    {
      key: "pending_verification",
      label: "Pending Verification",
      count: tabCounts.pending_verification,
      icon: <Clock className="h-3.5 w-3.5" />,
    },
    {
      key: "approved",
      label: "Approved",
      count: tabCounts.approved,
      icon: <CheckCircle2 className="h-3.5 w-3.5" />,
    },
    {
      key: "verified",
      label: "Verified",
      count: tabCounts.verified,
      icon: <ShieldCheck className="h-3.5 w-3.5" />,
    },
    {
      key: "signed",
      label: "Signed",
      count: tabCounts.signed,
      icon: <FileCheck2 className="h-3.5 w-3.5" />,
    },
    {
      key: "published",
      label: "Published",
      count: tabCounts.published,
      icon: <Globe className="h-3.5 w-3.5" />,
    },
    {
      key: "rejected",
      label: "Rejected",
      count: tabCounts.rejected,
      icon: <XCircle className="h-3.5 w-3.5" />,
    },
    {
      key: "superseded",
      label: "Superseded",
      count: tabCounts.superseded,
      icon: <Archive className="h-3.5 w-3.5" />,
    },
    {
      key: "archived",
      label: "Archived",
      count: tabCounts.archived,
      icon: <Archive className="h-3.5 w-3.5" />,
    },
    {
      key: "expired",
      label: "Expired",
      count: tabCounts.expired,
      icon: <XCircle className="h-3.5 w-3.5" />,
    },
  ];

  const pendingLetterRequestsCount = useMemo(
    () => hrLetterRequests.filter((r) => String(r.status || "").toUpperCase() === "PENDING").length,
    [hrLetterRequests]
  );

  const filteredLetterRequests = useMemo(() => {
    if (requestStatusFilter === "ALL") return hrLetterRequests;
    return hrLetterRequests.filter(
      (r) => String(r.status || "").toUpperCase() === requestStatusFilter
    );
  }, [hrLetterRequests, requestStatusFilter]);

  const effectiveCategories = useMemo<CategoryOption[]>(() => {
    if (!isEmployeePortal) return categories;
    const seen = new Set<string>();
    const derived: CategoryOption[] = [];
    for (const d of documents) {
      const name = String(d.category || "").trim();
      if (name && !seen.has(name.toLowerCase())) {
        seen.add(name.toLowerCase());
        derived.push({ id: d.categoryId || name, name });
      }
    }
    return derived;
  }, [isEmployeePortal, categories, documents]);

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      {isDocsErr && <MeQueryErrorBanner message="Unable to load documents vault." onRetry={() => void refetchDocs()} />}
      <HzPageHeader
        title={isEmployeePortal ? "My Documents & HR Letters" : "Document Center"}
        description={
          isEmployeePortal
            ? "Access published company policies, official HR letters, and track your mandatory KYC compliance checklist."
            : "Store, publish, organize, and track employee acknowledgments and letter requests."
        }
        badge={
          <HzStatusPill
            label={
              isEmployeePortal
                ? `${kpis.total} Documents`
                : `${kpis.total} Files`
            }
            tone="brand"
          />
        }
        actions={
          !isEmployeePortal ? (
            <div className="flex items-center gap-2">
              <Button asChild variant="outline" size="sm" className="h-9 rounded-lg text-xs">
                <Link href="/hr/documents/categories">Categories</Link>
              </Button>
              <Button
                onClick={openUpload}
                size="sm"
                className="h-9 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold shadow-xs"
              >
                <Plus className="h-4 w-4 mr-1.5" />
                Upload Document
              </Button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Button asChild variant="outline" size="sm" className="h-9 rounded-lg text-xs">
                <Link href="/me/documents/requests">Request Official Letter</Link>
              </Button>
            </div>
          )
        }
      />

      {/* Portal Section Switcher */}
      {isEmployeePortal ? (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border/80 bg-card p-1.5 shadow-xs">
          {[
            { key: "vault" as const, label: "Document Vault", count: documents.length, icon: FileText },
            {
              key: "compliance" as const,
              label: "KYC Compliance",
              count: meCompliance ? `${meCompliance.compliantCount}/${meCompliance.totalRequired}` : "0/0",
              icon: ShieldCheck,
            },
            { key: "letters" as const, label: "HR Letters", count: meLetters.length, icon: Mail },
          ].map(({ key, label, count, icon: Icon }) => {
            const active = meSection === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setMeSection(key)}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{label}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    active ? "bg-white/20 text-white" : "bg-muted text-muted-foreground"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border/80 bg-card p-1.5 shadow-xs">
          {[
            { key: "vault" as const, label: "Document Vault", count: documents.length, icon: FileText },
            {
              key: "requests" as const,
              label: "Letter Requests",
              count: pendingLetterRequestsCount > 0 ? `${pendingLetterRequestsCount} pending` : hrLetterRequests.length,
              icon: ClipboardList,
            },
          ].map(({ key, label, count, icon: Icon }) => {
            const active = hrSection === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setHrSection(key)}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{label}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    active ? "bg-white/20 text-white" : "bg-muted text-muted-foreground"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* ESS: Mandatory KYC Compliance Summary Banner on Vault tab */}
      {isEmployeePortal &&
        meSection === "vault" &&
        meCompliance &&
        meCompliance.totalRequired > 0 &&
        meCompliance.complianceRate < 100 && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <ShieldCheck className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-foreground">
                  Mandatory KYC Compliance: {meCompliance.compliantCount} of {meCompliance.totalRequired} verified ({meCompliance.complianceRate}%)
                </p>
                <p className="text-xs text-muted-foreground">
                  Missing mandatory KYC proofs (PAN, Aadhaar, Bank Proof, Contract) can block statutory payroll processing.
                </p>
              </div>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setMeSection("compliance")}
              className="shrink-0 h-9 text-xs font-semibold border-amber-500/40 text-amber-700 dark:text-amber-300"
            >
              View KYC Checklist
            </Button>
          </div>
        )}

      {/* ESS TAB: MANDATORY KYC COMPLIANCE CHECKLIST */}
      {isEmployeePortal && meSection === "compliance" && (
        <div className="space-y-4">
          <div className="rounded-xl border border-border/80 bg-card p-5 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-foreground flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-primary" />
                  Mandatory KYC Compliance Checklist
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Required employment &amp; statutory verification documents monitored by HR &amp; Payroll.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Badge
                  variant="outline"
                  className={
                    (meCompliance?.complianceRate ?? 0) >= 100
                      ? "bg-emerald-500/10 text-emerald-700 border-emerald-500/30 text-xs font-semibold"
                      : "bg-amber-500/10 text-amber-700 border-amber-500/30 text-xs font-semibold"
                  }
                >
                  {meCompliance?.compliantCount ?? 0} / {meCompliance?.totalRequired ?? 0} Compliant ({meCompliance?.complianceRate ?? 0}%)
                </Badge>
              </div>
            </div>

            <div className="h-2.5 w-full rounded-full bg-muted overflow-hidden">
              <div
                className="h-full rounded-full bg-primary transition-all duration-300"
                style={{ width: `${Math.min(100, Math.max(0, meCompliance?.complianceRate ?? 0))}%` }}
              />
            </div>

            {isComplianceLoading ? (
              <div className="py-10 text-center text-sm text-muted-foreground">
                Loading your KYC compliance checklist...
              </div>
            ) : !meCompliance || meCompliance.checklist.length === 0 ? (
              <div className="py-10 text-center text-sm text-muted-foreground">
                No mandatory compliance document requirements are currently configured.
              </div>
            ) : (
              <div className="divide-y divide-border/60 rounded-xl border border-border/70">
                {meCompliance.checklist.map((item) => {
                  const status = String(item.fulfillmentStatus || "MISSING").toUpperCase();
                  const statusBadgeCls =
                    status === "COMPLIANT"
                      ? "bg-emerald-500/10 text-emerald-700 border-emerald-500/20"
                      : status === "PENDING_VERIFICATION"
                        ? "bg-sky-500/10 text-sky-700 border-sky-500/20"
                        : status === "EXPIRING_SOON"
                          ? "bg-amber-500/10 text-amber-700 border-amber-500/20"
                          : "bg-rose-500/10 text-rose-700 border-rose-500/20";
                  return (
                    <div
                      key={item.documentTypeId}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-foreground">
                            {item.documentTypeName}
                          </span>
                          <Badge variant="outline" className="text-[10px] font-mono">
                            {item.documentTypeCode}
                          </Badge>
                          {item.isRequired && (
                            <Badge variant="outline" className="text-[10px] bg-rose-500/5 text-rose-600 border-rose-500/20">
                              Required
                            </Badge>
                          )}
                        </div>
                        {item.description && (
                          <p className="text-xs text-muted-foreground">{item.description}</p>
                        )}
                        {item.document ? (
                          <p className="text-xs text-muted-foreground">
                            Submitted: <span className="font-medium text-foreground">{item.document.title || item.document.documentCode}</span>
                            {item.document.expiryDate
                              ? ` · Expires ${new Date(item.document.expiryDate).toLocaleDateString()}`
                              : ""}
                          </p>
                        ) : (
                          <p className="text-xs text-rose-600 dark:text-rose-400">
                            Not yet on file — share with HR or submit via your onboarding/profile verification flow.
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Badge variant="outline" className={`text-[11px] font-semibold ${statusBadgeCls}`}>
                          {status.replace(/_/g, " ")}
                        </Badge>
                        {item.document?.fileUrl && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 text-xs"
                            onClick={() => {
                              const targetUrl = item.document?.fileUrl || "";
                              if (!isSafeDocumentOpenUrl(targetUrl)) {
                                toast.error("Blocked unsafe document URL.");
                                return;
                              }
                              window.open(targetUrl, "_blank", "noopener,noreferrer");
                            }}
                          >
                            <Download className="h-3.5 w-3.5 mr-1" />
                            View
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ESS TAB: ISSUED HR LETTERS */}
      {isEmployeePortal && meSection === "letters" && (
        <div className="rounded-xl border border-border/80 bg-card shadow-xs overflow-hidden">
          <div className="p-5 border-b border-border/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-foreground flex items-center gap-2">
                <Mail className="h-5 w-5 text-primary" />
                Official HR Letters ({meLetters.length})
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Appointment, confirmation, bonafide, experience, and relieving letters issued to you by HR.
              </p>
            </div>
            <Button asChild size="sm" variant="outline" className="h-9 text-xs">
              <Link href="/me/documents/requests">Request New Letter</Link>
            </Button>
          </div>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Letter Title</TableHead>
                  <TableHead>Letter Type</TableHead>
                  <TableHead>Issued Date</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLettersLoading ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center py-10 text-sm text-muted-foreground">
                      Loading your issued HR letters...
                    </TableCell>
                  </TableRow>
                ) : meLetters.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center py-10 text-sm text-muted-foreground">
                      No HR letters have been issued yet. Need an Experience, Bonafide, or NOC letter?{" "}
                      <Link href="/me/documents/requests" className="font-semibold text-primary hover:underline">
                        Submit a Letter Request
                      </Link>
                      .
                    </TableCell>
                  </TableRow>
                ) : (
                  meLetters.map((letter) => (
                    <TableRow key={letter.id}>
                      <TableCell className="font-semibold text-foreground">{letter.title}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{letter.letterType}</Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {letter.issuedAt || letter.createdAt
                          ? new Date(letter.issuedAt || letter.createdAt || "").toLocaleDateString()
                          : "—"}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs gap-1.5"
                          onClick={() => setSelectedLetter(letter)}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          View &amp; Print
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {/* HR TAB: EMPLOYEE LETTER REQUESTS QUEUE */}
      {!isEmployeePortal && hrSection === "requests" && (
        <div className="rounded-xl border border-border/80 bg-card shadow-xs overflow-hidden">
          <div className="p-5 border-b border-border/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-foreground flex items-center gap-2">
                <ClipboardList className="h-5 w-5 text-primary" />
                Employee Letter Requests ({filteredLetterRequests.length})
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Review and resolve employee requests for Experience, Bonafide, Salary, and Visa NOC letters.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Select value={requestStatusFilter} onValueChange={setRequestStatusFilter}>
                <SelectTrigger className="w-[160px] h-9 text-xs">
                  <SelectValue placeholder="Filter status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Statuses</SelectItem>
                  <SelectItem value="PENDING">Pending</SelectItem>
                  <SelectItem value="ISSUED">Issued</SelectItem>
                  <SelectItem value="REJECTED">Rejected</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Employee</TableHead>
                  <TableHead>Letter Type</TableHead>
                  <TableHead>Purpose</TableHead>
                  <TableHead>Requested On</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>HR Remarks</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isRequestsLoading ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-10 text-sm text-muted-foreground">
                      Loading letter requests...
                    </TableCell>
                  </TableRow>
                ) : filteredLetterRequests.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-10 text-sm text-muted-foreground">
                      No employee letter requests found for this filter.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredLetterRequests.map((req) => {
                    const statusUpper = String(req.status || "PENDING").toUpperCase();
                    const empName =
                      `${req.employee?.firstName || ""} ${req.employee?.lastName || ""}`.trim() ||
                      "Employee";
                    return (
                      <TableRow key={req.id}>
                        <TableCell>
                          <div className="font-semibold text-sm text-foreground">{empName}</div>
                          {req.employee?.employeeCode && (
                            <div className="text-xs text-muted-foreground">
                              {req.employee.employeeCode}
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">{req.letterType}</Badge>
                        </TableCell>
                        <TableCell className="text-sm max-w-[260px]">{req.purpose}</TableCell>
                        <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                          {req.createdAt ? new Date(req.createdAt).toLocaleDateString() : "—"}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              statusUpper === "ISSUED"
                                ? "default"
                                : statusUpper === "PENDING"
                                  ? "secondary"
                                  : "destructive"
                            }
                          >
                            {statusUpper}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground max-w-[180px]">
                          {req.rejectionNotes || "—"}
                        </TableCell>
                        <TableCell className="text-right">
                          {statusUpper === "PENDING" ? (
                            <div className="inline-flex items-center gap-1.5">
                              <Button
                                size="sm"
                                className="h-8 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                                disabled={resolveRequestMutation.isPending}
                                onClick={() =>
                                  resolveRequestMutation.mutate({ id: req.id, status: "ISSUED" })
                                }
                              >
                                <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                                Issue
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-8 px-2.5 text-xs text-rose-600 border-rose-200 hover:bg-rose-50"
                                disabled={resolveRequestMutation.isPending}
                                onClick={() => {
                                  setRejectTarget(req);
                                  setRejectNotes("");
                                }}
                              >
                                <XCircle className="h-3.5 w-3.5 mr-1" />
                                Reject
                              </Button>
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">Resolved</span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {/* VAULT SECTION (HR default tab & ESS default tab) */}
      {((isEmployeePortal && meSection === "vault") || (!isEmployeePortal && hrSection === "vault")) && (
        <>
          {/* HumaniZen Module 06 KPI Strip */}
          <HzKpiStrip>
            <HzKpiCard
              label="Total Documents"
              value={kpis.total}
              delta={`${effectiveCategories.length} Folders`}
              deltaTone="brand"
              subtitle={isEmployeePortal ? "Available to you" : "All uploaded files"}
              tone="brand"
              icon={<Box className="size-5" />}
            />
            <HzKpiCard
              label={isEmployeePortal ? "KYC Compliance" : "Published"}
              value={isEmployeePortal ? `${meCompliance?.complianceRate ?? 0}%` : kpis.published}
              delta={
                isEmployeePortal
                  ? `${meCompliance?.compliantCount ?? 0}/${meCompliance?.totalRequired ?? 0}`
                  : `${kpis.publishedPct}%`
              }
              deltaTone={
                isEmployeePortal
                  ? (meCompliance?.complianceRate ?? 0) >= 100
                    ? "success"
                    : "warning"
                  : "success"
              }
              subtitle={isEmployeePortal ? "Mandatory docs verified" : "Live in employee portal"}
              tone="success"
              icon={isEmployeePortal ? <ShieldCheck className="size-5" /> : <Globe className="size-5" />}
            />
            <HzKpiCard
              label={isEmployeePortal ? "HR Letters" : "Expiring Soon"}
              value={isEmployeePortal ? meLetters.length : kpis.expiringSoon}
              delta={isEmployeePortal ? "Issued" : "30-Day Window"}
              deltaTone={isEmployeePortal ? "brand" : "warning"}
              subtitle={isEmployeePortal ? "Official company letters" : "Requires renewal review"}
              tone="warning"
              icon={isEmployeePortal ? <Mail className="size-5" /> : <Clock className="size-5" />}
            />
            <HzKpiCard
              label="Needs Acknowledgment"
              value={kpis.needsAck}
              delta={`${kpis.ackPct}%`}
              deltaTone={kpis.needsAck > 0 ? "danger" : "success"}
              subtitle="Pending policy sign-off"
              tone="danger"
              icon={<Bell className="size-5" />}
            />
          </HzKpiStrip>

          {/* Filter Bar + Status Tabs */}
          <div className="rounded-xl border border-border/80 bg-card shadow-xs overflow-hidden">
            <div className="p-4 flex flex-wrap items-center gap-3 border-b border-border/60">
              <div className="relative w-full sm:flex-1 sm:min-w-[200px] max-w-xs">
                <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search..."
                  className="pl-9 h-9"
                />
              </div>

              {effectiveCategories.length > 0 && (
                <Select
                  value={selectedCategory}
                  onValueChange={(v) => {
                    setSelectedCategory(v);
                    setPage(1);
                  }}
                >
                  <SelectTrigger className="w-full sm:w-[190px] h-9">
                    <SelectValue placeholder="All Categories" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Categories</SelectItem>
                    {effectiveCategories.map((cat) => (
                      <SelectItem key={cat.id} value={cat.id}>
                        {cat.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              <div className="w-full sm:w-auto sm:ml-auto flex flex-wrap items-center justify-end gap-2">
                {activeFilterCount > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={clearFilters}
                    className="h-9 text-xs text-muted-foreground hover:text-foreground gap-1.5"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Clear Filters
                  </Button>
                )}
                <Button
                  variant={activeFilterCount > 0 ? "primary" : "outline"}
                  size="sm"
                  onClick={clearFilters}
                  className={`h-9 gap-1.5 ${
                    activeFilterCount > 0
                      ? "bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600"
                      : ""
                  }`}
                >
                  <Filter className="h-3.5 w-3.5" />
                  Filters
                  {activeFilterCount > 0 && (
                    <span className="ml-0.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-white text-emerald-700 px-1 text-[10px] font-bold">
                      {activeFilterCount}
                    </span>
                  )}
                </Button>
              </div>
            </div>

            {/* Status Tabs (HR Workflow only — employees only view published docs) */}
            {!isEmployeePortal && (
              <div className="px-4 flex items-center gap-1 overflow-x-auto bg-card">
                {tabs.map((t) => {
                  const active = activeTab === t.key;
                  return (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => {
                        setActiveTab(t.key);
                        setPage(1);
                      }}
                      className={`inline-flex items-center gap-2 px-3 py-3 text-xs font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? "border-primary text-primary font-semibold"
                          : "border-transparent text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {t.icon}
                      <span>{t.label}</span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                          active
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {t.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Document Cards Grid OR Empty State */}
          {isLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-52 rounded-xl border border-border/80 bg-card animate-pulse"
                />
              ))}
            </div>
          ) : paginated.length === 0 ? (
            <div className="py-20 px-6 flex flex-col items-center justify-center text-center">
              <div className="h-16 w-16 rounded-full bg-muted/80 flex items-center justify-center text-muted-foreground mb-4">
                <FolderIcon className="size-8" />
              </div>
              <h3 className="text-base font-bold text-foreground mb-1">No documents found</h3>
              <p className="text-sm text-muted-foreground mb-5">
                {isEmployeePortal
                  ? "Published company policies and your assigned documents will appear here."
                  : "Upload your first document to get started"}
              </p>
              {!isEmployeePortal && (
                <Button
                  onClick={openUpload}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs"
                >
                  <Plus className="h-4 w-4 mr-1.5" />
                  Upload Document
                </Button>
              )}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {paginated.map((doc) => {
                  const catColor = doc.categoryColor || "#3B82F6";
                  const uploaderName = doc.uploadedByName || "Company";
                  const isExpired = String(doc.status).toLowerCase() === "expired";

                  return (
                    <div
                      key={doc.id}
                      className="rounded-xl border border-border/80 bg-card shadow-xs hover:shadow-sm transition-shadow flex flex-col justify-between p-4"
                    >
                      <div className="space-y-3">
                        {/* Title + Actions */}
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-bold text-sm text-foreground leading-snug line-clamp-2">
                            {doc.title}
                          </h3>
                          <div className="flex items-center gap-1 shrink-0">
                            {!isEmployeePortal && (
                              <button
                                type="button"
                                title="Review, Compare & Share"
                                onClick={() => setReviewTarget(doc)}
                                className="inline-flex h-7 px-2 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary dark:bg-primary/20 dark:text-primary text-[10px] font-semibold hover:bg-primary/20 transition-colors cursor-pointer"
                              >
                                Review
                              </button>
                            )}
                            {isEmployeePortal && doc.requiresAcknowledgment && (
                              <button
                                type="button"
                                title="Acknowledge Policy"
                                disabled={acknowledgeMutation.isPending}
                                onClick={() => acknowledgeMutation.mutate(doc.id)}
                                className="inline-flex h-7 px-2 shrink-0 items-center justify-center gap-1 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 text-[10px] font-semibold hover:bg-emerald-500/20 transition-colors cursor-pointer"
                              >
                                <FileCheck2 className="h-3 w-3" />
                                Acknowledge
                              </button>
                            )}
                            <button
                              type="button"
                              title="View Document Details"
                              onClick={() => setViewTarget(doc)}
                              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                          </div>
                        </div>

                    {/* Last Update */}
                    <div className="space-y-0.5 text-xs text-muted-foreground">
                      <div>Last Update:</div>
                      <div className="inline-flex items-center gap-1.5 text-foreground/80 font-medium">
                        <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
                        {doc.lastUpdate || "-"}
                      </div>
                    </div>

                    {/* Category Pill + Version + Bell */}
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="inline-flex items-center rounded-md px-2.5 py-0.5 text-[11px] font-medium border truncate max-w-[70%]"
                        style={{
                          backgroundColor: `${catColor}18`,
                          color: catColor,
                          borderColor: `${catColor}35`,
                        }}
                      >
                        {doc.category}
                      </span>
                      <div className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground/80 shrink-0">
                        <span>v.{doc.version || "1.0"}</span>
                        {doc.requiresAcknowledgment && (
                          <span title="Requires Acknowledgment">
                            <Bell className="h-3.5 w-3.5 text-rose-500" />
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Status Badge + Expiry warning */}
                    <div className="space-y-1.5">
                      <div>
                        <DocStatusBadge status={doc.status} />
                      </div>
                      {isExpired && doc.expiryDate && (
                        <div className="text-[11px] font-medium text-rose-600">
                          Expires: {doc.expiryDate}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Card Footer */}
                  <div className="mt-4 pt-3 border-t border-border/60 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {doc.uploadedByAvatar ? (
                        <img
                          src={doc.uploadedByAvatar}
                          alt={uploaderName}
                          className="h-7 w-7 rounded-full object-cover border border-border/60 shrink-0"
                        />
                      ) : (
                        <div className="h-7 w-7 rounded-full bg-primary/10 text-primary text-[10px] font-bold flex items-center justify-center border border-primary/20 shrink-0">
                          {getInitials(uploaderName)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-foreground truncate">
                          {uploaderName}
                        </div>
                        {doc.uploadedByEmail && (
                          <div className="text-[10px] text-muted-foreground truncate">
                            {doc.uploadedByEmail}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground px-1">
                        <Download className="h-3 w-3" />
                        {doc.downloadCount ?? 0}
                      </span>
                      <button
                        type="button"
                        title="Download Document"
                        onClick={() => handleDownload(doc)}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                      >
                        <CanonicalFileIcon
                          kind={resolveCanonicalFileKind(doc.fileName || doc.fileType) ?? "doc"}
                          className="size-3.5"
                        />
                      </button>
                      {!isEmployeePortal && (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button
                              type="button"
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                            >
                              <MoreVertical className="h-3.5 w-3.5" />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-40">
                            <DropdownMenuItem onClick={() => openEdit(doc)}>
                              <Edit className="h-3.5 w-3.5 mr-2 text-muted-foreground" />
                              Edit
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => {
                                setNextStatus(doc.status || "published");
                                setStatusTarget(doc);
                              }}
                            >
                              <RefreshCw className="h-3.5 w-3.5 mr-2 text-muted-foreground" />
                              Update Status
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              onClick={() => setDeleteTarget(doc)}
                              className="text-rose-600 focus:text-rose-600"
                            >
                              <Trash2 className="h-3.5 w-3.5 mr-2" />
                              Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination Bar */}
          <div className="rounded-xl border border-border/80 bg-card shadow-xs px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
            <div>
              Showing <span className="font-semibold text-foreground">{startIdx}</span> to{" "}
              <span className="font-semibold text-foreground">{endIdx}</span> of{" "}
              <span className="font-semibold text-foreground">{filteredDocs.length}</span> results
            </div>

            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2">
                <span>Rows per page:</span>
                <Select
                  value={String(pageSize)}
                  onValueChange={(v) => {
                    setPageSize(Number(v));
                    setPage(1);
                  }}
                >
                  <SelectTrigger className="h-8 w-[70px] text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="12">12</SelectItem>
                    <SelectItem value="24">24</SelectItem>
                    <SelectItem value="48">48</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center gap-1">
                <Button
                  variant="outline"
                  size="xs"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  « Previous
                </Button>
                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .slice(Math.max(0, safePage - 3), Math.min(totalPages, safePage + 2))
                  .map((pNum) => (
                    <Button
                      key={pNum}
                      variant={pNum === safePage ? "primary" : "outline"}
                      size="xs"
                      className={
                        pNum === safePage
                          ? "bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600"
                          : ""
                      }
                      onClick={() => setPage(pNum)}
                    >
                      {pNum}
                    </Button>
                  ))}
                <Button
                  variant="outline"
                  size="xs"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next »
                </Button>
              </div>
            </div>
          </div>
            </>
          )}
        </>
      )}

      {/* Upload New Document / Edit Document Modal */}
      <Dialog
        open={formOpen}
        onOpenChange={(o) => {
          setFormOpen(o);
          if (!o) {
            setEditTarget(null);
            resetForm();
          }
        }}
      >
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editTarget ? "Edit Document" : "Upload New Document"}
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleFormSubmit} className="space-y-4">
            {!editTarget && (
              <div className="text-xs font-semibold text-foreground">Basic Information</div>
            )}

            <div className="space-y-1.5">
              <Label>
                Document Title <span className="text-rose-500">*</span>
              </Label>
              <Input
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder="e.g. Employee Handbook 2024"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label>
                Category <span className="text-rose-500">*</span>
              </Label>
              <Select value={formCategoryId} onValueChange={setFormCategoryId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select a category" />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((cat) => (
                    <SelectItem key={cat.id} value={cat.id}>
                      {cat.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Description</Label>
              <Textarea
                rows={3}
                value={formDescription}
                onChange={(e) => setFormDescription(e.target.value)}
                placeholder="Brief description of the document contents and purpose"
              />
            </div>

            {/* File Upload Section */}
            <div className="pt-1 space-y-2">
              <div className="text-xs font-semibold text-foreground">File Upload</div>
              <Label>
                File {!editTarget && <span className="text-rose-500">*</span>}
              </Label>
              <AnimatedFileUpload
                key={editTarget?.id ?? (formOpen ? "new-doc" : "closed")}
                variant="compact"
                multiple={false}
                disabled={uploadingFile}
                title={editTarget ? "Replace Document File" : "Upload Document File"}
                subtitle="PDF, Word, Excel, Images · Encrypted vault storage"
                hintTitle="Drag & drop HR document here"
                badgeLabel="HR Vault"
                buttonLabel={uploadingFile ? "Uploading..." : formFileName ? "Replace File" : "Browse File"}
                showPill
                currentFileName={formFileName || null}
                currentFileUrl={formFileUrl || null}
                onClearCurrent={() => {
                  setFormFileName("");
                  setFormFileUrl("");
                  setFormFileSize("");
                  setFormFileType("");
                }}
                onRemoveFile={() => {
                  setFormFileName("");
                  setFormFileUrl("");
                  setFormFileSize("");
                  setFormFileType("");
                }}
                onUploadFile={async (file) => {
                  await handleFileSelect(file);
                }}
                inputId="hr-document-file-upload"
              />

              {formFileUrl && isImageUrl(formFileUrl, formFileName, formFileType) && (
                <div className="mt-2">
                  <img
                    src={formFileUrl}
                    alt={formFileName}
                    className="h-24 w-36 object-cover rounded-lg border border-border/80 bg-muted/20"
                  />
                </div>
              )}
            </div>

            {/* Validity & Settings */}
            <div className="pt-1 space-y-3">
              <div className="text-xs font-semibold text-foreground">Validity &amp; Settings</div>

              <div className="space-y-1.5">
                <Label>Effective Date</Label>
                <DatePickerInput
                  value={formEffectiveDate}
                  onChange={(e) => setFormEffectiveDate(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label>Expiry Date</Label>
                <DatePickerInput
                  value={formExpiryDate}
                  onChange={(e) => setFormExpiryDate(e.target.value)}
                />
              </div>

              <label className="flex items-center gap-2.5 cursor-pointer select-none pt-1">
                <input
                  type="checkbox"
                  checked={formRequiresAck}
                  onChange={(e) => setFormRequiresAck(e.target.checked)}
                  className="h-4 w-4 rounded border-border accent-emerald-600"
                />
                <span className="text-sm font-medium text-foreground">
                  Requires Acknowledgment
                </span>
              </label>
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setFormOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={saveMutation.isPending || uploadingFile}
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                {saveMutation.isPending ? "Saving..." : "Save"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Update Document Status Modal (6-step icon stepper + dropdown) */}
      <Dialog open={Boolean(statusTarget)} onOpenChange={(o) => !o && setStatusTarget(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Update Document Status</DialogTitle>
          </DialogHeader>

          <div className="space-y-5 py-2">
            {/* Visual 6-icon Status Row */}
            <div className="grid grid-cols-6 gap-2 text-center">
              {STATUS_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const selected = nextStatus === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setNextStatus(opt.key)}
                    className="flex flex-col items-center gap-1.5 group focus:outline-none"
                  >
                    <div
                      className={`h-11 w-11 rounded-full flex items-center justify-center transition-colors ${
                        selected
                          ? "bg-blue-600 text-white shadow-sm"
                          : "bg-slate-100 text-slate-600 group-hover:bg-slate-200 dark:bg-muted dark:text-muted-foreground"
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <span
                      className={`text-[11px] leading-tight ${
                        selected
                          ? "font-semibold text-blue-600"
                          : "text-muted-foreground"
                      }`}
                    >
                      {opt.label}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="space-y-1.5">
              <Label>
                Status <span className="text-rose-500">*</span>
              </Label>
              <Select value={nextStatus} onValueChange={setNextStatus}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STATUS_OPTIONS.map((opt) => (
                    <SelectItem key={opt.key} value={opt.key}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setStatusTarget(null)}>
                Cancel
              </Button>
              <Button
                disabled={statusMutation.isPending}
                onClick={() =>
                  statusTarget &&
                  statusMutation.mutate({ id: statusTarget.id, status: nextStatus })
                }
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                {statusMutation.isPending ? "Saving..." : "Save"}
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      {/* View Document Details Modal */}
      <Dialog open={Boolean(viewTarget)} onOpenChange={(o) => !o && setViewTarget(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{viewTarget?.title || "Document Details"}</DialogTitle>
          </DialogHeader>
          {viewTarget && (
            <div className="space-y-4 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <DocStatusBadge status={viewTarget.status} />
                <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-foreground">
                  {viewTarget.category}
                </span>
                <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                  v.{viewTarget.version || "1.0"}
                </span>
                {viewTarget.requiresAcknowledgment && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-rose-500/10 text-rose-600 border border-rose-500/20 px-2 py-0.5 text-xs font-medium">
                    <Bell className="h-3 w-3" />
                    Requires Acknowledgment
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <div className="text-muted-foreground mb-0.5">Effective Date</div>
                  <div className="font-medium text-foreground">
                    {viewTarget.effectiveDate || viewTarget.lastUpdate || "-"}
                  </div>
                </div>
                <div>
                  <div className="text-muted-foreground mb-0.5">Expiry Date</div>
                  <div className="font-medium text-foreground">
                    {viewTarget.expiryDate || "No expiry"}
                  </div>
                </div>
                <div>
                  <div className="text-muted-foreground mb-0.5">File Name</div>
                  <div className="font-medium text-foreground truncate">
                    {viewTarget.fileName || "-"}
                  </div>
                </div>
                <div>
                  <div className="text-muted-foreground mb-0.5">Downloads</div>
                  <div className="font-medium text-foreground">
                    {viewTarget.downloadCount ?? 0}
                  </div>
                </div>
              </div>

              <div>
                <div className="text-xs text-muted-foreground mb-1">Description</div>
                <div className="rounded-lg border border-border/80 bg-muted/30 p-3 text-foreground whitespace-pre-wrap">
                  {viewTarget.description || viewTarget.notes || "No description provided."}
                </div>
              </div>

              <DialogFooter>
                <Button variant="outline" onClick={() => setViewTarget(null)}>
                  Close
                </Button>
                {isEmployeePortal && viewTarget.requiresAcknowledgment && (
                  <Button
                    variant="outline"
                    disabled={acknowledgeMutation.isPending}
                    onClick={() => acknowledgeMutation.mutate(viewTarget.id)}
                    className="gap-1.5 border-emerald-500/40 text-emerald-700 hover:bg-emerald-50"
                  >
                    <FileCheck2 className="h-4 w-4" />
                    Acknowledge
                  </Button>
                )}
                <Button
                  onClick={() => handleDownload(viewTarget)}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
                >
                  <CanonicalFileIcon
                    kind={resolveCanonicalFileKind(viewTarget.fileName || viewTarget.fileType) ?? "doc"}
                    className="size-4"
                  />
                  Download
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Modal */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent variant="modal" className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete Document</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Are you sure you want to delete{" "}
            <span className="font-semibold text-foreground">{deleteTarget?.title}</span>? This
            action cannot be undone.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={deleteMutation.isPending}
              onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
            >
              {deleteMutation.isPending ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {/* ESS Issued HR Letter Viewer Modal */}
      <Dialog open={Boolean(selectedLetter)} onOpenChange={(o) => !o && setSelectedLetter(null)}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{selectedLetter?.title || "Official HR Letter"}</DialogTitle>
            <DialogDescription>
              {selectedLetter?.letterType}
              {selectedLetter?.issuedAt
                ? ` · Issued on ${new Date(selectedLetter.issuedAt).toLocaleDateString()}`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <div
            className="p-6 border rounded-lg bg-card text-foreground prose prose-sm max-w-none"
            dangerouslySetInnerHTML={{
              __html: sanitizeHtml(selectedLetter?.contentHtml || "<p>No letter content available.</p>"),
            }}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setSelectedLetter(null)}>
              Close
            </Button>
            <Button onClick={() => window.print()} className="gap-1.5">
              <Printer className="h-4 w-4" />
              Print / Save PDF
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* HR Reject Letter Request Modal */}
      <Dialog open={Boolean(rejectTarget)} onOpenChange={(o) => !o && setRejectTarget(null)}>
        <DialogContent variant="modal" className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reject Letter Request</DialogTitle>
            <DialogDescription>
              Provide remarks explaining why this {rejectTarget?.letterType} letter request cannot be issued.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label>Rejection Remarks</Label>
            <Textarea
              rows={3}
              value={rejectNotes}
              onChange={(e) => setRejectNotes(e.target.value)}
              placeholder="e.g. Missing employment tenure eligibility or clarify required recipient..."
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={resolveRequestMutation.isPending}
              onClick={() =>
                rejectTarget &&
                resolveRequestMutation.mutate({
                  id: rejectTarget.id,
                  status: "REJECTED",
                  rejectionNotes: rejectNotes.trim() || undefined,
                })
              }
            >
              {resolveRequestMutation.isPending ? "Rejecting..." : "Reject Request"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* HumaniZen Module 06 Document Review, Compare, Approve & Share Drawer (HR only) */}
      {!isEmployeePortal && (
        <HzDocumentReviewDrawer
          doc={reviewTarget}
          open={Boolean(reviewTarget)}
          onOpenChange={(o) => !o && setReviewTarget(null)}
          canApprove
        />
      )}
    </div>
  );
}
