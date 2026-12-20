"use client";

import React, { useMemo, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { formatDateLongInTimeZone, formatTimeInTimeZone } from "@/lib/calendar-helpers";
import {
  MAX_ICS_FILE_BYTES,
  WAVE6_CALENDAR_ENDPOINTS,
  extractWave6ApiError,
  formatIcsImportSummaryText,
  normalizeIcsImportResponse,
  validateIcsClientInput,
  type IcsImportResponse,
} from "@/lib/calendar-wave6-helpers";
import { AnimatedFileUpload, type FileUploadHandle } from "@/components/file-upload";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertCircle,
  CalendarPlus,
  CheckCircle2,
  ClipboardPaste,
  Eye,
  FileUp,
  Globe,
  Loader2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export interface IcsImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  availableCategories: string[];
  activeTimeZone: string;
  onImportSuccess: (result: IcsImportResponse) => void;
}

type InputMode = "file" | "paste";

export function IcsImportDialog({
  open,
  onOpenChange,
  availableCategories,
  activeTimeZone,
  onImportSuccess,
}: IcsImportDialogProps) {
  const uploadRef = useRef<FileUploadHandle>(null);

  const defaultCategory = useMemo(() => {
    if (availableCategories.includes("General Events")) return "General Events";
    if (availableCategories.includes("Meetings")) return "Meetings";
    return availableCategories[0] || "Meetings";
  }, [availableCategories]);

  const [inputMode, setInputMode] = useState<InputMode>("file");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [pastedIcs, setPastedIcs] = useState("");
  const [category, setCategory] = useState<string>(defaultCategory);
  const [visibility, setVisibility] = useState<"private" | "team" | "organization">("team");
  const [previewResult, setPreviewResult] = useState<IcsImportResponse | null>(null);
  const [importResult, setImportResult] = useState<IcsImportResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const effectiveCategory = availableCategories.includes(category) ? category : defaultCategory;

  const resetAll = () => {
    setSelectedFile(null);
    setPastedIcs("");
    setPreviewResult(null);
    setImportResult(null);
    setErrorMessage(null);
    uploadRef.current?.reset();
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      resetAll();
    }
    onOpenChange(nextOpen);
  };

  const importMutation = useMutation({
    mutationFn: async ({ dryRun }: { dryRun: boolean }) => {
      const validationError = validateIcsClientInput({
        mode: inputMode,
        file: selectedFile,
        pastedContent: pastedIcs,
      });
      if (validationError) {
        throw new Error(validationError);
      }

      let raw: unknown;
      if (inputMode === "file" && selectedFile) {
        const formData = new FormData();
        formData.append("file", selectedFile);
        formData.append("category", effectiveCategory);
        formData.append("defaultTimezone", activeTimeZone);
        formData.append("visibility", visibility);
        formData.append("dryRun", dryRun ? "true" : "false");
        raw = await api.post(WAVE6_CALENDAR_ENDPOINTS.icsImport, formData);
      } else {
        raw = await api.post(WAVE6_CALENDAR_ENDPOINTS.icsImport, {
          icsContent: pastedIcs,
          category: effectiveCategory,
          defaultTimezone: activeTimeZone,
          visibility,
          dryRun,
        });
      }
      return normalizeIcsImportResponse(raw);
    },
    onSuccess: (res, vars) => {
      setErrorMessage(null);
      if (vars.dryRun) {
        setPreviewResult(res);
        setImportResult(null);
        toast.success(`Preview complete: ${formatIcsImportSummaryText(res)}`);
      } else {
        setImportResult(res);
        setPreviewResult(null);
        onImportSuccess(res);
        toast.success(
          res.summary.imported > 0
            ? `Imported ${res.summary.imported} calendar event${res.summary.imported === 1 ? "" : "s"}.`
            : "Import finished — no new events needed to be added."
        );
      }
    },
    onError: (err: unknown) => {
      const msg = extractWave6ApiError(err, "Failed to process .ics calendar import.");
      setErrorMessage(msg);
      toast.error(msg);
    },
  });

  const activeResult = importResult || previewResult;
  const currentStep = importResult ? 3 : previewResult ? 2 : 1;
  const stepLabel =
    currentStep === 1
      ? "Step 1 of 3 · Select .ics source"
      : currentStep === 2
        ? "Step 2 of 3 · Review dry-run preview"
        : "Step 3 of 3 · Import complete";

  const hasPayload =
    inputMode === "file" ? Boolean(selectedFile) : pastedIcs.trim().length > 0;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        data-testid="ics-import-dialog"
        className="w-[95vw] sm:max-w-2xl max-h-[90dvh] overflow-y-auto overscroll-contain p-5 sm:p-6 bg-card"
      >
        <DialogHeader className="space-y-1.5 text-left">
          <div className="flex items-center justify-between gap-2 flex-wrap pr-12">
            <DialogTitle className="text-lg font-bold flex items-center gap-2 text-foreground">
              <CalendarPlus className="size-5 text-primary shrink-0" />
              Import iCalendar (.ics)
            </DialogTitle>
            <Badge variant="secondary" className="text-xs font-medium shrink-0">
              Included on all plans
            </Badge>
          </div>
          <DialogDescription className="text-sm text-muted-foreground">
            Upload an RFC 5545 <code className="font-mono text-xs">.ics</code> file (max 2 MB, up to 500 events) or paste calendar text to preview and bulk import into your calendar.
          </DialogDescription>
        </DialogHeader>

        {/* Step Progress Bar (Rule 10 & Zeigarnik Effect) */}
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between text-xs font-semibold text-foreground">
            <span>{stepLabel}</span>
            <span className="text-muted-foreground">{Math.round((currentStep / 3) * 100)}%</span>
          </div>
          <div className="h-2 w-full rounded-full bg-muted overflow-hidden" role="progressbar" aria-valuenow={currentStep} aria-valuemin={1} aria-valuemax={3}>
            <div
              className="h-full bg-primary transition-all duration-300 rounded-full"
              style={{ width: `${(currentStep / 3) * 100}%` }}
            />
          </div>
        </div>

        <div className="space-y-6 py-2">
          {/* Source Toggle + Input */}
          {!importResult && (
            <div className="space-y-4">
              <div
                role="tablist"
                aria-label="ICS input source"
                className="grid grid-cols-2 gap-2 p-1 rounded-xl border border-border bg-muted/30"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={inputMode === "file"}
                  data-testid="ics-mode-file-tab"
                  onClick={() => {
                    setInputMode("file");
                    setPreviewResult(null);
                    setErrorMessage(null);
                  }}
                  className={cn(
                    "min-h-11 px-3 rounded-lg text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer",
                    inputMode === "file"
                      ? "bg-card text-foreground border border-border shadow-2xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <FileUp className="size-4" />
                  Upload .ics File
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={inputMode === "paste"}
                  data-testid="ics-mode-paste-tab"
                  onClick={() => {
                    setInputMode("paste");
                    setPreviewResult(null);
                    setErrorMessage(null);
                  }}
                  className={cn(
                    "min-h-11 px-3 rounded-lg text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer",
                    inputMode === "paste"
                      ? "bg-card text-foreground border border-border shadow-2xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <ClipboardPaste className="size-4" />
                  Paste .ics Text
                </button>
              </div>

              {inputMode === "file" ? (
                <AnimatedFileUpload
                  ref={uploadRef}
                  variant="compact"
                  accept=".ics,text/calendar"
                  multiple={false}
                  maxSizeBytes={MAX_ICS_FILE_BYTES}
                  disabled={importMutation.isPending}
                  title="Upload Calendar (.ics) File"
                  subtitle="RFC 5545 .ics · max 2 MB · up to 500 events"
                  hintTitle="Drag & drop .ics file here"
                  badgeLabel="RFC 5545"
                  buttonLabel="Choose .ics File"
                  inputId="calendar-ics-file-upload"
                  inputTestId="calendar-ics-file-input"
                  onFileSelect={(file) => {
                    setSelectedFile(file);
                    setPreviewResult(null);
                    setImportResult(null);
                    setErrorMessage(null);
                  }}
                  onRemoveFile={() => {
                    setSelectedFile(null);
                    setPreviewResult(null);
                    setImportResult(null);
                    setErrorMessage(null);
                  }}
                  onReset={() => {
                    setSelectedFile(null);
                    setPreviewResult(null);
                    setImportResult(null);
                  }}
                />
              ) : (
                <div className="space-y-1.5">
                  <Label htmlFor="ics-paste-textarea" className="text-sm font-semibold text-foreground">
                    Paste RFC 5545 .ics Content
                  </Label>
                  <Textarea
                    id="ics-paste-textarea"
                    data-testid="ics-paste-textarea"
                    rows={7}
                    value={pastedIcs}
                    onChange={(e) => {
                      setPastedIcs(e.target.value);
                      setPreviewResult(null);
                      setErrorMessage(null);
                    }}
                    placeholder={"BEGIN:VCALENDAR\nVERSION:2.0\nBEGIN:VEVENT\nUID:sample-1@example.com\nDTSTART:20260601T090000Z\nDTEND:20260601T100000Z\nSUMMARY:Team Sync\nEND:VEVENT\nEND:VCALENDAR"}
                    className="font-mono text-base leading-relaxed bg-background"
                  />
                  <p className="text-xs text-muted-foreground">
                    Supports folded lines, VTIMEZONE/TZID, Windows timezone aliases, all-day events, and RRULE series.
                  </p>
                </div>
              )}

              {/* Target Category & Visibility */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl border border-border bg-muted/20 p-4">
                <div className="space-y-1">
                  <Label htmlFor="ics-import-category" className="text-sm font-semibold text-foreground">
                    Target Category
                  </Label>
                  <Select
                    value={effectiveCategory}
                    onValueChange={(val) => {
                      setCategory(val);
                      setPreviewResult(null);
                    }}
                  >
                    <SelectTrigger id="ics-import-category" className="min-h-11 text-base bg-background">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {availableCategories.map((cat) => (
                        <SelectItem key={cat} value={cat} className="text-sm">
                          {cat}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="ics-import-visibility" className="text-sm font-semibold text-foreground">
                    Event Visibility
                  </Label>
                  <Select
                    value={visibility}
                    onValueChange={(val) => {
                      setVisibility(val as "private" | "team" | "organization");
                      setPreviewResult(null);
                    }}
                  >
                    <SelectTrigger id="ics-import-visibility" className="min-h-11 text-base bg-background">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="private" className="text-sm">Private (Only me)</SelectItem>
                      <SelectItem value="team" className="text-sm">Team (Department &amp; shared)</SelectItem>
                      <SelectItem value="organization" className="text-sm">Organization (All employees)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="sm:col-span-2 flex items-center gap-2 text-xs text-muted-foreground pt-1">
                  <Globe className="size-3.5 text-primary shrink-0" />
                  <span>
                    Floating dates without a timezone default to <strong className="text-foreground">{activeTimeZone}</strong>. Duplicate UIDs are automatically deduplicated.
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Immediate Loading State */}
          {importMutation.isPending && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-xl border border-border bg-muted/30 p-4 flex items-center gap-3 text-sm text-foreground"
            >
              <Loader2 className="size-5 animate-spin text-primary shrink-0" />
              <span>
                {importMutation.variables?.dryRun
                  ? "Parsing .ics file and checking for duplicate events..."
                  : "Importing calendar events into your workspace..."}
              </span>
            </div>
          )}

          {/* Error Banner */}
          {errorMessage && (
            <div
              role="alert"
              className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 flex items-start gap-3 text-sm text-destructive"
            >
              <AlertCircle className="size-5 shrink-0 mt-0.5" />
              <div className="space-y-1 min-w-0">
                <p className="font-semibold">Import could not be completed</p>
                <p className="text-xs leading-relaxed">{errorMessage}</p>
              </div>
            </div>
          )}

          {/* Server Summary & Preview / Result */}
          {activeResult && (
            <div
              data-testid={activeResult.dryRun ? "ics-preview-summary" : "ics-import-summary"}
              className="space-y-4 rounded-xl border border-border bg-muted/20 p-4"
            >
              <div className="flex items-start justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <CheckCircle2
                    className={cn(
                      "size-5 shrink-0",
                      activeResult.dryRun ? "text-primary" : "text-emerald-600 dark:text-emerald-400"
                    )}
                  />
                  <div>
                    <h4 className="text-sm font-bold text-foreground">
                      {activeResult.dryRun ? "Dry-Run Preview Summary" : "Calendar Import Complete"}
                    </h4>
                    {activeResult.calendarName && (
                      <p className="text-xs text-muted-foreground">
                        Source calendar: {activeResult.calendarName}
                      </p>
                    )}
                  </div>
                </div>
                <Badge variant={activeResult.dryRun ? "outline" : "success"} className="text-xs">
                  {activeResult.dryRun ? "No changes saved yet" : "Saved to calendar"}
                </Badge>
              </div>

              {/* Exact Server Metrics Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-lg border border-border bg-card p-3">
                  <p className="text-xs text-muted-foreground">Total Parsed</p>
                  <p className="text-xl font-bold text-foreground tabular-nums mt-0.5">
                    {activeResult.summary.totalParsed}
                  </p>
                </div>
                <div className="rounded-lg border border-border bg-card p-3">
                  <p className="text-xs text-muted-foreground">
                    {activeResult.dryRun ? "Will Import" : "Imported"}
                  </p>
                  <p className="text-xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">
                    {activeResult.dryRun
                      ? activeResult.summary.wouldImport
                      : activeResult.summary.imported}
                  </p>
                </div>
                <div className="rounded-lg border border-border bg-card p-3">
                  <p className="text-xs text-muted-foreground">Duplicates Skipped</p>
                  <p className="text-xl font-bold text-amber-700 dark:text-amber-300 tabular-nums mt-0.5">
                    {activeResult.summary.skippedDuplicates}
                  </p>
                </div>
                <div className="rounded-lg border border-border bg-card p-3">
                  <p className="text-xs text-muted-foreground">Invalid Skipped</p>
                  <p className="text-xl font-bold text-rose-700 dark:text-rose-300 tabular-nums mt-0.5">
                    {activeResult.summary.skippedInvalid}
                  </p>
                </div>
              </div>

              {/* Server Errors List (if any) */}
              {activeResult.summary.errors.length > 0 && (
                <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 space-y-1.5">
                  <p className="text-xs font-bold text-amber-800 dark:text-amber-200">
                    Parse Warnings / Skipped Entries ({activeResult.summary.errors.length})
                  </p>
                  <ul className="space-y-1 text-xs text-amber-900 dark:text-amber-100 max-h-28 overflow-y-auto">
                    {activeResult.summary.errors.slice(0, 10).map((err, idx) => (
                      <li key={`${err.index}-${idx}`} className="truncate">
                        • Entry #{err.index + 1}
                        {err.uid ? ` (${err.uid})` : ""}: {err.reason}
                      </li>
                    ))}
                    {activeResult.summary.errors.length > 10 && (
                      <li className="font-medium">
                        + {activeResult.summary.errors.length - 10} more skipped entries
                      </li>
                    )}
                  </ul>
                </div>
              )}

              {/* Event Preview List (capped cleanly at first 7 visible without scroll wall) */}
              {activeResult.events.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span className="font-semibold text-foreground">
                      Parsed Events ({activeResult.events.length})
                    </span>
                    <span>Times shown in {activeTimeZone}</span>
                  </div>
                  <div className="divide-y divide-border rounded-lg border border-border bg-card max-h-56 overflow-y-auto">
                    {activeResult.events.slice(0, 50).map((ev, idx) => {
                      const dateLabel = ev.startDate
                        ? formatDateLongInTimeZone(ev.startDate, activeTimeZone)
                        : "Unknown date";
                      const timeLabel = ev.allDay
                        ? "All Day"
                        : ev.startDate
                          ? formatTimeInTimeZone(ev.startDate, activeTimeZone)
                          : "";
                      return (
                        <div
                          key={`${ev.sourceId || ev.uid || idx}-${idx}`}
                          className="px-3 py-2.5 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-foreground truncate">{ev.title}</p>
                            <p className="text-muted-foreground mt-0.5 truncate">
                              {dateLabel}
                              {timeLabel ? ` · ${timeLabel}` : ""}
                              {ev.location ? ` · ${ev.location}` : ""}
                              {ev.recurrenceRule ? " · Recurring" : ""}
                            </p>
                          </div>
                          <Badge
                            variant={ev.action === "skip_duplicate" ? "secondary" : "success"}
                            className="shrink-0 text-[11px]"
                          >
                            {ev.action === "skip_duplicate"
                              ? "Duplicate (Skip)"
                              : activeResult.dryRun
                                ? "Will Import"
                                : "Imported"}
                          </Badge>
                        </div>
                      );
                    })}
                    {activeResult.events.length > 50 && (
                      <div className="px-3 py-2 text-xs text-muted-foreground text-center">
                        Showing first 50 of {activeResult.events.length} parsed events.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 sm:gap-2 pt-2 border-t border-border">
          {importResult ? (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={resetAll}
                className="min-h-11 px-4 text-sm font-medium cursor-pointer"
              >
                Import Another File
              </Button>
              <Button
                type="button"
                onClick={() => handleOpenChange(false)}
                className="min-h-11 px-5 text-sm font-semibold cursor-pointer"
              >
                Done
              </Button>
            </>
          ) : previewResult ? (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={() => handleOpenChange(false)}
                disabled={importMutation.isPending}
                className="min-h-11 px-4 text-sm font-medium cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => importMutation.mutate({ dryRun: true })}
                disabled={!hasPayload || importMutation.isPending}
                className="min-h-11 px-4 text-sm font-medium gap-1.5 cursor-pointer"
              >
                <Eye className="size-4" />
                Re-Preview
              </Button>
              <Button
                type="button"
                data-testid="ics-confirm-import-btn"
                onClick={() => importMutation.mutate({ dryRun: false })}
                disabled={
                  !hasPayload ||
                  importMutation.isPending ||
                  previewResult.summary.wouldImport === 0
                }
                className="min-h-11 px-5 text-sm font-semibold gap-2 cursor-pointer"
              >
                {importMutation.isPending && !importMutation.variables?.dryRun ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Upload className="size-4" />
                )}
                Import {previewResult.summary.wouldImport} Event
                {previewResult.summary.wouldImport === 1 ? "" : "s"}
              </Button>
            </>
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={() => handleOpenChange(false)}
                disabled={importMutation.isPending}
                className="min-h-11 px-4 text-sm font-medium cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="outline"
                data-testid="ics-direct-import-btn"
                onClick={() => importMutation.mutate({ dryRun: false })}
                disabled={!hasPayload || importMutation.isPending}
                className="min-h-11 px-4 text-sm font-medium gap-1.5 cursor-pointer"
              >
                <Upload className="size-4" />
                Import Directly
              </Button>
              <Button
                type="button"
                data-testid="ics-preview-btn"
                onClick={() => importMutation.mutate({ dryRun: true })}
                disabled={!hasPayload || importMutation.isPending}
                className="min-h-11 px-5 text-sm font-semibold gap-2 cursor-pointer"
              >
                {importMutation.isPending && importMutation.variables?.dryRun ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Eye className="size-4" />
                )}
                Preview Import
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
