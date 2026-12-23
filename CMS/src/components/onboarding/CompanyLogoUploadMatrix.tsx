"use client";

import React, { useRef, useState } from "react";
import { api } from "@/lib/api";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  BrandImageCropDialog,
  autoCropLogoDataUrl,
  type BrandAssetType,
} from "@/components/settings/brand-image-crop-dialog";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  Crop,
  Loader2,
  Moon,
  Sparkles,
  Sun,
  Trash2,
  Upload,
} from "lucide-react";

export interface CompanyLogoSet {
  logoHorizontalLight: string;
  logoHorizontalDark: string;
  logoVerticalLight: string;
  logoVerticalDark: string;
}

interface CompanyLogoUploadMatrixProps {
  logos: CompanyLogoSet;
  onChange: (next: CompanyLogoSet) => void;
}

interface LogoSlotConfig {
  field: keyof CompanyLogoSet;
  assetType: BrandAssetType;
  theme: "light" | "dark";
  orientation: "horizontal" | "vertical";
  label: string;
  ratioHint: string;
  testId: string;
}

const LIGHT_SLOTS: LogoSlotConfig[] = [
  {
    field: "logoHorizontalLight",
    assetType: "logoDark",
    theme: "light",
    orientation: "horizontal",
    label: "Horizontal Logo",
    ratioHint: "540×150 · Sidebar & header",
    testId: "logo-slot-horizontal-light",
  },
  {
    field: "logoVerticalLight",
    assetType: "logoVerticalLight",
    theme: "light",
    orientation: "vertical",
    label: "Vertical Logo",
    ratioHint: "240×300 · Compact & PDF",
    testId: "logo-slot-vertical-light",
  },
];

const DARK_SLOTS: LogoSlotConfig[] = [
  {
    field: "logoHorizontalDark",
    assetType: "logoLight",
    theme: "dark",
    orientation: "horizontal",
    label: "Horizontal Logo",
    ratioHint: "540×150 · Dark sidebar",
    testId: "logo-slot-horizontal-dark",
  },
  {
    field: "logoVerticalDark",
    assetType: "logoVerticalDark",
    theme: "dark",
    orientation: "vertical",
    label: "Vertical Logo",
    ratioHint: "240×300 · Dark compact",
    testId: "logo-slot-vertical-dark",
  },
];

/**
 * 2×2 Company Logo Upload Matrix:
 * - Light Mode (Horizontal + Vertical) on crisp white preview surface
 * - Dark Mode (Horizontal + Vertical) on deep slate preview surface
 * - Built-in Corner-Aware Auto-Crop toggle (ON by default) + interactive Manual Crop dialog.
 */
export function CompanyLogoUploadMatrix({
  logos,
  onChange,
}: CompanyLogoUploadMatrixProps) {
  const [autoCropEnabled, setAutoCropEnabled] = useState(true);
  const [uploadingField, setUploadingField] = useState<keyof CompanyLogoSet | null>(null);
  const [rawSourceCache, setRawSourceCache] = useState<Partial<Record<keyof CompanyLogoSet, string>>>({});
  const [cropState, setCropState] = useState<{
    open: boolean;
    slot: LogoSlotConfig | null;
    sourceDataUrl: string | null;
  }>({ open: false, slot: null, sourceDataUrl: null });

  const fileInputRefs = useRef<Partial<Record<keyof CompanyLogoSet, HTMLInputElement | null>>>({});

  async function uploadDataUrl(slot: LogoSlotConfig, dataUrl: string) {
    setUploadingField(slot.field);
    try {
      const res = await api.post("/workspace/system-settings/brand/upload", {
        assetType: slot.assetType,
        imageDataUrl: dataUrl,
      });
      if (res?.url) {
        onChange({
          ...logos,
          [slot.field]: res.url,
        });
      }
    } catch (err: any) {
      toast.error(err?.message || `Failed to upload ${slot.label.toLowerCase()}.`);
    } finally {
      setUploadingField(null);
    }
  }

  async function handleFileSelected(
    slot: LogoSlotConfig,
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please choose a PNG, JPG, WEBP, or SVG logo image.");
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      toast.error("Logo file must be 4 MB or smaller.");
      return;
    }

    const rawDataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("Could not read logo image."));
      reader.readAsDataURL(file);
    }).catch((err) => {
      toast.error(err?.message || "Could not read logo image.");
      return "";
    });

    if (fileInputRefs.current[slot.field]) {
      fileInputRefs.current[slot.field]!.value = "";
    }
    if (!rawDataUrl) return;

    // Cache original source so user can re-crop later without quality loss
    setRawSourceCache((prev) => ({ ...prev, [slot.field]: rawDataUrl }));

    if (autoCropEnabled) {
      setUploadingField(slot.field);
      const cropped = await autoCropLogoDataUrl(rawDataUrl, slot.assetType);
      await uploadDataUrl(slot, cropped);
    } else {
      setCropState({
        open: true,
        slot,
        sourceDataUrl: rawDataUrl,
      });
    }
  }

  function handleOpenManualCrop(slot: LogoSlotConfig) {
    const source = rawSourceCache[slot.field] || logos[slot.field];
    if (!source) return;
    setCropState({
      open: true,
      slot,
      sourceDataUrl: source,
    });
  }

  function handleClearSlot(slot: LogoSlotConfig) {
    onChange({
      ...logos,
      [slot.field]: "",
    });
    setRawSourceCache((prev) => {
      const next = { ...prev };
      delete next[slot.field];
      return next;
    });
  }

  function renderSlot(slot: LogoSlotConfig) {
    const value = logos[slot.field];
    const isUploading = uploadingField === slot.field;
    const isDark = slot.theme === "dark";
    const isVertical = slot.orientation === "vertical";

    return (
      <div
        key={slot.field}
        className="space-y-1.5"
        data-testid={slot.testId}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
            {slot.label}
          </span>
          <span className="text-[10px] text-zinc-400 dark:text-zinc-500">
            {isVertical ? "4:5" : "16:5"}
          </span>
        </div>

        <input
          ref={(el) => {
            fileInputRefs.current[slot.field] = el;
          }}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/svg+xml"
          onChange={(e) => handleFileSelected(slot, e)}
          className="hidden"
          data-testid={`${slot.testId}-input`}
        />

        <div
          role="button"
          tabIndex={0}
          onClick={() => !isUploading && fileInputRefs.current[slot.field]?.click()}
          onKeyDown={(e) => {
            if ((e.key === "Enter" || e.key === " ") && !isUploading) {
              e.preventDefault();
              fileInputRefs.current[slot.field]?.click();
            }
          }}
          className={cn(
            "group relative rounded-xl border border-dashed transition-all cursor-pointer overflow-hidden flex flex-col items-center justify-center p-2.5",
            isVertical ? "h-[92px]" : "h-[76px]",
            isDark
              ? "bg-[#0F131B] border-zinc-700/80 hover:border-zinc-500 text-zinc-300"
              : "bg-white border-zinc-300/90 hover:border-zinc-500 text-zinc-500"
          )}
        >
          {value ? (
            <img
              src={value}
              alt={`${slot.theme === "dark" ? "Dark" : "Light"} ${slot.label}`}
              className="max-h-full max-w-full object-contain"
              data-testid={`${slot.testId}-preview`}
            />
          ) : (
            <div className="flex flex-col items-center justify-center gap-1 text-center">
              <Upload
                className={cn(
                  "size-4 transition-transform group-hover:-translate-y-0.5",
                  isDark ? "text-zinc-400" : "text-zinc-400"
                )}
              />
              <span
                className={cn(
                  "text-[11px] font-medium leading-tight",
                  isDark ? "text-zinc-300" : "text-zinc-600"
                )}
              >
                Upload {isVertical ? "vertical" : "horizontal"}
              </span>
              <span
                className={cn(
                  "text-[10px] leading-none",
                  isDark ? "text-zinc-500" : "text-zinc-400"
                )}
              >
                {slot.ratioHint}
              </span>
            </div>
          )}

          {isUploading && (
            <div
              className={cn(
                "absolute inset-0 flex flex-col items-center justify-center gap-1 text-[11px] font-medium",
                isDark ? "bg-[#0F131B]/85 text-white" : "bg-white/85 text-zinc-900"
              )}
            >
              <Loader2 className="size-4 animate-spin" />
              <span>{autoCropEnabled ? "Auto-cropping…" : "Uploading…"}</span>
            </div>
          )}
        </div>

        {/* Action Strip */}
        <div className="flex items-center justify-between gap-2 text-[11px] min-h-[20px]">
          {value ? (
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={isUploading}
                onClick={() => handleOpenManualCrop(slot)}
                className="inline-flex items-center gap-1 font-medium text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white cursor-pointer"
                data-testid={`${slot.testId}-crop-btn`}
              >
                <Crop className="size-3" />
                Crop
              </button>
              <button
                type="button"
                disabled={isUploading}
                onClick={() => fileInputRefs.current[slot.field]?.click()}
                className="font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                data-testid={`${slot.testId}-replace-btn`}
              >
                Replace
              </button>
              <button
                type="button"
                disabled={isUploading}
                onClick={() => handleClearSlot(slot)}
                className="inline-flex items-center gap-0.5 font-medium text-zinc-500 hover:text-destructive cursor-pointer"
                data-testid={`${slot.testId}-delete-btn`}
              >
                <Trash2 className="size-3" />
                Delete
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={isUploading}
              onClick={() => fileInputRefs.current[slot.field]?.click()}
              className="font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              data-testid={`${slot.testId}-upload-btn`}
            >
              Choose file
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3" data-testid="company-logo-upload-matrix">
      {/* Header + Auto-Crop Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Label className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
            Company logos (Light &amp; Dark · Horizontal &amp; Vertical)
          </Label>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
            PNG, SVG, JPG or WEBP · Max 4 MB each. Used across sidebars, payslips &amp; portals.
          </p>
        </div>

        <label
          className="inline-flex items-center gap-2 rounded-full border border-zinc-200/90 dark:border-zinc-800 bg-zinc-50/90 dark:bg-zinc-900/70 px-3 py-1.5 cursor-pointer select-none"
          data-testid="logo-autocrop-toggle-wrap"
        >
          <Sparkles className="size-3.5 text-zinc-700 dark:text-zinc-300" />
          <span className="text-[11px] font-semibold text-zinc-800 dark:text-zinc-200">
            Auto-crop
          </span>
          <Switch
            checked={autoCropEnabled}
            onCheckedChange={setAutoCropEnabled}
            aria-label="Auto-crop uploaded company logos"
            data-testid="logo-autocrop-toggle"
          />
        </label>
      </div>

      {/* 2-Column Theme Matrix: Light Mode | Dark Mode */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {/* LIGHT MODE GROUP */}
        <div className="rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-[#FAFAFB] dark:bg-zinc-900/40 p-3.5 space-y-3">
          <div className="flex items-center gap-2 pb-2 border-b border-dashed border-zinc-200/80 dark:border-zinc-800">
            <span className="size-6 rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200/90 dark:border-zinc-700 flex items-center justify-center text-amber-500">
              <Sun className="size-3.5" />
            </span>
            <div>
              <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 leading-tight truncate">
                Light Mode
              </p>
              <p className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate">
                For light surfaces &amp; PDFs
              </p>
            </div>
          </div>
          <div className="space-y-3">
            {LIGHT_SLOTS.map(renderSlot)}
          </div>
        </div>

        {/* DARK MODE GROUP */}
        <div className="rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-[#FAFAFB] dark:bg-zinc-900/40 p-3.5 space-y-3">
          <div className="flex items-center gap-2 pb-2 border-b border-dashed border-zinc-200/80 dark:border-zinc-800">
            <span className="size-6 rounded-lg bg-zinc-900 dark:bg-zinc-800 border border-zinc-800 dark:border-zinc-700 flex items-center justify-center text-sky-300">
              <Moon className="size-3.5" />
            </span>
            <div>
              <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 leading-tight truncate">
                Dark Mode
              </p>
              <p className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate">
                For dark sidebars &amp; headers
              </p>
            </div>
          </div>
          <div className="space-y-3">
            {DARK_SLOTS.map(renderSlot)}
          </div>
        </div>
      </div>

      {/* Interactive Manual Crop & Auto-Fit Dialog */}
      {cropState.slot && (
        <BrandImageCropDialog
          open={cropState.open}
          assetType={cropState.slot.assetType}
          sourceDataUrl={cropState.sourceDataUrl}
          isUploading={uploadingField === cropState.slot.field}
          onClose={() => setCropState({ open: false, slot: null, sourceDataUrl: null })}
          onConfirm={async (croppedDataUrl) => {
            const activeSlot = cropState.slot!;
            await uploadDataUrl(activeSlot, croppedDataUrl);
            setCropState({ open: false, slot: null, sourceDataUrl: null });
          }}
        />
      )}
    </div>
  );
}
