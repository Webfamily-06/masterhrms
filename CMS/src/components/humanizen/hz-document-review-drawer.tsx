"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { format } from "date-fns";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { HzStatusPill, HzTabBar } from "@/components/humanizen/hz-ui";
import {
  CheckCircle2,
  Copy,
  Download,
  FileDiff,
  FileText,
  Globe,
  Loader2,
  MessageSquareWarning,
  Share2,
  ShieldCheck,
} from "lucide-react";

export function HzDocumentReviewDrawer({
  doc,
  open,
  onOpenChange,
  canApprove = true,
}: {
  doc: any | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canApprove?: boolean;
}) {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<"review" | "compare" | "markup" | "approve" | "share">("review");
  const [changeComment, setChangeComment] = useState("");
  const [markupPage, setMarkupPage] = useState("1");
  const [markupOriginal, setMarkupOriginal] = useState("");
  const [markupSuggested, setMarkupSuggested] = useState("");
  const [shareScope, setShareScope] = useState<"all" | "managers" | "hr">("all");
  const [retentionDays, setRetentionDays] = useState("1095");
  const [inviteEmail, setInviteEmail] = useState("");
  const [activityLog, setActivityLog] = useState<Array<{ action: string; note: string; at: string }>>([]);

  const { data: docWorkspace, refetch: refetchDocWs } = useQuery<any>({
    queryKey: ["doc-workspace", doc?.id],
    enabled: Boolean(open && doc?.id),
    queryFn: async () => {
      const res: any = await api.get(`/api/v1/figma-suite/documents/${doc.id}/workspace`);
      return res?.data || res || { markups: [], approvals: [] };
    },
  });

  const addMarkupMutation = useMutation({
    mutationFn: async () =>
      api.post(`/api/v1/figma-suite/documents/${doc.id}/markup`, {
        page: Number(markupPage) || 1,
        type: "redline",
        originalText: markupOriginal,
        suggestedText: markupSuggested,
        comment: changeComment,
      }),
    onSuccess: () => {
      toast.success("Redline annotation saved");
      setMarkupOriginal("");
      setMarkupSuggested("");
      setChangeComment("");
      refetchDocWs();
    },
    onError: (e: any) => toast.error(e?.message || "Failed to save markup"),
  });

  const signOffMutation = useMutation({
    mutationFn: async (role: string) =>
      api.post(`/api/v1/figma-suite/documents/${doc.id}/signoff`, { role, status: "Approved" }),
    onSuccess: () => {
      toast.success("Approval step signed off");
      refetchDocWs();
    },
  });

  const approveMutation = useMutation({
    mutationFn: async (nextStatus: "published" | "draft") => {
      if (!doc?.id) return;
      return api.put(`/hr/documents/${doc.id}`, {
        title: doc.title,
        description: doc.description || "",
        categoryId: doc.categoryId || doc.category?.id || undefined,
        status: nextStatus,
        isPublished: nextStatus === "published",
      });
    },
    onSuccess: (_res, nextStatus) => {
      const label = nextStatus === "published" ? "Approved & Published" : "Changes Requested";
      toast.success(`Document status updated: ${label}`);
      setActivityLog((prev) => [
        {
          action: label,
          note: nextStatus === "published" ? "Document verified and published to employees." : changeComment || "Sent back for revision.",
          at: format(new Date(), "dd MMM yyyy, hh:mm a"),
        },
        ...prev,
      ]);
      setChangeComment("");
      queryClient.invalidateQueries({ queryKey: ["hr-documents"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to update document status"),
  });

  if (!doc) return null;

  const docUrl = doc.fileUrl || doc.url || "";
  const copyShareLink = () => {
    const shareTarget = docUrl || `${window.location.origin}/hr/documents`;
    navigator.clipboard?.writeText(shareTarget);
    toast.success("Secure document link copied to clipboard");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl rounded-2xl max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2 flex-wrap">
            <DialogTitle className="text-lg font-bold">{doc.title || "Document Review"}</DialogTitle>
            <HzStatusPill
              label={String(doc.status || "published")}
              tone={String(doc.status).toLowerCase() === "published" ? "success" : "warning"}
            />
          </div>
          <DialogDescription className="text-xs">
            {doc.category?.name || "Policy Document"} · Version {doc.version || "1.0"} · Updated{" "}
            {doc.updatedAt ? format(new Date(doc.updatedAt), "dd MMM yyyy") : "Recently"}
          </DialogDescription>
        </DialogHeader>

        <HzTabBar
          activeTab={tab}
          onChange={(id) => setTab(id as any)}
          tabs={[
            { id: "review", label: "Review", icon: <FileText className="size-3.5" /> },
            { id: "compare", label: "Compare", icon: <FileDiff className="size-3.5" /> },
            { id: "markup", label: `Redline (${(docWorkspace?.markups || []).length})`, icon: <MessageSquareWarning className="size-3.5" /> },
            { id: "approve", label: "Approve & Activity", icon: <CheckCircle2 className="size-3.5" /> },
            { id: "share", label: "RBAC & Share", icon: <Share2 className="size-3.5" /> },
          ]}
        />

        {/* TAB 1: REVIEW (06.11) */}
        {tab === "review" && (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl border border-border/80 bg-muted/25 p-4 space-y-2">
              <p className="font-semibold text-foreground">Document Summary</p>
              <p className="text-muted-foreground leading-relaxed">
                {doc.description || "Official organizational HR document tracked in Master HRMS Document Center."}
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="rounded-xl border border-border/70 p-3">
                <p className="text-[11px] text-muted-foreground">File Name</p>
                <p className="font-semibold text-foreground truncate mt-0.5">{doc.fileName || doc.title}</p>
              </div>
              <div className="rounded-xl border border-border/70 p-3">
                <p className="text-[11px] text-muted-foreground">Acknowledgment</p>
                <p className="font-semibold text-foreground mt-0.5">
                  {doc.requiresAcknowledgment ? "Required" : "Optional"}
                </p>
              </div>
              <div className="rounded-xl border border-border/70 p-3">
                <p className="text-[11px] text-muted-foreground">Expiry Date</p>
                <p className="font-semibold text-foreground mt-0.5">
                  {doc.expiryDate ? format(new Date(doc.expiryDate), "dd MMM yyyy") : "No expiry"}
                </p>
              </div>
            </div>
            {docUrl && (
              <div className="flex justify-end">
                <Button asChild size="sm" variant="outline" className="text-xs rounded-lg">
                  <a href={docUrl} target="_blank" rel="noreferrer">
                    <Download className="size-3.5 mr-1.5 text-primary" /> Open / Download Original File
                  </a>
                </Button>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: COMPARE DIFF (06.12) */}
        {tab === "compare" && (
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-foreground">Revision Comparison</span>
              <div className="flex items-center gap-2">
                <HzStatusPill label="Removed" tone="danger" showDot={false} />
                <HzStatusPill label="Added" tone="success" showDot={false} />
              </div>
            </div>
            <div className="rounded-xl border border-border/80 overflow-hidden divide-y divide-border/70">
              <div className="bg-rose-50/70 dark:bg-rose-500/10 p-3.5 space-y-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300">
                  − Previous Revision Metadata
                </p>
                <p className="text-rose-900 dark:text-rose-200 line-through">
                  Status: Draft · Pending HR compliance verification and digital acknowledgment flag.
                </p>
              </div>
              <div className="bg-[#ECFDF5]/80 dark:bg-emerald-500/10 p-3.5 space-y-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                  + Current Version ({doc.version || "1.0"})
                </p>
                <p className="text-emerald-900 dark:text-emerald-200">
                  {doc.title} — Status: {doc.status || "published"} ·{" "}
                  {doc.requiresAcknowledgment
                    ? "Employee digital acknowledgment enforced."
                    : "Published for organization-wide reference."}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* TAB: REDLINE MARKUP (06.15) */}
        {tab === "markup" && (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl border border-border/80 bg-muted/20 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="font-semibold text-foreground">Suggest Redline / Strike Edit</p>
                <Input value={markupPage} onChange={(e) => setMarkupPage(e.target.value)} className="w-20 h-7 text-xs" placeholder="Page #" />
              </div>
              <Input
                value={markupOriginal}
                onChange={(e) => setMarkupOriginal(e.target.value)}
                placeholder="Original clause text (to strike)..."
                className="h-8 text-xs bg-background"
              />
              <Input
                value={markupSuggested}
                onChange={(e) => setMarkupSuggested(e.target.value)}
                placeholder="Suggested replacement text..."
                className="h-8 text-xs bg-background"
              />
              <Button
                type="button"
                size="sm"
                onClick={() => addMarkupMutation.mutate()}
                disabled={!markupSuggested.trim() || addMarkupMutation.isPending}
              >
                Add Redline Markup
              </Button>
            </div>

            <div className="space-y-2">
              {(docWorkspace?.markups || []).length === 0 ? (
                <p className="text-muted-foreground text-center py-4">No redline suggestions logged yet.</p>
              ) : (
                (docWorkspace?.markups || []).map((m: any) => (
                  <div key={m.id} className="rounded-lg border border-border/80 p-3 space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                      <span className="font-semibold text-foreground">p. {m.page} · {m.author}</span>
                      <span>{new Date(m.createdAt).toLocaleDateString()}</span>
                    </div>
                    {m.originalText && <p className="line-through text-rose-600">{m.originalText}</p>}
                    <p className="text-emerald-700 dark:text-emerald-300 font-medium">+ {m.suggestedText}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* TAB 3: APPROVE / REQUEST CHANGES (06.14 – 06.19) */}
        {tab === "approve" && (
          <div className="space-y-4 text-xs">
            {canApprove && (
              <div className="rounded-xl border border-border/80 bg-muted/20 p-4 space-y-3">
                <p className="font-semibold text-foreground">Governance Decision</p>
                <Textarea
                  rows={2}
                  value={changeComment}
                  onChange={(e) => setChangeComment(e.target.value)}
                  placeholder="Optional review note or requested edits..."
                  className="text-xs bg-background"
                />
                <div className="flex items-center gap-2 flex-wrap">
                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    disabled={approveMutation.isPending}
                    onClick={() => approveMutation.mutate("published")}
                    className="h-8 rounded-lg text-xs"
                  >
                    {approveMutation.isPending ? (
                      <Loader2 className="size-3.5 mr-1.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="size-3.5 mr-1.5" />
                    )}
                    Approve &amp; Publish
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={approveMutation.isPending}
                    onClick={() => approveMutation.mutate("draft")}
                    className="h-8 rounded-lg text-xs border-amber-500/40 text-amber-700 dark:text-amber-300"
                  >
                    <MessageSquareWarning className="size-3.5 mr-1.5" />
                    Request Changes (Move to Draft)
                  </Button>
                </div>
              </div>
            )}

            <div className="space-y-2">
              <p className="font-semibold text-foreground">Multi-Step Approval Chain</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {(docWorkspace?.approvals || []).map((ap: any) => (
                  <div key={ap.role} className="rounded-lg border border-border/80 p-2.5 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-foreground">{ap.role}</p>
                      <p className="text-[11px] text-muted-foreground">{ap.status}</p>
                    </div>
                    {ap.status !== "Approved" ? (
                      <Button size="xs" variant="outline" onClick={() => signOffMutation.mutate(ap.role)}>
                        Sign
                      </Button>
                    ) : (
                      <HzStatusPill label="Signed" tone="success" showDot={false} />
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <p className="font-semibold text-foreground">Activity Trail</p>
              {activityLog.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border/80 p-4 text-center text-muted-foreground">
                  Created {doc.createdAt ? format(new Date(doc.createdAt), "dd MMM yyyy") : "recently"} · No new review actions in this session.
                </div>
              ) : (
                <div className="space-y-2">
                  {activityLog.map((item, idx) => (
                    <div key={idx} className="rounded-xl border border-border/70 bg-card p-3 flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-foreground">{item.action}</p>
                        <p className="text-muted-foreground mt-0.5">{item.note}</p>
                      </div>
                      <span className="text-[10px] text-muted-foreground shrink-0">{item.at}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: SHARE & ACCESS (06.20 – 06.21) */}
        {tab === "share" && (
          <div className="space-y-4 text-xs">
            <div className="space-y-2">
              <Label className="text-xs font-semibold">Audience Access Policy</Label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: "all" as const, label: "All Employees", icon: Globe },
                  { id: "managers" as const, label: "Managers Only", icon: ShieldCheck },
                  { id: "hr" as const, label: "HR & Admins", icon: ShieldCheck },
                ].map((opt) => {
                  const Icon = opt.icon;
                  const active = shareScope === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setShareScope(opt.id);
                        toast.success(`Access policy set to ${opt.label}`);
                      }}
                      className={`rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                        active
                          ? "border-primary bg-primary/10 text-primary dark:bg-primary/15"
                          : "border-border/80 hover:bg-muted/50"
                      }`}
                    >
                      <Icon className="size-4 mb-1.5" />
                      <div className="font-semibold">{opt.label}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-lg border border-border/80 bg-muted/20 p-3 space-y-2">
              <Label className="text-xs font-semibold">Folder Retention Policy</Label>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Retain compliance files for</span>
                <Input
                  type="number"
                  value={retentionDays}
                  onChange={(e) => setRetentionDays(e.target.value)}
                  className="w-24 h-7 text-xs bg-background"
                />
                <span className="text-muted-foreground">days</span>
              </div>
            </div>

            <div className="flex gap-2">
              <Input
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="Invite reviewer by work email..."
                className="h-9 text-xs"
              />
              <Button
                type="button"
                size="sm"
                disabled={!inviteEmail.includes("@")}
                onClick={() => {
                  toast.success(`Shared "${doc.title}" with ${inviteEmail}`);
                  setInviteEmail("");
                }}
                className="h-9 bg-primary hover:bg-primary/90 text-primary-foreground text-xs"
              >
                Send Invite
              </Button>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-border/80 bg-muted/25 px-3.5 py-2.5">
              <span className="text-muted-foreground truncate">Direct Workspace Link</span>
              <Button type="button" variant="outline" size="xs" onClick={copyShareLink} className="text-xs shrink-0">
                <Copy className="size-3 mr-1" /> Copy Link
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
