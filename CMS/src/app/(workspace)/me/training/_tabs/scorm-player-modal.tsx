"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Award, CheckCircle2, Package, Play, Save } from "lucide-react";

declare global {
  interface Window {
    API?: {
      LMSInitialize: (param?: string) => string;
      LMSFinish: (param?: string) => string;
      LMSGetValue: (element: string) => string;
      LMSSetValue: (element: string, value: string) => string;
      LMSCommit: (param?: string) => string;
      LMSGetLastError: () => string;
      LMSGetErrorString: (code: string) => string;
      LMSGetDiagnostic: (code: string) => string;
    };
    API_1484_11?: {
      Initialize: (param?: string) => string;
      Terminate: (param?: string) => string;
      GetValue: (element: string) => string;
      SetValue: (element: string, value: string) => string;
      Commit: (param?: string) => string;
      GetLastError: () => string;
      GetErrorString: (code: string) => string;
      GetDiagnostic: (code: string) => string;
    };
  }
}

export interface ScormPlayerModalProps {
  courseId: string;
  courseTitle: string;
  lesson: any;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function ScormPlayerModal({
  courseId,
  courseTitle,
  lesson,
  open,
  onOpenChange,
}: ScormPlayerModalProps) {
  const queryClient = useQueryClient();
  const cmiRef = useRef<Record<string, string>>({});
  const initializedRef = useRef<boolean>(false);
  const lastErrorRef = useRef<string>("0");

  const [cmiSnapshot, setCmiSnapshot] = useState<Record<string, string>>({});
  const [bookmarkInput, setBookmarkInput] = useState("");
  const [suspendInput, setSuspendInput] = useState("");
  const [scoreInput, setScoreInput] = useState("90");
  const [eventLog, setEventLog] = useState<string[]>([]);

  const version: "1.2" | "2004" = lesson?.scorm?.version === "2004" ? "2004" : "1.2";

  const appendLog = useCallback((msg: string) => {
    const ts = new Date().toLocaleTimeString();
    setEventLog((prev) => [`[${ts}] ${msg}`, ...prev].slice(0, 25));
  }, []);

  const { data: cmiData, isLoading } = useQuery<any>({
    queryKey: ["me-lms-scorm-cmi", courseId, lesson?.id],
    enabled: Boolean(open && courseId && lesson?.id),
    queryFn: async () => {
      const res: any = await api.get(`/me/training/lms/scorm/${courseId}/${lesson.id}/cmi`);
      return res?.data ?? res;
    },
  });

  const commitMutation = useMutation({
    mutationFn: async (payload: Record<string, string>) =>
      api.post(`/me/training/lms/scorm/${courseId}/${lesson.id}/cmi`, {
        version,
        cmi: payload,
      }),
    onSuccess: (res: any) => {
      const data = res?.data ?? res;
      if (data?.cmi) {
        cmiRef.current = { ...data.cmi };
        setCmiSnapshot({ ...data.cmi });
      }
      queryClient.invalidateQueries({ queryKey: ["me-lms-scorm-cmi", courseId, lesson?.id] });
      queryClient.invalidateQueries({ queryKey: ["me-lms-courses"] });
      queryClient.invalidateQueries({ queryKey: ["me-lms-learning-plans"] });
      if (data?.certificate) {
        toast.success(`Course completed! Certificate ${data.certificate.certificateCode} issued.`);
      } else {
        toast.success("SCORM CMI state persisted.");
      }
    },
    onError: (err: any) => toast.error(err?.message || "Failed to persist SCORM CMI data."),
  });

  const commitRef = useRef(commitMutation.mutate);
  commitRef.current = commitMutation.mutate;

  // Hydrate CMI ref when backend state loads
  useEffect(() => {
    if (!cmiData?.cmi) return;
    cmiRef.current = { ...cmiData.cmi };
    setCmiSnapshot({ ...cmiData.cmi });
    setBookmarkInput(
      cmiData.cmi["cmi.core.lesson_location"] || cmiData.cmi["cmi.location"] || ""
    );
    setSuspendInput(cmiData.cmi["cmi.suspend_data"] || "");
    const existingRaw = cmiData.cmi["cmi.core.score.raw"] || cmiData.cmi["cmi.score.raw"];
    if (existingRaw) setScoreInput(String(existingRaw));
  }, [cmiData]);

  // Attach real SCORM 1.2 (window.API) AND SCORM 2004 (window.API_1484_11) runtime bridges
  useEffect(() => {
    if (!open || typeof window === "undefined") return;

    const getVal = (element: string): string => {
      lastErrorRef.current = "0";
      return cmiRef.current[element] ?? "";
    };

    const setVal = (element: string, value: string): string => {
      lastErrorRef.current = "0";
      cmiRef.current = { ...cmiRef.current, [element]: String(value ?? "") };
      setCmiSnapshot({ ...cmiRef.current });
      appendLog(`SetValue("${element}", "${String(value ?? "")}")`);
      return "true";
    };

    const commit = (): string => {
      lastErrorRef.current = "0";
      appendLog("Commit() -> POST /api/me/training/lms/scorm/.../cmi");
      commitRef.current({ ...cmiRef.current });
      return "true";
    };

    // SCORM 1.2 Runtime Bridge
    window.API = {
      LMSInitialize: () => {
        initializedRef.current = true;
        lastErrorRef.current = "0";
        appendLog("SCORM 1.2 LMSInitialize() -> true");
        return "true";
      },
      LMSFinish: () => {
        initializedRef.current = false;
        appendLog("SCORM 1.2 LMSFinish() -> committing CMI");
        commit();
        return "true";
      },
      LMSGetValue: getVal,
      LMSSetValue: setVal,
      LMSCommit: commit,
      LMSGetLastError: () => lastErrorRef.current,
      LMSGetErrorString: (code) => (code === "0" ? "No error" : `SCORM Error ${code}`),
      LMSGetDiagnostic: (code) => `SCORM 1.2 Runtime Diagnostic (${code})`,
    };

    // SCORM 2004 Runtime Bridge
    window.API_1484_11 = {
      Initialize: () => {
        initializedRef.current = true;
        lastErrorRef.current = "0";
        appendLog("SCORM 2004 Initialize() -> true");
        return "true";
      },
      Terminate: () => {
        initializedRef.current = false;
        appendLog("SCORM 2004 Terminate() -> committing CMI");
        commit();
        return "true";
      },
      GetValue: getVal,
      SetValue: setVal,
      Commit: commit,
      GetLastError: () => lastErrorRef.current,
      GetErrorString: (code) => (code === "0" ? "No error" : `SCORM 2004 Error ${code}`),
      GetDiagnostic: (code) => `SCORM 2004 Runtime Diagnostic (${code})`,
    };

    return () => {
      delete window.API;
      delete window.API_1484_11;
    };
  }, [open, appendLog]);

  const handleSaveBookmark = () => {
    if (version === "2004" && window.API_1484_11) {
      window.API_1484_11.Initialize("");
      window.API_1484_11.SetValue("cmi.completion_status", "incomplete");
      window.API_1484_11.SetValue("cmi.location", bookmarkInput || "module_1");
      window.API_1484_11.SetValue("cmi.suspend_data", suspendInput);
      window.API_1484_11.SetValue("cmi.session_time", "PT5M0S");
      window.API_1484_11.Commit("");
    } else if (window.API) {
      window.API.LMSInitialize("");
      window.API.LMSSetValue("cmi.core.lesson_status", "incomplete");
      window.API.LMSSetValue("cmi.core.lesson_location", bookmarkInput || "slide_1");
      window.API.LMSSetValue("cmi.suspend_data", suspendInput);
      window.API.LMSSetValue("cmi.core.session_time", "00:05:00");
      window.API.LMSCommit("");
    }
  };

  const handleCompleteScorm = () => {
    const score = Math.max(0, Math.min(100, Number(scoreInput || 90)));
    if (version === "2004" && window.API_1484_11) {
      window.API_1484_11.Initialize("");
      window.API_1484_11.SetValue("cmi.completion_status", "completed");
      window.API_1484_11.SetValue("cmi.success_status", score >= (lesson?.scorm?.masteryScore ?? 80) ? "passed" : "failed");
      window.API_1484_11.SetValue("cmi.score.raw", String(score));
      window.API_1484_11.SetValue("cmi.score.scaled", (score / 100).toFixed(2));
      window.API_1484_11.SetValue("cmi.location", bookmarkInput || "completed");
      window.API_1484_11.SetValue("cmi.suspend_data", suspendInput || "status=completed");
      window.API_1484_11.SetValue("cmi.session_time", "PT15M0S");
      window.API_1484_11.Terminate("");
    } else if (window.API) {
      window.API.LMSInitialize("");
      window.API.LMSSetValue(
        "cmi.core.lesson_status",
        score >= (lesson?.scorm?.masteryScore ?? 80) ? "passed" : "completed"
      );
      window.API.LMSSetValue("cmi.core.score.raw", String(score));
      window.API.LMSSetValue("cmi.core.lesson_location", bookmarkInput || "completed");
      window.API.LMSSetValue("cmi.suspend_data", suspendInput || "status=completed");
      window.API.LMSSetValue("cmi.core.session_time", "00:15:00");
      window.API.LMSFinish("");
    }
  };

  const pkgUrl = String(lesson?.scorm?.launchUrl || lesson?.scorm?.packageUrl || "");
  const isHttpIframe = /^https?:\/\//i.test(pkgUrl);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <DialogTitle className="flex items-center gap-2">
              <Package className="size-4 text-primary" />
              {lesson?.title}
            </DialogTitle>
            <Badge variant="secondary" className="text-[10px]">
              SCORM {version} Runtime Active (`window.{version === "2004" ? "API_1484_11" : "API"}`)
            </Badge>
          </div>
          <DialogDescription className="text-xs">
            {courseTitle} · Mastery Score: {lesson?.scorm?.masteryScore ?? 80}% · Live CMI persistence
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="py-10 text-center text-xs text-muted-foreground">
            Initializing SCORM {version} runtime &amp; loading persisted CMI state...
          </div>
        ) : (
          <div className="space-y-4">
            {/* Certificate Banner if earned */}
            {cmiData?.certificate && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300 font-semibold">
                  <Award className="size-4" />
                  Certificate Issued: {cmiData.certificate.certificateCode}
                </div>
                <span className="font-mono text-[10px] text-emerald-700 dark:text-emerald-400">
                  Hash: {cmiData.certificate.verificationHash}
                </span>
              </div>
            )}

            {/* Embedded SCORM Package Viewport */}
            {isHttpIframe ? (
              <div className="rounded-xl border overflow-hidden bg-background">
                <iframe
                  src={pkgUrl}
                  title={lesson?.title || "SCORM Content"}
                  className="w-full h-72 border-0"
                  sandbox="allow-scripts allow-same-origin allow-forms"
                />
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-primary/30 bg-muted/20 p-5 space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Play className="size-4 text-primary" />
                  Interactive SCORM {version} Package Sandbox
                </div>
                <p className="text-xs text-muted-foreground">
                  Package URI: <span className="font-mono">{pkgUrl || "scorm://builtin"}</span>. Both{" "}
                  <code className="font-mono">window.API</code> (1.2) and{" "}
                  <code className="font-mono">window.API_1484_11</code> (2004) bridges are mounted live and synced with the LMS backend.
                </p>
              </div>
            )}

            {/* Interactive CMI Runtime Controls */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl border p-4 space-y-3 bg-muted/15">
                <div className="text-xs font-semibold">Runtime CMI Controls (via `window.{version === "2004" ? "API_1484_11" : "API"}`)</div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Lesson Bookmark (`location`)</Label>
                  <Input
                    value={bookmarkInput}
                    onChange={(e) => setBookmarkInput(e.target.value)}
                    placeholder="e.g. slide_4"
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Suspend Data (`cmi.suspend_data`)</Label>
                  <Input
                    value={suspendInput}
                    onChange={(e) => setSuspendInput(e.target.value)}
                    placeholder="e.g. chapter=2;completed=1,2"
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Reported Score (0–100)</Label>
                  <Input
                    type="number"
                    min="0"
                    max="100"
                    value={scoreInput}
                    onChange={(e) => setScoreInput(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 gap-1.5 text-xs"
                    disabled={commitMutation.isPending}
                    onClick={handleSaveBookmark}
                  >
                    <Save className="size-3.5" /> Save Progress (`Commit`)
                  </Button>
                  <Button
                    size="sm"
                    variant="primary"
                    className="h-8 gap-1.5 text-xs"
                    disabled={commitMutation.isPending}
                    onClick={handleCompleteScorm}
                  >
                    <CheckCircle2 className="size-3.5" /> Complete &amp; Finish
                  </Button>
                </div>
              </div>

              {/* Live CMI Inspector */}
              <div className="rounded-xl border p-4 space-y-2 bg-muted/10">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">Persisted CMI Data Model</span>
                  <Badge
                    variant={cmiData?.state?.completed ? "default" : "outline"}
                    className="text-[10px] capitalize"
                  >
                    {cmiData?.state?.lessonStatus || cmiData?.state?.completionStatus || "not attempted"}
                  </Badge>
                </div>
                <div className="max-h-40 overflow-y-auto space-y-1 font-mono text-[11px] bg-background rounded-lg border p-2.5">
                  {Object.entries(cmiSnapshot).map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-2 border-b border-border/40 pb-0.5 last:border-0">
                      <span className="text-muted-foreground truncate">{k}</span>
                      <span className="font-semibold text-foreground truncate">{v || '""'}</span>
                    </div>
                  ))}
                </div>
                {eventLog.length > 0 && (
                  <div className="max-h-24 overflow-y-auto text-[10px] font-mono text-muted-foreground bg-muted/40 rounded p-2 space-y-0.5">
                    {eventLog.map((line, i) => (
                      <div key={i}>{line}</div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Close Player
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
