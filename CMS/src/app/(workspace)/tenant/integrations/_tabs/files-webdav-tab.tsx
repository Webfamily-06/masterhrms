"use client";

import React, { useState, useEffect, useCallback } from "react";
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
  FolderKanban,
  HardDrive,
  Copy,
  Check,
  Plus,
  Trash2,
  RefreshCw,
  Terminal,
  Info,
  Lock,
  AlertTriangle,
} from "lucide-react";

import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/system-states/empty-state";
import { confirmAction } from "@/components/providers/GlobalConfirmDialogHost";

export default function WebdavTokensPage() {
  const [tokens, setTokens] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  // Generate Token State
  const [isGenerateOpen, setIsGenerateOpen] = useState(false);
  const [tokenName, setTokenName] = useState("");
  const [generatedResult, setGeneratedResult] = useState<any>(null);
  const [copied, setCopied] = useState(false);

  const loadTokens = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await api.get<{ tokens?: any[] }>("/v1/files/webdav/tokens");
      setTokens(Array.isArray(data?.tokens) ? data.tokens : []);
    } catch (err: any) {
      const msg = err?.message || "Failed to load WebDAV mount tokens.";
      setLoadError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTokens();
  }, [loadTokens]);

  const handleGenerateToken = async () => {
    if (!tokenName.trim() || isGenerating) return;
    setIsGenerating(true);
    try {
      const data = await api.post<any>("/v1/files/webdav/tokens", {
        tokenName: tokenName.trim(),
      });
      setGeneratedResult(data);
      setTokenName("");
      toast.success("WebDAV mount token generated. Copy it now before closing.");
      await loadTokens();
    } catch (err: any) {
      toast.error(err?.message || "Failed to generate WebDAV mount token.");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleRevokeToken = async (id: string) => {
    if (!(await confirmAction("Are you sure you want to revoke this WebDAV mount token? Any mounted drives will lose access."))) return;
    setRevokingId(id);
    try {
      await api.delete(`/v1/files/webdav/tokens/${id}`);
      toast.success("WebDAV mount token revoked.");
      await loadTokens();
    } catch (err: any) {
      toast.error(err?.message || "Failed to revoke WebDAV mount token.");
    } finally {
      setRevokingId(null);
    }
  };

  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success("WebDAV token copied to clipboard.");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Unable to access clipboard. Please copy the token manually.");
    }
  };

  const webdavUrl =
    (typeof process !== "undefined" && process.env.NEXT_PUBLIC_WEBDAV_URL) ||
    (typeof window !== "undefined"
      ? (window.location.port === "3000"
          ? `${window.location.protocol}//${window.location.hostname}:4000/webdav`
          : `${window.location.origin}/webdav`)
      : (typeof process !== "undefined" && process.env.INTERNAL_API_URL ? `${process.env.INTERNAL_API_URL}/webdav` : (process.env.NODE_ENV === "production" ? "/webdav" : "http://localhost:4000/webdav")));

  return (
    <div className="w-full min-w-0 flex flex-col gap-6 page-enter">
      {/* Header */}
      <PageHeader title="WebDAV Network Drive Gateway" description="Mount your MASTERHRMS file system directly as a virtual network drive in Windows File Explorer, macOS Finder, or Linux." actions={<><div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={loadTokens} disabled={loading} className="gap-1.5">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Button size="sm" className="gap-1.5" onClick={() => setIsGenerateOpen(true)}>
            <Plus className="w-3.5 h-3.5" />
            Generate Mount Token
          </Button>
        </div></>} />

      {/* Strict Read-Only Notification Banner */}
      {loadError && (
        <div
          role="alert"
          className="p-4 rounded-lg border border-destructive/40 bg-destructive/10 text-destructive flex items-center justify-between gap-3 text-xs"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{loadError}</span>
          </div>
          <Button variant="outline" size="sm" onClick={() => void loadTokens()} className="min-h-11 shrink-0">
            Retry
          </Button>
        </div>
      )}

      <div className="p-4 bg-muted/60 border rounded-lg flex items-start gap-3">
        <Info className="w-5 h-5 text-primary shrink-0 mt-0.5" />
        <div className="text-xs space-y-1">
          <p className="font-semibold text-foreground">Strict Read-Only Gateway (RFC 4918 Invariant)</p>
          <p className="text-muted-foreground">
            For security, legal hold, and quota consistency, the WebDAV gateway operates in strict read-only mode.
            You can browse folders, preview docs, and stream files directly inside your desktop OS. New uploads, moves, and deletions must be performed via the web portal.
          </p>
        </div>
      </div>

      {/* OS Setup Guides */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="border rounded-lg p-4 bg-card flex flex-col gap-2">
          <h3 className="font-semibold text-sm flex items-center gap-1.5">
            <Terminal className="w-4 h-4 text-primary" />
            Windows File Explorer
          </h3>
          <p className="text-xs text-muted-foreground">
            Open File Explorer → Right-click "This PC" → "Map network drive" → Enter URL below. Use token as password.
          </p>
          <div className="mt-auto pt-2">
            <code className="text-[11px] bg-muted px-2 py-1 rounded block truncate font-mono">
              {webdavUrl}
            </code>
          </div>
        </div>

        <div className="border rounded-lg p-4 bg-card flex flex-col gap-2">
          <h3 className="font-semibold text-sm flex items-center gap-1.5">
            <Terminal className="w-4 h-4 text-primary" />
            macOS Finder
          </h3>
          <p className="text-xs text-muted-foreground">
            Open Finder → Press <kbd className="px-1 bg-muted rounded">Cmd+K</kbd> → Enter URL below → Connect as Registered User with your token.
          </p>
          <div className="mt-auto pt-2">
            <code className="text-[11px] bg-muted px-2 py-1 rounded block truncate font-mono">
              {webdavUrl}
            </code>
          </div>
        </div>

        <div className="border rounded-lg p-4 bg-card flex flex-col gap-2">
          <h3 className="font-semibold text-sm flex items-center gap-1.5">
            <Terminal className="w-4 h-4 text-primary" />
            Linux (davfs2)
          </h3>
          <p className="text-xs text-muted-foreground">
            Mount to local directory via terminal:
          </p>
          <div className="mt-auto pt-2">
            <code className="text-[11px] bg-muted px-2 py-1 rounded block truncate font-mono">
              mount -t davfs {webdavUrl} /mnt/hrms
            </code>
          </div>
        </div>
      </div>

      {/* Active Tokens Table */}
      <div className="flex flex-col gap-3">
        <h3 className="text-base font-semibold">Active WebDAV Access Tokens</h3>
        <div className="border rounded-lg overflow-hidden bg-card">
          <table className="w-full text-sm text-left">
            <thead className="bg-muted/50 text-muted-foreground text-xs uppercase border-b">
              <tr>
                <th className="p-3">Token Name</th>
                <th className="p-3">Prefix</th>
                <th className="p-3">Last Used</th>
                <th className="p-3">Expires At</th>
                <th className="p-3 text-right">Revoke</th>
              </tr>
            </thead>
            <tbody>
              {tokens.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-muted-foreground text-sm"><EmptyState compact title="No active WebDAV tokens" description="Generate one above to mount the drive on your computer." className="my-0 border-0 rounded-none bg-transparent" /></td>
                </tr>
              ) : (
                tokens.map((tok) => (
                  <tr key={tok.id} className="border-b hover:bg-muted/30">
                    <td className="p-3 font-medium">{tok.tokenName}</td>
                    <td className="p-3 font-mono text-xs">{tok.prefix}••••••••</td>
                    <td className="p-3 text-xs text-muted-foreground">
                      {tok.lastUsedAt ? new Date(tok.lastUsedAt).toLocaleString() : "Never"}
                    </td>
                    <td className="p-3 text-xs text-muted-foreground">
                      {tok.expiresAt ? new Date(tok.expiresAt).toLocaleDateString() : "Never"}
                    </td>
                    <td className="p-3 text-right">
                      <Button aria-label="Revoke Token"
                        variant="ghost"
                        size="icon"
                        disabled={revokingId === tok.id}
                        className="min-h-11 min-w-11 text-destructive hover:bg-destructive/10"
                        onClick={() => handleRevokeToken(tok.id)}
                        title="Revoke Token"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Generate Token Dialog */}
      <Dialog open={isGenerateOpen} onOpenChange={(open) => {
        if (!open) {
          setIsGenerateOpen(false);
          setGeneratedResult(null);
        }
      }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Generate WebDAV Mount Token</DialogTitle>
          </DialogHeader>

          {!generatedResult ? (
            <div className="flex flex-col gap-3 py-2 text-sm">
              <p className="text-xs text-muted-foreground">
                Give this token a friendly name (e.g. "Work Laptop Windows Mount").
              </p>
              <div>
                <label className="text-xs font-semibold block mb-1">Token Name</label>
                <Input
                  placeholder="e.g. My MacBook Pro"
                  value={tokenName}
                  onChange={(e) => setTokenName(e.target.value)}
                />
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-4 py-2">
              <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded text-xs text-amber-700 dark:text-amber-400">
                Please copy this secret token immediately. It will never be shown again!
              </div>

              <div className="flex items-center gap-2">
                <code className="text-xs bg-muted p-2 rounded flex-1 font-mono break-all border select-all">
                  {generatedResult.token}
                </code>
                <Button aria-label="Confirm"
                  size="icon"
                  variant="outline"
                  className="h-9 w-9 shrink-0"
                  onClick={() => copyToClipboard(generatedResult.token)}
                >
                  {copied ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4" />}
                </Button>
              </div>
            </div>
          )}

          <DialogFooter>
            {!generatedResult ? (
              <>
                <Button variant="outline" className="min-h-11" onClick={() => setIsGenerateOpen(false)}>
                  Cancel
                </Button>
                <Button className="min-h-11" onClick={handleGenerateToken} disabled={!tokenName.trim() || isGenerating}>
                  {isGenerating ? "Generating..." : "Generate Token"}
                </Button>
              </>
            ) : (
              <Button onClick={() => {
                setIsGenerateOpen(false);
                setGeneratedResult(null);
              }}>
                Done
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
