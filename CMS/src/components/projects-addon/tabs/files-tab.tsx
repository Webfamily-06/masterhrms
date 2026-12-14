"use client";

import React, { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, getAuthToken } from "@/lib/api";
import { toast } from "sonner";
import {
  MoreHorizontal,
  Pencil,
  Copy,
  Trash2,
  Upload,
  Download,
  Search,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatShortDate, type ProjectFileItem } from "../types";
import { EmptyState } from "@/components/system-states/empty-state";
import { LiveDataTransition, TableSkeleton } from "@/components/ui/skeleton";
import { AnimatedFileUpload, type FileUploadHandle } from "@/components/file-upload";
import {
  CanonicalFileIcon,
  resolveCanonicalFileKind,
} from "@/components/ui/document-export-icons";

function getFileTypeBadge(ext: string) {
  const e = (ext || "").toLowerCase();
  if (e === "doc" || e === "docx") return { label: "W", cls: "bg-sky-600 text-white" };
  if (e === "xls" || e === "xlsx" || e === "csv") return { label: "X", cls: "bg-emerald-600 text-white" };
  if (e === "psd") return { label: "Ps", cls: "bg-slate-900 text-sky-400" };
  if (e === "ppt" || e === "pptx") return { label: "P", cls: "bg-orange-600 text-white" };
  if (e === "ai") return { label: "Ai", cls: "bg-zinc-900 text-amber-500" };
  if (e === "jpg" || e === "jpeg" || e === "png") return { label: "JPG", cls: "bg-teal-600 text-white text-[9px]" };
  if (e === "css") return { label: "3", cls: "bg-blue-600 text-white" };
  return { label: e.slice(0, 3).toUpperCase() || "DOC", cls: "bg-slate-600 text-white text-[9px]" };
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

interface FilesTabProps {
  projectId: string;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
}

export function FilesTab({ projectId, canCreate, canEdit, canDelete }: FilesTabProps) {
  const queryClient = useQueryClient();
  const uploadRef = useRef<FileUploadHandle | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [renameTarget, setRenameTarget] = useState<ProjectFileItem | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [uploading, setUploading] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const { data: files = [], isLoading } = useQuery<ProjectFileItem[]>({
    queryKey: ["project-files", projectId],
    queryFn: async () => {
      const res: any = await api.get(`/projects/${projectId}/files`);
      const raw = res?.data || res || {};
      return Array.isArray(raw.files) ? raw.files : [];
    },
    enabled: Boolean(projectId),
  });

  const visibleFiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return files;
    return files.filter(
      (f) => f.name.toLowerCase().includes(q) || (f.extension || "").toLowerCase().includes(q)
    );
  }, [files, searchQuery]);

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["project-files", projectId] });

  const renameMutation = useMutation({
    mutationFn: async ({ fid, name }: { fid: string; name: string }) =>
      api.patch(`/projects/${projectId}/files/${fid}`, { name }),
    onSuccess: () => {
      toast.success("File renamed");
      setRenameTarget(null);
      invalidate();
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Rename failed"),
  });

  const duplicateMutation = useMutation({
    mutationFn: async (fid: string) => api.post(`/projects/${projectId}/files/${fid}/duplicate`, {}),
    onSuccess: () => {
      toast.success("File duplicated");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Duplicate failed"),
  });

  const deleteMutation = useMutation({
    mutationFn: async (fid: string) => api.delete(`/projects/${projectId}/files/${fid}`),
    onSuccess: () => {
      toast.success("File deleted");
      invalidate();
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Delete failed"),
  });

  const handleUploadFile = async (file: File) => {
    try {
      setUploading(true);
      const fd = new FormData();
      fd.append("file", file);
      const token = getAuthToken();
      const res = await fetch(`/api/projects/${projectId}/files/upload`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        body: fd,
        credentials: "include",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error || "Upload failed");
      }
      toast.success(`${file.name} uploaded`);
      invalidate();
    } catch (err: any) {
      toast.error(err?.message || "Upload failed");
      throw err;
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-5" data-testid="project-tab-files">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <h3 className="text-base font-semibold text-foreground">Files List</h3>
          {selectedIds.length > 0 && canDelete && (
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={bulkDeleting}
              data-testid="btn-bulk-delete-files"
              onClick={async () => {
                try {
                  setBulkDeleting(true);
                  await Promise.all(selectedIds.map((fid) => api.delete(`/projects/${projectId}/files/${fid}`)));
                  toast.success(`Deleted ${selectedIds.length} file(s)`);
                  setSelectedIds([]);
                  invalidate();
                } catch (err: any) {
                  toast.error(err?.response?.data?.error || err?.message || "Bulk delete failed");
                } finally {
                  setBulkDeleting(false);
                }
              }}
              className="h-7 px-3 rounded-lg text-[11px] gap-1.5"
            >
              <Trash2 className="size-3.5" />
              {bulkDeleting ? "Deleting..." : `Delete Selected (${selectedIds.length})`}
            </Button>
          )}
        </div>
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="relative">
            <Search className="size-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter files..."
              className="h-9 pl-8 w-48 rounded-xl text-xs bg-muted/30"
            />
          </div>
          {canCreate && (
            <Button
              type="button"
              variant="primary"
              disabled={uploading}
              data-testid="btn-upload-project-file"
              onClick={() => uploadRef.current?.browse()}
              className="h-9 px-4 rounded-xl font-semibold text-xs gap-1.5"
            >
              <Upload className="size-3.5" />
              {uploading ? "Uploading..." : "Upload File"}
            </Button>
          )}
        </div>
      </div>

      {canCreate && (
        <AnimatedFileUpload
          ref={uploadRef}
          variant="compact"
          multiple
          disabled={uploading}
          title="Upload Project Files"
          subtitle="Drag & drop files to attach them directly to this project"
          hintTitle="Drag & drop project files here"
          badgeLabel="Project Vault"
          buttonLabel={uploading ? "Uploading..." : "Upload Files"}
          showPill
          onUploadFile={async (file) => {
            await handleUploadFile(file);
          }}
          inputId={`project-files-upload-${projectId}`}
          inputTestId="input-upload-project-file"
        />
      )}

      <LiveDataTransition isLoading={isLoading} skeleton={<TableSkeleton rows={4} cols={5} />}>
        <div className="overflow-x-auto border border-border/80 rounded-2xl bg-card">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-muted/40 border-b border-border/70 text-[11px] font-medium text-muted-foreground">
                <th className="p-3 w-10">
                  <Checkbox
                    checked={visibleFiles.length > 0 && selectedIds.length === visibleFiles.length}
                    onCheckedChange={(checked) =>
                      setSelectedIds(checked ? visibleFiles.map((f) => f.id) : [])
                    }
                  />
                </th>
                <th className="p-3">File Name</th>
                <th className="p-3">Date Upload</th>
                <th className="p-3">Last Update</th>
                <th className="p-3">File Size</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {visibleFiles.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-muted-foreground"><EmptyState compact title={searchQuery ? "No matching files." : "No files uploaded to this project yet."} description="" className="my-0 border-0 rounded-none bg-transparent" /></td>
                </tr>
              ) : (
                visibleFiles.map((file) => {
                const canonicalKind =
                  resolveCanonicalFileKind(file.extension) ||
                  resolveCanonicalFileKind(file.name);
                const badge = getFileTypeBadge(file.extension);
                return (
                  <tr key={file.id} data-testid={`project-file-row-${file.id}`} className="hover:bg-muted/30 transition-colors">
                    <td className="p-3">
                      <Checkbox
                        checked={selectedIds.includes(file.id)}
                        onCheckedChange={(checked) =>
                          setSelectedIds((prev) =>
                            checked ? [...prev, file.id] : prev.filter((id) => id !== file.id)
                          )
                        }
                      />
                    </td>
                    <td className="p-3">
                      <div className="flex items-center gap-3">
                        {canonicalKind ? (
                          <CanonicalFileIcon kind={canonicalKind} className="size-7 shrink-0" />
                        ) : (
                          <span
                            className={cn(
                              "size-7 rounded-md flex items-center justify-center text-xs font-bold shrink-0",
                              badge.cls
                            )}
                          >
                            {badge.label}
                          </span>
                        )}
                        <span className="font-medium text-foreground">{file.name}</span>
                      </div>
                    </td>
                    <td className="p-3 text-foreground/80">{formatShortDate(file.createdAt)}</td>
                    <td className="p-3 text-foreground/80">{formatShortDate(file.updatedAt)}</td>
                    <td className="p-3 text-foreground/80">{formatBytes(file.sizeBytes)}</td>
                    <td className="p-3 text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button
                            type="button"
                            data-testid={`btn-file-menu-${file.id}`}
                            className="size-8 rounded-lg inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
                          >
                            <MoreHorizontal className="size-4" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-44 rounded-2xl p-1.5 space-y-0.5">
                          {file.url && file.url !== "#" && (
                            <DropdownMenuItem asChild className="rounded-xl text-xs gap-2 cursor-pointer">
                              <a href={file.url} target="_blank" rel="noopener noreferrer" download>
                                <Download className="size-3.5" />
                                Download
                              </a>
                            </DropdownMenuItem>
                          )}
                          {canEdit && (
                            <DropdownMenuItem
                              onClick={() => {
                                setRenameTarget(file);
                                setRenameDraft(file.name);
                              }}
                              className="rounded-xl text-xs gap-2 cursor-pointer"
                            >
                              <Pencil className="size-3.5" />
                              Rename File
                            </DropdownMenuItem>
                          )}
                          {canCreate && (
                            <DropdownMenuItem
                              onClick={() => duplicateMutation.mutate(file.id)}
                              className="rounded-xl text-xs gap-2 cursor-pointer"
                            >
                              <Copy className="size-3.5" />
                              Duplicate File
                            </DropdownMenuItem>
                          )}
                          {canDelete && (
                            <DropdownMenuItem
                              onClick={() => deleteMutation.mutate(file.id)}
                              className="rounded-xl text-xs gap-2 text-rose-600 focus:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="size-3.5" />
                              Delete
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
        </div>
      </LiveDataTransition>

      <Dialog open={Boolean(renameTarget)} onOpenChange={(o) => !o && setRenameTarget(null)}>
        <DialogContent className="sm:max-w-[380px] rounded-2xl">
          <DialogHeader>
            <DialogTitle>Rename File</DialogTitle>
          </DialogHeader>
          <Input
            value={renameDraft}
            onChange={(e) => setRenameDraft(e.target.value)}
            placeholder="File name..."
            className="text-xs"
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setRenameTarget(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={!renameDraft.trim() || renameMutation.isPending}
              onClick={() =>
                renameTarget && renameMutation.mutate({ fid: renameTarget.id, name: renameDraft.trim() })
              }
            >
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
