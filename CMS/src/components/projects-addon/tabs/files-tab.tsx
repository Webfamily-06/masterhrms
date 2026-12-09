"use client";

import React, { useRef, useState } from "react";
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
  if (!bytes || bytes <= 0) return "1.2 MB";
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
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [renameTarget, setRenameTarget] = useState<ProjectFileItem | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [uploading, setUploading] = useState(false);

  const { data: files = [], isLoading } = useQuery<ProjectFileItem[]>({
    queryKey: ["project-files", projectId],
    queryFn: async () => {
      const res: any = await api.get(`/projects/${projectId}/files`);
      const raw = res?.data || res || {};
      return Array.isArray(raw.files) ? raw.files : [];
    },
    enabled: Boolean(projectId),
  });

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

  const handleUploadChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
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
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  return (
    <div className="space-y-5" data-testid="project-tab-files">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-base font-semibold text-foreground">Files List</h3>
        {canCreate && (
          <div>
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              onChange={handleUploadChange}
            />
            <Button
              type="button"
              variant="primary"
              disabled={uploading}
              data-testid="btn-upload-project-file"
              onClick={() => fileInputRef.current?.click()}
              className="h-9 px-4 rounded-xl font-semibold text-xs gap-1.5"
            >
              <Upload className="size-3.5" />
              {uploading ? "Uploading..." : "Upload File"}
            </Button>
          </div>
        )}
      </div>

      <div className="overflow-x-auto border border-border/80 rounded-2xl bg-card">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-muted/40 border-b border-border/70 text-[11px] font-medium text-muted-foreground">
              <th className="p-3 w-10">
                <Checkbox
                  checked={files.length > 0 && selectedIds.length === files.length}
                  onCheckedChange={(checked) =>
                    setSelectedIds(checked ? files.map((f) => f.id) : [])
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
            {isLoading ? (
              <tr>
                <td colSpan={6} className="p-6 text-center text-muted-foreground">
                  Loading files...
                </td>
              </tr>
            ) : files.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-muted-foreground"><EmptyState compact title="No files uploaded to this project yet." description="" className="my-0 border-0 rounded-none bg-transparent" /></td>
              </tr>
            ) : (
              files.map((file) => {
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
                        <span
                          className={cn(
                            "size-7 rounded-md flex items-center justify-center text-xs font-bold shrink-0",
                            badge.cls
                          )}
                        >
                          {badge.label}
                        </span>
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
