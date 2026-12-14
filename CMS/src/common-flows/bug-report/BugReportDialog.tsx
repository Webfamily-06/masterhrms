"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { WEB_CLIENT_VERSION } from "@/common-flows/version/VersionUpdateBanner";
import { AnimatedFileUpload } from "@/components/file-upload";

const CATEGORIES = [
  { value: "login", label: "Login & Auth" },
  { value: "attendance", label: "Attendance" },
  { value: "leave", label: "Leave" },
  { value: "payroll", label: "Payroll" },
  { value: "chat", label: "Chat" },
  { value: "meetings", label: "Meetings" },
  { value: "documents", label: "Documents" },
  { value: "notifications", label: "Notifications" },
  { value: "performance", label: "Performance" },
  { value: "other", label: "Other" },
] as const;

export function BugReportForm({
  onSubmitted,
  onCancel,
}: {
  onSubmitted?: (refId: string) => void;
  onCancel?: () => void;
}) {
  const pathname = usePathname();
  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [category, setCategory] = React.useState<string>("other");
  const [severity, setSeverity] = React.useState<"low" | "medium" | "high" | "critical">("medium");
  const [screenshotUrl, setScreenshotUrl] = React.useState<string | null>(null);
  const [capturingScreen, setCapturingScreen] = React.useState(false);
  const [referenceId, setReferenceId] = React.useState<string | null>(null);

  const resolveScreenshotPreview = (url: string | null) => {
    if (!url) return null;
    if (/^https?:\/\//i.test(url) || url.startsWith("data:")) return url;
    if (url.startsWith("/uploads/")) return `/api${url}`;
    return url;
  };

  const handleAutoCaptureScreen = async () => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getDisplayMedia) {
      toast.error("Screen auto-capture is not supported in this browser. Use Attach Screenshot instead.");
      return;
    }
    setCapturingScreen(true);
    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: { displaySurface: "browser" } as any,
        audio: false,
      });
      const video = document.createElement("video");
      video.srcObject = stream;
      video.muted = true;
      await video.play();
      await new Promise((r) => setTimeout(r, 150));

      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth || window.innerWidth;
      canvas.height = video.videoHeight || window.innerHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas context unavailable");
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png", 0.92));
      if (!blob) throw new Error("Failed to encode screenshot");
      const file = new File([blob], `screen-capture-${Date.now()}.png`, { type: "image/png" });
      uploadMut.mutate(file);
    } catch (err: any) {
      if (err?.name !== "NotAllowedError") {
        toast.error(err?.message || "Unable to capture screen. You can upload a screenshot manually.");
      }
    } finally {
      if (stream) stream.getTracks().forEach((t) => t.stop());
      setCapturingScreen(false);
    }
  };

  const diagnostics = React.useMemo(() => {
    if (typeof window === "undefined") {
      return {
        deviceModel: "Web Browser",
        appVersion: WEB_CLIENT_VERSION,
        platform: "web" as const,
        osVersion: "Web",
        networkStatus: "online",
        screenRoute: pathname || "/",
      };
    }
    return {
      deviceModel: navigator.platform || "Web Browser",
      appVersion: WEB_CLIENT_VERSION,
      platform: "web" as const,
      osVersion: navigator.userAgent.slice(0, 75),
      networkStatus: navigator.onLine ? "online" : "offline",
      screenRoute: pathname || "/",
      viewport: `${window.innerWidth}x${window.innerHeight}`,
    };
  }, [pathname]);

  const uploadMut = useMutation({
    mutationFn: async (file: File) => {
      const fd = new FormData();
      fd.append("screenshot", file);
      const res = await api.post("/v1/common/bug-reports/upload-screenshot", fd);
      return (res as any)?.data || res;
    },
    onSuccess: (d) => {
      if (d?.screenshotUrl) {
        setScreenshotUrl(d.screenshotUrl);
        toast.success("Screenshot attached");
      }
    },
    onError: (err: any) => toast.error(err?.message || "Screenshot upload failed"),
  });

  const submitMut = useMutation({
    mutationFn: async () => {
      const res = await api.post("/v1/common/bug-reports", {
        title: title.trim(),
        description: description.trim(),
        category,
        severity,
        affectedModule: category,
        screenshotUrl,
        diagnostics,
      });
      return (res as any)?.data || res;
    },
    onSuccess: (d) => {
      const ref = d?.referenceId || "BUG-RECORDED";
      setReferenceId(ref);
      toast.success(`Bug report submitted (${ref})`);
      onSubmitted?.(ref);
    },
    onError: (err: any) => toast.error(err?.message || "Failed to submit bug report"),
  });

  if (referenceId) {
    return (
      <div className="py-6 text-center space-y-3">
        <div className="mx-auto h-12 w-12 rounded-2xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
          <i className="ph-duotone ph-check-circle text-3xl" />
        </div>
        <h3 className="text-base font-bold text-foreground">Bug Report Submitted</h3>
        <p className="text-xs text-muted-foreground max-w-sm mx-auto">
          Your report and safe browser diagnostics have been logged for the engineering team.
        </p>
        <div>
          <Badge variant="success" className="font-mono text-xs px-3 py-1">
            Reference ID: {referenceId}
          </Badge>
        </div>
        {onCancel && (
          <div className="pt-2">
            <Button size="sm" variant="primary" onClick={onCancel}>
              Done
            </Button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label htmlFor="bug-cat" className="text-xs">Category</Label>
          <select
            id="bug-cat"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full h-9 rounded-lg border border-input bg-background px-2.5 text-xs"
          >
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="bug-sev" className="text-xs">Severity</Label>
          <select
            id="bug-sev"
            value={severity}
            onChange={(e) => setSeverity(e.target.value as any)}
            className="w-full h-9 rounded-lg border border-input bg-background px-2.5 text-xs"
          >
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="critical">Critical</option>
          </select>
        </div>
      </div>

      <div className="space-y-1">
        <Label htmlFor="bug-title" className="text-xs">Bug Title *</Label>
        <Input
          id="bug-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Short summary of the issue"
          maxLength={180}
        />
      </div>

      <div className="space-y-1">
        <Label htmlFor="bug-desc" className="text-xs">Description &amp; Steps to Reproduce *</Label>
        <Textarea
          id="bug-desc"
          rows={4}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="What did you do, what happened, and what did you expect?"
        />
      </div>

      <div className="space-y-2.5 rounded-lg border border-border/80 bg-muted/30 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs">
            <div className="font-semibold text-foreground">Screenshot Attachment (Upload or Auto-Capture)</div>
            <div className="text-[11px] text-muted-foreground">
              {screenshotUrl
                ? "Screenshot attached securely and will be visible to Super Admin."
                : "Upload an image or click Auto-Capture Screen (PNG/JPG/WebP, 5 MB max)."}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              size="xs"
              variant="secondary"
              disabled={capturingScreen || uploadMut.isPending}
              onClick={() => void handleAutoCaptureScreen()}
            >
              <i className="ph ph-monitor mr-1" />
              {capturingScreen ? "Capturing..." : "Auto-Capture Screen"}
            </Button>
            {screenshotUrl && (
              <Button type="button" size="xs" variant="ghost" onClick={() => setScreenshotUrl(null)}>
                Remove
              </Button>
            )}
          </div>
        </div>

        <AnimatedFileUpload
          variant="compact"
          accept="image/png,image/jpeg,image/webp"
          multiple={false}
          maxSizeBytes={5 * 1024 * 1024}
          disabled={uploadMut.isPending || capturingScreen}
          title="Attach Screenshot"
          subtitle="PNG, JPG, WebP · Max 5 MB"
          hintTitle="Drop screenshot here"
          badgeLabel="5 MB Max"
          buttonLabel={uploadMut.isPending ? "Uploading..." : screenshotUrl ? "Replace Screenshot" : "Attach File"}
          showPill
          currentFileName={screenshotUrl ? "Attached screenshot" : null}
          currentFileUrl={resolveScreenshotPreview(screenshotUrl)}
          onClearCurrent={() => setScreenshotUrl(null)}
          onRemoveFile={() => setScreenshotUrl(null)}
          onUploadFile={async (file) => {
            await uploadMut.mutateAsync(file);
          }}
          inputId="bug-report-screenshot-upload"
        />

        {resolveScreenshotPreview(screenshotUrl) && (
          <img
            src={resolveScreenshotPreview(screenshotUrl)!}
            alt="Attached bug screenshot"
            className="w-full max-h-40 object-cover rounded-lg border border-border/80 bg-background"
          />
        )}
      </div>

      <div className="rounded-lg border border-border/80 bg-muted/20 p-3 text-[11px] text-muted-foreground space-y-0.5">
        <div className="font-semibold text-foreground flex items-center gap-1.5">
          <i className="ph-duotone ph-shield-check text-primary" />
          Safe Diagnostics Attached (No passwords, tokens, or payroll data)
        </div>
        <div>
          Version: v{diagnostics.appVersion} · Route: {diagnostics.screenRoute} · Network: {diagnostics.networkStatus}
        </div>
      </div>

      <div className="flex justify-end gap-2 pt-1">
        {onCancel && (
          <Button type="button" size="sm" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button
          type="button"
          size="sm"
          variant="primary"
          disabled={title.trim().length < 3 || description.trim().length < 10 || submitMut.isPending}
          onClick={() => submitMut.mutate()}
        >
          {submitMut.isPending ? "Submitting..." : "Submit Bug Report"}
        </Button>
      </div>
    </div>
  );
}

export function BugReportDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl">
        <DialogHeader>
          <DialogTitle className="text-base font-bold flex items-center gap-2">
            <i className="ph-duotone ph-bug text-primary text-lg" />
            Report a Bug
          </DialogTitle>
          <DialogDescription className="text-xs">
            Submit an issue directly to the Master HRMS engineering team with safe, sanitized diagnostics.
          </DialogDescription>
        </DialogHeader>
        <BugReportForm onCancel={() => onOpenChange(false)} />
        <DialogFooter className="hidden" />
      </DialogContent>
    </Dialog>
  );
}
