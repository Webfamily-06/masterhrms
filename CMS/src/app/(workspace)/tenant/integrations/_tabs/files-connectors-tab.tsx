"use client";

import React, { useState, useEffect } from "react";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Cloud,
  RefreshCw,
  FolderSync,
  Plus,
  Trash2,
  FileText,
  Download,
} from "lucide-react";

import { PageHeader } from "@/components/ui/page-header";
import { CanonicalFileIcon, resolveCanonicalFileKind } from "@/components/ui/document-export-icons";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function ExternalConnectorsPage() {
  const [connections, setConnections] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  // Connect dialog
  const [isConnectOpen, setIsConnectOpen] = useState(false);
  const [selectedProvider, setSelectedProvider] = useState<"GOOGLE_DRIVE" | "ONEDRIVE" | "DROPBOX">("GOOGLE_DRIVE");
  const [connectionName, setConnectionName] = useState("");
  const [accountEmail, setAccountEmail] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [syncMode, setSyncMode] = useState<"BIDIRECTIONAL" | "IMPORT_ONLY" | "EXPORT_ONLY">("BIDIRECTIONAL");
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [isCreating, setIsCreating] = useState(false);

  // Disconnect confirmation dialog
  const [disconnectTarget, setDisconnectTarget] = useState<any | null>(null);

  // Remote browser dialog
  const [browsingConnection, setBrowsingConnection] = useState<any>(null);
  const [remoteFiles, setRemoteFiles] = useState<any[]>([]);
  const [isImporting, setIsImporting] = useState<string | null>(null);

  // Sync state
  const [syncingId, setSyncingId] = useState<string | null>(null);

  const loadConnections = async () => {
    setLoading(true);
    try {
      const d: any = await api.get("/v1/files/connectors");
      setConnections(d?.connections || d?.data?.connections || []);
    } catch (err: any) {
      toast.error(err?.message || "Failed to load external cloud storage connectors.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadConnections();
  }, []);

  const validateConnectorForm = (): boolean => {
    const errors: Record<string, string> = {};
    const cleanName = connectionName.trim();
    const cleanEmail = accountEmail.trim();
    const cleanToken = accessToken.trim();

    if (cleanName.length < 2) {
      errors.connectionName = "Connection name is required (at least 2 characters).";
    }
    if (!cleanEmail || !EMAIL_RE.test(cleanEmail)) {
      errors.accountEmail = "A valid cloud account email address is required.";
    }
    if (!cleanToken) {
      errors.accessToken = "A valid provider OAuth access token or service credential is required.";
    } else if (cleanToken.length < 8) {
      errors.accessToken = "Access token must be at least 8 characters long.";
    } else if (/^(token-\d+-|dummy|placeholder|test-token|fake)/i.test(cleanToken)) {
      errors.accessToken = "Please provide a real provider OAuth token or service credential.";
    }

    setFormErrors(errors);
    if (Object.keys(errors).length > 0) {
      toast.error(Object.values(errors)[0]);
      return false;
    }
    return true;
  };

  const handleCreateConnection = async () => {
    if (!validateConnectorForm()) return;
    setIsCreating(true);
    try {
      await api.post("/v1/files/connectors", {
        provider: selectedProvider,
        connectionName: connectionName.trim(),
        accountEmail: accountEmail.trim(),
        accessToken: accessToken.trim(),
        syncMode,
      });
      toast.success(`Connected "${connectionName.trim()}" successfully.`);
      setIsConnectOpen(false);
      setConnectionName("");
      setAccountEmail("");
      setAccessToken("");
      setFormErrors({});
      await loadConnections();
    } catch (err: any) {
      toast.error(err?.message || "Failed to authenticate and save cloud storage connector.");
    } finally {
      setIsCreating(false);
    }
  };

  const handleDisconnect = async (id: string) => {
    try {
      await api.delete(`/v1/files/connectors/${id}`);
      toast.success("External storage connector disconnected.");
      setDisconnectTarget(null);
      await loadConnections();
    } catch (err: any) {
      toast.error(err?.message || "Failed to disconnect external storage connector.");
    }
  };

  const handleSyncNow = async (id: string) => {
    setSyncingId(id);
    try {
      await api.post(`/v1/files/connectors/${id}/sync`, {});
      toast.success("Cloud connector synchronized.");
      await loadConnections();
    } catch (err: any) {
      toast.error(err?.message || "Failed to sync external storage connector.");
    } finally {
      setSyncingId(null);
    }
  };

  const handleOpenRemoteBrowser = async (conn: any) => {
    setBrowsingConnection(conn);
    setRemoteFiles([]);
    try {
      const d: any = await api.get(`/v1/files/connectors/${conn.id}/remote-files`);
      setRemoteFiles(d?.files || d?.data?.files || []);
    } catch (err: any) {
      toast.error(err?.message || "Failed to fetch remote files from connector.");
    }
  };

  const handleImportFile = async (remoteItem: any) => {
    if (!browsingConnection) return;
    setIsImporting(remoteItem.id);
    try {
      await api.post(`/v1/files/connectors/${browsingConnection.id}/import`, { remoteItem });
      toast.success(`Successfully imported "${remoteItem.name}" into File Manager!`);
    } catch (err: any) {
      toast.error(err?.message || `Failed to import "${remoteItem.name}".`);
    } finally {
      setIsImporting(null);
    }
  };

  return (
    <div className="w-full min-w-0 flex flex-col gap-6 page-enter">
      {/* Header */}
      <PageHeader
        title="External Cloud Storage Connectors"
        description="Seamlessly bridge Google Drive, OneDrive, and Dropbox files into MASTERHRMS with zero byte duplication."
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={loadConnections} disabled={loading} className="gap-1.5">
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Button
              size="sm"
              className="gap-1.5"
              onClick={() => {
                setFormErrors({});
                setIsConnectOpen(true);
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              Add Connector
            </Button>
          </div>
        }
      />

      {/* Connectors Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {connections.length === 0 ? (
          <div className="col-span-full border border-dashed rounded-lg p-12 text-center text-muted-foreground">
            <FolderSync className="w-10 h-10 mx-auto mb-2 text-muted-foreground/60" />
            <h3 className="font-semibold text-foreground">No cloud connectors linked</h3>
            <p className="text-xs mt-1 mb-4">Connect your corporate Google Drive or OneDrive account to start syncing.</p>
            <Button
              size="sm"
              onClick={() => {
                setFormErrors({});
                setIsConnectOpen(true);
              }}
            >
              Connect Cloud Drive
            </Button>
          </div>
        ) : (
          connections.map((conn) => (
            <div key={conn.id} className="border rounded-xl p-5 bg-card flex flex-col justify-between gap-4 shadow-sm">
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <Badge variant="outline" className="font-mono text-xs uppercase">
                    {conn.provider.replace("_", " ")}
                  </Badge>
                  <Badge
                    variant={conn.status === "CONNECTED" ? "default" : "destructive"}
                    className="text-[10px]"
                  >
                    {conn.status}
                  </Badge>
                </div>

                <div>
                  <h3 className="font-semibold text-base">{conn.connectionName}</h3>
                  <p className="text-xs text-muted-foreground truncate">{conn.accountEmail}</p>
                </div>

                <div className="text-xs bg-muted/40 p-2.5 rounded flex flex-col gap-1 font-mono">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Sync Mode:</span>
                    <span>{conn.syncMode}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Last Synced:</span>
                    <span>{conn.lastSyncedAt ? new Date(conn.lastSyncedAt).toLocaleTimeString() : "Never"}</span>
                  </div>
                  {conn.unresolvedConflictsCount > 0 && (
                    <div className="flex justify-between text-amber-600 font-bold">
                      <span>Conflicts:</span>
                      <span>{conn.unresolvedConflictsCount} pending</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Action Bar */}
              <div className="flex items-center justify-between pt-2 border-t gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs gap-1 flex-1"
                  onClick={() => handleOpenRemoteBrowser(conn)}
                >
                  <FileText className="w-3.5 h-3.5" />
                  Browse Files
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs gap-1"
                  onClick={() => handleSyncNow(conn.id)}
                  disabled={syncingId === conn.id}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingId === conn.id ? "animate-spin" : ""}`} />
                  Sync
                </Button>
                <Button aria-label="Disconnect"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-destructive hover:bg-destructive/10"
                  onClick={() => setDisconnectTarget(conn)}
                  title="Disconnect"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Connect Account Dialog */}
      <Dialog open={isConnectOpen} onOpenChange={setIsConnectOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Connect Cloud Storage Provider</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-3 py-2 text-sm">
            <div>
              <label className="text-xs font-semibold block mb-1">Provider</label>
              <select
                className="w-full h-9 rounded-md border bg-background px-3 text-sm"
                value={selectedProvider}
                onChange={(e) => setSelectedProvider(e.target.value as any)}
              >
                <option value="GOOGLE_DRIVE">Google Drive</option>
                <option value="ONEDRIVE">Microsoft OneDrive</option>
                <option value="DROPBOX">Dropbox</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">
                Connection Name <span className="text-rose-500">*</span>
              </label>
              <Input
                placeholder="e.g. Corporate Google Drive"
                value={connectionName}
                onChange={(e) => {
                  setConnectionName(e.target.value);
                  if (formErrors.connectionName) setFormErrors((prev) => ({ ...prev, connectionName: "" }));
                }}
              />
              {formErrors.connectionName && (
                <p className="text-[11px] text-rose-600 mt-1">{formErrors.connectionName}</p>
              )}
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">
                Account Email <span className="text-rose-500">*</span>
              </label>
              <Input
                type="email"
                placeholder="admin@company.com"
                value={accountEmail}
                onChange={(e) => {
                  setAccountEmail(e.target.value);
                  if (formErrors.accountEmail) setFormErrors((prev) => ({ ...prev, accountEmail: "" }));
                }}
              />
              {formErrors.accountEmail && (
                <p className="text-[11px] text-rose-600 mt-1">{formErrors.accountEmail}</p>
              )}
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">
                Access Token / Service Credential <span className="text-rose-500">*</span>
              </label>
              <Input
                type="password"
                placeholder="Enter provider OAuth token or service access key"
                value={accessToken}
                onChange={(e) => {
                  setAccessToken(e.target.value);
                  if (formErrors.accessToken) setFormErrors((prev) => ({ ...prev, accessToken: "" }));
                }}
              />
              {formErrors.accessToken ? (
                <p className="text-[11px] text-rose-600 mt-1">{formErrors.accessToken}</p>
              ) : (
                <p className="text-[11px] text-muted-foreground mt-1">
                  Required: supply a real OAuth token or service credential issued by your storage provider.
                </p>
              )}
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Synchronization Mode</label>
              <select
                className="w-full h-9 rounded-md border bg-background px-3 text-sm"
                value={syncMode}
                onChange={(e) => setSyncMode(e.target.value as any)}
              >
                <option value="BIDIRECTIONAL">Bidirectional Sync</option>
                <option value="IMPORT_ONLY">Import Only (Cloud to HRMS)</option>
                <option value="EXPORT_ONLY">Export Only (HRMS to Cloud)</option>
              </select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsConnectOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleCreateConnection} disabled={isCreating}>
              {isCreating ? "Connecting..." : "Authenticate & Connect"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Disconnect Confirmation Dialog */}
      <AlertDialog open={Boolean(disconnectTarget)} onOpenChange={(open) => !open && setDisconnectTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Disconnect {disconnectTarget?.connectionName}?</AlertDialogTitle>
            <AlertDialogDescription>
              This revokes the external cloud storage connection for your workspace. Already imported files in File Manager remain intact.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-rose-600 hover:bg-rose-700 text-white"
              onClick={() => disconnectTarget && handleDisconnect(disconnectTarget.id)}
            >
              Disconnect
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Remote File Browser Dialog */}
      <Dialog
        open={Boolean(browsingConnection)}
        onOpenChange={(open) => !open && setBrowsingConnection(null)}
      >
        <DialogContent className="max-w-2xl max-h-[80vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Cloud className="w-5 h-5 text-primary" />
              Remote Files in {browsingConnection?.connectionName}
            </DialogTitle>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto py-2">
            <div className="border rounded-md divide-y">
              {remoteFiles.map((rf) => (
                <div key={rf.id} className="p-3 flex items-center justify-between hover:bg-muted/40 text-sm">
                  <div className="flex items-center gap-3">
                    {(() => {
                      const canonicalKind = resolveCanonicalFileKind(rf.name);
                      return canonicalKind ? (
                        <CanonicalFileIcon kind={canonicalKind} className="size-4 shrink-0" />
                      ) : (
                        <FileText className="w-4 h-4 text-muted-foreground" />
                      );
                    })()}
                    <div>
                      <p className="font-medium text-xs truncate max-w-sm">{rf.name}</p>
                      <p className="text-[11px] text-muted-foreground font-mono">
                        {(rf.size / 1024).toFixed(1)} KB • {new Date(rf.modifiedAt).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs gap-1"
                    onClick={() => handleImportFile(rf)}
                    disabled={isImporting === rf.id}
                  >
                    <Download className={`w-3 h-3 ${isImporting === rf.id ? "animate-spin" : ""}`} />
                    Import to HRMS
                  </Button>
                </div>
              ))}
            </div>
          </div>
          <DialogFooter>
            <Button onClick={() => setBrowsingConnection(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
