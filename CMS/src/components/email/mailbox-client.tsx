'use client';

import React, { useState, useEffect, useMemo, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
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
  ArrowUpDown,
  Reply,
  Forward,
  AlertTriangle,
  CheckCircle2,
  Settings,
  LogOut,
  Star,
  Loader2,
  MoreHorizontal,
  FolderOpen,
  Maximize2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Link } from "@/lib/router-compat";
import { EmailQuickConnect } from "@/components/email/email-quick-connect";
import { MailProviderIcon, inferMailProviderFromAccount } from "@/components/email/mail-provider-icon";
import { createMailOAuthResult, publishMailOAuthResult } from "@/lib/mail-oauth-bridge";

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

export interface MailboxMessage {
  id: string;
  uid?: string;
  from: string;
  to: string | string[];
  subject: string;
  date: string;
  snippet?: string;
  body?: string;
  isRead?: boolean;
  isStarred?: boolean;
  folder?: string;
  isLocalDraft?: boolean;
}

export interface LocalDraft {
  id: string;
  accountId: string;
  to: string;
  subject: string;
  body: string;
  savedAt: string;
}

type MessageFilterTab = "all" | "unread" | "drafts";

function formatCompactRelativeDate(dateStr?: string): string {
  if (!dateStr) return "";
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return dateStr;

  const diffMs = Date.now() - parsed.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin >= 0 && diffMin < 1) return "Now";
  if (diffMin >= 1 && diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr >= 1 && diffHr < 24) return `${diffHr}h`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays >= 1 && diffDays < 7) return `${diffDays}d`;

  return parsed.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function parseSenderInfo(rawFrom?: string): { name: string; address: string; initials: string } {
  const value = (rawFrom || "Unknown Sender").trim();
  const angleMatch = value.match(/^(.*?)\s*<([^>]+)>$/);
  const name = angleMatch ? angleMatch[1].replace(/^["']|["']$/g, "").trim() || angleMatch[2] : value;
  const address = angleMatch ? angleMatch[2].trim() : value.includes("@") ? value : "";
  const parts = name.split(/[\s.@_-]+/).filter(Boolean);
  const initials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
      : (name.slice(0, 2) || "ML").toUpperCase();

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

function getFolderDisplayLabel(folderKey: string, extraFolders: Array<{ folderKey: string; displayName: string }>): string {
  if (folderKey === "INBOX") return "Inbox";
  if (folderKey === "Sent") return "Sent";
  if (folderKey === "Drafts") return "Drafts";
  if (folderKey === "Trash") return "Trash";
  if (folderKey === "Spam") return "Spam / Junk";
  return extraFolders.find((f) => f.folderKey === folderKey)?.displayName || folderKey;
}

function getAccountModeLabel(acc: EmailAccount | null): string {
  if (!acc) return "";
  if (acc.authMode === "MICROSOFT_GRAPH" || acc.oauthProvider === "microsoft" || acc.incomingProtocol === "GRAPH") {
    return "Microsoft Graph OAuth";
  }
  if (acc.isOAuth) {
    return `${acc.oauthProvider ? acc.oauthProvider.charAt(0).toUpperCase() + acc.oauthProvider.slice(1) : "OAuth"} 2.0`;
  }
  return acc.incomingProtocol;
}

function getStatusDotClass(status: MailConnectionStatus): string {
  if (status === "CONNECTED") return "bg-emerald-500";
  if (status === "SYNCING") return "bg-blue-500 animate-pulse";
  if (status === "REAUTH_REQUIRED" || status === "AUTH_EXPIRED") return "bg-amber-500";
  if (status === "SYNC_FAILED" || status === "CONNECTION_FAILED") return "bg-rose-500";
  return "bg-muted-foreground/50";
}

function getStatusBadgeClass(status: MailConnectionStatus): string {
  if (status === "CONNECTED") {
    return "border-emerald-500/30 text-emerald-700 dark:text-emerald-400 bg-emerald-500/10";
  }
  if (status === "SYNCING") {
    return "border-blue-500/30 text-blue-700 dark:text-blue-400 bg-blue-500/10";
  }
  if (status === "REAUTH_REQUIRED" || status === "AUTH_EXPIRED") {
    return "border-amber-500/40 text-amber-700 dark:text-amber-400 bg-amber-500/10";
  }
  if (status === "SYNC_FAILED" || status === "CONNECTION_FAILED") {
    return "border-rose-500/30 text-rose-700 dark:text-rose-400 bg-rose-500/10";
  }
  return "border-border text-muted-foreground bg-muted/40";
}

export function MailboxClient() {
  const qc = useQueryClient();
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Selected Account, Folder, Filter & Reader State
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [activeFolder, setActiveFolder] = useState<string>("INBOX");
  const [filterTab, setFilterTab] = useState<MessageFilterTab>("all");
  const [sortDirection, setSortDirection] = useState<"desc" | "asc">("desc");
  const [searchQuery, setSearchQuery] = useState("");
  const [showMoreFolders, setShowMoreFolders] = useState(false);
  const [selectedMessage, setSelectedMessage] = useState<MailboxMessage | null>(null);

  // Inline Quick Reply State
  const [quickReplyText, setQuickReplyText] = useState("");
  const [sendingQuickReply, setSendingQuickReply] = useState(false);

  // Compose & Account Modal States
  const [isComposeOpen, setIsComposeOpen] = useState(false);
  const [isConnectModalOpen, setIsConnectModalOpen] = useState(false);
  const [reconnectTarget, setReconnectTarget] = useState<EmailAccount | null>(null);
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [disconnectTarget, setDisconnectTarget] = useState<EmailAccount | null>(null);
  const [oauthTabReturnInfo, setOauthTabReturnInfo] = useState<{
    status: "success" | "error";
    provider?: string;
    email?: string;
    error?: string;
  } | null>(null);
  const [composeTo, setComposeTo] = useState("");
  const [composeSubject, setComposeSubject] = useState("");
  const [composeBody, setComposeBody] = useState("");
  const [sendingEmail, setSendingEmail] = useState(false);

  // Local Drafts State (isolated per user/account)
  const [localDrafts, setLocalDrafts] = useState<LocalDraft[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const raw = localStorage.getItem("hrms_local_mail_drafts");
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const saveLocalDraftsToStorage = (drafts: LocalDraft[]) => {
    setLocalDrafts(drafts);
    try {
      localStorage.setItem("hrms_local_mail_drafts", JSON.stringify(drafts));
    } catch {}
  };

  // 1. Fetch User Email Accounts
  const { data: accounts = [], isLoading: loadingAccounts } = useQuery<EmailAccount[]>({
    queryKey: ["user-email-accounts"],
    queryFn: async () => {
      const res = await api.get<EmailAccount[]>("/user/email-accounts");
      return Array.isArray(res) ? res : [];
    },
  });

  // Handle return from Mail OAuth callback (?mailConnected=... or ?mailOAuthError=..., plus ?mailOAuthFlow=tab)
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
      } catch {}
      try {
        window.close();
      } catch {}
      const retryTimer = window.setTimeout(() => {
        try {
          window.close();
        } catch {}
      }, 150);

      return () => window.clearTimeout(retryTimer);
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

  // Auto-select default/first account and clear stale selection when accounts change
  useEffect(() => {
    if (accounts.length === 0) {
      if (selectedAccountId !== null) setSelectedAccountId(null);
      if (selectedMessage !== null) setSelectedMessage(null);
      return;
    }
    const stillExists = selectedAccountId && accounts.some((a) => a.id === selectedAccountId);
    if (!stillExists) {
      const def = accounts.find((a) => a.isDefault) || accounts[0];
      setSelectedAccountId(def.id);
      setSelectedMessage(null);
    }
  }, [accounts, selectedAccountId, selectedMessage]);

  useEffect(() => {
    setQuickReplyText("");
  }, [selectedMessage?.id, selectedMessage?.uid]);

  const activeAccount = accounts.find((a) => a.id === selectedAccountId) || null;

  const accountDrafts = useMemo(
    () => localDrafts.filter((d) => !selectedAccountId || d.accountId === selectedAccountId),
    [localDrafts, selectedAccountId]
  );

  // Disconnect / Logout Mailbox mutation
  const disconnectMutation = useMutation({
    mutationFn: async (accId: string) => {
      return await api.post<{
        success: boolean;
        revokedOAuth?: boolean;
        promotedAccountId?: string | null;
        message?: string;
      }>(`/user/email-accounts/${accId}/disconnect`);
    },
    onSuccess: (res, accId) => {
      const cleanedDrafts = localDrafts.filter((d) => d.accountId !== accId);
      saveLocalDraftsToStorage(cleanedDrafts);
      setSelectedMessage(null);
      setSelectedAccountId(res?.promotedAccountId || null);
      setDisconnectTarget(null);
      qc.removeQueries({ queryKey: ["mailbox-messages", accId] });
      qc.removeQueries({ queryKey: ["mailbox-message-detail", accId] });
      qc.invalidateQueries({ queryKey: ["user-email-accounts"] });
      toast.success(res?.message || "Email account disconnected.");
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to disconnect email account.");
    },
  });

  // Set default mailbox mutation
  const setDefaultMutation = useMutation({
    mutationFn: async (accId: string) => {
      return await api.post(`/user/email-accounts/${accId}/set-default`);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["user-email-accounts"] });
      toast.success("Default mailbox updated.");
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to set default mailbox.");
    },
  });

  const { data: syncedFolders = [] } = useQuery<
    Array<{ id: string; folderKey: string; displayName: string; unreadCount?: number; totalCount?: number }>
  >({
    queryKey: ["mailbox-folders", selectedAccountId],
    queryFn: async () => {
      if (!selectedAccountId) return [];
      const res: any = await api.get(`/user/email-accounts/${selectedAccountId}/folders`);
      return Array.isArray(res?.folders) ? res.folders : [];
    },
    enabled: !!selectedAccountId,
    retry: 0,
  });

  // 2. Fetch Messages for Active Account and Folder
  const {
    data: messagesData,
    isLoading: loadingMessages,
    isError: messagesError,
    error: messagesErrorObj,
    refetch: refetchMessages,
  } = useQuery({
    queryKey: ["mailbox-messages", selectedAccountId, activeFolder],
    queryFn: async () => {
      if (!selectedAccountId) return [];
      if (activeFolder === "Drafts") {
        return []; // Local drafts handled separately
      }
      try {
        const res = await api.get<{ success?: boolean; messages?: MailboxMessage[]; error?: string }>(
          `/user/email-accounts/${selectedAccountId}/messages?folder=${encodeURIComponent(activeFolder)}`
        );
        qc.invalidateQueries({ queryKey: ["user-email-accounts"] });
        qc.invalidateQueries({ queryKey: ["mailbox-folders", selectedAccountId] });
        if (Array.isArray(res)) return res;
        if (res?.messages && Array.isArray(res.messages)) return res.messages;
        return [];
      } catch (err) {
        // Refresh account status badge immediately when sync detects AUTH_EXPIRED / REAUTH_REQUIRED / SYNC_FAILED
        qc.invalidateQueries({ queryKey: ["user-email-accounts"] });
        throw err;
      }
    },
    enabled: !!selectedAccountId && activeFolder !== "Drafts",
    retry: 0,
  });

  const syncNowMutation = useMutation({
    mutationFn: async (accId: string) => {
      return await api.post(`/user/email-accounts/${accId}/sync`, { folder: activeFolder, fullResync: false });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["mailbox-messages", selectedAccountId, activeFolder] });
      qc.invalidateQueries({ queryKey: ["mailbox-folders", selectedAccountId] });
      qc.invalidateQueries({ queryKey: ["user-email-accounts"] });
      toast.success("Mailbox synchronized.");
    },
    onError: (err: any) => {
      qc.invalidateQueries({ queryKey: ["user-email-accounts"] });
      toast.error(err?.message || "Mailbox sync failed.");
    },
  });

  const selectedUid = selectedMessage && !selectedMessage.isLocalDraft ? selectedMessage.uid || selectedMessage.id : null;

  const {
    data: selectedMessageDetail,
    isLoading: loadingMessageDetail,
    isError: messageDetailError,
    refetch: refetchMessageDetail,
  } = useQuery({
    queryKey: ["mailbox-message-detail", selectedAccountId, activeFolder, selectedUid],
    queryFn: async () => {
      if (!selectedAccountId || !selectedUid) return null;
      const res: any = await api.get(
        `/user/email-accounts/${selectedAccountId}/messages/${encodeURIComponent(
          selectedUid
        )}?folder=${encodeURIComponent(activeFolder)}`
      );
      return res as {
        uid?: string;
        subject?: string;
        from?: string;
        to?: string;
        date?: string;
        text?: string;
        html?: string;
      };
    },
    enabled: !!selectedAccountId && !!selectedUid,
    retry: 1,
  });

  const resolvedMessageBody = useMemo(() => {
    if (!selectedMessage) return "";
    if (selectedMessage.body) return selectedMessage.body;
    if (selectedMessageDetail?.text && selectedMessageDetail.text.trim()) {
      return selectedMessageDetail.text;
    }
    if (selectedMessageDetail?.html) {
      return decodeHtmlEntities(
        selectedMessageDetail.html
          .replace(/<style[\s\S]*?<\/style>/gi, " ")
          .replace(/<script[\s\S]*?<\/script>/gi, " ")
          .replace(/<br\s*\/?>/gi, "\n")
          .replace(/<\/(p|div|li|tr|h[1-6])>/gi, "\n")
          .replace(/<[^>]+>/g, " ")
          .replace(/[ \t]+\n/g, "\n")
          .replace(/\n{3,}/g, "\n\n")
          .trim()
      );
    }
    return selectedMessage.snippet || "";
  }, [selectedMessage, selectedMessageDetail]);

  const draftMessages: MailboxMessage[] = useMemo(
    () =>
      accountDrafts.map((d) => ({
        id: d.id,
        from: activeAccount?.email || "Draft",
        to: d.to,
        subject: d.subject || "(No Subject)",
        date: d.savedAt,
        snippet: d.body ? d.body.substring(0, 120) : "(Empty message draft)",
        body: d.body,
        isLocalDraft: true,
        isRead: true,
      })),
    [accountDrafts, activeAccount]
  );

  // Combine server messages with filter tab, search query, and sort direction
  const displayedMessages: MailboxMessage[] = useMemo(() => {
    const showDrafts = activeFolder === "Drafts" || filterTab === "drafts";
    let base: MailboxMessage[] = showDrafts
      ? draftMessages
      : Array.isArray(messagesData)
      ? [...messagesData]
      : [];

    if (!showDrafts && filterTab === "unread") {
      base = base.filter((m) => m.isRead === false);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      base = base.filter(
        (m) =>
          m.subject?.toLowerCase().includes(q) ||
          m.from?.toLowerCase().includes(q) ||
          (typeof m.to === "string" && m.to.toLowerCase().includes(q)) ||
          m.snippet?.toLowerCase().includes(q)
      );
    }

    base.sort((a, b) => {
      const ta = new Date(a.date || 0).getTime() || 0;
      const tb = new Date(b.date || 0).getTime() || 0;
      return sortDirection === "desc" ? tb - ta : ta - tb;
    });

    return base;
  }, [activeFolder, filterTab, draftMessages, messagesData, searchQuery, sortDirection]);

  const folderCountMap = useMemo(() => {
    const map = new Map<string, { unread: number; total: number }>();
    for (const f of syncedFolders) {
      map.set(f.folderKey, {
        unread: Number(f.unreadCount || 0),
        total: Number(f.totalCount || 0),
      });
    }
    return map;
  }, [syncedFolders]);

  const extraSyncedFolders = useMemo(
    () => syncedFolders.filter((f) => !["INBOX", "Sent", "Drafts", "Trash", "Spam"].includes(f.folderKey)),
    [syncedFolders]
  );

  const selectFolder = (folderKey: string) => {
    setActiveFolder(folderKey);
    if (folderKey === "Drafts") {
      setFilterTab("drafts");
    } else if (filterTab === "drafts") {
      setFilterTab("all");
    }
    setSelectedMessage(null);
  };

  // Handle Compose open with optional prefill (for reply/forward or editing saved draft)
  const handleOpenCompose = (prefill?: {
    draftId?: string;
    to?: string;
    subject?: string;
    body?: string;
  }) => {
    if (!activeAccount) {
      toast.error("Please configure an email account before composing messages.");
      return;
    }
    setEditingDraftId(prefill?.draftId || null);
    setComposeTo(prefill?.to || "");
    setComposeSubject(prefill?.subject || "");
    setComposeBody(prefill?.body || "");
    setIsComposeOpen(true);
  };

  // Save current compose as Local Draft
  const handleSaveLocalDraft = () => {
    if (!selectedAccountId) return;
    if (editingDraftId) {
      const updated = localDrafts.map((d) =>
        d.id === editingDraftId
          ? {
              ...d,
              to: composeTo,
              subject: composeSubject,
              body: composeBody,
              savedAt: new Date().toISOString(),
            }
          : d
      );
      saveLocalDraftsToStorage(updated);
    } else {
      const newDraft: LocalDraft = {
        id: "draft-" + Date.now(),
        accountId: selectedAccountId,
        to: composeTo,
        subject: composeSubject,
        body: composeBody,
        savedAt: new Date().toISOString(),
      };
      saveLocalDraftsToStorage([newDraft, ...localDrafts]);
    }
    setEditingDraftId(null);
    toast.success("Draft saved locally to personal workspace.");
    setIsComposeOpen(false);
  };

  const handleDeleteLocalDraft = (draftId: string) => {
    saveLocalDraftsToStorage(localDrafts.filter((d) => d.id !== draftId));
    if (selectedMessage?.id === draftId) setSelectedMessage(null);
    toast.success("Local draft deleted.");
  };

  // Send Email mutation via authenticated user's mail account
  const handleSendEmail = async () => {
    if (!selectedAccountId || !activeAccount) {
      toast.error("No active email account selected.");
      return;
    }
    if (!composeTo || !composeTo.includes("@")) {
      toast.error("Please provide at least one valid recipient email address.");
      return;
    }

    setSendingEmail(true);
    try {
      const res = await api.post<{ success: boolean; messageId?: string; error?: string; code?: string }>(
        `/user/email-accounts/${selectedAccountId}/send`,
        {
          to: composeTo.split(",").map((s) => s.trim()).filter(Boolean),
          subject: composeSubject || "(No Subject)",
          body: composeBody,
        }
      );

      if (res.success) {
        toast.success(`Email dispatched successfully! Message ID: ${res.messageId || "OK"}`);
        setIsComposeOpen(false);
        setComposeTo("");
        setComposeSubject("");
        setComposeBody("");
        if (editingDraftId) {
          saveLocalDraftsToStorage(localDrafts.filter((d) => d.id !== editingDraftId));
          setEditingDraftId(null);
        } else {
          saveLocalDraftsToStorage(localDrafts.filter((d) => d.body !== composeBody));
        }
        refetchMessages();
      } else {
        toast.error(`Outbound delivery failed: ${res.error || "Mail server rejected message"}`);
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to dispatch email. Check mail server settings.");
    } finally {
      setSendingEmail(false);
    }
  };

  // Quick Reply Inline Handler
  const handleSendQuickReply = async () => {
    if (!selectedAccountId || !activeAccount || !selectedMessage) return;
    const replyBody = quickReplyText.trim();
    if (!replyBody) {
      toast.error("Please enter a reply message before sending.");
      return;
    }
    const targetSender = parseSenderInfo(selectedMessageDetail?.from || selectedMessage.from);
    const recipient = targetSender.address || selectedMessage.from;
    if (!recipient || !recipient.includes("@")) {
      toast.error("Could not determine a valid recipient email address for quick reply.");
      return;
    }

    setSendingQuickReply(true);
    try {
      const subject = selectedMessage.subject?.startsWith("Re:")
        ? selectedMessage.subject
        : `Re: ${selectedMessage.subject || "(No Subject)"}`;
      const fullBody = `${replyBody}\n\n--- On ${selectedMessage.date || "recent"}, ${
        selectedMessageDetail?.from || selectedMessage.from
      } wrote:\n> ${resolvedMessageBody || selectedMessage.snippet || ""}`;

      const res = await api.post<{ success: boolean; messageId?: string; error?: string }>(
        `/user/email-accounts/${selectedAccountId}/send`,
        {
          to: [recipient],
          subject,
          body: fullBody,
        }
      );

      if (res.success) {
        toast.success(`Reply sent to ${recipient}.`);
        setQuickReplyText("");
        refetchMessages();
      } else {
        toast.error(res.error || "Failed to send reply.");
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to dispatch quick reply.");
    } finally {
      setSendingQuickReply(false);
    }
  };

  // Reply handler
  const handleReply = (inlinePrefill?: string) => {
    if (!selectedMessage) return;
    const rawSender = selectedMessageDetail?.from || selectedMessage.from;
    const senderInfo = parseSenderInfo(rawSender);
    const prefix = inlinePrefill ? `${inlinePrefill}\n\n` : "\n\n";
    handleOpenCompose({
      to: senderInfo.address || rawSender,
      subject: selectedMessage.subject.startsWith("Re:") ? selectedMessage.subject : `Re: ${selectedMessage.subject}`,
      body: `${prefix}--- On ${selectedMessageDetail?.date || selectedMessage.date}, ${rawSender} wrote:\n> ${
        resolvedMessageBody || selectedMessage.snippet || ""
      }`,
    });
  };

  // Forward handler
  const handleForward = () => {
    if (!selectedMessage) return;
    const rawSender = selectedMessageDetail?.from || selectedMessage.from;
    handleOpenCompose({
      to: "",
      subject: selectedMessage.subject.startsWith("Fwd:") ? selectedMessage.subject : `Fwd: ${selectedMessage.subject}`,
      body: `\n\n--- Forwarded message ---\nFrom: ${rawSender}\nDate: ${
        selectedMessageDetail?.date || selectedMessage.date
      }\nSubject: ${selectedMessage.subject}\n\n${resolvedMessageBody || selectedMessage.snippet || ""}`,
    });
  };

  if (oauthTabReturnInfo) {
    return (
      <Card className="border bg-card shadow-xs max-w-lg mx-auto my-8">
        <CardContent className="p-6 text-center space-y-4">
          <div
            className={cn(
              "size-12 rounded-2xl mx-auto flex items-center justify-center border",
              oauthTabReturnInfo.status === "success"
                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                : "bg-destructive/10 text-destructive border-destructive/20"
            )}
          >
            {oauthTabReturnInfo.status === "success" ? (
              <CheckCircle2 className="size-6" />
            ) : (
              <AlertTriangle className="size-6" />
            )}
          </div>
          <div className="space-y-1.5">
            <h3 className="text-base font-bold text-foreground">
              {oauthTabReturnInfo.status === "success"
                ? "Email Verification Complete"
                : "Email Authorization Failed"}
            </h3>
            <p className="text-xs text-muted-foreground leading-relaxed">
              {oauthTabReturnInfo.status === "success"
                ? `${oauthTabReturnInfo.email || "Your account"} was verified${
                    oauthTabReturnInfo.provider ? ` via ${oauthTabReturnInfo.provider.toUpperCase()}` : ""
                  }. You can close this tab and return to your MasterHRMS tab.`
                : oauthTabReturnInfo.error || "Could not complete OAuth verification."}
            </p>
          </div>
          <div className="flex items-center justify-center gap-2 pt-1">
            <Button
              type="button"
              size="sm"
              className="h-9 text-xs"
              onClick={() => {
                try {
                  window.opener?.focus?.();
                } catch {}
                try {
                  window.close();
                } catch {}
              }}
            >
              Close This Tab
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 text-xs"
              onClick={() => {
                if (typeof window !== "undefined") {
                  const params = new URLSearchParams(window.location.search);
                  params.delete("mailConnected");
                  params.delete("email");
                  params.delete("mailOAuthError");
                  params.delete("mailOAuthFlow");
                  const nextSearch = params.toString();
                  window.history.replaceState(
                    {},
                    "",
                    `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}`
                  );
                }
                setOauthTabReturnInfo(null);
                qc.invalidateQueries({ queryKey: ["user-email-accounts"] });
              }}
            >
              Open Mailbox Here
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  const activeFolderLabel = getFolderDisplayLabel(activeFolder, syncedFolders);
  const activeSender = selectedMessage ? parseSenderInfo(selectedMessageDetail?.from || selectedMessage.from) : null;
  const activeAccountNeedsReauth =
    activeAccount?.status === "REAUTH_REQUIRED" || activeAccount?.status === "AUTH_EXPIRED";
  const activeAccountHasError =
    activeAccount?.status === "SYNC_FAILED" ||
    activeAccount?.status === "CONNECTION_FAILED" ||
    activeAccountNeedsReauth;

  const primaryFolders = [
    { key: "INBOX", label: "Inbox", icon: Inbox },
    { key: "Sent", label: "Sent", icon: Send },
    { key: "Drafts", label: "Drafts", icon: FileText },
    { key: "Trash", label: "Trash", icon: Trash2 },
    { key: "Spam", label: "Spam / Junk", icon: AlertOctagon },
  ];

  const renderMessageErrorPanel = () => {
    const errAny = messagesErrorObj as any;
    const errCode = errAny?.code || errAny?.details?.code || errAny?.response?.data?.code;
    const errDetails = errAny?.details || errAny?.response?.data || {};
    const graphErr = errDetails?.graphError;
    const errMsg = errAny?.message || errDetails?.error || "Mailbox synchronization failed.";

    return (
      <div className="m-3 rounded-xl border border-rose-500/20 bg-rose-500/5 p-6 text-center text-xs space-y-3">
        <div className="size-10 rounded-full bg-rose-500/10 text-rose-600 flex items-center justify-center mx-auto">
          <AlertTriangle className="size-5" />
        </div>
        <div className="space-y-1">
          <p className="font-bold text-foreground">
            {errCode === "ADDON_NOT_ENTITLED"
              ? "Mail Add-on Disabled or License Required"
              : errCode === "MAIL_REAUTH_REQUIRED"
              ? "Mailbox Re-Authentication Required"
              : errCode === "MAIL_AUTH_EXPIRED"
              ? "Mailbox Authorization Expired"
              : graphErr?.status === 401 || errDetails?.upstreamStatus === 401
              ? "Microsoft Graph Authentication Rejected (HTTP 401)"
              : "Mailbox Synchronization Error"}
          </p>
          <p className="text-muted-foreground leading-relaxed">{errMsg}</p>
        </div>

        {graphErr && (
          <div className="rounded-lg border border-rose-500/20 bg-background/90 p-2.5 text-[11px] text-left text-muted-foreground space-y-0.5">
            <p className="font-medium text-foreground">
              Status: HTTP {graphErr.status} · Code: {graphErr.errorCode}
            </p>
            {graphErr.requestId && <p className="truncate">Request ID: {graphErr.requestId}</p>}
            {graphErr.clientRequestId && <p className="truncate">Correlation ID: {graphErr.clientRequestId}</p>}
            {graphErr.timestamp && <p>Timestamp: {graphErr.timestamp}</p>}
          </div>
        )}

        <div className="flex items-center justify-center flex-wrap gap-2 pt-1">
          <Button variant="outline" size="sm" onClick={() => refetchMessages()} className="h-8 text-xs">
            Retry Sync
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setReconnectTarget(activeAccount || null);
              setIsConnectModalOpen(true);
            }}
            className="h-8 text-xs"
          >
            Reconnect Account
          </Button>
          {activeAccount && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setDisconnectTarget(activeAccount)}
              className="h-8 text-xs text-destructive border-destructive/30 hover:bg-destructive/10"
            >
              Disconnect
            </Button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4 font-sans">
      {/* Initial Loading State */}
      {loadingAccounts && accounts.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden grid grid-cols-1 lg:grid-cols-[248px_340px_minmax(0,1fr)] min-h-[620px]">
          <div className="border-r border-border bg-muted/20 p-4 space-y-3">
            <div className="h-9 rounded-lg bg-muted/60 mh-skeleton-shimmer" />
            <div className="h-7 rounded-lg bg-muted/40 mh-skeleton-shimmer" />
            <div className="h-7 rounded-lg bg-muted/40 mh-skeleton-shimmer" />
            <div className="h-7 rounded-lg bg-muted/40 mh-skeleton-shimmer" />
          </div>
          <div className="border-r border-border p-4 space-y-3">
            <div className="h-9 rounded-lg bg-muted/50 mh-skeleton-shimmer" />
            <div className="h-20 rounded-xl bg-muted/40 mh-skeleton-shimmer" />
            <div className="h-20 rounded-xl bg-muted/40 mh-skeleton-shimmer" />
            <div className="h-20 rounded-xl bg-muted/40 mh-skeleton-shimmer" />
          </div>
          <div className="hidden lg:flex items-center justify-center p-8 text-xs text-muted-foreground">
            <div className="flex flex-col items-center gap-2">
              <Loader2 className="size-5 animate-spin text-primary" />
              <span>Loading your workspace mailboxes...</span>
            </div>
          </div>
        </div>
      ) : accounts.length === 0 ? (
        <EmailQuickConnect
          onConnected={(acc) => {
            qc.invalidateQueries({ queryKey: ["user-email-accounts"] });
            if (acc?.id) setSelectedAccountId(acc.id);
          }}
        />
      ) : (
        /* 3-Pane Unified Enterprise Mailbox Workspace */
        <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden flex flex-col lg:grid lg:grid-cols-[248px_340px_minmax(0,1fr)] xl:grid-cols-[260px_365px_minmax(0,1fr)] min-h-[680px] lg:h-[calc(100vh-12.5rem)]">
          {/* ============================================================== */}
          {/* PANE 1: LEFT NAVIGATION RAIL (Folders + Mailboxes + Settings)   */}
          {/* ============================================================== */}
          <aside className="hidden lg:flex flex-col min-h-0 border-r border-border bg-muted/20">
            {/* Rail Header: Active Mailbox Indicator + Search + Compose (+) */}
            <div className="px-3.5 py-3 border-b border-border/60 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="size-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <Inbox className="size-4" />
                </span>
                <span className="text-sm font-bold text-foreground truncate">Mailbox</span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => searchInputRef.current?.focus()}
                  className="size-8 p-0 rounded-lg text-muted-foreground hover:text-foreground"
                  title="Search Messages"
                >
                  <Search className="size-4" />
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => handleOpenCompose()}
                  className="size-8 p-0 rounded-lg bg-primary text-primary-foreground shadow-2xs hover:opacity-95"
                  title="Compose New Email"
                >
                  <Plus className="size-4" />
                </Button>
              </div>
            </div>

            {/* Rail Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-5">
              {/* Primary Folders */}
              <div className="space-y-0.5">
                {primaryFolders.map((folder) => {
                  const Icon = folder.icon;
                  const isActive = activeFolder === folder.key && filterTab !== "drafts";
                  const isDraftsActive = folder.key === "Drafts" && (activeFolder === "Drafts" || filterTab === "drafts");
                  const highlighted = folder.key === "Drafts" ? isDraftsActive : isActive;
                  const meta = folderCountMap.get(folder.key);
                  const badgeCount =
                    folder.key === "Drafts"
                      ? accountDrafts.length
                      : meta && meta.unread > 0
                      ? meta.unread
                      : folder.key === "INBOX" && activeFolder === "INBOX" && displayedMessages.length > 0
                      ? displayedMessages.length
                      : 0;

                  return (
                    <button
                      key={folder.key}
                      type="button"
                      onClick={() => selectFolder(folder.key)}
                      className={cn(
                        "w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-[13px] transition-colors cursor-pointer",
                        highlighted
                          ? "bg-muted text-foreground font-semibold"
                          : "text-muted-foreground hover:bg-muted/60 hover:text-foreground font-medium"
                      )}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon className={cn("size-4 shrink-0", highlighted ? "text-primary" : "text-muted-foreground")} />
                        <span className="truncate">{folder.label}</span>
                      </span>
                      {badgeCount > 0 && (
                        <span className="text-[11px] font-semibold tabular-nums text-muted-foreground pl-2">
                          {badgeCount}
                        </span>
                      )}
                    </button>
                  );
                })}

                {extraSyncedFolders.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowMoreFolders((prev) => !prev)}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium text-muted-foreground hover:bg-muted/60 hover:text-foreground transition-colors cursor-pointer"
                    >
                      <MoreHorizontal className="size-4 shrink-0" />
                      <span>{showMoreFolders ? "Less folders" : "More"}</span>
                    </button>
                    {showMoreFolders && (
                      <div className="space-y-0.5 pl-2">
                        {extraSyncedFolders.slice(0, 12).map((f) => {
                          const isActive = activeFolder === f.folderKey;
                          return (
                            <button
                              key={f.id || f.folderKey}
                              type="button"
                              onClick={() => selectFolder(f.folderKey)}
                              className={cn(
                                "w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer",
                                isActive
                                  ? "bg-muted text-foreground font-semibold"
                                  : "text-muted-foreground hover:bg-muted/60 hover:text-foreground font-medium"
                              )}
                            >
                              <span className="flex items-center gap-2 truncate">
                                <FolderOpen className="size-3.5 shrink-0" />
                                <span className="truncate">{f.displayName}</span>
                              </span>
                              {Number(f.unreadCount || 0) > 0 && (
                                <span className="text-[11px] font-semibold tabular-nums text-muted-foreground">
                                  {f.unreadCount}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Connected Mailboxes Section */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between px-2.5">
                  <span className="text-[11px] font-semibold text-muted-foreground tracking-wide">
                    Mailboxes
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setReconnectTarget(null);
                      setIsConnectModalOpen(true);
                    }}
                    className="text-[11px] font-semibold text-primary hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                    title="Connect Another Email Account"
                  >
                    <Plus className="size-3" />
                    Add
                  </button>
                </div>

                <div className="space-y-1">
                  {accounts.map((acc) => {
                    const isSelected = acc.id === selectedAccountId;
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => {
                          setSelectedAccountId(acc.id);
                          setSelectedMessage(null);
                        }}
                        className={cn(
                          "w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer border",
                          isSelected
                            ? "bg-card border-border text-foreground shadow-2xs"
                            : "border-transparent text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                        )}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <MailProviderIcon
                            provider={inferMailProviderFromAccount(acc.incomingHost, acc.email)}
                            size={15}
                            className="shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1">
                              <span className="text-xs font-semibold text-foreground truncate">
                                {acc.displayName && acc.displayName !== acc.email ? acc.displayName : acc.email}
                              </span>
                              {acc.isDefault && <Star className="size-3 text-amber-500 shrink-0 fill-amber-500" />}
                            </div>
                            <p className="text-[11px] text-muted-foreground truncate">
                              {acc.verifiedMailboxEmail || acc.email}
                            </p>
                          </div>
                        </div>
                        <span
                          className={cn("size-2 rounded-full shrink-0", getStatusDotClass(acc.status))}
                          title={acc.status}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Active Account Sync & Reconnect Card */}
              {activeAccount && (
                <div className="mx-1 rounded-xl border border-border/70 bg-card/70 p-2.5 space-y-2 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground">Sync Status</span>
                    <Badge
                      variant="outline"
                      className={cn("text-[10px] font-semibold px-1.5 py-0", getStatusBadgeClass(activeAccount.status))}
                    >
                      {activeAccount.status}
                    </Badge>
                  </div>
                  <div className="text-muted-foreground space-y-0.5">
                    <p className="truncate">{getAccountModeLabel(activeAccount)}</p>
                    {activeAccount.authMode !== "MICROSOFT_GRAPH" &&
                      activeAccount.oauthProvider !== "microsoft" &&
                      activeAccount.incomingProtocol !== "GRAPH" && (
                        <p className="truncate">
                          {activeAccount.incomingHost}:{activeAccount.incomingPort}
                        </p>
                      )}
                    {activeAccount.lastSyncedAt && (
                      <p>Last synced: {new Date(activeAccount.lastSyncedAt).toLocaleTimeString()}</p>
                    )}
                  </div>
                  <div className="flex flex-col gap-1 pt-1 border-t border-border/60">
                    {!activeAccount.isDefault && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={setDefaultMutation.isPending}
                        onClick={() => setDefaultMutation.mutate(activeAccount.id)}
                        className="h-7 px-2 text-[11px] justify-start gap-1.5"
                      >
                        <Star className="size-3 text-amber-500" />
                        Set as Default
                      </Button>
                    )}
                    {activeAccountHasError && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setReconnectTarget(activeAccount);
                          setIsConnectModalOpen(true);
                        }}
                        className="h-7 px-2 text-[11px] justify-start gap-1.5 text-amber-700 dark:text-amber-400 border-amber-500/30"
                      >
                        <RefreshCw className="size-3" />
                        {activeAccountNeedsReauth ? "Reconnect Microsoft" : "Reconnect Mailbox"}
                      </Button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Rail Bottom Pinned Footer */}
            <div className="px-3 py-2.5 border-t border-border/60 bg-card/50 flex items-center justify-between gap-2">
              {activeAccount ? (
                <div className="flex items-center gap-2 min-w-0">
                  <div className="size-7 rounded-full bg-primary/10 text-primary text-[11px] font-bold flex items-center justify-center shrink-0">
                    {parseSenderInfo(activeAccount.displayName || activeAccount.email).initials}
                  </div>
                  <span className="text-xs font-medium text-foreground truncate">
                    {activeAccount.verifiedMailboxEmail || activeAccount.email}
                  </span>
                </div>
              ) : (
                <span className="text-xs text-muted-foreground">No mailbox</span>
              )}
              <div className="flex items-center gap-1 shrink-0">
                <Link to="/settings/email-accounts">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="size-7 p-0 text-muted-foreground hover:text-foreground"
                    title="Manage Email Accounts"
                  >
                    <Settings className="size-3.5" />
                  </Button>
                </Link>
                {activeAccount && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setDisconnectTarget(activeAccount)}
                    className="size-7 p-0 text-muted-foreground hover:text-destructive"
                    title="Disconnect Email Account"
                  >
                    <LogOut className="size-3.5" />
                  </Button>
                )}
              </div>
            </div>
          </aside>

          {/* ============================================================== */}
          {/* PANE 2: MESSAGE LIST COLUMN                                     */}
          {/* ============================================================== */}
          <section
            className={cn(
              "flex flex-col min-h-0 border-r border-border bg-card",
              selectedMessage ? "hidden lg:flex" : "flex flex-1"
            )}
          >
            {/* Mobile Compact Account & Folder Strip (shown only below lg) */}
            <div className="lg:hidden px-3 py-2.5 border-b border-border/60 bg-muted/20 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Select
                  value={selectedAccountId || ""}
                  onValueChange={(val) => {
                    setSelectedAccountId(val);
                    setSelectedMessage(null);
                  }}
                >
                  <SelectTrigger className="h-8 text-xs flex-1 font-sans">
                    <SelectValue placeholder="Select mailbox..." />
                  </SelectTrigger>
                  <SelectContent>
                    {accounts.map((a) => (
                      <SelectItem key={a.id} value={a.id} className="text-xs font-sans">
                        <span className="inline-flex items-center gap-2">
                          <MailProviderIcon
                            provider={inferMailProviderFromAccount(a.incomingHost, a.email)}
                            size={14}
                            className="shrink-0"
                          />
                          <span>{a.email}</span>
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => handleOpenCompose()}
                  className="h-8 text-xs gap-1 shrink-0"
                >
                  <Plus className="size-3.5" />
                  Compose
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsConnectModalOpen(true)}
                  className="h-8 px-2 text-xs shrink-0"
                  title="Connect Account"
                >
                  <Settings className="size-3.5" />
                </Button>
              </div>
              <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                {primaryFolders.map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => selectFolder(f.key)}
                    className={cn(
                      "px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors",
                      activeFolder === f.key
                        ? "bg-primary text-primary-foreground"
                        : "bg-background border border-border text-muted-foreground"
                    )}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {/* List Header Bar (Folder Title + Sort + Sync) */}
            <div className="px-4 py-3 border-b border-border/60 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Inbox className="size-4 text-muted-foreground shrink-0" />
                <h2 className="text-sm font-bold text-foreground truncate">{activeFolderLabel}</h2>
                <span className="text-xs font-medium tabular-nums text-muted-foreground">
                  {displayedMessages.length}
                </span>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setSortDirection((d) => (d === "desc" ? "asc" : "desc"))}
                  className="size-7 p-0 text-muted-foreground hover:text-foreground"
                  title={sortDirection === "desc" ? "Newest first (click to reverse)" : "Oldest first (click to reverse)"}
                >
                  <ArrowUpDown className="size-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    activeAccount ? syncNowMutation.mutate(activeAccount.id) : refetchMessages()
                  }
                  disabled={loadingMessages || syncNowMutation.isPending}
                  className="size-7 p-0 text-muted-foreground hover:text-foreground"
                  title="Synchronize Folder"
                >
                  <RefreshCw
                    className={cn(
                      "size-3.5",
                      (loadingMessages || syncNowMutation.isPending) && "animate-spin"
                    )}
                  />
                </Button>
              </div>
            </div>

            {/* Filter Pills & Search Row */}
            <div className="px-3 py-2 border-b border-border/60 space-y-2 bg-muted/10">
              <div className="flex items-center gap-1.5">
                {(
                  [
                    { id: "all", label: "All" },
                    { id: "unread", label: "Unread" },
                    { id: "drafts", label: `Drafts${accountDrafts.length > 0 ? ` (${accountDrafts.length})` : ""}` },
                  ] as const
                ).map((tab) => {
                  const active = filterTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setFilterTab(tab.id);
                        if (tab.id === "drafts") {
                          setSelectedMessage(null);
                        }
                      }}
                      className={cn(
                        "px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer border",
                        active
                          ? "bg-muted text-foreground border-border font-semibold shadow-2xs"
                          : "bg-transparent border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/50"
                      )}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <div className="relative">
                <Search className="size-3.5 absolute left-2.5 top-2.5 text-muted-foreground pointer-events-none" />
                <Input
                  ref={searchInputRef}
                  placeholder="Search mailbox..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-8 pl-8 pr-7 text-xs bg-background font-sans"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-2 top-2 text-muted-foreground hover:text-foreground"
                    title="Clear search"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Scrollable Messages List */}
            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {loadingMessages && filterTab !== "drafts" && activeFolder !== "Drafts" ? (
                <div className="space-y-2 p-1">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <div key={idx} className="rounded-xl border border-border/50 p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="h-3 w-28 rounded bg-muted/60 mh-skeleton-shimmer" />
                        <div className="h-3 w-10 rounded bg-muted/50 mh-skeleton-shimmer" />
                      </div>
                      <div className="h-3.5 w-3/4 rounded bg-muted/60 mh-skeleton-shimmer" />
                      <div className="h-3 w-full rounded bg-muted/40 mh-skeleton-shimmer" />
                    </div>
                  ))}
                </div>
              ) : messagesError && filterTab !== "drafts" && activeFolder !== "Drafts" ? (
                renderMessageErrorPanel()
              ) : displayedMessages.length === 0 ? (
                <div className="py-16 px-4 text-center text-muted-foreground text-xs space-y-2">
                  <Mail className="size-8 mx-auto text-muted-foreground/45" />
                  <p className="font-semibold text-foreground">
                    {filterTab === "unread"
                      ? `No unread messages in ${activeFolderLabel}`
                      : filterTab === "drafts" || activeFolder === "Drafts"
                      ? "No saved drafts"
                      : `No messages in ${activeFolderLabel}`}
                  </p>
                  <p className="text-[11px] text-muted-foreground max-w-[240px] mx-auto leading-relaxed">
                    {filterTab === "drafts" || activeFolder === "Drafts"
                      ? "Drafts saved from the composer will appear here for this mailbox."
                      : "Incoming messages synchronized from your mail provider will appear here."}
                  </p>
                </div>
              ) : (
                displayedMessages.map((msg, idx) => {
                  const isSelected =
                    selectedMessage &&
                    ((msg.uid && selectedMessage.uid === msg.uid) || msg.id === selectedMessage.id);
                  const sender = parseSenderInfo(msg.from);
                  const isUnread = !msg.isLocalDraft && msg.isRead === false;

                  return (
                    <div
                      key={msg.uid || msg.id || `msg-${idx}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        if (msg.isLocalDraft) {
                          handleOpenCompose({
                            draftId: msg.id,
                            to: Array.isArray(msg.to) ? msg.to.join(", ") : msg.to,
                            subject: msg.subject === "(No Subject)" ? "" : msg.subject,
                            body: msg.body || "",
                          });
                        } else {
                          setSelectedMessage(msg);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          if (msg.isLocalDraft) {
                            handleOpenCompose({
                              draftId: msg.id,
                              to: Array.isArray(msg.to) ? msg.to.join(", ") : msg.to,
                              subject: msg.subject === "(No Subject)" ? "" : msg.subject,
                              body: msg.body || "",
                            });
                          } else {
                            setSelectedMessage(msg);
                          }
                        }
                      }}
                      className={cn(
                        "rounded-xl px-3 py-2.5 cursor-pointer transition-all border select-none",
                        isSelected
                          ? "border-primary/45 bg-primary/[0.06] ring-1 ring-primary/15 shadow-2xs"
                          : "border-transparent hover:bg-muted/50"
                      )}
                    >
                      <div className="flex items-center justify-between gap-2 mb-0.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={cn(
                              "size-2 rounded-full shrink-0",
                              isUnread ? "bg-primary" : "bg-transparent"
                            )}
                          />
                          <span
                            className={cn(
                              "text-xs truncate",
                              isUnread ? "font-bold text-foreground" : "font-semibold text-foreground"
                            )}
                          >
                            {sender.name}
                          </span>
                          {msg.isLocalDraft && (
                            <Badge
                              variant="outline"
                              className="text-[10px] px-1.5 py-0 border-amber-500/40 text-amber-700 dark:text-amber-400 bg-amber-500/10"
                            >
                              Draft
                            </Badge>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <span className="text-[11px] text-muted-foreground tabular-nums">
                            {formatCompactRelativeDate(msg.date)}
                          </span>
                          {msg.isLocalDraft && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteLocalDraft(msg.id);
                              }}
                              className="p-0.5 rounded text-muted-foreground hover:text-destructive"
                              title="Delete Draft"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <p
                        className={cn(
                          "text-xs truncate pl-4",
                          isUnread ? "font-semibold text-foreground" : "font-medium text-foreground/90"
                        )}
                      >
                        {msg.subject || "(No Subject)"}
                      </p>
                      <p className="text-[11px] text-muted-foreground truncate pl-4 mt-0.5">
                        {msg.snippet || "(No message preview)"}
                      </p>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* ============================================================== */}
          {/* PANE 3: MESSAGE READER & QUICK REPLY DOCK                      */}
          {/* ============================================================== */}
          <main
            className={cn(
              "flex flex-col min-h-0 bg-muted/10",
              selectedMessage ? "flex flex-1" : "hidden lg:flex"
            )}
          >
            {selectedMessage && activeSender ? (
              <>
                {/* Reader Top Header Bar */}
                <div className="px-4 sm:px-5 py-3 border-b border-border/60 bg-card flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setSelectedMessage(null)}
                      className="lg:hidden h-8 px-2 gap-1 text-xs shrink-0"
                    >
                      <ArrowLeft className="size-3.5" />
                      Back
                    </Button>
                    <h1 className="text-sm sm:text-base font-bold text-foreground truncate">
                      {selectedMessage.subject || "(No Subject)"}
                    </h1>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleReply()}
                      className="h-8 text-xs gap-1.5 rounded-lg"
                    >
                      <Reply className="size-3.5" />
                      Reply
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleForward}
                      className="h-8 text-xs gap-1.5 rounded-lg"
                    >
                      <Forward className="size-3.5" />
                      Forward
                    </Button>
                    {activeAccount && (
                      <Badge
                        variant="outline"
                        className={cn(
                          "h-8 px-2.5 text-[11px] font-semibold rounded-lg gap-1.5",
                          getStatusBadgeClass(activeAccount.status)
                        )}
                      >
                        <span className={cn("size-1.5 rounded-full", getStatusDotClass(activeAccount.status))} />
                        {activeAccount.status === "CONNECTED" ? "Connected" : activeAccount.status}
                      </Badge>
                    )}
                  </div>
                </div>

                {/* Metadata Context Sub-bar */}
                <div className="px-4 sm:px-5 py-2 border-b border-border/60 bg-card/60 flex items-center justify-between gap-2 flex-wrap text-xs text-muted-foreground">
                  <div className="flex items-center gap-2.5 flex-wrap min-w-0">
                    {activeAccount && (
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-muted/60 text-foreground font-medium text-[11px]">
                        <MailProviderIcon
                          provider={inferMailProviderFromAccount(activeAccount.incomingHost, activeAccount.email)}
                          size={13}
                        />
                        <span className="truncate max-w-[200px]">{activeAccount.email}</span>
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 text-[11px]">
                      <Inbox className="size-3" />
                      {activeFolderLabel}
                    </span>
                    {activeAccount && (
                      <span className="text-[11px] text-muted-foreground">
                        {getAccountModeLabel(activeAccount)}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {activeAccountNeedsReauth && activeAccount && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setReconnectTarget(activeAccount);
                          setIsConnectModalOpen(true);
                        }}
                        className="h-6 px-2 text-[11px] text-amber-700 dark:text-amber-400 border-amber-500/30"
                      >
                        Reconnect
                      </Button>
                    )}
                    {activeAccount && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setDisconnectTarget(activeAccount)}
                        className="h-6 px-2 text-[11px] text-muted-foreground hover:text-destructive gap-1"
                      >
                        <LogOut className="size-3" />
                        Disconnect
                      </Button>
                    )}
                  </div>
                </div>

                {/* Scrollable Reader Body Card */}
                <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
                  <div className="rounded-xl border border-border bg-card p-5 shadow-2xs space-y-4">
                    {/* Sender Header inside Message Card */}
                    <div className="flex items-start justify-between gap-3 pb-3.5 border-b border-border/60">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="size-9 rounded-full bg-primary/10 text-primary font-bold text-xs flex items-center justify-center shrink-0">
                          {activeSender.initials}
                        </div>
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[13px] font-bold text-foreground">{activeSender.name}</span>
                            {activeSender.address && (
                              <span className="text-xs text-muted-foreground truncate">
                                &lt;{activeSender.address}&gt;
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground truncate">
                            To:{" "}
                            {selectedMessageDetail?.to ||
                              (Array.isArray(selectedMessage.to)
                                ? selectedMessage.to.join(", ")
                                : selectedMessage.to) ||
                              activeAccount?.email}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 text-xs text-muted-foreground">
                        <span className="hidden sm:inline tabular-nums">
                          {selectedMessageDetail?.date
                            ? new Date(selectedMessageDetail.date).toLocaleString(undefined, {
                                month: "short",
                                day: "numeric",
                                hour: "numeric",
                                minute: "2-digit",
                              })
                            : selectedMessage.date
                            ? new Date(selectedMessage.date).toLocaleString(undefined, {
                                month: "short",
                                day: "numeric",
                                hour: "numeric",
                                minute: "2-digit",
                              })
                            : "Recent"}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleReply()}
                          className="size-7 p-0 text-muted-foreground hover:text-foreground"
                          title="Reply in Full Composer"
                        >
                          <Reply className="size-3.5" />
                        </Button>
                      </div>
                    </div>

                    {/* Message Body Content */}
                    {loadingMessageDetail ? (
                      <div className="min-h-[180px] flex flex-col items-center justify-center gap-2 text-xs text-muted-foreground py-8">
                        <Loader2 className="size-5 animate-spin text-primary" />
                        <span>Loading full message content...</span>
                      </div>
                    ) : messageDetailError ? (
                      <div className="min-h-[160px] rounded-xl border border-destructive/30 bg-destructive/5 p-6 flex flex-col items-center justify-center gap-2.5 text-xs text-destructive">
                        <AlertTriangle className="size-5" />
                        <span>Could not load full email body from server.</span>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => refetchMessageDetail()}
                          className="h-8 text-xs"
                        >
                          Retry Loading Body
                        </Button>
                      </div>
                    ) : (
                      <div className="text-[13px] leading-relaxed text-foreground whitespace-pre-wrap break-words font-sans min-h-[140px]">
                        {resolvedMessageBody || "(No message body content)"}
                      </div>
                    )}
                  </div>
                </div>

                {/* Bottom Inline Quick Reply Dock */}
                {!selectedMessage.isLocalDraft && (
                  <div className="border-t border-border bg-card p-3 sm:p-4 space-y-1.5">
                    <div className="rounded-xl border border-border bg-muted/25 focus-within:border-primary/50 focus-within:bg-background transition-colors p-2 flex flex-col sm:flex-row sm:items-end gap-2">
                      <Textarea
                        rows={2}
                        placeholder={`Quick reply to ${activeSender.name}...`}
                        value={quickReplyText}
                        onChange={(e) => setQuickReplyText(e.target.value)}
                        onKeyDown={(e) => {
                          if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                            e.preventDefault();
                            handleSendQuickReply();
                          }
                        }}
                        className="min-h-[52px] border-0 bg-transparent shadow-none focus-visible:ring-0 resize-none text-xs leading-relaxed p-1.5 font-sans"
                      />
                      <div className="flex items-center justify-end gap-1.5 shrink-0">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleReply(quickReplyText)}
                          className="h-8 px-2.5 text-xs text-muted-foreground hover:text-foreground gap-1"
                          title="Expand in full composer"
                        >
                          <Maximize2 className="size-3.5" />
                          <span className="hidden sm:inline">Expand</span>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          disabled={sendingQuickReply || !quickReplyText.trim()}
                          onClick={handleSendQuickReply}
                          className="h-8 px-3 text-xs gap-1.5"
                        >
                          {sendingQuickReply ? (
                            <Loader2 className="size-3.5 animate-spin" />
                          ) : (
                            <Send className="size-3.5" />
                          )}
                          <span>{sendingQuickReply ? "Sending..." : "Send Reply"}</span>
                        </Button>
                      </div>
                    </div>
                    <div className="flex items-center justify-between px-1 text-[11px] text-muted-foreground">
                      <span>
                        Replying from <strong className="font-medium text-foreground">{activeAccount?.email}</strong>
                      </span>
                      <span className="hidden sm:inline">Press Ctrl+Enter to send</span>
                    </div>
                  </div>
                )}
              </>
            ) : (
              /* Desktop Empty Reader State */
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
                <div className="max-w-sm space-y-4">
                  <div className="size-14 rounded-2xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center mx-auto">
                    <Mail className="size-6" />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="text-base font-bold text-foreground">Select a conversation</h3>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      Choose a message from {activeFolderLabel} to read the full content, reply inline, or compose a new email.
                    </p>
                  </div>
                  <div className="flex items-center justify-center gap-2 pt-1">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => handleOpenCompose()}
                      className="h-9 text-xs gap-1.5"
                    >
                      <Plus className="size-3.5" />
                      Compose Email
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setReconnectTarget(null);
                        setIsConnectModalOpen(true);
                      }}
                      className="h-9 text-xs gap-1.5"
                    >
                      Connect Account
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </main>
        </div>
      )}

      {/* Compose & Send Email Modal */}
      <Dialog open={isComposeOpen} onOpenChange={setIsComposeOpen}>
        <DialogContent className="max-w-2xl font-sans">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Send className="size-4 text-primary" />
              Compose New Email
            </DialogTitle>
            <DialogDescription className="text-xs">
              Sending from your verified personal mailbox (
              <span className="text-primary font-semibold">{activeAccount?.email}</span>).
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            <div className="space-y-1">
              <Label className="text-xs font-semibold">From Account</Label>
              <Input
                disabled
                value={activeAccount ? `${activeAccount.displayName || activeAccount.email} <${activeAccount.email}>` : ""}
                className="h-8 text-xs bg-muted font-sans"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">To (Recipients) *</Label>
              <Input
                placeholder="client@acme.com, manager@company.com"
                value={composeTo}
                onChange={(e) => setComposeTo(e.target.value)}
                className="h-8 text-xs font-sans"
              />
              <span className="text-[11px] text-muted-foreground block">
                Separate multiple recipient email addresses with commas.
              </span>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Subject</Label>
              <Input
                placeholder="Subject of your message..."
                value={composeSubject}
                onChange={(e) => setComposeSubject(e.target.value)}
                className="h-8 text-xs font-sans"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Message Body</Label>
              <Textarea
                rows={8}
                placeholder="Write your email message here..."
                value={composeBody}
                onChange={(e) => setComposeBody(e.target.value)}
                className="text-xs leading-relaxed font-sans"
              />
            </div>
          </div>

          <DialogFooter className="flex flex-col sm:flex-row items-center justify-between gap-2 border-t pt-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleSaveLocalDraft}
              className="text-xs h-8 gap-1.5"
            >
              <FileText className="size-3.5" />
              Save as Draft
            </Button>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setIsComposeOpen(false)}
                className="text-xs h-8"
              >
                Discard
              </Button>
              <Button
                size="sm"
                onClick={handleSendEmail}
                disabled={sendingEmail || !composeTo}
                className="text-xs h-8 gap-1.5"
              >
                {sendingEmail ? <RefreshCw className="size-3.5 animate-spin" /> : <Send className="size-3.5" />}
                {sendingEmail ? "Dispatching..." : "Send Email"}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Quick Connect New Email Account Modal */}
      <Dialog
        open={isConnectModalOpen}
        onOpenChange={(open) => {
          setIsConnectModalOpen(open);
          if (!open) setReconnectTarget(null);
        }}
      >
        <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto font-sans">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Mail className="size-4 text-primary" />
              {reconnectTarget ? `Reconnect ${reconnectTarget.email}` : "Connect Email Account"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Connect Free IMAP, POP, or Gmail — or unlock Pro Mail add-ons (Outlook, Zoho Mail, GoDaddy, Hostinger, Titan, Yahoo, iCloud).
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
              qc.invalidateQueries({ queryKey: ["user-email-accounts"] });
              qc.invalidateQueries({ queryKey: ["mailbox-messages"] });
              if (acc?.id) setSelectedAccountId(acc.id);
              setReconnectTarget(null);
              setIsConnectModalOpen(false);
            }}
          />
        </DialogContent>
      </Dialog>

      {/* Disconnect / Sign Out Confirmation Dialog */}
      <Dialog open={Boolean(disconnectTarget)} onOpenChange={(o) => !o && setDisconnectTarget(null)}>
        <DialogContent className="max-w-md font-sans">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2 text-destructive">
              <LogOut className="size-4" />
              Disconnect Email Account?
            </DialogTitle>
            <DialogDescription className="text-xs leading-relaxed pt-1">
              {disconnectTarget?.isOAuth
                ? `Sign out of ${disconnectTarget?.email}, revoke its ${disconnectTarget?.oauthProvider?.toUpperCase() || "OAuth"} session tokens, and remove local drafts/cache for this mailbox in MasterHRMS.`
                : `Disconnect ${disconnectTarget?.email} and delete its encrypted server credentials and local drafts from MasterHRMS. Your external mailbox data remains untouched.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setDisconnectTarget(null)}
              disabled={disconnectMutation.isPending}
              className="text-xs"
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={disconnectMutation.isPending || !disconnectTarget}
              onClick={() => disconnectTarget && disconnectMutation.mutate(disconnectTarget.id)}
              className="text-xs gap-1.5"
            >
              {disconnectMutation.isPending ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <LogOut className="size-3.5" />
              )}
              <span>{disconnectMutation.isPending ? "Disconnecting..." : "Disconnect & Sign Out"}</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
