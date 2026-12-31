"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { AlertCircle, Hash, Loader2, RotateCcw, Save, Sparkles } from "lucide-react";

interface SystemIdConfigPayload {
  autoGenerate: boolean;
  companyPrefix: string;
  locationPrefix: string;
  sequenceStart: number;
  sequenceDigits: number;
  separator: string;
}

const DEFAULT_SYSTEM_ID_CONFIG: SystemIdConfigPayload = {
  autoGenerate: true,
  companyPrefix: "AUTO",
  locationPrefix: "NONE",
  sequenceStart: 1,
  sequenceDigits: 3,
  separator: "",
};

const SEPARATOR_OPTIONS = [
  { value: "__EMPTY__", label: "None (e.g. ACM001)" },
  { value: "-", label: "Hyphen '-' (e.g. ACM-001)" },
  { value: "/", label: "Slash '/' (e.g. ACM/001)" },
  { value: ".", label: "Dot '.' (e.g. ACM.001)" },
  { value: "_", label: "Underscore '_' (e.g. ACM_001)" },
];

export default function HrSettingsSystemIdTab() {
  const qc = useQueryClient();

  const { data, isLoading, isError, error, refetch } = useQuery<{
    config: SystemIdConfigPayload;
    preview: string;
  }>({
    queryKey: ["hr-employee-system-id-config"],
    queryFn: async () => {
      const res: any = await api.get("/hr/employees/system-id/config");
      const raw = res?.data ?? res ?? {};
      const cfg = raw?.config || DEFAULT_SYSTEM_ID_CONFIG;
      return {
        config: {
          autoGenerate: cfg.autoGenerate !== false,
          companyPrefix: String(cfg.companyPrefix || "AUTO"),
          locationPrefix: String(cfg.locationPrefix || "NONE"),
          sequenceStart: Number(cfg.sequenceStart) || 1,
          sequenceDigits: Number(cfg.sequenceDigits) || 3,
          separator: typeof cfg.separator === "string" ? cfg.separator : "",
        },
        preview: String(raw?.preview || ""),
      };
    },
  });

  const [form, setForm] = useState<SystemIdConfigPayload>(DEFAULT_SYSTEM_ID_CONFIG);
  const [locationMode, setLocationMode] = useState<"NONE" | "AUTO" | "CUSTOM">("NONE");
  const [customLocationPrefix, setCustomLocationPrefix] = useState("");
  const [livePreview, setLivePreview] = useState("");

  useEffect(() => {
    if (!data?.config) return;
    setForm(data.config);
    setLivePreview(data.preview || "");
    const loc = String(data.config.locationPrefix || "NONE").toUpperCase();
    if (loc === "NONE" || loc === "") {
      setLocationMode("NONE");
      setCustomLocationPrefix("");
    } else if (loc === "AUTO") {
      setLocationMode("AUTO");
      setCustomLocationPrefix("");
    } else {
      setLocationMode("CUSTOM");
      setCustomLocationPrefix(loc);
    }
  }, [data]);

  const saveMut = useMutation({
    mutationFn: async () => {
      const effectiveLocationPrefix =
        locationMode === "CUSTOM"
          ? customLocationPrefix.trim().toUpperCase() || "NONE"
          : locationMode;

      const payload: SystemIdConfigPayload = {
        autoGenerate: Boolean(form.autoGenerate),
        companyPrefix: form.companyPrefix.trim().toUpperCase() || "AUTO",
        locationPrefix: effectiveLocationPrefix,
        sequenceStart: Math.max(1, Math.trunc(Number(form.sequenceStart) || 1)),
        sequenceDigits: Math.min(8, Math.max(2, Math.trunc(Number(form.sequenceDigits) || 3))),
        separator: form.separator,
      };
      const res: any = await api.put("/hr/employees/system-id/config", payload);
      return res?.data ?? res;
    },
    onSuccess: (res: any) => {
      if (res?.preview) setLivePreview(String(res.preview));
      qc.invalidateQueries({ queryKey: ["hr-employee-system-id-config"] });
      toast.success(res?.message || "Employee System ID settings updated.");
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to save Employee System ID settings.");
    },
  });

  const computedSample = (() => {
    const comp =
      form.companyPrefix.trim().toUpperCase() === "AUTO" || !form.companyPrefix.trim()
        ? "CMP"
        : form.companyPrefix.trim().toUpperCase().slice(0, 3);
    const loc =
      locationMode === "NONE"
        ? ""
        : locationMode === "AUTO"
        ? "BRN"
        : customLocationPrefix.trim().toUpperCase().slice(0, 3);
    const seq = String(Math.max(1, Number(form.sequenceStart) || 1)).padStart(
      Math.min(8, Math.max(2, Number(form.sequenceDigits) || 3)),
      "0"
    );
    const sep = form.separator || "";
    return loc ? `${comp}${sep}${loc}${sep}${seq}` : `${comp}${sep}${seq}`;
  })();

  return (
    <div className="space-y-6">
      <Card className="border-border/80 rounded-xl shadow-xs">
        <CardHeader className="pb-4 border-b border-border/60">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Hash className="size-4 text-primary" />
                Employee System ID Configuration
              </CardTitle>
              <CardDescription className="text-xs mt-1">
                Configure standardized auto-generated employee codes (company prefix, optional branch prefix, separator, and zero-padded sequence). Existing employee codes remain unchanged.
              </CardDescription>
            </div>
            <Badge variant="outline" className="text-xs font-mono px-3 py-1.5 gap-1.5">
              <Sparkles className="size-3.5 text-primary" />
              Next ID Preview: <strong>{livePreview || computedSample}</strong>
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="pt-5 space-y-6">
          {isLoading ? (
            <div className="py-10 text-center text-sm text-muted-foreground flex items-center justify-center gap-2">
              <Loader2 className="size-4 animate-spin" /> Loading Employee System ID configuration...
            </div>
          ) : isError ? (
            <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm text-destructive">
                <AlertCircle className="size-4 shrink-0" />
                <span>{(error as any)?.message || "Failed to load Employee System ID settings."}</span>
              </div>
              <Button variant="outline" size="sm" className="min-h-11 gap-1.5" onClick={() => refetch()}>
                <RotateCcw className="size-4" /> Retry
              </Button>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between rounded-xl border border-border/70 bg-muted/20 p-4">
                <div className="space-y-0.5 pr-4">
                  <Label htmlFor="sysid-autogenerate" className="text-sm font-semibold text-foreground">
                    Auto-Generate Employee System IDs
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Automatically assign sequential immutable employee codes when creating new employees.
                  </p>
                </div>
                <Switch
                  id="sysid-autogenerate"
                  checked={form.autoGenerate}
                  onCheckedChange={(checked) => setForm((prev) => ({ ...prev, autoGenerate: checked }))}
                  aria-label="Auto-Generate Employee System IDs"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="space-y-1.5">
                  <Label htmlFor="sysid-company-prefix" className="text-sm font-medium">
                    Company Prefix
                  </Label>
                  <Input
                    id="sysid-company-prefix"
                    value={form.companyPrefix}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        companyPrefix: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 10),
                      }))
                    }
                    placeholder="AUTO or e.g. ACM"
                    className="min-h-11 text-base"
                  />
                  <p className="text-xs text-muted-foreground">
                    Use <code className="font-mono">AUTO</code> to derive from your workspace company name, or enter 1–10 characters.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="sysid-location-mode" className="text-sm font-medium">
                    Location / Branch Prefix
                  </Label>
                  <Select
                    value={locationMode}
                    onValueChange={(val: "NONE" | "AUTO" | "CUSTOM") => setLocationMode(val)}
                  >
                    <SelectTrigger id="sysid-location-mode" className="min-h-11 text-base">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NONE">None (Omit location prefix)</SelectItem>
                      <SelectItem value="AUTO">AUTO (Derive from employee branch code/name)</SelectItem>
                      <SelectItem value="CUSTOM">Custom fixed location prefix</SelectItem>
                    </SelectContent>
                  </Select>
                  {locationMode === "CUSTOM" && (
                    <Input
                      aria-label="Custom Location Prefix"
                      value={customLocationPrefix}
                      onChange={(e) =>
                        setCustomLocationPrefix(
                          e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 10)
                        )
                      }
                      placeholder="e.g. BLR, MUM, HQ"
                      className="min-h-11 text-base mt-2"
                    />
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="sysid-seq-start" className="text-sm font-medium">
                    Sequence Start Number
                  </Label>
                  <Input
                    id="sysid-seq-start"
                    type="number"
                    min={1}
                    max={9999999}
                    value={form.sequenceStart}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, sequenceStart: Math.max(1, Number(e.target.value) || 1) }))
                    }
                    className="min-h-11 text-base"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="sysid-seq-digits" className="text-sm font-medium">
                    Sequence Zero-Pad Digits (2–8)
                  </Label>
                  <Input
                    id="sysid-seq-digits"
                    type="number"
                    min={2}
                    max={8}
                    value={form.sequenceDigits}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        sequenceDigits: Math.min(8, Math.max(2, Number(e.target.value) || 3)),
                      }))
                    }
                    className="min-h-11 text-base"
                  />
                </div>

                <div className="space-y-1.5 md:col-span-2 max-w-md">
                  <Label htmlFor="sysid-separator" className="text-sm font-medium">
                    Identifier Separator
                  </Label>
                  <Select
                    value={form.separator === "" ? "__EMPTY__" : form.separator}
                    onValueChange={(val) =>
                      setForm((prev) => ({ ...prev, separator: val === "__EMPTY__" ? "" : val }))
                    }
                  >
                    <SelectTrigger id="sysid-separator" className="min-h-11 text-base">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {SEPARATOR_OPTIONS.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="rounded-xl border border-border/70 bg-muted/20 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-muted-foreground">
                  Format Preview:{" "}
                  <span className="font-mono font-semibold text-foreground text-sm ml-1">
                    {computedSample}
                  </span>
                </div>
                <Button
                  type="button"
                  onClick={() => saveMut.mutate()}
                  disabled={saveMut.isPending}
                  className="min-h-11 gap-2"
                >
                  {saveMut.isPending ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Save className="size-4" />
                  )}
                  Save System ID Settings
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
