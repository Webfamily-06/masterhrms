"use client";
import { DatePickerInput } from "@/components/ui/date-picker-input";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Link } from "@/src/lib/router-compat";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";

const CASE_STATUS_META: Record<string, { label: string; variant: "soft" | "info" | "warning" | "success" | "purple" }> = {
  invited: { label: "Invited", variant: "soft" },
  in_progress: { label: "In Progress", variant: "info" },
  kyc_verified: { label: "KYC Verified", variant: "info" },
  bgv_in_progress: { label: "BGV Running", variant: "warning" },
  ready_to_join: { label: "Ready to Join", variant: "purple" },
  converted: { label: "Day-1 Employee Created", variant: "success" },
  dropped: { label: "Dropped", variant: "soft" },
};

const CHECK_LABELS: Record<string, string> = {
  aadhaar_ekyc: "Aadhaar e-KYC (DigiLocker)",
  pan_verify: "PAN Verification (ITD)",
  bank_penny_drop: "Bank Penny-Drop (IMPS)",
  uan_epfo: "EPFO UAN Lookup",
  bgv_employment: "BGV: Prior Employment",
  bgv_education: "BGV: Education",
  bgv_address: "BGV: Digital Address",
  bgv_court_criminal: "BGV: Court & Criminal",
};

function formatDate(d: string | Date | null | undefined) {
  if (!d) return "—";
  const parsed = new Date(d);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export default function HrPreboardingBgvPage() {
  const queryClient = useQueryClient();
  const [selectedCaseId, setSelectedCaseId] = useState<string>("");
  const [createOpen, setCreateOpen] = useState(false);

  // Create form state
  const [offerId, setOfferId] = useState("");
  const [candidateName, setCandidateName] = useState("");
  const [candidateEmail, setCandidateEmail] = useState("");
  const [candidatePhone, setCandidatePhone] = useState("");
  const [designationTitle, setDesignationTitle] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [branchId, setBranchId] = useState("");
  const [employmentType, setEmploymentType] = useState("full_time");
  const [joiningDate, setJoiningDate] = useState(
    new Date(Date.now() + 14 * 86400000).toISOString().split("T")[0]
  );
  const [annualCtc, setAnnualCtc] = useState("900000");

  // KYC quick-run modal state
  const [kycModalOpen, setKycModalOpen] = useState(false);
  const [kycType, setKycType] = useState<"aadhaar_ekyc" | "pan_verify" | "bank_penny_drop" | "uan_epfo">("pan_verify");
  const [kycValue1, setKycValue1] = useState("");
  const [kycValue2, setKycValue2] = useState("");
  const [kycValue3, setKycValue3] = useState("");

  // BGV vendor selector
  const [bgvVendor, setBgvVendor] = useState("sandbox_bgv_v1");

  const { data: listRes, isLoading, error } = useQuery<any>({
    queryKey: ["hr-preboarding-cases"],
    queryFn: async () => {
      const res: any = await api.get("/hr/preboarding/cases");
      return res?.data || res || {};
    },
    retry: false,
  });

  const addonLocked = (error as any)?.status === 403 || (error as any)?.code === "ADDON_REQUIRED";
  const cases: any[] = Array.isArray(listRes?.cases) ? listRes.cases : [];
  const stats = listRes?.stats || { total: 0, inProgress: 0, readyToJoin: 0, converted: 0, bgvClear: 0 };
  const departments: any[] = Array.isArray(listRes?.departments) ? listRes.departments : [];
  const branches: any[] = Array.isArray(listRes?.branches) ? listRes.branches : [];
  const offers: any[] = Array.isArray(listRes?.offers) ? listRes.offers : [];

  const activeCaseId = selectedCaseId || cases[0]?.id || "";

  const { data: detailRes, isLoading: detailLoading } = useQuery<any>({
    queryKey: ["hr-preboarding-detail", activeCaseId],
    enabled: Boolean(activeCaseId) && !addonLocked,
    queryFn: async () => {
      const res: any = await api.get(`/hr/preboarding/cases/${activeCaseId}`);
      return res?.data || res || {};
    },
  });

  const activeCase = detailRes?.caseRecord || null;
  const activeProgress = detailRes?.progress || { progressPct: activeCase?.progressPct || 0, readyToJoin: false, blockers: [] };

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["hr-preboarding-cases"] });
    queryClient.invalidateQueries({ queryKey: ["hr-preboarding-detail"] });
  };

  const createCaseMut = useMutation({
    mutationFn: async () =>
      api.post("/hr/preboarding/cases", {
        offerId: offerId || undefined,
        candidateName,
        candidateEmail,
        candidatePhone,
        designationTitle,
        departmentId: departmentId || undefined,
        branchId: branchId || undefined,
        employmentType,
        joiningDate,
        annualCtc: Number(annualCtc || 0),
      }),
    onSuccess: (res: any) => {
      const data = res?.data || res || {};
      toast.success("Pre-boarding invite created with tokenized Candidate Portal link.");
      setCreateOpen(false);
      setOfferId("");
      setCandidateName("");
      setCandidateEmail("");
      setCandidatePhone("");
      setDesignationTitle("");
      if (data?.caseRecord?.id) setSelectedCaseId(data.caseRecord.id);
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to create pre-boarding invite."),
  });

  const runKycMut = useMutation({
    mutationFn: async () => {
      const payload: Record<string, string> = {};
      if (kycType === "aadhaar_ekyc") payload.aadhaarNumber = kycValue1;
      if (kycType === "pan_verify") payload.panNumber = kycValue1;
      if (kycType === "uan_epfo") payload.uanNumber = kycValue1;
      if (kycType === "bank_penny_drop") {
        payload.bankAccount = kycValue1;
        payload.bankIfsc = kycValue2;
        payload.bankName = kycValue3;
      }
      return api.post(`/hr/preboarding/cases/${activeCase.id}/verify-kyc`, {
        checkType: kycType,
        payload,
      });
    },
    onSuccess: (res: any) => {
      const data = res?.data || res || {};
      if (data?.check?.status === "verified") {
        toast.success(data.check.remarks || "KYC check verified.");
      } else {
        toast.error(data?.check?.remarks || "KYC check failed validation.");
      }
      setKycModalOpen(false);
      setKycValue1("");
      setKycValue2("");
      setKycValue3("");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to execute KYC check."),
  });

  const orderBgvMut = useMutation({
    mutationFn: async () =>
      api.post(`/hr/preboarding/cases/${activeCase.id}/order-bgv`, {
        vendor: bgvVendor,
      }),
    onSuccess: (res: any) => {
      const data = res?.data || res || {};
      toast.success(`BGV Order ${data?.bgvOrder?.orderRef || ""} processed via ${bgvVendor}.`);
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to place BGV order."),
  });

  const reviewDocMut = useMutation({
    mutationFn: async ({ docId, status }: { docId: string; status: "verified" | "rejected" }) =>
      api.post(`/hr/preboarding/cases/${activeCase.id}/documents/${docId}/review`, { status }),
    onSuccess: () => {
      toast.success("Document verification status updated.");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to review document."),
  });

  const convertMut = useMutation({
    mutationFn: async () => api.post(`/hr/preboarding/cases/${activeCase.id}/convert-to-employee`, {}),
    onSuccess: (res: any) => {
      const data = res?.data || res || {};
      toast.success(data.message || "Candidate converted to active Day-1 Employee.");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to convert candidate to Employee."),
  });

  const handleSelectOffer = (id: string) => {
    setOfferId(id);
    const hit = offers.find((o) => o.id === id);
    if (hit) {
      setCandidateName(hit.candidate?.fullName || "");
      setCandidateEmail(hit.candidate?.email || "");
      setCandidatePhone(hit.candidate?.phone || "");
      setDesignationTitle(hit.designation?.name || "");
      setAnnualCtc(String(hit.annualCtc || "900000"));
      if (hit.joiningDate) {
        setJoiningDate(new Date(hit.joiningDate).toISOString().split("T")[0]);
      }
      if (hit.departmentId) setDepartmentId(hit.departmentId);
      if (hit.branchId) setBranchId(hit.branchId);
    }
  };

  const copyPortalUrl = (token: string) => {
    const fullUrl = `${window.location.origin}/portal/preboarding/${token}`;
    navigator.clipboard.writeText(fullUrl);
    toast.success("Candidate Pre-boarding Portal link copied to clipboard.");
  };

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Pre-boarding, Candidate Portal & India KYC / BGV"
        description="Send no-login candidate kits, run Aadhaar/PAN/Bank/UAN & BGV checks, e-sign Labour Code appointment letters, and convert to Day-1 Employees in one click."
        actions={
          !addonLocked && (
            <Button variant="primary" onClick={() => setCreateOpen(true)}>
              <i className="ph ph-user-plus mr-2" />
              New Pre-boarding Invite
            </Button>
          )
        }
      />

      {addonLocked ? (
        <Alert variant="warning">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <i className="ph ph-lock-key text-lg mt-0.5" />
              <div>
                <p className="font-semibold">Pre-boarding &amp; India KYC/BGV Add-on Required</p>
                <p className="text-xs opacity-90">
                  Activate the <code>preboarding-bgv</code> add-on from the App Marketplace to unlock tokenized candidate portals, KYC/BGV adapters, and Day-1 auto-conversion.
                </p>
              </div>
            </div>
            <Link href="/tenant/addon">
              <Button variant="primary" size="sm">
                <i className="ph ph-storefront mr-1.5" />
                Open Marketplace
              </Button>
            </Link>
          </div>
        </Alert>
      ) : (
        <>
          {/* KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Active Pipeline</p>
                  <p className="text-2xl font-bold text-foreground mt-1">{stats.total}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{stats.inProgress} collecting KYC / docs</p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                  <i className="ph ph-identification-card text-xl" />
                </div>
              </CardContent>
            </Card>

            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">BGV Cleared</p>
                  <p className="text-2xl font-bold text-emerald-600 mt-1">{stats.bgvClear}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Employment, Edu, Address, Court</p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                  <i className="ph ph-shield-check text-xl" />
                </div>
              </CardContent>
            </Card>

            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Ready for Day 1</p>
                  <p className="text-2xl font-bold text-foreground mt-1">{stats.readyToJoin}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">KYC + Docs + e-Sign complete</p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-sky-500/10 text-sky-600 flex items-center justify-center">
                  <i className="ph ph-rocket-launch text-xl" />
                </div>
              </CardContent>
            </Card>

            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Converted Employees</p>
                  <p className="text-2xl font-bold text-primary mt-1">{stats.converted}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Auto-provisioned in Core HR</p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center">
                  <i className="ph ph-user-check text-xl" />
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Pipeline List */}
            <Card className="lg:col-span-4 border border-border/80 rounded-xl bg-card shadow-xs">
              <CardHeader className="pb-3">
                <CardTitle className="text-base font-semibold">Incoming Joiners</CardTitle>
                <CardDescription className="text-xs">Select a joiner to review KYC, BGV, and portal progress.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {isLoading ? (
                  <p className="text-xs text-muted-foreground text-center py-6">Loading pipeline...</p>
                ) : cases.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <i className="ph ph-user-plus text-3xl mb-2 opacity-60" />
                    <p className="text-sm font-medium text-foreground">No Pre-boarding Cases Yet</p>
                    <p className="text-xs mt-1">Invite an accepted offer or manual hire to generate their Candidate Portal.</p>
                  </div>
                ) : (
                  cases.map((c) => {
                    const meta = CASE_STATUS_META[c.status] || { label: c.status, variant: "soft" as const };
                    const isSelected = c.id === activeCaseId;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setSelectedCaseId(c.id)}
                        className={`w-full text-left p-3 rounded-lg border transition-colors ${
                          isSelected
                            ? "border-primary bg-primary/5"
                            : "border-border/70 hover:bg-muted/40"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-sm text-foreground truncate">{c.candidateName}</span>
                          <Badge variant={meta.variant}>{meta.label}</Badge>
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5 truncate">
                          {c.designationTitle || "Associate"} • DOJ {formatDate(c.joiningDate)}
                        </p>
                        <div className="mt-2 flex items-center gap-2">
                          <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden">
                            <div
                              className="h-full bg-primary transition-all"
                              style={{ width: `${c.progressPct || 0}%` }}
                            />
                          </div>
                          <span className="text-[11px] font-medium text-muted-foreground">{c.progressPct || 0}%</span>
                        </div>
                      </button>
                    );
                  })
                )}
              </CardContent>
            </Card>

            {/* Right Detail Workbench */}
            <div className="lg:col-span-8 space-y-4">
              {!activeCase ? (
                <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                  <CardContent className="p-10 text-center text-muted-foreground">
                    <i className="ph ph-identification-badge text-3xl mb-2 opacity-60" />
                    <p className="text-sm">Select or create a pre-boarding case to inspect verification status.</p>
                  </CardContent>
                </Card>
              ) : detailLoading ? (
                <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                  <CardContent className="p-10 text-center text-muted-foreground">
                    <i className="ph ph-spinner animate-spin text-2xl mb-2" />
                    <p className="text-sm">Loading candidate dossier...</p>
                  </CardContent>
                </Card>
              ) : (
                <>
                  {/* Candidate Header & Actions */}
                  <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                    <CardHeader className="pb-3">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <CardTitle className="text-lg font-bold">{activeCase.candidateName}</CardTitle>
                            <Badge variant={(CASE_STATUS_META[activeCase.status] || { variant: "soft" as const }).variant}>
                              {(CASE_STATUS_META[activeCase.status] || { label: activeCase.status }).label}
                            </Badge>
                            {activeCase.employmentType === "fixed_term" && (
                              <Badge variant="purple">Fixed-Term (1-Yr Gratuity)</Badge>
                            )}
                          </div>
                          <CardDescription className="text-xs mt-1">
                            {activeCase.candidateEmail} • {activeCase.designationTitle} • DOJ {formatDate(activeCase.joiningDate)} • CTC INR{" "}
                            {Number(activeCase.annualCtc || 0).toLocaleString("en-IN")}
                          </CardDescription>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => copyPortalUrl(activeCase.portalToken)}
                          >
                            <i className="ph ph-copy mr-1.5" />
                            Copy Candidate Link
                          </Button>
                          <a
                            href={`/portal/preboarding/${activeCase.portalToken}`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            <Button size="sm" variant="outline">
                              <i className="ph ph-arrow-square-out mr-1.5" />
                              Open Portal
                            </Button>
                          </a>
                          {activeCase.status !== "converted" && (
                            <Button
                              size="sm"
                              variant="success"
                              disabled={convertMut.isPending}
                              onClick={() => convertMut.mutate()}
                            >
                              <i className="ph ph-user-check mr-1.5" />
                              {convertMut.isPending ? "Converting..." : "Convert to Day-1 Employee"}
                            </Button>
                          )}
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="pt-0 space-y-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-foreground">Day-1 Readiness Score</span>
                        <span className="font-bold text-primary">{activeProgress.progressPct}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-muted overflow-hidden">
                        <div
                          className="h-full bg-primary transition-all"
                          style={{ width: `${activeProgress.progressPct}%` }}
                        />
                      </div>
                      <div className="flex flex-wrap gap-2 text-xs">
                        <Badge variant={activeCase.esignStatus === "sandbox_signed" ? "success" : "warning"}>
                          <i className="ph ph-signature mr-1" />
                          Appointment Letter ({activeCase.appointmentLetterNumber}):{" "}
                          {activeCase.esignStatus === "sandbox_signed" ? "e-Signed" : "Pending e-Sign"}
                        </Badge>
                        <Badge variant={activeCase.bgvStatus === "verified" ? "success" : "soft"}>
                          <i className="ph ph-shield-check mr-1" />
                          BGV: {activeCase.bgvStatus === "verified" ? `Green (${activeCase.bgvOrderRef})` : "Not Ordered"}
                        </Badge>
                      </div>
                      {Array.isArray(activeProgress.blockers) && activeProgress.blockers.length > 0 && activeCase.status !== "converted" && (
                        <div className="text-xs text-amber-700 bg-amber-500/10 border border-amber-500/20 rounded-lg p-2.5 space-y-1">
                          <p className="font-semibold">Remaining Pre-boarding Items:</p>
                          <ul className="list-disc pl-4 space-y-0.5">
                            {activeProgress.blockers.map((b: string, i: number) => (
                              <li key={i}>{b}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  {/* India KYC & BGV Verification Engine */}
                  <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                    <CardHeader className="pb-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <CardTitle className="text-base font-semibold">India e-KYC &amp; BGV Verification</CardTitle>
                          <CardDescription className="text-xs">
                            Provider-agnostic verification adapters (Sandbox DigiLocker/ITD/IMPS/EPFO &amp; BGV vendors).
                          </CardDescription>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Button size="xs" variant="primary" onClick={() => setKycModalOpen(true)}>
                            <i className="ph ph-fingerprint mr-1" />
                            Run KYC Check
                          </Button>
                          <select
                            value={bgvVendor}
                            onChange={(e) => setBgvVendor(e.target.value)}
                            className="rounded-lg border border-border bg-background px-2 py-1 text-xs"
                          >
                            <option value="sandbox_bgv_v1">Sandbox BGV v1</option>
                            <option value="springverify_sandbox">SpringVerify (Sandbox)</option>
                            <option value="idfy_sandbox">IDfy (Sandbox)</option>
                            <option value="authbridge_sandbox">AuthBridge (Sandbox)</option>
                          </select>
                          <Button
                            size="xs"
                            variant="outline"
                            disabled={orderBgvMut.isPending}
                            onClick={() => orderBgvMut.mutate()}
                          >
                            <i className="ph ph-shield-plus mr-1" />
                            {orderBgvMut.isPending ? "Ordering..." : "Order BGV Pack"}
                          </Button>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent>
                      {(!activeCase.checks || activeCase.checks.length === 0) ? (
                        <p className="text-xs text-muted-foreground text-center py-5">
                          No KYC or BGV checks executed yet. Run a check above or let the candidate self-verify in their portal.
                        </p>
                      ) : (
                        <div className="overflow-x-auto border border-border/80 rounded-lg">
                          <table className="w-full text-xs">
                            <thead>
                              <tr className="border-b border-border/80">
                                <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-left">Check</th>
                                <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-left">Summary / Ref</th>
                                <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-left">Provider</th>
                                <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-left">Status</th>
                              </tr>
                            </thead>
                            <tbody>
                              {activeCase.checks.map((chk: any) => (
                                <tr key={chk.id} className="border-b border-border/60 hover:bg-muted/40">
                                  <td className="p-2.5 font-medium text-foreground">
                                    {CHECK_LABELS[chk.checkType] || chk.checkType}
                                  </td>
                                  <td className="p-2.5">
                                    <div className="text-foreground">{chk.inputSummary || "—"}</div>
                                    <div className="text-[11px] text-muted-foreground">{chk.remarks || chk.externalRefId}</div>
                                  </td>
                                  <td className="p-2.5 font-mono text-[11px] text-muted-foreground">{chk.provider}</td>
                                  <td className="p-2.5">
                                    <Badge
                                      variant={
                                        chk.status === "verified"
                                          ? "success"
                                          : chk.status === "failed"
                                          ? "warning"
                                          : "soft"
                                      }
                                    >
                                      {chk.status} {chk.confidenceScore ? `(${chk.confidenceScore}%)` : ""}
                                    </Badge>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  {/* Document Checklist */}
                  <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                    <CardHeader className="pb-3">
                      <CardTitle className="text-base font-semibold">Candidate Document Checklist</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="overflow-x-auto border border-border/80 rounded-lg">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="border-b border-border/80">
                              <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-left">Document</th>
                              <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-left">Uploaded File</th>
                              <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-left">Status</th>
                              <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-right">HR Review</th>
                            </tr>
                          </thead>
                          <tbody>
                            {(activeCase.documents || []).map((doc: any) => (
                              <tr key={doc.id} className="border-b border-border/60 hover:bg-muted/40">
                                <td className="p-2.5">
                                  <span className="font-medium text-foreground">{doc.title}</span>
                                  {doc.isMandatory && <span className="ml-1.5 text-[10px] text-rose-600 font-semibold">Required</span>}
                                </td>
                                <td className="p-2.5 text-muted-foreground">{doc.fileName || "Not uploaded"}</td>
                                <td className="p-2.5">
                                  <Badge
                                    variant={
                                      doc.status === "verified"
                                        ? "success"
                                        : doc.status === "uploaded"
                                        ? "info"
                                        : doc.status === "rejected"
                                        ? "warning"
                                        : "soft"
                                    }
                                    className="capitalize"
                                  >
                                    {doc.status}
                                  </Badge>
                                </td>
                                <td className="p-2.5 text-right space-x-1.5">
                                  {doc.status !== "verified" && (
                                    <Button
                                      size="xs"
                                      variant="outline"
                                      onClick={() => reviewDocMut.mutate({ docId: doc.id, status: "verified" })}
                                    >
                                      Approve
                                    </Button>
                                  )}
                                  {doc.status === "uploaded" && (
                                    <Button
                                      size="xs"
                                      variant="ghost"
                                      onClick={() => reviewDocMut.mutate({ docId: doc.id, status: "rejected" })}
                                    >
                                      Reject
                                    </Button>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </CardContent>
                  </Card>
                </>
              )}
            </div>
          </div>
        </>
      )}

      {/* Create Pre-boarding Invite Modal */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Create Candidate Pre-boarding Invite</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            {offers.length > 0 && (
              <div>
                <label className="text-xs font-medium text-foreground block mb-1">Link Accepted Offer (Optional)</label>
                <select
                  value={offerId}
                  onChange={(e) => handleSelectOffer(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                >
                  <option value="">Manual Hire / Standalone Pre-boarding</option>
                  {offers.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.candidate?.fullName} — {o.designation?.name || "Role"} (INR {Number(o.annualCtc || 0).toLocaleString("en-IN")})
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-foreground block mb-1">Candidate Full Name</label>
                <input
                  value={candidateName}
                  onChange={(e) => setCandidateName(e.target.value)}
                  placeholder="Priya Subramanian"
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-foreground block mb-1">Personal Email</label>
                <input
                  type="email"
                  value={candidateEmail}
                  onChange={(e) => setCandidateEmail(e.target.value)}
                  placeholder="priya@example.com"
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-foreground block mb-1">Phone</label>
                <input
                  value={candidatePhone}
                  onChange={(e) => setCandidatePhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-foreground block mb-1">Designation</label>
                <input
                  value={designationTitle}
                  onChange={(e) => setDesignationTitle(e.target.value)}
                  placeholder="Senior Production Engineer"
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-foreground block mb-1">Department</label>
                <select
                  value={departmentId}
                  onChange={(e) => setDepartmentId(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                >
                  <option value="">Select department...</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-foreground block mb-1">Branch / Plant</label>
                <select
                  value={branchId}
                  onChange={(e) => setBranchId(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                >
                  <option value="">Select branch...</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-medium text-foreground block mb-1">Employment Type</label>
                <select
                  value={employmentType}
                  onChange={(e) => setEmploymentType(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                >
                  <option value="full_time">Full-Time</option>
                  <option value="fixed_term">Fixed-Term (FTE)</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-foreground block mb-1">Joining Date</label>
                <DatePickerInput
                  value={joiningDate}
                  onChange={(e) => setJoiningDate(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-foreground block mb-1">Annual CTC (INR)</label>
                <input
                  type="number"
                  value={annualCtc}
                  onChange={(e) => setAnnualCtc(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={!candidateName || !candidateEmail || createCaseMut.isPending}
              onClick={() => createCaseMut.mutate()}
            >
              {createCaseMut.isPending ? "Creating..." : "Create & Generate Portal Link"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* HR Run India KYC Verification Modal */}
      <Dialog open={kycModalOpen} onOpenChange={setKycModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Run India KYC Verification — {activeCase?.candidateName}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <label className="text-xs font-medium text-foreground block mb-1">Verification Type</label>
              <select
                value={kycType}
                onChange={(e) => setKycType(e.target.value as any)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              >
                <option value="pan_verify">PAN Verification (ITD Sandbox)</option>
                <option value="aadhaar_ekyc">Aadhaar e-KYC (Verhoeff + DigiLocker Sandbox)</option>
                <option value="bank_penny_drop">Bank Account Penny-Drop (IMPS INR 1)</option>
                <option value="uan_epfo">EPFO UAN Verification</option>
              </select>
            </div>
            {kycType === "pan_verify" && (
              <div>
                <label className="text-xs font-medium text-foreground block mb-1">10-Char PAN</label>
                <input
                  value={kycValue1}
                  onChange={(e) => setKycValue1(e.target.value.toUpperCase())}
                  placeholder="ABCDE1234F"
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-mono"
                />
              </div>
            )}
            {kycType === "aadhaar_ekyc" && (
              <div>
                <label className="text-xs font-medium text-foreground block mb-1">12-Digit Aadhaar (Stored Masked Only)</label>
                <input
                  value={kycValue1}
                  onChange={(e) => setKycValue1(e.target.value)}
                  placeholder="2341 2341 2346"
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-mono"
                />
              </div>
            )}
            {kycType === "uan_epfo" && (
              <div>
                <label className="text-xs font-medium text-foreground block mb-1">12-Digit EPFO UAN</label>
                <input
                  value={kycValue1}
                  onChange={(e) => setKycValue1(e.target.value)}
                  placeholder="101234567890"
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-mono"
                />
              </div>
            )}
            {kycType === "bank_penny_drop" && (
              <div className="space-y-2.5">
                <div>
                  <label className="text-xs font-medium text-foreground block mb-1">Bank Account Number</label>
                  <input
                    value={kycValue1}
                    onChange={(e) => setKycValue1(e.target.value)}
                    placeholder="50100123456789"
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-xs font-medium text-foreground block mb-1">IFSC Code</label>
                    <input
                      value={kycValue2}
                      onChange={(e) => setKycValue2(e.target.value.toUpperCase())}
                      placeholder="HDFC0001234"
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-foreground block mb-1">Bank Name</label>
                    <input
                      value={kycValue3}
                      onChange={(e) => setKycValue3(e.target.value)}
                      placeholder="HDFC Bank"
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setKycModalOpen(false)}>Cancel</Button>
            <Button variant="primary" disabled={runKycMut.isPending || !kycValue1} onClick={() => runKycMut.mutate()}>
              {runKycMut.isPending ? "Verifying..." : "Verify Now"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
