'use client';

import React, { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Trash2, Plus, Play, Loader2, Tag, Filter, PenTool, Users, Sliders, FileText, Download, Info, AlertCircle, Edit2, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { RichEmailEditor } from "./rich-email-editor";

function sanitizePreviewHtml(raw: string): string {
  if (typeof window === "undefined") return "";
  try {
    const doc = new DOMParser().parseFromString(raw || "", "text/html");
    doc.body.querySelectorAll("script,iframe,object,embed,applet,form,base").forEach((n) => n.remove());
    doc.body.querySelectorAll("*").forEach((el) => {
      for (const attr of Array.from(el.attributes)) {
        if (attr.name.toLowerCase().startsWith("on") || /^(javascript|vbscript):/i.test(attr.value || "")) {
          el.removeAttribute(attr.name);
        }
      }
    });
    return doc.body.innerHTML;
  } catch {
    return "";
  }
}

export function MailOrganizationModal({
  open,
  onOpenChange,
  accountId,
  initialTab = "rules",
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  accountId: string;
  initialTab?: "rules" | "signatures" | "templates" | "contacts" | "labels" | "preferences";
}) {
  const qc = useQueryClient();
  const [tab, setTab] = useState(initialTab);
  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  // Rule Form
  const [ruleName, setRuleName] = useState("");
  const [condFrom, setCondFrom] = useState("");
  const [condSubject, setCondSubject] = useState("");
  const [actMoveFolder, setActMoveFolder] = useState("");
  const [actMarkRead, setActMarkRead] = useState(false);
  const [actStar, setActStar] = useState(false);
  const [applyingRules, setApplyingRules] = useState(false);

  // Signature Form
  const [editingSigId, setEditingSigId] = useState<string | null>(null);
  const [sigName, setSigName] = useState("");
  const [sigHtml, setSigHtml] = useState("");
  const [sigDefNew, setSigDefNew] = useState(true);
  const [sigDefReply, setSigDefReply] = useState(false);
  const [providerSigLoading, setProviderSigLoading] = useState(false);
  const [providerSigImporting, setProviderSigImporting] = useState(false);
  const [providerSigInfo, setProviderSigInfo] = useState<any>(null);

  // Template Form
  const [editingTplId, setEditingTplId] = useState<string | null>(null);
  const [tplName, setTplName] = useState("");
  const [tplSubject, setTplSubject] = useState("");
  const [tplHtml, setTplHtml] = useState("");

  // Contact Form
  const [cName, setCName] = useState("");
  const [cEmail, setCEmail] = useState("");
  const [cCompany, setCCompany] = useState("");
  const [cGroup, setCGroup] = useState("General");

  // Label Form
  const [lName, setLName] = useState("");
  const [lColor, setLColor] = useState("#6366f1");

  // Preferences Form
  const [oooEnabled, setOooEnabled] = useState(false);
  const [oooSubject, setOooSubject] = useState("Out of Office");
  const [oooBody, setOooBody] = useState("");
  const [undoSeconds, setUndoSeconds] = useState(8);
  const [syncMinutes, setSyncMinutes] = useState(5);

  const { data: rules = [] } = useQuery<any[]>({
    queryKey: ["mail-rules", accountId],
    queryFn: async () => (await api.get(`/user/email-accounts/${accountId}/rules`))?.rules || [],
    enabled: Boolean(open && accountId && tab === "rules"),
  });

  const { data: signatures = [] } = useQuery<any[]>({
    queryKey: ["mail-signatures", accountId],
    queryFn: async () => (await api.get(`/user/email-accounts/${accountId}/signatures`))?.signatures || [],
    enabled: Boolean(open && accountId && tab === "signatures"),
  });

  const { data: templates = [] } = useQuery<any[]>({
    queryKey: ["mail-templates"],
    queryFn: async () => (await api.get("/user/email-accounts/templates"))?.templates || [],
    enabled: Boolean(open && tab === "templates"),
  });

  const { data: contacts = [] } = useQuery<any[]>({
    queryKey: ["mail-contacts"],
    queryFn: async () => (await api.get("/user/email-accounts/contacts"))?.contacts || [],
    enabled: Boolean(open && tab === "contacts"),
  });

  const { data: labels = [] } = useQuery<any[]>({
    queryKey: ["mail-labels"],
    queryFn: async () => (await api.get("/user/email-accounts/labels"))?.labels || [],
    enabled: Boolean(open && tab === "labels"),
  });

  const { data: prefs } = useQuery<any>({
    queryKey: ["mail-preferences", accountId],
    queryFn: async () => api.get(`/user/email-accounts/${accountId}/preferences`),
    enabled: Boolean(open && accountId && tab === "preferences"),
  });

  useEffect(() => {
    if (!prefs) return;
    setOooEnabled(Boolean(prefs.oooEnabled));
    setOooSubject(prefs.oooSubject || "Out of Office");
    setOooBody(prefs.oooBody || "");
    setUndoSeconds(Number(prefs.undoSendSeconds ?? 8));
    setSyncMinutes(Number(prefs.syncIntervalMinutes ?? 5));
  }, [prefs]);

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruleName.trim()) return;
    try {
      await api.post(`/user/email-accounts/${accountId}/rules`, {
        name: ruleName.trim(),
        conditions: {
          ...(condFrom.trim() ? { from: condFrom.trim() } : {}),
          ...(condSubject.trim() ? { subject: condSubject.trim() } : {}),
        },
        actions: {
          ...(actMoveFolder.trim() ? { moveFolder: actMoveFolder.trim() } : {}),
          markRead: actMarkRead,
          star: actStar,
        },
      });
      setRuleName("");
      setCondFrom("");
      setCondSubject("");
      qc.invalidateQueries({ queryKey: ["mail-rules", accountId] });
      toast.success("Filter rule saved.");
    } catch (err: any) {
      toast.error(err?.message || "Failed to save rule.");
    }
  };

  const handleApplyRulesNow = async () => {
    setApplyingRules(true);
    try {
      const r = await api.post(`/user/email-accounts/${accountId}/rules/apply-existing`, {});
      qc.invalidateQueries({ queryKey: ["mail-messages"] });
      toast.success(`Rules evaluated ${r?.evaluated || 0} messages (${r?.matched || 0} matched).`);
    } catch (err: any) {
      toast.error(err?.message || "Failed to run rules.");
    } finally {
      setApplyingRules(false);
    }
  };

  const handleCreateSignature = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sigName.trim()) {
      toast.error("Signature label is required.");
      return;
    }
    try {
      const trimmed = sigHtml.trim();
      const normalizedHtml = /<[a-z][\s\S]*>/i.test(trimmed)
        ? trimmed
        : trimmed.replace(/\n/g, "<br/>");
      if (editingSigId) {
        await api.patch(`/user/email-accounts/${accountId}/signatures/${editingSigId}`, {
          name: sigName.trim(),
          htmlBody: normalizedHtml,
          isDefaultNew: sigDefNew,
          isDefaultReply: sigDefReply,
        });
        toast.success("Signature updated.");
      } else {
        await api.post(`/user/email-accounts/${accountId}/signatures`, {
          name: sigName.trim(),
          htmlBody: normalizedHtml,
          isDefaultNew: sigDefNew,
          isDefaultReply: sigDefReply,
        });
        toast.success("Signature saved.");
      }
      setEditingSigId(null);
      setSigName("");
      setSigHtml("");
      qc.invalidateQueries({ queryKey: ["mail-signatures", accountId] });
    } catch (err: any) {
      toast.error(err?.message || "Failed to save signature.");
    }
  };

  const handleCheckProviderSignatures = async () => {
    if (!accountId) return;
    setProviderSigLoading(true);
    try {
      const res = await api.get(`/user/email-accounts/${accountId}/provider-signatures`);
      setProviderSigInfo(res);
    } catch (err: any) {
      toast.error(err?.message || "Failed to inspect provider signatures.");
    } finally {
      setProviderSigLoading(false);
    }
  };

  const handleImportProviderSignatures = async () => {
    if (!accountId) return;
    setProviderSigImporting(true);
    try {
      const res = await api.post(`/user/email-accounts/${accountId}/signatures/import-provider`, {});
      setProviderSigInfo(res);
      qc.invalidateQueries({ queryKey: ["mail-signatures", accountId] });
      if ((res?.importedCount || 0) > 0) {
        toast.success(`Imported ${res.importedCount} signature(s) from ${String(res.provider || "provider").toUpperCase()}.`);
      } else {
        toast.info(res?.reason || "No provider signatures available to import.");
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to import provider signatures.");
    } finally {
      setProviderSigImporting(false);
    }
  };

  const handleCreateTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tplName.trim()) {
      toast.error("Template name is required.");
      return;
    }
    try {
      const trimmed = tplHtml.trim();
      const normalizedHtml = /<[a-z][\s\S]*>/i.test(trimmed)
        ? trimmed
        : trimmed.replace(/\n/g, "<br/>");
      if (editingTplId) {
        await api.patch(`/user/email-accounts/templates/${editingTplId}`, {
          name: tplName.trim(),
          subject: tplSubject.trim() || "(No Subject)",
          htmlBody: normalizedHtml,
        });
        toast.success("Email template updated.");
      } else {
        await api.post("/user/email-accounts/templates", {
          name: tplName.trim(),
          subject: tplSubject.trim() || "(No Subject)",
          htmlBody: normalizedHtml,
        });
        toast.success("Email template saved.");
      }
      setEditingTplId(null);
      setTplName("");
      setTplSubject("");
      setTplHtml("");
      qc.invalidateQueries({ queryKey: ["mail-templates"] });
    } catch (err: any) {
      toast.error(err?.message || "Failed to save template.");
    }
  };

  const handleCreateContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cEmail.trim().includes("@")) {
      toast.error("Valid email is required.");
      return;
    }
    try {
      await api.post("/user/email-accounts/contacts", {
        name: cName.trim() || cEmail.split("@")[0],
        email: cEmail.trim(),
        company: cCompany.trim() || undefined,
        groupName: cGroup.trim() || "General",
      });
      setCName("");
      setCEmail("");
      setCCompany("");
      qc.invalidateQueries({ queryKey: ["mail-contacts"] });
      toast.success("Contact saved.");
    } catch (err: any) {
      toast.error(err?.message || "Failed to save contact.");
    }
  };

  const handleCreateLabel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lName.trim()) return;
    try {
      await api.post("/user/email-accounts/labels", { name: lName.trim(), color: lColor });
      setLName("");
      qc.invalidateQueries({ queryKey: ["mail-labels"] });
      qc.invalidateQueries({ queryKey: ["mail-summary"] });
      toast.success("Label created.");
    } catch (err: any) {
      toast.error(err?.message || "Failed to create label.");
    }
  };

  const handleSavePreferences = async () => {
    try {
      await api.patch(`/user/email-accounts/${accountId}/preferences`, {
        oooEnabled,
        oooSubject,
        oooBody,
        undoSendSeconds: undoSeconds,
        syncIntervalMinutes: syncMinutes,
      });
      qc.invalidateQueries({ queryKey: ["mail-preferences", accountId] });
      toast.success("Mailbox preferences saved.");
    } catch (err: any) {
      toast.error(err?.message || "Failed to update preferences.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[740px] max-h-[88vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Mailbox Organization & Productivity</DialogTitle>
          <DialogDescription>
            Manage filter rules, signatures, reusable templates, contacts, labels, and out-of-office settings.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap gap-1 border-b border-border pb-2.5">
          {[
            { id: "rules", label: "Rules", icon: Filter },
            { id: "signatures", label: "Signatures", icon: PenTool },
            { id: "templates", label: "Templates", icon: FileText },
            { id: "contacts", label: "Contacts", icon: Users },
            { id: "labels", label: "Labels", icon: Tag },
            { id: "preferences", label: "Preferences / OOO", icon: Sliders },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as any)}
                className={cn(
                  "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors",
                  tab === t.id ? "bg-primary text-primary-foreground" : "bg-muted/60 text-muted-foreground hover:bg-muted"
                )}
              >
                <Icon className="size-3.5" /> {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto space-y-4 py-1 text-xs">
          {tab === "rules" && (
            <>
              <form onSubmit={handleCreateRule} className="p-3 rounded-xl border border-border bg-muted/30 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Create Inbox Filter Rule</span>
                  <Button type="button" size="sm" variant="outline" className="h-7 text-[11px] gap-1" onClick={handleApplyRulesNow} disabled={applyingRules}>
                    {applyingRules ? <Loader2 className="size-3 animate-spin" /> : <Play className="size-3" />}
                    Apply Rules Now
                  </Button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <Input placeholder="Rule name" value={ruleName} onChange={(e) => setRuleName(e.target.value)} className="h-8 text-xs" />
                  <Input placeholder="From contains..." value={condFrom} onChange={(e) => setCondFrom(e.target.value)} className="h-8 text-xs" />
                  <Input placeholder="Subject contains..." value={condSubject} onChange={(e) => setCondSubject(e.target.value)} className="h-8 text-xs" />
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <Input
                    placeholder="Move to folder (e.g. Archive)"
                    value={actMoveFolder}
                    onChange={(e) => setActMoveFolder(e.target.value)}
                    className="h-8 w-52 text-xs"
                  />
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={actMarkRead} onChange={(e) => setActMarkRead(e.target.checked)} /> Mark Read
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={actStar} onChange={(e) => setActStar(e.target.checked)} /> Star
                  </label>
                  <Button type="submit" size="sm" className="h-7 ml-auto gap-1">
                    <Plus className="size-3.5" /> Add Rule
                  </Button>
                </div>
              </form>

              <div className="space-y-2">
                {rules.map((r) => (
                  <div key={r.id} className="p-2.5 rounded-lg border border-border flex items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-foreground">{r.name}</p>
                      <p className="text-[11px] text-muted-foreground">
                        Conditions: {JSON.stringify(r.conditions)} • Actions: {JSON.stringify(r.actions)}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-7 text-destructive"
                      onClick={async () => {
                        await api.delete(`/user/email-accounts/${accountId}/rules/${r.id}`);
                        qc.invalidateQueries({ queryKey: ["mail-rules", accountId] });
                      }}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            </>
          )}

          {tab === "signatures" && (
            <>
              <div className="p-3 rounded-xl border border-border bg-muted/20 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-foreground">Provider Signature Sync</p>
                    <p className="text-[11px] text-muted-foreground">
                      Check if this connected mailbox exposes webmail signatures via API (supported on Gmail & Zoho Mail; Outlook Graph & IMAP/POP3 require manual setup below).
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 text-[11px] gap-1"
                      onClick={handleCheckProviderSignatures}
                      disabled={providerSigLoading}
                    >
                      {providerSigLoading ? <Loader2 className="size-3 animate-spin" /> : <Info className="size-3" />}
                      Check Provider
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      className="h-7 text-[11px] gap-1"
                      onClick={handleImportProviderSignatures}
                      disabled={providerSigImporting || (providerSigInfo && !providerSigInfo.supported)}
                    >
                      {providerSigImporting ? <Loader2 className="size-3 animate-spin" /> : <Download className="size-3" />}
                      Import from Provider
                    </Button>
                  </div>
                </div>
                {providerSigInfo && (
                  <div className="rounded-lg border border-border bg-background p-2.5 space-y-1.5 text-[11px]">
                    <div className="flex items-center gap-1.5">
                      <Badge variant={providerSigInfo.supported ? "secondary" : "outline"} className="text-[10px]">
                        {String(providerSigInfo.provider || "mailbox").toUpperCase()} •{" "}
                        {providerSigInfo.supported ? "API Supported" : "Manual Fallback Required"}
                      </Badge>
                      {Array.isArray(providerSigInfo.signatures) && providerSigInfo.signatures.length > 0 && (
                        <span className="text-emerald-600 font-medium">
                          {providerSigInfo.signatures.length} signature(s) discovered
                        </span>
                      )}
                    </div>
                    {providerSigInfo.reason && (
                      <p className="text-muted-foreground flex items-start gap-1.5">
                        <AlertCircle className="size-3.5 shrink-0 mt-0.5 text-amber-500" />
                        <span>{providerSigInfo.reason}</span>
                      </p>
                    )}
                  </div>
                )}
              </div>

              <form onSubmit={handleCreateSignature} className="p-3 rounded-xl border border-border bg-muted/30 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-foreground">
                    {editingSigId ? "Edit Signature" : "Create Rich Signature"}
                  </span>
                  {editingSigId && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-6 px-2 text-[11px] gap-1"
                      onClick={() => {
                        setEditingSigId(null);
                        setSigName("");
                        setSigHtml("");
                      }}
                    >
                      <X className="size-3" /> Cancel Edit
                    </Button>
                  )}
                </div>
                <Input placeholder="Signature label (e.g. Work Signature)" value={sigName} onChange={(e) => setSigName(e.target.value)} className="h-8 text-xs" />
                <RichEmailEditor
                  html={sigHtml}
                  onChange={(nextHtml) => setSigHtml(nextHtml)}
                  placeholder="Format your signature with bold text, colors, hyperlinks, tables, or logo images..."
                  minHeight={130}
                  allowHtmlSource
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-4">
                    <label className="flex items-center gap-1.5"><input type="checkbox" checked={sigDefNew} onChange={(e) => setSigDefNew(e.target.checked)} /> Default New Mail</label>
                    <label className="flex items-center gap-1.5"><input type="checkbox" checked={sigDefReply} onChange={(e) => setSigDefReply(e.target.checked)} /> Default Reply</label>
                  </div>
                  <Button type="submit" size="sm" className="h-7 gap-1">
                    <Plus className="size-3.5" /> {editingSigId ? "Update Signature" : "Save Signature"}
                  </Button>
                </div>
              </form>
              <div className="space-y-2">
                {signatures.map((s) => (
                  <div key={s.id} className="p-2.5 rounded-lg border border-border flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold">{s.name}</span>
                        {s.isDefaultNew && <Badge variant="secondary" className="text-[10px]">Default New</Badge>}
                        {s.isDefaultReply && <Badge variant="outline" className="text-[10px]">Default Reply</Badge>}
                      </div>
                      <div
                        className="mt-1.5 text-xs text-muted-foreground max-h-28 overflow-y-auto [&_img]:max-h-14 [&_img]:w-auto [&_img]:rounded"
                        dangerouslySetInnerHTML={{ __html: sanitizePreviewHtml(String(s.htmlBody || "")) }}
                      />
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-7"
                        title="Edit Signature"
                        onClick={() => {
                          setEditingSigId(s.id);
                          setSigName(s.name || "");
                          setSigHtml(s.htmlBody || "");
                          setSigDefNew(Boolean(s.isDefaultNew));
                          setSigDefReply(Boolean(s.isDefaultReply));
                        }}
                      >
                        <Edit2 className="size-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-7 text-destructive"
                        onClick={async () => {
                          await api.delete(`/user/email-accounts/${accountId}/signatures/${s.id}`);
                          if (editingSigId === s.id) {
                            setEditingSigId(null);
                            setSigName("");
                            setSigHtml("");
                          }
                          qc.invalidateQueries({ queryKey: ["mail-signatures", accountId] });
                        }}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {tab === "templates" && (
            <>
              <form onSubmit={handleCreateTemplate} className="p-3 rounded-xl border border-border bg-muted/30 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-foreground">
                    {editingTplId ? "Edit Email Template" : "Create Rich Email Template"}
                  </span>
                  {editingTplId && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-6 px-2 text-[11px] gap-1"
                      onClick={() => {
                        setEditingTplId(null);
                        setTplName("");
                        setTplSubject("");
                        setTplHtml("");
                      }}
                    >
                      <X className="size-3" /> Cancel Edit
                    </Button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <Input placeholder="Template name" value={tplName} onChange={(e) => setTplName(e.target.value)} className="h-8 text-xs" />
                  <Input placeholder="Default subject" value={tplSubject} onChange={(e) => setTplSubject(e.target.value)} className="h-8 text-xs" />
                </div>
                <RichEmailEditor
                  html={tplHtml}
                  onChange={(nextHtml) => setTplHtml(nextHtml)}
                  placeholder="Write your template with bold headings, tables, links, highlights, and images..."
                  minHeight={160}
                  allowHtmlSource
                />
                <div className="flex justify-end">
                  <Button type="submit" size="sm" className="h-7 gap-1">
                    <Plus className="size-3.5" /> {editingTplId ? "Update Template" : "Save Template"}
                  </Button>
                </div>
              </form>
              <div className="space-y-2">
                {templates.map((t) => (
                  <div key={t.id} className="p-2.5 rounded-lg border border-border flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{t.name}</p>
                      <p className="text-[11px] text-muted-foreground">{t.subject}</p>
                      <div
                        className="mt-1 text-[11px] text-muted-foreground max-h-20 overflow-y-auto [&_img]:max-h-12 [&_img]:w-auto [&_img]:rounded"
                        dangerouslySetInnerHTML={{ __html: sanitizePreviewHtml(String(t.htmlBody || "")) }}
                      />
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-7"
                        title="Edit Template"
                        onClick={() => {
                          setEditingTplId(t.id);
                          setTplName(t.name || "");
                          setTplSubject(t.subject || "");
                          setTplHtml(t.htmlBody || "");
                        }}
                      >
                        <Edit2 className="size-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-7 text-destructive"
                        onClick={async () => {
                          await api.delete(`/user/email-accounts/templates/${t.id}`);
                          if (editingTplId === t.id) {
                            setEditingTplId(null);
                            setTplName("");
                            setTplSubject("");
                            setTplHtml("");
                          }
                          qc.invalidateQueries({ queryKey: ["mail-templates"] });
                        }}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {tab === "contacts" && (
            <>
              <form onSubmit={handleCreateContact} className="p-3 rounded-xl border border-border bg-muted/30 grid grid-cols-1 sm:grid-cols-4 gap-2">
                <Input placeholder="Name" value={cName} onChange={(e) => setCName(e.target.value)} className="h-8 text-xs" />
                <Input placeholder="Email *" value={cEmail} onChange={(e) => setCEmail(e.target.value)} className="h-8 text-xs" />
                <Input placeholder="Company" value={cCompany} onChange={(e) => setCCompany(e.target.value)} className="h-8 text-xs" />
                <div className="flex gap-1.5">
                  <Input placeholder="Group" value={cGroup} onChange={(e) => setCGroup(e.target.value)} className="h-8 text-xs" />
                  <Button type="submit" size="sm" className="h-8 px-2.5 shrink-0"><Plus className="size-3.5" /></Button>
                </div>
              </form>
              <div className="space-y-1.5">
                {contacts.map((c) => (
                  <div key={c.id} className="p-2.5 rounded-lg border border-border flex items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold">{c.name} <span className="font-normal text-muted-foreground">&lt;{c.email}&gt;</span></p>
                      <p className="text-[11px] text-muted-foreground">{[c.company, c.groupName].filter(Boolean).join(" • ")}</p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-7 text-destructive"
                      onClick={async () => {
                        await api.delete(`/user/email-accounts/contacts/${c.id}`);
                        qc.invalidateQueries({ queryKey: ["mail-contacts"] });
                      }}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            </>
          )}

          {tab === "labels" && (
            <>
              <form onSubmit={handleCreateLabel} className="p-3 rounded-xl border border-border bg-muted/30 flex items-center gap-2">
                <Input placeholder="New label name (e.g. Urgent, HR, Legal)" value={lName} onChange={(e) => setLName(e.target.value)} className="h-8 text-xs flex-1" />
                <input type="color" value={lColor} onChange={(e) => setLColor(e.target.value)} className="h-8 w-10 rounded cursor-pointer border border-border" />
                <Button type="submit" size="sm" className="h-8 gap-1"><Plus className="size-3.5" /> Add Label</Button>
              </form>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {labels.map((lb) => (
                  <div key={lb.id} className="p-2.5 rounded-lg border border-border flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="size-3 rounded-full shrink-0" style={{ backgroundColor: lb.color }} />
                      <span className="font-medium">{lb.name}</span>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-7 text-destructive"
                      onClick={async () => {
                        await api.delete(`/user/email-accounts/labels/${lb.id}`);
                        qc.invalidateQueries({ queryKey: ["mail-labels"] });
                        qc.invalidateQueries({ queryKey: ["mail-summary"] });
                      }}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            </>
          )}

          {tab === "preferences" && (
            <div className="space-y-4">
              <div className="p-3 rounded-xl border border-border space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-semibold">Out-of-Office Auto-Reply</p>
                    <p className="text-[11px] text-muted-foreground">Automatically configure responder preference for this mailbox.</p>
                  </div>
                  <Switch checked={oooEnabled} onCheckedChange={setOooEnabled} />
                </div>
                {oooEnabled && (
                  <div className="space-y-2 pt-1">
                    <Input value={oooSubject} onChange={(e) => setOooSubject(e.target.value)} placeholder="Auto-reply subject" className="h-8 text-xs" />
                    <Textarea value={oooBody} onChange={(e) => setOooBody(e.target.value)} placeholder="I am currently away and will respond soon..." rows={3} className="text-xs" />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl border border-border">
                <div className="space-y-1">
                  <Label className="text-xs">Undo Send Window (seconds)</Label>
                  <Input
                    type="number"
                    min={0}
                    max={30}
                    value={undoSeconds}
                    onChange={(e) => setUndoSeconds(Number(e.target.value))}
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Background Sync Interval (minutes)</Label>
                  <Input
                    type="number"
                    min={1}
                    max={60}
                    value={syncMinutes}
                    onChange={(e) => setSyncMinutes(Number(e.target.value))}
                    className="h-8 text-xs"
                  />
                </div>
              </div>

              {Array.isArray(prefs?.blockedSenders) && prefs.blockedSenders.length > 0 && (
                <div className="p-3 rounded-xl border border-border space-y-2">
                  <p className="font-semibold">Blocked Senders ({prefs.blockedSenders.length})</p>
                  <div className="flex flex-wrap gap-1.5">
                    {prefs.blockedSenders.map((email: string) => (
                      <Badge key={email} variant="secondary" className="gap-1.5 pr-1">
                        {email}
                        <button
                          type="button"
                          onClick={async () => {
                            await api.post(`/user/email-accounts/${accountId}/messages/none/block-sender`, {
                              senderEmail: email,
                              blocked: false,
                            });
                            qc.invalidateQueries({ queryKey: ["mail-preferences", accountId] });
                          }}
                          className="hover:text-destructive"
                        >
                          ×
                        </button>
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex justify-end">
                <Button type="button" size="sm" onClick={handleSavePreferences}>
                  Save Preferences
                </Button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function MailHeadersDialog({
  open,
  onOpenChange,
  subject,
  internetMessageId,
  rawHeadersText,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  subject?: string;
  internetMessageId?: string | null;
  rawHeadersText?: string | null;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[680px]">
        <DialogHeader>
          <DialogTitle>Original Email Headers</DialogTitle>
          <DialogDescription className="truncate">{subject}</DialogDescription>
        </DialogHeader>
        <div className="space-y-2 text-xs">
          {internetMessageId && (
            <div className="p-2 rounded-lg bg-muted/50 font-mono text-[11px] break-all">
              Message-ID: {internetMessageId}
            </div>
          )}
          <pre className="p-3 rounded-xl border border-border bg-muted/30 max-h-[360px] overflow-auto font-mono text-[11px] whitespace-pre-wrap break-all">
            {rawHeadersText || "Raw headers were not captured for this cached summary. Re-open message detail to populate full RFC headers."}
          </pre>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
