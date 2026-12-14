'use client';

import React, { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Cloud,
  HardDrive,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  FileText,
  Download,
  Eye,
  Copy,
  Search,
  Loader2,
  Globe,
  Lock,
  ChevronRight,
} from 'lucide-react';
import { EmptyState } from "@/components/system-states/empty-state";
import {
  CanonicalFileIcon,
  FolderIcon,
  resolveCanonicalFileKind,
} from "@/components/ui/document-export-icons";

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
}

export function TenantR2BucketTab() {
  const [prefix, setPrefix] = useState('');
  const [search, setSearch] = useState('');

  // 1. Fetch THIS organization's dedicated R2 bucket assignment
  const {
    data: r2Res,
    isLoading: isLoadingR2,
    refetch: refetchR2,
  } = useQuery({
    queryKey: ['tenant-storage-r2'],
    queryFn: async () => {
      const res = await api.get('/tenant/storage/r2');
      return res?.data || res || {};
    },
  });

  const r2 = r2Res?.r2 || r2Res || {};

  // 2. Fetch live objects strictly inside THIS organization's dedicated R2 bucket
  const {
    data: objectsRes,
    isLoading: isLoadingObjects,
    isFetching: isFetchingObjects,
    refetch: refetchObjects,
  } = useQuery({
    queryKey: ['tenant-storage-r2-objects', prefix, search],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (prefix) params.append('prefix', prefix);
      if (search.trim()) params.append('search', search.trim());
      params.append('maxKeys', '100');
      const res = await api.get(`/tenant/storage/r2/objects?${params.toString()}`);
      return res?.data || res || {};
    },
  });

  // 3. Verify Live R2 Bucket Connection
  const verifyMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post('/tenant/storage/r2/verify', {});
      return res?.data || res || {};
    },
    onSuccess: (data: any) => {
      if (data?.ok) {
        toast.success(data.message || 'Dedicated Cloudflare R2 bucket verified!');
      } else {
        toast.warning(data?.message || 'Dedicated bucket is not live yet.');
      }
      refetchR2();
      refetchObjects();
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || 'Verification failed.');
    },
  });

  const handleOpenSigned = async (key: string, mode: 'preview' | 'download') => {
    try {
      const params = new URLSearchParams({ key, mode });
      const res = await api.get(`/tenant/storage/r2/objects/signed-url?${params.toString()}`);
      const data = res?.data || res || {};
      if (data?.url) {
        window.open(data.url, '_blank', 'noopener,noreferrer');
      } else {
        toast.error('Signed URL unavailable.');
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.message || 'Failed to open object.');
    }
  };

  const copyText = (val: string, label: string) => {
    if (!val) return;
    navigator.clipboard?.writeText(val);
    toast.success(`${label} copied.`);
  };

  const breadcrumbs = prefix.split('/').filter(Boolean);

  return (
    <div className="space-y-5">
      {/* Dedicated R2 Bucket Assignment Overview Card */}
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Cloud className="size-4 text-primary" />
              Dedicated Cloudflare R2 Storage Bucket
            </CardTitle>
            <CardDescription className="text-xs">
              Your organization&apos;s files, employee documents, and attachments are isolated in a dedicated Cloudflare R2 storage bucket.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="xs"
              variant="outline"
              onClick={() => verifyMutation.mutate()}
              disabled={verifyMutation.isPending}
            >
              {verifyMutation.isPending ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <ShieldCheck className="size-3.5" />
              )}
              Verify Dedicated Bucket
            </Button>
            <Button
              size="xs"
              variant="outline"
              onClick={() => {
                refetchR2();
                refetchObjects();
              }}
              disabled={isFetchingObjects}
            >
              <RefreshCw className={`size-3.5 ${isFetchingObjects ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-4 text-xs">
          {isLoadingR2 ? (
            <div className="py-8 text-center text-muted-foreground">
              <Loader2 className="size-5 animate-spin mx-auto mb-2 text-primary" />
              Loading dedicated R2 storage details...
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-lg bg-muted/40 border border-border/60 space-y-1">
                  <div className="text-[11px] text-muted-foreground flex items-center justify-between">
                    <span>Assigned R2 Bucket</span>
                    <Lock className="size-3.5 text-primary" />
                  </div>
                  <div className="font-mono font-bold text-sm text-foreground break-all">
                    {r2.bucketName || 'Unassigned'}
                  </div>
                  <div className="text-[10px] text-muted-foreground">
                    {r2.isolationMode === 'dedicated_prefix'
                      ? `Isolated Prefix: ${r2.keyPrefix || '/'}`
                      : 'Dedicated Per-Organization Bucket'}
                  </div>
                </div>

                <div className="p-3.5 rounded-lg bg-muted/40 border border-border/60 space-y-1">
                  <div className="text-[11px] text-muted-foreground flex items-center justify-between">
                    <span>Region &amp; Compliance</span>
                    <Globe className="size-3.5 text-sky-600" />
                  </div>
                  <div className="font-bold text-sm text-foreground">
                    {r2.location === 'APAC' ? 'Asia-Pacific (APAC)' : r2.location || 'APAC'}
                  </div>
                  <div className="text-[10px] text-muted-foreground">
                    Cloudflare R2 · Zero-Egress S3 Storage
                  </div>
                </div>

                <div className="p-3.5 rounded-lg bg-muted/40 border border-border/60 space-y-1">
                  <div className="text-[11px] text-muted-foreground flex items-center justify-between">
                    <span>Provisioning Status</span>
                    {r2.provisionStatus === 'provisioned' ? (
                      <CheckCircle2 className="size-3.5 text-emerald-600" />
                    ) : (
                      <AlertTriangle className="size-3.5 text-amber-500" />
                    )}
                  </div>
                  <div className="pt-0.5">
                    <Badge
                      variant={
                        r2.provisionStatus === 'provisioned'
                          ? 'success'
                          : r2.provisionStatus === 'error'
                          ? 'destructive'
                          : 'warning'
                      }
                      className="text-[10px]"
                    >
                      {r2.provisionStatus === 'provisioned'
                        ? 'Live & Verified on R2'
                        : r2.provisionStatus === 'assigned_pending_credentials'
                        ? 'Assigned · Pending Platform R2 Keys'
                        : r2.provisionStatus === 'pending_remote_create'
                        ? 'Assigned · Pending Creation'
                        : 'Verification Needed'}
                    </Badge>
                  </div>
                  <div className="text-[10px] text-muted-foreground">
                    {r2.lastVerifiedAt
                      ? `Verified ${new Date(r2.lastVerifiedAt).toLocaleDateString()}`
                      : 'Strict Tenant Isolation Active'}
                  </div>
                </div>

                <div className="p-3.5 rounded-lg bg-muted/40 border border-border/60 space-y-1">
                  <div className="text-[11px] text-muted-foreground flex items-center justify-between">
                    <span>Bucket Objects</span>
                    <HardDrive className="size-3.5 text-emerald-600" />
                  </div>
                  <div className="font-bold text-sm tabular-nums text-foreground">
                    {objectsRes?.totalObjects ?? 0} objects
                  </div>
                  <div className="text-[10px] text-muted-foreground tabular-nums">
                    {formatBytes(objectsRes?.totalBytes || 0)} in current view
                  </div>
                </div>
              </div>

              {/* Endpoint Details Strip */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                <div className="p-3 rounded-lg border border-border/60 bg-muted/20 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
                      Dedicated S3 API Bucket URI
                    </div>
                    <div className="font-mono text-[11px] text-foreground truncate mt-0.5">
                      {r2.bucketS3Url || '—'}
                    </div>
                  </div>
                  <Button
                    size="xs"
                    variant="ghost"
                    onClick={() => copyText(r2.bucketS3Url, 'S3 Bucket URI')}
                    title="Copy S3 URI"
                  >
                    <Copy className="size-3.5" />
                  </Button>
                </div>

                <div className="p-3 rounded-lg border border-border/60 bg-muted/20 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
                      R2 Warehouse Identifier
                    </div>
                    <div className="font-mono text-[11px] text-foreground truncate mt-0.5">
                      {r2.warehouseName || '—'}
                    </div>
                  </div>
                  <Button
                    size="xs"
                    variant="ghost"
                    onClick={() => copyText(r2.warehouseName, 'Warehouse Name')}
                    title="Copy Warehouse Name"
                  >
                    <Copy className="size-3.5" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Dedicated Organization R2 Bucket Explorer */}
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
        <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <FolderIcon className="size-4" />
              Dedicated Bucket Explorer ({r2.bucketName || 'Organization Bucket'})
            </CardTitle>
            <CardDescription className="text-xs">
              Live read-only view scoped exclusively to your organization&apos;s dedicated R2 bucket.
            </CardDescription>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="size-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search objects in bucket..."
              className="pl-8 h-8 text-xs"
            />
          </div>
        </CardHeader>

        <CardContent className="space-y-3 pt-0 text-xs">
          {objectsRes?.warning && (
            <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[11px] flex items-center gap-2">
              <AlertTriangle className="size-4 shrink-0" />
              <span>{objectsRes.warning}</span>
            </div>
          )}

          {/* Breadcrumb Trail */}
          <div className="flex items-center gap-1 text-[11px] flex-wrap">
            <button
              type="button"
              onClick={() => setPrefix('')}
              className="font-mono px-2 py-1 rounded bg-muted hover:bg-muted/80 text-foreground font-semibold"
            >
              /{r2.bucketName || 'bucket'}
            </button>
            {breadcrumbs.map((seg, idx) => {
              const target = `${breadcrumbs.slice(0, idx + 1).join('/')}/`;
              return (
                <React.Fragment key={target}>
                  <ChevronRight className="size-3 text-muted-foreground" />
                  <button
                    type="button"
                    onClick={() => setPrefix(target)}
                    className="font-mono px-2 py-1 rounded bg-muted/60 hover:bg-muted text-foreground"
                  >
                    {seg}
                  </button>
                </React.Fragment>
              );
            })}
          </div>

          <div className="overflow-x-auto border border-border/80 rounded-lg">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-border/80">
                  <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground font-semibold p-3">
                    Object / Folder
                  </th>
                  <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground font-semibold p-3">
                    Size
                  </th>
                  <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground font-semibold p-3">
                    Last Modified
                  </th>
                  <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground font-semibold p-3">
                    Storage Status
                  </th>
                  <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground font-semibold p-3 text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {isLoadingObjects ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-muted-foreground">
                      <Loader2 className="size-5 animate-spin mx-auto mb-2 text-primary" />
                      Listing objects in dedicated R2 bucket...
                    </td>
                  </tr>
                ) : (objectsRes?.folders?.length || 0) === 0 &&
                  (objectsRes?.objects?.length || 0) === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-muted-foreground"><EmptyState compact title="No objects stored in this bucket path yet" description="Uploads from File Manager, Documents, and HRMS modules appear here automatically." className="my-0 border-0 rounded-none bg-transparent" /></td>
                  </tr>
                ) : (
                  <>
                    {(objectsRes?.folders || []).map((f: any) => (
                      <tr
                        key={f.key}
                        className="hover:bg-muted/40 transition-colors cursor-pointer"
                        onClick={() => setPrefix(f.relativeKey)}
                      >
                        <td className="p-3 font-medium text-foreground flex items-center gap-2">
                          <FolderIcon className="size-4 shrink-0" />
                          <span className="font-mono">{f.name}/</span>
                        </td>
                        <td className="p-3 text-muted-foreground">—</td>
                        <td className="p-3 text-muted-foreground">—</td>
                        <td className="p-3">
                          <Badge variant="outline" className="text-[10px]">
                            Folder
                          </Badge>
                        </td>
                        <td className="p-3 text-right">
                          <Button size="xs" variant="ghost">
                            Open
                          </Button>
                        </td>
                      </tr>
                    ))}
                    {(objectsRes?.objects || []).map((obj: any) => (
                      <tr key={obj.key} className="hover:bg-muted/40 transition-colors">
                        <td className="p-3">
                          <div className="flex items-center gap-2">
                            {(() => {
                              const kind =
                                resolveCanonicalFileKind(obj.name) ||
                                resolveCanonicalFileKind(obj.relativeKey) ||
                                resolveCanonicalFileKind(obj.contentType || obj.mimeType);
                              return kind ? (
                                <CanonicalFileIcon kind={kind} className="size-4 shrink-0" />
                              ) : (
                                <FileText className="size-4 text-primary shrink-0" />
                              );
                            })()}
                            <div>
                              <div className="font-medium text-foreground">{obj.name}</div>
                              <div className="text-[10px] text-muted-foreground font-mono">
                                {obj.relativeKey}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="p-3 tabular-nums">{formatBytes(obj.sizeBytes)}</td>
                        <td className="p-3 text-muted-foreground whitespace-nowrap">
                          {obj.lastModified ? new Date(obj.lastModified).toLocaleString() : '—'}
                        </td>
                        <td className="p-3">
                          {obj.source === 'r2' ? (
                            <Badge variant="success" className="text-[10px]">
                              Stored in R2
                            </Badge>
                          ) : (
                            <Badge variant="warning" className="text-[10px]">
                              Tracked · Pending R2 Sync
                            </Badge>
                          )}
                        </td>
                        <td className="p-3 text-right">
                          {obj.source === 'r2' ? (
                            <div className="inline-flex items-center gap-1">
                              <Button
                                size="xs"
                                variant="ghost"
                                onClick={() => handleOpenSigned(obj.key, 'preview')}
                              >
                                <Eye className="size-3" />
                                Preview
                              </Button>
                              <Button
                                size="xs"
                                variant="outline"
                                onClick={() => handleOpenSigned(obj.key, 'download')}
                              >
                                <Download className="size-3" />
                                Download
                              </Button>
                            </div>
                          ) : (
                            <span className="text-[10px] text-muted-foreground">
                              Awaiting R2 sync
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
