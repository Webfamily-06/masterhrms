"use client";
import { DatePickerInput } from "@/components/ui/date-picker-input";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, unwrapArray } from "@/lib/api";
import { toast } from "sonner";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Plus, Eye, Shield, UserCheck, EyeOff, RefreshCw } from "lucide-react";

function formatDate(val?: string | null) {
  if (!val) return "—";
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString();
}

export default function MeComplaintsPage() {
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [detailComplaint, setDetailComplaint] = useState<any | null>(null);
  const [form, setForm] = useState({
    subject: "",
    category: "Workplace Conduct",
    severity: "medium",
    incidentDate: new Date().toISOString().slice(0, 10),
    description: "",
    isAnonymous: false,
  });

  const { data: complaints = [], isLoading, isFetching, refetch } = useQuery<any[]>({
    queryKey: ["me-lifecycle-complaints"],
    queryFn: async () => {
      const res: any = await api.get("/api/me/lifecycle/complaints");
      return unwrapArray<any>(res);
    },
  });

  const fileMutation = useMutation({
    mutationFn: async () =>
      api.post("/api/me/lifecycle/complaints", {
        subject: form.subject.trim(),
        category: form.category,
        severity: form.severity,
        incidentDate: form.incidentDate,
        description: form.description.trim(),
        isAnonymous: form.isAnonymous,
      }),
    onSuccess: () => {
      toast.success("Grievance submitted confidentially to HR");
      setModalOpen(false);
      setForm({
        subject: "",
        category: "Workplace Conduct",
        severity: "medium",
        incidentDate: new Date().toISOString().slice(0, 10),
        description: "",
        isAnonymous: false,
      });
      queryClient.invalidateQueries({ queryKey: ["me-lifecycle-complaints"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to file grievance");
    },
  });

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="My Complaints & Grievances"
        description="Submit workplace concerns confidentially and track HR investigation progress and resolution notes."
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              disabled={isFetching}
              className="h-9 text-xs gap-1.5"
            >
              <RefreshCw className={`size-3.5 ${isFetching ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Button size="sm" onClick={() => setModalOpen(true)} className="h-9 text-xs gap-1.5">
              <Plus className="size-3.5" />
              File Grievance
            </Button>
          </div>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Shield className="size-4 text-primary" />
            My Filed Grievances ({complaints.length})
          </CardTitle>
          <CardDescription className="text-xs">
            Only grievances filed by you are visible here. Identity mode accurately reflects whether you filed as named or anonymous.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              Loading your grievances...
            </div>
          ) : complaints.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              You have not filed any complaints or grievances.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Ticket</TableHead>
                    <TableHead>Subject &amp; Category</TableHead>
                    <TableHead>Filing Mode</TableHead>
                    <TableHead>Severity</TableHead>
                    <TableHead>Incident Date</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Details</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {complaints.map((c: any) => {
                    // M-P1-15: Strictly honor `c.isAnonymous === true` (never mislabel non-anonymous complaints as Anonymous)
                    const isAnon = Boolean(c.isAnonymous);
                    return (
                      <TableRow key={c.id}>
                        <TableCell className="font-mono text-xs font-semibold">
                          {c.ticketCode || c.id?.slice(0, 8)}
                        </TableCell>
                        <TableCell>
                          <div className="font-medium text-sm">{c.subject}</div>
                          <div className="text-xs text-muted-foreground">{c.category}</div>
                        </TableCell>
                        <TableCell>
                          {isAnon ? (
                            <Badge variant="secondary" className="text-xs gap-1">
                              <EyeOff className="size-3" />
                              Anonymous
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-xs gap-1">
                              <UserCheck className="size-3 text-emerald-600" />
                              {c.complainantName || "Named Filing"}
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              ["high", "critical"].includes(String(c.severity || "").toLowerCase())
                                ? "destructive"
                                : "secondary"
                            }
                            className="capitalize text-xs"
                          >
                            {c.severity || "medium"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs tabular-nums">
                          {formatDate(c.incidentDate || c.createdAt)}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="capitalize text-xs">
                            {String(c.status || "submitted").replace(/_/g, " ")}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setDetailComplaint(c)}
                            className="h-8 text-xs gap-1"
                          >
                            <Eye className="size-3.5" />
                            View
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* View Grievance Detail Dialog */}
      <Dialog open={Boolean(detailComplaint)} onOpenChange={(o) => !o && setDetailComplaint(null)}>
        <DialogContent className="sm:max-w-lg rounded-xl">
          <DialogHeader>
            <DialogTitle>{detailComplaint?.subject}</DialogTitle>
            <DialogDescription>
              {detailComplaint?.ticketCode} · {detailComplaint?.category} ·{" "}
              {detailComplaint?.isAnonymous ? "Filed Anonymously" : `Filed by ${detailComplaint?.complainantName || "You"}`}
            </DialogDescription>
          </DialogHeader>
          {detailComplaint && (
            <div className="space-y-3 py-2 text-xs">
              <div className="p-3 rounded-lg bg-muted/40 space-y-1">
                <p className="text-muted-foreground font-semibold">Description</p>
                <p className="text-foreground whitespace-pre-wrap">{detailComplaint.description}</p>
              </div>
              {(detailComplaint.actionTaken || detailComplaint.resolutionNotes) && (
                <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50/50 dark:bg-emerald-950/30 dark:border-emerald-800 space-y-1">
                  <p className="font-semibold text-emerald-700 dark:text-emerald-300">HR Action Taken</p>
                  <p className="text-foreground whitespace-pre-wrap">
                    {detailComplaint.actionTaken || detailComplaint.resolutionNotes}
                  </p>
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setDetailComplaint(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* File New Grievance Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-md rounded-xl">
          <DialogHeader>
            <DialogTitle>File a Grievance / Complaint</DialogTitle>
            <DialogDescription>
              Submit your concern securely to HR for confidential investigation.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Subject *</Label>
              <Input
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
                placeholder="Brief summary of the concern"
                className="h-9 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Category</Label>
                <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                  <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Workplace Conduct">Workplace Conduct</SelectItem>
                    <SelectItem value="Policy Violation">Policy Violation</SelectItem>
                    <SelectItem value="Safety & Facilities">Safety &amp; Facilities</SelectItem>
                    <SelectItem value="Payroll & Benefits">Payroll &amp; Benefits</SelectItem>
                    <SelectItem value="Other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Severity</Label>
                <Select value={form.severity} onValueChange={(v) => setForm({ ...form, severity: v })}>
                  <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="low">Low</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                    <SelectItem value="critical">Critical</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Incident Date</Label>
              <DatePickerInput
                value={form.incidentDate}
                onChange={(e) => setForm({ ...form, incidentDate: e.target.value })}
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Detailed Description *</Label>
              <Textarea
                rows={4}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Describe what occurred, when, and any relevant context..."
                className="text-xs"
              />
            </div>
            <label className="flex items-center gap-2 text-xs cursor-pointer select-none pt-1">
              <input
                type="checkbox"
                checked={form.isAnonymous}
                onChange={(e) => setForm({ ...form, isAnonymous: e.target.checked })}
                className="rounded border-input"
              />
              <span>Submit anonymously (hide my name in HR case lists)</span>
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={!form.subject.trim() || !form.description.trim() || fileMutation.isPending}
              onClick={() => fileMutation.mutate()}
            >
              {fileMutation.isPending ? "Submitting..." : "Submit Grievance"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
