'use client';

import React, { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export type BrandAssetType =
  | "logoDark"
  | "logoLight"
  | "logoVerticalLight"
  | "logoVerticalDark"
  | "favicon";

export interface BrandAssetSpec {
  outputWidth: number;
  outputHeight: number;
  previewWidth: number;
  previewHeight: number;
  isDarkCanvas: boolean;
  orientation: "horizontal" | "vertical" | "square";
  title: string;
}

export const BRAND_ASSET_SPECS: Record<BrandAssetType, BrandAssetSpec> = {
  logoDark: {
    outputWidth: 540,
    outputHeight: 150,
    previewWidth: 420,
    previewHeight: 117,
    isDarkCanvas: false,
    orientation: "horizontal",
    title: "Crop & Fit Horizontal Logo (Light Mode)",
  },
  logoLight: {
    outputWidth: 540,
    outputHeight: 150,
    previewWidth: 420,
    previewHeight: 117,
    isDarkCanvas: true,
    orientation: "horizontal",
    title: "Crop & Fit Horizontal Logo (Dark Mode)",
  },
  logoVerticalLight: {
    outputWidth: 240,
    outputHeight: 300,
    previewWidth: 192,
    previewHeight: 240,
    isDarkCanvas: false,
    orientation: "vertical",
    title: "Crop & Fit Vertical Logo (Light Mode)",
  },
  logoVerticalDark: {
    outputWidth: 240,
    outputHeight: 300,
    previewWidth: 192,
    previewHeight: 240,
    isDarkCanvas: true,
    orientation: "vertical",
    title: "Crop & Fit Vertical Logo (Dark Mode)",
  },
  favicon: {
    outputWidth: 128,
    outputHeight: 128,
    previewWidth: 220,
    previewHeight: 220,
    isDarkCanvas: false,
    orientation: "square",
    title: "Crop & Fit Favicon (Square Icon)",
  },
};

/**
 * Corner-aware bounding-box detection:
 * - If image corners are transparent, trims transparent padding ONLY (preserves pure-white dark-mode logos!).
 * - If corners are solid near-white, trims near-white background padding.
 * - If corners are solid near-black, trims near-black background padding.
 */
function detectArtworkBounds(
  data: Uint8ClampedArray,
  width: number,
  height: number
): { minX: number; minY: number; maxX: number; maxY: number } | null {
  const sampleAt = (x: number, y: number) => {
    const idx = (y * width + x) * 4;
    return { r: data[idx], g: data[idx + 1], b: data[idx + 2], a: data[idx + 3] };
  };

  const corners = [
    sampleAt(0, 0),
    sampleAt(Math.max(0, width - 1), 0),
    sampleAt(0, Math.max(0, height - 1)),
    sampleAt(Math.max(0, width - 1), Math.max(0, height - 1)),
  ];

  const transparentCorners = corners.filter((c) => c.a < 20).length >= 2;
  const whiteCorners =
    !transparentCorners &&
    corners.filter((c) => c.a >= 235 && c.r > 240 && c.g > 240 && c.b > 240).length >= 3;
  const blackCorners =
    !transparentCorners &&
    corners.filter((c) => c.a >= 235 && c.r < 24 && c.g < 24 && c.b < 24).length >= 3;

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let py = 0; py < height; py++) {
    for (let px = 0; px < width; px++) {
      const idx = (py * width + px) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const a = data[idx + 3];

      let isBg = a < 15;
      if (!isBg && whiteCorners && r > 242 && g > 242 && b > 242 && a > 235) {
        isBg = true;
      } else if (!isBg && blackCorners && r < 22 && g < 22 && b < 22 && a > 235) {
        isBg = true;
      }

      if (!isBg) {
        if (px < minX) minX = px;
        if (py < minY) minY = py;
        if (px > maxX) maxX = px;
        if (py > maxY) maxY = py;
      }
    }
  }

  if (maxX <= minX || maxY <= minY) return null;
  return { minX, minY, maxX, maxY };
}

/**
 * Pure client-side Canvas Auto-Crop helper.
 * Trims surrounding whitespace / transparent margins using corner-aware detection
 * and centers the logo cleanly into the target Horizontal (540x150), Vertical (240x300),
 * or Square (128x128) PNG canvas with an 8% breathing margin.
 */
export async function autoCropLogoDataUrl(
  sourceDataUrl: string,
  assetType: BrandAssetType
): Promise<string> {
  const spec = BRAND_ASSET_SPECS[assetType];
  return new Promise<string>((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const srcW = Math.max(1, img.naturalWidth || img.width);
        const srcH = Math.max(1, img.naturalHeight || img.height);
        const tmp = document.createElement("canvas");
        tmp.width = srcW;
        tmp.height = srcH;
        const tctx = tmp.getContext("2d");
        if (!tctx) {
          resolve(sourceDataUrl);
          return;
        }
        tctx.drawImage(img, 0, 0, srcW, srcH);

        let sx = 0;
        let sy = 0;
        let sw = srcW;
        let sh = srcH;
        try {
          const imgData = tctx.getImageData(0, 0, srcW, srcH);
          const bounds = detectArtworkBounds(imgData.data, srcW, srcH);
          if (bounds) {
            sx = bounds.minX;
            sy = bounds.minY;
            sw = bounds.maxX - bounds.minX + 1;
            sh = bounds.maxY - bounds.minY + 1;
          }
        } catch {
          // Fallback to full source bounds if canvas is tainted
        }

        const out = document.createElement("canvas");
        out.width = spec.outputWidth;
        out.height = spec.outputHeight;
        const ctx = out.getContext("2d");
        if (!ctx) {
          resolve(sourceDataUrl);
          return;
        }

        const padX = Math.round(spec.outputWidth * 0.06);
        const padY = Math.round(spec.outputHeight * 0.08);
        const availW = spec.outputWidth - padX * 2;
        const availH = spec.outputHeight - padY * 2;
        const scale = Math.min(availW / sw, availH / sh);
        const drawW = Math.max(1, Math.round(sw * scale));
        const drawH = Math.max(1, Math.round(sh * scale));
        const dx = Math.round((spec.outputWidth - drawW) / 2);
        const dy = Math.round((spec.outputHeight - drawH) / 2);

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(tmp, sx, sy, sw, sh, dx, dy, drawW, drawH);
        resolve(out.toDataURL("image/png"));
      } catch {
        resolve(sourceDataUrl);
      }
    };
    img.onerror = () => resolve(sourceDataUrl);
    img.src = sourceDataUrl;
  });
}

interface BrandImageCropDialogProps {
  open: boolean;
  assetType: BrandAssetType;
  sourceDataUrl: string | null;
  isUploading?: boolean;
  onClose: () => void;
  onConfirm: (croppedDataUrl: string) => void;
}

/**
 * Interactive Canvas Cropper + Corner-Aware Auto-Trim for Horizontal (540x150),
 * Vertical (240x300), and Favicon (128x128) brand logos.
 */
export function BrandImageCropDialog({
  open,
  assetType,
  sourceDataUrl,
  isUploading = false,
  onClose,
  onConfirm,
}: BrandImageCropDialogProps) {
  const spec = BRAND_ASSET_SPECS[assetType] || BRAND_ASSET_SPECS.logoDark;
  const { outputWidth, outputHeight, previewWidth, previewHeight, isDarkCanvas, title } = spec;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const [zoom, setZoom] = useState(1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef({ x: 0, y: 0, ox: 0, oy: 0 });
  const [imgLoaded, setImgLoaded] = useState(false);

  useEffect(() => {
    if (!sourceDataUrl || !open) {
      setImgLoaded(false);
      return;
    }
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      imgRef.current = img;
      setZoom(1);
      setOffsetX(0);
      setOffsetY(0);
      setImgLoaded(true);
    };
    img.src = sourceDataUrl;
  }, [sourceDataUrl, open]);

  useEffect(() => {
    if (!imgLoaded || !imgRef.current || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const img = imgRef.current;
    const baseScale = Math.min(canvas.width / img.width, canvas.height / img.height);
    const drawW = img.width * baseScale * zoom;
    const drawH = img.height * baseScale * zoom;
    const x = (canvas.width - drawW) / 2 + offsetX;
    const y = (canvas.height - drawH) / 2 + offsetY;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, x, y, drawW, drawH);
  }, [imgLoaded, zoom, offsetX, offsetY, assetType]);

  // Corner-aware Auto-Trim so transparent or solid margins trim cleanly for BOTH light & dark logos
  const handleAutoFit = () => {
    const img = imgRef.current;
    if (!img) return;
    const tmp = document.createElement("canvas");
    tmp.width = img.width;
    tmp.height = img.height;
    const tctx = tmp.getContext("2d");
    if (!tctx) return;
    tctx.drawImage(img, 0, 0);

    let bounds: { minX: number; minY: number; maxX: number; maxY: number } | null = null;
    try {
      const { data, width, height } = tctx.getImageData(0, 0, tmp.width, tmp.height);
      bounds = detectArtworkBounds(data, width, height);
    } catch {
      bounds = null;
    }

    if (!bounds) {
      setZoom(1.15);
      setOffsetX(0);
      setOffsetY(0);
      return;
    }

    const contentW = bounds.maxX - bounds.minX + 1;
    const contentH = bounds.maxY - bounds.minY + 1;
    const contentCenterX = bounds.minX + contentW / 2;
    const contentCenterY = bounds.minY + contentH / 2;

    const baseScale = Math.min(previewWidth / img.width, previewHeight / img.height);
    const targetScale = Math.min((previewWidth * 0.88) / contentW, (previewHeight * 0.84) / contentH);
    const nextZoom = Math.min(3, Math.max(0.8, Number((targetScale / baseScale).toFixed(2))));

    const shiftX = (img.width / 2 - contentCenterX) * baseScale * nextZoom;
    const shiftY = (img.height / 2 - contentCenterY) * baseScale * nextZoom;

    setZoom(nextZoom);
    setOffsetX(Math.round(shiftX));
    setOffsetY(Math.round(shiftY));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    setIsDragging(true);
    dragStartRef.current = { x: e.clientX, y: e.clientY, ox: offsetX, oy: offsetY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDragging) return;
    setOffsetX(dragStartRef.current.ox + (e.clientX - dragStartRef.current.x));
    setOffsetY(dragStartRef.current.oy + (e.clientY - dragStartRef.current.y));
  };

  const handlePointerUp = () => {
    setIsDragging(false);
  };

  const handleConfirmCrop = () => {
    if (!imgRef.current) return;
    const out = document.createElement("canvas");
    out.width = outputWidth;
    out.height = outputHeight;
    const ctx = out.getContext("2d");
    if (!ctx) return;

    const img = imgRef.current;
    const scaleFactor = outputWidth / previewWidth;
    const baseScale = Math.min(outputWidth / img.width, outputHeight / img.height);
    const drawW = img.width * baseScale * zoom;
    const drawH = img.height * baseScale * zoom;
    const x = (outputWidth - drawW) / 2 + offsetX * scaleFactor;
    const y = (outputHeight - drawH) / 2 + offsetY * scaleFactor;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, x, y, drawW, drawH);

    onConfirm(out.toDataURL("image/png"));
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-base font-bold flex items-center gap-2">
            <i className="ph ph-crop text-primary" />
            {title}
          </DialogTitle>
          <DialogDescription className="text-xs">
            Drag to reposition and use Zoom or Auto-Fit to trim extra whitespace cleanly ({outputWidth}×{outputHeight}px).
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="flex justify-center">
            <div
              className={`rounded-xl border-2 border-dashed border-primary/50 overflow-hidden shadow-inner ${
                isDarkCanvas ? "bg-slate-950" : "bg-white"
              }`}
              style={{ width: previewWidth, height: previewHeight }}
            >
              <canvas
                ref={canvasRef}
                width={previewWidth}
                height={previewHeight}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className="block cursor-grab active:cursor-grabbing touch-none"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-foreground">Zoom: {Math.round(zoom * 100)}%</span>
              <div className="flex items-center gap-1.5">
                <Button type="button" size="xs" variant="outline" onClick={handleAutoFit} className="gap-1">
                  <i className="ph ph-magic-wand" />
                  Auto-Fit Logo
                </Button>
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  onClick={() => {
                    setZoom(1);
                    setOffsetX(0);
                    setOffsetY(0);
                  }}
                >
                  Reset
                </Button>
              </div>
            </div>
            <input
              type="range"
              min={0.5}
              max={3}
              step={0.05}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="w-full accent-primary cursor-pointer"
            />
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={isUploading}>
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={isUploading || !imgLoaded}
            onClick={handleConfirmCrop}
            className="bg-primary hover:bg-primary/90 text-primary-foreground gap-1.5"
          >
            <i className={isUploading ? "ph ph-spinner-gap animate-spin" : "ph ph-check-circle"} />
            Crop &amp; Upload
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
