'use client';

import { Label } from "@/components/ui/label";
import { AnimatedFileUpload } from "@/components/file-upload";
import { api } from "@/lib/api";
import { FileText, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import {
  CanonicalFileIcon,
  resolveCanonicalFileKind,
} from "@/components/ui/document-export-icons";

interface LifecycleDocumentFieldProps {
  label?: string;
  folder?: string;
  documentUrl: string;
  documentName?: string;
  onChange: (url: string, name: string) => void;
  placeholder?: string;
}

export function isImageFile(url?: string | null, name?: string | null): boolean {
  const target = (name || url || "").toLowerCase();
  return (
    target.startsWith("data:image/") ||
    /\.(png|jpe?g|gif|webp|svg|bmp)(\?.*)?$/.test(target)
  );
}

export function LifecycleDocumentField({
  label = "Document",
  folder = "tenant/documents",
  documentUrl,
  documentName = "",
  onChange,
  placeholder = "Drop or browse document file...",
}: LifecycleDocumentFieldProps) {
  const displayName =
    documentName ||
    (documentUrl
      ? documentUrl.startsWith("data:")
        ? "Uploaded image"
        : documentUrl.split("/").pop()?.split("?")[0] || documentUrl
      : "");

  const handleUploadFile = async (file: File, onProgress: (fraction: number) => void) => {
    onProgress(0.18);
    const formData = new FormData();
    formData.append("file", file);
    formData.append("folder", folder);
    formData.append("tags", "lifecycle,document");

    const data: any = await api.upload("/v1/media/upload", formData);
    onProgress(0.92);
    const url = data?.url || data?.data?.url || data?.fileUrl || "";
    if (!url) {
      throw new Error("Server did not return a stored media URL.");
    }
    onProgress(1);
    onChange(url, file.name);
    toast.success(`${file.name} uploaded and saved to Media Storage.`);
    return { url };
  };

  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <AnimatedFileUpload
        variant="compact"
        title={label}
        subtitle="Images, PDF, DOC, XLSX or CSV"
        hintTitle={placeholder}
        accept="image/*,.pdf,.doc,.docx,.xlsx,.csv,.txt"
        multiple={false}
        currentFileName={displayName || null}
        currentFileUrl={documentUrl || null}
        onClearCurrent={() => onChange("", "")}
        onUploadFile={handleUploadFile}
      />

      {documentUrl && (
        <div className="mt-2">
          {isImageFile(documentUrl, displayName) ? (
            <a
              href={documentUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block rounded-lg border border-border/80 overflow-hidden bg-muted/20 hover:opacity-90 transition-opacity"
            >
              <img
                src={documentUrl}
                alt={displayName || "Attachment preview"}
                className="h-20 w-auto max-w-[180px] object-cover"
              />
            </a>
          ) : (
            <a
              href={documentUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg border border-border/80 bg-muted/30 px-3 py-1.5 text-xs font-medium text-primary hover:bg-muted/60 transition-colors"
            >
              {(() => {
                const kind =
                  resolveCanonicalFileKind(displayName) ||
                  resolveCanonicalFileKind(documentUrl);
                return kind ? (
                  <CanonicalFileIcon kind={kind} className="h-4 w-4 shrink-0" />
                ) : (
                  <FileText className="h-3.5 w-3.5" />
                );
              })()}
              <span className="truncate max-w-[220px]">{displayName}</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
      )}
    </div>
  );
}

export function DocumentPreviewBlock({
  url,
  name,
  label = "Document",
}: {
  url?: string | null;
  name?: string | null;
  label?: string;
}) {
  if (!url) return null;
  const displayName =
    name ||
    (url.startsWith("data:") ? "Attached File" : url.split("/").pop()?.split("?")[0] || "View Document");

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <FileText className="h-3.5 w-3.5" />
        <span>{label}</span>
      </div>
      {isImageFile(url, displayName) ? (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="block rounded-xl border border-border/80 overflow-hidden bg-muted/10 hover:opacity-95 transition-opacity max-w-sm"
        >
          <img
            src={url}
            alt={displayName}
            className="w-full max-h-48 object-contain bg-white"
          />
        </a>
      ) : (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-lg border border-border/80 bg-muted/30 px-3 py-2 text-xs font-medium text-primary hover:bg-muted/50 transition-colors"
        >
          {(() => {
            const kind =
              resolveCanonicalFileKind(displayName) ||
              resolveCanonicalFileKind(url);
            return kind ? (
              <CanonicalFileIcon kind={kind} className="h-4 w-4 shrink-0" />
            ) : (
              <FileText className="h-4 w-4" />
            );
          })()}
          <span>{displayName}</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      )}
    </div>
  );
}
