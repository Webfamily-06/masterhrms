'use client';

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Mail,
  Inbox,
  Send,
  FileText,
  Trash2,
  AlertOctagon,
  RefreshCw,
  Search,
  Plus,
  ArrowLeft,
  Reply,
  ReplyAll,
  Forward,
  AlertTriangle,
  CheckCircle2,
  Settings,
  LogOut,
  Star,
  Loader2,
  FolderOpen,
  Paperclip,
  Download,
  Eye,
  Archive,
  MailOpen,
  ChevronLeft,
  ChevronRight,
  Clock,
  Tag,
  CalendarPlus,
  CheckSquare,
  PenSquare,
  Users,
  Link2,
  FolderKanban,
  Printer,
  Code2,
  VolumeX,
  Ban,
  FolderPlus,
  RotateCcw,
  Bookmark,
  Layers,
  Menu,
  Sliders,
  Filter,
  PenTool,
} from "lucide-react";
import { toast } from "sonner";
import { confirmAction } from "@/components/providers/GlobalConfirmDialogHost";
import { cn } from "@/lib/utils";
import { Link } from "@/lib/router-compat";
import { EmailQuickConnect } from "@/components/email/email-quick-connect";
import { MailProviderIcon, inferMailProviderFromAccount } from "@/components/email/mail-provider-icon";
import { EmailHtmlFrame } from "@/components/email/email-html-frame";
import { sanitizeHtml, escapeHtml, sanitizeSafeHref } from "@/lib/html-sanitizer";
import { createMailOAuthResult, publishMailOAuthResult } from "@/lib/mail-oauth-bridge";
import { MailComposeModal, type ComposeSeed } from "@/components/email/mail-compose-modal";
import { MailOrganizationModal, MailHeadersDialog } from "@/components/email/mail-organization-dialogs";
import { MailUtilityPanel, type MailUtilityTab } from "@/components/email/mail-utility-panel";

export type MailConnectionStatus =
  | "NOT_CONFIGURED"
  | "CONNECTED"
  | "SYNCING"
  | "SYNC_FAILED"
  | "AUTH_EXPIRED"
  | "REAUTH_REQUIRED"
  | "DISCONNECTED"
  | "CONNECTION_FAILED";

export interface EmailAccount {
  id: string;
  email: string;
  displayName: string;
  fromName?: string;
  avatarUrl?: string | null;
  authMode?: "PASSWORD" | "MICROSOFT_GRAPH" | "GOOGLE_XOAUTH2" | "ZOHO_OAUTH" | "YAHOO_XOAUTH2";
  provider?: string;
  authority?: string | null;
  verifiedMailboxEmail?: string | null;
  lastSyncedAt?: string | null;
  lastErrorCode?: string | null;
  lastErrorDetail?: string | null;
  lastErrorRequestId?: string | null;
  lastErrorAt?: string | null;
  incomingProtocol: "IMAP" | "POP3" | "GRAPH" | "ZOHO_API";
  incomingHost: string;
  incomingPort: number;
  status: MailConnectionStatus;
  statusMessage?: string;
  isDefault: boolean;
  isOAuth?: boolean;
  oauthProvider?: "google" | "zoho" | "microsoft" | "yahoo";
}

export interface EmailAttachmentMeta {
  id: string;
  filename: string;
  contentType: string;
  size: number;
  contentId?: string | null;
  isInline?: boolean;
}

export interface MailboxMessage {
  id?: string;
  uid?: string;
  from: string;
  to: string | string[];
  cc?: string | string[];
  subject: string;
  date: string;
  snippet?: string;
  body?: string;
  unread?: boolean;
  isRead?: boolean;
  starred?: boolean;
  isStarred?: boolean;
  isImportant?: boolean;
  isDraft?: boolean;
  category?: string;
  labels?: string[];
  snoozedUntil?: string | null;
  hasAttachments?: boolean;
  attachmentCount?: number;
  folder?: string;
}

function getMessageKey(msg: Partial<MailboxMessage> | null | undefined): string | null {
  if (!msg) return null;
  const raw = msg.uid || msg.id;
  return raw ? String(raw) : null;
}

function isMessageUnread(msg: MailboxMessage): boolean {
  if (typeof msg.isRead === "boolean") return !msg.isRead;
  if (typeof msg.unread === "boolean") return msg.unread;
  return false;
}

function isMessageStarred(msg: MailboxMessage): boolean {
  return Boolean(msg.isStarred ?? msg.starred);
}

function formatFileSize(bytes?: number): string {
  const n = Number(bytes || 0);
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatCompactRelativeDate(dateStr?: string): string {
  if (!dateStr) return "";
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  const diffMs = Date.now() - parsed.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin >= 0 && diffMin < 1) return "Now";
  if (diffMin >= 1 && diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr >= 1 && diffHr < 24) return parsed.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: true });
  return parsed.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function parseSenderInfo(rawFrom?: string): { name: string; address: string; initials: string } {
  const value = (rawFrom || "Unknown Sender").trim();
  const angleMatch = value.match(/^(.*?)\s*<([^>]+)>$/);
  const name = angleMatch ? angleMatch[1].replace(/^["']|["']$/g, "").trim() || angleMatch[2] : value;
  const address = angleMatch ? angleMatch[2].trim() : value.includes("@") ? value : "";
  const parts = name.split(/[\s.@_-]+/).filter(Boolean);
  const initials =
    parts.length >= 2 ? `${parts[0][0]}${parts[1][0]}`.toUpperCase() : (name.slice(0, 2) || "ML").toUpperCase();
  return { name, address, initials };
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

function isMailReauthError(err: any, account?: EmailAccount | null): boolean {
  if (account) {
    if (account.status === "REAUTH_REQUIRED" || account.status === "AUTH_EXPIRED") return true;
    if (String(account.lastErrorCode || "").toUpperCase().includes("REAUTH")) return true;
  }
  if (!err) return false;
  const status = Number(err?.status ?? err?.response?.status ?? 0);
  const code = String(err?.code ?? err?.response?.data?.code ?? err?.details?.code ?? "").toUpperCase();
  const msg = String(err?.message ?? err?.response?.data?.error ?? "").toUpperCase();
  return (
    status === 424 ||
    code === "MAIL_REAUTH_REQUIRED" ||
    code === "REAUTH_REQUIRED" ||
    code === "AUTH_EXPIRED" ||
    msg.includes("MAIL_REAUTH_REQUIRED") ||
    msg.includes("REAUTH_REQUIRED")
  );
}

function getAccountProviderLabel(account?: EmailAccount | null): string {
  if (!account) return "Email Account";
  const prov = String(account.oauthProvider || "").toLowerCase();
  const host = String(account.incomingHost || "").toLowerCase();
  if (prov === "microsoft" || account.incomingProtocol === "GRAPH" || host.includes("outlook") || host.includes("office365")) {
    return "Outlook";
  }
  if (prov === "google" || host.includes("gmail")) return "Gmail";
  if (prov === "zoho" || account.incomingProtocol === "ZOHO_API") return "Zoho Mail";
  return "Email Account";
}

export function MailboxClient() {
  const qc = useQueryClient();

  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [activeFolder, setActiveFolder] = useState<string>("INBOX");
  const [inboxCategory, setInboxCategory] = useState<"primary" | "updates" | "promotions" | "all">("all");
  const [filterTab, setFilterTab] = useState<"all" | "unread" | "starred" | "has_attachments">("all");
  const [activeLabelFilter, setActiveLabelFilter] = useState<string>("");
  const [sortDirection, setSortDirection] = useState<"desc" | "asc">("desc");
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize] = useState<number>(25);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [selectedMessage, setSelectedMessage] = useState<MailboxMessage | null>(null);
  const [checkedUids, setCheckedUids] = useState<Set<string>>(new Set());
  const [renderMode, setRenderMode] = useState<"rich" | "text">("rich");
  const [blockExternalImages, setBlockExternalImages] = useState<boolean>(false);
  const [cidBlobMap, setCidBlobMap] = useState<Record<string, string>>({});
  const [expandedThreadUids, setExpandedThreadUids] = useState<Set<string>>(new Set());

  // Compose & Utility Panels & Organization Modals
  const [composeOpen, setComposeOpen] = useState(false);
  const [composeSeed, setComposeSeed] = useState<ComposeSeed | null>(null);
  const [utilityOpen, setUtilityOpen] = useState(false);
  const [utilityTab, setUtilityTab] = useState<MailUtilityTab>("tasks");
  const [orgModalOpen, setOrgModalOpen] = useState(false);
  const [orgModalTab, setOrgModalTab] = useState<"rules" | "signatures" | "templates" | "contacts" | "labels" | "preferences">("rules");
  const [headersOpen, setHeadersOpen] = useState(false);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [customSnoozeAt, setCustomSnoozeAt] = useState("");

  // Account Connect / Reconnect / Disconnect
  const [isConnectModalOpen, setIsConnectModalOpen] = useState(false);
  const [reconnectTarget, setReconnectTarget] = useState<EmailAccount | null>(null);
  const [disconnectTarget, setDisconnectTarget] = useState<EmailAccount | null>(null);
  const [reauthNotice, setReauthNotice] = useState<{ accountId: string; message: string } | null>(null);
  const [oauthTabReturnInfo, setOauthTabReturnInfo] = useState<{
    status: "success" | "error";
    provider?: string;
    email?: string;
    error?: string;
  } | null>(null);

  // Attachment Preview
  const [previewAttachment, setPreviewAttachment] = useState<{ meta: EmailAttachmentMeta; blobUrl: string } | null>(null);
  const [loadingAttachmentId, setLoadingAttachmentId] = useState<string | null>(null);

  // Search debounce
  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
      setCurrentPage(1);
    }, 350);
    return () => window.clearTimeout(t);
  }, [searchQuery]);

  // 1. Accounts Query
  const { data: accounts = [], isLoading: loadingAccounts } = useQuery<EmailAccount[]>({
    queryKey: ["user-email-accounts"],
    queryFn: async () => {
      const res = await api.get<EmailAccount[]>("/user/email-accounts");
      return Array.isArray(res) ? res : [];
    },
  });

  // Handle OAuth popup callback parameters safely
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const connectedProvider = params.get("mailConnected");
    const connectedEmail = params.get("email");
    const oauthErr = params.get("mailOAuthError");
    const oauthFlow = params.get("mailOAuthFlow");

    if (!connectedProvider && !oauthErr) return;

    if (oauthFlow === "tab") {
      const payload = createMailOAuthResult(
        connectedProvider
          ? { status: "success", provider: connectedProvider, email: connectedEmail || undefined }
          : { status: "error", error: oauthErr || "Authorization failed" }
      );
      setOauthTabReturnInfo({
        status: payload.status,
        provider: payload.provider,
        email: payload.email,
        error: payload.error,
      });
      publishMailOAuthResult(payload);
      try {
        window.opener?.focus?.();
        window.close();
      } catch {}
      const timer = window.setTimeout(() => {
        try {
          window.close();
        } catch {}
      }, 150);
      return () => window.clearTimeout(timer);
    }

    if (connectedProvider) {
      toast.success(
        connectedEmail
          ? `${connectedEmail} connected via ${connectedProvider.toUpperCase()} OAuth!`
          : `Connected via ${connectedProvider.toUpperCase()} OAuth!`
      );
      qc.invalidateQueries({ queryKey: ["user-email-accounts"] });
    } else if (oauthErr) {
      toast.error(`Mail OAuth connection failed: ${oauthErr}`);
    }

    params.delete("mailConnected");
    params.delete("email");
    params.delete("mailOAuthError");
    params.delete("mailOAuthFlow");
    const nextSearch = params.toString();
    window.history.replaceState({}, "", `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}`);
  }, [qc]);

  // Auto-select default account
  useEffect(() => {
    if (accounts.length === 0) {
      if (selectedAccountId !== null) setSelectedAccountId(null);
      if (selectedMessage !== null) setSelectedMessage(null);
      return;
    }
    if (!selectedAccountId || !accounts.some((a) => a.id === selectedAccountId)) {
      const def = accounts.find((a) => a.isDefault) || accounts[0];
      setSelectedAccountId(def.id);
      setSelectedMessage(null);
      setCurrentPage(1);
    }
  }, [accounts, selectedAccountId, selectedMessage]);

  useEffect(() => {
    setCheckedUids(new Set());
  }, [currentPage, activeFolder, selectedAccountId, filterTab, inboxCategory, activeLabelFilter]);

  const activeAccount = accounts.find((a) => a.id === selectedAccountId) || null;

  // 2. Mailbox Summary & Folders
  const { data: summary } = useQuery<any>({
    queryKey: ["mail-summary", selectedAccountId],
    queryFn: async () => api.get(`/user/email-accounts/${selectedAccountId}/summary`),
    enabled: Boolean(selectedAccountId),
  });

  const { data: remoteFolders = [] } = useQuery<any[]>({
    queryKey: ["mailbox-folders", selectedAccountId],
    queryFn: async () => {
      const res = await api.get(`/user/email-accounts/${selectedAccountId}/folders`);
      return Array.isArray(res?.folders) ? res.folders : [];
    },
    enabled: Boolean(selectedAccountId),
  });

  const customFolders = useMemo(() => {
    const standard = new Set(["INBOX", "Sent", "Drafts", "Trash", "Spam", "Archive", "Snoozed", "Starred", "Important", "All"]);
    return remoteFolders.filter((f) => !standard.has(f.folderKey) && f.displayName);
  }, [remoteFolders]);

  // 3. Messages Query
  const {
    data: messagesPayload,
    isLoading: loadingMessages,
    isError: messagesError,
    error: messagesErrorObj,
    refetch: refetchMessages,
  } = useQuery<{
    messages: MailboxMessage[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    hasMore: boolean;
    hasOlderRemote?: boolean;
  }>({
    queryKey: [
      "mailbox-messages",
      selectedAccountId,
      activeFolder,
      currentPage,
      pageSize,
      debouncedSearch,
      filterTab,
      inboxCategory,
      activeLabelFilter,
    ],
    queryFn: async () => {
      if (!selectedAccountId) {
        return { messages: [], total: 0, page: 1, limit: pageSize, totalPages: 1, hasMore: false };
      }
      if (activeFolder === "Drafts") {
        const res = await api.get<{ drafts: any[] }>(`/user/email-accounts/${selectedAccountId}/drafts`);
        const drafts = (res?.drafts || []).map((d: any) => ({
          uid: d.externalMessageId,
          id: d.id,
          from: d.fromFormatted || activeAccount?.email || "Draft",
          to: Array.isArray(d.toRecipients) ? d.toRecipients : [],
          cc: Array.isArray(d.ccRecipients) ? d.ccRecipients : [],
          subject: d.subject || "(No Subject)",
          date: d.updatedAt || d.receivedAt || new Date().toISOString(),
          snippet: d.snippet || "",
          body: d.bodyText || "",
          isRead: true,
          isDraft: true,
        }));
        return {
          messages: drafts,
          total: drafts.length,
          page: 1,
          limit: pageSize,
          totalPages: 1,
          hasMore: false,
        };
      }

      const res: any = await api.get(`/user/email-accounts/${selectedAccountId}/messages`, {
        params: {
          folder: activeFolder,
          page: currentPage,
          limit: pageSize,
          ...(debouncedSearch ? { q: debouncedSearch } : {}),
          ...(filterTab !== "all" ? { filter: filterTab } : {}),
          ...(activeFolder === "INBOX" && inboxCategory !== "all" ? { category: inboxCategory } : {}),
          ...(activeLabelFilter ? { label: activeLabelFilter } : {}),
        },
      });
      qc.invalidateQueries({ queryKey: ["mail-summary", selectedAccountId] });
      const list = Array.isArray(res) ? res : Array.isArray(res?.messages) ? res.messages : [];
      const total = Number(Array.isArray(res) ? res.length : res?.total ?? list.length);
      const totalPages = Math.max(1, Number(res?.totalPages || Math.ceil(total / pageSize)));
      return {
        messages: list,
        total,
        page: Number(res?.page || currentPage),
        limit: Number(res?.limit || pageSize),
        totalPages,
        hasMore: Boolean(res?.hasMore ?? currentPage < totalPages),
        hasOlderRemote: Boolean(res?.hasOlderRemote),
      };
    },
    enabled: Boolean(selectedAccountId),
    retry: 0,
  });

  const displayedMessages = useMemo(() => {
    const base = [...(messagesPayload?.messages || [])];
    base.sort((a, b) => {
      const ta = new Date(a.date || 0).getTime() || 0;
      const tb = new Date(b.date || 0).getTime() || 0;
      return sortDirection === "desc" ? tb - ta : ta - tb;
    });
    return base;
  }, [messagesPayload?.messages, sortDirection]);

  // Handle URL deep link (?accountId=...&messageUid=...)
  const deepLinkHandledRef = useRef<string | null>(null);
  useEffect(() => {
    if (typeof window === "undefined" || accounts.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const targetAcc = params.get("accountId");
    const targetUid = params.get("messageUid");
    if (!targetAcc || deepLinkHandledRef.current === `${targetAcc}:${targetUid || ""}`) return;
    if (accounts.some((a) => a.id === targetAcc)) {
      deepLinkHandledRef.current = `${targetAcc}:${targetUid || ""}`;
      setSelectedAccountId(targetAcc);
      if (targetUid) {
        const match = messagesPayload?.messages?.find((m) => String(getMessageKey(m)) === String(targetUid));
        setSelectedMessage(
          match || {
            uid: targetUid,
            subject: "Linked Email",
            from: "",
            to: "",
            date: new Date().toISOString(),
          }
        );
      }
    }
  }, [accounts, messagesPayload?.messages]);

  // 4. Sync Mutation
  const syncNowMutation = useMutation({
    mutationFn: async ({ accId, mode }: { accId: string; mode: "incremental" | "older" }) => {
      return await api.post(`/user/email-accounts/${accId}/sync`, {
        folder: activeFolder,
        page: currentPage,
        limit: pageSize,
        mode,
        fullResync: false,
      });
    },
    onSuccess: (_res, vars) => {
      setReauthNotice(null);
      qc.invalidateQueries({ queryKey: ["mailbox-messages", selectedAccountId, activeFolder] });
      qc.invalidateQueries({ queryKey: ["mail-summary", selectedAccountId] });
      qc.invalidateQueries({ queryKey: ["user-email-accounts"] });
      toast.success(vars.mode === "older" ? "Loaded older messages into cache." : "Mailbox synchronized.");
    },
    onError: (err: any) => {
      if (isMailReauthError(err, activeAccount)) {
        setReauthNotice({
          accountId: activeAccount?.id || "",
          message:
            err?.message ||
            "Your email authorization token has expired. Please reconnect your account to resume syncing.",
        });
        return;
      }
      toast.error(err?.message || "Sync failed.");
    },
  });

  // 5. Bulk / Message Action Mutation (all extended actions)
  const bulkMutation = useMutation({
    mutationFn: async (params: {
      accId: string;
      uids: string[];
      folder: string;
      action:
        | "mark_read"
        | "mark_unread"
        | "star"
        | "unstar"
        | "mark_important"
        | "unmark_important"
        | "trash"
        | "delete"
        | "restore"
        | "archive"
        | "report_spam"
        | "not_spam"
        | "apply_label"
        | "remove_label"
        | "move";
      targetFolder?: string;
      label?: string;
      silent?: boolean;
    }) => {
      return await api.post(`/user/email-accounts/${params.accId}/messages/bulk`, {
        uids: params.uids,
        folder: params.folder,
        action: params.action,
        targetFolder: params.targetFolder,
        label: params.label,
      });
    },
    onSuccess: (_res, vars) => {
      const uidSet = new Set(vars.uids.map(String));
      const removedFromView = ["trash", "archive", "delete", "move", "report_spam", "not_spam", "restore"].includes(
        vars.action
      );
      if (removedFromView) {
        const openKey = getMessageKey(selectedMessage);
        if (openKey && uidSet.has(openKey)) setSelectedMessage(null);
        setCheckedUids(new Set());
      } else if (selectedMessage && uidSet.has(getMessageKey(selectedMessage) || "")) {
        const next = { ...selectedMessage };
        if (vars.action === "mark_read") {
          next.isRead = true;
          next.unread = false;
        } else if (vars.action === "mark_unread") {
          next.isRead = false;
          next.unread = true;
        } else if (vars.action === "star") {
          next.isStarred = true;
          next.starred = true;
        } else if (vars.action === "unstar") {
          next.isStarred = false;
          next.starred = false;
        } else if (vars.action === "mark_important") {
          next.isImportant = true;
        } else if (vars.action === "unmark_important") {
          next.isImportant = false;
        }
        setSelectedMessage(next);
      }
      qc.invalidateQueries({ queryKey: ["mailbox-messages", vars.accId] });
      qc.invalidateQueries({ queryKey: ["mail-summary", vars.accId] });
      if (!vars.silent) {
        toast.success(`Updated (${vars.uids.length}) message(s).`);
      }
    },
    onError: (err: any, vars) => {
      if (isMailReauthError(err, activeAccount)) {
        setReauthNotice({
          accountId: activeAccount?.id || "",
          message:
            err?.message ||
            "Your email authorization token has expired. Please reconnect your account to perform mailbox actions.",
        });
        return;
      }
      if (!vars.silent) toast.error(err?.message || "Failed to update messages.");
    },
  });

  // 6. Selected Message Detail & Conversation Thread
  const selectedUid = selectedMessage ? getMessageKey(selectedMessage) : null;

  const { data: selectedMessageDetail, isLoading: loadingMessageDetail } = useQuery<any>({
    queryKey: ["mailbox-message-detail", selectedAccountId, activeFolder, selectedUid],
    queryFn: async () => {
      if (!selectedAccountId || !selectedUid || selectedMessage?.isDraft) return null;
      return api.get(
        `/user/email-accounts/${selectedAccountId}/messages/${encodeURIComponent(selectedUid)}?folder=${encodeURIComponent(
          activeFolder
        )}`
      );
    },
    enabled: Boolean(selectedAccountId && selectedUid && !selectedMessage?.isDraft),
    retry: 1,
  });

  const { data: threadMessages = [] } = useQuery<any[]>({
    queryKey: ["mailbox-thread", selectedAccountId, selectedUid, selectedMessage?.subject],
    queryFn: async () => {
      if (!selectedAccountId || !selectedUid) return [];
      const res = await api.get(
        `/user/email-accounts/${selectedAccountId}/messages/${encodeURIComponent(
          selectedUid
        )}/thread?subject=${encodeURIComponent(selectedMessage?.subject || "")}`
      );
      return Array.isArray(res?.thread) ? res.thread : [];
    },
    enabled: Boolean(selectedAccountId && selectedUid && !selectedMessage?.isDraft),
  });

  const { data: messageEntityLinks = [] } = useQuery<any[]>({
    queryKey: ["mail-entity-links", selectedAccountId, selectedUid],
    queryFn: async () => {
      if (!selectedAccountId || !selectedUid) return [];
      const res = await api.get(
        `/user/email-accounts/${selectedAccountId}/messages/${encodeURIComponent(selectedUid)}/links`
      );
      return Array.isArray(res?.links) ? res.links : [];
    },
    enabled: Boolean(selectedAccountId && selectedUid && !selectedMessage?.isDraft),
    retry: 0,
  });

  // Load inline cid images safely
  useEffect(() => {
    let cancelled = false;
    const urls: string[] = [];
    const attachments: EmailAttachmentMeta[] = selectedMessageDetail?.attachments || [];
    const inlineImages = attachments.filter(
      (a) => a.isInline && a.contentId && /^image\//i.test(a.contentType || "") && a.size <= 5 * 1024 * 1024
    );
    if (!selectedAccountId || !selectedUid || inlineImages.length === 0) {
      setCidBlobMap({});
      return;
    }
    (async () => {
      const next: Record<string, string> = {};
      await Promise.all(
        inlineImages.map(async (att) => {
          try {
            const url = `/api/user/email-accounts/${selectedAccountId}/messages/${encodeURIComponent(
              selectedUid
            )}/attachments/${encodeURIComponent(att.id)}?folder=${encodeURIComponent(activeFolder)}&inline=1`;
            const blob = await api.getBlob(url);
            if (cancelled) return;
            const objUrl = URL.createObjectURL(blob);
            urls.push(objUrl);
            if (att.contentId) next[att.contentId] = objUrl;
          } catch {}
        })
      );
      if (!cancelled) setCidBlobMap(next);
    })();
    return () => {
      cancelled = true;
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [selectedAccountId, selectedUid, activeFolder, selectedMessageDetail?.attachments]);

  const resolvedMessageHtml = selectedMessageDetail?.html || "";
  const resolvedMessageBody = useMemo(() => {
    if (selectedMessageDetail?.text?.trim()) return selectedMessageDetail.text;
    if (selectedMessageDetail?.html) {
      return decodeHtmlEntities(
        selectedMessageDetail.html
          .replace(/<style[\s\S]*?<\/style>/gi, " ")
          .replace(/<script[\s\S]*?<\/script>/gi, " ")
          .replace(/<[^>]+>/g, " ")
          .replace(/\s+/g, " ")
          .trim()
      );
    }
    return selectedMessage?.body || selectedMessage?.snippet || "";
  }, [selectedMessage, selectedMessageDetail]);

  // Disconnect mutation
  const disconnectMutation = useMutation({
    mutationFn: async (accId: string) => api.post(`/user/email-accounts/${accId}/disconnect`, {}),
    onSuccess: (res: any) => {
      setDisconnectTarget(null);
      setSelectedMessage(null);
      qc.invalidateQueries({ queryKey: ["user-email-accounts"] });
      toast.success(res?.message || "Account disconnected.");
    },
    onError: (err: any) => toast.error(err?.message || "Disconnect failed."),
  });

  const handleSelectMessage = (msg: MailboxMessage) => {
    if (msg.isDraft) {
      setComposeSeed({
        mode: "draft",
        draftId: getMessageKey(msg) || undefined,
        to: Array.isArray(msg.to) ? msg.to : String(msg.to || "").split(",").filter(Boolean),
        cc: Array.isArray(msg.cc) ? msg.cc : [],
        bcc: [],
        subject: msg.subject || "",
        html: msg.body ? `<p>${msg.body}</p>` : "",
      });
      setComposeOpen(true);
      return;
    }
    setSelectedMessage(msg);
    setExpandedThreadUids(new Set());
    if (selectedAccountId && isMessageUnread(msg) && getMessageKey(msg)) {
      bulkMutation.mutate({
        accId: selectedAccountId,
        uids: [getMessageKey(msg)!],
        folder: activeFolder,
        action: "mark_read",
        silent: true,
      });
    }
  };

  const openComposeNew = () => {
    setComposeSeed({ mode: "new", to: [], cc: [], bcc: [], subject: "", html: "" });
    setComposeOpen(true);
  };

  const openReply = (replyAll = false, prefillBody?: string) => {
    if (!selectedMessage) return;
    const rawSender = selectedMessageDetail?.from || selectedMessage.from;
    const senderEmail = parseSenderInfo(rawSender).address || rawSender;
    const selfEmail = (activeAccount?.verifiedMailboxEmail || activeAccount?.email || "").toLowerCase();
    let ccList: string[] = [];
    if (replyAll) {
      const rawTo = selectedMessageDetail?.to || (Array.isArray(selectedMessage.to) ? selectedMessage.to.join(",") : selectedMessage.to) || "";
      const rawCc = selectedMessageDetail?.cc || (Array.isArray(selectedMessage.cc) ? selectedMessage.cc.join(",") : selectedMessage.cc) || "";
      ccList = Array.from(
        new Set(
          `${rawTo},${rawCc}`
            .split(",")
            .map((s) => parseSenderInfo(s).address || s.trim())
            .filter((e) => e && e.includes("@") && e.toLowerCase() !== selfEmail && e.toLowerCase() !== senderEmail.toLowerCase())
        )
      );
    }
    const quotedHtml = `<br/><blockquote style="border-left:2px solid #cbd5e1;padding-left:10px;color:#64748b;margin-top:12px;">On ${
      selectedMessageDetail?.date || selectedMessage.date
    }, ${rawSender} wrote:<br/>${resolvedMessageHtml || resolvedMessageBody}</blockquote>`;
    const intro = prefillBody ? `<p>${prefillBody.replace(/\n/g, "<br/>")}</p>` : "";

    setComposeSeed({
      mode: replyAll ? "reply_all" : "reply",
      to: senderEmail.includes("@") ? [senderEmail] : [],
      cc: ccList,
      bcc: [],
      subject: selectedMessage.subject?.startsWith("Re:") ? selectedMessage.subject : `Re: ${selectedMessage.subject || ""}`,
      html: `${intro}${quotedHtml}`,
      inReplyTo: selectedMessageDetail?.internetMessageId || undefined,
    });
    setComposeOpen(true);
  };

  const openForward = () => {
    if (!selectedMessage) return;
    const rawSender = selectedMessageDetail?.from || selectedMessage.from;
    const fwdHtml = `<br/><div style="border-top:1px solid #cbd5e1;padding-top:10px;margin-top:12px;"><strong>Forwarded message</strong><br/>From: ${rawSender}<br/>Date: ${
      selectedMessageDetail?.date || selectedMessage.date
    }<br/>Subject: ${selectedMessage.subject}<br/><br/>${resolvedMessageHtml || resolvedMessageBody}</div>`;
    setComposeSeed({
      mode: "forward",
      to: [],
      cc: [],
      bcc: [],
      subject: selectedMessage.subject?.startsWith("Fwd:") ? selectedMessage.subject : `Fwd: ${selectedMessage.subject || ""}`,
      html: fwdHtml,
    });
    setComposeOpen(true);
  };

  const handleSnooze = async (until: Date) => {
    if (!selectedAccountId || !selectedUid) return;
    try {
      await api.post(`/user/email-accounts/${selectedAccountId}/messages/${encodeURIComponent(selectedUid)}/snooze`, {
        snoozedUntil: until.toISOString(),
      });
      toast.success(`Snoozed until ${until.toLocaleString()}.`);
      setSelectedMessage(null);
      qc.invalidateQueries({ queryKey: ["mailbox-messages", selectedAccountId] });
      qc.invalidateQueries({ queryKey: ["mail-summary", selectedAccountId] });
    } catch (err: any) {
      toast.error(err?.message || "Failed to snooze message.");
    }
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAccountId || !newFolderName.trim()) return;
    try {
      await api.post(`/user/email-accounts/${selectedAccountId}/folders`, { displayName: newFolderName.trim() });
      setNewFolderName("");
      setNewFolderOpen(false);
      qc.invalidateQueries({ queryKey: ["mailbox-folders", selectedAccountId] });
      toast.success("Folder created.");
    } catch (err: any) {
      toast.error(err?.message || "Could not create folder.");
    }
  };

  const handlePreviewAttachment = async (att: EmailAttachmentMeta) => {
    if (!selectedAccountId || !selectedUid) return;
    setLoadingAttachmentId(att.id);
    try {
      const url = `/api/user/email-accounts/${selectedAccountId}/messages/${encodeURIComponent(
        selectedUid
      )}/attachments/${encodeURIComponent(att.id)}?folder=${encodeURIComponent(activeFolder)}&inline=1`;
      const blob = await api.getBlob(url);
      setPreviewAttachment({ meta: att, blobUrl: URL.createObjectURL(blob) });
    } catch (err: any) {
      toast.error(err?.message || "Failed to preview attachment.");
    } finally {
      setLoadingAttachmentId(null);
    }
  };

  const handleDownloadAttachment = async (att: EmailAttachmentMeta) => {
    if (!selectedAccountId || !selectedUid) return;
    setLoadingAttachmentId(att.id);
    try {
      const url = `/api/user/email-accounts/${selectedAccountId}/messages/${encodeURIComponent(
        selectedUid
      )}/attachments/${encodeURIComponent(att.id)}?folder=${encodeURIComponent(activeFolder)}`;
      await api.download(url, att.filename || "attachment");
    } catch (err: any) {
      toast.error(err?.message || "Download failed.");
    } finally {
      setLoadingAttachmentId(null);
    }
  };

  const handleDownloadAllZip = async () => {
    if (!selectedAccountId || !selectedUid) return;
    try {
      const url = `/api/user/email-accounts/${selectedAccountId}/messages/${encodeURIComponent(
        selectedUid
      )}/attachments-zip?folder=${encodeURIComponent(activeFolder)}`;
      await api.download(url, `attachments-${selectedUid}.zip`);
    } catch (err: any) {
      toast.error(err?.message || "ZIP archive generation failed.");
    }
  };

  const handlePrintMessage = () => {
    if (!selectedMessage) return;
    const win = window.open("", "_blank", "width=840,height=700");
    if (!win) return;
    const safeSubject = escapeHtml(selectedMessage.subject || "Email");
    const safeFrom = escapeHtml(selectedMessageDetail?.from || selectedMessage.from || "");
    const safeTo = escapeHtml(selectedMessageDetail?.to || selectedMessage.to || "");
    const safeDate = escapeHtml(selectedMessageDetail?.date || selectedMessage.date || "");
    const safeBodyHtml = resolvedMessageHtml
      ? sanitizeHtml(resolvedMessageHtml)
      : `<pre style="white-space:pre-wrap">${escapeHtml(resolvedMessageBody || "")}</pre>`;
    win.document.write(
      `<html><head><title>${safeSubject}</title><style>body{font-family:system-ui,sans-serif;padding:24px;color:#0f172a;}</style></head><body><h2>${safeSubject}</h2><p><strong>From:</strong> ${safeFrom}<br/><strong>To:</strong> ${safeTo}<br/><strong>Date:</strong> ${safeDate}</p><hr/>${safeBodyHtml}</body></html>`
    );
    win.document.close();
    win.print();
  };

  if (oauthTabReturnInfo) {
    return (
      <div className="max-w-lg mx-auto my-8 rounded-2xl border border-border bg-card p-6 text-center space-y-4">
        <div
          className={cn(
            "size-12 rounded-2xl mx-auto flex items-center justify-center border",
            oauthTabReturnInfo.status === "success"
              ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
              : "bg-destructive/10 text-destructive border-destructive/20"
          )}
        >
          {oauthTabReturnInfo.status === "success" ? <CheckCircle2 className="size-6" /> : <AlertTriangle className="size-6" />}
        </div>
        <h3 className="text-base font-bold">
          {oauthTabReturnInfo.status === "success" ? "Email Account Connected" : "Authorization Incomplete"}
        </h3>
        <p className="text-xs text-muted-foreground">
          {oauthTabReturnInfo.status === "success"
            ? `${oauthTabReturnInfo.email || oauthTabReturnInfo.provider} verified. You can close this tab.`
            : oauthTabReturnInfo.error}
        </p>
        <Button type="button" size="sm" onClick={() => window.close()}>
          Close Tab
        </Button>
      </div>
    );
  }

  if (loadingAccounts && accounts.length === 0) {
    return (
      <div className="rounded-2xl border border-border bg-card h-[640px] flex items-center justify-center text-xs text-muted-foreground gap-2">
        <Loader2 className="size-5 animate-spin text-primary" /> Loading MasterHRMS Mail...
      </div>
    );
  }

  if (accounts.length === 0) {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-border bg-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center rounded-md bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                Included with Workspace
              </span>
              <h2 className="text-base font-semibold text-foreground">MasterHRMS Default Mail is ready</h2>
            </div>
            <p className="text-sm text-muted-foreground">
              Send business emails immediately using the platform mail service without purchasing an external Mail add-on. Connect Gmail, Outlook, Zoho, IMAP, POP3 or iCloud below whenever an external mailbox is enabled.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              type="button"
              className="min-h-[44px] gap-2"
              onClick={() => {
                setComposeSeed({ mode: "new", to: [], cc: [], bcc: [], subject: "", html: "" });
                setComposeOpen(true);
              }}
            >
              <PenSquare className="size-4" />
              Compose via Default Mail
            </Button>
            <Button type="button" variant="outline" className="min-h-[44px]" asChild>
              <Link href="/tenant/mail-settings">Mail Routing &amp; Defaults</Link>
            </Button>
          </div>
        </div>

        <EmailQuickConnect
          onConnected={(acc) => {
            qc.invalidateQueries({ queryKey: ["user-email-accounts"] });
            if (acc?.id) setSelectedAccountId(acc.id);
          }}
        />

        <MailComposeModal
          open={composeOpen}
          accountId=""
          senderEmail=""
          seed={composeSeed}
          onClose={() => setComposeOpen(false)}
          onSentOrQueued={() => {
            qc.invalidateQueries({ queryKey: ["mail-senders"] });
          }}
        />
      </div>
    );
  }

  const unreadByFolder = summary?.unreadByFolder || {};
  const inboxCategories = summary?.inboxCategories || {};
  const labelsList: any[] = summary?.labels || [];
  const usedBytes = Number(summary?.storageUsedBytes || 0);
  const quotaBytes = Number(summary?.storageQuotaBytes || 16106127360);
  const usedPct = Math.min(100, Math.round((usedBytes / Math.max(1, quotaBytes)) * 100));

  const mailboxesNav = [
    { key: "INBOX", label: "Inbox", icon: Inbox, badge: unreadByFolder.INBOX || 0 },
    { key: "Starred", label: "Starred", icon: Star, badge: summary?.starredCount || 0 },
    { key: "Snoozed", label: "Snoozed", icon: Clock, badge: unreadByFolder.Snoozed || 0 },
    { key: "Sent", label: "Sent", icon: Send, badge: 0 },
    { key: "Drafts", label: "Drafts", icon: FileText, badge: summary?.draftCount || 0 },
    { key: "Archive", label: "Archive", icon: Archive, badge: 0 },
    { key: "Spam", label: "Spam", icon: AlertOctagon, badge: unreadByFolder.Spam || 0 },
    { key: "Trash", label: "Trash", icon: Trash2, badge: unreadByFolder.Trash || 0 },
    { key: "Important", label: "Important", icon: Bookmark, badge: summary?.importantCount || 0 },
    { key: "All", label: "All Mail", icon: Layers, badge: 0 },
  ];

  const currentIdx = displayedMessages.findIndex((m) => getMessageKey(m) === selectedUid);
  const labelColorMap = new Map<string, string>(labelsList.map((l) => [l.name, l.color]));
  const selectableKeys = displayedMessages.filter((m) => !m.isDraft).map(getMessageKey).filter(Boolean) as string[];
  const allChecked = selectableKeys.length > 0 && selectableKeys.every((k) => checkedUids.has(k));

  const sidebarContent = (
    <div className="flex flex-col h-full p-3 gap-3 bg-muted/20 overflow-y-auto">
      {/* Compose Primary Button */}
      <Button
        type="button"
        onClick={openComposeNew}
        className="w-full h-10 rounded-xl shadow-sm font-semibold gap-2 justify-center"
      >
        <Plus className="size-4" />
        Compose
      </Button>

      {/* Connected Accounts Section */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between px-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          <span>Accounts</span>
          <button
            type="button"
            onClick={() => setIsConnectModalOpen(true)}
            className="hover:text-primary p-0.5 rounded"
            title="Connect another account"
          >
            <Plus className="size-3.5" />
          </button>
        </div>
        <div className="space-y-1">
          {accounts.map((acc) => {
            const active = acc.id === selectedAccountId;
            const provKey = inferMailProviderFromAccount(acc.incomingHost, acc.email);
            return (
              <div
                key={acc.id}
                onClick={() => {
                  setSelectedAccountId(acc.id);
                  setSelectedMessage(null);
                  setCurrentPage(1);
                  setMobileNavOpen(false);
                }}
                className={cn(
                  "group flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl cursor-pointer border transition-colors text-xs",
                  active
                    ? "bg-card border-primary/40 shadow-xs"
                    : "border-transparent hover:bg-card/70"
                )}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <MailProviderIcon provider={provKey} size={18} />
                  <div className="min-w-0">
                    <p className="font-semibold text-foreground truncate">{acc.displayName || acc.email.split("@")[0]}</p>
                    <p className="text-[11px] text-muted-foreground truncate">{acc.email}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {acc.status === "CONNECTED" ? (
                    <CheckCircle2 className="size-3.5 text-emerald-500" />
                  ) : (
                    <AlertTriangle className="size-3.5 text-amber-500" />
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDisconnectTarget(acc);
                    }}
                    className="opacity-0 group-hover:opacity-100 p-0.5 text-muted-foreground hover:text-destructive transition-opacity"
                    title="Disconnect"
                  >
                    <LogOut className="size-3" />
                  </button>
                </div>
              </div>
            );
          })}
          <button
            type="button"
            onClick={() => setIsConnectModalOpen(true)}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
          >
            <Plus className="size-3.5" /> Add Account
          </button>
        </div>
      </div>

      {/* Mailboxes Navigation */}
      <div className="space-y-1">
        <div className="px-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Mailboxes</div>
        {mailboxesNav.map((item) => {
          const Icon = item.icon;
          const active = activeFolder === item.key && !activeLabelFilter;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                setActiveFolder(item.key);
                setActiveLabelFilter("");
                setSelectedMessage(null);
                setCurrentPage(1);
                setMobileNavOpen(false);
              }}
              className={cn(
                "w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors",
                active ? "bg-primary/15 text-primary font-semibold" : "text-foreground/80 hover:bg-accent"
              )}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="size-3.5 shrink-0" />
                {item.label}
              </span>
              {item.badge > 0 && (
                <Badge variant={active ? "default" : "secondary"} className="h-4 px-1.5 text-[10px] rounded-full">
                  {item.badge}
                </Badge>
              )}
            </button>
          );
        })}
      </div>

      {/* Folders */}
      <div className="space-y-1">
        <div className="flex items-center justify-between px-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          <span>Folders</span>
          <button type="button" onClick={() => setNewFolderOpen(true)} className="hover:text-primary" title="Create Folder">
            <Plus className="size-3.5" />
          </button>
        </div>
        {customFolders.map((f) => (
          <button
            key={f.folderKey}
            type="button"
            onClick={() => {
              setActiveFolder(f.folderKey);
              setActiveLabelFilter("");
              setSelectedMessage(null);
              setCurrentPage(1);
            }}
            className={cn(
              "w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs transition-colors",
              activeFolder === f.folderKey && !activeLabelFilter ? "bg-primary/15 text-primary font-semibold" : "hover:bg-accent"
            )}
          >
            <span className="flex items-center gap-2 truncate">
              <FolderOpen className="size-3.5 text-primary/70 shrink-0" />
              <span className="truncate">{f.displayName}</span>
            </span>
          </button>
        ))}
      </div>

      {/* Labels */}
      <div className="space-y-1">
        <div className="flex items-center justify-between px-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          <span>Labels</span>
          <button
            type="button"
            onClick={() => {
              setOrgModalTab("labels");
              setOrgModalOpen(true);
            }}
            className="hover:text-primary"
            title="Manage Labels"
          >
            <Plus className="size-3.5" />
          </button>
        </div>
        {labelsList.map((lb) => (
          <button
            key={lb.id}
            type="button"
            onClick={() => {
              setActiveFolder("All");
              setActiveLabelFilter(lb.name);
              setSelectedMessage(null);
              setCurrentPage(1);
            }}
            className={cn(
              "w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs transition-colors",
              activeLabelFilter === lb.name ? "bg-primary/15 text-primary font-semibold" : "hover:bg-accent"
            )}
          >
            <span className="size-2.5 rounded-full shrink-0" style={{ backgroundColor: lb.color }} />
            <span className="truncate">{lb.name}</span>
          </button>
        ))}
      </div>

      {/* Storage & Tools Footer */}
      <div className="mt-auto pt-3 border-t border-border space-y-2.5">
        <div className="space-y-1 px-1">
          <div className="flex justify-between text-[11px] text-muted-foreground">
            <span>{formatFileSize(usedBytes)} used</span>
            <span>{formatFileSize(quotaBytes)}</span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
            <div className="h-full bg-primary rounded-full" style={{ width: `${Math.max(4, usedPct)}%` }} />
          </div>
        </div>

        <div className="grid grid-cols-5 gap-1">
          {[
            { tab: "rules", icon: Filter, title: "Filter Rules" },
            { tab: "signatures", icon: PenTool, title: "Signatures" },
            { tab: "templates", icon: FileText, title: "Templates" },
            { tab: "contacts", icon: Users, title: "Mail Contacts" },
            { tab: "preferences", icon: Sliders, title: "OOO & Settings" },
          ].map((tool) => {
            const Icon = tool.icon;
            return (
              <Button aria-label={tool.title}
                key={tool.tab}
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-full"
                title={tool.title}
                onClick={() => {
                  setOrgModalTab(tool.tab as any);
                  setOrgModalOpen(true);
                }}
              >
                <Icon className="size-3.5" />
              </Button>
            );
          })}
        </div>
      </div>
    </div>
  );

  return (
    <div className="font-sans">
      {/* Unified Top Mail Search & AI Bar */}
      <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden flex flex-col">
        <div className="px-3.5 py-2.5 border-b border-border bg-muted/20 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 flex-1 min-w-[240px] max-w-2xl">
            <Button aria-label="Toggle menu"
              type="button"
              variant="outline"
              size="icon"
              className="size-8 lg:hidden shrink-0"
              onClick={() => setMobileNavOpen(!mobileNavOpen)}
            >
              <Menu className="size-4" />
            </Button>
            <div className="relative flex-1">
              <Search className="size-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search mail (from: to: subject: has:attachment is:unread after:YYYY-MM-DD)..."
                className="h-9 pl-8 pr-3 text-xs rounded-xl bg-background"
              />
            </div>
            <Popover>
              <PopoverTrigger asChild>
                <Button type="button" variant="outline" size="sm" className="h-9 text-xs hidden sm:inline-flex">
                  Operators
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-60 p-2 space-y-1 text-xs" align="start">
                <p className="font-semibold text-[11px] px-1 text-muted-foreground">Quick Search Filters</p>
                {["from:", "to:", "subject:", "has:attachment", "is:unread", "is:starred", "is:important", "after:"].map(
                  (op) => (
                    <button
                      key={op}
                      type="button"
                      onClick={() => setSearchQuery((prev) => `${prev ? `${prev} ` : ""}${op}`)}
                      className="w-full text-left px-2 py-1 rounded hover:bg-accent font-mono text-[11px]"
                    >
                      {op}
                    </button>
                  )
                )}
              </PopoverContent>
            </Popover>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 text-xs border-primary/30 text-primary hover:bg-primary/5"
              onClick={() => {
                setUtilityTab("tasks");
                setUtilityOpen(!utilityOpen);
              }}
            >
              <CheckSquare className="size-3.5" />
              Workspace Hub
            </Button>
            <Button aria-label="Mailbox Settings & OOO"
              type="button"
              variant="ghost"
              size="icon"
              className="size-8"
              title="Mailbox Settings & OOO"
              onClick={() => {
                setOrgModalTab("preferences");
                setOrgModalOpen(true);
              }}
            >
              <Settings className="size-4" />
            </Button>
            <Link href="/settings/email-accounts" className="text-xs text-muted-foreground hover:text-foreground px-1.5">
              Accounts
            </Link>
          </div>
        </div>

        {/* M-P2-12: Inline Outlook / Email 424 MAIL_REAUTH_REQUIRED Reconnect Banner */}
        {(isMailReauthError(messagesErrorObj, activeAccount) ||
          (reauthNotice && (!reauthNotice.accountId || reauthNotice.accountId === activeAccount?.id))) &&
          activeAccount && (
            <div
              role="alert"
              data-testid="mail-reauth-banner"
              className="px-4 py-3 border-b border-amber-300/80 dark:border-amber-700/60 bg-amber-50/90 dark:bg-amber-950/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <AlertTriangle className="size-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="min-w-0 space-y-0.5">
                  <p className="text-xs font-semibold text-amber-950 dark:text-amber-100">
                    {getAccountProviderLabel(activeAccount)} session expired — reconnection required ({activeAccount.email})
                  </p>
                  <p className="text-xs text-amber-800 dark:text-amber-200/90">
                    {reauthNotice?.message ||
                      (messagesErrorObj as any)?.message ||
                      activeAccount.statusMessage ||
                      "Your OAuth token is no longer valid (HTTP 424 MAIL_REAUTH_REQUIRED). Reconnect to resume syncing and sending mail."}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setReconnectTarget(activeAccount);
                    setIsConnectModalOpen(true);
                  }}
                  className="gap-1.5 text-xs font-semibold"
                >
                  <RefreshCw className="size-3.5" />
                  Reconnect {getAccountProviderLabel(activeAccount)} / Email Account
                </Button>
                <Button type="button" size="sm" variant="outline" asChild className="text-xs">
                  <Link href="/settings/email-accounts">Email Accounts</Link>
                </Button>
              </div>
            </div>
          )}

        {/* Main 3/4 Column Workspace */}
        <div className="flex flex-col lg:flex-row min-h-[640px] lg:h-[calc(100vh-14.5rem)] relative overflow-hidden">
          {/* Mobile Slide-Over Sidebar */}
          {mobileNavOpen && (
            <div className="fixed inset-0 z-50 lg:hidden flex">
              <div className="w-64 bg-card border-r border-border h-full shadow-xl">{sidebarContent}</div>
              <div className="flex-1 bg-black/40" onClick={() => setMobileNavOpen(false)} />
            </div>
          )}

          {/* Left Navigation Column (Desktop) */}
          <aside className="hidden lg:block w-[245px] shrink-0 border-r border-border">{sidebarContent}</aside>

          {/* Center Message List Column */}
          <section
            className={cn(
              "w-full lg:w-[375px] xl:w-[400px] shrink-0 border-r border-border flex flex-col bg-card",
              selectedMessage ? "hidden lg:flex" : "flex"
            )}
          >
            {/* Priority Category Tabs inside INBOX */}
            {activeFolder === "INBOX" && !activeLabelFilter && (
              <div className="px-2.5 pt-2 border-b border-border flex items-center gap-1 overflow-x-auto">
                {(
                  [
                    { key: "all", label: "All", count: inboxCategories.primary + inboxCategories.updates + inboxCategories.promotions || 0 },
                    { key: "primary", label: "Primary", count: inboxCategories.primary || 0 },
                    { key: "updates", label: "Updates", count: inboxCategories.updates || 0 },
                    { key: "promotions", label: "Promotions", count: inboxCategories.promotions || 0 },
                  ] as const
                ).map((cat) => (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => {
                      setInboxCategory(cat.key);
                      setCurrentPage(1);
                    }}
                    className={cn(
                      "px-2.5 py-2 text-xs font-medium border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap",
                      inboxCategory === cat.key
                        ? "border-primary text-primary font-semibold"
                        : "border-transparent text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <span>{cat.label}</span>
                    {cat.count > 0 && (
                      <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
                        {cat.count}
                      </Badge>
                    )}
                  </button>
                ))}
              </div>
            )}

            {/* List Action Strip */}
            <div className="px-3 py-2 border-b border-border flex items-center justify-between gap-2 bg-muted/10 text-xs">
              <div className="flex items-center gap-2">
                <Checkbox
                  checked={allChecked}
                  onCheckedChange={() => {
                    if (allChecked) setCheckedUids(new Set());
                    else setCheckedUids(new Set(selectableKeys));
                  }}
                />
                <Button aria-label="Sync Inbox"
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-7"
                  title="Sync Inbox"
                  onClick={() => selectedAccountId && syncNowMutation.mutate({ accId: selectedAccountId, mode: "incremental" })}
                >
                  <RefreshCw className={cn("size-3.5", syncNowMutation.isPending && "animate-spin")} />
                </Button>
                <select
                  value={filterTab}
                  onChange={(e) => {
                    setFilterTab(e.target.value as any);
                    setCurrentPage(1);
                  }}
                  className="h-7 rounded-md border border-input bg-background px-1.5 text-[11px]"
                >
                  <option value="all">Filter: All</option>
                  <option value="unread">Unread</option>
                  <option value="starred">Starred</option>
                  <option value="has_attachments">Attachments</option>
                </select>
              </div>
              <button
                type="button"
                onClick={() => setSortDirection((s) => (s === "desc" ? "asc" : "desc"))}
                className="text-[11px] text-muted-foreground hover:text-foreground"
              >
                Sort: Date {sortDirection === "desc" ? "↓" : "↑"}
              </button>
            </div>

            {/* Bulk Toolbar when messages selected */}
            {checkedUids.size > 0 && selectedAccountId && (
              <div className="px-3 py-1.5 border-b border-border bg-primary/10 flex flex-wrap items-center gap-1 text-xs">
                <span className="font-semibold text-primary mr-1">{checkedUids.size} selected</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-6 px-2 text-[11px]"
                  onClick={() =>
                    bulkMutation.mutate({ accId: selectedAccountId, uids: Array.from(checkedUids), folder: activeFolder, action: "mark_read" })
                  }
                >
                  Read
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-6 px-2 text-[11px]"
                  onClick={() => {
                    const uids = Array.from(checkedUids);
                    const fromFolder = activeFolder;
                    bulkMutation.mutate({ accId: selectedAccountId, uids, folder: fromFolder, action: "archive" });
                    toast.success(`Archived ${uids.length} message${uids.length === 1 ? "" : "s"}`, {
                      action: {
                        label: "Undo",
                        onClick: () =>
                          bulkMutation.mutate({ accId: selectedAccountId, uids, folder: "Archive", action: "move", targetFolder: fromFolder }),
                      },
                    });
                  }}
                >
                  Archive
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-6 px-2 text-[11px] text-destructive"
                  onClick={async () => {
                    const uids = Array.from(checkedUids);
                    if (activeFolder === "Trash") {
                      const ok = await confirmAction({
                        title: "Permanently Delete Messages?",
                        description: `This will permanently delete ${uids.length} message${uids.length === 1 ? "" : "s"} from Trash. This action cannot be undone.`,
                        confirmLabel: "Delete Permanently",
                        destructive: true,
                      });
                      if (!ok) return;
                    }
                    bulkMutation.mutate({
                      accId: selectedAccountId,
                      uids,
                      folder: activeFolder,
                      action: activeFolder === "Trash" ? "delete" : "trash",
                    });
                  }}
                >
                  {activeFolder === "Trash" ? "Delete" : "Trash"}
                </Button>
                {labelsList.length > 0 && (
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button type="button" variant="ghost" size="sm" className="h-6 px-2 text-[11px] gap-1">
                        <Tag className="size-3" /> Label
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-40 p-1" align="start">
                      {labelsList.map((lb) => (
                        <button
                          key={lb.id}
                          type="button"
                          onClick={() =>
                            bulkMutation.mutate({
                              accId: selectedAccountId,
                              uids: Array.from(checkedUids),
                              folder: activeFolder,
                              action: "apply_label",
                              label: lb.name,
                            })
                          }
                          className="w-full text-left px-2 py-1 text-xs rounded hover:bg-accent flex items-center gap-2"
                        >
                          <span className="size-2.5 rounded-full" style={{ backgroundColor: lb.color }} />
                          {lb.name}
                        </button>
                      ))}
                    </PopoverContent>
                  </Popover>
                )}
              </div>
            )}

            {/* Message List Rows */}
            <div className="flex-1 overflow-y-auto divide-y divide-border">
              {loadingMessages ? (
                <div className="p-8 flex flex-col items-center gap-2 text-xs text-muted-foreground">
                  <Loader2 className="size-5 animate-spin text-primary" />
                  <span>Loading messages...</span>
                </div>
              ) : messagesError ? (
                <div className="p-6 text-center space-y-3 text-xs">
                  <AlertTriangle className="size-6 mx-auto text-amber-500" />
                  <p className="font-semibold">
                    {isMailReauthError(messagesErrorObj, activeAccount)
                      ? `${getAccountProviderLabel(activeAccount)} Reconnection Required`
                      : "Mailbox Sync Warning"}
                  </p>
                  <p className="text-muted-foreground">
                    {isMailReauthError(messagesErrorObj, activeAccount)
                      ? "Your email account authorization expired (424 MAIL_REAUTH_REQUIRED). Reconnect your account to restore mailbox access."
                      : (messagesErrorObj as any)?.message || "Could not load folder"}
                  </p>
                  <div className="flex flex-wrap justify-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant={isMailReauthError(messagesErrorObj, activeAccount) ? "primary" : "outline"}
                      onClick={() => {
                        setReconnectTarget(activeAccount);
                        setIsConnectModalOpen(true);
                      }}
                    >
                      Reconnect {getAccountProviderLabel(activeAccount)} / Email Account
                    </Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => refetchMessages()}>
                      Retry
                    </Button>
                  </div>
                </div>
              ) : displayedMessages.length === 0 ? (
                <div className="p-10 text-center space-y-2 text-xs text-muted-foreground">
                  <Mail className="size-8 mx-auto opacity-30" />
                  <p className="font-medium text-foreground">No messages in {activeLabelFilter || activeFolder}</p>
                  <p>Try syncing or switching filters.</p>
                </div>
              ) : (
                displayedMessages.map((msg, idx) => {
                  const mKey = getMessageKey(msg) || `row-${idx}`;
                  const active = selectedUid === mKey;
                  const unread = isMessageUnread(msg);
                  const starred = isMessageStarred(msg);
                  const sender = parseSenderInfo(msg.from);
                  const checked = checkedUids.has(mKey);
                  return (
                    <div
                      key={mKey}
                      onClick={() => handleSelectMessage(msg)}
                      className={cn(
                        "px-3 py-3 cursor-pointer flex items-start gap-2.5 transition-colors hover:bg-accent/50",
                        active && "bg-primary/10 border-l-2 border-l-primary",
                        unread && !active && "bg-muted/20"
                      )}
                    >
                      <div className="flex items-center gap-1.5 pt-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <Checkbox
                          checked={checked}
                          onCheckedChange={() => {
                            const next = new Set(checkedUids);
                            if (checked) next.delete(mKey);
                            else next.add(mKey);
                            setCheckedUids(next);
                          }}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            selectedAccountId &&
                            bulkMutation.mutate({
                              accId: selectedAccountId,
                              uids: [mKey],
                              folder: activeFolder,
                              action: starred ? "unstar" : "star",
                              silent: true,
                            })
                          }
                          className="p-0.5"
                        >
                          <Star className={cn("size-3.5", starred ? "fill-amber-400 text-amber-400" : "text-muted-foreground/50")} />
                        </button>
                      </div>

                      <div className="size-8 rounded-full bg-primary/10 text-primary text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                        {sender.initials}
                      </div>

                      <div className="flex-1 min-w-0 space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className={cn("text-xs truncate", unread ? "font-bold text-foreground" : "font-medium text-foreground/90")}>
                            {sender.name}
                          </span>
                          <span className="text-[11px] text-muted-foreground shrink-0 flex items-center gap-1">
                            {msg.hasAttachments && <Paperclip className="size-3" />}
                            {formatCompactRelativeDate(msg.date)}
                          </span>
                        </div>
                        <p className={cn("text-xs truncate", unread ? "font-semibold text-foreground" : "text-foreground/85")}>
                          {msg.subject || "(No Subject)"}
                        </p>
                        <p className="text-[11px] text-muted-foreground line-clamp-1">{msg.snippet}</p>
                        {(msg.isImportant || (msg.labels && msg.labels.length > 0)) && (
                          <div className="flex flex-wrap gap-1 pt-0.5">
                            {msg.isImportant && (
                              <Badge variant="outline" className="h-4 px-1 text-[9px] border-amber-500/40 text-amber-600">
                                Important
                              </Badge>
                            )}
                            {(msg.labels || []).map((lb) => (
                              <span
                                key={lb}
                                className="inline-flex items-center gap-1 px-1.5 py-0 rounded text-[9px] font-medium border border-border"
                              >
                                <span
                                  className="size-1.5 rounded-full"
                                  style={{ backgroundColor: labelColorMap.get(lb) || "#6366f1" }}
                                />
                                {lb}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Pagination Footer */}
            {messagesPayload && messagesPayload.totalPages > 1 && (
              <div className="px-3 py-2 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  Page {messagesPayload.page} of {messagesPayload.totalPages} ({messagesPayload.total})
                </span>
                <div className="flex items-center gap-1">
                  <Button aria-label="Previous"
                    type="button"
                    variant="outline"
                    size="icon"
                    className="size-7"
                    disabled={currentPage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="size-3.5" />
                  </Button>
                  <Button aria-label="Next"
                    type="button"
                    variant="outline"
                    size="icon"
                    className="size-7"
                    disabled={!messagesPayload.hasMore}
                    onClick={() => setCurrentPage((p) => p + 1)}
                  >
                    <ChevronRight className="size-3.5" />
                  </Button>
                </div>
              </div>
            )}
          </section>

          {/* Right Reading Pane */}
          <main className={cn("flex-1 min-w-0 flex flex-col bg-background/40", !selectedMessage ? "hidden lg:flex" : "flex")}>
            {!selectedMessage ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-8 text-xs text-muted-foreground space-y-3">
                <div className="size-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
                  <MailOpen className="size-7" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-foreground">Select a conversation to read</p>
                  <p className="mt-1 max-w-xs">
                    Read messages safely, preview attachments, convert emails to To-Do or Project tasks, log CRM leads/deals, or schedule Calendar events from the side panel.
                  </p>
                </div>
              </div>
            ) : (
              <>
                {/* Reading Toolbar */}
                <div className="px-4 py-2 border-b border-border bg-card flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    <Button aria-label="Go back" type="button" variant="ghost" size="icon" className="size-8 lg:hidden" onClick={() => setSelectedMessage(null)}>
                      <ArrowLeft className="size-4" />
                    </Button>
                    {selectedAccountId && selectedUid && (
                      <>
                        <Button aria-label="Archive"
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-8"
                          title="Archive"
                          onClick={() =>
                            bulkMutation.mutate({ accId: selectedAccountId, uids: [selectedUid], folder: activeFolder, action: "archive" })
                          }
                        >
                          <Archive className="size-4" />
                        </Button>
                        {activeFolder === "Trash" || activeFolder === "Spam" ? (
                          <Button aria-label="Restore to Inbox"
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-8"
                            title="Restore to Inbox"
                            onClick={() =>
                              bulkMutation.mutate({
                                accId: selectedAccountId,
                                uids: [selectedUid],
                                folder: activeFolder,
                                action: activeFolder === "Spam" ? "not_spam" : "restore",
                              })
                            }
                          >
                            <RotateCcw className="size-4" />
                          </Button>
                        ) : (
                          <Button aria-label="Report Spam"
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-8"
                            title="Report Spam"
                            onClick={() =>
                              bulkMutation.mutate({ accId: selectedAccountId, uids: [selectedUid], folder: activeFolder, action: "report_spam" })
                            }
                          >
                            <AlertOctagon className="size-4" />
                          </Button>
                        )}
                        <Button aria-label={activeFolder === "Trash" ? "Delete Forever" : "Move to Trash"}
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-8 hover:text-destructive"
                          title={activeFolder === "Trash" ? "Delete Forever" : "Move to Trash"}
                          onClick={() =>
                            bulkMutation.mutate({
                              accId: selectedAccountId,
                              uids: [selectedUid],
                              folder: activeFolder,
                              action: activeFolder === "Trash" ? "delete" : "trash",
                            })
                          }
                        >
                          <Trash2 className="size-4" />
                        </Button>

                        {/* Snooze Popover */}
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button aria-label="Snooze Email" type="button" variant="ghost" size="icon" className="size-8" title="Snooze Email">
                              <Clock className="size-4" />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-56 p-2 space-y-1.5 text-xs" align="start">
                            <p className="font-semibold px-1">Snooze Until</p>
                            <button
                              type="button"
                              onClick={() => {
                                const d = new Date();
                                d.setHours(18, 0, 0, 0);
                                if (d.getTime() <= Date.now()) d.setDate(d.getDate() + 1);
                                handleSnooze(d);
                              }}
                              className="w-full text-left px-2 py-1.5 rounded hover:bg-accent"
                            >
                              Later Today (6:00 PM)
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const d = new Date();
                                d.setDate(d.getDate() + 1);
                                d.setHours(9, 0, 0, 0);
                                handleSnooze(d);
                              }}
                              className="w-full text-left px-2 py-1.5 rounded hover:bg-accent"
                            >
                              Tomorrow (9:00 AM)
                            </button>
                            <div className="pt-1 border-t border-border space-y-1.5">
                              <Input type="datetime-local" value={customSnoozeAt} onChange={(e) => setCustomSnoozeAt(e.target.value)} className="h-7 text-[11px]" />
                              <Button
                                type="button"
                                size="sm"
                                className="w-full h-7 text-[11px]"
                                onClick={() => customSnoozeAt && handleSnooze(new Date(customSnoozeAt))}
                              >
                                Set Custom Time
                              </Button>
                            </div>
                          </PopoverContent>
                        </Popover>

                        {/* Move Folder Popover */}
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button aria-label="Move to Folder" type="button" variant="ghost" size="icon" className="size-8" title="Move to Folder">
                              <FolderOpen className="size-4" />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-48 p-1 text-xs" align="start">
                            {["INBOX", "Archive", "Trash", ...customFolders.map((f) => f.folderKey)].map((fk) => (
                              <button
                                key={fk}
                                type="button"
                                onClick={() =>
                                  bulkMutation.mutate({
                                    accId: selectedAccountId,
                                    uids: [selectedUid],
                                    folder: activeFolder,
                                    action: "move",
                                    targetFolder: fk,
                                  })
                                }
                                className="w-full text-left px-2.5 py-1.5 rounded hover:bg-accent"
                              >
                                {fk}
                              </button>
                            ))}
                          </PopoverContent>
                        </Popover>

                        {/* Apply Label Popover */}
                        {labelsList.length > 0 && (
                          <Popover>
                            <PopoverTrigger asChild>
                              <Button aria-label="Apply Label" type="button" variant="ghost" size="icon" className="size-8" title="Apply Label">
                                <Tag className="size-4" />
                              </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-44 p-1 text-xs" align="start">
                              {labelsList.map((lb) => {
                                const has = selectedMessage.labels?.includes(lb.name);
                                return (
                                  <button
                                    key={lb.id}
                                    type="button"
                                    onClick={() =>
                                      bulkMutation.mutate({
                                        accId: selectedAccountId,
                                        uids: [selectedUid],
                                        folder: activeFolder,
                                        action: has ? "remove_label" : "apply_label",
                                        label: lb.name,
                                      })
                                    }
                                    className="w-full text-left px-2 py-1.5 rounded hover:bg-accent flex items-center justify-between"
                                  >
                                    <span className="flex items-center gap-2">
                                      <span className="size-2.5 rounded-full" style={{ backgroundColor: lb.color }} />
                                      {lb.name}
                                    </span>
                                    {has && <CheckCircle2 className="size-3.5 text-primary shrink-0" />}
                                  </button>
                                );
                              })}
                            </PopoverContent>
                          </Popover>
                        )}
                      </>
                    )}
                    <Button aria-label="Print Email" type="button" variant="ghost" size="icon" className="size-8" title="Print Email" onClick={handlePrintMessage}>
                      <Printer className="size-4" />
                    </Button>
                    <Button aria-label="View Original Headers" type="button" variant="ghost" size="icon" className="size-8" title="View Original Headers" onClick={() => setHeadersOpen(true)}>
                      <Code2 className="size-4" />
                    </Button>
                  </div>

                  <div className="flex items-center gap-1">
                    {selectedAccountId && selectedUid && (
                      <>
                        <Button aria-label="Mute Conversation"
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-8"
                          title="Mute Conversation"
                          onClick={async () => {
                            await api.post(`/user/email-accounts/${selectedAccountId}/messages/${encodeURIComponent(selectedUid)}/mute`, { muted: true });
                            toast.success("Thread muted and archived.");
                            setSelectedMessage(null);
                            qc.invalidateQueries({ queryKey: ["mailbox-messages", selectedAccountId] });
                          }}
                        >
                          <VolumeX className="size-4" />
                        </Button>
                        <Button aria-label="Block Sender"
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-8"
                          title="Block Sender"
                          onClick={async () => {
                            const addr = parseSenderInfo(selectedMessageDetail?.from || selectedMessage.from).address;
                            if (!addr) return;
                            await api.post(`/user/email-accounts/${selectedAccountId}/messages/${encodeURIComponent(selectedUid)}/block-sender`, {
                              senderEmail: addr,
                              blocked: true,
                            });
                            toast.success(`Blocked sender ${addr}.`);
                            setSelectedMessage(null);
                            qc.invalidateQueries({ queryKey: ["mailbox-messages", selectedAccountId] });
                          }}
                        >
                          <Ban className="size-4" />
                        </Button>
                      </>
                    )}
                    <span className="h-4 w-px bg-border mx-1" />
                    <Button aria-label="Previous"
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-8"
                      disabled={currentIdx <= 0}
                      onClick={() => currentIdx > 0 && handleSelectMessage(displayedMessages[currentIdx - 1])}
                    >
                      <ChevronLeft className="size-4" />
                    </Button>
                    <Button aria-label="Next"
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-8"
                      disabled={currentIdx < 0 || currentIdx >= displayedMessages.length - 1}
                      onClick={() =>
                        currentIdx >= 0 &&
                        currentIdx < displayedMessages.length - 1 &&
                        handleSelectMessage(displayedMessages[currentIdx + 1])
                      }
                    >
                      <ChevronRight className="size-4" />
                    </Button>
                  </div>
                </div>

                {/* Reading Body Area */}
                <div className="flex-1 overflow-y-auto p-5 space-y-4">
                  {/* Subject & Meta Badges */}
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <h2 className="text-lg font-bold text-foreground leading-snug">{selectedMessage.subject || "(No Subject)"}</h2>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <Badge variant="outline" className="text-[11px]">
                        {activeFolder}
                      </Badge>
                      {selectedAccountId && selectedUid && (
                        <button
                          type="button"
                          onClick={() =>
                            bulkMutation.mutate({
                              accId: selectedAccountId,
                              uids: [selectedUid],
                              folder: activeFolder,
                              action: selectedMessage.isImportant ? "unmark_important" : "mark_important",
                              silent: true,
                            })
                          }
                          className={cn(
                            "px-2 py-0.5 rounded-md border text-[11px] font-medium inline-flex items-center gap-1",
                            selectedMessage.isImportant
                              ? "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400"
                              : "border-border text-muted-foreground hover:text-foreground"
                          )}
                        >
                          {selectedMessage.isImportant ? (
                            <>
                              <Star className="size-3 fill-current" /> Important
                            </>
                          ) : (
                            "Mark Important"
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Calendar Meeting Invite Banner if Detected */}
                  {selectedMessageDetail?.calendarInvite?.detected && (
                    <div className="p-3 rounded-xl border border-primary/25 bg-primary/5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <CalendarPlus className="size-4 text-primary shrink-0" />
                        <span>
                          Meeting details detected: <strong>{selectedMessageDetail.calendarInvite.title}</strong>
                        </span>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        className="h-7 text-[11px]"
                        onClick={() => {
                          setUtilityTab("calendar");
                          setUtilityOpen(true);
                        }}
                      >
                        Add to Calendar
                      </Button>
                    </div>
                  )}

                  {/* Linked Workspace Records Strip (Two-Way Deep Links) */}
                  {messageEntityLinks.length > 0 && (
                    <div className="p-2.5 rounded-xl border border-border bg-muted/20 flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="text-[11px] font-semibold text-muted-foreground mr-1">Linked:</span>
                      {messageEntityLinks.map((lnk: any) => (
                        <a
                          key={lnk.id}
                          href={sanitizeSafeHref(lnk.resolvedUrl || "#")}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-border bg-background hover:border-primary text-[11px] font-medium text-foreground"
                        >
                          <span className="text-[9px] uppercase text-primary font-semibold">
                            {String(lnk.entityType).replace(/_/g, " ")}
                          </span>
                          <span className="truncate max-w-[180px]">{lnk.hydrated?.title || lnk.entityLabel}</span>
                          {lnk.hydrated?.status && (
                            <span className="text-[9px] text-muted-foreground">({lnk.hydrated.status})</span>
                          )}
                        </a>
                      ))}
                    </div>
                  )}

                  {/* Earlier Messages in Thread (Expandable Conversation History) */}
                  {threadMessages.length > 1 && (
                    <div className="space-y-2">
                      {threadMessages
                        .filter((t) => String(t.uid) !== String(selectedUid))
                        .map((t) => {
                          const open = expandedThreadUids.has(String(t.uid));
                          const s = parseSenderInfo(t.from);
                          return (
                            <div key={t.uid} className="rounded-xl border border-border bg-card overflow-hidden">
                              <button
                                type="button"
                                onClick={() => {
                                  const next = new Set(expandedThreadUids);
                                  if (open) next.delete(String(t.uid));
                                  else next.add(String(t.uid));
                                  setExpandedThreadUids(next);
                                }}
                                className="w-full px-3.5 py-2 flex items-center justify-between text-xs hover:bg-muted/30"
                              >
                                <span className="font-semibold">
                                  {s.name} <span className="font-normal text-muted-foreground">— {t.snippet?.slice(0, 70)}</span>
                                </span>
                                <span className="text-[11px] text-muted-foreground shrink-0">{formatCompactRelativeDate(t.date)}</span>
                              </button>
                              {open && (
                                <div className="p-3.5 border-t border-border text-xs">
                                  {t.html ? (
                                    <EmailHtmlFrame html={t.html} blockExternalImages={blockExternalImages} />
                                  ) : (
                                    <pre className="whitespace-pre-wrap font-sans leading-relaxed">{t.text || t.snippet}</pre>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                    </div>
                  )}

                  {/* Main Message Card */}
                  <div className="rounded-2xl border border-border bg-card p-4 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-border">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="size-10 rounded-full bg-primary/10 text-primary font-bold text-xs flex items-center justify-center shrink-0">
                          {parseSenderInfo(selectedMessageDetail?.from || selectedMessage.from).initials}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-foreground truncate">
                            {parseSenderInfo(selectedMessageDetail?.from || selectedMessage.from).name}{" "}
                            <span className="text-xs font-normal text-muted-foreground">
                              &lt;{parseSenderInfo(selectedMessageDetail?.from || selectedMessage.from).address}&gt;
                            </span>
                          </p>
                          <p className="text-xs text-muted-foreground truncate">
                            To: {selectedMessageDetail?.to || (Array.isArray(selectedMessage.to) ? selectedMessage.to.join(", ") : selectedMessage.to)}
                            {selectedMessageDetail?.cc ? ` • Cc: ${selectedMessageDetail.cc}` : ""}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <span>{new Date(selectedMessageDetail?.date || selectedMessage.date || Date.now()).toLocaleString()}</span>
                        {resolvedMessageHtml && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-6 px-2 text-[10px]"
                            onClick={() => setRenderMode(renderMode === "rich" ? "text" : "rich")}
                          >
                            {renderMode === "rich" ? "Plain" : "Rich"}
                          </Button>
                        )}
                      </div>
                    </div>

                    {loadingMessageDetail ? (
                      <div className="py-10 flex items-center justify-center gap-2 text-xs text-muted-foreground">
                        <Loader2 className="size-4 animate-spin text-primary" /> Loading full message...
                      </div>
                    ) : renderMode === "rich" && resolvedMessageHtml ? (
                      <EmailHtmlFrame
                        html={resolvedMessageHtml}
                        cidBlobMap={cidBlobMap}
                        blockExternalImages={blockExternalImages}
                      />
                    ) : (
                      <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-foreground">
                        {resolvedMessageBody}
                      </pre>
                    )}

                    {/* Attachments */}
                    {Array.isArray(selectedMessageDetail?.attachments) && selectedMessageDetail.attachments.length > 0 && (
                      <div className="pt-3 border-t border-border space-y-2.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold flex items-center gap-1.5">
                            <Paperclip className="size-3.5 text-primary" />
                            {selectedMessageDetail.attachments.length} Attachment(s)
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 text-xs text-primary gap-1"
                            onClick={handleDownloadAllZip}
                          >
                            <Download className="size-3.5" /> Download All (.zip)
                          </Button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {selectedMessageDetail.attachments.map((att: EmailAttachmentMeta) => (
                            <div
                              key={att.id}
                              className="p-2.5 rounded-xl border border-border bg-muted/30 flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="font-medium truncate">{att.filename}</p>
                                <p className="text-[11px] text-muted-foreground">{formatFileSize(att.size)}</p>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                {(/^(image\/|application\/pdf)/i.test(att.contentType || "")) && (
                                  <Button aria-label="View details"
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="size-7"
                                    disabled={loadingAttachmentId === att.id}
                                    onClick={() => handlePreviewAttachment(att)}
                                  >
                                    <Eye className="size-3.5" />
                                  </Button>
                                )}
                                <Button aria-label="Download"
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="size-7"
                                  disabled={loadingAttachmentId === att.id}
                                  onClick={() => handleDownloadAttachment(att)}
                                >
                                  <Download className="size-3.5" />
                                </Button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Action Buttons Strip */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Button type="button" size="sm" className="gap-1.5" onClick={() => openReply(false)}>
                      <Reply className="size-3.5" /> Reply
                    </Button>
                    <Button type="button" size="sm" variant="outline" className="gap-1.5" onClick={() => openReply(true)}>
                      <ReplyAll className="size-3.5" /> Reply All
                    </Button>
                    <Button type="button" size="sm" variant="outline" className="gap-1.5" onClick={openForward}>
                      <Forward className="size-3.5" /> Forward
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="gap-1.5 ml-auto text-primary border-primary/30"
                      onClick={() => {
                        setUtilityTab("tasks");
                        setUtilityOpen(true);
                      }}
                    >
                      <CheckSquare className="size-3.5" /> Convert to Task / Lead
                    </Button>
                  </div>
                </div>
              </>
            )}
          </main>

          {/* Expandable Right MasterHRMS Utility Panel */}
          {utilityOpen && selectedAccountId && (
            <MailUtilityPanel
              accountId={selectedAccountId}
              messageUid={selectedUid || undefined}
              subject={selectedMessage?.subject || ""}
              from={selectedMessageDetail?.from || selectedMessage?.from || ""}
              bodyText={resolvedMessageBody || selectedMessage?.snippet || ""}
              attachments={selectedMessageDetail?.attachments || []}
              calendarInvite={selectedMessageDetail?.calendarInvite || null}
              activeTab={utilityTab}
              onTabChange={setUtilityTab}
              onClose={() => setUtilityOpen(false)}
              onReplyRsvp={(status) =>
                openReply(false, `RSVP Response: ${status.toUpperCase()} for "${selectedMessage?.subject || "Meeting"}".`)
              }
            />
          )}

          {/* Far-Right MasterHRMS Integration Icon Strip */}
          <aside className="hidden lg:flex flex-col items-center py-3 px-1.5 gap-2 border-l border-border bg-muted/20 w-12 shrink-0">
            {(
              [
                { tab: "tasks", icon: CheckSquare, title: "Convert to To-Do Task" },
                { tab: "projects", icon: FolderKanban, title: "Convert to Project Task" },
                { tab: "crm", icon: Users, title: "CRM Leads, Contacts & Deals" },
                { tab: "calendar", icon: CalendarPlus, title: "Create Calendar Event / Meeting" },
                { tab: "links", icon: Link2, title: "Linked Workspace Records" },
              ] as const
            ).map((btn) => {
              const Icon = btn.icon;
              const active = utilityOpen && utilityTab === btn.tab;
              return (
                <button
                  key={btn.tab}
                  type="button"
                  onClick={() => {
                    if (active) setUtilityOpen(false);
                    else {
                      setUtilityTab(btn.tab);
                      setUtilityOpen(true);
                    }
                  }}
                  title={btn.title}
                  className={cn(
                    "size-8 rounded-lg flex items-center justify-center transition-colors",
                    active ? "bg-primary text-primary-foreground shadow-xs" : "text-muted-foreground hover:bg-accent hover:text-foreground"
                  )}
                >
                  <Icon className="size-4" />
                </button>
              );
            })}
          </aside>
        </div>
      </div>

      {/* Professional Compose Modal */}
      {composeOpen && (
        <MailComposeModal
          open={composeOpen}
          accountId={selectedAccountId || ""}
          senderEmail={activeAccount?.email || ""}
          seed={composeSeed}
          onClose={() => setComposeOpen(false)}
          onSentOrQueued={() => {
            if (selectedAccountId) {
              qc.invalidateQueries({ queryKey: ["mailbox-messages", selectedAccountId] });
              qc.invalidateQueries({ queryKey: ["mail-summary", selectedAccountId] });
            }
          }}
        />
      )}

      {/* Organization / Rules / Signatures / Templates / Contacts / Labels / OOO Modal */}
      {selectedAccountId && (
        <MailOrganizationModal
          open={orgModalOpen}
          onOpenChange={setOrgModalOpen}
          accountId={selectedAccountId}
          initialTab={orgModalTab}
        />
      )}

      {/* Raw RFC Headers Dialog */}
      <MailHeadersDialog
        open={headersOpen}
        onOpenChange={setHeadersOpen}
        subject={selectedMessage?.subject}
        internetMessageId={selectedMessageDetail?.internetMessageId}
        rawHeadersText={selectedMessageDetail?.rawHeadersText}
      />

      {/* Create Remote Folder Dialog */}
      <Dialog open={newFolderOpen} onOpenChange={setNewFolderOpen}>
        <DialogContent className="sm:max-w-[380px]">
          <DialogHeader>
            <DialogTitle>Create Mail Folder</DialogTitle>
            <DialogDescription>Creates a folder on your connected mail server and workspace cache.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateFolder} className="space-y-3">
            <Input
              placeholder="Folder name (e.g. Clients, Projects)"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setNewFolderOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" className="gap-1.5">
                <FolderPlus className="size-4" /> Create Folder
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Attachment Preview Dialog */}
      <Dialog
        open={Boolean(previewAttachment)}
        onOpenChange={(open) => {
          if (!open && previewAttachment) {
            URL.revokeObjectURL(previewAttachment.blobUrl);
            setPreviewAttachment(null);
          }
        }}
      >
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle className="text-sm">{previewAttachment?.meta.filename}</DialogTitle>
            <DialogDescription className="text-xs">
              {previewAttachment?.meta.contentType} • {formatFileSize(previewAttachment?.meta.size)}
            </DialogDescription>
          </DialogHeader>
          <div className="min-h-[360px] max-h-[70vh] overflow-auto rounded-lg border bg-muted/20 flex items-center justify-center p-2">
            {previewAttachment && /^image\//i.test(previewAttachment.meta.contentType || "") ? (
              <img src={previewAttachment.blobUrl} alt={previewAttachment.meta.filename} className="max-w-full max-h-[65vh] object-contain rounded" />
            ) : previewAttachment ? (
              <iframe src={previewAttachment.blobUrl} title={previewAttachment.meta.filename} className="w-full h-[65vh] border-0 rounded bg-white" />
            ) : null}
          </div>
        </DialogContent>
      </Dialog>

      {/* Connect / Reconnect Modal */}
      <Dialog
        open={isConnectModalOpen}
        onOpenChange={(open) => {
          setIsConnectModalOpen(open);
          if (!open) setReconnectTarget(null);
        }}
      >
        <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Mail className="size-4 text-primary" />
              {reconnectTarget ? `Reconnect ${reconnectTarget.email}` : "Connect Email Account"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              MasterHRMS Default Mail is always available without an add-on. Purchase a Mail add-on to connect external Gmail, Outlook, Zoho, IMAP, POP3, or iCloud mailboxes.
            </DialogDescription>
          </DialogHeader>
          <EmailQuickConnect
            compact
            initialPreset={reconnectTarget?.oauthProvider === "microsoft" ? "outlook" : undefined}
            reconnectAccountId={reconnectTarget?.id || null}
            onCancel={() => {
              setReconnectTarget(null);
              setIsConnectModalOpen(false);
            }}
            onConnected={(acc) => {
              setReauthNotice(null);
              qc.invalidateQueries({ queryKey: ["user-email-accounts"] });
              qc.invalidateQueries({ queryKey: ["mailbox-messages"] });
              if (acc?.id) setSelectedAccountId(acc.id);
              setReconnectTarget(null);
              setIsConnectModalOpen(false);
            }}
          />
        </DialogContent>
      </Dialog>

      {/* Disconnect Confirmation */}
      <Dialog open={Boolean(disconnectTarget)} onOpenChange={(o) => !o && setDisconnectTarget(null)}>
        <DialogContent variant="modal" className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2 text-destructive">
              <LogOut className="size-4" /> Disconnect Email Account?
            </DialogTitle>
            <DialogDescription className="text-xs leading-relaxed pt-1">
              {disconnectTarget?.isOAuth
                ? `Sign out of ${disconnectTarget?.email}, revoke its OAuth session tokens, and remove local cache for this mailbox in MasterHRMS.`
                : `Disconnect ${disconnectTarget?.email} and delete its encrypted server credentials and local cache from MasterHRMS.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setDisconnectTarget(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={disconnectMutation.isPending || !disconnectTarget}
              onClick={() => disconnectTarget && disconnectMutation.mutate(disconnectTarget.id)}
              className="gap-1.5"
            >
              {disconnectMutation.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <LogOut className="size-3.5" />}
              Disconnect & Sign Out
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
