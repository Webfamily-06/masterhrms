'use client';

import React, { useState, useEffect, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
  Reply,
  Forward,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Settings,
  LogOut,
  Star,
  Loader2,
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

export function MailboxClient() {
  const qc = useQueryClient();

  // Selected Account & Folder State
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [activeFolder, setActiveFolder] = useState<string>("INBOX");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedMessage, setSelectedMessage] = useState<MailboxMessage | null>(null);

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

  const activeAccount = accounts.find((a) => a.id === selectedAccountId) || null;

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
      return selectedMessageDetail.html
        .replace(/<style[\s\S]*?<\/style>/gi, " ")
        .replace(/<script[\s\S]*?<\/script>/gi, " ")
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<\/(p|div|li|tr|h[1-6])>/gi, "\n")
        .replace(/<[^>]+>/g, " ")
        .replace(/[ \t]+\n/g, "\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
    }
    return selectedMessage.snippet || "";
  }, [selectedMessage, selectedMessageDetail]);

  // Combine server messages with local drafts if Drafts folder
  const displayedMessages: MailboxMessage[] = useMemo(() => {
    if (activeFolder === "Drafts") {
      const accountDrafts = localDrafts.filter(
        (d) => !selectedAccountId || d.accountId === selectedAccountId
      );
      return accountDrafts.map((d) => ({
        id: d.id,
        from: activeAccount?.email || "Draft",
        to: d.to,
        subject: d.subject || "(No Subject)",
        date: d.savedAt,
        snippet: d.body ? d.body.substring(0, 120) : "(Empty message draft)",
        body: d.body,
        isLocalDraft: true,
      }));
    }

    const msgs: MailboxMessage[] = Array.isArray(messagesData) ? messagesData : [];
    if (!searchQuery.trim()) return msgs;

    const q = searchQuery.toLowerCase();
    return msgs.filter(
      (m) =>
        m.subject?.toLowerCase().includes(q) ||
        m.from?.toLowerCase().includes(q) ||
        (typeof m.to === "string" && m.to.toLowerCase().includes(q)) ||
        m.snippet?.toLowerCase().includes(q)
    );
  }, [activeFolder, localDrafts, selectedAccountId, activeAccount, messagesData, searchQuery]);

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
    toast.success("Local draft deleted.");
  };

  // Send Email mutation via authenticated user's SMTP account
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
        // Remove matching sent draft cleanly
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
      toast.error(err.message || "Failed to dispatch email. Check SMTP host and credentials in Settings.");
    } finally {
      setSendingEmail(false);
    }
  };

  // Reply handler
  const handleReply = () => {
    if (!selectedMessage) return;
    handleOpenCompose({
      to: selectedMessage.from,
      subject: selectedMessage.subject.startsWith("Re:") ? selectedMessage.subject : `Re: ${selectedMessage.subject}`,
      body: `\n\n--- On ${selectedMessage.date}, ${selectedMessage.from} wrote:\n> ${resolvedMessageBody || selectedMessage.snippet || ""}`,
    });
  };

  // Forward handler
  const handleForward = () => {
    if (!selectedMessage) return;
    handleOpenCompose({
      to: "",
      subject: selectedMessage.subject.startsWith("Fwd:") ? selectedMessage.subject : `Fwd: ${selectedMessage.subject}`,
      body: `\n\n--- Forwarded message ---\nFrom: ${selectedMessage.from}\nDate: ${selectedMessage.date}\nSubject: ${selectedMessage.subject}\n\n${resolvedMessageBody || selectedMessage.snippet || ""}`,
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

  return (
    <div className="space-y-4">
      {/* Top Header & Account Switcher Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 rounded-xl border bg-card shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-primary/10 text-primary border border-primary/20 shrink-0">
            <Mail className="size-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-foreground">Email Mailbox Client</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Personalized inbound and outbound mailbox client strictly isolated to your user account.
            </p>
          </div>
        </div>

        {/* Account Selector, Disconnect & Compose Button */}
        <div className="flex items-center flex-wrap gap-2.5 shrink-0">
          {accounts.length > 0 ? (
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs text-muted-foreground hidden sm:inline">Active Mailbox:</span>
              <Select
                value={selectedAccountId || ""}
                onValueChange={(val) => {
                  setSelectedAccountId(val);
                  setSelectedMessage(null);
                }}
              >
                <SelectTrigger className="h-9 text-xs w-[220px] font-sans">
                  <SelectValue placeholder="Select account..." />
                </SelectTrigger>
                <SelectContent>
                  {accounts.map((a) => (
                    <SelectItem key={a.id} value={a.id} className="text-xs font-sans">
                      <span className="inline-flex items-center gap-2">
                        <MailProviderIcon
                          provider={inferMailProviderFromAccount((a as any).incomingHost, a.email)}
                          size={14}
                          className="shrink-0"
                        />
                        <span>{a.email} {a.isDefault ? "(Default)" : ""}</span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsConnectModalOpen(true)}
                className="h-9 text-xs gap-1.5"
              >
                <Plus className="size-3.5" />
                Connect Account
              </Button>
              {activeAccount && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setDisconnectTarget(activeAccount)}
                  className="h-9 text-xs gap-1.5 text-destructive hover:text-destructive hover:bg-destructive/10 border-destructive/30"
                >
                  <LogOut className="size-3.5" />
                  Disconnect
                </Button>
              )}
            </div>
          ) : (
            <Link to="/settings/email-accounts">
              <Button variant="outline" size="sm" className="h-9 text-xs gap-1.5 border-dashed text-primary">
                <Settings className="size-3.5" />
                Manage Email Accounts
              </Button>
            </Link>
          )}

          <Button onClick={() => handleOpenCompose()} size="sm" className="h-9 text-xs gap-2">
            <Plus className="size-4" />
            Compose Email
          </Button>
        </div>
      </div>

      {/* Main Mailbox Grid: Initial Quick Connect or Sidebar + Message List + Reader */}
      {accounts.length === 0 && !loadingAccounts ? (
        <EmailQuickConnect
          onConnected={(acc) => {
            qc.invalidateQueries({ queryKey: ["user-email-accounts"] });
            if (acc?.id) setSelectedAccountId(acc.id);
          }}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left Column: Folders Navigation (3 cols) */}
          <div className="lg:col-span-3 space-y-3">
            <Card className="border shadow-2xs bg-card">
              <CardContent className="p-3 space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    setActiveFolder("INBOX");
                    setSelectedMessage(null);
                  }}
                  className={cn(
                    "w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold transition-all",
                    activeFolder === "INBOX"
                      ? "bg-primary text-primary-foreground shadow-2xs"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  <span className="flex items-center gap-2.5">
                    <Inbox className="size-4" />
                    Inbox
                  </span>
                  {activeFolder === "INBOX" && displayedMessages.length > 0 && (
                    <Badge variant="secondary" className="text-[10px] h-5 px-1.5 font-mono">
                      {displayedMessages.length}
                    </Badge>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveFolder("Sent");
                    setSelectedMessage(null);
                  }}
                  className={cn(
                    "w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold transition-all",
                    activeFolder === "Sent"
                      ? "bg-primary text-primary-foreground shadow-2xs"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  <span className="flex items-center gap-2.5">
                    <Send className="size-4" />
                    Sent Messages
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveFolder("Drafts");
                    setSelectedMessage(null);
                  }}
                  className={cn(
                    "w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold transition-all",
                    activeFolder === "Drafts"
                      ? "bg-primary text-primary-foreground shadow-2xs"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  <span className="flex items-center gap-2.5">
                    <FileText className="size-4" />
                    Drafts (Local)
                  </span>
                  {localDrafts.length > 0 && (
                    <Badge variant="outline" className="text-[10px] h-5 px-1.5 font-mono">
                      {localDrafts.length}
                    </Badge>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveFolder("Trash");
                    setSelectedMessage(null);
                  }}
                  className={cn(
                    "w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold transition-all",
                    activeFolder === "Trash"
                      ? "bg-primary text-primary-foreground shadow-2xs"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  <span className="flex items-center gap-2.5">
                    <Trash2 className="size-4" />
                    Trash
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveFolder("Spam");
                    setSelectedMessage(null);
                  }}
                  className={cn(
                    "w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold transition-all",
                    activeFolder === "Spam"
                      ? "bg-primary text-primary-foreground shadow-2xs"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  <span className="flex items-center gap-2.5">
                    <AlertOctagon className="size-4" />
                    Spam / Junk
                  </span>
                </button>

                {syncedFolders
                  .filter((f) => !["INBOX", "Sent", "Drafts", "Trash", "Spam"].includes(f.folderKey))
                  .slice(0, 8)
                  .map((f) => (
                    <button
                      key={f.id || f.folderKey}
                      type="button"
                      onClick={() => {
                        setActiveFolder(f.folderKey);
                        setSelectedMessage(null);
                      }}
                      className={cn(
                        "w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold transition-all",
                        activeFolder === f.folderKey
                          ? "bg-primary text-primary-foreground shadow-2xs"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground"
                      )}
                    >
                      <span className="flex items-center gap-2.5 truncate">
                        <Inbox className="size-3.5 shrink-0" />
                        <span className="truncate">{f.displayName}</span>
                      </span>
                      {Number(f.unreadCount || 0) > 0 && (
                        <Badge variant="outline" className="text-[10px] h-5 px-1.5 font-mono">
                          {f.unreadCount}
                        </Badge>
                      )}
                    </button>
                  ))}
              </CardContent>
            </Card>

            {/* Account Status Card */}
            {activeAccount && (() => {
              const isGraphAccount =
                activeAccount.authMode === "MICROSOFT_GRAPH" ||
                activeAccount.oauthProvider === "microsoft" ||
                activeAccount.incomingProtocol === "GRAPH";
              const isHealthy = activeAccount.status === "CONNECTED";
              const isSyncing = activeAccount.status === "SYNCING";
              const needsReauth =
                activeAccount.status === "REAUTH_REQUIRED" || activeAccount.status === "AUTH_EXPIRED";
              const isFailed =
                activeAccount.status === "SYNC_FAILED" ||
                activeAccount.status === "CONNECTION_FAILED" ||
                needsReauth;

              return (
              <Card className="border shadow-2xs bg-muted/20">
                <CardContent className="p-3 text-xs space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground text-[11px]">Server Sync Status:</span>
                    <Badge
                      variant="outline"
                      className={cn(
                        "text-[9px] font-mono",
                        isHealthy
                          ? "border-emerald-500/30 text-emerald-600 bg-emerald-500/10"
                          : isSyncing
                          ? "border-blue-500/30 text-blue-600 bg-blue-500/10"
                          : needsReauth
                          ? "border-amber-500/40 text-amber-700 dark:text-amber-400 bg-amber-500/10"
                          : isFailed
                          ? "border-rose-500/30 text-rose-600 bg-rose-500/10"
                          : "text-muted-foreground"
                      )}
                    >
                      {activeAccount.status}
                    </Badge>
                  </div>
                  <div className="text-[11px] text-muted-foreground space-y-0.5 font-sans">
                    <p className="truncate font-medium text-foreground">{activeAccount.verifiedMailboxEmail || activeAccount.email}</p>
                    {isGraphAccount ? (
                      <>
                        <p>API: Microsoft Graph (graph.microsoft.com)</p>
                        <p>Mode: Microsoft Graph OAuth 2.0</p>
                      </>
                    ) : (
                      <>
                        <p>Host: {activeAccount.incomingHost}:{activeAccount.incomingPort}</p>
                        <p>Mode: {activeAccount.isOAuth ? `${activeAccount.oauthProvider?.toUpperCase() || "OAuth"} 2.0` : activeAccount.incomingProtocol}</p>
                      </>
                    )}
                    {activeAccount.lastSyncedAt && (
                      <p className="text-[10px] opacity-80">
                        Last synced: {new Date(activeAccount.lastSyncedAt).toLocaleTimeString()}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col gap-1.5 pt-1 border-t border-border/60">
                    {!activeAccount.isDefault && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={setDefaultMutation.isPending}
                        onClick={() => setDefaultMutation.mutate(activeAccount.id)}
                        className="h-7 text-[11px] justify-start gap-1.5"
                      >
                        <Star className="size-3 text-amber-500" />
                        Set as Default Mailbox
                      </Button>
                    )}
                    {isFailed && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setReconnectTarget(activeAccount);
                          setIsConnectModalOpen(true);
                        }}
                        className="h-7 text-[11px] justify-start gap-1.5 text-amber-700 dark:text-amber-400 border-amber-500/30"
                      >
                        <RefreshCw className="size-3" />
                        {needsReauth ? "Reconnect Microsoft Account" : "Reconnect Mailbox"}
                      </Button>
                    )}
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <Link to="/settings/email-accounts" className="text-[11px] text-primary hover:underline flex items-center gap-1 font-semibold">
                        Manage Accounts <ExternalLink className="size-3" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => setDisconnectTarget(activeAccount)}
                        className="text-[11px] text-destructive hover:underline flex items-center gap-1 font-semibold cursor-pointer"
                      >
                        <LogOut className="size-3" />
                        Sign Out
                      </button>
                    </div>
                  </div>
                </CardContent>
              </Card>
              );
            })()}
          </div>

          {/* Middle/Right Columns: Message List & Detail Reader (9 cols) */}
          <div className="lg:col-span-9 space-y-3">
            {selectedMessage ? (
              /* Message Detail Reader View */
              <Card className="border shadow-2xs bg-card">
                <CardHeader className="py-3 px-4 border-b bg-muted/20 flex flex-row items-center justify-between">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedMessage(null)}
                    className="h-8 gap-1.5 text-xs font-semibold"
                  >
                    <ArrowLeft className="size-3.5" />
                    Back to {activeFolder}
                  </Button>

                  <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" onClick={handleReply} className="h-8 gap-1.5 text-xs">
                      <Reply className="size-3.5" />
                      Reply
                    </Button>
                    <Button variant="outline" size="sm" onClick={handleForward} className="h-8 gap-1.5 text-xs">
                      <Forward className="size-3.5" />
                      Forward
                    </Button>
                  </div>
                </CardHeader>

                <CardContent className="p-5 space-y-4">
                  <div className="space-y-1.5 border-b pb-4">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <h3 className="text-base font-bold text-foreground">{selectedMessage.subject}</h3>
                      {selectedMessage.isLocalDraft && (
                        <Badge variant="outline" className="text-[10px] border-amber-500 text-amber-600 bg-amber-50">
                          Local Workspace Draft
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center justify-between flex-wrap text-xs text-muted-foreground gap-2 pt-1 font-sans">
                      <span><strong>From:</strong> {selectedMessageDetail?.from || selectedMessage.from}</span>
                      <span>
                        <strong>Date:</strong>{" "}
                        {selectedMessageDetail?.date
                          ? new Date(selectedMessageDetail.date).toLocaleString()
                          : selectedMessage.date
                          ? new Date(selectedMessage.date).toLocaleString()
                          : "Recent"}
                      </span>
                    </div>
                    <div className="text-xs text-muted-foreground font-sans">
                      <span>
                        <strong>To:</strong>{" "}
                        {selectedMessageDetail?.to ||
                          (Array.isArray(selectedMessage.to) ? selectedMessage.to.join(", ") : selectedMessage.to)}
                      </span>
                    </div>
                  </div>

                  {/* Body Content */}
                  {loadingMessageDetail ? (
                    <div className="min-h-[180px] p-6 rounded-xl border bg-muted/10 flex flex-col items-center justify-center gap-2 text-xs text-muted-foreground">
                      <Loader2 className="size-5 animate-spin text-primary" />
                      <span>Loading full message content...</span>
                    </div>
                  ) : messageDetailError ? (
                    <div className="min-h-[160px] p-6 rounded-xl border border-destructive/30 bg-destructive/5 flex flex-col items-center justify-center gap-2 text-xs text-destructive">
                      <AlertTriangle className="size-5" />
                      <span>Could not load full email body from server.</span>
                      <Button type="button" variant="outline" size="sm" onClick={() => refetchMessageDetail()} className="h-7 text-xs">
                        Retry Loading Body
                      </Button>
                    </div>
                  ) : (
                    <div className="text-xs leading-relaxed text-foreground whitespace-pre-wrap break-words min-h-[160px] p-4 rounded-xl border bg-muted/10 font-sans">
                      {resolvedMessageBody || "(No message body content)"}
                    </div>
                  )}
                </CardContent>
              </Card>
            ) : (
              /* Message List View */
              <Card className="border shadow-2xs bg-card">
                <CardHeader className="py-3 px-4 border-b bg-muted/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-sm text-foreground capitalize">{activeFolder}</h3>
                    <Badge variant="outline" className="text-[10px] font-mono">
                      {displayedMessages.length} message{displayedMessages.length === 1 ? "" : "s"}
                    </Badge>
                  </div>

                  <div className="flex items-center gap-2">
                    {/* Search Bar */}
                    <div className="relative w-full sm:w-[200px]">
                      <Search className="size-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
                      <Input
                        placeholder="Search mailbox..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="h-8 pl-8 text-xs"
                      />
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        activeAccount
                          ? syncNowMutation.mutate(activeAccount.id)
                          : refetchMessages()
                      }
                      disabled={loadingMessages || syncNowMutation.isPending}
                      className="size-8 p-0"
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
                </CardHeader>

                <CardContent className="p-0 divide-y">
                  {loadingMessages ? (
                    <div className="py-16 text-center text-muted-foreground text-xs space-y-2">
                      <RefreshCw className="size-6 animate-spin mx-auto text-primary" />
                      <p>Synchronizing with mail server...</p>
                    </div>
                  ) : messagesError ? (() => {
                    const errAny = messagesErrorObj as any;
                    const errCode = errAny?.code || errAny?.details?.code || errAny?.response?.data?.code;
                    const errDetails = errAny?.details || errAny?.response?.data || {};
                    const graphErr = errDetails?.graphError;
                    const errMsg =
                      errAny?.message ||
                      errDetails?.error ||
                      "Mailbox synchronization failed.";

                    return (
                    <div className="p-8 text-center text-xs space-y-2.5 text-rose-600 bg-rose-500/5">
                      <AlertTriangle className="size-6 mx-auto text-rose-600" />
                      <p className="font-bold">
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
                      <p className="text-muted-foreground max-w-lg mx-auto leading-relaxed">
                        {errMsg}
                      </p>
                      {graphErr && (
                        <div className="max-w-lg mx-auto rounded-lg border border-rose-500/20 bg-background/80 p-2.5 text-[10px] font-mono text-left text-muted-foreground space-y-0.5">
                          <p>Status: HTTP {graphErr.status} · Code: {graphErr.errorCode}</p>
                          {graphErr.requestId && <p>Request ID: {graphErr.requestId}</p>}
                          {graphErr.clientRequestId && <p>Correlation ID: {graphErr.clientRequestId}</p>}
                          {graphErr.timestamp && <p>Timestamp: {graphErr.timestamp}</p>}
                        </div>
                      )}
                      <div className="flex items-center justify-center gap-2 pt-1">
                        <Button variant="outline" size="sm" onClick={() => refetchMessages()} className="text-xs">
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
                          className="text-xs"
                        >
                          Reconnect Account
                        </Button>
                        {activeAccount && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setDisconnectTarget(activeAccount)}
                            className="text-xs text-destructive border-destructive/30"
                          >
                            Disconnect
                          </Button>
                        )}
                      </div>
                    </div>
                    );
                  })() : displayedMessages.length === 0 ? (
                    <div className="py-16 text-center text-muted-foreground text-xs space-y-2">
                      <Mail className="size-8 mx-auto text-muted-foreground/50" />
                      <p className="font-medium text-foreground">No messages in {activeFolder}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {activeFolder === "Drafts"
                          ? "Saved personal drafts will appear here."
                          : activeAccount?.authMode === "MICROSOFT_GRAPH" || activeAccount?.oauthProvider === "microsoft"
                          ? "No messages in this Microsoft Graph folder."
                          : "Incoming messages synchronized from your mail provider will be displayed here."}
                      </p>
                    </div>
                  ) : (
                    displayedMessages.map((msg, idx) => (
                      <div
                        key={msg.uid || msg.id || `msg-${idx}`}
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
                        className="p-3.5 hover:bg-muted/30 cursor-pointer transition-colors flex items-start justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-xs text-foreground truncate max-w-[180px]">
                              {msg.from}
                            </span>
                            {msg.isLocalDraft && (
                              <Badge variant="outline" className="text-[9px] border-amber-500/40 text-amber-600 bg-amber-500/10">
                                Local Draft
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs font-semibold text-foreground truncate">{msg.subject}</p>
                          <p className="text-[11px] text-muted-foreground truncate">{msg.snippet || "(No content)"}</p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 pt-0.5">
                          <span className="text-[10px] text-muted-foreground font-sans">
                            {(() => {
                              if (!msg.date) return "";
                              const parsed = new Date(msg.date);
                              return Number.isNaN(parsed.getTime()) ? msg.date : parsed.toLocaleDateString();
                            })()}
                          </span>
                          {msg.isLocalDraft && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteLocalDraft(msg.id);
                              }}
                              className="size-6 p-0 text-muted-foreground hover:text-destructive"
                              title="Delete Draft"
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}

      {/* Compose & Send Email Modal */}
      <Dialog open={isComposeOpen} onOpenChange={setIsComposeOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Send className="size-4 text-primary" />
              Compose New Email
            </DialogTitle>
            <DialogDescription className="text-xs">
              Sending from your verified personal mailbox (<code className="font-mono text-primary font-bold">{activeAccount?.email}</code>).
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
                className="h-8 text-xs"
              />
              <span className="text-[10px] text-muted-foreground block">
                Separate multiple recipient email addresses with commas.
              </span>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Subject</Label>
              <Input
                placeholder="Subject of your message..."
                value={composeSubject}
                onChange={(e) => setComposeSubject(e.target.value)}
                className="h-8 text-xs"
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
        <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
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
        <DialogContent className="max-w-md">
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
