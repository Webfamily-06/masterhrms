import * as React from "react";
import { cn } from "@/lib/utils";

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

export function ExcelIcon({ className, alt = "Excel", ...props }: DocumentExportIconProps) {
  return (
    <img
      src={CANONICAL_FILE_ICON_PATHS.excel}
      alt={alt}
      decoding="async"
      className={cn(BASE_ICON_CLASS, className)}
      {...props}
    />
  );
}

export function CsvIcon({ className, alt = "CSV", ...props }: DocumentExportIconProps) {
  return (
    <img
      src={CANONICAL_FILE_ICON_PATHS.excel}
      alt={alt}
      decoding="async"
      className={cn(BASE_ICON_CLASS, className)}
      {...props}
    />
  );
}

export function PdfIcon({ className, alt = "PDF", ...props }: DocumentExportIconProps) {
  return (
    <img
      src={CANONICAL_FILE_ICON_PATHS.pdf}
      alt={alt}
      decoding="async"
      className={cn(BASE_ICON_CLASS, className)}
      {...props}
    />
  );
}

export function FolderIcon({ className, alt = "Folder", ...props }: DocumentExportIconProps) {
  return (
    <img
      src={CANONICAL_FILE_ICON_PATHS.folder}
      alt={alt}
      decoding="async"
      className={cn(BASE_ICON_CLASS, className)}
      {...props}
    />
  );
}

export function DocIcon({ className, alt = "Document", ...props }: DocumentExportIconProps) {
  return (
    <img
      src={CANONICAL_FILE_ICON_PATHS.doc}
      alt={alt}
      decoding="async"
      className={cn(BASE_ICON_CLASS, className)}
      {...props}
    />
  );
}

export const DocxIcon = DocIcon;
