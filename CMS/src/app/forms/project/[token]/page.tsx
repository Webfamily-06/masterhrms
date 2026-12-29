"use client";
import { DatePickerInput } from "@/components/ui/date-picker-input";

import React, { useState } from "react";
import { useParams } from "next/navigation";
import { useQuery, useMutation } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { CompassOtterErrorShell } from "@/components/error-pages/compass-otter-error-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, Loader2 } from "lucide-react";

export default function PublicProjectIntakeFormPage() {
  const params = useParams();
  const token = String(params?.token || "");

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [requesterName, setRequesterName] = useState("");
  const [requesterEmail, setRequesterEmail] = useState("");
  const [priority, setPriority] = useState("medium");
  const [dueDate, setDueDate] = useState("");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submittedKey, setSubmittedKey] = useState<string | null>(null);

  const { data: form, isLoading, error } = useQuery<any>({
    queryKey: ["public-project-intake-form", token],
    queryFn: async () => {
      const res: any = await api.get(`/projects/public/forms/${encodeURIComponent(token)}`);
      return res?.data || res || null;
    },
    enabled: Boolean(token),
  });

  const submitMutation = useMutation({
    mutationFn: async () =>
      api.post(`/projects/public/forms/${encodeURIComponent(token)}/submit`, {
        title: title.trim(),
        description: description.trim(),
        requesterName: requesterName.trim(),
        requesterEmail: requesterEmail.trim(),
        priority,
        dueDate: dueDate || null,
        answers,
      }),
    onSuccess: (res: any) => {
      const payload = res?.data || res || {};
      setSubmittedKey(payload.taskKey || "SUBMITTED");
    },
  });

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="size-6 animate-spin text-primary" />
      </div>
    );
  }

  if (error || !form?.id) {
    return (
      <CompassOtterErrorShell
        code="404"
        testId="project-form-invalid-token"
        brandName="MasterHRMS"
        brandHref="/"
        topActionLabel="Sign in"
        topActionHref="/login"
        headline="Uh-oh! Intake form unavailable"
        subcopy="This request form token is inactive, expired, or no longer published."
        primaryLabel="Take me home"
        primaryHref="/"
      />
    );
  }

  return (
    <div className="min-h-screen bg-muted/20 p-4 lg:p-10">
      <div className="max-w-2xl mx-auto">
        <Card className="border border-border/80 rounded-2xl bg-card shadow-xs">
          <CardHeader className="border-b border-border/60">
            <div className="flex items-center justify-between gap-2">
              <Badge variant="soft" className="text-[11px]">
                {form.project?.name || "Project Intake"}
              </Badge>
              <span className="text-[11px] text-muted-foreground">Master HRMS Request Portal</span>
            </div>
            <CardTitle className="text-xl font-bold tracking-tight pt-2">{form.title}</CardTitle>
            {form.description && <p className="text-xs text-muted-foreground">{form.description}</p>}
          </CardHeader>
          <CardContent className="p-6">
            {submittedKey ? (
              <div className="py-8 text-center space-y-3">
                <CheckCircle2 className="size-10 text-emerald-600 mx-auto" />
                <h2 className="text-base font-semibold">Request Received ({submittedKey})</h2>
                <p className="text-xs text-muted-foreground">
                  Your submission has been added directly into the {form.project?.name || "project"} task queue and the project team has been notified.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSubmittedKey(null);
                    setTitle("");
                    setDescription("");
                    setAnswers({});
                  }}
                >
                  Submit Another Request
                </Button>
              </div>
            ) : (
              <div className="space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="font-semibold">Your Name</label>
                    <Input
                      value={requesterName}
                      onChange={(e) => setRequesterName(e.target.value)}
                      placeholder="Full name"
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-semibold">Email</label>
                    <Input
                      type="email"
                      value={requesterEmail}
                      onChange={(e) => setRequesterEmail(e.target.value)}
                      placeholder="you@company.com"
                      className="h-9 text-xs"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="font-semibold">Request Summary *</label>
                  <Input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Concise title for your request..."
                    className="h-9 text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold">Details &amp; Acceptance Notes</label>
                  <Textarea
                    rows={4}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Provide context, requirements, or links..."
                    className="text-xs resize-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="font-semibold">Priority</label>
                    <select
                      value={priority}
                      onChange={(e) => setPriority(e.target.value)}
                      className="w-full h-9 rounded-lg border border-border bg-card px-2.5 text-xs"
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                      <option value="critical">Critical</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="font-semibold">Target Needed Date</label>
                    <DatePickerInput
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                      className="h-9 text-xs"
                    />
                  </div>
                </div>

                {Array.isArray(form.fields) &&
                  form.fields.map((fld: any) => (
                    <div key={fld.key} className="space-y-1">
                      <label className="font-semibold">{fld.label}</label>
                      {fld.type === "select" && Array.isArray(fld.options) ? (
                        <select
                          value={answers[fld.key] || ""}
                          onChange={(e) => setAnswers((p) => ({ ...p, [fld.key]: e.target.value }))}
                          className="w-full h-9 rounded-lg border border-border bg-card px-2.5 text-xs"
                        >
                          <option value="">Select...</option>
                          {fld.options.map((opt: string) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <Input
                          value={answers[fld.key] || ""}
                          onChange={(e) => setAnswers((p) => ({ ...p, [fld.key]: e.target.value }))}
                          className="h-9 text-xs"
                        />
                      )}
                    </div>
                  ))}

                <Button
                  type="button"
                  variant="primary"
                  disabled={!title.trim() || submitMutation.isPending}
                  onClick={() => submitMutation.mutate()}
                  className="w-full h-10 text-xs font-semibold"
                >
                  {submitMutation.isPending ? "Submitting..." : "Submit Project Request"}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
