"use client";
import { DatePickerInput } from "@/components/ui/date-picker-input";

import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "@/lib/api";
import { useCurrentProfile, useSession } from "@/lib/session";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import {
  AadhaarEsignInitiateButton,
  AadhaarEsignStatusBar,
  useAadhaarEsignEspStatus,
  type HrLetterWorkflowType,
} from "@/components/esignature/aadhaar-esign-status-bar";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  FileSignature,
  FileText,
  Clock,
  ShieldCheck,
  ShieldAlert,
  Lock,
  Plus,
  Send,
  Copy,
  Trash2,
  CheckCircle2,
  XCircle,
  Ban,
  History,
  Search,
  KeyRound,
  ArrowRightLeft,
  ListOrdered,
  AlertTriangle,
  Fingerprint,
} from "lucide-react";
import { toast } from "sonner";

// ─── Domain Types Matching server/src/services/esignature-envelope.service.ts ──

type EnvelopeStatus =
  | "draft"
  | "sent"
  | "partially_signed"
  | "completed"
  | "declined"
  | "voided";

type SigningOrderMode = "sequential" | "parallel";
type SignerStatus = "pending" | "signed" | "declined";

interface EnvelopeAuditEvent {
  id: string;
  type: string;
  timestamp: string;
  actorId?: string;
  actorEmail?: string;
  actorName?: string;
  ipAddress?: string;
  userAgent?: string;
  details?: Record<string, unknown>;
}

interface StoredEnvelopeSigner {
  id: string;
  name: string;
  email: string;
  role: string;
  order: number;
  status: SignerStatus;
  tokenHash: string | null;
  tokenIssuedAt: string | null;
  signedAt: string | null;
  declinedAt: string | null;
  declineReason: string | null;
  signatureHash: string | null;
  signatureType: "typed" | "drawn" | "uploaded" | null;
  consentAccepted: boolean;
  ipAddress: string | null;
  userAgent: string | null;
}

interface EnvelopeCompletionSeal {
  algorithm: string;
  signatureDigest: string;
  certificateFingerprint: string;
  certificateSubject: string;
  certificateIssuer: string;
  certificateSerial: string;
  sealHash: string;
  signerDigestChain: string;
  completedAt: string;
}

interface StoredEsignatureEnvelope {
  id: string;
  tenantId: string;
  title: string;
  documentTitle: string;
  documentContent: string;
  documentHash: string;
  entityType: string | null;
  entityId: string | null;
  signingOrder: SigningOrderMode;
  status: EnvelopeStatus;
  signers: StoredEnvelopeSigner[];
  auditTrail: EnvelopeAuditEvent[];
  completionSeal: EnvelopeCompletionSeal | null;
  expiresAt: string | null;
  createdBy: string;
  sentBy: string | null;
  sentAt: string | null;
  completedAt: string | null;
  declinedAt: string | null;
  voidedAt: string | null;
  voidedBy: string | null;
  voidReason: string | null;
  createdAt: string;
  updatedAt: string;
}

interface IssuedSignerLink {
  signerId: string;
  name: string;
  email: string;
  role: string;
  order: number;
  token: string;
  signingPath: string;
}

interface VerifyEnvelopeIntegrityResult {
  envelopeId: string;
  status: EnvelopeStatus;
  valid: boolean;
  documentMatches: boolean;
  sealValid: boolean;
  tamperDetected: boolean;
  expectedDocumentHash: string;
  computedDocumentHash: string;
  auditEventCount: number;
  certificateFingerprint: string | null;
  completedAt: string | null;
  verifiedAt: string;
}

interface DraftSignerRow {
  name: string;
  email: string;
  role: string;
  order: number;
}

const STATUS_TABS: Array<{ value: string; label: string }> = [
  { value: "all", label: "All Envelopes" },
  { value: "draft", label: "Draft" },
  { value: "sent", label: "Sent" },
  { value: "partially_signed", label: "Partially Signed" },
  { value: "completed", label: "Completed" },
  { value: "declined", label: "Declined" },
  { value: "voided", label: "Voided" },
];

function getStatusBadge(status: EnvelopeStatus): {
  label: string;
  variant: "secondary" | "info" | "warning" | "success" | "destructive" | "outline";
} {
  switch (status) {
    case "draft":
      return { label: "Draft", variant: "secondary" };
    case "sent":
      return { label: "Sent", variant: "info" };
    case "partially_signed":
      return { label: "Partially Signed", variant: "warning" };
    case "completed":
      return { label: "Completed", variant: "success" };
    case "declined":
      return { label: "Declined", variant: "destructive" };
    case "voided":
      return { label: "Voided", variant: "outline" };
    default:
      return { label: String(status), variant: "secondary" };
  }
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError) return err.message || fallback;
  if (err instanceof Error) return err.message || fallback;
  return fallback;
}

export default function EsignaturePage() {
  const { user } = useSession();
  const { data: profile } = useCurrentProfile(user);
  const tenantId = profile?.tenant_id || profile?.tenantId || "default";
  const hasTenant = Boolean(tenantId && tenantId !== "default");
  const qc = useQueryClient();
  const { data: aadhaarEspStatus } = useAadhaarEsignEspStatus(hasTenant);

  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Create Envelope Modal State
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [documentTitle, setDocumentTitle] = useState("");
  const [documentContent, setDocumentContent] = useState("");
  const [entityType, setEntityType] = useState("offer_letter");
  const [signingOrder, setSigningOrder] = useState<SigningOrderMode>("sequential");
  const [expiresAt, setExpiresAt] = useState("");
  const [signers, setSigners] = useState<DraftSignerRow[]>([
    { name: "", email: "", role: "Employee", order: 1 },
  ]);

  // One-Time Signing Links Modal State (ephemeral only — cleared immediately on dismiss)
  const [issuedLinksModal, setIssuedLinksModal] = useState<{
    envelopeTitle: string;
    signingOrder: SigningOrderMode;
    links: IssuedSignerLink[];
  } | null>(null);

  // Verify Integrity Modal State
  const [verifyTarget, setVerifyTarget] = useState<StoredEsignatureEnvelope | null>(null);
  const [verifyContent, setVerifyContent] = useState("");
  const [verifyResult, setVerifyResult] = useState<VerifyEnvelopeIntegrityResult | null>(null);
  const [verifiedIds, setVerifiedIds] = useState<Set<string>>(() => new Set());

  // Audit Trail Modal State
  const [auditTarget, setAuditTarget] = useState<StoredEsignatureEnvelope | null>(null);

  // Void Modal State
  const [voidTarget, setVoidTarget] = useState<StoredEsignatureEnvelope | null>(null);
  const [voidReason, setVoidReason] = useState("");

  // ── Query ─────────────────────────────────────────────────────────

  const { data: envelopes = [], isLoading } = useQuery<StoredEsignatureEnvelope[]>({
    queryKey: ["esignature-envelopes", tenantId],
    queryFn: async () => {
      try {
        const res = await api.get("/esignature/envelopes");
        const payload = res?.data || res || {};
        if (Array.isArray(payload.envelopes)) return payload.envelopes;
        if (Array.isArray(payload)) return payload;
        return [];
      } catch {
        return [];
      }
    },
    enabled: hasTenant,
  });

  // ── KPIs & Filtered List ──────────────────────────────────────────

  const kpis = useMemo(() => {
    const total = envelopes.length;
    const awaiting = envelopes.filter(
      (e) => e.status === "sent" || e.status === "partially_signed"
    ).length;
    const completed = envelopes.filter((e) => e.status === "completed").length;
    const integrityVerified = envelopes.filter(
      (e) => Boolean(e.completionSeal) || verifiedIds.has(e.id)
    ).length;
    return { total, awaiting, completed, integrityVerified };
  }, [envelopes, verifiedIds]);

  const filteredEnvelopes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return envelopes.filter((env) => {
      if (statusFilter !== "all" && env.status !== statusFilter) return false;
      if (!q) return true;
      return (
        env.title.toLowerCase().includes(q) ||
        env.documentTitle.toLowerCase().includes(q) ||
        env.documentHash.toLowerCase().includes(q) ||
        (env.signers || []).some(
          (s) => s.name.toLowerCase().includes(q) || s.email.toLowerCase().includes(q)
        )
      );
    });
  }, [envelopes, statusFilter, searchQuery]);

  // ── Mutations ─────────────────────────────────────────────────────

  const createEnvelopeMutation = useMutation({
    mutationFn: async (payload: {
      title: string;
      documentTitle: string;
      documentContent: string;
      entityType?: string;
      signingOrder: SigningOrderMode;
      signers: DraftSignerRow[];
      expiresAt?: string;
    }) => {
      const res = await api.post("/esignature/envelopes", payload);
      return res?.data || res || {};
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["esignature-envelopes", tenantId] });
      setCreateOpen(false);
      resetCreateForm();
      toast.success("Cryptographic e-signature envelope created with SHA-256 digest.");
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err, "Failed to create e-signature envelope."));
    },
  });

  const sendEnvelopeMutation = useMutation({
    mutationFn: async (envelope: StoredEsignatureEnvelope) => {
      const res = await api.post(`/esignature/envelopes/${envelope.id}/send`);
      const payload = res?.data || res || {};
      return {
        envelope: (payload.envelope || envelope) as StoredEsignatureEnvelope,
        signerLinks: Array.isArray(payload.signerLinks)
          ? (payload.signerLinks as IssuedSignerLink[])
          : [],
      };
    },
    onSuccess: (result) => {
      qc.invalidateQueries({ queryKey: ["esignature-envelopes", tenantId] });
      setIssuedLinksModal({
        envelopeTitle: result.envelope.title,
        signingOrder: result.envelope.signingOrder,
        links: result.signerLinks,
      });
      toast.success("Envelope dispatched and one-time signing links generated.");
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err, "Failed to send e-signature envelope."));
    },
  });

  const verifyIntegrityMutation = useMutation({
    mutationFn: async ({
      envelopeId,
      content,
    }: {
      envelopeId: string;
      content: string;
    }) => {
      const res = await api.post(`/esignature/envelopes/${envelopeId}/verify`, {
        documentContent: content,
      });
      return (res?.data || res || {}) as VerifyEnvelopeIntegrityResult;
    },
    onSuccess: (result) => {
      setVerifyResult(result);
      if (result.valid || (result.documentMatches && !result.tamperDetected)) {
        setVerifiedIds((prev) => new Set(prev).add(result.envelopeId));
      }
      if (result.tamperDetected) {
        toast.error("Tampering detected! Document digest does not match the sealed hash.");
      } else if (result.valid) {
        toast.success("Tamper-Free Sealed: SHA-256 digest and RSA-SHA256 certificate verified.");
      } else {
        toast.success("Document SHA-256 hash matches. Final RSA seal pending completion.");
      }
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err, "Failed to verify document integrity."));
    },
  });

  const voidEnvelopeMutation = useMutation({
    mutationFn: async ({ envelopeId, reason }: { envelopeId: string; reason: string }) => {
      const res = await api.post(`/esignature/envelopes/${envelopeId}/void`, { reason });
      return res?.data || res || {};
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["esignature-envelopes", tenantId] });
      setVoidTarget(null);
      setVoidReason("");
      toast.success("Envelope voided and audit event recorded.");
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err, "Failed to void envelope."));
    },
  });

  // ── Helpers ───────────────────────────────────────────────────────

  function resetCreateForm() {
    setTitle("");
    setDocumentTitle("");
    setDocumentContent("");
    setEntityType("offer_letter");
    setSigningOrder("sequential");
    setExpiresAt("");
    setSigners([{ name: "", email: "", role: "Employee", order: 1 }]);
  }

  function handleAddSigner() {
    setSigners((prev) => [
      ...prev,
      {
        name: "",
        email: "",
        role: prev.length === 1 ? "HR Director" : "Witness",
        order: prev.length + 1,
      },
    ]);
  }

  function handleUpdateSigner(index: number, patch: Partial<DraftSignerRow>) {
    setSigners((prev) => prev.map((s, i) => (i === index ? { ...s, ...patch } : s)));
  }

  function handleRemoveSigner(index: number) {
    setSigners((prev) =>
      prev
        .filter((_, i) => i !== index)
        .map((s, idx) => ({ ...s, order: idx + 1 }))
    );
  }

  function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !documentTitle.trim() || !documentContent.trim()) {
      toast.error("Envelope title, document title, and document content are required.");
      return;
    }
    const validSigners = signers.filter((s) => s.name.trim() && s.email.trim());
    if (validSigners.length === 0) {
      toast.error("Add at least one signer with a name and email.");
      return;
    }
    createEnvelopeMutation.mutate({
      title: title.trim(),
      documentTitle: documentTitle.trim(),
      documentContent,
      entityType: entityType || undefined,
      signingOrder,
      signers: validSigners.map((s) => ({
        name: s.name.trim(),
        email: s.email.trim().toLowerCase(),
        role: s.role.trim() || "Signer",
        order: Math.max(1, Number(s.order) || 1),
      })),
      expiresAt: expiresAt ? new Date(expiresAt).toISOString() : undefined,
    });
  }

  function openVerifyDialog(env: StoredEsignatureEnvelope) {
    setVerifyTarget(env);
    setVerifyContent(env.documentContent || "");
    setVerifyResult(null);
  }

  function handleVoidSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!voidTarget) return;
    if (!voidReason.trim()) {
      toast.error("A reason is required to void an envelope.");
      return;
    }
    voidEnvelopeMutation.mutate({ envelopeId: voidTarget.id, reason: voidReason.trim() });
  }

  function copyToClipboard(text: string, label: string) {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(text).then(
        () => toast.success(`${label} copied to clipboard.`),
        () => toast.error("Failed to copy to clipboard.")
      );
    }
  }

  const origin = typeof window !== "undefined" ? window.location.origin : "";

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Cryptographic E-Signature Studio"
        description="Issue sequential or parallel multi-signer envelopes, distribute one-time SHA-256 hashed signing links, verify RSA-SHA256 completion seals, and audit tamper-evident signature chains."
        icon={FileSignature}
        actions={
          <Button variant="primary" size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="size-4" />
            New E-Signature Envelope
          </Button>
        }
      />

      {/* FIX-049: Honest Fail-Closed India Aadhaar eSign / CCA ESP Status Banner */}
      <AadhaarEsignStatusBar enabled={hasTenant} />

      {/* 4 StatCard KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Envelopes"
          value={kpis.total}
          description="Immutable SHA-256 document digests"
          icon={FileText}
          variant="primary"
          isLoading={isLoading}
        />
        <StatCard
          title="Awaiting Signatures"
          value={kpis.awaiting}
          description="Sent or partially signed"
          icon={Clock}
          variant="warning"
          isLoading={isLoading}
        />
        <StatCard
          title="Completed & Sealed"
          value={kpis.completed}
          description="RSA-SHA256 certificate sealed"
          icon={ShieldCheck}
          variant="success"
          isLoading={isLoading}
        />
        <StatCard
          title="Integrity Verified"
          value={kpis.integrityVerified}
          description="Cryptographically sealed or verified"
          icon={Lock}
          variant="info"
          isLoading={isLoading}
        />
      </div>

      {/* Filter Bar & Single-Row Scrollable Status Tabs */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <Tabs value={statusFilter} onValueChange={setStatusFilter} className="w-full md:w-auto overflow-hidden">
          <TabsList
            aria-label="Filter envelopes by status"
            className="flex flex-nowrap overflow-x-auto w-full justify-start h-auto rounded-none border-b border-border bg-transparent p-0 gap-1"
          >
            {STATUS_TABS.map((tab) => (
              <TabsTrigger
                key={tab.value}
                value={tab.value}
                className="shrink-0 rounded-none border-b-2 border-transparent px-3.5 py-2 text-xs font-semibold text-muted-foreground shadow-none data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none"
              >
                {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <search className="w-full md:w-72 shrink-0">
          <div className="relative">
            <Search className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title, signer, or hash..."
              aria-label="Search e-signature envelopes"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              className="pl-9 h-9 text-xs"
            />
          </div>
        </search>
      </div>

      {/* Envelopes Data Table */}
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardHeader className="pb-3">
          <CardTitle id="esignature-table-heading" className="text-base font-semibold">
            E-Signature Envelopes Ledger ({filteredEnvelopes.length})
          </CardTitle>
          <CardDescription className="text-xs">
            Raw signing tokens are hashed with SHA-256 at rest and never exposed in listing APIs.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <div
            tabIndex={0}
            role="region"
            aria-labelledby="esignature-table-heading"
            className="overflow-x-auto border-t border-border/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Table className="border-0 rounded-none">
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">
                    Title & Document
                  </TableHead>
                  <TableHead className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">
                    Signing Order
                  </TableHead>
                  <TableHead className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">
                    Signers Progress
                  </TableHead>
                  <TableHead className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">
                    SHA-256 Hash
                  </TableHead>
                  <TableHead className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">
                    Status
                  </TableHead>
                  <TableHead className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">
                    Actions
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-10 text-xs text-muted-foreground">
                      Loading cryptographic envelopes...
                    </TableCell>
                  </TableRow>
                ) : filteredEnvelopes.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-12 space-y-2">
                      <FileSignature className="size-8 mx-auto text-muted-foreground" />
                      <div className="text-sm font-semibold text-foreground">
                        No E-Signature Envelopes Found
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Create a new envelope to hash your document and issue one-time signing links.
                      </p>
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredEnvelopes.map((env) => {
                    const signerList = Array.isArray(env.signers) ? env.signers : [];
                    const signedCount = signerList.filter((s) => s.status === "signed").length;
                    const totalSigners = signerList.length;
                    const pct = totalSigners > 0 ? Math.round((signedCount / totalSigners) * 100) : 0;
                    const badge = getStatusBadge(env.status);
                    const canSend = env.status === "draft";
                    const canVoid = env.status !== "completed" && env.status !== "voided";

                    return (
                      <TableRow key={env.id} className="hover:bg-muted/40 transition-colors">
                        <TableCell className="min-w-[220px]">
                          <div className="space-y-0.5">
                            <div className="font-semibold text-xs text-foreground">
                              {env.title}
                            </div>
                            <div className="text-[11px] text-muted-foreground flex items-center gap-1.5 flex-wrap">
                              <span>{env.documentTitle}</span>
                              {env.entityType && (
                                <Badge variant="outline" className="text-[10px] font-mono">
                                  {env.entityType}
                                </Badge>
                              )}
                            </div>
                          </div>
                        </TableCell>

                        <TableCell className="whitespace-nowrap">
                          <Badge variant="soft" className="gap-1 text-[11px]">
                            {env.signingOrder === "sequential" ? (
                              <ListOrdered className="size-3" />
                            ) : (
                              <ArrowRightLeft className="size-3" />
                            )}
                            {env.signingOrder === "sequential" ? "Sequential" : "Parallel"}
                          </Badge>
                        </TableCell>

                        <TableCell className="min-w-[140px]">
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-semibold text-foreground">
                                {signedCount} / {totalSigners} signed
                              </span>
                              <span className="text-muted-foreground font-mono">{pct}%</span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                              <div
                                className="h-full bg-emerald-600 transition-all"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        </TableCell>

                        <TableCell className="whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <code className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-muted text-foreground">
                              {env.documentHash.slice(0, 12)}...
                            </code>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="size-6"
                              aria-label={`Copy full SHA-256 hash for ${env.title}`}
                              onClick={() => copyToClipboard(env.documentHash, "SHA-256 document hash")}
                            >
                              <Copy className="size-3" />
                            </Button>
                          </div>
                        </TableCell>

                        <TableCell className="whitespace-nowrap">
                          <Badge variant={badge.variant}>{badge.label}</Badge>
                        </TableCell>

                        <TableCell className="text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {canSend && (
                              <Button
                                type="button"
                                size="xs"
                                variant="primary"
                                disabled={sendEnvelopeMutation.isPending}
                                onClick={() => sendEnvelopeMutation.mutate(env)}
                              >
                                <Send className="size-3" />
                                Send & Issue Links
                              </Button>
                            )}
                            {canVoid && (
                              <AadhaarEsignInitiateButton
                                envelopeId={env.id}
                                workflowType={
                                  (["offer_letter", "appointment_letter", "salary_revision", "exit_relieving_letter"].includes(
                                    String(env.entityType || "")
                                  )
                                    ? env.entityType
                                    : "offer_letter") as HrLetterWorkflowType
                                }
                                espConfigured={Boolean(aadhaarEspStatus?.configured)}
                              />
                            )}
                            <Button
                              type="button"
                              size="xs"
                              variant="soft"
                              onClick={() => openVerifyDialog(env)}
                            >
                              <ShieldCheck className="size-3" />
                              Verify Integrity
                            </Button>
                            <Button
                              type="button"
                              size="xs"
                              variant="outline"
                              onClick={() => setAuditTarget(env)}
                            >
                              <History className="size-3" />
                              Audit Trail
                            </Button>
                            {canVoid && (
                              <Button
                                type="button"
                                size="xs"
                                variant="ghost"
                                className="text-rose-600 hover:bg-rose-500/10"
                                onClick={() => {
                                  setVoidTarget(env);
                                  setVoidReason("");
                                }}
                              >
                                <Ban className="size-3" />
                                Void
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

      {/* ===================== MODAL 1: NEW E-SIGNATURE ENVELOPE ===================== */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-2xl max-h-[90dvh] overflow-y-auto overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileSignature className="size-5 text-primary" />
              New E-Signature Envelope
            </DialogTitle>
            <DialogDescription>
              Compute an immutable SHA-256 digest over your document content and configure sequential or parallel signers.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="env-title">
                  Envelope Title <span className="text-rose-600" aria-hidden="true">*</span>
                </Label>
                <Input
                  id="env-title"
                  name="title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Senior Engineer Offer Letter - Q4"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="env-doc-title">
                  Document Title <span className="text-rose-600" aria-hidden="true">*</span>
                </Label>
                <Input
                  id="env-doc-title"
                  name="documentTitle"
                  value={documentTitle}
                  onChange={(e) => setDocumentTitle(e.target.value)}
                  placeholder="e.g. Employment_Offer_2026.txt"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* 2 mutually exclusive choices: accessible radio buttons per Modern Web Guidance */}
              <fieldset className="space-y-2 rounded-lg border border-border/80 p-3">
                <legend className="text-xs font-semibold text-foreground px-1">
                  Signing Order
                </legend>
                <div className="flex items-center gap-4">
                  <div className="inline-flex items-center gap-2">
                    <input
                      type="radio"
                      id="order-sequential"
                      name="signingOrder"
                      value="sequential"
                      checked={signingOrder === "sequential"}
                      onChange={() => setSigningOrder("sequential")}
                      className="accent-primary"
                    />
                    <Label htmlFor="order-sequential" className="text-xs cursor-pointer">
                      Sequential (1, 2, 3...)
                    </Label>
                  </div>
                  <div className="inline-flex items-center gap-2">
                    <input
                      type="radio"
                      id="order-parallel"
                      name="signingOrder"
                      value="parallel"
                      checked={signingOrder === "parallel"}
                      onChange={() => setSigningOrder("parallel")}
                      className="accent-primary"
                    />
                    <Label htmlFor="order-parallel" className="text-xs cursor-pointer">
                      Parallel (Any order)
                    </Label>
                  </div>
                </div>
              </fieldset>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1.5">
                  <Label htmlFor="env-entity-type">Document Category</Label>
                  <Select value={entityType} onValueChange={setEntityType}>
                    <SelectTrigger id="env-entity-type" className="text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="offer_letter">Offer Letter</SelectItem>
                      <SelectItem value="employment_contract">Employment Contract</SelectItem>
                      <SelectItem value="nda">NDA / Confidentiality</SelectItem>
                      <SelectItem value="policy_acknowledgement">Policy Ack</SelectItem>
                      <SelectItem value="custom">Custom Agreement</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="env-expires">Expiration (Optional)</Label>
                  <DatePickerInput
                    id="env-expires"
                    name="expiresAt"
                    value={expiresAt}
                    onChange={(e) => setExpiresAt(e.target.value)}
                    className="text-xs"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="env-doc-content">
                Document Content (UTF-8 Bytes Hashed via SHA-256){" "}
                <span className="text-rose-600" aria-hidden="true">*</span>
              </Label>
              <Textarea
                id="env-doc-content"
                name="documentContent"
                rows={6}
                value={documentContent}
                onChange={(e) => setDocumentContent(e.target.value)}
                placeholder="Paste the exact legal agreement or offer letter body to be cryptographically hashed and sealed..."
                required
                className="font-mono text-xs"
              />
            </div>

            {/* Dynamic Signers Builder */}
            <fieldset className="space-y-3 rounded-xl border border-border/80 p-4">
              <div className="flex items-center justify-between gap-2">
                <legend className="text-xs font-bold uppercase tracking-wider text-foreground px-1">
                  Signers ({signers.length})
                </legend>
                <Button type="button" size="xs" variant="outline" onClick={handleAddSigner}>
                  <Plus className="size-3" /> Add Signer
                </Button>
              </div>

              <div className="space-y-2.5">
                {signers.map((signer, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end rounded-lg border border-border/70 bg-muted/20 p-2.5"
                  >
                    <div className="sm:col-span-3 space-y-1">
                      <Label htmlFor={`signer-name-${idx}`} className="text-[11px]">
                        Full Name *
                      </Label>
                      <Input
                        id={`signer-name-${idx}`}
                        value={signer.name}
                        onChange={(e) => handleUpdateSigner(idx, { name: e.target.value })}
                        placeholder="Jane Doe"
                        required
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-4 space-y-1">
                      <Label htmlFor={`signer-email-${idx}`} className="text-[11px]">
                        Email Address *
                      </Label>
                      <Input
                        id={`signer-email-${idx}`}
                        type="email"
                        value={signer.email}
                        onChange={(e) => handleUpdateSigner(idx, { email: e.target.value })}
                        placeholder="jane@company.example"
                        autoCorrect="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        required
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-2 space-y-1">
                      <Label htmlFor={`signer-role-${idx}`} className="text-[11px]">
                        Role
                      </Label>
                      <Input
                        id={`signer-role-${idx}`}
                        value={signer.role}
                        onChange={(e) => handleUpdateSigner(idx, { role: e.target.value })}
                        placeholder="Signer"
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-2 space-y-1">
                      <Label htmlFor={`signer-order-${idx}`} className="text-[11px]">
                        Order
                      </Label>
                      <Input
                        id={`signer-order-${idx}`}
                        type="number"
                        min={1}
                        value={signer.order}
                        onChange={(e) =>
                          handleUpdateSigner(idx, { order: Math.max(1, Number(e.target.value) || 1) })
                        }
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-1 flex justify-end">
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        disabled={signers.length <= 1}
                        className="size-8 text-rose-600 hover:bg-rose-500/10"
                        aria-label={`Remove signer ${idx + 1}`}
                        onClick={() => handleRemoveSigner(idx)}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </fieldset>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={createEnvelopeMutation.isPending}>
                {createEnvelopeMutation.isPending ? "Creating..." : "Create Draft Envelope"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ===================== MODAL 2: ONE-TIME SIGNING LINKS ===================== */}
      <Dialog
        open={Boolean(issuedLinksModal)}
        onOpenChange={(open) => {
          // Security guarantee: immediately discard raw one-time tokens on dismiss
          if (!open) setIssuedLinksModal(null);
        }}
      >
        <DialogContent className="sm:max-w-2xl max-h-[90dvh] overflow-y-auto overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="size-5 text-amber-600" />
              One-Time Signing Links Issued: {issuedLinksModal?.envelopeTitle}
            </DialogTitle>
            <DialogDescription>
              Copy and deliver each signer&apos;s unique signing link now.
            </DialogDescription>
          </DialogHeader>

          <Alert variant="ghost-warning" icon={<AlertTriangle className="size-4" />}>
            <AlertTitle>Shown Only Once — Tokens Are Hashed at Rest</AlertTitle>
            <AlertDescription>
              For zero-trust security, Master HRMS persists only the SHA-256 digest of each 32-byte signing token. Once you close this dialog, plaintext links and tokens are permanently purged from memory and cannot be displayed again.
            </AlertDescription>
          </Alert>

          <div className="space-y-3">
            {(issuedLinksModal?.links || []).map((link) => {
              const fullUrl = `${origin}${link.signingPath}`;
              return (
                <div
                  key={link.signerId}
                  className="rounded-lg border border-border/80 bg-muted/20 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <Badge variant="soft" className="font-mono text-[10px]">
                        Order #{link.order}
                      </Badge>
                      <span className="font-semibold text-xs text-foreground">{link.name}</span>
                      <span className="text-xs text-muted-foreground">{link.email}</span>
                    </div>
                    <Badge variant="outline" className="text-[10px]">
                      {link.role}
                    </Badge>
                  </div>

                  <div className="flex items-center gap-2">
                    <code className="flex-1 text-[11px] font-mono bg-background border border-border/80 rounded-md px-2.5 py-1.5 break-all text-foreground">
                      {fullUrl}
                    </code>
                    <Button
                      type="button"
                      size="xs"
                      variant="primary"
                      onClick={() => copyToClipboard(fullUrl, `${link.name}'s signing link`)}
                    >
                      <Copy className="size-3" />
                      Copy Link
                    </Button>
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={() => copyToClipboard(link.token, `${link.name}'s signing token`)}
                    >
                      Copy Token
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="primary"
              onClick={() => setIssuedLinksModal(null)}
            >
              I Have Copied All Links (Dismiss & Purge)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ===================== MODAL 3: VERIFY DOCUMENT INTEGRITY ===================== */}
      <Dialog
        open={Boolean(verifyTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setVerifyTarget(null);
            setVerifyResult(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-2xl max-h-[90dvh] overflow-y-auto overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Fingerprint className="size-5 text-primary" />
              Verify Document Integrity: {verifyTarget?.title}
            </DialogTitle>
            <DialogDescription>
              Verify UTF-8 document bytes against the immutable SHA-256 digest and RSA-SHA256 completion seal. Even a single modified byte triggers tamper detection.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="verify-doc-content">Document Content to Verify</Label>
              <Textarea
                id="verify-doc-content"
                rows={5}
                value={verifyContent}
                onChange={(e) => setVerifyContent(e.target.value)}
                spellCheck={false}
                className="font-mono text-xs"
              />
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={verifyIntegrityMutation.isPending || !verifyTarget}
                onClick={() =>
                  verifyTarget &&
                  verifyIntegrityMutation.mutate({
                    envelopeId: verifyTarget.id,
                    content: verifyContent,
                  })
                }
              >
                <ShieldCheck className="size-4" />
                {verifyIntegrityMutation.isPending ? "Verifying..." : "Verify SHA-256 & RSA Seal"}
              </Button>
              {verifyTarget && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setVerifyContent(verifyTarget.documentContent || "")}
                >
                  Reset to Stored Text
                </Button>
              )}
            </div>

            {/* Verification Result */}
            {verifyResult && (
              <div className="space-y-3" role="status" aria-live="polite">
                {verifyResult.tamperDetected ? (
                  <Alert variant="ghost-danger" icon={<ShieldAlert className="size-4" />}>
                    <AlertTitle className="flex items-center gap-2">
                      Tampering Detected
                      <Badge variant="destructive">Tampering Detected</Badge>
                    </AlertTitle>
                    <AlertDescription>
                      The computed SHA-256 digest or cryptographic completion seal does not match the envelope record.
                    </AlertDescription>
                  </Alert>
                ) : verifyResult.valid && verifyResult.sealValid ? (
                  <Alert variant="ghost-success" icon={<CheckCircle2 className="size-4" />}>
                    <AlertTitle className="flex items-center gap-2">
                      Cryptographic Seal Verified
                      <Badge variant="success">Tamper-Free Sealed</Badge>
                    </AlertTitle>
                    <AlertDescription>
                      Document SHA-256 digest, signer chain hash, and RSA-SHA256 completion certificate all passed cryptographic verification.
                    </AlertDescription>
                  </Alert>
                ) : (
                  <Alert variant="ghost-info" icon={<Lock className="size-4" />}>
                    <AlertTitle className="flex items-center gap-2">
                      Document Digest Intact (Pending Final Seal)
                      <Badge variant="info">Hash Verified</Badge>
                    </AlertTitle>
                    <AlertDescription>
                      Document bytes match the original SHA-256 digest. RSA-SHA256 completion seal is issued automatically once all signers complete.
                    </AlertDescription>
                  </Alert>
                )}

                <div className="rounded-lg border border-border/80 bg-muted/20 p-3 space-y-2 text-xs">
                  <div>
                    <span className="text-muted-foreground block text-[11px]">Expected SHA-256:</span>
                    <code className="font-mono text-[11px] break-all text-foreground">
                      {verifyResult.expectedDocumentHash}
                    </code>
                  </div>
                  <div>
                    <span className="text-muted-foreground block text-[11px]">Computed SHA-256:</span>
                    <code className="font-mono text-[11px] break-all text-foreground">
                      {verifyResult.computedDocumentHash}
                    </code>
                  </div>
                  {verifyResult.certificateFingerprint && (
                    <div>
                      <span className="text-muted-foreground block text-[11px]">
                        RSA-SHA256 Certificate Fingerprint:
                      </span>
                      <code className="font-mono text-[11px] break-all text-foreground">
                        {verifyResult.certificateFingerprint}
                      </code>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Embedded Chronological Audit Trail */}
            {verifyTarget && (
              <div className="space-y-2 pt-2 border-t border-border/70">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Chronological Audit Trail ({verifyTarget.auditTrail?.length || 0} events)
                </h3>
                <div className="space-y-1.5 max-h-52 overflow-y-auto">
                  {(verifyTarget.auditTrail || []).map((ev) => (
                    <div
                      key={ev.id}
                      className="rounded-md border border-border/60 bg-muted/20 px-3 py-2 text-xs flex items-start justify-between gap-2"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Badge variant="outline" className="font-mono text-[10px]">
                            {ev.type}
                          </Badge>
                          {(ev.actorName || ev.actorEmail || ev.actorId) && (
                            <span className="font-medium text-foreground">
                              {ev.actorName || ev.actorEmail || ev.actorId}
                            </span>
                          )}
                        </div>
                        {ev.ipAddress && (
                          <div className="text-[11px] text-muted-foreground font-mono">
                            IP: {ev.ipAddress}
                          </div>
                        )}
                      </div>
                      <span className="text-[11px] font-mono text-muted-foreground shrink-0">
                        {new Date(ev.timestamp).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setVerifyTarget(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ===================== MODAL 4: AUDIT TRAIL & SIGNER LEDGER ===================== */}
      <Dialog open={Boolean(auditTarget)} onOpenChange={(o) => !o && setAuditTarget(null)}>
        <DialogContent className="sm:max-w-2xl max-h-[90dvh] overflow-y-auto overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <History className="size-5 text-primary" />
              Audit Trail & Signer Ledger: {auditTarget?.title}
            </DialogTitle>
            <DialogDescription>
              Full participant statuses, cryptographic digests, and tamper-evident audit history.
            </DialogDescription>
          </DialogHeader>

          {auditTarget && (
            <div className="space-y-5">
              {/* Signers Status Table */}
              <div className="space-y-2">
                <h3 id="signer-ledger-heading" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Signers ({auditTarget.signers?.length || 0})
                </h3>
                <div
                  tabIndex={0}
                  role="region"
                  aria-labelledby="signer-ledger-heading"
                  className="overflow-x-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Table className="border-0 rounded-none">
                    <TableHeader>
                      <TableRow className="bg-muted/50">
                        <TableHead className="text-[11px] uppercase p-2.5">Order</TableHead>
                        <TableHead className="text-[11px] uppercase p-2.5">Signer</TableHead>
                        <TableHead className="text-[11px] uppercase p-2.5">Status</TableHead>
                        <TableHead className="text-[11px] uppercase p-2.5">Signature Hash</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(auditTarget.signers || []).map((s) => (
                        <TableRow key={s.id}>
                          <TableCell className="font-mono text-xs p-2.5">#{s.order}</TableCell>
                          <TableCell className="text-xs p-2.5">
                            <div className="font-semibold">{s.name}</div>
                            <div className="text-[11px] text-muted-foreground">
                              {s.email} ({s.role})
                            </div>
                          </TableCell>
                          <TableCell className="p-2.5">
                            <Badge
                              variant={
                                s.status === "signed"
                                  ? "success"
                                  : s.status === "declined"
                                    ? "destructive"
                                    : "warning"
                              }
                            >
                              {s.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="font-mono text-[11px] text-muted-foreground p-2.5">
                            {s.signatureHash ? `${s.signatureHash.slice(0, 14)}...` : "Pending"}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>

              {/* Completion Seal Summary if completed */}
              {auditTarget.completionSeal && (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 space-y-1.5 text-xs">
                  <div className="font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                    <ShieldCheck className="size-4" />
                    RSA-SHA256 Completion Seal ({auditTarget.completionSeal.algorithm})
                  </div>
                  <div className="font-mono text-[11px] text-muted-foreground break-all">
                    Fingerprint: {auditTarget.completionSeal.certificateFingerprint}
                  </div>
                  <div className="font-mono text-[11px] text-muted-foreground break-all">
                    Seal Hash: {auditTarget.completionSeal.sealHash}
                  </div>
                </div>
              )}

              {/* Chronological Events */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Audit Events ({auditTarget.auditTrail?.length || 0})
                </h3>
                <div className="space-y-2">
                  {(auditTarget.auditTrail || []).map((ev) => (
                    <div
                      key={ev.id}
                      className="rounded-lg border border-border/70 bg-muted/20 p-3 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <Badge variant="soft" className="font-mono text-[10px]">
                          {ev.type}
                        </Badge>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {new Date(ev.timestamp).toLocaleString()}
                        </span>
                      </div>
                      <div className="text-foreground">
                        Actor: {ev.actorName || ev.actorEmail || ev.actorId || "System"}
                        {ev.ipAddress ? ` | IP: ${ev.ipAddress}` : ""}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setAuditTarget(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ===================== MODAL 5: VOID ENVELOPE ===================== */}
      <Dialog
        open={Boolean(voidTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setVoidTarget(null);
            setVoidReason("");
          }
        }}
      >
        <DialogContent variant="modal" className="sm:max-w-md overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-rose-600">
              <XCircle className="size-5" />
              Void E-Signature Envelope
            </DialogTitle>
            <DialogDescription>
              Voiding <span className="font-semibold text-foreground">{voidTarget?.title}</span> immediately invalidates all issued signing links. Completed envelopes cannot be voided.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleVoidSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="void-reason">
                Void Reason <span className="text-rose-600" aria-hidden="true">*</span>
              </Label>
              <Textarea
                id="void-reason"
                name="reason"
                rows={3}
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="Explain why this envelope is being voided for the permanent audit trail..."
                required
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                autoFocus
                onClick={() => setVoidTarget(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={voidEnvelopeMutation.isPending}
              >
                {voidEnvelopeMutation.isPending ? "Voiding..." : "Confirm Void"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
