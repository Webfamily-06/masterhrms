import React, { useState, useEffect } from "react";
import { X, Loader2, Sun, Moon, Search } from "lucide-react";
import {
  CanonicalFileIcon,
  FolderIcon,
  PdfIcon,
  resolveCanonicalFileKind,
} from "@/components/ui/document-export-icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AnimatedFileUpload } from "@/components/file-upload";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { toast } from "sonner";

interface MediaFileAsset {
  id: string;
  url: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  folder: string;
  createdAt: string;
}

interface MediaImageUploaderProps {
  label: string;
  description?: string;
  currentUrl?: string;
  currentMediaId?: string | null;
  folder?: string;
  previewBg?: "light" | "dark" | "checker";
  recommendedDims?: string;
  hasCustomOverride?: boolean;
  canRemove?: boolean;
  dataTestId?: string;
  onUploaded: (media: { id: string; url: string; fileName: string }) => void;
  onRemove?: () => void;
}

export function MediaImageUploader({
  label,
  description,
  currentUrl,
  currentMediaId,
  folder = "system/branding",
  previewBg: initialBg = "light",
  recommendedDims = "SVG, PNG or WebP with transparent background",
  hasCustomOverride,
  canRemove,
  dataTestId,
  onUploaded,
  onRemove,
}: MediaImageUploaderProps) {
  const [previewBg, setPreviewBg] = useState<"light" | "dark" | "checker">(initialBg);
  const [localPreview, setLocalPreview] = useState<string | null>(null);
  const [isGalleryOpen, setIsGalleryOpen] = useState(false);
  const [gallerySearch, setGallerySearch] = useState("");

  useEffect(() => {
    if (!currentUrl) {
      setLocalPreview(null);
    }
  }, [currentUrl]);

  const displayUrl = localPreview || currentUrl;

  // Query media gallery files on demand when dialog opens
  const { data: mediaAssets = [], isLoading: isLoadingGallery, refetch: refetchGallery } = useQuery<MediaFileAsset[]>({
    queryKey: ["media-selector-list"],
    queryFn: async () => {
      try {
        const res = await api.get("/v1/media");
        return Array.isArray(res) ? res : [];
      } catch {
        return [];
      }
    },
    enabled: isGalleryOpen,
  });

  const filteredAssets = mediaAssets.filter((asset) => {
    if (!gallerySearch) return true;
    return asset.fileName.toLowerCase().includes(gallerySearch.toLowerCase()) ||
      asset.folder.toLowerCase().includes(gallerySearch.toLowerCase());
  });

  async function handleFileSelected(file: File, onProgress?: (fraction: number) => void) {
    if (!file) return;

    const localUrl = URL.createObjectURL(file);
    setLocalPreview(localUrl);
    onProgress?.(0.2);

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("folder", folder);

      const res = await api.upload<{
        id: string;
        url: string;
        fileName: string;
      }>("/v1/media/upload", formData);
      onProgress?.(0.9);
      const uploaded = (res as any)?.data || res;

      if (!uploaded?.url) {
        throw new Error("Upload succeeded but no file URL was returned");
      }

      onProgress?.(1);
      toast.success(`${label} uploaded and selected`);
      setLocalPreview(uploaded.url);
      onUploaded({
        id: uploaded.id,
        url: uploaded.url,
        fileName: uploaded.fileName,
      });
      if (isGalleryOpen) {
        refetchGallery();
        window.setTimeout(() => setIsGalleryOpen(false), 700);
      }
      return uploaded;
    } catch (err: any) {
      toast.error(err.message || "Failed to upload image");
      setLocalPreview(null);
      throw err;
    }
  }

  function handleSelectFromGallery(asset: MediaFileAsset) {
    setLocalPreview(asset.url);
    onUploaded({
      id: asset.id,
      url: asset.url,
      fileName: asset.fileName,
    });
    setIsGalleryOpen(false);
    toast.success(`Selected "${asset.fileName}" from Media Gallery`);
  }

  return (
    <div
      data-testid={dataTestId}
      className="flex flex-col justify-between gap-3 p-4 rounded-xl border border-border/80 bg-card/60 transition-all hover:border-primary/40 min-w-0 overflow-hidden h-full"
    >
      <div className="flex items-start justify-between gap-2 min-w-0">
        <div className="min-w-0 flex-1">
          <h4 className="text-sm font-semibold text-foreground leading-snug truncate">
            {label}
          </h4>
          {description && (
            <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed line-clamp-2 min-h-[2.25rem]">
              {description}
            </p>
          )}
        </div>
        {currentMediaId && (
          <span className="text-[10px] font-mono text-muted-foreground shrink-0 bg-muted/60 px-1.5 py-0.5 rounded">
            #{currentMediaId.substring(0, 6)}
          </span>
        )}
      </div>

      {/* Live Brand Preview Banner (shown when an asset is active) */}
      {displayUrl && (
        <div
          className={`relative border rounded-lg p-3 h-[92px] w-full flex items-center justify-center overflow-hidden transition-all border-border ${
            previewBg === "dark"
              ? "bg-slate-950 text-slate-100"
              : previewBg === "checker"
              ? "bg-[linear-gradient(45deg,#f1f5f9_25%,transparent_25%),linear-gradient(-45deg,#f1f5f9_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#f1f5f9_75%),linear-gradient(-45deg,transparent_75%,#f1f5f9_75%)] bg-[size:16px_16px] bg-[position:0_0,0_8px,8px_-8px,-8px_0]"
              : "bg-white text-slate-900"
          }`}
        >
          <img
            src={displayUrl}
            alt={label}
            className="max-h-14 max-w-full w-auto object-contain"
          />
          <div className="absolute top-2 right-2 flex items-center gap-0.5 bg-background/85 backdrop-blur-md rounded-md p-0.5 border shadow-xs z-10">
            <button
              type="button"
              title="Light background"
              onClick={() => setPreviewBg("light")}
              className={`p-1 rounded cursor-pointer ${previewBg === "light" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
            >
              <Sun className="size-3" />
            </button>
            <button
              type="button"
              title="Dark background"
              onClick={() => setPreviewBg("dark")}
              className={`p-1 rounded cursor-pointer ${previewBg === "dark" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
            >
              <Moon className="size-3" />
            </button>
          </div>
        </div>
      )}

      {/* Starloom Animated Cloud Dropzone */}
      <AnimatedFileUpload
        variant="compact"
        title={displayUrl ? `Replace ${label}` : `Upload ${label}`}
        subtitle={recommendedDims}
        badgeLabel="Brand Asset"
        accept="image/png,image/jpeg,image/webp,image/svg+xml,image/x-icon"
        multiple={false}
        inputTestId={dataTestId ? `${dataTestId}-input` : undefined}
        onUploadFile={(file, onProgress) => handleFileSelected(file, onProgress)}
      />

      {/* Action Buttons — clean flex-wrap with zero horizontal overflow */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 min-w-0">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="text-xs h-8 px-2.5 shrink-0"
          onClick={() => setIsGalleryOpen(true)}
        >
          <FolderIcon className="size-3.5 mr-1.5" />
          Browse Gallery
        </Button>

        {displayUrl && onRemove && (canRemove ?? (hasCustomOverride ?? true)) && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-xs h-8 px-2 text-destructive hover:text-destructive hover:bg-destructive/10 shrink-0"
            onClick={() => {
              setLocalPreview(null);
              onRemove();
            }}
          >
            <X className="size-3.5 mr-1" /> Remove
          </Button>
        )}
      </div>

      {/* Restrained Media Gallery Selector Modal */}
      <Dialog open={isGalleryOpen} onOpenChange={setIsGalleryOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col p-6">
          <DialogHeader className="pb-3 border-b">
            <DialogTitle className="text-base font-bold text-foreground flex items-center justify-between">
              <span>Select from Media Gallery</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Choose an existing authoritative MediaFile reference or upload a new file.
            </DialogDescription>
          </DialogHeader>

          <div className="pt-2 space-y-3">
            <AnimatedFileUpload
              variant="compact"
              title="Upload new media asset"
              subtitle="PNG, JPG, WebP, SVG, ICO or PDF"
              accept="image/png,image/jpeg,image/webp,image/svg+xml,image/x-icon,application/pdf"
              multiple={false}
              onUploadFile={(file, onProgress) => handleFileSelected(file, onProgress)}
            />
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-2.5 size-3.5 text-muted-foreground pointer-events-none" />
              <Input
                id="media-gallery-search"
                name="mediaGallerySearch"
                aria-label="Search assets by file name"
                placeholder="Search assets by file name..."
                value={gallerySearch}
                onChange={(e) => setGallerySearch(e.target.value)}
                className="pl-8 text-xs h-8"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto min-h-[220px] max-h-[380px] pt-3 pr-1">
            {isLoadingGallery ? (
              <div className="flex items-center justify-center p-12 text-muted-foreground gap-2">
                <Loader2 className="size-5 animate-spin" />
                <span className="text-xs">Loading media assets...</span>
              </div>
            ) : filteredAssets.length === 0 ? (
              <div className="border border-dashed rounded-lg p-10 text-center text-muted-foreground">
                <p className="text-xs font-medium">No media assets found</p>
                <p className="text-[11px] mt-1">Upload a new file above to select it.</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {filteredAssets.map((asset) => {
                  const isSelected = currentMediaId === asset.id;
                  const isImage = asset.mimeType.startsWith("image/");
                  return (
                    <div
                      key={asset.id}
                      onClick={() => handleSelectFromGallery(asset)}
                      className={`group cursor-pointer rounded-lg border p-2 flex flex-col justify-between transition-all hover:border-primary/50 hover:bg-muted/30 ${
                        isSelected ? "border-primary ring-1 ring-primary bg-primary/5" : ""
                      }`}
                    >
                      <div className="h-24 rounded bg-muted/40 flex items-center justify-center overflow-hidden mb-2">
                        {isImage ? (
                          <img
                            src={asset.url}
                            alt={asset.fileName}
                            className="max-h-full max-w-full object-contain"
                          />
                        ) : (() => {
                          const kind =
                            resolveCanonicalFileKind(asset.fileName) ||
                            resolveCanonicalFileKind(asset.mimeType);
                          return (
                            <div className="flex flex-col items-center justify-center gap-1">
                              {kind ? (
                                <CanonicalFileIcon kind={kind} className="size-9" />
                              ) : (
                                <PdfIcon className="size-9" />
                              )}
                              <span className="text-[10px] font-mono font-bold uppercase text-muted-foreground">
                                {kind === "excel"
                                  ? asset.fileName.toLowerCase().endsWith(".csv")
                                    ? "CSV"
                                    : "EXCEL"
                                  : kind === "doc"
                                  ? "DOCX"
                                  : kind === "folder"
                                  ? "FOLDER"
                                  : "PDF"}
                              </span>
                            </div>
                          );
                        })()}
                      </div>
                      <div className="space-y-0.5">
                        <p className="text-xs font-medium truncate text-foreground" title={asset.fileName}>
                          {asset.fileName}
                        </p>
                        <p className="text-[10px] text-muted-foreground">
                          {(asset.fileSize / 1024).toFixed(1)} KB • {asset.folder}
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant={isSelected ? "default" : "outline"}
                        size="sm"
                        className="w-full text-[11px] h-7 mt-2"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelectFromGallery(asset);
                        }}
                      >
                        {isSelected ? "Current" : "Select"}
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
