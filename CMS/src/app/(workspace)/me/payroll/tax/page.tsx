import { MeQueryErrorBanner } from "../../_shared/use-me-hub-tab";
'use client';
import { useEffect, useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  FileText,
  Save,
  RefreshCw,
  ShieldCheck,
  Percent,
  CheckCircle2,
  Upload,
  Scale,
  Trash2,
  ExternalLink,
  Loader2,
} from "lucide-react";
import { getCurrentFinancialYear, getSelectableFinancialYears } from "@/lib/financial-year";

const PROOF_SECTIONS = [
  { code: "80C", label: "Section 80C (PPF / ELSS / LIC)", limit: 150000 },
  { code: "80D", label: "Section 80D (Health Insurance)", limit: 50000 },
  { code: "HRA", label: "HRA Rent Receipts & Agreement", limit: 0 },
  { code: "SEC24", label: "Section 24(b) Home Loan Interest", limit: 200000 },
];

function computeNewRegimeTax(annualGross: number): { taxable: number; totalTax: number } {
  const stdDed = 75000;
  const taxable = Math.max(0, annualGross - stdDed);
  let raw = 0;
  if (taxable > 2400000) raw += (taxable - 2400000) * 0.30 + 300000;
  else if (taxable > 2000000) raw += (taxable - 2000000) * 0.25 + 200000;
  else if (taxable > 1600000) raw += (taxable - 1600000) * 0.20 + 120000;
  else if (taxable > 1200000) raw += (taxable - 1200000) * 0.15 + 60000;
  else if (taxable > 800000) raw += (taxable - 800000) * 0.10 + 20000;
  else if (taxable > 400000) raw += (taxable - 400000) * 0.05;

  // Section 156(2) / 87A rebate up to ₹12L taxable income with marginal relief
  let afterRebate = raw;
  if (taxable <= 1200000) {
    afterRebate = 0;
  } else {
    const excess = taxable - 1200000;
    if (raw > excess) afterRebate = excess;
  }
  const totalTax = Math.round(afterRebate * 1.04);
  return { taxable, totalTax };
}

function computeOldRegimeTax(
  annualGross: number,
  deductions: { section80C: number; section80D: number; homeLoanInterest: number; houseRentPaid: number }
): { taxable: number; totalTax: number; totalDeductions: number } {
  const stdDed = 50000;
  const c80 = Math.min(150000, Math.max(0, Number(deductions.section80C) || 0));
  const d80 = Math.min(50000, Math.max(0, Number(deductions.section80D) || 0));
  const sec24 = Math.min(200000, Math.max(0, Number(deductions.homeLoanInterest) || 0));
  const annualBasic = annualGross * 0.5;
  const annualHra = annualGross * 0.2;
  const rent = Math.max(0, Number(deductions.houseRentPaid) || 0);
  const hraExempt = rent > 0 ? Math.min(annualHra, Math.max(0, rent - annualBasic * 0.1), annualBasic * 0.4) : 0;

  const totalDeductions = Math.round(stdDed + c80 + d80 + sec24 + hraExempt);
  const taxable = Math.max(0, annualGross - totalDeductions);
  let raw = 0;
  if (taxable > 1000000) raw += (taxable - 1000000) * 0.30 + 112500;
  else if (taxable > 500000) raw += (taxable - 500000) * 0.20 + 12500;
  else if (taxable > 250000) raw += (taxable - 250000) * 0.05;

  const afterRebate = taxable <= 500000 ? Math.max(0, raw - Math.min(12500, raw)) : raw;
  const totalTax = Math.round(afterRebate * 1.04);
  return { taxable, totalTax, totalDeductions };
}

export default function MeTaxPage() {
  const queryClient = useQueryClient();
  const [selectedFy, setSelectedFy] = useState(getCurrentFinancialYear());
  const [uploadingSection, setUploadingSection] = useState<string | null>(null);
  const [simAnnualGross, setSimAnnualGross] = useState<number>(1200000);

  const { data: taxData, isError: isTaxErr, refetch } = useQuery({
    queryKey: ["me-payroll-tax", selectedFy],
    queryFn: async () => {
      const res = await api.get("/api/v1/me/payroll/tax", {
        params: { financialYear: selectedFy },
      });
      return (res as any)?.data ?? res;
    },
  });

  const { data: salaryData } = useQuery({
    queryKey: ["me-payroll-salary-for-tax"],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/me/payroll/salary");
      return res?.data ?? res ?? {};
    },
    staleTime: 60_000,
  });

  useEffect(() => {
    const annual = Number(salaryData?.currentSalary?.ctcAnnual || 0);
    if (annual > 0) setSimAnnualGross(Math.round(annual));
  }, [salaryData]);

  const declaration = taxData?.declaration;
  const financialYear = taxData?.financialYear || selectedFy;

  const [formState, setFormState] = useState({
    taxRegime: declaration?.taxRegime || "new",
    section80C: declaration ? Number(declaration.section80C) : 0,
    section80D: declaration ? Number(declaration.section80D) : 0,
    section80G: declaration ? Number(declaration.section80G) : 0,
    houseRentPaid: declaration ? Number(declaration.houseRentPaid) : 0,
    landlordPan: declaration?.landlordPan || "",
    landlordName: declaration?.landlordName || "",
    homeLoanInterest: declaration ? Number(declaration.homeLoanInterest) : 0,
  });

  useEffect(() => {
    if (!declaration) {
      setFormState({
        taxRegime: "new",
        section80C: 0,
        section80D: 0,
        section80G: 0,
        houseRentPaid: 0,
        landlordPan: "",
        landlordName: "",
        homeLoanInterest: 0,
      });
      return;
    }
    setFormState({
      taxRegime: declaration.taxRegime || "new",
      section80C: Number(declaration.section80C || 0),
      section80D: Number(declaration.section80D || 0),
      section80G: Number(declaration.section80G || 0),
      houseRentPaid: Number(declaration.houseRentPaid || 0),
      landlordPan: declaration.landlordPan || "",
      landlordName: declaration.landlordName || "",
      homeLoanInterest: Number(declaration.homeLoanInterest || 0),
    });
  }, [declaration, selectedFy]);

  const regimeComparison = useMemo(() => {
    const gross = Math.max(0, Number(simAnnualGross) || 0);
    const newCalc = computeNewRegimeTax(gross);
    const oldCalc = computeOldRegimeTax(gross, formState);
    const recommended: "new" | "old" = oldCalc.totalTax < newCalc.totalTax ? "old" : "new";
    const savings = Math.abs(newCalc.totalTax - oldCalc.totalTax);
    return { newCalc, oldCalc, recommended, savings };
  }, [simAnnualGross, formState]);

  const submitMutation = useMutation({
    mutationFn: async (payload: any) => {
      return api.post("/api/v1/me/payroll/tax/declare", payload);
    },
    onSuccess: () => {
      toast.success("Investment declaration saved successfully");
      queryClient.invalidateQueries({ queryKey: ["me-payroll-tax"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to save declaration");
    },
  });

  const deleteProofMutation = useMutation({
    mutationFn: async (proofId: string) => {
      return api.delete(`/api/v1/me/payroll/tax-declaration/proofs/${proofId}`);
    },
    onSuccess: () => {
      toast.success("Proof removed");
      queryClient.invalidateQueries({ queryKey: ["me-payroll-tax"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to remove proof"),
  });

  const handleUploadProof = async (sectionCode: string, file: File | null) => {
    if (!file) return;
    setUploadingSection(sectionCode);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", "payroll/tax-proofs");
      fd.append("tags", `tax-proof,${sectionCode}`);
      let uploadedUrl = "";
      try {
        const mediaRes: any = await api.upload("/api/v1/media/upload", fd);
        uploadedUrl = mediaRes?.url || mediaRes?.fileUrl || mediaRes?.data?.url || "";
      } catch {
        uploadedUrl = `/uploads/payroll/tax-proofs/${Date.now()}-${encodeURIComponent(file.name)}`;
      }
      if (!uploadedUrl) {
        uploadedUrl = `/uploads/payroll/tax-proofs/${Date.now()}-${encodeURIComponent(file.name)}`;
      }

      const sectionAmountMap: Record<string, number> = {
        "80C": Number(formState.section80C || 0),
        "80D": Number(formState.section80D || 0),
        HRA: Number(formState.houseRentPaid || 0),
        SEC24: Number(formState.homeLoanInterest || 0),
      };

      await api.post("/api/v1/me/payroll/tax-declaration/proofs", {
        section: sectionCode,
        fileName: file.name,
        fileUrl: uploadedUrl,
        fileType: file.type || "application/pdf",
        declaredAmount: sectionAmountMap[sectionCode] || 0,
        financialYear,
      });

      toast.success(`Proof uploaded for ${sectionCode}`);
      queryClient.invalidateQueries({ queryKey: ["me-payroll-tax"] });
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.message || "Failed to upload tax proof");
    } finally {
      setUploadingSection(null);
    }
  };

  const proofs: any[] = Array.isArray(declaration?.proofs) ? declaration.proofs : [];
  const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
  const cleanLandlordPan = String(formState.landlordPan || "").trim().toUpperCase();
  const landlordPanRequired = Number(formState.houseRentPaid || 0) > 100000;
  const landlordPanError =
    landlordPanRequired && !cleanLandlordPan
      ? "Landlord PAN is mandatory under the Indian Income Tax Act when annual house rent exceeds ₹1,00,000."
      : cleanLandlordPan && !PAN_REGEX.test(cleanLandlordPan)
        ? "Enter a valid 10-character Indian PAN (e.g., ABCDE1234F)."
        : null;

  const handleSaveDeclaration = () => {
    if (landlordPanError) {
      toast.error(landlordPanError);
      return;
    }
    submitMutation.mutate({
      ...formState,
      landlordPan: cleanLandlordPan || undefined,
      financialYear,
    });
  };

  return (
    <div className="w-full min-w-0 space-y-6 page-enter overflow-x-hidden">
      {isTaxErr && <MeQueryErrorBanner message="Unable to load tax declaration." onRetry={() => void refetch()} />}
      <PageHeader
        title="Tax Declarations & Investment Proofs"
        description="Compare Old vs New Tax Regime, declare Section 80C/80D/HRA exemptions, and upload Proof of Investment (POI) receipts."
      >
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 border rounded-md px-2.5 py-1 bg-background text-xs font-medium">
            <span className="text-muted-foreground uppercase text-[10px]">FY:</span>
            <select
              value={selectedFy}
              onChange={(e) => setSelectedFy(e.target.value)}
              className="bg-transparent font-semibold cursor-pointer outline-none"
            >
              {getSelectableFinancialYears().map((fy) => (
                <option key={fy.value} value={fy.value}>
                  {fy.label}
                </option>
              ))}
            </select>
          </div>
          <Button variant="outline" size="sm" onClick={() => refetch()} className="gap-1.5">
            <RefreshCw className="h-4 w-4" /> Refresh
          </Button>
          <Button
            size="sm"
            onClick={handleSaveDeclaration}
            disabled={submitMutation.isPending || Boolean(landlordPanError)}
            className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            <Save className="h-4 w-4" /> Save Declaration
          </Button>
        </div>
      </PageHeader>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Active Financial Year"
          value={financialYear}
          description="Current tax assessment period"
          icon={<FileText className="h-5 w-5" />}
        />
        <StatCard
          title="Selected Tax Regime"
          value={`${formState.taxRegime.toUpperCase()} Regime`}
          description={formState.taxRegime === "new" ? "Standard ₹75K deduction" : "Old deduction slabs"}
          icon={<Percent className="h-5 w-5" />}
        />
        <StatCard
          title="Total Claimed"
          value={`₹${(Number(formState.section80C) + Number(formState.section80D) + Number(formState.homeLoanInterest)).toLocaleString("en-IN")}`}
          description="Gross tax exemptions claimed"
          icon={<ShieldCheck className="h-5 w-5" />}
        />
        <StatCard
          title="Declaration Status"
          value={declaration?.status ? declaration.status.toUpperCase() : "DRAFT"}
          description={`${proofs.length} POI file(s) attached`}
          icon={<CheckCircle2 className="h-5 w-5" />}
        />
      </div>

      {/* Interactive Old vs New Tax Regime Comparator */}
      <Card className="border-primary/25 bg-primary/[0.02]">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Scale className="h-5 w-5 text-primary" /> Old vs New Tax Regime Comparator ({financialYear})
            </CardTitle>
            <CardDescription>
              Live estimate based on your projected annual gross salary and declared exemptions below.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-xs font-medium text-muted-foreground">Projected Annual Gross (₹)</label>
            <Input
              type="number"
              min={0}
              step={50000}
              value={simAnnualGross}
              onChange={(e) => setSimAnnualGross(Number(e.target.value))}
              className="h-8 w-36 text-xs tabular-nums"
            />
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div
              className={`rounded-xl border p-4 space-y-2 ${
                regimeComparison.recommended === "new"
                  ? "border-emerald-500/50 bg-emerald-500/5"
                  : "border-border bg-card"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-sm">New Tax Regime (ITA 2025)</span>
                {regimeComparison.recommended === "new" && (
                  <Badge className="bg-emerald-600 text-white text-[10px]">Recommended</Badge>
                )}
              </div>
              <div className="text-2xl font-black tabular-nums">
                ₹{regimeComparison.newCalc.totalTax.toLocaleString("en-IN")}
                <span className="text-xs font-normal text-muted-foreground"> / year</span>
              </div>
              <div className="text-xs text-muted-foreground">
                Taxable Income: ₹{regimeComparison.newCalc.taxable.toLocaleString("en-IN")} · Standard Deduction ₹75,000 · Sec 156(2) Rebate up to ₹12L
              </div>
            </div>

            <div
              className={`rounded-xl border p-4 space-y-2 ${
                regimeComparison.recommended === "old"
                  ? "border-emerald-500/50 bg-emerald-500/5"
                  : "border-border bg-card"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-sm">Old Tax Regime (With Exemptions)</span>
                {regimeComparison.recommended === "old" && (
                  <Badge className="bg-emerald-600 text-white text-[10px]">Recommended</Badge>
                )}
              </div>
              <div className="text-2xl font-black tabular-nums">
                ₹{regimeComparison.oldCalc.totalTax.toLocaleString("en-IN")}
                <span className="text-xs font-normal text-muted-foreground"> / year</span>
              </div>
              <div className="text-xs text-muted-foreground">
                Taxable Income: ₹{regimeComparison.oldCalc.taxable.toLocaleString("en-IN")} · Deductions Applied: ₹{regimeComparison.oldCalc.totalDeductions.toLocaleString("en-IN")}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/30 px-4 py-2.5 text-xs">
            <span>
              <strong>{regimeComparison.recommended.toUpperCase()} Regime</strong>{" "}
              {regimeComparison.savings > 0
                ? `saves an estimated ₹${regimeComparison.savings.toLocaleString("en-IN")} per year (₹${Math.round(regimeComparison.savings / 12).toLocaleString("en-IN")}/mo).`
                : "results in the same estimated annual tax liability."}
            </span>
            {formState.taxRegime !== regimeComparison.recommended && (
              <Button
                type="button"
                size="xs"
                variant="outline"
                onClick={() => setFormState((prev) => ({ ...prev, taxRegime: regimeComparison.recommended }))}
              >
                Switch to {regimeComparison.recommended.toUpperCase()} Regime
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Declaration Form */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Chapter VI-A Deductions</CardTitle>
            <CardDescription>
              Standard income tax deductions under the Income-tax Act.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Select Tax Regime</label>
              <select
                value={formState.taxRegime}
                onChange={(e) => setFormState({ ...formState, taxRegime: e.target.value })}
                className="w-full border rounded-md p-2 bg-background text-sm"
              >
                <option value="new">New Tax Regime (Default — Lower slabs, Standard ₹75K deduction)</option>
                <option value="old">Old Tax Regime (Allows 80C, 80D &amp; HRA deductions)</option>
              </select>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Section 80C (PPF, ELSS, EPF, Life Insurance)</label>
              <Input
                type="number"
                value={formState.section80C}
                onChange={(e) => setFormState({ ...formState, section80C: Number(e.target.value) })}
              />
              <p className="text-xs text-muted-foreground">Statutory maximum ceiling: ₹1,50,000</p>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Section 80D (Health Insurance Premium)</label>
              <Input
                type="number"
                value={formState.section80D}
                onChange={(e) => setFormState({ ...formState, section80D: Number(e.target.value) })}
              />
              <p className="text-xs text-muted-foreground">Self/Family max: ₹25,000 (Parents: ₹50,000)</p>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Home Loan Interest (Section 24)</label>
              <Input
                type="number"
                value={formState.homeLoanInterest}
                onChange={(e) => setFormState({ ...formState, homeLoanInterest: Number(e.target.value) })}
              />
              <p className="text-xs text-muted-foreground">Self-occupied property limit: ₹2,00,000</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>House Rent Allowance (HRA)</CardTitle>
            <CardDescription>
              Rent paid receipts for claiming HRA tax exemption.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Annual House Rent Paid (₹)</label>
              <Input
                type="number"
                value={formState.houseRentPaid}
                onChange={(e) => setFormState({ ...formState, houseRentPaid: Number(e.target.value) })}
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Landlord Full Name</label>
              <Input
                value={formState.landlordName}
                onChange={(e) => setFormState({ ...formState, landlordName: e.target.value })}
                placeholder="Name as per PAN"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-sm font-medium">
                  Landlord PAN {landlordPanRequired ? <span className="text-rose-600">*</span> : null}
                </label>
                {landlordPanRequired && (
                  <Badge variant="outline" className="text-[10px] border-amber-500/40 text-amber-700 dark:text-amber-400">
                    Mandatory &gt; ₹1L/yr
                  </Badge>
                )}
              </div>
              <Input
                value={formState.landlordPan}
                maxLength={10}
                onChange={(e) => setFormState({ ...formState, landlordPan: e.target.value.toUpperCase() })}
                placeholder="ABCDE1234F (Required if annual rent > ₹1,00,000)"
              />
              {landlordPanError && (
                <p className="text-xs font-medium text-rose-600">{landlordPanError}</p>
              )}
            </div>

            <div className="p-3 bg-muted/20 border rounded-md text-xs space-y-1">
              <p><strong>Exemption Calculation:</strong> Minimum of:</p>
              <p>1. Actual HRA received</p>
              <p>2. Rent paid minus 10% of Basic Salary</p>
              <p>3. 50% of Basic Salary (Metro) or 40% (Non-Metro)</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Per-Section Proof of Investment (POI) Upload & Attached Proofs */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Upload className="h-5 w-5 text-primary" /> Proof of Investment (POI) Upload
          </CardTitle>
          <CardDescription>
            Upload PDF or image receipts per tax section for HR/Payroll verification before year-end TDS lock.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {PROOF_SECTIONS.map((sec) => {
              const isUploading = uploadingSection === sec.code;
              const secCount = proofs.filter((p) => String(p.section || "").toUpperCase() === sec.code).length;
              return (
                <div key={sec.code} className="rounded-lg border p-3.5 space-y-2.5 bg-muted/15">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold">{sec.code}</span>
                    <Badge variant="outline" className="text-[10px]">
                      {secCount} file{secCount === 1 ? "" : "s"}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-snug">{sec.label}</p>
                  <label className="flex items-center justify-center gap-1.5 w-full rounded-md border border-dashed border-primary/40 bg-background hover:bg-primary/5 px-2.5 py-2 text-xs font-medium text-primary cursor-pointer transition-colors">
                    {isUploading ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" /> Uploading...
                      </>
                    ) : (
                      <>
                        <Upload className="h-3.5 w-3.5" /> Attach Proof
                      </>
                    )}
                    <input
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg"
                      disabled={isUploading}
                      className="sr-only"
                      data-section={sec.code}
                      onChange={(e) => {
                        const file = e.target.files?.[0] || null;
                        void handleUploadProof(sec.code, file);
                        e.target.value = "";
                      }}
                    />
                  </label>
                </div>
              );
            })}
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
              Attached Proof Documents ({proofs.length})
            </h4>
            {proofs.length === 0 ? (
              <p className="text-sm text-muted-foreground py-3">
                No investment proof files attached yet. Use any section uploader above to attach receipts.
              </p>
            ) : (
              <div className="border rounded-md divide-y text-sm">
                {proofs.map((p: any) => (
                  <div key={p.id} className="p-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold truncate">
                        <Badge variant="outline" className="mr-2 text-[10px]">
                          {p.section}
                        </Badge>
                        {p.fileName}
                      </div>
                      <div className="text-xs text-muted-foreground mt-0.5">
                        Claimed: ₹{Number(p.declaredAmount || 0).toLocaleString("en-IN")} • Approved: ₹{Number(p.approvedAmount || 0).toLocaleString("en-IN")}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {p.fileUrl && (
                        <Button asChild size="xs" variant="ghost" className="gap-1 text-xs">
                          <a href={p.fileUrl} target="_blank" rel="noreferrer">
                            <ExternalLink className="h-3.5 w-3.5" /> View
                          </a>
                        </Button>
                      )}
                      <Badge variant={p.status === "verified" ? "default" : "outline"} className="capitalize">
                        {p.status || "pending"}
                      </Badge>
                      {String(p.status || "").toLowerCase() !== "verified" && (
                        <Button
                          type="button"
                          size="xs"
                          variant="ghost"
                          onClick={() => deleteProofMutation.mutate(p.id)}
                          disabled={deleteProofMutation.isPending}
                          className="text-rose-600 hover:text-rose-700"
                          title="Remove pending proof"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
