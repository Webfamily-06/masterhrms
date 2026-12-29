'use client';

import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard, StatsOverviewGrid } from "@/components/ui/stat-card";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  BookOpen,
  Search,
  FileText,
  Plus,
  Pencil,
  History,
  RotateCcw,
  ThumbsUp,
  ThumbsDown,
  Cloud,
  FolderSync,
  Link2,
  Lock,
  Unlock,
  KeyRound,
  ShieldCheck,
  ShieldAlert,
  Eye,
  EyeOff,
  Copy,
  Check,
  ExternalLink,
  RefreshCw,
  Loader2,
  Globe,
  Clock,
  Download,
  Trash2,
  ArrowRight,
  FolderPlus,
  FilePlus2,
} from "lucide-react";
import { toast } from "sonner";
import { CanonicalFileIcon, resolveCanonicalFileKind } from "@/components/ui/document-export-icons";

// ─── Types Matching Backend Contracts ────────────────────────────────────────

type ArticleStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";
type CloudStorageProviderKey = "google_drive" | "onedrive" | "dropbox" | "box";
type PublicShareStatus = "active" | "expired" | "exhausted" | "revoked";

interface KnowledgeCategory {
  id: string;
  name: string;
  slug: string;
  description?: string;
  icon?: string;
  sortOrder: number;
}

interface KnowledgeArticle {
  id: string;
  categoryId: string;
  categoryName?: string;
  category?: { name?: string };
  title: string;
  slug: string;
  summary?: string;
  content: string;
  tags: string[];
  status: ArticleStatus;
  viewCount: number;
  helpfulCount: number;
  notHelpfulCount: number;
  authorId?: string;
  authorName?: string;
  publishedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

interface KbArticleRevision {
  id: string;
  articleId: string;
  version: number;
  versionLabel: string;
  title: string;
  summary?: string;
  content: string;
  contentHash: string;
  editedBy: string;
  changeNote: string | null;
  restoredFromRevisionId: string | null;
  createdAt: string;
}

interface MaskedCloudDriveConfig {
  providerKey: CloudStorageProviderKey;
  name: string;
  description: string;
  authorizationUrl: string;
  tokenEndpoint: string;
  defaultScopes: string[];
  requiredConfigFields: string[];
  enabled: boolean;
  configured: boolean;
  connected: boolean;
  clientId: string | null;
  accountEmail: string | null;
  customEndpointUrl: string | null;
  rootFolderPath: string;
  scopes: string[];
  syncedFileCount: number;
  hasClientSecret: boolean;
  maskedClientSecret: string;
  hasAccessToken: boolean;
  maskedAccessToken: string;
  hasRefreshToken: boolean;
  maskedRefreshToken: string;
  connectedAt: string | null;
  updatedAt: string | null;
  updatedBy: string | null;
}

interface OAuthPkceStartResult {
  providerKey: CloudStorageProviderKey;
  authorizeUrl: string;
  state: string;
  codeChallenge: string;
  codeChallengeMethod: "S256";
  expiresAt: string;
}

interface IndexedCloudFile {
  id: string;
  providerKey: CloudStorageProviderKey;
  externalFileId: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  webUrl: string;
  folderPath: string;
  indexedAt: string;
  updatedAt: string;
}

interface SafePublicShareSummary {
  id: string;
  fileName: string;
  fileId: string | null;
  storageProvider: string;
  mimeType: string;
  sizeBytes: number;
  requiresPassword: boolean;
  maxDownloads: number | null;
  downloadCount: number;
  remainingDownloads: number | null;
  expiresAt: string | null;
  revokedAt: string | null;
  revokedBy: string | null;
  status: PublicShareStatus;
  createdBy: string | null;
  createdAt: string;
  lastAccessedAt: string | null;
  accessCount: number;
}

interface OneTimeShareBundle {
  share: SafePublicShareSummary;
  token: string;
  shareUrl: string;
}

// ─── Formatting Helpers ──────────────────────────────────────────────────────

function formatDateTime(iso?: string | null): string {
  if (!iso) return "N/A";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatBytes(bytes?: number | null): string {
  const n = Number(bytes || 0);
  if (!Number.isFinite(n) || n <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
  const val = n / Math.pow(1024, idx);
  return `${val >= 10 || idx === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[idx]}`;
}

function formatProviderName(key: string): string {
  switch (key) {
    case "google_drive":
      return "Google Drive";
    case "onedrive":
      return "Microsoft OneDrive";
    case "dropbox":
      return "Dropbox";
    case "box":
      return "Box";
    case "r2":
      return "Cloudflare R2";
    default:
      return key;
  }
}

function isSafeHttpUrl(url?: string | null): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export default function KnowledgeBasePage() {
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState("articles");

  // ── Tab 1: Knowledge Base & Revisions State ──────────────────────────────
  const [articleSearch, setArticleSearch] = useState("");
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState("all");
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<"ALL" | ArticleStatus>("ALL");

  // Create / Edit Article Modal
  const [articleDialogOpen, setArticleDialogOpen] = useState(false);
  const [editingArticle, setEditingArticle] = useState<KnowledgeArticle | null>(null);
  const [artTitle, setArtTitle] = useState("");
  const [artCategoryId, setArtCategoryId] = useState("");
  const [artStatus, setArtStatus] = useState<ArticleStatus>("PUBLISHED");
  const [artSummary, setArtSummary] = useState("");
  const [artContent, setArtContent] = useState("");
  const [artTags, setArtTags] = useState("");
  const [artChangeNote, setArtChangeNote] = useState("");

  // Create Category Modal
  const [categoryDialogOpen, setCategoryDialogOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCategoryDesc, setNewCategoryDesc] = useState("");

  // Reader & Revision History Modal
  const [readingArticle, setReadingArticle] = useState<KnowledgeArticle | null>(null);
  const [expandedRevisionId, setExpandedRevisionId] = useState<string | null>(null);

  // ── Tab 2: Cloud Storage OAuth Vault State ───────────────────────────────
  const [configuringDrive, setConfiguringDrive] = useState<MaskedCloudDriveConfig | null>(null);
  const [driveEnabled, setDriveEnabled] = useState(true);
  const [driveClientId, setDriveClientId] = useState("");
  const [driveClientSecret, setDriveClientSecret] = useState("");
  const [driveAccessToken, setDriveAccessToken] = useState("");
  const [driveRefreshToken, setDriveRefreshToken] = useState("");
  const [driveAccountEmail, setDriveAccountEmail] = useState("");
  const [driveRootPath, setDriveRootPath] = useState("/");
  const [driveCustomEndpoint, setDriveCustomEndpoint] = useState("");
  const [driveScopesText, setDriveScopesText] = useState("");
  const [revealDriveSecret, setRevealDriveSecret] = useState<Record<string, boolean>>({});

  // PKCE S256 Preview Modal
  const [pkceDrive, setPkceDrive] = useState<MaskedCloudDriveConfig | null>(null);
  const [pkceRedirectUri, setPkceRedirectUri] = useState(
    "https://app.masterhrms.com/oauth/callback/google_drive"
  );
  const [pkceResult, setPkceResult] = useState<OAuthPkceStartResult | null>(null);

  // Indexed Cloud Files Filter & Modal
  const [fileProviderFilter, setFileProviderFilter] = useState<"all" | CloudStorageProviderKey>(
    "all"
  );
  const [fileSearch, setFileSearch] = useState("");
  const [indexFileModalOpen, setIndexFileModalOpen] = useState(false);
  const [idxProviderKey, setIdxProviderKey] = useState<CloudStorageProviderKey>("google_drive");
  const [idxExternalFileId, setIdxExternalFileId] = useState("");
  const [idxName, setIdxName] = useState("");
  const [idxWebUrl, setIdxWebUrl] = useState("");
  const [idxFolderPath, setIdxFolderPath] = useState("/HR-SOPs");
  const [idxMimeType, setIdxMimeType] = useState("application/pdf");
  const [idxSizeBytes, setIdxSizeBytes] = useState("245760");

  // ── Tab 3: Expiring File Shares State ────────────────────────────────────
  const [shareStatusFilter, setShareStatusFilter] = useState<"all" | PublicShareStatus>("all");
  const [shareSearch, setShareSearch] = useState("");
  const [createShareOpen, setCreateShareOpen] = useState(false);
  const [shareFileName, setShareFileName] = useState("");
  const [shareFileId, setShareFileId] = useState("");
  const [shareStorageProvider, setShareStorageProvider] = useState("r2");
  const [shareMimeType, setShareMimeType] = useState("application/pdf");
  const [shareSizeBytes, setShareSizeBytes] = useState("0");
  const [shareExpiresInHours, setShareExpiresInHours] = useState("24");
  const [shareMaxDownloads, setShareMaxDownloads] = useState("5");
  const [sharePassword, setSharePassword] = useState("");
  const [showSharePassword, setShowSharePassword] = useState(false);

  // Ephemeral one-time share token display (NEVER persisted or cached; cleared on close)
  const [oneTimeShare, setOneTimeShare] = useState<OneTimeShareBundle | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Destructive Revoke Confirmation Modal
  const [revokeTarget, setRevokeTarget] = useState<SafePublicShareSummary | null>(null);

  // ── Queries ──────────────────────────────────────────────────────────────

  const {
    data: categories = [],
    isLoading: categoriesLoading,
    refetch: refetchCategories,
  } = useQuery<KnowledgeCategory[]>({
    queryKey: ["knowledge-base-categories"],
    queryFn: async () => {
      try {
        const res = await api.get<any>("/knowledge-base/categories");
        const raw = res?.data || res || {};
        return Array.isArray(raw?.categories) ? raw.categories : Array.isArray(raw) ? raw : [];
      } catch {
        return [];
      }
    },
    staleTime: 15000,
  });

  const {
    data: articles = [],
    isLoading: articlesLoading,
    refetch: refetchArticles,
  } = useQuery<KnowledgeArticle[]>({
    queryKey: ["knowledge-base-articles"],
    queryFn: async () => {
      try {
        // Fixed legacy double /api prefix bug: api client already resolves /api base
        const res = await api.get<any>("/knowledge-base/articles");
        const raw = res?.data || res || {};
        return Array.isArray(raw?.articles)
          ? raw.articles
          : Array.isArray(raw?.data)
            ? raw.data
            : Array.isArray(raw)
              ? raw
              : [];
      } catch {
        return [];
      }
    },
    staleTime: 5000,
  });

  const {
    data: revisions = [],
    isLoading: revisionsLoading,
    refetch: refetchRevisions,
  } = useQuery<KbArticleRevision[]>({
    queryKey: ["knowledge-base-article-revisions", readingArticle?.id],
    enabled: Boolean(readingArticle?.id),
    queryFn: async () => {
      if (!readingArticle?.id) return [];
      try {
        const res = await api.get<any>(`/knowledge-base/articles/${readingArticle.id}/revisions`);
        const raw = res?.data || res || {};
        return Array.isArray(raw?.revisions) ? raw.revisions : Array.isArray(raw) ? raw : [];
      } catch {
        return [];
      }
    },
    staleTime: 3000,
  });

  const {
    data: cloudDrives = [],
    isLoading: drivesLoading,
    error: drivesError,
    refetch: refetchDrives,
  } = useQuery<MaskedCloudDriveConfig[]>({
    queryKey: ["tenant-storage-cloud-drives"],
    queryFn: async () => {
      const res = await api.get<any>("/tenant/storage/cloud-drives");
      const raw = res?.data || res || {};
      return Array.isArray(raw?.providers) ? raw.providers : Array.isArray(raw) ? raw : [];
    },
    retry: false,
    staleTime: 10000,
  });

  const {
    data: indexedFiles = [],
    isLoading: filesLoading,
    refetch: refetchFiles,
  } = useQuery<IndexedCloudFile[]>({
    queryKey: ["tenant-storage-cloud-drive-files"],
    queryFn: async () => {
      try {
        const res = await api.get<any>("/tenant/storage/cloud-drives/files");
        const raw = res?.data || res || {};
        return Array.isArray(raw?.files) ? raw.files : Array.isArray(raw) ? raw : [];
      } catch {
        return [];
      }
    },
    retry: false,
    staleTime: 5000,
  });

  const {
    data: shares = [],
    isLoading: sharesLoading,
    error: sharesError,
    refetch: refetchShares,
  } = useQuery<SafePublicShareSummary[]>({
    queryKey: ["tenant-storage-shares"],
    queryFn: async () => {
      const res = await api.get<any>("/tenant/storage/shares");
      const raw = res?.data || res || {};
      return Array.isArray(raw?.shares) ? raw.shares : Array.isArray(raw) ? raw : [];
    },
    retry: false,
    staleTime: 5000,
  });

  // ── Derived Metrics & Filtered Views ─────────────────────────────────────

  const publishedCount = useMemo(
    () => articles.filter((a) => a.status === "PUBLISHED").length,
    [articles]
  );
  const draftCount = useMemo(
    () => articles.filter((a) => a.status === "DRAFT").length,
    [articles]
  );
  const connectedDrivesCount = useMemo(
    () => cloudDrives.filter((d) => d.connected).length,
    [cloudDrives]
  );
  const configuredDrivesCount = useMemo(
    () => cloudDrives.filter((d) => d.configured).length,
    [cloudDrives]
  );
  const activeSharesCount = useMemo(
    () => shares.filter((s) => s.status === "active").length,
    [shares]
  );

  const filteredArticles = useMemo(() => {
    const q = articleSearch.trim().toLowerCase();
    return articles.filter((a) => {
      if (selectedCategoryFilter !== "all" && a.categoryId !== selectedCategoryFilter) return false;
      if (selectedStatusFilter !== "ALL" && a.status !== selectedStatusFilter) return false;
      if (!q) return true;
      const catName = a.categoryName || a.category?.name || "";
      return (
        a.title?.toLowerCase().includes(q) ||
        a.summary?.toLowerCase().includes(q) ||
        a.content?.toLowerCase().includes(q) ||
        catName.toLowerCase().includes(q) ||
        (Array.isArray(a.tags) && a.tags.some((t) => t.toLowerCase().includes(q)))
      );
    });
  }, [articles, articleSearch, selectedCategoryFilter, selectedStatusFilter]);

  const filteredIndexedFiles = useMemo(() => {
    const q = fileSearch.trim().toLowerCase();
    return indexedFiles.filter((f) => {
      if (fileProviderFilter !== "all" && f.providerKey !== fileProviderFilter) return false;
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) ||
        f.folderPath.toLowerCase().includes(q) ||
        f.mimeType.toLowerCase().includes(q) ||
        f.externalFileId.toLowerCase().includes(q)
      );
    });
  }, [indexedFiles, fileProviderFilter, fileSearch]);

  const filteredShares = useMemo(() => {
    const q = shareSearch.trim().toLowerCase();
    return shares.filter((s) => {
      if (shareStatusFilter !== "all" && s.status !== shareStatusFilter) return false;
      if (!q) return true;
      return (
        s.fileName.toLowerCase().includes(q) ||
        s.storageProvider.toLowerCase().includes(q) ||
        (s.fileId && s.fileId.toLowerCase().includes(q))
      );
    });
  }, [shares, shareStatusFilter, shareSearch]);

  // Keep readingArticle synced with latest articles list after edits/votes/rollbacks
  const liveReadingArticle = useMemo(() => {
    if (!readingArticle) return null;
    return articles.find((a) => a.id === readingArticle.id) || readingArticle;
  }, [articles, readingArticle]);

  // ── Modal Open Helpers ───────────────────────────────────────────────────

  const openCreateArticle = () => {
    setEditingArticle(null);
    setArtTitle("");
    setArtCategoryId(categories[0]?.id || "");
    setArtStatus("PUBLISHED");
    setArtSummary("");
    setArtContent("");
    setArtTags("");
    setArtChangeNote("Initial version");
    setArticleDialogOpen(true);
  };

  const openEditArticle = (article: KnowledgeArticle) => {
    setEditingArticle(article);
    setArtTitle(article.title || "");
    setArtCategoryId(article.categoryId || categories[0]?.id || "");
    setArtStatus(article.status || "PUBLISHED");
    setArtSummary(article.summary || "");
    setArtContent(article.content || "");
    setArtTags(Array.isArray(article.tags) ? article.tags.join(", ") : "");
    setArtChangeNote("");
    setArticleDialogOpen(true);
  };

  const openConfigureDrive = (drive: MaskedCloudDriveConfig) => {
    setConfiguringDrive(drive);
    setDriveEnabled(drive.configured ? drive.enabled : true);
    setDriveClientId(drive.clientId || "");
    setDriveClientSecret("");
    setDriveAccessToken("");
    setDriveRefreshToken("");
    setDriveAccountEmail(drive.accountEmail || "");
    setDriveRootPath(drive.rootFolderPath || "/");
    setDriveCustomEndpoint(drive.customEndpointUrl || "");
    setDriveScopesText(
      (drive.scopes?.length ? drive.scopes : drive.defaultScopes || []).join(", ")
    );
    setRevealDriveSecret({});
  };

  const openPkceModal = (drive: MaskedCloudDriveConfig) => {
    setPkceDrive(drive);
    setPkceResult(null);
    if (typeof window !== "undefined" && window.location.protocol === "https:") {
      setPkceRedirectUri(`${window.location.origin}/oauth/callback/${drive.providerKey}`);
    } else {
      setPkceRedirectUri(`https://app.masterhrms.com/oauth/callback/${drive.providerKey}`);
    }
  };

  const openCreateShareEmpty = () => {
    setShareFileName("");
    setShareFileId("");
    setShareStorageProvider("r2");
    setShareMimeType("application/pdf");
    setShareSizeBytes("0");
    setShareExpiresInHours("24");
    setShareMaxDownloads("5");
    setSharePassword("");
    setShowSharePassword(false);
    setCreateShareOpen(true);
  };

  const openShareForCloudFile = (file: IndexedCloudFile) => {
    setShareFileName(file.name);
    setShareFileId(file.externalFileId);
    setShareStorageProvider(file.providerKey);
    setShareMimeType(file.mimeType || "application/octet-stream");
    setShareSizeBytes(String(file.sizeBytes || 0));
    setShareExpiresInHours("24");
    setShareMaxDownloads("5");
    setSharePassword("");
    setShowSharePassword(false);
    setCreateShareOpen(true);
  };

  const copyToClipboard = async (value: string, fieldKey: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(fieldKey);
      toast.success("Copied to clipboard.");
      setTimeout(() => setCopiedField((prev) => (prev === fieldKey ? null : prev)), 2000);
    } catch {
      toast.error("Unable to access clipboard.");
    }
  };

  // ── Mutations ────────────────────────────────────────────────────────────

  const createCategoryMutation = useMutation({
    mutationFn: async () => {
      return api.post<any>("/knowledge-base/categories", {
        name: newCategoryName.trim(),
        description: newCategoryDesc.trim() || undefined,
      });
    },
    onSuccess: () => {
      toast.success("Knowledge Base category created.");
      setCategoryDialogOpen(false);
      setNewCategoryName("");
      setNewCategoryDesc("");
      qc.invalidateQueries({ queryKey: ["knowledge-base-categories"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to create category.");
    },
  });

  const saveArticleMutation = useMutation({
    mutationFn: async () => {
      const tags = artTags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);

      const payload = {
        categoryId: artCategoryId || categories[0]?.id,
        title: artTitle.trim(),
        summary: artSummary.trim() || undefined,
        content: artContent.trim(),
        tags,
        status: artStatus,
        changeNote: artChangeNote.trim() || undefined,
      };

      if (editingArticle) {
        return api.put<any>(`/knowledge-base/articles/${editingArticle.id}`, payload);
      }
      return api.post<any>("/knowledge-base/articles", payload);
    },
    onSuccess: (res) => {
      const raw = res?.data || res || {};
      toast.success(
        editingArticle
          ? `Article updated (${raw?.revision?.versionLabel || "new revision recorded"}).`
          : `SOP article published (${raw?.revision?.versionLabel || "v1"}).`
      );
      setArticleDialogOpen(false);
      setEditingArticle(null);
      qc.invalidateQueries({ queryKey: ["knowledge-base-articles"] });
      if (readingArticle?.id) {
        qc.invalidateQueries({ queryKey: ["knowledge-base-article-revisions", readingArticle.id] });
      }
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to save knowledge base article.");
    },
  });

  const rollbackRevisionMutation = useMutation({
    mutationFn: async ({ articleId, revisionId }: { articleId: string; revisionId: string }) => {
      return api.post<any>(`/knowledge-base/articles/${articleId}/revisions/${revisionId}/rollback`, {});
    },
    onSuccess: (res) => {
      const raw = res?.data || res || {};
      const restoredLabel = raw?.restoredFrom?.versionLabel || "selected snapshot";
      const newLabel = raw?.revision?.versionLabel || "latest";
      toast.success(`Rolled back to ${restoredLabel} (recorded as ${newLabel}).`);
      if (raw?.article) {
        setReadingArticle(raw.article);
      }
      qc.invalidateQueries({ queryKey: ["knowledge-base-articles"] });
      refetchRevisions();
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to rollback article revision.");
    },
  });

  const voteArticleMutation = useMutation({
    mutationFn: async ({ articleId, helpful }: { articleId: string; helpful: boolean }) => {
      return api.post<any>(`/knowledge-base/articles/${articleId}/vote`, { helpful });
    },
    onSuccess: (res, vars) => {
      const raw = res?.data || res || {};
      const ratioPct =
        typeof raw?.helpfulRatio === "number" ? ` (${Math.round(raw.helpfulRatio * 100)}% helpful)` : "";
      toast.success(
        `${vars.helpful ? "Marked helpful" : "Marked not helpful"}${ratioPct}.`
      );
      if (raw?.article && readingArticle?.id === vars.articleId) {
        setReadingArticle(raw.article);
      }
      qc.invalidateQueries({ queryKey: ["knowledge-base-articles"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to record article vote.");
    },
  });

  const saveDriveMutation = useMutation({
    mutationFn: async () => {
      if (!configuringDrive) return;
      const scopes = driveScopesText
        .split(/[,\s]+/)
        .map((s) => s.trim())
        .filter(Boolean);

      // IMPORTANT: Omit blank secret fields so backend preserves existing Vault-encrypted secrets
      const payload: Record<string, any> = {
        enabled: driveEnabled,
        clientId: driveClientId.trim(),
        accountEmail: driveAccountEmail.trim() || null,
        rootFolderPath: driveRootPath.trim() || "/",
        customEndpointUrl: driveCustomEndpoint.trim() || null,
        scopes,
      };
      if (driveClientSecret.trim()) payload.clientSecret = driveClientSecret.trim();
      if (driveAccessToken.trim()) payload.accessToken = driveAccessToken.trim();
      if (driveRefreshToken.trim()) payload.refreshToken = driveRefreshToken.trim();

      return api.put<any>(`/tenant/storage/cloud-drives/${configuringDrive.providerKey}`, payload);
    },
    onSuccess: () => {
      toast.success(`${configuringDrive?.name || "Cloud drive"} OAuth Vault configuration saved.`);
      setConfiguringDrive(null);
      setDriveClientSecret("");
      setDriveAccessToken("");
      setDriveRefreshToken("");
      setRevealDriveSecret({});
      qc.invalidateQueries({ queryKey: ["tenant-storage-cloud-drives"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to save cloud drive OAuth settings.");
    },
  });

  const pkceStartMutation = useMutation({
    mutationFn: async () => {
      if (!pkceDrive) return null;
      const res = await api.post<any>(
        `/tenant/storage/cloud-drives/${pkceDrive.providerKey}/oauth-start`,
        {
          redirectUri: pkceRedirectUri.trim(),
        }
      );
      return (res?.data || res || {}) as OAuthPkceStartResult;
    },
    onSuccess: (data) => {
      if (data) {
        setPkceResult(data);
        toast.success("Generated PKCE S256 OAuth URL with signed anti-CSRF state.");
      }
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to generate PKCE OAuth authorization URL.");
    },
  });

  const indexCloudFileMutation = useMutation({
    mutationFn: async () => {
      const parsedSize = Number(idxSizeBytes);
      return api.post<any>(`/tenant/storage/cloud-drives/${idxProviderKey}/files`, {
        externalFileId: idxExternalFileId.trim(),
        name: idxName.trim(),
        webUrl: idxWebUrl.trim(),
        folderPath: idxFolderPath.trim() || "/",
        mimeType: idxMimeType.trim() || "application/octet-stream",
        sizeBytes: Number.isFinite(parsedSize) && parsedSize >= 0 ? parsedSize : 0,
      });
    },
    onSuccess: () => {
      toast.success("Cloud file indexed for cross-cloud search.");
      setIndexFileModalOpen(false);
      setIdxExternalFileId("");
      setIdxName("");
      setIdxWebUrl("");
      qc.invalidateQueries({ queryKey: ["tenant-storage-cloud-drive-files"] });
      qc.invalidateQueries({ queryKey: ["tenant-storage-cloud-drives"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to index cloud file link.");
    },
  });

  const createShareMutation = useMutation({
    mutationFn: async () => {
      const parsedHours = Number(shareExpiresInHours);
      const parsedMax = shareMaxDownloads.trim() ? Number(shareMaxDownloads) : null;
      const parsedSize = Number(shareSizeBytes);

      const res = await api.post<any>("/tenant/storage/shares", {
        fileName: shareFileName.trim(),
        fileId: shareFileId.trim() || undefined,
        storageProvider: shareStorageProvider,
        mimeType: shareMimeType.trim() || "application/octet-stream",
        sizeBytes: Number.isFinite(parsedSize) && parsedSize >= 0 ? parsedSize : 0,
        expiresInHours: Number.isFinite(parsedHours) && parsedHours > 0 ? parsedHours : 24,
        maxDownloads:
          parsedMax !== null && Number.isInteger(parsedMax) && parsedMax >= 1 ? parsedMax : null,
        password: sharePassword.length > 0 ? sharePassword : undefined,
      });
      const raw = res?.data || res || {};
      return {
        share: raw.share as SafePublicShareSummary,
        token: String(raw.token || ""),
        shareUrl: String(raw.shareUrl || ""),
      } as OneTimeShareBundle;
    },
    onSuccess: (created) => {
      setCreateShareOpen(false);
      setShareFileName("");
      setShareFileId("");
      setSharePassword("");
      setShowSharePassword(false);
      // Display raw token ONCE in ephemeral state (never cached in storage or query cache)
      setOneTimeShare(created);
      qc.invalidateQueries({ queryKey: ["tenant-storage-shares"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to create expiring file share.");
    },
  });

  const revokeShareMutation = useMutation({
    mutationFn: async (shareId: string) => {
      return api.post<any>(`/tenant/storage/shares/${shareId}/revoke`, {});
    },
    onSuccess: () => {
      toast.success("Public file share link revoked immediately (HTTP 410 Gone).");
      setRevokeTarget(null);
      qc.invalidateQueries({ queryKey: ["tenant-storage-shares"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to revoke file share link.");
    },
  });

  const handleRefreshAll = () => {
    refetchCategories();
    refetchArticles();
    refetchDrives();
    refetchFiles();
    refetchShares();
    toast.info("Refreshing Knowledge Base & Cloud Storage Vault...");
  };

  const storageAccessErrorMessage =
    (drivesError as any)?.message || (sharesError as any)?.message || null;

  const fullOneTimeShareUrl = useMemo(() => {
    if (!oneTimeShare?.shareUrl) return "";
    if (oneTimeShare.shareUrl.startsWith("http")) return oneTimeShare.shareUrl;
    if (typeof window !== "undefined") {
      return `${window.location.origin}${oneTimeShare.shareUrl}`;
    }
    return oneTimeShare.shareUrl;
  }, [oneTimeShare]);

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Knowledge Base & Cloud Storage Vault"
        description="Publish versioned SOP manuals with one-click revision rollback, manage 4-provider Cloud Drive OAuth Vault connectors, and govern expiring password-protected file shares."
        icon={BookOpen}
        badge={
          <Badge variant="soft" className="text-[11px] font-mono">
            SOP + OAuth Vault
          </Badge>
        }
        actions={
          <>
            <Button type="button" size="sm" variant="outline" onClick={handleRefreshAll}>
              <RefreshCw className="size-3.5" /> Refresh
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={openCreateShareEmpty}
            >
              <Link2 className="size-3.5 text-primary" /> Create Expiring Share
            </Button>
            <Button type="button" size="sm" variant="primary" onClick={openCreateArticle}>
              <Plus className="size-3.5" /> New SOP Article
            </Button>
          </>
        }
      />

      {/* 4 KPI StatCards */}
      <StatsOverviewGrid columns={4}>
        <StatCard
          title="Published SOP Articles"
          value={publishedCount}
          icon={BookOpen}
          variant="primary"
          isLoading={articlesLoading}
          description={`${articles.length} total (${draftCount} drafts)`}
        />
        <StatCard
          title="Connected Cloud Drives"
          value={`${connectedDrivesCount} / ${cloudDrives.length || 4}`}
          icon={Cloud}
          variant="success"
          isLoading={drivesLoading}
          description={`${configuredDrivesCount} Vault-configured OAuth apps`}
        />
        <StatCard
          title="Active Expiring Shares"
          value={activeSharesCount}
          icon={Link2}
          variant="warning"
          isLoading={sharesLoading}
          description={`${shares.length} total tracked share links`}
        />
        <StatCard
          title="Indexed Cloud Files"
          value={indexedFiles.length}
          icon={FolderSync}
          variant="info"
          isLoading={filesLoading}
          description="Unified cross-cloud searchable index"
        />
      </StatsOverviewGrid>

      {/* Main 3-Tab Workspace */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList
          aria-label="Knowledge Base and Cloud Storage Vault sections"
          className="flex w-full justify-start flex-nowrap overflow-x-auto h-auto p-1 gap-1"
        >
          <TabsTrigger
            value="articles"
            className="shrink-0 gap-1.5 rounded-lg border-b-2 border-transparent data-[state=active]:border-b-2 data-[state=active]:border-primary"
          >
            <BookOpen className="size-3.5" />
            <span>Knowledge Base & Revisions</span>
            <Badge variant="soft" className="text-[10px] px-1.5 py-0">
              {articles.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger
            value="drives"
            className="shrink-0 gap-1.5 rounded-lg border-b-2 border-transparent data-[state=active]:border-b-2 data-[state=active]:border-primary"
          >
            <Cloud className="size-3.5" />
            <span>Cloud Storage OAuth Vault (4 Drives)</span>
            <Badge variant="success" className="text-[10px] px-1.5 py-0">
              {cloudDrives.length || 4}
            </Badge>
          </TabsTrigger>
          <TabsTrigger
            value="shares"
            className="shrink-0 gap-1.5 rounded-lg border-b-2 border-transparent data-[state=active]:border-b-2 data-[state=active]:border-primary"
          >
            <Link2 className="size-3.5" />
            <span>Expiring File Shares</span>
            <Badge variant={activeSharesCount > 0 ? "warning" : "secondary"} className="text-[10px] px-1.5 py-0">
              {shares.length}
            </Badge>
          </TabsTrigger>
        </TabsList>

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* TAB 1: KNOWLEDGE BASE & REVISIONS                                   */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        <TabsContent value="articles" className="space-y-4">
          <Card className="p-4">
            <search
              aria-label="Search and filter knowledge base articles"
              className="flex flex-col lg:flex-row lg:items-center justify-between gap-3"
            >
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
                <div className="relative flex-1 max-w-md">
                  <Search className="size-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                  <Input
                    type="search"
                    aria-label="Search procedures, policies, and tags"
                    placeholder="Search procedures, policies, tags..."
                    value={articleSearch}
                    onChange={(e) => setArticleSearch(e.target.value)}
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    className="pl-8 h-9 text-xs"
                  />
                </div>

                <Select
                  value={selectedCategoryFilter}
                  onValueChange={setSelectedCategoryFilter}
                >
                  <SelectTrigger
                    aria-label="Filter by category"
                    className="h-9 w-full sm:w-[210px] text-xs"
                  >
                    <SelectValue placeholder="All Categories" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Categories ({categories.length})</SelectItem>
                    {categories.map((cat) => (
                      <SelectItem key={cat.id} value={cat.id}>
                        {cat.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(["ALL", "PUBLISHED", "DRAFT", "ARCHIVED"] as const).map((st) => (
                    <Button
                      key={st}
                      type="button"
                      size="xs"
                      variant={selectedStatusFilter === st ? "primary" : "outline"}
                      onClick={() => setSelectedStatusFilter(st)}
                    >
                      {st === "ALL" ? "All" : st.charAt(0) + st.slice(1).toLowerCase()}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setCategoryDialogOpen(true)}
                >
                  <FolderPlus className="size-3.5" /> Add Category
                </Button>
                <Button type="button" size="sm" variant="primary" onClick={openCreateArticle}>
                  <Plus className="size-3.5" /> New Article
                </Button>
              </div>
            </search>
          </Card>

          {articlesLoading || categoriesLoading ? (
            <Card className="p-12 text-center">
              <Loader2 className="size-7 animate-spin mx-auto text-primary" />
              <p className="text-xs text-muted-foreground mt-2">
                Loading versioned Knowledge Base articles...
              </p>
            </Card>
          ) : filteredArticles.length === 0 ? (
            <Card className="p-12 text-center space-y-3">
              <FileText className="size-8 mx-auto text-muted-foreground" />
              <div>
                <p className="text-sm font-semibold text-foreground">
                  No knowledge base articles match your filters
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  Publish your first SOP article to track immutable SHA-256 revision history and helpfulness votes.
                </p>
              </div>
              <Button type="button" size="sm" variant="primary" onClick={openCreateArticle}>
                <Plus className="size-3.5" /> Publish First SOP Article
              </Button>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredArticles.map((article) => {
                const catLabel =
                  article.categoryName ||
                  article.category?.name ||
                  categories.find((c) => c.id === article.categoryId)?.name ||
                  "General SOP";
                return (
                  <Card key={article.id} className="flex flex-col justify-between">
                    <CardHeader className="p-4 pb-2 space-y-2">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <Badge variant="soft" className="text-[10px] gap-1">
                          <BookOpen className="size-3" /> {catLabel}
                        </Badge>
                        <Badge
                          variant={
                            article.status === "PUBLISHED"
                              ? "success"
                              : article.status === "DRAFT"
                                ? "warning"
                                : "secondary"
                          }
                          className="text-[10px]"
                        >
                          {article.status}
                        </Badge>
                      </div>
                      <CardTitle className="text-base font-bold leading-snug">
                        {article.title}
                      </CardTitle>
                    </CardHeader>

                    <CardContent className="px-4 pb-3 space-y-3 text-xs">
                      <p className="text-muted-foreground line-clamp-3 leading-relaxed">
                        {article.summary || article.content || "Organizational SOP document."}
                      </p>

                      {Array.isArray(article.tags) && article.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {article.tags.slice(0, 4).map((tag) => (
                            <Badge key={tag} variant="outline" className="text-[10px] px-1.5 py-0">
                              {tag}
                            </Badge>
                          ))}
                        </div>
                      )}

                      <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1 border-t border-border/60">
                        <span>Updated {formatDateTime(article.updatedAt || article.createdAt)}</span>
                        <span className="font-mono">{article.viewCount || 0} views</span>
                      </div>
                    </CardContent>

                    <CardFooter className="px-4 py-3 border-t border-border/70 bg-muted/10 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          size="xs"
                          variant="ghost"
                          aria-label={`Mark ${article.title} helpful`}
                          disabled={voteArticleMutation.isPending}
                          onClick={() =>
                            voteArticleMutation.mutate({ articleId: article.id, helpful: true })
                          }
                          className="gap-1 text-emerald-600 hover:text-emerald-700"
                        >
                          <ThumbsUp className="size-3" /> {article.helpfulCount || 0}
                        </Button>
                        <Button
                          type="button"
                          size="xs"
                          variant="ghost"
                          aria-label={`Mark ${article.title} not helpful`}
                          disabled={voteArticleMutation.isPending}
                          onClick={() =>
                            voteArticleMutation.mutate({ articleId: article.id, helpful: false })
                          }
                          className="gap-1 text-rose-600 hover:text-rose-700"
                        >
                          <ThumbsDown className="size-3" /> {article.notHelpfulCount || 0}
                        </Button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          onClick={() => openEditArticle(article)}
                        >
                          <Pencil className="size-3" /> Edit
                        </Button>
                        <Button
                          type="button"
                          size="xs"
                          variant="soft"
                          onClick={() => {
                            setExpandedRevisionId(null);
                            setReadingArticle(article);
                          }}
                        >
                          <History className="size-3" /> Read & History
                          <ArrowRight className="size-3" />
                        </Button>
                      </div>
                    </CardFooter>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* TAB 2: CLOUD STORAGE OAUTH VAULT (4 DRIVES) + INDEXED FILES         */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        <TabsContent value="drives" className="space-y-6">
          {storageAccessErrorMessage && (
            <Alert variant="ghost-warning">
              <AlertTitle className="flex items-center gap-1.5">
                <ShieldAlert className="size-4" /> Storage Administrator Access Notice
              </AlertTitle>
              <AlertDescription>{storageAccessErrorMessage}</AlertDescription>
            </Alert>
          )}

          {/* 4-Provider Cloud Drive Grid */}
          {drivesLoading ? (
            <Card className="p-12 text-center">
              <Loader2 className="size-7 animate-spin mx-auto text-primary" />
              <p className="text-xs text-muted-foreground mt-2">
                Loading 4-Provider Cloud Storage OAuth Vault...
              </p>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {cloudDrives.map((drive) => (
                <Card key={drive.providerKey} className="flex flex-col justify-between">
                  <CardHeader className="p-4 pb-3 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="size-10 rounded-xl bg-primary/10 text-primary border border-primary/20 grid place-items-center shrink-0">
                          <Cloud className="size-5" />
                        </div>
                        <div className="min-w-0">
                          <CardTitle className="text-base font-bold truncate">{drive.name}</CardTitle>
                          <p className="text-[11px] font-mono text-muted-foreground">
                            {drive.providerKey} · Root: {drive.rootFolderPath || "/"}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Badge
                          variant={
                            drive.connected
                              ? "success"
                              : drive.configured
                                ? "info"
                                : "outline"
                          }
                          className="text-[10px]"
                        >
                          {drive.connected
                            ? "Connected"
                            : drive.configured
                              ? "OAuth Configured"
                              : "Not Configured"}
                        </Badge>
                      </div>
                    </div>
                    <CardDescription className="text-xs leading-relaxed">
                      {drive.description}
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="px-4 pb-3 space-y-3 text-xs">
                    <div className="grid grid-cols-2 gap-2 rounded-lg border border-border/70 bg-muted/25 p-3">
                      <div>
                        <p className="text-[10px] text-muted-foreground uppercase tracking-wider">
                          Linked Account
                        </p>
                        <p className="font-medium text-foreground truncate mt-0.5">
                          {drive.accountEmail || "Not linked"}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-muted-foreground uppercase tracking-wider">
                          Indexed Files
                        </p>
                        <p className="font-mono font-semibold text-foreground mt-0.5">
                          {drive.syncedFileCount} file(s)
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge
                        variant={drive.hasClientSecret ? "success" : "outline"}
                        className="text-[10px] font-mono gap-1"
                      >
                        <Lock className="size-2.5" />
                        Secret: {drive.hasClientSecret ? drive.maskedClientSecret || "Stored" : "Unset"}
                      </Badge>
                      <Badge
                        variant={drive.hasAccessToken ? "success" : "outline"}
                        className="text-[10px] font-mono"
                      >
                        Access: {drive.hasAccessToken ? drive.maskedAccessToken || "Stored" : "Unset"}
                      </Badge>
                      <Badge
                        variant={drive.hasRefreshToken ? "info" : "outline"}
                        className="text-[10px] font-mono"
                      >
                        Refresh: {drive.hasRefreshToken ? drive.maskedRefreshToken || "Stored" : "Unset"}
                      </Badge>
                    </div>

                    {drive.customEndpointUrl && (
                      <p className="text-[11px] font-mono text-muted-foreground truncate flex items-center gap-1">
                        <Globe className="size-3 text-sky-600 shrink-0" />
                        {drive.customEndpointUrl}
                      </p>
                    )}
                  </CardContent>

                  <CardFooter className="px-4 py-3 border-t border-border/70 bg-muted/10 flex flex-wrap items-center justify-between gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => openConfigureDrive(drive)}
                    >
                      <KeyRound className="size-3.5" /> Configure OAuth
                    </Button>
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="soft"
                        onClick={() => openPkceModal(drive)}
                      >
                        <ShieldCheck className="size-3.5" /> Preview PKCE S256 Auth
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setIdxProviderKey(drive.providerKey);
                          setIndexFileModalOpen(true);
                        }}
                      >
                        <FilePlus2 className="size-3.5" /> Index File
                      </Button>
                    </div>
                  </CardFooter>
                </Card>
              ))}
            </div>
          )}

          {/* Cross-Cloud Indexed Files Table */}
          <Card>
            <CardHeader className="p-4 border-b bg-muted/20 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <FolderSync className="size-4 text-primary" /> Indexed Cross-Cloud Files
                </CardTitle>
                <CardDescription className="text-xs">
                  SSRF-validated file links indexed across Google Drive, Microsoft OneDrive, Dropbox, and Box.
                </CardDescription>
              </div>
              <search
                aria-label="Search indexed cloud files"
                className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
              >
                <div className="relative min-w-[200px]">
                  <Search className="size-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                  <Input
                    type="search"
                    aria-label="Search indexed cloud files"
                    placeholder="Search indexed files..."
                    value={fileSearch}
                    onChange={(e) => setFileSearch(e.target.value)}
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    className="pl-8 h-8 text-xs"
                  />
                </div>
                <Select
                  value={fileProviderFilter}
                  onValueChange={(v) => setFileProviderFilter(v as any)}
                >
                  <SelectTrigger aria-label="Filter files by cloud drive" className="h-8 w-[160px] text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All 4 Cloud Drives</SelectItem>
                    <SelectItem value="google_drive">Google Drive</SelectItem>
                    <SelectItem value="onedrive">Microsoft OneDrive</SelectItem>
                    <SelectItem value="dropbox">Dropbox</SelectItem>
                    <SelectItem value="box">Box</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={() => setIndexFileModalOpen(true)}
                >
                  <FilePlus2 className="size-3.5" /> Index Cloud File
                </Button>
              </search>
            </CardHeader>

            <CardContent className="p-4">
              <div
                tabIndex={0}
                role="region"
                aria-labelledby="indexed-cloud-files-caption"
                className="overflow-x-auto max-h-[420px] overflow-y-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <table className="w-full text-left border-collapse text-xs">
                  <caption id="indexed-cloud-files-caption" className="sr-only">
                    Indexed cloud drive files across Google Drive, OneDrive, Dropbox, and Box
                  </caption>
                  <thead className="sticky top-0 z-10 bg-muted/95 backdrop-blur-xs border-b border-border/80">
                    <tr>
                      <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        File Name
                      </th>
                      <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Drive Provider
                      </th>
                      <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Folder Path
                      </th>
                      <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        MIME / Size
                      </th>
                      <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Indexed At
                      </th>
                      <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap text-right">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {filesLoading ? (
                      <tr>
                        <td colSpan={6} className="p-8 text-center text-muted-foreground">
                          <Loader2 className="size-5 animate-spin mx-auto mb-2 text-primary" />
                          Loading indexed cloud files...
                        </td>
                      </tr>
                    ) : filteredIndexedFiles.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-8 text-center text-muted-foreground">
                          No cloud files indexed yet. Click &ldquo;Index Cloud File&rdquo; to register an SSRF-verified link.
                        </td>
                      </tr>
                    ) : (
                      filteredIndexedFiles.map((file) => (
                        <tr key={file.id} className="hover:bg-muted/40 transition-colors">
                          <td className="p-3">
                            <div className="flex items-center gap-2 min-w-[180px]">
                              {(() => {
                                const canonicalKind = resolveCanonicalFileKind(file.mimeType || file.name);
                                return canonicalKind ? (
                                  <CanonicalFileIcon kind={canonicalKind} className="size-4 shrink-0" />
                                ) : (
                                  <FileText className="size-4 text-primary shrink-0" />
                                );
                              })()}
                              <div className="min-w-0">
                                {isSafeHttpUrl(file.webUrl) ? (
                                  <a
                                    href={file.webUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="font-semibold text-foreground hover:text-primary hover:underline inline-flex items-center gap-1"
                                  >
                                    <span className="truncate max-w-[220px]">{file.name}</span>
                                    <ExternalLink className="size-3 shrink-0" />
                                  </a>
                                ) : (
                                  <span className="font-semibold text-foreground">{file.name}</span>
                                )}
                                <p className="text-[10px] font-mono text-muted-foreground truncate">
                                  ID: {file.externalFileId}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="p-3 whitespace-nowrap">
                            <Badge variant="soft" className="text-[10px]">
                              {formatProviderName(file.providerKey)}
                            </Badge>
                          </td>
                          <td className="p-3 font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                            {file.folderPath}
                          </td>
                          <td className="p-3 whitespace-nowrap text-muted-foreground">
                            <span className="font-mono text-[11px]">{file.mimeType}</span>
                            <span className="block text-[10px]">{formatBytes(file.sizeBytes)}</span>
                          </td>
                          <td className="p-3 whitespace-nowrap text-muted-foreground text-[11px]">
                            {formatDateTime(file.updatedAt || file.indexedAt)}
                          </td>
                          <td className="p-3 whitespace-nowrap text-right">
                            <Button
                              type="button"
                              size="xs"
                              variant="outline"
                              onClick={() => openShareForCloudFile(file)}
                            >
                              <Link2 className="size-3" /> Create Share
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

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* TAB 3: EXPIRING FILE SHARES                                         */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        <TabsContent value="shares" className="space-y-4">
          {storageAccessErrorMessage && (
            <Alert variant="ghost-warning">
              <AlertTitle className="flex items-center gap-1.5">
                <ShieldAlert className="size-4" /> Storage Administrator Access Notice
              </AlertTitle>
              <AlertDescription>{storageAccessErrorMessage}</AlertDescription>
            </Alert>
          )}

          <Card>
            <CardHeader className="p-4 border-b bg-muted/20 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <Link2 className="size-4 text-primary" /> Expiring Password-Protected File Shares
                </CardTitle>
                <CardDescription className="text-xs">
                  Tokens are SHA-256 hashed at rest and passwords use salted scrypt; raw links are displayed once at creation.
                </CardDescription>
              </div>
              <search
                aria-label="Filter expiring file shares"
                className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
              >
                <div className="relative min-w-[190px]">
                  <Search className="size-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                  <Input
                    type="search"
                    aria-label="Search file shares"
                    placeholder="Search file name..."
                    value={shareSearch}
                    onChange={(e) => setShareSearch(e.target.value)}
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    className="pl-8 h-8 text-xs"
                  />
                </div>
                <Select
                  value={shareStatusFilter}
                  onValueChange={(v) => setShareStatusFilter(v as any)}
                >
                  <SelectTrigger aria-label="Filter shares by status" className="h-8 w-[135px] text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Statuses</SelectItem>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="expired">Expired</SelectItem>
                    <SelectItem value="exhausted">Exhausted</SelectItem>
                    <SelectItem value="revoked">Revoked</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={openCreateShareEmpty}
                >
                  <Plus className="size-3.5" /> Create Expiring Share
                </Button>
              </search>
            </CardHeader>

            <CardContent className="p-4">
              <div
                tabIndex={0}
                role="region"
                aria-labelledby="expiring-shares-table-caption"
                className="overflow-x-auto max-h-[460px] overflow-y-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <table className="w-full text-left border-collapse text-xs">
                  <caption id="expiring-shares-table-caption" className="sr-only">
                    Expiring public file shares with download quotas and revocation controls
                  </caption>
                  <thead className="sticky top-0 z-10 bg-muted/95 backdrop-blur-xs border-b border-border/80">
                    <tr>
                      <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Shared File
                      </th>
                      <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Protection
                      </th>
                      <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Downloads
                      </th>
                      <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Expires At
                      </th>
                      <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Status
                      </th>
                      <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap text-right">
                        Governance
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {sharesLoading ? (
                      <tr>
                        <td colSpan={6} className="p-8 text-center text-muted-foreground">
                          <Loader2 className="size-5 animate-spin mx-auto mb-2 text-primary" />
                          Loading expiring file shares...
                        </td>
                      </tr>
                    ) : filteredShares.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-8 text-center text-muted-foreground">
                          No expiring file share links created yet. Click &ldquo;Create Expiring Share&rdquo; to generate a hashed one-time share token.
                        </td>
                      </tr>
                    ) : (
                      filteredShares.map((share) => (
                        <tr key={share.id} className="hover:bg-muted/40 transition-colors">
                          <td className="p-3">
                            <div className="min-w-[180px]">
                              <p className="font-semibold text-foreground">{share.fileName}</p>
                              <p className="text-[10px] text-muted-foreground font-mono">
                                {formatProviderName(share.storageProvider)} · {share.mimeType} ·{" "}
                                {formatBytes(share.sizeBytes)}
                              </p>
                            </div>
                          </td>
                          <td className="p-3 whitespace-nowrap">
                            {share.requiresPassword ? (
                              <Badge variant="purple" className="text-[10px] gap-1">
                                <Lock className="size-2.5" /> Password Required
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="text-[10px] gap-1">
                                <Unlock className="size-2.5" /> Token Only
                              </Badge>
                            )}
                          </td>
                          <td className="p-3 whitespace-nowrap font-mono text-[11px]">
                            <span className="inline-flex items-center gap-1">
                              <Download className="size-3 text-muted-foreground" />
                              {share.downloadCount} /{" "}
                              {share.maxDownloads === null ? "Unlimited" : share.maxDownloads}
                            </span>
                          </td>
                          <td className="p-3 whitespace-nowrap text-[11px] text-muted-foreground">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="size-3" />
                              {formatDateTime(share.expiresAt)}
                            </span>
                          </td>
                          <td className="p-3 whitespace-nowrap">
                            <Badge
                              variant={
                                share.status === "active"
                                  ? "success"
                                  : share.status === "expired"
                                    ? "warning"
                                    : share.status === "exhausted"
                                      ? "info"
                                      : "destructive"
                              }
                              className="text-[10px] capitalize"
                            >
                              {share.status}
                            </Badge>
                          </td>
                          <td className="p-3 whitespace-nowrap text-right">
                            {share.status === "active" ? (
                              <Button
                                type="button"
                                size="xs"
                                variant="destructive"
                                onClick={() => setRevokeTarget(share)}
                              >
                                <Trash2 className="size-3" /> Revoke Share
                              </Button>
                            ) : (
                              <span className="text-[11px] text-muted-foreground">
                                {share.revokedAt
                                  ? `Revoked ${formatDateTime(share.revokedAt)}`
                                  : "Inactive"}
                              </span>
                            )}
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

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* DIALOG 1: CREATE / EDIT KB ARTICLE                                  */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      <Dialog
        open={articleDialogOpen}
        onOpenChange={(open) => {
          setArticleDialogOpen(open);
          if (!open) setEditingArticle(null);
        }}
      >
        <DialogContent className="sm:max-w-2xl overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <FileText className="size-4 text-primary" />
              {editingArticle ? "Edit SOP Article (Records New Revision)" : "Create New SOP Article"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Content is sanitized server-side against XSS and appended as an immutable SHA-256 versioned revision.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!artTitle.trim() || !artContent.trim()) {
                toast.error("Article title and content are required.");
                return;
              }
              if (!artCategoryId && !categories[0]?.id) {
                toast.error("Select or create a category first.");
                return;
              }
              saveArticleMutation.mutate();
            }}
            className="space-y-4 text-xs"
          >
            <div className="space-y-1">
              <Label htmlFor="kb-art-title" className="text-xs font-semibold">
                Article Title <span aria-hidden="true">*</span>
              </Label>
              <Input
                id="kb-art-title"
                name="title"
                required
                placeholder="e.g., Employee Offboarding & Device Return SOP"
                value={artTitle}
                onChange={(e) => setArtTitle(e.target.value)}
                className="h-9 text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="kb-art-category" className="text-xs font-semibold">
                  Category <span aria-hidden="true">*</span>
                </Label>
                <Select value={artCategoryId} onValueChange={setArtCategoryId}>
                  <SelectTrigger id="kb-art-category" className="h-9 text-xs">
                    <SelectValue placeholder="Choose category..." />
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

              <div className="space-y-1">
                <Label htmlFor="kb-art-status" className="text-xs font-semibold">
                  Publication Status
                </Label>
                <Select value={artStatus} onValueChange={(v) => setArtStatus(v as ArticleStatus)}>
                  <SelectTrigger id="kb-art-status" className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="PUBLISHED">Published</SelectItem>
                    <SelectItem value="DRAFT">Draft</SelectItem>
                    <SelectItem value="ARCHIVED">Archived</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="kb-art-summary" className="text-xs font-semibold">
                Executive Summary
              </Label>
              <Input
                id="kb-art-summary"
                name="summary"
                placeholder="One-line overview shown on directory cards..."
                value={artSummary}
                onChange={(e) => setArtSummary(e.target.value)}
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="kb-art-content" className="text-xs font-semibold">
                SOP Document Body <span aria-hidden="true">*</span>
              </Label>
              <Textarea
                id="kb-art-content"
                name="content"
                required
                placeholder="Write step-by-step procedures, compliance checklists, and escalation contacts..."
                value={artContent}
                onChange={(e) => setArtContent(e.target.value)}
                className="text-xs min-h-[150px]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="kb-art-tags" className="text-xs font-semibold">
                  Tags (comma-separated)
                </Label>
                <Input
                  id="kb-art-tags"
                  name="tags"
                  placeholder="onboarding, compliance, payroll"
                  value={artTags}
                  onChange={(e) => setArtTags(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="kb-art-note" className="text-xs font-semibold">
                  Revision Change Note
                </Label>
                <Input
                  id="kb-art-note"
                  name="changeNote"
                  placeholder="e.g., Added Q4 statutory leave policy update"
                  value={artChangeNote}
                  onChange={(e) => setArtChangeNote(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
            </div>

            <DialogFooter className="gap-2 pt-2 border-t">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setArticleDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                variant="primary"
                disabled={saveArticleMutation.isPending}
              >
                {saveArticleMutation.isPending ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <ShieldCheck className="size-3.5" />
                )}
                {editingArticle ? "Save & Record Revision" : "Publish SOP Article"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* DIALOG 2: CREATE CATEGORY                                           */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      <Dialog open={categoryDialogOpen} onOpenChange={setCategoryDialogOpen}>
        <DialogContent className="sm:max-w-md overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <FolderPlus className="size-4 text-primary" /> New Knowledge Base Category
            </DialogTitle>
            <DialogDescription className="text-xs">
              Organize standard operating procedures by department or compliance domain.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newCategoryName.trim()) {
                toast.error("Category name is required.");
                return;
              }
              createCategoryMutation.mutate();
            }}
            className="space-y-3 text-xs"
          >
            <div className="space-y-1">
              <Label htmlFor="kb-cat-name" className="text-xs font-semibold">
                Category Name <span aria-hidden="true">*</span>
              </Label>
              <Input
                id="kb-cat-name"
                name="name"
                required
                placeholder="e.g., Compliance & ISO 27001"
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="kb-cat-desc" className="text-xs font-semibold">
                Description
              </Label>
              <Textarea
                id="kb-cat-desc"
                name="description"
                placeholder="Brief scope of documents filed under this category..."
                value={newCategoryDesc}
                onChange={(e) => setNewCategoryDesc(e.target.value)}
                className="text-xs min-h-[70px]"
              />
            </div>
            <DialogFooter className="gap-2 pt-2 border-t">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setCategoryDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                variant="primary"
                disabled={createCategoryMutation.isPending}
              >
                {createCategoryMutation.isPending ? "Creating..." : "Create Category"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* DIALOG 3: ARTICLE READER & VERSIONED REVISION HISTORY + ROLLBACK    */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      <Dialog
        open={Boolean(liveReadingArticle)}
        onOpenChange={(open) => {
          if (!open) {
            setReadingArticle(null);
            setExpandedRevisionId(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-3xl overscroll-contain">
          {liveReadingArticle && (
            <>
              <DialogHeader className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="soft" className="text-[10px]">
                    {liveReadingArticle.categoryName ||
                      categories.find((c) => c.id === liveReadingArticle.categoryId)?.name ||
                      "General SOP"}
                  </Badge>
                  <Badge
                    variant={
                      liveReadingArticle.status === "PUBLISHED"
                        ? "success"
                        : liveReadingArticle.status === "DRAFT"
                          ? "warning"
                          : "secondary"
                    }
                    className="text-[10px]"
                  >
                    {liveReadingArticle.status}
                  </Badge>
                  <span className="text-[11px] text-muted-foreground">
                    Updated {formatDateTime(liveReadingArticle.updatedAt)}
                  </span>
                </div>
                <DialogTitle className="text-lg font-bold">{liveReadingArticle.title}</DialogTitle>
                {liveReadingArticle.summary && (
                  <DialogDescription className="text-xs">
                    {liveReadingArticle.summary}
                  </DialogDescription>
                )}
              </DialogHeader>

              <div className="space-y-5 text-xs">
                {/* Safe plain-text document viewer — strictly React text nodes without raw HTML injection */}
                <div className="rounded-xl border border-border/80 bg-muted/15 p-4 max-h-[260px] overflow-y-auto">
                  <div className="whitespace-pre-wrap leading-relaxed text-foreground break-words">
                    {liveReadingArticle.content}
                  </div>
                </div>

                {/* Helpfulness Voting Bar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-border/80 bg-card p-3.5">
                  <div>
                    <p className="font-semibold text-foreground">Was this SOP document helpful?</p>
                    <p className="text-[11px] text-muted-foreground">
                      Votes are deduplicated per employee and tracked in Knowledge Base analytics.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={voteArticleMutation.isPending}
                      onClick={() =>
                        voteArticleMutation.mutate({
                          articleId: liveReadingArticle.id,
                          helpful: true,
                        })
                      }
                      className="text-emerald-600 border-emerald-500/30 hover:bg-emerald-500/10"
                    >
                      <ThumbsUp className="size-3.5" /> Helpful ({liveReadingArticle.helpfulCount || 0})
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={voteArticleMutation.isPending}
                      onClick={() =>
                        voteArticleMutation.mutate({
                          articleId: liveReadingArticle.id,
                          helpful: false,
                        })
                      }
                      className="text-rose-600 border-rose-500/30 hover:bg-rose-500/10"
                    >
                      <ThumbsDown className="size-3.5" /> Not Helpful (
                      {liveReadingArticle.notHelpfulCount || 0})
                    </Button>
                  </div>
                </div>

                {/* Revision History & One-Click Rollback */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold flex items-center gap-1.5 text-foreground">
                      <History className="size-4 text-primary" /> Version Revision History (
                      {revisions.length})
                    </h3>
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={() => {
                        const target = liveReadingArticle;
                        setReadingArticle(null);
                        openEditArticle(target);
                      }}
                    >
                      <Pencil className="size-3" /> Edit Article
                    </Button>
                  </div>

                  {revisionsLoading ? (
                    <div className="p-6 text-center text-muted-foreground border rounded-lg">
                      <Loader2 className="size-4 animate-spin mx-auto mb-1 text-primary" />
                      Loading revision ledger...
                    </div>
                  ) : revisions.length === 0 ? (
                    <div className="p-5 text-center text-muted-foreground border rounded-lg bg-muted/10">
                      No immutable revisions recorded yet for this article. Save an edit to create `v1`.
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-[240px] overflow-y-auto pr-1">
                      {revisions.map((rev, idx) => {
                        const isLatest = idx === 0;
                        const isExpanded = expandedRevisionId === rev.id;
                        return (
                          <div
                            key={rev.id}
                            className="rounded-lg border border-border/80 bg-card p-3 space-y-2"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2 flex-wrap">
                                <Badge variant={isLatest ? "success" : "outline"} className="text-[10px] font-mono">
                                  {rev.versionLabel}
                                </Badge>
                                {isLatest && (
                                  <Badge variant="soft" className="text-[10px]">
                                    Current
                                  </Badge>
                                )}
                                {rev.restoredFromRevisionId && (
                                  <Badge variant="info" className="text-[10px]">
                                    Rollback Snapshot
                                  </Badge>
                                )}
                                <span className="font-semibold text-foreground">{rev.title}</span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <Button
                                  type="button"
                                  size="xs"
                                  variant="ghost"
                                  onClick={() =>
                                    setExpandedRevisionId(isExpanded ? null : rev.id)
                                  }
                                >
                                  {isExpanded ? "Hide Snapshot" : "Inspect"}
                                </Button>
                                {!isLatest && (
                                  <Button
                                    type="button"
                                    size="xs"
                                    variant="outline"
                                    disabled={rollbackRevisionMutation.isPending}
                                    onClick={() =>
                                      rollbackRevisionMutation.mutate({
                                        articleId: liveReadingArticle.id,
                                        revisionId: rev.id,
                                      })
                                    }
                                  >
                                    {rollbackRevisionMutation.isPending ? (
                                      <Loader2 className="size-3 animate-spin" />
                                    ) : (
                                      <RotateCcw className="size-3" />
                                    )}
                                    Rollback
                                  </Button>
                                )}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                              <span>
                                By <strong className="text-foreground">{rev.editedBy}</strong>
                                {rev.changeNote ? ` — ${rev.changeNote}` : ""}
                              </span>
                              <span className="font-mono text-[10px]">
                                SHA-256: {rev.contentHash.slice(0, 12)} · {formatDateTime(rev.createdAt)}
                              </span>
                            </div>

                            {isExpanded && (
                              <div className="rounded-md bg-muted/30 border border-border/70 p-2.5 text-[11px] whitespace-pre-wrap text-foreground">
                                {rev.content}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              <DialogFooter className="pt-2 border-t">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setReadingArticle(null)}
                >
                  Close Reader
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* DIALOG 4: CONFIGURE CLOUD DRIVE OAUTH VAULT                         */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      <Dialog
        open={Boolean(configuringDrive)}
        onOpenChange={(open) => {
          if (!open) {
            setConfiguringDrive(null);
            setDriveClientSecret("");
            setDriveAccessToken("");
            setDriveRefreshToken("");
            setRevealDriveSecret({});
          }
        }}
      >
        <DialogContent className="sm:max-w-xl overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <Cloud className="size-4 text-primary" /> Configure {configuringDrive?.name} OAuth Vault
            </DialogTitle>
            <DialogDescription className="text-xs">
              Secrets are AES-256-GCM encrypted with tenant-and-provider AAD binding and strictly masked on reads.
            </DialogDescription>
          </DialogHeader>

          {configuringDrive && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (driveEnabled && !driveClientId.trim()) {
                  toast.error("Client ID is required when cloud drive integration is enabled.");
                  return;
                }
                saveDriveMutation.mutate();
              }}
              className="space-y-4 text-xs"
            >
              <div className="flex items-center justify-between rounded-lg border border-border/80 bg-muted/20 p-3">
                <div>
                  <Label htmlFor="drive-enabled" className="text-xs font-semibold cursor-pointer">
                    Enable {configuringDrive.name} Integration
                  </Label>
                  <p className="text-[11px] text-muted-foreground">
                    Allows PKCE OAuth authorization and cross-cloud file indexing for this tenant.
                  </p>
                </div>
                <Switch
                  id="drive-enabled"
                  checked={driveEnabled}
                  onCheckedChange={setDriveEnabled}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="drive-client-id" className="text-xs font-semibold">
                    OAuth Client ID <span aria-hidden="true">*</span>
                  </Label>
                  <Input
                    id="drive-client-id"
                    name="clientId"
                    required={driveEnabled}
                    value={driveClientId}
                    onChange={(e) => setDriveClientId(e.target.value)}
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    className="h-9 text-xs font-mono"
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="drive-account-email" className="text-xs font-semibold">
                    Linked Workspace Email
                  </Label>
                  <Input
                    id="drive-account-email"
                    name="accountEmail"
                    type="email"
                    placeholder="docs-bot@company.com"
                    value={driveAccountEmail}
                    onChange={(e) => setDriveAccountEmail(e.target.value)}
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    className="h-9 text-xs"
                  />
                </div>
              </div>

              {/* Vault Secret Inputs with Accessible Reveal Toggles */}
              <fieldset className="space-y-3 rounded-lg border border-border/80 p-3">
                <legend className="px-1.5 text-xs font-semibold text-foreground flex items-center gap-1.5">
                  <Lock className="size-3.5 text-emerald-600" /> Vault-Encrypted OAuth Credentials
                </legend>
                {(
                  [
                    {
                      key: "clientSecret",
                      label: "OAuth Client Secret",
                      value: driveClientSecret,
                      setter: setDriveClientSecret,
                      masked: configuringDrive.maskedClientSecret,
                      hasExisting: configuringDrive.hasClientSecret,
                    },
                    {
                      key: "accessToken",
                      label: "OAuth Access Token (Optional)",
                      value: driveAccessToken,
                      setter: setDriveAccessToken,
                      masked: configuringDrive.maskedAccessToken,
                      hasExisting: configuringDrive.hasAccessToken,
                    },
                    {
                      key: "refreshToken",
                      label: "OAuth Refresh Token (Optional)",
                      value: driveRefreshToken,
                      setter: setDriveRefreshToken,
                      masked: configuringDrive.maskedRefreshToken,
                      hasExisting: configuringDrive.hasRefreshToken,
                    },
                  ] as const
                ).map((field) => {
                  const isRevealed = Boolean(revealDriveSecret[field.key]);
                  return (
                    <div key={field.key} className="space-y-1">
                      <Label
                        htmlFor={`drive-${field.key}`}
                        className="text-xs font-semibold flex items-center justify-between"
                      >
                        <span>{field.label}</span>
                        {field.hasExisting && (
                          <Badge variant="success" className="text-[9px] px-1 py-0 font-mono">
                            Encrypted in Vault
                          </Badge>
                        )}
                      </Label>
                      <div className="relative">
                        <Input
                          id={`drive-${field.key}`}
                          name={field.key}
                          type={isRevealed ? "text" : "password"}
                          autoComplete="new-password"
                          placeholder={field.masked || `Enter ${field.label.toLowerCase()}...`}
                          value={field.value}
                          onChange={(e) => field.setter(e.target.value)}
                          className="h-9 text-xs font-mono pr-10"
                        />
                        <button
                          type="button"
                          aria-pressed={isRevealed}
                          aria-label={isRevealed ? `Hide ${field.label}` : `Show ${field.label}`}
                          onClick={() =>
                            setRevealDriveSecret((prev) => ({
                              ...prev,
                              [field.key]: !prev[field.key],
                            }))
                          }
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                        >
                          {isRevealed ? (
                            <EyeOff className="size-3.5" />
                          ) : (
                            <Eye className="size-3.5" />
                          )}
                        </button>
                      </div>
                      <p className="text-[10px] text-muted-foreground">
                        Leave blank to keep existing Vault-encrypted secret intact.
                      </p>
                    </div>
                  );
                })}
              </fieldset>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="drive-root-path" className="text-xs font-semibold">
                    Root Folder Path
                  </Label>
                  <Input
                    id="drive-root-path"
                    name="rootFolderPath"
                    placeholder="/HR-Documents"
                    value={driveRootPath}
                    onChange={(e) => setDriveRootPath(e.target.value)}
                    autoCorrect="off"
                    spellCheck={false}
                    className="h-9 text-xs font-mono"
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="drive-scopes" className="text-xs font-semibold">
                    OAuth Scopes
                  </Label>
                  <Input
                    id="drive-scopes"
                    name="scopes"
                    value={driveScopesText}
                    onChange={(e) => setDriveScopesText(e.target.value)}
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    className="h-9 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Alert variant="ghost-info" className="p-3">
                  <AlertTitle className="text-xs flex items-center gap-1.5">
                    <Globe className="size-3.5" /> SSRF-Safe Custom Endpoint Protection
                  </AlertTitle>
                  <AlertDescription className="text-[11px]">
                    Optional custom enterprise API endpoints must use public HTTPS origins. Localhost, RFC 1918 private IPs, and cloud metadata addresses (`169.254.169.254`) are blocked by server-side SSRF validation.
                  </AlertDescription>
                </Alert>
                <div className="space-y-1">
                  <Label htmlFor="drive-custom-endpoint" className="text-xs font-semibold">
                    Custom Enterprise Endpoint URL (Optional)
                  </Label>
                  <Input
                    id="drive-custom-endpoint"
                    name="customEndpointUrl"
                    type="url"
                    placeholder="https://files-proxy.enterprise.com/v1"
                    value={driveCustomEndpoint}
                    onChange={(e) => setDriveCustomEndpoint(e.target.value)}
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    className="h-9 text-xs font-mono"
                  />
                </div>
              </div>

              <DialogFooter className="gap-2 pt-2 border-t">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setConfiguringDrive(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  variant="primary"
                  disabled={saveDriveMutation.isPending}
                >
                  {saveDriveMutation.isPending ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Lock className="size-3.5" />
                  )}
                  Save OAuth Vault Config
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* DIALOG 5: PREVIEW PKCE S256 OAUTH START                             */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      <Dialog
        open={Boolean(pkceDrive)}
        onOpenChange={(open) => {
          if (!open) {
            setPkceDrive(null);
            setPkceResult(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-xl overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <ShieldCheck className="size-4 text-primary" /> Preview PKCE S256 OAuth Handshake (
              {pkceDrive?.name})
            </DialogTitle>
            <DialogDescription className="text-xs">
              Generates an RFC 7636 PKCE S256 authorization URL with a Vault-encrypted server verifier and HMAC-signed anti-CSRF state.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!pkceRedirectUri.trim()) {
                toast.error("Public HTTPS redirect URI is required.");
                return;
              }
              pkceStartMutation.mutate();
            }}
            className="space-y-4 text-xs"
          >
            <div className="space-y-1">
              <Label htmlFor="pkce-redirect-uri" className="text-xs font-semibold">
                HTTPS OAuth Redirect URI (SSRF Guarded) <span aria-hidden="true">*</span>
              </Label>
              <Input
                id="pkce-redirect-uri"
                name="redirectUri"
                type="url"
                required
                value={pkceRedirectUri}
                onChange={(e) => setPkceRedirectUri(e.target.value)}
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                className="h-9 text-xs font-mono"
              />
              <p className="text-[10px] text-muted-foreground">
                Requires configured Client ID on this drive and a public HTTPS callback URL.
              </p>
            </div>

            {pkceResult && (
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <Badge variant="success" className="text-[10px] font-mono">
                    PKCE {pkceResult.codeChallengeMethod} READY
                  </Badge>
                  <span className="text-[10px] text-muted-foreground">
                    Expires {formatDateTime(pkceResult.expiresAt)}
                  </span>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold">Authorize URL</span>
                    <Button
                      type="button"
                      size="xs"
                      variant="ghost"
                      onClick={() => copyToClipboard(pkceResult.authorizeUrl, "pkceUrl")}
                    >
                      {copiedField === "pkceUrl" ? (
                        <Check className="size-3 text-emerald-600" />
                      ) : (
                        <Copy className="size-3" />
                      )}
                      Copy URL
                    </Button>
                  </div>
                  <p className="font-mono text-[10px] bg-background border rounded-md p-2 break-all text-muted-foreground">
                    {pkceResult.authorizeUrl}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[10px] font-mono">
                  <div className="bg-background border rounded-md p-2">
                    <span className="block text-muted-foreground mb-0.5">code_challenge (S256)</span>
                    <span className="break-all text-foreground">{pkceResult.codeChallenge}</span>
                  </div>
                  <div className="bg-background border rounded-md p-2">
                    <span className="block text-muted-foreground mb-0.5">Signed anti-CSRF state</span>
                    <span className="break-all text-foreground">{pkceResult.state}</span>
                  </div>
                </div>
              </div>
            )}

            <DialogFooter className="gap-2 pt-2 border-t">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setPkceDrive(null)}
              >
                Close
              </Button>
              <Button
                type="submit"
                size="sm"
                variant="primary"
                disabled={pkceStartMutation.isPending}
              >
                {pkceStartMutation.isPending ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <ShieldCheck className="size-3.5" />
                )}
                Generate PKCE S256 URL
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* DIALOG 6: INDEX CLOUD FILE LINK                                     */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      <Dialog open={indexFileModalOpen} onOpenChange={setIndexFileModalOpen}>
        <DialogContent className="sm:max-w-lg overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <FilePlus2 className="size-4 text-primary" /> Index Cloud File Link
            </DialogTitle>
            <DialogDescription className="text-xs">
              Registers a cloud drive document link for unified cross-cloud search after SSRF egress verification.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!idxExternalFileId.trim() || !idxName.trim() || !idxWebUrl.trim()) {
                toast.error("External File ID, File Name, and HTTPS Web URL are required.");
                return;
              }
              indexCloudFileMutation.mutate();
            }}
            className="space-y-3 text-xs"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="idx-provider" className="text-xs font-semibold">
                  Cloud Drive Provider
                </Label>
                <Select
                  value={idxProviderKey}
                  onValueChange={(v) => setIdxProviderKey(v as CloudStorageProviderKey)}
                >
                  <SelectTrigger id="idx-provider" className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="google_drive">Google Drive</SelectItem>
                    <SelectItem value="onedrive">Microsoft OneDrive</SelectItem>
                    <SelectItem value="dropbox">Dropbox</SelectItem>
                    <SelectItem value="box">Box</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label htmlFor="idx-ext-id" className="text-xs font-semibold">
                  External File ID <span aria-hidden="true">*</span>
                </Label>
                <Input
                  id="idx-ext-id"
                  name="externalFileId"
                  required
                  placeholder="1BxiMVs0XRA5nFMdKvBd"
                  value={idxExternalFileId}
                  onChange={(e) => setIdxExternalFileId(e.target.value)}
                  autoCorrect="off"
                  spellCheck={false}
                  className="h-9 text-xs font-mono"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="idx-name" className="text-xs font-semibold">
                File Name <span aria-hidden="true">*</span>
              </Label>
              <Input
                id="idx-name"
                name="name"
                required
                placeholder="Employee-Handbook-2026.pdf"
                value={idxName}
                onChange={(e) => setIdxName(e.target.value)}
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="idx-url" className="text-xs font-semibold">
                Public HTTPS Web URL (SSRF Guarded) <span aria-hidden="true">*</span>
              </Label>
              <Input
                id="idx-url"
                name="webUrl"
                type="url"
                required
                placeholder="https://drive.google.com/file/d/..."
                value={idxWebUrl}
                onChange={(e) => setIdxWebUrl(e.target.value)}
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                className="h-9 text-xs font-mono"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label htmlFor="idx-folder" className="text-xs font-semibold">
                  Folder Path
                </Label>
                <Input
                  id="idx-folder"
                  name="folderPath"
                  value={idxFolderPath}
                  onChange={(e) => setIdxFolderPath(e.target.value)}
                  className="h-9 text-xs font-mono"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="idx-mime" className="text-xs font-semibold">
                  MIME Type
                </Label>
                <Input
                  id="idx-mime"
                  name="mimeType"
                  value={idxMimeType}
                  onChange={(e) => setIdxMimeType(e.target.value)}
                  className="h-9 text-xs font-mono"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="idx-size" className="text-xs font-semibold">
                  Size (Bytes)
                </Label>
                <Input
                  id="idx-size"
                  name="sizeBytes"
                  type="text"
                  inputMode="numeric"
                  value={idxSizeBytes}
                  onChange={(e) => setIdxSizeBytes(e.target.value.replace(/[^0-9]/g, ""))}
                  className="h-9 text-xs font-mono"
                />
              </div>
            </div>

            <DialogFooter className="gap-2 pt-2 border-t">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setIndexFileModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                variant="primary"
                disabled={indexCloudFileMutation.isPending}
              >
                {indexCloudFileMutation.isPending ? "Indexing..." : "Index Cloud File"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* DIALOG 7: CREATE EXPIRING FILE SHARE                                */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      <Dialog open={createShareOpen} onOpenChange={setCreateShareOpen}>
        <DialogContent className="sm:max-w-lg overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <Link2 className="size-4 text-primary" /> Create Expiring File Share Link
            </DialogTitle>
            <DialogDescription className="text-xs">
              Generates a 256-bit share token (shown once) with optional salted scrypt password, expiry window, and download cap.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!shareFileName.trim()) {
                toast.error("File name is required to create an expiring share.");
                return;
              }
              createShareMutation.mutate();
            }}
            className="space-y-3.5 text-xs"
          >
            <div className="space-y-1">
              <Label htmlFor="share-file-name" className="text-xs font-semibold">
                File Name <span aria-hidden="true">*</span>
              </Label>
              <Input
                id="share-file-name"
                name="fileName"
                required
                placeholder="Offer-Letter-Template-2026.pdf"
                value={shareFileName}
                onChange={(e) => setShareFileName(e.target.value)}
                className="h-9 text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="share-provider" className="text-xs font-semibold">
                  Storage Provider
                </Label>
                <Select value={shareStorageProvider} onValueChange={setShareStorageProvider}>
                  <SelectTrigger id="share-provider" className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="r2">Cloudflare R2</SelectItem>
                    <SelectItem value="google_drive">Google Drive</SelectItem>
                    <SelectItem value="onedrive">Microsoft OneDrive</SelectItem>
                    <SelectItem value="dropbox">Dropbox</SelectItem>
                    <SelectItem value="box">Box</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label htmlFor="share-file-id" className="text-xs font-semibold">
                  File ID (Optional)
                </Label>
                <Input
                  id="share-file-id"
                  name="fileId"
                  placeholder="Optional cloud/R2 object key"
                  value={shareFileId}
                  onChange={(e) => setShareFileId(e.target.value)}
                  autoCorrect="off"
                  spellCheck={false}
                  className="h-9 text-xs font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="share-expires" className="text-xs font-semibold">
                  Expires In (Hours, 1 - 8760)
                </Label>
                <Input
                  id="share-expires"
                  name="expiresInHours"
                  type="text"
                  inputMode="numeric"
                  value={shareExpiresInHours}
                  onChange={(e) => setShareExpiresInHours(e.target.value.replace(/[^0-9]/g, ""))}
                  className="h-9 text-xs font-mono"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="share-max-downloads" className="text-xs font-semibold">
                  Max Downloads (blank = unlimited)
                </Label>
                <Input
                  id="share-max-downloads"
                  name="maxDownloads"
                  type="text"
                  inputMode="numeric"
                  placeholder="Unlimited"
                  value={shareMaxDownloads}
                  onChange={(e) => setShareMaxDownloads(e.target.value.replace(/[^0-9]/g, ""))}
                  className="h-9 text-xs font-mono"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="share-password" className="text-xs font-semibold">
                Optional Access Password
              </Label>
              <div className="relative">
                <Input
                  id="share-password"
                  name="password"
                  type={showSharePassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="Leave blank for token-only access"
                  value={sharePassword}
                  onChange={(e) => setSharePassword(e.target.value)}
                  className="h-9 text-xs font-mono pr-10"
                />
                <button
                  type="button"
                  aria-pressed={showSharePassword}
                  aria-label={showSharePassword ? "Hide share password" : "Show share password"}
                  onClick={() => setShowSharePassword((v) => !v)}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                >
                  {showSharePassword ? (
                    <EyeOff className="size-3.5" />
                  ) : (
                    <Eye className="size-3.5" />
                  )}
                </button>
              </div>
              <p className="text-[10px] text-muted-foreground">
                Protected with salted scrypt hashing and constant-time verification on every download request.
              </p>
            </div>

            <DialogFooter className="gap-2 pt-2 border-t">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setCreateShareOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                variant="primary"
                disabled={createShareMutation.isPending}
              >
                {createShareMutation.isPending ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Link2 className="size-3.5" />
                )}
                Generate One-Time Share Link
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* DIALOG 8: ONE-TIME SHARE TOKEN MODAL (CLEARED IMMEDIATELY ON CLOSE) */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      <Dialog
        open={Boolean(oneTimeShare)}
        onOpenChange={(open) => {
          if (!open) {
            setOneTimeShare(null);
            setCopiedField(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-lg overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <ShieldCheck className="size-4 text-emerald-600" /> One-Time Secure Share Link Created
            </DialogTitle>
            <DialogDescription className="text-xs">
              Copy and distribute this link now. For zero-knowledge security, the raw token is cleared immediately when you close this dialog.
            </DialogDescription>
          </DialogHeader>

          {oneTimeShare && (
            <div className="space-y-4 text-xs">
              <Alert variant="ghost-warning" className="p-3">
                <AlertTitle className="text-xs flex items-center gap-1.5">
                  <Lock className="size-3.5" /> Shown Once Only
                </AlertTitle>
                <AlertDescription className="text-[11px]">
                  MasterHRMS stores only the SHA-256 hash of this token. Once dismissed, this raw share link cannot be recovered.
                </AlertDescription>
              </Alert>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold">Public Share Endpoint URL</Label>
                  <Button
                    type="button"
                    size="xs"
                    variant="soft"
                    onClick={() => copyToClipboard(fullOneTimeShareUrl, "shareUrl")}
                  >
                    {copiedField === "shareUrl" ? (
                      <Check className="size-3 text-emerald-600" />
                    ) : (
                      <Copy className="size-3" />
                    )}
                    Copy URL
                  </Button>
                </div>
                <p className="font-mono text-[11px] bg-muted/40 border rounded-lg p-2.5 break-all text-foreground">
                  {fullOneTimeShareUrl}
                </p>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold">Raw Share Token</Label>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() => copyToClipboard(oneTimeShare.token, "shareToken")}
                  >
                    {copiedField === "shareToken" ? (
                      <Check className="size-3 text-emerald-600" />
                    ) : (
                      <Copy className="size-3" />
                    )}
                    Copy Token
                  </Button>
                </div>
                <p className="font-mono text-[11px] bg-muted/40 border rounded-lg p-2.5 break-all text-foreground">
                  {oneTimeShare.token}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                <Badge variant="outline" className="text-[10px]">
                  File: {oneTimeShare.share?.fileName}
                </Badge>
                <Badge variant="outline" className="text-[10px]">
                  Expires: {formatDateTime(oneTimeShare.share?.expiresAt)}
                </Badge>
                <Badge variant="outline" className="text-[10px]">
                  Max Downloads: {oneTimeShare.share?.maxDownloads ?? "Unlimited"}
                </Badge>
              </div>
            </div>
          )}

          <DialogFooter className="pt-2 border-t">
            <Button
              type="button"
              size="sm"
              variant="primary"
              onClick={() => {
                setOneTimeShare(null);
                setCopiedField(null);
              }}
            >
              Done — Clear Raw Token
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* DIALOG 9: DESTRUCTIVE REVOKE SHARE CONFIRMATION (autoFocus Cancel)  */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      <Dialog
        open={Boolean(revokeTarget)}
        onOpenChange={(open) => {
          if (!open) setRevokeTarget(null);
        }}
      >
        <DialogContent variant="modal" className="sm:max-w-md overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold text-rose-600">
              <ShieldAlert className="size-4" /> Revoke Expiring File Share?
            </DialogTitle>
            <DialogDescription className="text-xs">
              Revoking immediately invalidates this link and returns HTTP 410 Gone to all recipients. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>

          {revokeTarget && (
            <div className="rounded-lg border border-rose-500/20 bg-rose-500/5 p-3 text-xs space-y-1">
              <p className="font-semibold text-foreground">{revokeTarget.fileName}</p>
              <p className="text-[11px] text-muted-foreground font-mono">
                Downloads used: {revokeTarget.downloadCount} /{" "}
                {revokeTarget.maxDownloads ?? "Unlimited"} · Expires:{" "}
                {formatDateTime(revokeTarget.expiresAt)}
              </p>
            </div>
          )}

          <DialogFooter className="gap-2 pt-2 border-t">
            <Button
              type="button"
              size="sm"
              variant="outline"
              autoFocus
              onClick={() => setRevokeTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              variant="destructive"
              disabled={revokeShareMutation.isPending}
              onClick={() => revokeTarget && revokeShareMutation.mutate(revokeTarget.id)}
            >
              {revokeShareMutation.isPending ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Trash2 className="size-3.5" />
              )}
              Revoke Share Now
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
