import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Authoritative Master HRMS File, Export & Folder Icon paths.
 * Served directly from `CMS/public/` (mirrored from workspace `public/`):
 * - excel  -> `/excel.svg`
 * - pdf    -> `/pdf.svg`
 * - folder -> `/FILE-MANAGER/Folder Open.ico`
 * - doc    -> `/FILE-MANAGER/docx_icon.svg`
 */
export const CANONICAL_FILE_ICON_PATHS = {
  excel: "/excel.svg",
  pdf: "/pdf.svg",
  folder: "/FILE-MANAGER/Folder Open.ico",
  doc: "/FILE-MANAGER/docx_icon.svg",
} as const;

export type CanonicalFileIconKind = keyof typeof CANONICAL_FILE_ICON_PATHS;

export interface DocumentExportIconProps
  extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, "src"> {
  className?: string;
}

const BASE_ICON_CLASS =
  "size-4 object-contain shrink-0 inline-block align-middle select-none pointer-events-none";

/**
 * Canonical Excel / CSV / Spreadsheet export & file icon (`/excel.svg`).
 */
export function ExcelIcon({ className, alt = "Excel", ...props }: DocumentExportIconProps) {
  return (
    <img
      src={CANONICAL_FILE_ICON_PATHS.excel}
      alt={alt}
      aria-hidden={alt === "" ? true : undefined}
      decoding="async"
      className={cn(BASE_ICON_CLASS, className)}
      {...props}
    />
  );
}

/**
 * Canonical CSV / Tabular export icon — standardized on `/excel.svg`.
 */
export function CsvIcon({ className, alt = "CSV", ...props }: DocumentExportIconProps) {
  return (
    <img
      src={CANONICAL_FILE_ICON_PATHS.excel}
      alt={alt}
      aria-hidden={alt === "" ? true : undefined}
      decoding="async"
      className={cn(BASE_ICON_CLASS, className)}
      {...props}
    />
  );
}

/**
 * Canonical PDF export & document icon (`/pdf.svg`).
 */
export function PdfIcon({ className, alt = "PDF", ...props }: DocumentExportIconProps) {
  return (
    <img
      src={CANONICAL_FILE_ICON_PATHS.pdf}
      alt={alt}
      aria-hidden={alt === "" ? true : undefined}
      decoding="async"
      className={cn(BASE_ICON_CLASS, className)}
      {...props}
    />
  );
}

/**
 * Canonical Folder / Directory icon (`/FILE-MANAGER/Folder Open.ico`).
 */
export function FolderIcon({ className, alt = "Folder", ...props }: DocumentExportIconProps) {
  return (
    <img
      src={CANONICAL_FILE_ICON_PATHS.folder}
      alt={alt}
      aria-hidden={alt === "" ? true : undefined}
      decoding="async"
      className={cn(BASE_ICON_CLASS, className)}
      {...props}
    />
  );
}

/**
 * Canonical Word / Docs / Document icon (`/FILE-MANAGER/docx_icon.svg`).
 */
export function DocIcon({ className, alt = "Document", ...props }: DocumentExportIconProps) {
  return (
    <img
      src={CANONICAL_FILE_ICON_PATHS.doc}
      alt={alt}
      aria-hidden={alt === "" ? true : undefined}
      decoding="async"
      className={cn(BASE_ICON_CLASS, className)}
      {...props}
    />
  );
}

export const DocxIcon = DocIcon;

/**
 * Resolves a filename, extension, or MIME type to one of the 4 canonical file icon kinds.
 */
export function resolveCanonicalFileKind(
  nameOrMime?: string | null,
  isFolder?: boolean,
): CanonicalFileIconKind | null {
  if (isFolder) return "folder";
  const raw = String(nameOrMime || "").trim().toLowerCase();
  if (!raw) return null;
  if (raw.includes("folder") || raw.includes("directory")) return "folder";
  if (
    raw.endsWith(".pdf") ||
    raw.includes("application/pdf") ||
    raw === "pdf"
  ) {
    return "pdf";
  }
  if (
    raw.endsWith(".xlsx") ||
    raw.endsWith(".xls") ||
    raw.endsWith(".xlsm") ||
    raw.endsWith(".csv") ||
    raw.endsWith(".ods") ||
    raw.includes("spreadsheet") ||
    raw.includes("excel") ||
    raw.includes("text/csv") ||
    raw === "xlsx" ||
    raw === "xls" ||
    raw === "csv"
  ) {
    return "excel";
  }
  if (
    raw.endsWith(".docx") ||
    raw.endsWith(".doc") ||
    raw.endsWith(".rtf") ||
    raw.endsWith(".odt") ||
    raw.includes("wordprocessingml") ||
    raw.includes("msword") ||
    raw === "doc" ||
    raw === "docx" ||
    raw === "word"
  ) {
    return "doc";
  }
  return null;
}

export function CanonicalFileIcon({
  kind,
  className,
  alt,
  ...props
}: DocumentExportIconProps & { kind: CanonicalFileIconKind }) {
  switch (kind) {
    case "excel":
      return <ExcelIcon className={className} alt={alt ?? "Excel"} {...props} />;
    case "pdf":
      return <PdfIcon className={className} alt={alt ?? "PDF"} {...props} />;
    case "folder":
      return <FolderIcon className={className} alt={alt ?? "Folder"} {...props} />;
    case "doc":
      return <DocIcon className={className} alt={alt ?? "Document"} {...props} />;
  }
}
