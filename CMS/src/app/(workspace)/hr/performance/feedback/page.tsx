"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Link } from "@/src/lib/router-compat";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { toast } from "sonner";

export default function HrContinuousFeedbackPage() {
  const queryClient = useQueryClient();
  const [toEmployeeId, setToEmployeeId] = useState("");
  const [type, setType] = useState("praise");
  const [visibility, setVisibility] = useState("public");
  const [message, setMessage] = useState("");

  const { data: fbRes, isLoading, error } = useQuery<any>({
    queryKey: ["hr-continuous-feedback"],
    queryFn: async () => {
      const res: any = await api.get("/hr/appraisals/continuous-feedback");
      return res?.data || res || {};
    },
    retry: false,
  });

  const { data: empRes } = useQuery<any>({
    queryKey: ["hr-employees-feedback-select"],
    queryFn: async () => {
      const res: any = await api.get("/employees?limit=100");
      return Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
    },
  });

  const sendMutation = useMutation({
    mutationFn: async () => api.post("/hr/appraisals/continuous-feedback", { toEmployeeId, type, visibility, message }),
    onSuccess: () => {
      toast.success("Feedback recorded");
      setMessage("");
      setToEmployeeId("");
      queryClient.invalidateQueries({ queryKey: ["hr-continuous-feedback"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to send feedback"),
  });

  const addonLocked = (error as any)?.status === 403 || (error as any)?.code === "ADDON_REQUIRED";
  const feedback: any[] = Array.isArray(fbRes?.feedback) ? fbRes.feedback : [];
  const employees: any[] = Array.isArray(empRes) ? empRes : [];

  if (addonLocked) {
    return (
      <div className="p-4 lg:p-6 space-y-6 max-w-7xl mx-auto">
        <PageHeader title="Continuous Feedback & 1:1 Notes" description="Ongoing coaching, praise, and structured 1:1 notes." />
        <Alert variant="warning" className="flex items-center justify-between gap-4">
          <div className="text-xs">Requires active <strong>Enterprise Appraisal Cycle Engine (`appraisal-cycles`)</strong> add-on.</div>
          <Link to="/tenant/addon"><Button size="sm" variant="primary">App Marketplace</Button></Link>
        </Alert>
      </div>
    );
  }

  return (
    <div className="p-4 lg:p-6 space-y-6 max-w-7xl mx-auto">
      <PageHeader
        title="Continuous Feedback & 1:1 Coaching Notes"
        description="Capture real-time praise, constructive coaching, and 1:1 check-in summaries that inform appraisal cycles."
        actions={
          <Link to="/hr/performance/appraisals">
            <Button variant="outline" size="sm" className="gap-1.5">
              <i className="ph ph-target text-base" />
              <span>Appraisal Cycles</span>
            </Button>
          </Link>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-4 border border-border/80 rounded-xl bg-card shadow-xs">
          <CardHeader><CardTitle className="text-base font-semibold">Record Feedback / 1:1 Note</CardTitle></CardHeader>
          <CardContent>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMutation.mutate();
              }}
              className="space-y-3"
            >
              <div>
                <label className="text-xs font-semibold block mb-1">Employee</label>
                <select required value={toEmployeeId} onChange={(e) => setToEmployeeId(e.target.value)} className="w-full h-9 rounded-lg border border-input bg-background px-3 text-sm">
                  <option value="">Select employee...</option>
                  {employees.map((e: any) => (
                    <option key={e.id} value={e.id}>{e.firstName} {e.lastName} ({e.employeeCode})</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs font-semibold block mb-1">Category</label>
                  <select value={type} onChange={(e) => setType(e.target.value)} className="w-full h-9 rounded-lg border border-input bg-background px-3 text-sm">
                    <option value="praise">Praise</option>
                    <option value="coaching">Coaching</option>
                    <option value="constructive">Constructive</option>
                    <option value="one_on_one">1:1 Note</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1">Visibility</label>
                  <select value={visibility} onChange={(e) => setVisibility(e.target.value)} className="w-full h-9 rounded-lg border border-input bg-background px-3 text-sm">
                    <option value="public">Public</option>
                    <option value="private_both">Private (Both)</option>
                    <option value="private_manager">Manager Only</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Message</label>
                <textarea required rows={4} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Specific impact, milestone, or coaching action..." className="w-full rounded-lg border border-input bg-background p-2.5 text-sm" />
              </div>
              <Button type="submit" variant="primary" className="w-full" disabled={sendMutation.isPending}>
                {sendMutation.isPending ? "Saving..." : "Post Feedback"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-8 border border-border/80 rounded-xl bg-card shadow-xs">
          <CardHeader><CardTitle className="text-base font-semibold">Recent Feedback Stream ({feedback.length})</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {isLoading ? (
              <p className="text-sm text-muted-foreground py-6 text-center">Loading feedback stream...</p>
            ) : feedback.length === 0 ? (
              <p className="text-sm text-muted-foreground py-6 text-center">No continuous feedback notes recorded yet.</p>
            ) : (
              feedback.map((item) => (
                <div key={item.id} className="rounded-lg border border-border/80 p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="text-xs font-semibold text-foreground">
                      {item.fromEmployee?.firstName} {item.fromEmployee?.lastName}
                      <span className="text-muted-foreground font-normal"> → </span>
                      {item.toEmployee?.firstName} {item.toEmployee?.lastName}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Badge variant={item.type === "praise" ? "success" : "info"} className="capitalize">
                        {String(item.type).replace(/_/g, " ")}
                      </Badge>
                      <span className="text-[11px] text-muted-foreground">
                        {new Date(item.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                  <p className="text-sm text-foreground">{item.message}</p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
