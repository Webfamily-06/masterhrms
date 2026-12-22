'use client';

import React, { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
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
  Send,
  Paperclip,
  Minimize2,
  Maximize2,
  X,
  Trash2,
  Clock,
  FileText,
  PenTool,
  Loader2,
  ChevronDown,
  Check,
  Save,
  AlertTriangle,
} from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { RecipientAutocompleteInput } from "./recipient-autocomplete-input";
import { RichEmailEditor } from "./rich-email-editor";

export interface ComposeSeed {
  mode: "new" | "reply" | "reply_all" | "forward" | "draft";
  draftId?: string;
  to: string[];
  cc: string[];
  bcc: string[];
  subject: string;
  html: string;
  inReplyTo?: string;
}

interface MailSenderOption {
  id: string;
  kind: "platform" | "account" | "shared";
  email: string;
  name: string;
  label?: string;
  provider: string;
  status: string;
  selectable: boolean;
  entitled: boolean;
  isPlatformDefault?: boolean;
  isDefault?: boolean;
  notice?: string;
  accountId?: string;
  mailboxId?: string;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const str = String(reader.result || "");
      const idx = str.indexOf(",");
      resolve(idx >= 0 ? str.slice(idx + 1) : str);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export function MailComposeModal({
  open,
  accountId,
  senderEmail,
  seed,
  onClose,
  onSentOrQueued,
}: {
  open: boolean;
  accountId: string;
  senderEmail: string;
  seed: ComposeSeed | null;
  onClose: () => void;
  onSentOrQueued: () => void;
}) {
  const qc = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [viewMode, setViewMode] = useState<"normal" | "maximized" | "minimized">("normal");
  const [toList, setToList] = useState<string[]>([]);
  const [ccList, setCcList] = useState<string[]>([]);
  const [bccList, setBccList] = useState<string[]>([]);
  const [showCcBcc, setShowCcBcc] = useState(false);
  const [subject, setSubject] = useState("");
  const [bodyHtml, setBodyHtml] = useState("");
  const [bodyText, setBodyText] = useState("");
  const [inReplyTo, setInReplyTo] = useState<string | undefined>(undefined);
  const [draftId, setDraftId] = useState<string | undefined>(undefined);
  const [attachments, setAttachments] = useState<File[]>([]);
  const [isDragging, setIsDragging] = useState(false);

  const [isSending, setIsSending] = useState(false);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduleDateTime, setScheduleDateTime] = useState("");
  const [discardPromptOpen, setDiscardPromptOpen] = useState(false);
  const [selectedSenderId, setSelectedSenderId] = useState<string | null>(null);
  const [senderPickerOpen, setSenderPickerOpen] = useState(false);
  const [isSettingDefaultSender, setIsSettingDefaultSender] = useState(false);
  const [reauthErrorMsg, setReauthErrorMsg] = useState<string | null>(null);

  const { data: signatures = [] } = useQuery<any[]>({
    queryKey: ["mail-signatures", accountId],
    queryFn: async () => {
      const res = await api.get(`/user/email-accounts/${accountId}/signatures`);
      return Array.isArray(res?.signatures) ? res.signatures : [];
    },
    enabled: Boolean(open && accountId),
  });

  const { data: templates = [] } = useQuery<any[]>({
    queryKey: ["mail-templates"],
    queryFn: async () => {
      const res = await api.get("/user/email-accounts/templates");
      return Array.isArray(res?.templates) ? res.templates : [];
    },
    enabled: Boolean(open),
  });

  const { data: prefs } = useQuery<any>({
    queryKey: ["mail-preferences", accountId],
    queryFn: async () => api.get(`/user/email-accounts/${accountId}/preferences`),
    enabled: Boolean(open && accountId),
  });

  // Hybrid Mail: centralized sender options (default mail + own mailboxes + authorized shared mailboxes)
  const { data: senderData } = useQuery<any>({
    queryKey: ["mail-senders", "general"],
    queryFn: async () => api.get("/mail/senders", { params: { module: "general" } }),
    enabled: Boolean(open),
  });
  const senders: MailSenderOption[] = Array.isArray(senderData?.senders) ? senderData.senders : [];
  const effectiveSenderId = selectedSenderId || (accountId ? `account:${accountId}` : "platform");
  const activeSender = senders.find((s) => s.id === effectiveSenderId) || null;

  useEffect(() => {
    setSelectedSenderId(null);
  }, [accountId]);

  useEffect(() => {
    if (!open || senders.length === 0) return;
    const selfId = accountId ? `account:${accountId}` : "platform";
    if (selectedSenderId) {
      const current = senders.find((s) => s.id === selectedSenderId);
      if (current?.selectable) return;
    }
    const self = senders.find((s) => s.id === selfId && s.selectable);
    const preferred = senderData?.defaultSenderId
      ? senders.find((s) => s.id === senderData.defaultSenderId && s.selectable)
      : null;
    const platform = senders.find((s) => s.id === "platform" && s.selectable);
    const firstSelectable = senders.find((s) => s.selectable);
    setSelectedSenderId(self?.id || preferred?.id || platform?.id || firstSelectable?.id || selfId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, senderData?.defaultSenderId, senders.length, accountId]);

  const stripSignatureBlocks = (html: string): string => {
    if (!html) return "";
    if (typeof window !== "undefined" && typeof DOMParser !== "undefined") {
      try {
        const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
        doc.querySelectorAll('[data-mail-signature="true"]').forEach((el) => el.remove());
        return doc.body.firstElementChild?.innerHTML || html;
      } catch {}
    }
    return html.replace(/<!--\s*masterhrms-signature-start\s*-->[\s\S]*?<!--\s*masterhrms-signature-end\s*-->/gi, "");
  };

  const normalizeSigText = (html: string): string =>
    String(html || "")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();

  // Initialize fields whenever `seed` or `open` opens
  useEffect(() => {
    if (!open || !seed) return;
    setViewMode("normal");
    setToList(seed.to || []);
    setCcList(seed.cc || []);
    setBccList(seed.bcc || []);
    setShowCcBcc((seed.cc?.length || 0) > 0 || (seed.bcc?.length || 0) > 0);
    setSubject(seed.subject || "");
    setInReplyTo(seed.inReplyTo);
    setDraftId(seed.draftId);
    setAttachments([]);
    setLastSavedAt(null);

    let initialHtml = seed.html || "";
    if (seed.mode !== "draft" && signatures.length > 0 && !initialHtml.includes("data-mail-signature")) {
      const isReply = seed.mode === "reply" || seed.mode === "reply_all";
      const defSig =
        signatures.find((s) => (isReply ? s.isDefaultReply : s.isDefaultNew)) || signatures[0];
      const normalizedSeedText = normalizeSigText(initialHtml);
      const normalizedSigText = defSig?.htmlBody ? normalizeSigText(defSig.htmlBody) : "";
      if (defSig?.htmlBody && (!normalizedSigText || !normalizedSeedText.includes(normalizedSigText))) {
        const sigBlock = `<!-- masterhrms-signature-start --><div data-mail-signature="true" style="margin-top:16px;padding-top:10px;border-top:1px solid #e2e8f0;">${defSig.htmlBody}</div><!-- masterhrms-signature-end -->`;
        initialHtml = isReply ? `<p><br/></p>${sigBlock}${initialHtml}` : `<p><br/></p>${sigBlock}`;
      }
    }
    setBodyHtml(initialHtml);
    setBodyText(initialHtml.replace(/<[^>]+>/g, " ").trim());
  }, [open, seed]);

  // Debounced Draft Auto-save to Backend DB
  useEffect(() => {
    if (!open || !accountId) return;
    const hasContent = toList.length > 0 || subject.trim().length > 0 || bodyText.trim().length > 0;
    if (!hasContent) return;

    const timer = setTimeout(async () => {
      try {
        setIsSavingDraft(true);
        const res = await api.post(`/user/email-accounts/${accountId}/drafts`, {
          draftId,
          to: toList,
          cc: ccList,
          subject: subject || "(No Subject)",
          bodyText,
          bodyHtml,
          inReplyTo,
        });
        if (res?.draft?.externalMessageId && !draftId) {
          setDraftId(res.draft.externalMessageId);
        }
        setLastSavedAt(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: true }));
      } catch {} finally {
        setIsSavingDraft(false);
      }
    }, 2500);

    return () => clearTimeout(timer);
  }, [open, accountId, toList, ccList, subject, bodyText, bodyHtml, inReplyTo, draftId]);

  if (!open) return null;

  const addFiles = (incoming: FileList | File[]) => {
    const arr = Array.from(incoming);
    const merged = [...attachments, ...arr].slice(0, 5);
    const totalBytes = merged.reduce((s, f) => s + f.size, 0);
    if (totalBytes > 20 * 1024 * 1024) {
      toast.error("Combined attachment size cannot exceed 20 MB.");
      return;
    }
    setAttachments(merged);
  };

  const handleRequestClose = () => {
    const dirty = toList.length > 0 || subject.trim().length > 0 || bodyText.trim().length > 0 || attachments.length > 0;
    if (dirty) {
      setDiscardPromptOpen(true);
    } else {
      onClose();
    }
  };

  const handleDiscard = async () => {
    setDiscardPromptOpen(false);
    if (draftId && accountId) {
      await api.delete(`/user/email-accounts/${accountId}/drafts/${encodeURIComponent(draftId)}`).catch(() => {});
      qc.invalidateQueries({ queryKey: ["mail-drafts", accountId] });
    }
    onClose();
  };

  const handleDispatch = async (scheduledForIso?: string) => {
    if (toList.length === 0) {
      toast.error("Please add at least one recipient.");
      return;
    }

    // Senders other than the currently-open mailbox account go through the centralized Hybrid Mail engine.
    const usesAccountDirect = Boolean(accountId) && effectiveSenderId === `account:${accountId}`;
    if (!usesAccountDirect && scheduledForIso) {
      toast.error("Scheduled send is only available from your connected mailbox. Choose your mailbox or send now.");
      return;
    }

    const totalAttBytes = attachments.reduce((s, f) => s + f.size, 0);
    const undoSec = Number(prefs?.undoSendSeconds ?? 8);
    const canQueueWithJson = totalAttBytes <= 6 * 1024 * 1024;
    const useQueue = Boolean(scheduledForIso) || (undoSec > 0 && canQueueWithJson);

    setIsSending(true);
    try {
      if (useQueue && usesAccountDirect) {
        const attachmentsBase64 = await Promise.all(
          attachments.map(async (f) => ({
            filename: f.name,
            contentType: f.type || "application/octet-stream",
            contentBase64: await fileToBase64(f),
          }))
        );

        const res = await api.post(`/user/email-accounts/${accountId}/scheduled-sends`, {
          mode: scheduledForIso ? "scheduled" : "undo_grace",
          scheduledFor: scheduledForIso,
          to: toList,
          cc: ccList,
          bcc: bccList,
          subject: subject || "(No Subject)",
          body: bodyText || " ",
          html: bodyHtml,
          inReplyTo,
          attachmentsBase64,
          draftId,
        });

        const jobId = res?.jobId;
        if (draftId) {
          await api.delete(`/user/email-accounts/${accountId}/drafts/${encodeURIComponent(draftId)}`).catch(() => {});
        }
        onClose();
        onSentOrQueued();

        if (scheduledForIso) {
          toast.success(`Email scheduled for ${new Date(scheduledForIso).toLocaleString()}.`);
        } else {
          toast.success(`Sending email in ${undoSec}s...`, {
            duration: undoSec * 1000,
            action: jobId
              ? {
                  label: "Undo Send",
                  onClick: async () => {
                    try {
                      await api.post(`/user/email-accounts/${accountId}/scheduled-sends/${jobId}/cancel`, {});
                      toast.info("Send cancelled before delivery.");
                      onSentOrQueued();
                    } catch (err: any) {
                      toast.error(err?.message || "Email already dispatched.");
                    }
                  },
                }
              : undefined,
          });
        }
      } else if (usesAccountDirect) {
        // Immediate multipart upload for large attachments or 0s undo delay
        if (attachments.length > 0) {
          const form = new FormData();
          form.append("to", toList.join(","));
          if (ccList.length > 0) form.append("cc", ccList.join(","));
          if (bccList.length > 0) form.append("bcc", bccList.join(","));
          form.append("subject", subject || "(No Subject)");
          form.append("body", bodyText || " ");
          form.append("html", bodyHtml);
          if (inReplyTo) form.append("inReplyTo", inReplyTo);
          attachments.forEach((f) => form.append("attachments", f));
          await api.upload(`/user/email-accounts/${accountId}/send`, form);
        } else {
          await api.post(`/user/email-accounts/${accountId}/send`, {
            to: toList,
            cc: ccList,
            bcc: bccList,
            subject: subject || "(No Subject)",
            body: bodyText || " ",
            html: bodyHtml,
            inReplyTo,
          });
        }

        if (draftId) {
          await api.delete(`/user/email-accounts/${accountId}/drafts/${encodeURIComponent(draftId)}`).catch(() => {});
        }
        toast.success("Email sent successfully.");
        onClose();
        onSentOrQueued();
      } else {
        // Unified Hybrid Mail send (platform default mail, another connected mailbox, or an authorized shared mailbox)
        const unifiedUrl = "/mail/send";
        let res: any;
        if (attachments.length > 0) {
          const form = new FormData();
          form.append("to", toList.join(","));
          if (ccList.length > 0) form.append("cc", ccList.join(","));
          if (bccList.length > 0) form.append("bcc", bccList.join(","));
          form.append("subject", subject || "(No Subject)");
          form.append("text", bodyText || " ");
          form.append("html", bodyHtml || "");
          form.append("requestedSenderId", effectiveSenderId);
          form.append("sourceModule", "general");
          form.append("idempotencyKey", `compose-${accountId || "platform"}-${Date.now()}-${Math.random().toString(36).slice(2)}`);
          attachments.forEach((f) => form.append("attachments", f));
          res = await api.upload(unifiedUrl, form);
        } else {
          res = await api.post(unifiedUrl, {
            to: toList,
            cc: ccList,
            bcc: bccList,
            subject: subject || "(No Subject)",
            text: bodyText || " ",
            html: bodyHtml || "",
            requestedSenderId: effectiveSenderId,
            sourceModule: "general",
            idempotencyKey: `compose-${accountId || "platform"}-${Date.now()}-${Math.random().toString(36).slice(2)}`,
          });
        }

        if (draftId && accountId) {
          await api.delete(`/user/email-accounts/${accountId}/drafts/${encodeURIComponent(draftId)}`).catch(() => {});
        }
        const sentFrom = res?.sender?.email || activeSender?.email || senderEmail;
        if (res?.warning) {
          toast.success(`Email sent from ${sentFrom}. ${res.warning}`, { duration: 6000 });
        } else {
          toast.success(`Email sent successfully from ${sentFrom}.`);
        }
        onClose();
        onSentOrQueued();
      }
    } catch (err: any) {
      const status = Number(err?.status ?? err?.response?.status ?? 0);
      const code = String(err?.code ?? err?.response?.data?.code ?? "").toUpperCase();
      const msg = String(err?.message ?? "");
      if (status === 424 || code === "MAIL_REAUTH_REQUIRED" || msg.toUpperCase().includes("MAIL_REAUTH_REQUIRED")) {
        setReauthErrorMsg(
          msg || "Your Outlook / Email OAuth session has expired (424 MAIL_REAUTH_REQUIRED). Reconnect your account to send."
        );
      } else {
        toast.error(err?.message || "Failed to send email.");
      }
    } finally {
      setIsSending(false);
    }
  };

  const applySignature = (sig: any | null) => {
    const cleaned = stripSignatureBlocks(bodyHtml);
    if (!sig) {
      setBodyHtml(cleaned);
      setBodyText(cleaned.replace(/<[^>]+>/g, " ").trim());
      return;
    }
    const normalizedSigText = normalizeSigText(sig.htmlBody || "");
    if (normalizedSigText && normalizeSigText(cleaned).includes(normalizedSigText)) {
      toast.info("Signature is already present in the message body.");
      return;
    }
    const sigHtml = `<!-- masterhrms-signature-start --><div data-mail-signature="true" style="margin-top:16px;padding-top:10px;border-top:1px solid #e2e8f0;">${sig.htmlBody}</div><!-- masterhrms-signature-end -->`;
    const next = `${cleaned}${sigHtml}`;
    setBodyHtml(next);
    setBodyText(next.replace(/<[^>]+>/g, " ").trim());
  };

  const applyTemplate = (tpl: any) => {
    if (tpl.subject && !subject.trim()) setSubject(tpl.subject);
    const next = `${tpl.htmlBody || ""}${bodyHtml ? `<br/>${bodyHtml}` : ""}`;
    setBodyHtml(next);
    setBodyText(next.replace(/<[^>]+>/g, " ").trim());
  };

  const handleSetDefaultSender = async () => {
    if (!selectedSenderId || !activeSender?.selectable) return;
    setIsSettingDefaultSender(true);
    try {
      await api.put("/mail/preferences", { defaultSenderId: selectedSenderId });
      await qc.invalidateQueries({ queryKey: ["mail-senders", "general"] });
      toast.success("Default sender updated for your account.");
    } catch (err: any) {
      toast.error(err?.message || "Failed to update default sender.");
    } finally {
      setIsSettingDefaultSender(false);
    }
  };

  // Minimized bottom-right floating dock bar
  if (viewMode === "minimized") {
    return (
      <div className="fixed bottom-4 right-5 z-50 w-72 rounded-xl border border-border bg-card shadow-2xl px-3.5 py-2.5 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setViewMode("normal")}
          className="flex-1 text-left min-w-0"
        >
          <p className="text-xs font-semibold text-foreground truncate">{subject || "New Message"}</p>
          <p className="text-[11px] text-muted-foreground truncate">
            {toList.length > 0 ? `To: ${toList.join(", ")}` : "Draft"}
          </p>
        </button>
        <div className="flex items-center gap-1 shrink-0">
          <Button aria-label="Maximize" type="button" variant="ghost" size="icon" className="size-7" onClick={() => setViewMode("normal")}>
            <Maximize2 className="size-3.5" />
          </Button>
          <Button aria-label="Close" type="button" variant="ghost" size="icon" className="size-7" onClick={handleRequestClose}>
            <X className="size-3.5" />
          </Button>
        </div>
      </div>
    );
  }

  return (
    <>
      <div
        className={cn(
          "fixed z-50 flex flex-col rounded-2xl border border-border bg-card shadow-2xl overflow-hidden transition-all",
          viewMode === "maximized"
            ? "inset-4 md:inset-8"
            : "bottom-0 right-0 sm:bottom-4 sm:right-5 w-full max-w-[calc(100vw-0.5rem)] sm:w-[680px] h-[90vh] sm:h-[640px] max-h-[92vh]"
        )}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (e.dataTransfer.files?.length) addFiles(e.dataTransfer.files);
        }}
      >
        {/* Header Bar */}
        <div className="px-4 py-2.5 border-b border-border bg-muted/40 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-sm font-semibold text-foreground truncate">
              {subject.trim() ? subject : "New Message"}
            </span>
            <Badge variant="outline" className="text-[10px] hidden sm:inline-flex">
              {activeSender?.email || senderEmail}
            </Badge>
            {(isSavingDraft || lastSavedAt) && (
              <span className="text-[11px] text-muted-foreground flex items-center gap-1 shrink-0">
                <Save className="size-3" />
                {isSavingDraft ? "Saving..." : `Draft saved ${lastSavedAt}`}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <Button aria-label="Minimize"
              type="button"
              variant="ghost"
              size="icon"
              className="size-7"
              title="Minimize"
              onClick={() => setViewMode("minimized")}
            >
              <Minimize2 className="size-3.5" />
            </Button>
            <Button aria-label={viewMode === "maximized" ? "Restore size" : "Maximize"}
              type="button"
              variant="ghost"
              size="icon"
              className="size-7"
              title={viewMode === "maximized" ? "Restore size" : "Maximize"}
              onClick={() => setViewMode(viewMode === "maximized" ? "normal" : "maximized")}
            >
              <Maximize2 className="size-3.5" />
            </Button>
            <Button aria-label="Close" type="button" variant="ghost" size="icon" className="size-7" title="Close" onClick={handleRequestClose}>
              <X className="size-3.5" />
            </Button>
          </div>
        </div>

        {/* M-P2-12: Inline Outlook / Email 424 MAIL_REAUTH_REQUIRED Reconnect Banner */}
        {reauthErrorMsg && (
          <div
            role="alert"
            data-testid="compose-mail-reauth-banner"
            className="px-4 py-2.5 border-b border-amber-300/80 dark:border-amber-700/60 bg-amber-50/90 dark:bg-amber-950/40 flex flex-wrap items-center justify-between gap-2 text-xs"
          >
            <div className="flex items-start gap-2 min-w-0 flex-1">
              <AlertTriangle className="size-4 text-amber-600 shrink-0 mt-0.5" />
              <p className="text-amber-900 dark:text-amber-200">{reauthErrorMsg}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button type="button" size="xs" variant="primary" asChild>
                <Link href="/settings/email-accounts" onClick={() => onClose()}>
                  Reconnect Outlook / Email Account
                </Link>
              </Button>
              <Button type="button" size="xs" variant="ghost" onClick={() => setReauthErrorMsg(null)}>
                Dismiss
              </Button>
            </div>
          </div>
        )}

        {/* Recipients & Subject */}
        <div className="px-4 py-2.5 space-y-2 border-b border-border text-xs">
          <div className="flex items-center gap-2">
            <span className="w-10 text-muted-foreground font-medium shrink-0">To</span>
            <RecipientAutocompleteInput value={toList} onChange={setToList} />
            <button
              type="button"
              onClick={() => setShowCcBcc(!showCcBcc)}
              className="text-[11px] font-medium text-primary hover:underline shrink-0"
            >
              {showCcBcc ? "Hide Cc/Bcc" : "Cc/Bcc"}
            </button>
          </div>

          {/* From sender dropdown — authorized connected mailboxes, shared mailboxes, and platform default mail */}
          <div className="flex items-start gap-2">
            <span className="w-10 text-muted-foreground font-medium shrink-0 pt-1.5">From</span>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5">
                <Popover open={senderPickerOpen} onOpenChange={setSenderPickerOpen}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      className="flex-1 min-w-0 flex items-center justify-between gap-2 h-8 px-2.5 rounded-md border border-border bg-background text-xs hover:bg-muted/50 transition-colors"
                    >
                      <span className="truncate text-left">
                        <span className="font-medium text-foreground">
                          {activeSender?.label || activeSender?.name || senderEmail || "Choose sender"}
                        </span>
                        {activeSender?.email && (
                          <span className="text-muted-foreground"> · {activeSender.email}</span>
                        )}
                      </span>
                      <span className="flex items-center gap-1 shrink-0">
                        {activeSender?.isPlatformDefault && (
                          <Badge variant="secondary" className="text-[9px] px-1.5 py-0">Default Mail</Badge>
                        )}
                        <ChevronDown className="size-3.5 text-muted-foreground" />
                      </span>
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-[360px] p-2">
                    <div className="max-h-72 overflow-y-auto space-y-0.5">
                      {senders.length === 0 && (
                        <p className="px-2 py-3 text-xs text-muted-foreground">No senders loaded. Using the open mailbox.</p>
                      )}
                      {senders.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          disabled={!s.selectable}
                          onClick={() => {
                            setSelectedSenderId(s.id);
                            setSenderPickerOpen(false);
                          }}
                          className={cn(
                            "w-full text-left rounded-md px-2.5 py-2 text-xs flex items-start justify-between gap-2 transition-colors",
                            s.selectable ? "hover:bg-muted cursor-pointer" : "opacity-60 cursor-not-allowed",
                            (selectedSenderId || effectiveSenderId) === s.id && "bg-primary/10"
                          )}
                        >
                          <div className="min-w-0">
                            <p className="font-medium text-foreground flex items-center gap-1.5 truncate">
                              {s.label || s.name}
                              {(selectedSenderId || effectiveSenderId) === s.id && (
                                <Check className="size-3 text-primary shrink-0" />
                              )}
                            </p>
                            <p className="text-[11px] text-muted-foreground truncate">
                              {s.email}
                              {s.isPlatformDefault ? " · MasterHRMS Default Mail" : ` · ${s.provider}`}
                            </p>
                            {s.notice && (
                              <p className="text-[10px] text-amber-600 dark:text-amber-400 mt-0.5 leading-snug">
                                {s.notice}
                              </p>
                            )}
                          </div>
                          <span
                            className={cn(
                              "mt-1 size-2 rounded-full shrink-0",
                              s.selectable ? "bg-emerald-500" : "bg-muted-foreground/40"
                            )}
                            title={s.status}
                          />
                        </button>
                      ))}
                    </div>
                    {senderData?.mailAddon && !senderData.mailAddon.entitled && (
                      <p className="mt-1 pt-2 px-2 border-t border-border text-[10px] text-muted-foreground leading-relaxed">
                        External mailbox connections require a Mail add-on. MasterHRMS Default Mail is always included.
                      </p>
                    )}
                  </PopoverContent>
                </Popover>
                {selectedSenderId && activeSender?.selectable && (
                  <button
                    type="button"
                    onClick={handleSetDefaultSender}
                    disabled={isSettingDefaultSender || Boolean(activeSender?.isDefault)}
                    title="Set this sender as my default sender"
                    className="text-[11px] font-medium text-primary hover:underline disabled:text-muted-foreground disabled:no-underline disabled:cursor-default shrink-0"
                  >
                    {isSettingDefaultSender
                      ? "Saving..."
                      : activeSender?.isDefault
                        ? "My default"
                        : "Set as default"}
                  </button>
                )}
              </div>
              {activeSender?.notice && (
                <p className="mt-1 text-[10px] text-amber-600 dark:text-amber-400 leading-snug">
                  {activeSender.notice}
                </p>
              )}
            </div>
          </div>

          {showCcBcc && (
            <>
              <div className="flex items-center gap-2">
                <span className="w-10 text-muted-foreground font-medium shrink-0">Cc</span>
                <RecipientAutocompleteInput value={ccList} onChange={setCcList} placeholder="Add Cc recipients..." />
              </div>
              <div className="flex items-center gap-2">
                <span className="w-10 text-muted-foreground font-medium shrink-0">Bcc</span>
                <RecipientAutocompleteInput value={bccList} onChange={setBccList} placeholder="Add Bcc recipients..." />
              </div>
            </>
          )}

          <div className="flex items-center gap-2">
            <label htmlFor="compose-email-subject" className="w-12 text-muted-foreground font-medium shrink-0">Subject</label>
            <Input
              id="compose-email-subject"
              name="subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Email subject line"
              className="min-h-[44px] text-base"
            />
          </div>
        </div>

        {/* Body Editor */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2.5 relative">
          {isDragging && (
            <div className="absolute inset-2 z-20 rounded-xl border-2 border-dashed border-primary bg-primary/10 flex items-center justify-center text-sm font-semibold text-primary pointer-events-none">
              Drop files here to attach (max 5 files, 20 MB)
            </div>
          )}

          <RichEmailEditor
            html={bodyHtml}
            onChange={(nextHtml, plain) => {
              setBodyHtml(nextHtml);
              setBodyText(plain);
            }}
            minHeight={viewMode === "maximized" ? 340 : 210}
          />

          {attachments.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {attachments.map((f, idx) => (
                <div
                  key={`${f.name}-${idx}`}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-border bg-muted/50 text-xs"
                >
                  <Paperclip className="size-3 text-primary" />
                  <span className="max-w-[180px] truncate font-medium">{f.name}</span>
                  <span className="text-[10px] text-muted-foreground">{(f.size / 1024).toFixed(0)} KB</span>
                  <button
                    type="button"
                    onClick={() => setAttachments(attachments.filter((_, i) => i !== idx))}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <X className="size-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Bottom Action Footer */}
        <div className="px-4 py-2.5 border-t border-border bg-muted/30 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              className="gap-1.5 h-8 px-4 rounded-lg"
              disabled={isSending}
              onClick={() => handleDispatch()}
            >
              {isSending ? <Loader2 className="size-3.5 animate-spin" /> : <Send className="size-3.5" />}
              Send
            </Button>

            {Boolean(accountId) && effectiveSenderId === `account:${accountId}` && (
            <Popover open={scheduleOpen} onOpenChange={setScheduleOpen}>
              <PopoverTrigger asChild>
                <Button type="button" size="sm" variant="outline" className="min-h-[44px] px-2.5 gap-1" title="Schedule Send">
                  <Clock className="size-3.5" />
                  <ChevronDown className="size-3" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-64 p-3 space-y-2.5" align="start">
                <label htmlFor="compose-schedule-dt" className="text-xs font-semibold block">Schedule Send</label>
                <Input
                  id="compose-schedule-dt"
                  name="scheduleDateTime"
                  type="datetime-local"
                  value={scheduleDateTime}
                  onChange={(e) => setScheduleDateTime(e.target.value)}
                  className="min-h-[44px] text-base"
                />
                <Button
                  type="button"
                  size="sm"
                  className="w-full min-h-[44px] text-sm"
                  onClick={() => {
                    if (!scheduleDateTime) {
                      toast.error("Select a future date and time.");
                      return;
                    }
                    setScheduleOpen(false);
                    handleDispatch(new Date(scheduleDateTime).toISOString());
                  }}
                >
                  Confirm Schedule
                </Button>
              </PopoverContent>
            </Popover>
            )}

            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 px-2.5 gap-1 text-xs"
              onClick={() => fileInputRef.current?.click()}
            >
              <Paperclip className="size-3.5" />
              Attach
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) addFiles(e.target.files);
                e.target.value = "";
              }}
            />

            {signatures.length > 0 && (
              <Popover>
                <PopoverTrigger asChild>
                  <Button type="button" variant="ghost" size="sm" className="h-8 px-2 text-xs gap-1" title="Insert Signature">
                    <PenTool className="size-3.5" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-52 p-1" align="start">
                  <button
                    type="button"
                    onClick={() => applySignature(null)}
                    className="w-full text-left px-2.5 py-1.5 rounded text-xs text-muted-foreground hover:bg-accent truncate border-b border-border/60 mb-1"
                  >
                    No Signature (Remove)
                  </button>
                  {signatures.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => applySignature(s)}
                      className="w-full text-left px-2.5 py-1.5 rounded text-xs hover:bg-accent truncate"
                    >
                      {s.name}
                    </button>
                  ))}
                </PopoverContent>
              </Popover>
            )}

            {templates.length > 0 && (
              <Popover>
                <PopoverTrigger asChild>
                  <Button type="button" variant="ghost" size="sm" className="h-8 px-2 text-xs gap-1" title="Insert Template">
                    <FileText className="size-3.5" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-56 p-1" align="start">
                  {templates.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => applyTemplate(t)}
                      className="w-full text-left px-2.5 py-1.5 rounded text-xs hover:bg-accent truncate"
                    >
                      {t.name}
                    </button>
                  ))}
                </PopoverContent>
              </Popover>
            )}
          </div>

          <Button aria-label="Discard Draft"
            type="button"
            variant="ghost"
            size="icon"
            className="size-8 text-muted-foreground hover:text-destructive"
            title="Discard Draft"
            onClick={handleRequestClose}
          >
            <Trash2 className="size-4" />
          </Button>
        </div>
      </div>

      {/* Discard Confirmation */}
      <Dialog open={discardPromptOpen} onOpenChange={setDiscardPromptOpen}>
        <DialogContent className="sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle>Discard this draft?</DialogTitle>
            <DialogDescription>
              Keep editing to preserve your autosaved draft, or discard this message permanently.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => setDiscardPromptOpen(false)}>
              Keep Editing
            </Button>
            <Button type="button" variant="destructive" onClick={handleDiscard}>
              Discard Draft
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
