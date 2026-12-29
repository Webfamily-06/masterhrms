"use client";
import { DatePickerInput } from "@/components/ui/date-picker-input";

import { useState, useEffect, use } from "react";
import { BadgeCheck, Loader2, PenLine, Save } from "lucide-react";
import { CompassOtterErrorShell } from "@/components/error-pages/compass-otter-error-shell";
import { AnimatedFileUpload } from "@/components/file-upload";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { toast } from "sonner";
import { sanitizeHtml } from "@/lib/html-sanitizer";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || "/api";

export default function PublicCandidatePreboardingPortalPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = use(params);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [companyName, setCompanyName] = useState("MasterHRMS");
  const [caseRec, setCaseRec] = useState<any>(null);
  const [progress, setProgress] = useState<any>({ progressPct: 0, readyToJoin: false, blockers: [] });
  const [saving, setSaving] = useState(false);

  // Personal form state
  const [dob, setDob] = useState("");
  const [gender, setGender] = useState("Female");
  const [fatherOrSpouseName, setFatherOrSpouseName] = useState("");
  const [presentAddress, setPresentAddress] = useState("");
  const [permanentAddress, setPermanentAddress] = useState("");
  const [emergencyName, setEmergencyName] = useState("");
  const [emergencyPhone, setEmergencyPhone] = useState("");

  // KYC quick-verify inputs
  const [panInput, setPanInput] = useState("");
  const [aadhaarInput, setAadhaarInput] = useState("");
  const [bankAcctInput, setBankAcctInput] = useState("");
  const [bankIfscInput, setBankIfscInput] = useState("");
  const [bankNameInput, setBankNameInput] = useState("");
  const [uanInput, setUanInput] = useState("");

  const fetchPortal = async () => {
    try {
      setLoading(true);
      const res = await fetch(`${API_BASE}/public/preboarding/${encodeURIComponent(token)}`);
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || "Unable to open pre-boarding link.");
        return;
      }
      setCompanyName(json.companyName || "MasterHRMS");
      setCaseRec(json.caseRecord);
      setProgress(json.progress || { progressPct: 0, blockers: [] });

      const pd = json.caseRecord?.personalDetailsJson || {};
      setDob(pd.dateOfBirth || "");
      setGender(pd.gender || "Female");
      setFatherOrSpouseName(pd.fatherOrSpouseName || "");
      setPresentAddress(pd.presentAddress || "");
      setPermanentAddress(pd.permanentAddress || "");
      setEmergencyName(pd.emergencyContactName || "");
      setEmergencyPhone(pd.emergencyContactPhone || "");

      const kyc = json.caseRecord?.kycProfileJson || {};
      if (kyc.pan) setPanInput(kyc.pan);
      if (kyc.bankAccount) setBankAcctInput(kyc.bankAccount);
      if (kyc.bankIfsc) setBankIfscInput(kyc.bankIfsc);
      if (kyc.bankName) setBankNameInput(kyc.bankName);
      if (kyc.uan) setUanInput(kyc.uan);
    } catch (e: any) {
      setErrorMsg(e?.message || "Failed to connect to pre-boarding portal.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPortal();
  }, [token]);

  const savePersonal = async () => {
    setSaving(true);
    try {
      const res = await fetch(`${API_BASE}/public/preboarding/${encodeURIComponent(token)}/personal`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dateOfBirth: dob,
          gender,
          fatherOrSpouseName,
          presentAddress,
          permanentAddress,
          emergencyContactName: emergencyName,
          emergencyContactPhone: emergencyPhone,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Save failed");
      toast.success("Personal details saved.");
      await fetchPortal();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  const runSelfKyc = async (checkType: string, payload: Record<string, string>) => {
    setSaving(true);
    try {
      const res = await fetch(`${API_BASE}/public/preboarding/${encodeURIComponent(token)}/verify-kyc`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ checkType, payload }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Verification failed");
      if (json.check?.status === "verified") {
        toast.success(json.check.remarks || "KYC Verified!");
      } else {
        toast.error(json.check?.remarks || "KYC check failed validation.");
      }
      await fetchPortal();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleUploadDoc = async (docId: string, file: File | null) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      toast.error("File size exceeds 10 MB limit.");
      return;
    }
    setSaving(true);
    try {
      // FIX-036: Send real base64 file bytes instead of fake uploaded:// URL
      const fileDataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Failed to read selected file."));
        reader.readAsDataURL(file);
      });
      const res = await fetch(
        `${API_BASE}/public/preboarding/${encodeURIComponent(token)}/documents/${docId}/upload`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fileName: file.name,
            fileDataUrl,
          }),
        }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Upload failed");
      toast.success(`Uploaded ${file.name}`);
      await fetchPortal();
    } catch (e: any) {
      toast.error(e.message);
      throw e;
    } finally {
      setSaving(false);
    }
  };

  const handleEsign = async () => {
    setSaving(true);
    try {
      const res = await fetch(
        `${API_BASE}/public/preboarding/${encodeURIComponent(token)}/esign-appointment`,
        { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "e-Sign failed");
      toast.success(json.message || "Appointment Letter e-Signed!");
      await fetchPortal();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <main id="main-content" className="min-h-screen bg-muted/30 flex items-center justify-center p-6">
        <div className="text-center text-muted-foreground">
          <Loader2 className="size-8 animate-spin mx-auto mb-2" aria-hidden="true" />
          <p className="text-sm">Loading your candidate pre-boarding kit...</p>
        </div>
      </main>
    );
  }

  if (errorMsg || !caseRec) {
    return (
      <CompassOtterErrorShell
        code="404"
        testId="preboarding-invalid-token"
        brandName={companyName || "MasterHRMS"}
        brandHref="/"
        topActionLabel="Sign in"
        topActionHref="/login"
        headline="Uh-oh! Pre-boarding link unavailable"
        subcopy={errorMsg || "This pre-boarding token is invalid, expired, or has already been completed."}
        primaryLabel="Take me home"
        primaryHref="/"
      />
    );
  }

  return (
    <main id="main-content" className="min-h-screen bg-muted/30 py-8 px-4">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Branded Welcome Header */}
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardContent className="p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-primary">{companyName} • Pre-boarding Portal</p>
                <h1 className="text-xl font-bold tracking-tight text-foreground mt-0.5">
                  Welcome aboard, {caseRec.candidateName}
                </h1>
                <p className="text-xs text-muted-foreground mt-1">
                  Role: <strong>{caseRec.designationTitle}</strong> • Joining Date:{" "}
                  <strong>{new Date(caseRec.joiningDate).toLocaleDateString("en-IN")}</strong>
                  {caseRec.annualCtc ? ` • CTC: INR ${Number(caseRec.annualCtc).toLocaleString("en-IN")}` : ""}
                </p>
              </div>
              <Badge variant={progress.readyToJoin ? "success" : "info"}>
                {progress.progressPct}% Complete
              </Badge>
            </div>
            <div className="h-2 rounded-full bg-muted overflow-hidden">
              <div className="h-full bg-primary transition-all" style={{ width: `${progress.progressPct}%` }} />
            </div>
          </CardContent>
        </Card>

        {/* Step 1: Personal Details */}
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardHeader>
            <CardTitle className="text-base font-semibold">1. Personal &amp; Emergency Contact Details</CardTitle>
            <CardDescription className="text-xs">Used to pre-populate your Day-1 HR profile &amp; statutory registers.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-medium block mb-1">Date of Birth</label>
                <DatePickerInput value={dob} onChange={(e) => setDob(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">Gender</label>
                <select value={gender} onChange={(e) => setGender(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm">
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                  <option value="Non-Binary">Non-Binary</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">Father / Spouse Name</label>
                <input value={fatherOrSpouseName} onChange={(e) => setFatherOrSpouseName(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium block mb-1">Present Address</label>
                <input value={presentAddress} onChange={(e) => setPresentAddress(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">Permanent Address</label>
                <input value={permanentAddress} onChange={(e) => setPermanentAddress(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium block mb-1">Emergency Contact Name</label>
                <input value={emergencyName} onChange={(e) => setEmergencyName(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">Emergency Contact Phone</label>
                <input value={emergencyPhone} onChange={(e) => setEmergencyPhone(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
              </div>
            </div>
            <div className="pt-1">
              <Button size="sm" variant="primary" disabled={saving} onClick={savePersonal}>
                <Save className="size-3.5 mr-1.5" aria-hidden="true" />
                Save Personal Details
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Step 2: Instant India KYC Self-Verification */}
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardHeader>
            <CardTitle className="text-base font-semibold">2. Instant India KYC &amp; Bank Verification</CardTitle>
            <CardDescription className="text-xs">Verify PAN, Aadhaar (masked), Salary Bank Account Penny-Drop, and EPFO UAN.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-3.5 rounded-lg border border-border/80 space-y-2">
                <p className="text-xs font-semibold text-foreground">PAN Card Verification</p>
                <input
                  value={panInput}
                  onChange={(e) => setPanInput(e.target.value.toUpperCase())}
                  placeholder="ABCDE1234F"
                  className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-sm font-mono"
                />
                <Button size="xs" variant="primary" disabled={saving || !panInput} onClick={() => runSelfKyc("pan_verify", { panNumber: panInput })}>
                  Verify PAN
                </Button>
              </div>

              <div className="p-3.5 rounded-lg border border-border/80 space-y-2">
                <p className="text-xs font-semibold text-foreground">Aadhaar e-KYC (Stored Masked)</p>
                <input
                  value={aadhaarInput}
                  onChange={(e) => setAadhaarInput(e.target.value)}
                  placeholder="12-digit Aadhaar"
                  className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-sm font-mono"
                />
                <Button size="xs" variant="primary" disabled={saving || !aadhaarInput} onClick={() => runSelfKyc("aadhaar_ekyc", { aadhaarNumber: aadhaarInput })}>
                  Verify Aadhaar e-KYC
                </Button>
              </div>

              <div className="p-3.5 rounded-lg border border-border/80 space-y-2">
                <p className="text-xs font-semibold text-foreground">Salary Bank Account (IMPS Penny-Drop)</p>
                <input
                  value={bankAcctInput}
                  onChange={(e) => setBankAcctInput(e.target.value)}
                  placeholder="Account Number"
                  className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-sm font-mono"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={bankIfscInput}
                    onChange={(e) => setBankIfscInput(e.target.value.toUpperCase())}
                    placeholder="IFSC (HDFC0001234)"
                    className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-mono"
                  />
                  <input
                    value={bankNameInput}
                    onChange={(e) => setBankNameInput(e.target.value)}
                    placeholder="Bank Name"
                    className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                  />
                </div>
                <Button
                  size="xs"
                  variant="primary"
                  disabled={saving || !bankAcctInput || !bankIfscInput}
                  onClick={() => runSelfKyc("bank_penny_drop", { bankAccount: bankAcctInput, bankIfsc: bankIfscInput, bankName: bankNameInput })}
                >
                  Run Bank Penny-Drop
                </Button>
              </div>

              <div className="p-3.5 rounded-lg border border-border/80 space-y-2">
                <p className="text-xs font-semibold text-foreground">EPFO UAN (Optional for Freshers)</p>
                <input
                  value={uanInput}
                  onChange={(e) => setUanInput(e.target.value)}
                  placeholder="12-digit UAN"
                  className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-sm font-mono"
                />
                <Button size="xs" variant="outline" disabled={saving || !uanInput} onClick={() => runSelfKyc("uan_epfo", { uanNumber: uanInput })}>
                  Verify EPFO UAN
                </Button>
              </div>
            </div>

            {Array.isArray(caseRec.checks) && caseRec.checks.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {caseRec.checks.map((c: any) => (
                  <Badge key={c.id} variant={c.status === "verified" ? "success" : "warning"}>
                    {c.checkType}: {c.status} ({c.inputSummary})
                  </Badge>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Step 3: Documents Upload */}
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardHeader>
            <CardTitle className="text-base font-semibold">3. Upload Required Documents</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {(caseRec.documents || []).map((doc: any) => (
              <div key={doc.id} className="space-y-2.5 p-3.5 rounded-xl border border-border/70 bg-background/40">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium text-foreground">
                      {doc.title}{" "}
                      {doc.isMandatory && <span className="text-[11px] text-rose-600">(Required)</span>}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {doc.fileName ? `Uploaded: ${doc.fileName}` : "Awaiting upload"}
                    </p>
                  </div>
                  <Badge variant={doc.status === "verified" ? "success" : doc.status === "uploaded" ? "info" : "soft"} className="capitalize">
                    {doc.status}
                  </Badge>
                </div>
                <AnimatedFileUpload
                  variant="compact"
                  multiple={false}
                  disabled={saving}
                  title={doc.fileName ? `Replace ${doc.title}` : `Upload ${doc.title}`}
                  subtitle={doc.fileName ? `Uploaded: ${doc.fileName}` : "Drop PDF or image document here"}
                  hintTitle={doc.fileName ? "Drop file to replace" : "Drag & drop document here"}
                  badgeLabel={doc.isMandatory ? "Required" : "Optional"}
                  buttonLabel={doc.fileName ? "Replace File" : "Upload File"}
                  showPill
                  currentFileName={doc.fileName || null}
                  onUploadFile={async (file) => {
                    await handleUploadDoc(doc.id, file);
                  }}
                  inputId={`preboarding-doc-${doc.id}`}
                />
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Step 4: Statutory Appointment Letter & Sandbox e-Sign */}
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardHeader>
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <CardTitle className="text-base font-semibold">
                  4. Mandatory Appointment Letter ({caseRec.appointmentLetterNumber})
                </CardTitle>
                <CardDescription className="text-xs">
                  Compliant with India Four Labour Codes. Review and complete Sandbox e-Sign below.
                </CardDescription>
              </div>
              <Badge variant={caseRec.esignStatus === "sandbox_signed" ? "success" : "warning"}>
                {caseRec.esignStatus === "sandbox_signed" ? "e-Signed" : "Awaiting e-Sign"}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div
              className="rounded-lg border border-border bg-background p-5 text-sm"
              dangerouslySetInnerHTML={{ __html: sanitizeHtml(caseRec.appointmentLetterHtml || "") }}
            />
            {caseRec.esignStatus === "sandbox_signed" ? (
              <Alert variant="success">
                <div className="flex items-center gap-2 text-xs">
                  <BadgeCheck className="size-4 shrink-0" aria-hidden="true" />
                  <span>
                    Appointment letter signed on {new Date(caseRec.esignSignedAt).toLocaleString("en-IN")} via Sandbox e-Sign adapter.
                  </span>
                </div>
              </Alert>
            ) : (
              <Button variant="primary" disabled={saving} onClick={handleEsign}>
                <PenLine className="size-4 mr-2" aria-hidden="true" />
                Accept &amp; e-Sign Appointment Letter (Sandbox)
              </Button>
            )}
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
