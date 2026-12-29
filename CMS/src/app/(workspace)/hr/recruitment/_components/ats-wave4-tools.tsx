"use client";
import { DatePickerInput } from "@/components/ui/date-picker-input";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { CheckCircle2, FileText, Loader2, Sparkles, Upload, XCircle, Download } from "lucide-react";

export default function AtsWave4ToolsPanel() {
  const qc = useQueryClient();

  // 1. Manpower Requisition state
  const [reqTitle, setReqTitle] = useState("");
  const [reqOpenings, setReqOpenings] = useState("1");
  const [reqCtc, setReqCtc] = useState("1200000");
  const [reqJustification, setReqJustification] = useState("");

  const { data: requisitions = [], isLoading: loadingReqs } = useQuery<any[]>({
    queryKey: ["ats-manpower-requisitions"],
    queryFn: async () => {
      const res: any = await api.get("/hr/recruitment/requisitions");
      return Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
    },
  });

  const createReqMut = useMutation({
    mutationFn: async () =>
      api.post("/hr/recruitment/requisitions", {
        roleTitle: reqTitle.trim(),
        openingsCount: Number(reqOpenings) || 1,
        targetAnnualCtc: Number(reqCtc) || 0,
        justification: reqJustification.trim() || undefined,
      }),
    onSuccess: () => {
      toast.success("Manpower requisition submitted for approval.");
      setReqTitle("");
      setReqJustification("");
      qc.invalidateQueries({ queryKey: ["ats-manpower-requisitions"] });
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Failed to create requisition."),
  });

  const decideReqMut = useMutation({
    mutationFn: async ({ id, decision }: { id: string; decision: "approved" | "rejected" }) =>
      api.patch(`/hr/recruitment/requisitions/${id}/decision`, { decision }),
    onSuccess: () => {
      toast.success("Requisition status updated.");
      qc.invalidateQueries({ queryKey: ["ats-manpower-requisitions"] });
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Failed to update requisition."),
  });

  // 2. Resume Parser state (editable pre-save fields)
  const [parsing, setParsing] = useState(false);
  const [parsedName, setParsedName] = useState("");
  const [parsedEmail, setParsedEmail] = useState("");
  const [parsedPhone, setParsedPhone] = useState("");
  const [parsedSkills, setParsedSkills] = useState("");
  const [parsedExp, setParsedExp] = useState("");
  const [parseError, setParseError] = useState<string | null>(null);

  async function handleParseResume(file: File) {
    setParseError(null);
    if (file.size > 5 * 1024 * 1024) {
      const msg = "Resume exceeds the 5 MB limit.";
      setParseError(msg);
      toast.error(msg);
      return;
    }
    setParsing(true);
    try {
      const fd = new FormData();
      fd.append("resume", file);
      const res: any = await api.upload("/hr/recruitment/parse-resume", fd);
      const p = res?.parsed || {};
      setParsedName(p.suggestedName || "");
      setParsedEmail(p.email || "");
      setParsedPhone(p.phone || "");
      setParsedSkills(Array.isArray(p.skills) ? p.skills.join(", ") : "");
      setParsedExp(p.yearsOfExperience != null ? String(p.yearsOfExperience) : "");
      toast.success("Resume parsed! Review and edit fields below before saving.");
    } catch (err: any) {
      const msg = err?.response?.data?.error || err?.message || "Could not parse resume file.";
      setParseError(msg);
      toast.error(msg);
    } finally {
      setParsing(false);
    }
  }

  // 3. Offer CTC PDF Generator
  const [offerName, setOfferName] = useState("");
  const [offerRole, setOfferRole] = useState("");
  const [offerCtc, setOfferCtc] = useState("1200000");
  const [offerJoiningDate, setOfferJoiningDate] = useState("");
  const [generatingPdf, setGeneratingPdf] = useState(false);

  async function handleGenerateOfferPdf() {
    if (!offerName.trim() || !offerRole.trim() || Number(offerCtc) <= 0) {
      toast.error("Enter candidate name, role, and a valid annual CTC.");
      return;
    }
    setGeneratingPdf(true);
    try {
      const res = await fetch("/api/hr/recruitment/offers/ctc-pdf", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          candidateName: offerName.trim(),
          roleTitle: offerRole.trim(),
          annualCtcInr: Number(offerCtc),
          joiningDate: offerJoiningDate || undefined,
        }),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody?.error || "Failed to generate Offer CTC PDF.");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `offer-ctc-${offerName.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-")}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Offer CTC Breakup PDF generated!");
    } catch (err: any) {
      toast.error(err?.message || "Offer PDF generation failed.");
    } finally {
      setGeneratingPdf(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* 1. Manpower Requisition Approvals */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Manpower Requisitions &amp; Hiring Approvals</CardTitle>
          <CardDescription>
            Submit budgeted headcount requisitions and approve or reject openings before publishing job postings.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="md:col-span-2 space-y-1">
              <Label className="text-xs font-semibold">Role Title *</Label>
              <Input
                value={reqTitle}
                onChange={(e) => setReqTitle(e.target.value)}
                placeholder="e.g. Senior Payroll Specialist"
                className="min-h-11 text-base"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Openings</Label>
              <Input
                type="number"
                min={1}
                value={reqOpenings}
                onChange={(e) => setReqOpenings(e.target.value)}
                className="min-h-11 text-base"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Target Annual CTC (INR)</Label>
              <Input
                type="number"
                min={0}
                value={reqCtc}
                onChange={(e) => setReqCtc(e.target.value)}
                className="min-h-11 text-base"
              />
            </div>
            <div className="md:col-span-3 space-y-1">
              <Label className="text-xs font-semibold">Business Justification</Label>
              <Textarea
                rows={2}
                value={reqJustification}
                onChange={(e) => setReqJustification(e.target.value)}
                placeholder="Reason for opening, team growth, or backfill reference..."
              />
            </div>
            <div className="flex items-end">
              <Button
                type="button"
                className="w-full min-h-11"
                disabled={createReqMut.isPending || !reqTitle.trim()}
                onClick={() => createReqMut.mutate()}
              >
                {createReqMut.isPending && <Loader2 className="size-4 animate-spin mr-1.5" />}
                Submit Requisition
              </Button>
            </div>
          </div>

          <div className="divide-y rounded-lg border">
            {loadingReqs ? (
              <div className="p-4 text-xs text-muted-foreground">Loading requisitions...</div>
            ) : requisitions.length === 0 ? (
              <div className="p-4 text-xs text-muted-foreground">No manpower requisitions submitted yet.</div>
            ) : (
              requisitions.map((r: any) => (
                <div key={r.id} className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs text-muted-foreground">{r.requisitionCode}</span>
                      <span className="font-semibold text-sm">{r.roleTitle}</span>
                      <Badge variant="outline" className="capitalize text-[11px]">
                        {String(r.status || "pending_approval").replace(/_/g, " ")}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {r.openingsCount} opening(s) · Target CTC ₹{Number(r.targetAnnualCtc || 0).toLocaleString("en-IN")}
                    </p>
                  </div>
                  {r.status === "pending_approval" && (
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={decideReqMut.isPending}
                        onClick={() => decideReqMut.mutate({ id: r.id, decision: "approved" })}
                        className="gap-1 text-emerald-700"
                      >
                        <CheckCircle2 className="size-3.5" /> Approve
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={decideReqMut.isPending}
                        onClick={() => decideReqMut.mutate({ id: r.id, decision: "rejected" })}
                        className="gap-1 text-rose-700"
                      >
                        <XCircle className="size-3.5" /> Reject
                      </Button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>

      {/* 2. Advisory Resume Auto-Parser + 3. Offer CTC PDF Generator */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-1.5">
              <Sparkles className="size-4 text-primary" /> Secure Resume Parser (PDF / DOCX)
            </CardTitle>
            <CardDescription>
              Extracts candidate email, phone, experience &amp; skills for editable review before saving (max 5 MB).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <label className="inline-flex items-center gap-2 min-h-11 px-4 rounded-md border border-dashed border-primary/50 bg-primary/5 text-primary text-xs font-semibold cursor-pointer">
              <Upload className="size-4" />
              <span>{parsing ? "Parsing resume..." : "Select PDF / DOCX Resume"}</span>
              <input
                type="file"
                accept=".pdf,.docx,.txt"
                disabled={parsing}
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) void handleParseResume(f);
                }}
              />
            </label>
            {parseError && <p className="text-xs text-destructive">{parseError}</p>}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Candidate Name (Editable)</Label>
                <Input value={parsedName} onChange={(e) => setParsedName(e.target.value)} className="min-h-11 text-base" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Email</Label>
                <Input value={parsedEmail} onChange={(e) => setParsedEmail(e.target.value)} className="min-h-11 text-base" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Phone</Label>
                <Input value={parsedPhone} onChange={(e) => setParsedPhone(e.target.value)} className="min-h-11 text-base" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Experience (Years)</Label>
                <Input value={parsedExp} onChange={(e) => setParsedExp(e.target.value)} className="min-h-11 text-base" />
              </div>
              <div className="sm:col-span-2 space-y-1">
                <Label className="text-xs">Detected Skills</Label>
                <Input value={parsedSkills} onChange={(e) => setParsedSkills(e.target.value)} className="min-h-11 text-base" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-1.5">
              <FileText className="size-4 text-primary" /> Offer CTC Breakup PDF Builder
            </CardTitle>
            <CardDescription>
              Generates an itemized Indian CTC Offer Letter PDF (Basic, HRA, Special Allowance &amp; Employer PF/ESI).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Candidate Name *</Label>
                <Input value={offerName} onChange={(e) => setOfferName(e.target.value)} placeholder="Priya Nair" className="min-h-11 text-base" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Role Title *</Label>
                <Input value={offerRole} onChange={(e) => setOfferRole(e.target.value)} placeholder="Senior Software Engineer" className="min-h-11 text-base" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Annual CTC (INR) *</Label>
                <Input type="number" min={1} value={offerCtc} onChange={(e) => setOfferCtc(e.target.value)} className="min-h-11 text-base" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Joining Date</Label>
                <DatePickerInput value={offerJoiningDate} onChange={(e) => setOfferJoiningDate(e.target.value)} className="min-h-11 text-base" />
              </div>
            </div>
            <Button type="button" className="w-full min-h-11 gap-1.5" disabled={generatingPdf} onClick={() => void handleGenerateOfferPdf()}>
              {generatingPdf ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
              Generate &amp; Download Offer CTC PDF
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
