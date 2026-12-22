"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { Award, CheckCircle2, Globe, Package, Play, Save } from "lucide-react";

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

function escapeHtml(raw: string): string {
  return String(raw || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function isVerifiedScoUrl(rawUrl: string): boolean {
  const trimmed = String(rawUrl || "").trim();
  if (!trimmed || trimmed.includes("..")) return false;
  return /^https:\/\/[^\s]+$/i.test(trimmed) || /^\/uploads\/[^\s]+$/i.test(trimmed);
}

function buildInteractiveSimulationScoHtml(params: {
  courseTitle: string;
  lessonTitle: string;
  version: "1.2" | "2004";
  masteryScore: number;
  identifier: string;
  packageUri: string;
}): string {
  const safeCourse = escapeHtml(params.courseTitle);
  const safeLesson = escapeHtml(params.lessonTitle);
  const safeId = escapeHtml(params.identifier);
  const safeUri = escapeHtml(params.packageUri || "scorm://builtin/simulation");
  const is2004 = params.version === "2004";
  const mastery = Math.max(0, Math.min(100, Number(params.masteryScore || 80)));

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${safeLesson}</title>
<style>
  * { box-sizing: border-box; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; }
  body { margin: 0; padding: 18px; background: #f8fafc; color: #0f172a; }
  .shell { max-width: 760px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; box-shadow: 0 2px 8px rgba(15,23,42,0.05); }
  .bar { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 12px 16px; background: #0f172a; color: #f8fafc; font-size: 12px; }
  .pill { background: rgba(56,189,248,0.2); color: #7dd3fc; padding: 2px 8px; border-radius: 999px; font-weight: 600; font-size: 11px; }
  .body { padding: 18px 20px; min-height: 175px; }
  h2 { margin: 0 0 8px 0; font-size: 16px; color: #0f172a; }
  p { margin: 0 0 10px 0; font-size: 13px; line-height: 1.5; color: #475569; }
  .meta { font-family: ui-monospace, SFMono-Regular, monospace; font-size: 11px; background: #f1f5f9; border: 1px solid #e2e8f0; padding: 8px 10px; border-radius: 8px; color: #334155; }
  .opt { display: flex; align-items: center; gap: 8px; padding: 8px 10px; border: 1px solid #cbd5e1; border-radius: 8px; margin-bottom: 8px; cursor: pointer; font-size: 13px; }
  .opt:hover { background: #f8fafc; }
  .foot { display: flex; justify-content: space-between; align-items: center; padding: 12px 16px; border-top: 1px solid #e2e8f0; background: #f8fafc; }
  button { cursor: pointer; border-radius: 8px; padding: 7px 14px; font-size: 12px; font-weight: 600; border: 1px solid #cbd5e1; background: #ffffff; color: #0f172a; }
  button.primary { background: #2563eb; border-color: #2563eb; color: #ffffff; }
  button.success { background: #059669; border-color: #059669; color: #ffffff; }
  button:disabled { opacity: 0.45; cursor: not-allowed; }
  .status { font-size: 11px; color: #64748b; }
</style>
</head>
<body>
<div class="shell">
  <div class="bar">
    <div><strong>${safeLesson}</strong> &middot; ${safeCourse}</div>
    <span class="pill">SCORM ${is2004 ? "2004" : "1.2"} SCO</span>
  </div>
  <div class="body" id="stage"></div>
  <div class="foot">
    <span class="status" id="apiStatus">Discovering LMS API...</span>
    <div style="display:flex;gap:8px;">
      <button id="prevBtn" type="button">Previous</button>
      <button id="nextBtn" class="primary" type="button">Next Slide</button>
      <button id="finishBtn" class="success" type="button" style="display:none;">Complete SCO</button>
    </div>
  </div>
</div>
<script>
(function () {
  var is2004 = ${is2004 ? "true" : "false"};
  var mastery = ${mastery};
  var api = null;

  function findApi(win) {
    var attempts = 0;
    while (win && attempts < 8) {
      try {
        if (is2004 && win.API_1484_11) return win.API_1484_11;
        if (!is2004 && win.API) return win.API;
        if (win.API_1484_11) return win.API_1484_11;
        if (win.API) return win.API;
      } catch (e) {}
      if (win.parent === win) break;
      win = win.parent;
      attempts++;
    }
    return null;
  }

  function lmsInit() {
    if (!api) return false;
    return is2004 && api.Initialize ? api.Initialize("") : (api.LMSInitialize ? api.LMSInitialize("") : "false");
  }
  function lmsGet(k) {
    if (!api) return "";
    return is2004 && api.GetValue ? api.GetValue(k) : (api.LMSGetValue ? api.LMSGetValue(k) : "");
  }
  function lmsSet(k, v) {
    if (!api) return "false";
    return is2004 && api.SetValue ? api.SetValue(k, String(v)) : (api.LMSSetValue ? api.LMSSetValue(k, String(v)) : "false");
  }
  function lmsCommit() {
    if (!api) return "false";
    return is2004 && api.Commit ? api.Commit("") : (api.LMSCommit ? api.LMSCommit("") : "false");
  }
  function lmsFinish() {
    if (!api) return "false";
    return is2004 && api.Terminate ? api.Terminate("") : (api.LMSFinish ? api.LMSFinish("") : "false");
  }

  api = findApi(window.parent || window);
  var statusEl = document.getElementById("apiStatus");
  if (api) {
    lmsInit();
    statusEl.textContent = "Bound live to parent " + (is2004 ? "window.API_1484_11" : "window.API");
  } else {
    statusEl.textContent = "Standalone preview (parent SCORM API unavailable)";
  }

  var savedLoc = lmsGet(is2004 ? "cmi.location" : "cmi.core.lesson_location");
  var slide = savedLoc === "slide_2" ? 1 : (savedLoc === "slide_3" || savedLoc === "completed" ? 2 : 0);
  var selectedAnswer = 1;

  function persistProgress(slideIdx) {
    var loc = "slide_" + (slideIdx + 1);
    lmsSet(is2004 ? "cmi.location" : "cmi.core.lesson_location", loc);
    lmsSet("cmi.suspend_data", "slide=" + (slideIdx + 1) + ";answer=" + selectedAnswer);
    lmsSet(is2004 ? "cmi.completion_status" : "cmi.core.lesson_status", "incomplete");
    lmsSet(is2004 ? "cmi.session_time" : "cmi.core.session_time", is2004 ? "PT3M0S" : "00:03:00");
    lmsCommit();
    statusEl.textContent = "Persisted bookmark (" + loc + ") via " + (is2004 ? "API_1484_11.Commit()" : "API.LMSCommit()");
  }

  function render() {
    var stage = document.getElementById("stage");
    var prevBtn = document.getElementById("prevBtn");
    var nextBtn = document.getElementById("nextBtn");
    var finishBtn = document.getElementById("finishBtn");

    prevBtn.disabled = slide === 0;
    nextBtn.style.display = slide < 2 ? "inline-block" : "none";
    finishBtn.style.display = slide === 2 ? "inline-block" : "none";

    if (slide === 0) {
      stage.innerHTML =
        "<h2>Slide 1 of 3 &mdash; Module Overview</h2>" +
        "<p>Welcome to <strong>${safeLesson}</strong>. Your progress, bookmark, and score sync directly with the Master HRMS LMS backend through the live SCORM runtime bridge.</p>" +
        "<div class='meta'>Identifier: ${safeId}<br/>Package URI: ${safeUri}<br/>Mastery Threshold: " + mastery + "%</div>";
    } else if (slide === 1) {
      stage.innerHTML =
        "<h2>Slide 2 of 3 &mdash; Interactive Mastery Checkpoint</h2>" +
        "<p>Confirm your understanding before finalizing this SCO:</p>" +
        "<label class='opt'><input type='radio' name='chk' value='1' " + (selectedAnswer === 1 ? "checked" : "") + " /> Report policy or security concerns immediately through approved compliance channels.</label>" +
        "<label class='opt'><input type='radio' name='chk' value='0' " + (selectedAnswer === 0 ? "checked" : "") + " /> Wait until the next annual audit cycle before escalating.</label>";
      var radios = stage.querySelectorAll("input[name='chk']");
      for (var i = 0; i < radios.length; i++) {
        radios[i].addEventListener("change", function (ev) {
          selectedAnswer = Number(ev.target.value);
        });
      }
    } else {
      var computedScore = selectedAnswer === 1 ? 100 : 50;
      stage.innerHTML =
        "<h2>Slide 3 of 3 &mdash; Ready to Record Completion</h2>" +
        "<p>Projected SCO Mastery Score: <strong>" + computedScore + "%</strong> (Required: " + mastery + "%).</p>" +
        "<p>Click <strong>Complete SCO</strong> to commit final CMI status and score through " + (is2004 ? "<code>API_1484_11.Terminate()</code>" : "<code>API.LMSFinish()</code>") + ".</p>";
    }
  }

  document.getElementById("prevBtn").addEventListener("click", function () {
    if (slide > 0) {
      slide--;
      render();
      persistProgress(slide);
    }
  });
  document.getElementById("nextBtn").addEventListener("click", function () {
    if (slide < 2) {
      slide++;
      render();
      persistProgress(slide);
    }
  });
  document.getElementById("finishBtn").addEventListener("click", function () {
    var score = selectedAnswer === 1 ? 100 : 50;
    var passed = score >= mastery;
    if (is2004) {
      lmsSet("cmi.completion_status", "completed");
      lmsSet("cmi.success_status", passed ? "passed" : "failed");
      lmsSet("cmi.score.raw", String(score));
      lmsSet("cmi.score.scaled", (score / 100).toFixed(2));
      lmsSet("cmi.location", "completed");
      lmsSet("cmi.suspend_data", "slide=3;completed=true");
      lmsSet("cmi.session_time", "PT10M0S");
      lmsFinish();
    } else {
      lmsSet("cmi.core.lesson_status", passed ? "passed" : "completed");
      lmsSet("cmi.core.score.raw", String(score));
      lmsSet("cmi.core.lesson_location", "completed");
      lmsSet("cmi.suspend_data", "slide=3;completed=true");
      lmsSet("cmi.core.session_time", "00:10:00");
      lmsFinish();
    }
    statusEl.textContent = "Finalized SCO (" + score + "%, " + (passed ? "passed" : "completed") + ")";
  });

  render();
})();
</script>
</body>
</html>`;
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

  const [runtimeReady, setRuntimeReady] = useState(false);
  const [cmiSnapshot, setCmiSnapshot] = useState<Record<string, string>>({});
  const [bookmarkInput, setBookmarkInput] = useState("");
  const [suspendInput, setSuspendInput] = useState("");
  const [scoreInput, setScoreInput] = useState("90");
  const [eventLog, setEventLog] = useState<string[]>([]);

  const version: "1.2" | "2004" = lesson?.scorm?.version === "2004" ? "2004" : "1.2";
  const masteryScore = Number(lesson?.scorm?.masteryScore ?? 80);
  const pkgUrl = String(lesson?.scorm?.launchUrl || lesson?.scorm?.packageUrl || "").trim();
  const useExternalIframe = isVerifiedScoUrl(pkgUrl);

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
  // before mounting the sandboxed SCO iframe so window.parent API discovery succeeds immediately.
  useEffect(() => {
    if (!open || typeof window === "undefined") {
      setRuntimeReady(false);
      return;
    }

    const getVal = (element: string): string => {
      lastErrorRef.current = "0";
      return cmiRef.current[element] ?? "";
    };

    const setVal = (element: string, value: string): string => {
      lastErrorRef.current = "0";
      const valStr = String(value ?? "");
      cmiRef.current = { ...cmiRef.current, [element]: valStr };
      setCmiSnapshot({ ...cmiRef.current });
      if (element === "cmi.core.lesson_location" || element === "cmi.location") {
        setBookmarkInput(valStr);
      } else if (element === "cmi.suspend_data") {
        setSuspendInput(valStr);
      } else if (element === "cmi.core.score.raw" || element === "cmi.score.raw") {
        setScoreInput(valStr);
      }
      appendLog(`SetValue("${element}", "${valStr}")`);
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

    setRuntimeReady(true);

    return () => {
      setRuntimeReady(false);
      delete window.API;
      delete window.API_1484_11;
    };
  }, [open, appendLog]);

  const simulationScoHtml = useMemo(
    () =>
      buildInteractiveSimulationScoHtml({
        courseTitle,
        lessonTitle: lesson?.scorm?.manifestTitle || lesson?.title || "SCORM Learning Module",
        version,
        masteryScore,
        identifier: lesson?.scorm?.identifier || `SCO-${lesson?.id || "1"}`,
        packageUri: pkgUrl,
      }),
    [
      courseTitle,
      lesson?.id,
      lesson?.title,
      lesson?.scorm?.manifestTitle,
      lesson?.scorm?.identifier,
      version,
      masteryScore,
      pkgUrl,
    ]
  );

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
      window.API_1484_11.SetValue("cmi.success_status", score >= masteryScore ? "passed" : "failed");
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
        score >= masteryScore ? "passed" : "completed"
      );
      window.API.LMSSetValue("cmi.core.score.raw", String(score));
      window.API.LMSSetValue("cmi.core.lesson_location", bookmarkInput || "completed");
      window.API.LMSSetValue("cmi.suspend_data", suspendInput || "status=completed");
      window.API.LMSSetValue("cmi.core.session_time", "00:15:00");
      window.API.LMSFinish("");
    }
  };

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
            <Badge variant="outline" className="text-[10px] gap-1">
              {useExternalIframe ? (
                <>
                  <Globe className="size-2.5 text-emerald-600" /> Verified SCO URL
                </>
              ) : (
                <>
                  <Play className="size-2.5 text-indigo-600" /> Interactive Built-In SCO
                </>
              )}
            </Badge>
          </div>
          <DialogDescription className="text-xs">
            {courseTitle} · Mastery Score: {masteryScore}% · Live CMI persistence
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

            {/* Sandboxed Live SCORM SCO Viewport (verified https:// or /uploads/ URL, or interactive built-in SCO) */}
            {runtimeReady && (
              <div className="rounded-xl border overflow-hidden bg-background">
                <div className="flex items-center justify-between px-3 py-1.5 bg-muted/40 border-b text-[11px] text-muted-foreground">
                  <span className="font-mono truncate">
                    {useExternalIframe ? pkgUrl : `sandboxed://scorm-${version}/${lesson?.scorm?.identifier || lesson?.id}`}
                  </span>
                  <span className="shrink-0">
                    sandbox=&quot;allow-scripts allow-same-origin&quot;
                  </span>
                </div>
                {useExternalIframe ? (
                  <iframe
                    src={pkgUrl}
                    title={lesson?.title || "SCORM Content"}
                    className="w-full h-80 border-0 bg-white"
                    sandbox="allow-scripts allow-same-origin"
                  />
                ) : (
                  <iframe
                    srcDoc={simulationScoHtml}
                    title={lesson?.title || "Interactive SCORM Simulation SCO"}
                    className="w-full h-80 border-0 bg-white"
                    sandbox="allow-scripts allow-same-origin"
                  />
                )}
              </div>
            )}

            {/* Interactive CMI Runtime Controls */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl border p-4 space-y-3 bg-muted/15">
                <div className="text-xs font-semibold">
                  Runtime CMI Controls (via `window.{version === "2004" ? "API_1484_11" : "API"}`)
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Lesson Bookmark (`location`)</Label>
                  <Input
                    value={bookmarkInput}
                    onChange={(e) => setBookmarkInput(e.target.value)}
                    placeholder="e.g. slide_2"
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
