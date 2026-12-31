'use client';

import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';
import { Switch } from '@/components/ui/switch';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Cloud,
  Server,
  HardDrive,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  FileText,
  Download,
  Eye,
  Copy,
  KeyRound,
  Layers,
  Search,
  Sparkles,
  Loader2,
  Sliders,
  Upload,
  ChevronRight,
  Globe,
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

interface SuperR2StorageTabProps {
  initialExplorerTenantId?: string | null;
  onExplorerTenantConsumed?: () => void;
}

export function SuperR2StorageTab({
  initialExplorerTenantId,
  onExplorerTenantConsumed,
}: SuperR2StorageTabProps) {
  const qc = useQueryClient();

  // Master R2 Config Form State
  const [isActive, setIsActive] = useState(true);
  const [accountId, setAccountId] = useState('');
  const [masterBucket, setMasterBucket] = useState('masterhrms');
  const [location, setLocation] = useState('APAC');
  const [s3Endpoint, setS3Endpoint] = useState('');
  const [catalogUrl, setCatalogUrl] = useState('');
  const [warehouseName, setWarehouseName] = useState('');
  const [confirmProvisionAllOpen, setConfirmProvisionAllOpen] = useState(false);
  const [bucketPrefix, setBucketPrefix] = useState('masterhrms');
  const [publicUrl, setPublicUrl] = useState('');
  const [defaultIsolationMode, setDefaultIsolationMode] = useState<
    'dedicated_bucket' | 'dedicated_prefix'
  >('dedicated_bucket');
  const [autoProvisionOnTenantCreate, setAutoProvisionOnTenantCreate] = useState(true);
  const [accessKeyId, setAccessKeyId] = useState('');
  const [secretAccessKey, setSecretAccessKey] = useState('');
  const [cfApiToken, setCfApiToken] = useState('');

  // Live Test Result State
  const [testResult, setTestResult] = useState<any | null>(null);

  // Per-Org Bucket Edit / Provision Dialog State
  const [editingOrg, setEditingOrg] = useState<any | null>(null);
  const [orgBucketInput, setOrgBucketInput] = useState('');
  const [orgIsolationInput, setOrgIsolationInput] = useState<
    'dedicated_bucket' | 'dedicated_prefix'
  >('dedicated_bucket');
  const [orgLocationInput, setOrgLocationInput] = useState('APAC');

  // Dedicated R2 Bucket Live Explorer State
  const [explorerScope, setExplorerScope] = useState<string>('platform');
  const [explorerPrefix, setExplorerPrefix] = useState<string>('');
  const [explorerSearch, setExplorerSearch] = useState<string>('');
  const [orgTableSearch, setOrgTableSearch] = useState<string>('');

  // Fetch Master R2 Config + All Orgs Dedicated R2 Assignments
  const {
    data: r2Data,
    isLoading: isLoadingConfig,
    isFetching: isFetchingConfig,
    isError: isConfigError,
    error: configError,
    refetch: refetchConfig,
  } = useQuery({
    queryKey: ['super-storage-r2-config'],
    queryFn: async () => {
      const res = await api.get('/super/storage/r2/config');
      return res?.data || res || {};
    },
  });

  const config = r2Data?.config || {};
  const orgAssignments: any[] = r2Data?.tenants || [];
  const summary = r2Data?.summary || {
    totalOrganizations: orgAssignments.length,
    provisionedCount: 0,
    pendingCredentialsCount: 0,
    pendingRemoteCreateCount: 0,
    errorCount: 0,
  };

  // Hydrate form from live DB config
  useEffect(() => {
    if (!config || !config.masterBucket) return;
    setIsActive(config.isActive !== false);
    setAccountId(config.accountId || '');
    setMasterBucket(config.masterBucket || 'masterhrms');
    setLocation(config.location || 'APAC');
    setS3Endpoint(
      config.s3Endpoint || ''
    );
    setCatalogUrl(
      config.catalogUrl ||
        ''
    );
    setWarehouseName(config.warehouseName || '');
    setBucketPrefix(config.bucketPrefix || config.masterBucket || 'masterhrms');
    setPublicUrl(config.publicUrl || '');
    setDefaultIsolationMode(
      config.defaultIsolationMode === 'dedicated_prefix' ? 'dedicated_prefix' : 'dedicated_bucket'
    );
    setAutoProvisionOnTenantCreate(config.autoProvisionOnTenantCreate !== false);
  }, [config]);

  // If navigated from Fleet table "R2 Bucket" button, jump straight to that org's dedicated bucket
  useEffect(() => {
    if (initialExplorerTenantId) {
      setExplorerScope(initialExplorerTenantId);
      setExplorerPrefix('');
      onExplorerTenantConsumed?.();
    }
  }, [initialExplorerTenantId, onExplorerTenantConsumed]);

  // Fetch Dedicated R2 Bucket Live Explorer Objects
  const {
    data: explorerData,
    isLoading: isLoadingObjects,
    isFetching: isFetchingObjects,
    refetch: refetchObjects,
  } = useQuery({
    queryKey: ['super-storage-r2-objects', explorerScope, explorerPrefix, explorerSearch],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (explorerScope && explorerScope !== 'platform') {
        params.append('tenantId', explorerScope);
      }
      if (explorerPrefix) params.append('prefix', explorerPrefix);
      if (explorerSearch.trim()) params.append('search', explorerSearch.trim());
      params.append('maxKeys', '100');
      const res = await api.get(`/super/storage/r2/objects?${params.toString()}`);
      return res?.data || res || {};
    },
  });

  // Save Master R2 Configuration Mutation
  const saveConfigMutation = useMutation({
    mutationFn: async () => {
      const payload: Record<string, any> = {
        isActive,
        accountId: accountId.trim(),
        masterBucket: masterBucket.trim().toLowerCase(),
        location: location.trim().toUpperCase(),
        s3Endpoint: s3Endpoint.trim(),
        catalogUrl: catalogUrl.trim(),
        warehouseName: warehouseName.trim(),
        publicUrl: publicUrl.trim(),
        bucketPrefix: bucketPrefix.trim().toLowerCase(),
        defaultIsolationMode,
        autoProvisionOnTenantCreate,
      };
      if (accessKeyId.trim()) payload.accessKeyId = accessKeyId.trim();
      if (secretAccessKey.trim()) payload.secretAccessKey = secretAccessKey.trim();
      if (cfApiToken.trim()) payload.cfApiToken = cfApiToken.trim();

      const res = await api.put('/super/storage/r2/config', payload);
      return res?.data || res || {};
    },
    onSuccess: () => {
      toast.success('Cloudflare R2 master configuration saved & encrypted.');
      setAccessKeyId('');
      setSecretAccessKey('');
      setCfApiToken('');
      qc.invalidateQueries({ queryKey: ['super-storage-r2-config'] });
      qc.invalidateQueries({ queryKey: ['super-storage-overview'] });
      qc.invalidateQueries({ queryKey: ['super-storage-r2-objects'] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || 'Failed to save R2 configuration.');
    },
  });

  // Test Live R2 Connection Mutation
  const testConnectionMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post('/super/storage/r2/test', {});
      return res?.data || res || {};
    },
    onSuccess: (data: any) => {
      setTestResult(data);
      if (data?.ok) {
        toast.success(data.message || 'Cloudflare R2 connection verified!');
      } else {
        toast.error(data?.message || data?.error || 'Cloudflare R2 connection test failed.');
      }
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.error || err?.message || 'R2 connection test failed.';
      setTestResult({ ok: false, status: 'error', message: msg });
      toast.error(msg);
    },
  });

  // Provision Dedicated R2 Buckets for All Organizations Mutation
  const provisionAllMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post('/super/storage/r2/provision-all', { createRemoteBucket: true });
      return res?.data || res || {};
    },
    onSuccess: (data: any) => {
      toast.success(
        `Processed ${data?.total ?? 0} organizations: ${data?.provisionedCount ?? 0} live provisioned, ${data?.pendingCredentialsCount ?? 0} assigned (pending keys), ${data?.errorCount ?? 0} errors.`
      );
      qc.invalidateQueries({ queryKey: ['super-storage-r2-config'] });
      qc.invalidateQueries({ queryKey: ['super-storage-overview'] });
      qc.invalidateQueries({ queryKey: ['super-storage-r2-objects'] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || 'Failed to provision org buckets.');
    },
  });

  // Single Organization Bucket Provision / Override Mutation
  const provisionOrgMutation = useMutation({
    mutationFn: async (params: {
      tenantId: string;
      bucketName?: string;
      isolationMode?: 'dedicated_bucket' | 'dedicated_prefix';
      location?: string;
    }) => {
      const res = await api.post(`/super/storage/r2/tenants/${params.tenantId}/provision`, {
        bucketName: params.bucketName,
        isolationMode: params.isolationMode,
        location: params.location,
        createRemoteBucket: true,
      });
      return res?.data || res || {};
    },
    onSuccess: (data: any) => {
      if (data?.assignment?.provisionStatus === 'error') {
        toast.warning(data?.message || 'Assigned bucket, but remote R2 creation returned an error.');
      } else {
        toast.success(data?.message || 'Dedicated organization R2 bucket updated.');
      }
      setEditingOrg(null);
      qc.invalidateQueries({ queryKey: ['super-storage-r2-config'] });
      qc.invalidateQueries({ queryKey: ['super-storage-overview'] });
      qc.invalidateQueries({ queryKey: ['super-storage-r2-objects'] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || 'Failed to provision org bucket.');
    },
  });

  // Write Live Verification Object into Active Explorer Bucket
  const testUploadMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post('/super/storage/r2/objects/test-upload', {
        tenantId: explorerScope === 'platform' ? null : explorerScope,
      });
      return res?.data || res || {};
    },
    onSuccess: (data: any) => {
      toast.success(data?.message || 'Uploaded live verification file to Cloudflare R2!');
      refetchObjects();
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || 'Test upload failed.');
    },
  });

  const handleOpenSignedObject = async (key: string, mode: 'preview' | 'download') => {
    try {
      const params = new URLSearchParams({ key, mode });
      if (explorerScope && explorerScope !== 'platform') {
        params.append('tenantId', explorerScope);
      }
      const res = await api.get(`/super/storage/r2/objects/signed-url?${params.toString()}`);
      const data = res?.data || res || {};
      if (data?.url) {
        window.open(data.url, '_blank', 'noopener,noreferrer');
      } else {
        toast.error('Signed URL not returned.');
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.message || 'Failed to open R2 object.');
    }
  };

  const copyText = (value: string, label: string) => {
    if (!value) return;
    navigator.clipboard?.writeText(value);
    toast.success(`${label} copied to clipboard.`);
  };

  const filteredOrgs = orgAssignments.filter((o) => {
    if (!orgTableSearch.trim()) return true;
    const q = orgTableSearch.toLowerCase();
    return (
      String(o.tenantName || '').toLowerCase().includes(q) ||
      String(o.tenantSlug || '').toLowerCase().includes(q) ||
      String(o.bucketName || '').toLowerCase().includes(q)
    );
  });

  const renderStatusBadge = (status: string) => {
    switch (status) {
      case 'provisioned':
        return (
          <Badge variant="success" className="text-[10px]">
            Live Provisioned
          </Badge>
        );
      case 'assigned_pending_credentials':
        return (
          <Badge variant="warning" className="text-[10px]">
            Assigned (Add R2 Keys)
          </Badge>
        );
      case 'pending_remote_create':
        return (
          <Badge variant="info" className="text-[10px]">
            Ready to Create
          </Badge>
        );
      default:
        return (
          <Badge variant="destructive" className="text-[10px]">
            Provision Error
          </Badge>
        );
    }
  };

  const breadcrumbs = explorerPrefix.split('/').filter(Boolean);
  const selectedExplorerOrg = orgAssignments.find((o) => o.tenantId === explorerScope);

  return (
    <div className="space-y-5">
      {/* Live R2 Master Status Alert */}
      {!config.hasCredentials ? (
        <Alert variant="warning">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full">
            <div className="space-y-0.5 text-xs">
              <div className="font-semibold text-foreground flex items-center gap-1.5">
                <KeyRound className="size-4 text-amber-600" />
                Cloudflare R2 Master Bucket ({config.masterBucket || 'masterhrms'} · {config.location || 'APAC'}) Configured — S3 API Keys Needed to Go Live
              </div>
              <p className="text-muted-foreground">
                Every organization is already assigned its dedicated R2 bucket name. Enter your Cloudflare R2 <strong>Access Key ID</strong> and <strong>Secret Access Key</strong> below (AES-256-GCM encrypted) and click <strong>Save &amp; Provision All Organizations</strong> to activate live dedicated buckets on Cloudflare R2.
              </p>
            </div>
            <Button
              size="xs"
              variant="outline"
              onClick={() => provisionAllMutation.mutate()}
              disabled={provisionAllMutation.isPending}
              className="shrink-0"
            >
              {provisionAllMutation.isPending ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Sparkles className="size-3.5" />
              )}
              Sync All Org Assignments
            </Button>
          </div>
        </Alert>
      ) : (
        <Alert variant="success">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full">
            <div className="space-y-0.5 text-xs">
              <div className="font-semibold text-foreground flex items-center gap-1.5">
                <CheckCircle2 className="size-4 text-emerald-600" />
                Cloudflare R2 Active — Super Admin Master Bucket: {config.masterBucket} ({config.location})
              </div>
              <p className="text-muted-foreground">
                Credentials active via <strong>{config.credentialSource}</strong> ({config.accessKeyPreview}) ·{' '}
                {summary.provisionedCount} of {summary.totalOrganizations} organizations verified on dedicated R2 storage.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                size="xs"
                variant="outline"
                onClick={() => testConnectionMutation.mutate()}
                disabled={testConnectionMutation.isPending}
              >
                {testConnectionMutation.isPending ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <ShieldCheck className="size-3.5" />
                )}
                Test Connection
              </Button>
              <Button
                size="xs"
                variant="primary"
                onClick={() => provisionAllMutation.mutate()}
                disabled={provisionAllMutation.isPending}
              >
                {provisionAllMutation.isPending ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Cloud className="size-3.5" />
                )}
                Provision All Orgs
              </Button>
            </div>
          </div>
        </Alert>
      )}

      {/* SECTION 1: SUPER ADMIN MASTER CLOUDFLARE R2 CONFIGURATION */}
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Cloud className="size-4 text-primary" />
              Super Admin Master Cloudflare R2 Configuration
            </CardTitle>
            <CardDescription className="text-xs">
              Platform master bucket (`masterhrms`) &amp; default dedicated bucket policy for every organization.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="xs"
              variant="outline"
              onClick={() => refetchConfig()}
              disabled={isFetchingConfig}
            >
              <RefreshCw className={`size-3.5 ${isFetchingConfig ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
            <Button
              size="xs"
              variant="outline"
              onClick={() => testConnectionMutation.mutate()}
              disabled={testConnectionMutation.isPending}
            >
              {testConnectionMutation.isPending ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <ShieldCheck className="size-3.5" />
              )}
              Test R2 Connection
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-5 text-xs">
          {isLoadingConfig ? (
            <div className="py-10 text-center text-muted-foreground">
              <Loader2 className="size-5 animate-spin mx-auto mb-2 text-primary" />
              Loading Cloudflare R2 storage settings...
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <Label>Master Bucket Name (Super Admin)</Label>
                  <Input
                    value={masterBucket}
                    onChange={(e) => setMasterBucket(e.target.value)}
                    placeholder="masterhrms"
                    className="h-9 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Cloudflare Account ID</Label>
                  <Input
                    value={accountId}
                    onChange={(e) => setAccountId(e.target.value)}
                    placeholder="your-cloudflare-account-id"
                    className="h-9 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Location Hint</Label>
                  <Select value={location} onValueChange={setLocation}>
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="APAC">Asia-Pacific (APAC)</SelectItem>
                      <SelectItem value="WNAM">Western North America (WNAM)</SelectItem>
                      <SelectItem value="ENAM">Eastern North America (ENAM)</SelectItem>
                      <SelectItem value="WEUR">Western Europe (WEUR)</SelectItem>
                      <SelectItem value="EEUR">Eastern Europe (EEUR)</SelectItem>
                      <SelectItem value="OC">Oceania (OC)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>S3 API Endpoint URL</Label>
                  <div className="flex gap-1.5">
                    <Input
                      value={s3Endpoint}
                      onChange={(e) => setS3Endpoint(e.target.value)}
                      placeholder="https://<account-id>.r2.cloudflarestorage.com"
                      className="h-9 text-xs font-mono"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-9 px-2.5 shrink-0"
                      onClick={() => copyText(`${s3Endpoint.replace(/\/+$/, '')}/${masterBucket}`, 'Master S3 Bucket URL')}
                      title="Copy S3 Bucket URL"
                    >
                      <Copy className="size-3.5" />
                    </Button>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label>R2 Data Catalog URL</Label>
                  <div className="flex gap-1.5">
                    <Input
                      value={catalogUrl}
                      onChange={(e) => setCatalogUrl(e.target.value)}
                      placeholder="https://catalog.cloudflarestorage.com/<account-id>/masterhrms"
                      className="h-9 text-xs font-mono"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-9 px-2.5 shrink-0"
                      onClick={() => copyText(catalogUrl, 'R2 Catalog URL')}
                      title="Copy Catalog URL"
                    >
                      <Copy className="size-3.5" />
                    </Button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <Label>Warehouse Name</Label>
                  <Input
                    value={warehouseName}
                    onChange={(e) => setWarehouseName(e.target.value)}
                    placeholder="<account-id>_masterhrms"
                    className="h-9 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Dedicated Org Bucket Prefix</Label>
                  <Input
                    value={bucketPrefix}
                    onChange={(e) => setBucketPrefix(e.target.value)}
                    placeholder="masterhrms"
                    className="h-9 text-xs font-mono"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Example: <span className="font-mono">{bucketPrefix || 'masterhrms'}-&lt;org-slug&gt;</span>
                  </p>
                </div>
                <div className="space-y-1.5">
                  <Label>Default Organization Isolation Mode</Label>
                  <Select
                    value={defaultIsolationMode}
                    onValueChange={(val) =>
                      setDefaultIsolationMode(
                        val === 'dedicated_prefix' ? 'dedicated_prefix' : 'dedicated_bucket'
                      )
                    }
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="dedicated_bucket">
                        Dedicated R2 Bucket per Organization (Recommended)
                      </SelectItem>
                      <SelectItem value="dedicated_prefix">
                        Dedicated Isolated Prefix inside Master Bucket
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Encrypted Credentials Section */}
              <div className="p-4 rounded-xl border border-border/80 bg-muted/20 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="font-semibold text-foreground flex items-center gap-1.5">
                    <KeyRound className="size-4 text-primary" />
                    Cloudflare R2 S3 API Credentials (AES-256-GCM Encrypted at Rest)
                  </div>
                  <Badge variant={config.hasCredentials ? 'success' : 'warning'} className="text-[10px]">
                    {config.hasCredentials
                      ? `Stored (${config.accessKeyPreview})`
                      : 'Not Configured Yet'}
                  </Badge>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <Label>R2 Access Key ID</Label>
                    <Input
                      value={accessKeyId}
                      onChange={(e) => setAccessKeyId(e.target.value)}
                      placeholder={
                        config.hasCredentials
                          ? `Saved (${config.accessKeyPreview}) — leave blank to keep`
                          : 'Paste Cloudflare R2 Access Key ID'
                      }
                      className="h-9 text-xs font-mono"
                      autoComplete="off"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>R2 Secret Access Key</Label>
                    <Input
                      type="password"
                      value={secretAccessKey}
                      onChange={(e) => setSecretAccessKey(e.target.value)}
                      placeholder={
                        config.hasCredentials
                          ? '•••••••••••••••• (leave blank to keep)'
                          : 'Paste Cloudflare R2 Secret Access Key'
                      }
                      className="h-9 text-xs font-mono"
                      autoComplete="new-password"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Cloudflare API Token (Optional)</Label>
                    <Input
                      type="password"
                      value={cfApiToken}
                      onChange={(e) => setCfApiToken(e.target.value)}
                      placeholder={
                        config.hasCfApiToken
                          ? '•••••••••••••••• (saved)'
                          : 'Optional for REST bucket creation'
                      }
                      className="h-9 text-xs font-mono"
                      autoComplete="new-password"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Create an <strong>Admin Read &amp; Write</strong> R2 API Token in Cloudflare Dashboard → R2 → Manage R2 API Tokens so MasterHRMS can automatically create &amp; verify dedicated R2 buckets for each organization.
                </p>
              </div>

              {/* Toggles & Save Action */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pt-2 border-t border-border/60">
                <div className="flex flex-wrap items-center gap-6">
                  <div className="flex items-center gap-2.5">
                    <Switch checked={isActive} onCheckedChange={setIsActive} />
                    <div>
                      <div className="font-medium text-foreground">Enable Cloudflare R2 Primary Storage</div>
                      <div className="text-[11px] text-muted-foreground">
                        Routes uploads, documents &amp; media to dedicated R2 buckets
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <Switch
                      checked={autoProvisionOnTenantCreate}
                      onCheckedChange={setAutoProvisionOnTenantCreate}
                    />
                    <div>
                      <div className="font-medium text-foreground">Auto-Provision on New Organization</div>
                      <div className="text-[11px] text-muted-foreground">
                        Creates &amp; assigns a dedicated bucket automatically during onboarding
                      </div>
                    </div>
                  </div>
                </div>

                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => saveConfigMutation.mutate()}
                  disabled={saveConfigMutation.isPending}
                >
                  {saveConfigMutation.isPending ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <ShieldCheck className="size-3.5" />
                  )}
                  Save Master R2 Configuration
                </Button>
              </div>

              {/* Live Connection Test Result */}
              {testResult && (
                <div
                  className={`p-3.5 rounded-lg border text-xs ${
                    testResult.ok
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  <div className="font-semibold flex items-center gap-2">
                    {testResult.ok ? (
                      <CheckCircle2 className="size-4 shrink-0" />
                    ) : (
                      <AlertTriangle className="size-4 shrink-0" />
                    )}
                    <span>{testResult.message}</span>
                    {testResult.latencyMs !== undefined && (
                      <Badge variant="outline" className="text-[10px] ml-auto">
                        {testResult.latencyMs}ms
                      </Badge>
                    )}
                  </div>
                  {Array.isArray(testResult.discoveredBuckets) &&
                    testResult.discoveredBuckets.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {testResult.discoveredBuckets.map((b: any) => (
                          <Badge key={b.name} variant="secondary" className="font-mono text-[10px]">
                            {b.name}
                          </Badge>
                        ))}
                      </div>
                    )}
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {isConfigError && (
        <Alert variant="ghost-danger" className="flex items-center justify-between gap-4">
          <span className="text-xs">
            Failed to load Cloudflare R2 configuration: {(configError as any)?.message || 'Request failed.'}
          </span>
          <Button size="sm" variant="outline" onClick={() => refetchConfig()} className="min-h-11 shrink-0">
            Retry
          </Button>
        </Alert>
      )}

      <ConfirmationDialog
        open={confirmProvisionAllOpen}
        onOpenChange={(open) => {
          if (!open && !provisionAllMutation.isPending) setConfirmProvisionAllOpen(false);
        }}
        variant="destructive"
        title={`Provision Dedicated R2 Buckets for All ${orgAssignments.length} Organizations?`}
        description="This bulk operation will create or reconcile dedicated Cloudflare R2 bucket assignments across every organization on the platform."
        confirmLabel={provisionAllMutation.isPending ? 'Provisioning...' : 'Provision All'}
        isLoading={provisionAllMutation.isPending}
        onConfirm={() => {
          provisionAllMutation.mutate(undefined, {
            onSettled: () => setConfirmProvisionAllOpen(false),
          });
        }}
      />

      {/* SECTION 2: PER-ORGANIZATION DEDICATED R2 BUCKETS FLEET TABLE */}
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
        <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Layers className="size-4 text-primary" />
              Organization Dedicated Cloudflare R2 Buckets
            </CardTitle>
            <CardDescription className="text-xs">
              Every organization is isolated onto its own dedicated R2 bucket or namespace. Click &ldquo;Browse R2&rdquo; to inspect objects live.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative w-56">
              <Search className="size-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={orgTableSearch}
                onChange={(e) => setOrgTableSearch(e.target.value)}
                placeholder="Filter org or bucket..."
                className="pl-8 h-8 text-xs"
              />
            </div>
            <Button
              size="xs"
              variant="primary"
              onClick={() => setConfirmProvisionAllOpen(true)}
              disabled={provisionAllMutation.isPending}
            >
              {provisionAllMutation.isPending ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Cloud className="size-3.5" />
              )}
              Provision All Organizations ({orgAssignments.length})
            </Button>
          </div>
        </CardHeader>

        <div className="overflow-x-auto border-t border-border/60">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-border/80">
                <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground font-semibold p-3 pl-4">
                  Organization
                </th>
                <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground font-semibold p-3">
                  Dedicated R2 Bucket
                </th>
                <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground font-semibold p-3">
                  Isolation &amp; Region
                </th>
                <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground font-semibold p-3">
                  Status
                </th>
                <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground font-semibold p-3 pr-4 text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {filteredOrgs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-muted-foreground"><EmptyState compact title="No organizations found matching your search." description="" className="my-0 border-0 rounded-none bg-transparent" /></td>
                </tr>
              ) : (
                filteredOrgs.map((org) => (
                  <tr key={org.tenantId} className="hover:bg-muted/40 transition-colors">
                    <td className="p-3 pl-4">
                      <div className="font-semibold text-foreground">{org.tenantName}</div>
                      <div className="text-[11px] text-muted-foreground font-mono">{org.tenantSlug}</div>
                    </td>
                    <td className="p-3">
                      <div className="flex items-center gap-1.5">
                        <Badge variant="soft" className="font-mono text-[11px]">
                          {org.bucketName}
                        </Badge>
                        <button
                          type="button"
                          onClick={() => copyText(org.bucketS3Url, `${org.tenantName} S3 URL`)}
                          className="text-muted-foreground hover:text-foreground p-1 rounded"
                          title="Copy Dedicated S3 Bucket URL"
                        >
                          <Copy className="size-3" />
                        </button>
                      </div>
                      {org.keyPrefix ? (
                        <div className="text-[10px] text-muted-foreground font-mono mt-0.5">
                          Prefix: {org.keyPrefix}
                        </div>
                      ) : (
                        <div className="text-[10px] text-muted-foreground font-mono mt-0.5 truncate max-w-xs">
                          {org.bucketS3Url}
                        </div>
                      )}
                    </td>
                    <td className="p-3">
                      <Badge variant="outline" className="text-[10px]">
                        {org.isolationMode === 'dedicated_prefix'
                          ? 'Isolated Prefix'
                          : 'Dedicated Bucket'}
                      </Badge>
                      <div className="text-[10px] text-muted-foreground mt-0.5 flex items-center gap-1">
                        <Globe className="size-3" />
                        {org.location}
                      </div>
                    </td>
                    <td className="p-3">
                      {renderStatusBadge(org.provisionStatus)}
                      {org.lastError && (
                        <div
                          className="text-[10px] text-rose-600 mt-0.5 max-w-[200px] truncate"
                          title={org.lastError}
                        >
                          {org.lastError}
                        </div>
                      )}
                    </td>
                    <td className="p-3 pr-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Button
                          size="xs"
                          variant="soft"
                          onClick={() => {
                            setExplorerScope(org.tenantId);
                            setExplorerPrefix('');
                          }}
                        >
                          <FolderIcon className="size-3.5" />
                          Browse R2
                        </Button>
                        <Button
                          size="xs"
                          variant="outline"
                          onClick={() => {
                            setEditingOrg(org);
                            setOrgBucketInput(org.bucketName);
                            setOrgIsolationInput(org.isolationMode);
                            setOrgLocationInput(org.location || 'APAC');
                          }}
                        >
                          <Sliders className="size-3" />
                          Configure
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* SECTION 3: DEDICATED CLOUDFLARE R2 BUCKET LIVE EXPLORER */}
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
        <CardHeader className="pb-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <HardDrive className="size-4 text-primary" />
              Dedicated Cloudflare R2 Bucket Explorer
            </CardTitle>
            <CardDescription className="text-xs">
              Inspect live objects inside Super Admin&apos;s master bucket (`{config.masterBucket || 'masterhrms'}`) or any organization&apos;s dedicated R2 bucket.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={explorerScope}
              onValueChange={(val) => {
                setExplorerScope(val);
                setExplorerPrefix('');
              }}
            >
              <SelectTrigger className="h-8 text-xs w-64">
                <SelectValue placeholder="Choose R2 Bucket..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="platform">
                  Super Admin Master — {config.masterBucket || 'masterhrms'}
                </SelectItem>
                {orgAssignments.map((org) => (
                  <SelectItem key={org.tenantId} value={org.tenantId}>
                    {org.tenantName} — {org.bucketName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              size="xs"
              variant="outline"
              onClick={() => testUploadMutation.mutate()}
              disabled={testUploadMutation.isPending || !config.hasCredentials}
              title={
                config.hasCredentials
                  ? 'Upload a small JSON healthcheck object into this R2 bucket'
                  : 'Save R2 credentials first'
              }
            >
              {testUploadMutation.isPending ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Upload className="size-3.5" />
              )}
              Write Test Object
            </Button>
            <Button
              size="xs"
              variant="outline"
              onClick={() => refetchObjects()}
              disabled={isFetchingObjects}
            >
              <RefreshCw className={`size-3.5 ${isFetchingObjects ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-3 pt-0 text-xs">
          {/* Active Bucket Metadata Bar */}
          <div className="p-3 rounded-lg bg-muted/40 border border-border/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <Server className="size-4 text-primary shrink-0" />
              <span className="font-semibold text-foreground">
                {selectedExplorerOrg
                  ? `${selectedExplorerOrg.tenantName} Dedicated Bucket`
                  : 'Super Admin Master Bucket'}
              </span>
              <Badge variant="soft" className="font-mono text-[10px]">
                {explorerData?.bucketName ||
                  selectedExplorerOrg?.bucketName ||
                  config.masterBucket ||
                  'masterhrms'}
              </Badge>
              <Badge variant="outline" className="text-[10px]">
                {explorerData?.location || config.location || 'APAC'}
              </Badge>
              <Badge
                variant={
                  explorerData?.mode === 'live_r2'
                    ? 'success'
                    : explorerData?.mode === 'r2_error'
                    ? 'destructive'
                    : 'warning'
                }
                className="text-[10px]"
              >
                {explorerData?.mode === 'live_r2'
                  ? 'Live R2 Bucket'
                  : explorerData?.mode === 'r2_error'
                  ? 'R2 Bucket Unreachable'
                  : 'Pending R2 Keys (Showing Tracked Files)'}
              </Badge>
            </div>
            <div className="text-[11px] text-muted-foreground tabular-nums">
              {explorerData?.totalObjects ?? 0} objects · {formatBytes(explorerData?.totalBytes || 0)}
            </div>
          </div>

          {explorerData?.warning && (
            <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[11px] flex items-center gap-2">
              <AlertTriangle className="size-4 shrink-0" />
              <span>{explorerData.warning}</span>
            </div>
          )}

          {/* Breadcrumb & Object Search */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-1 text-[11px] flex-wrap">
              <button
                type="button"
                onClick={() => setExplorerPrefix('')}
                className="font-mono px-2 py-1 rounded bg-muted hover:bg-muted/80 text-foreground font-semibold"
              >
                /root
              </button>
              {breadcrumbs.map((seg, idx) => {
                const target = `${breadcrumbs.slice(0, idx + 1).join('/')}/`;
                return (
                  <React.Fragment key={target}>
                    <ChevronRight className="size-3 text-muted-foreground" />
                    <button
                      type="button"
                      onClick={() => setExplorerPrefix(target)}
                      className="font-mono px-2 py-1 rounded bg-muted/60 hover:bg-muted text-foreground"
                    >
                      {seg}
                    </button>
                  </React.Fragment>
                );
              })}
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="size-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={explorerSearch}
                onChange={(e) => setExplorerSearch(e.target.value)}
                placeholder="Filter keys in bucket..."
                className="pl-8 h-8 text-xs"
              />
            </div>
          </div>

          {/* Objects Table */}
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
                    Source / ETag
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
                      Reading Cloudflare R2 bucket...
                    </td>
                  </tr>
                ) : (explorerData?.folders?.length || 0) === 0 &&
                  (explorerData?.objects?.length || 0) === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-muted-foreground"><EmptyState compact title="No objects found in this R2 bucket path yet." description="" className="my-0 border-0 rounded-none bg-transparent" /></td>
                  </tr>
                ) : (
                  <>
                    {(explorerData?.folders || []).map((f: any) => (
                      <tr
                        key={f.key}
                        className="hover:bg-muted/40 transition-colors cursor-pointer"
                        onClick={() => setExplorerPrefix(f.relativeKey)}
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
                    {(explorerData?.objects || []).map((obj: any) => (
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
                          {obj.lastModified
                            ? new Date(obj.lastModified).toLocaleString()
                            : '—'}
                        </td>
                        <td className="p-3">
                          {obj.source === 'r2' ? (
                            <span className="font-mono text-[10px] text-emerald-600">
                              R2 · {(obj.etag || '').slice(0, 12) || 'verified'}
                            </span>
                          ) : (
                            <Badge variant="warning" className="text-[10px]">
                              Queued for R2 Sync
                            </Badge>
                          )}
                        </td>
                        <td className="p-3 text-right">
                          {obj.source === 'r2' ? (
                            <div className="inline-flex items-center gap-1">
                              <Button
                                size="xs"
                                variant="ghost"
                                onClick={() => handleOpenSignedObject(obj.key, 'preview')}
                              >
                                <Eye className="size-3" />
                                Preview
                              </Button>
                              <Button
                                size="xs"
                                variant="outline"
                                onClick={() => handleOpenSignedObject(obj.key, 'download')}
                              >
                                <Download className="size-3" />
                                Download
                              </Button>
                            </div>
                          ) : (
                            <span className="text-[10px] text-muted-foreground">
                              Add R2 keys to browse live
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

      {/* DIALOG: CONFIGURE / PROVISION SINGLE ORG DEDICATED R2 BUCKET */}
      <Dialog open={Boolean(editingOrg)} onOpenChange={(open) => !open && setEditingOrg(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <Cloud className="size-5 text-primary" />
              Dedicated R2 Bucket: {editingOrg?.tenantName}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Assign or provision a dedicated Cloudflare R2 bucket or isolated namespace for this organization.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 text-xs py-2">
            <div className="space-y-1.5">
              <Label>Isolation Mode</Label>
              <Select
                value={orgIsolationInput}
                onValueChange={(val) =>
                  setOrgIsolationInput(
                    val === 'dedicated_prefix' ? 'dedicated_prefix' : 'dedicated_bucket'
                  )
                }
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="dedicated_bucket">
                    Dedicated R2 Bucket (Recommended)
                  </SelectItem>
                  <SelectItem value="dedicated_prefix">
                    Dedicated Prefix inside Master Bucket ({config.masterBucket || 'masterhrms'})
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {orgIsolationInput === 'dedicated_bucket' && (
              <div className="space-y-1.5">
                <Label>Dedicated Bucket Name (3–63 chars, lowercase alphanumeric &amp; hyphens)</Label>
                <Input
                  value={orgBucketInput}
                  onChange={(e) => setOrgBucketInput(e.target.value.toLowerCase())}
                  placeholder="masterhrms-org-slug"
                  className="h-9 text-xs font-mono"
                />
                <p className="text-[11px] text-muted-foreground">
                  S3 Endpoint: <span className="font-mono">{s3Endpoint}/{orgBucketInput || '...'}</span>
                </p>
              </div>
            )}

            <div className="space-y-1.5">
              <Label>Location Hint</Label>
              <Select value={orgLocationInput} onValueChange={setOrgLocationInput}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="APAC">Asia-Pacific (APAC)</SelectItem>
                  <SelectItem value="WNAM">Western North America (WNAM)</SelectItem>
                  <SelectItem value="ENAM">Eastern North America (ENAM)</SelectItem>
                  <SelectItem value="WEUR">Western Europe (WEUR)</SelectItem>
                  <SelectItem value="EEUR">Eastern Europe (EEUR)</SelectItem>
                  <SelectItem value="OC">Oceania (OC)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setEditingOrg(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={provisionOrgMutation.isPending}
              onClick={() => {
                if (!editingOrg) return;
                provisionOrgMutation.mutate({
                  tenantId: editingOrg.tenantId,
                  bucketName: orgIsolationInput === 'dedicated_bucket' ? orgBucketInput : undefined,
                  isolationMode: orgIsolationInput,
                  location: orgLocationInput,
                });
              }}
            >
              {provisionOrgMutation.isPending ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Cloud className="size-3.5" />
              )}
              Save &amp; Provision Bucket
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
