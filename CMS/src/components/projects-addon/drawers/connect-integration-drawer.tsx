"use client";

import React, { useEffect, useState } from "react";
import { X, User, Calendar, Zap, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { type ProjectIntegrationItem } from "../types";

export interface IntegrationConnectCredentials {
  baseUrl?: string;
  workspaceKey?: string;
  apiToken?: string;
  webhookSecret?: string;
}

interface ConnectIntegrationDrawerProps {
  open: boolean;
  integration: ProjectIntegrationItem | null;
  workspaceName: string;
  connecting: boolean;
  onClose: () => void;
  onConfirmConnect: (credentials?: IntegrationConnectCredentials) => Promise<void>;
}

export function ConnectIntegrationDrawer({
  open,
  integration,
  workspaceName,
  connecting,
  onClose,
  onConfirmConnect,
}: ConnectIntegrationDrawerProps) {
  const [workspaceKey, setWorkspaceKey] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [apiToken, setApiToken] = useState("");
  const [webhookSecret, setWebhookSecret] = useState("");

  useEffect(() => {
    if (open && integration) {
      setWorkspaceKey((integration as any).workspaceKey || "");
      setBaseUrl((integration as any).baseUrl || "");
      setApiToken("");
      setWebhookSecret("");
    }
  }, [open, integration?.providerKey]);

  if (!open || !integration) return null;

  return (
    <div className="fixed inset-0 z-[1050] flex justify-end bg-black/30 backdrop-blur-[1px]" onClick={onClose}>
      <div
        data-testid="connect-integration-drawer"
        onClick={(e) => e.stopPropagation()}
        className="h-full w-full max-w-[440px] bg-card border-l border-border shadow-2xl flex flex-col justify-between p-6"
      >
        <div className="space-y-6 overflow-y-auto">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="size-8 rounded-xl inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
            >
              <X className="size-4" />
            </button>
          </div>

          {/* App <-> Workspace Bridge */}
          <div className="flex flex-col items-center text-center gap-4 pt-2">
            <div className="flex items-center gap-3">
              <div className="size-12 rounded-2xl bg-muted/60 border border-border/70 flex items-center justify-center font-bold text-sm text-foreground uppercase">
                {integration.name.slice(0, 2)}
              </div>
              <div className="flex items-center gap-1.5">
                <span className="size-1.5 rounded-full bg-amber-400" />
                <span className="size-1.5 rounded-full bg-amber-400" />
                <span className="size-1.5 rounded-full bg-amber-400" />
              </div>
              <div className="size-12 rounded-2xl bg-slate-900 text-white flex items-center justify-center font-bold text-xs uppercase">
                {workspaceName.slice(0, 2) || "WS"}
              </div>
            </div>
            <h3 className="text-lg font-bold text-foreground">
              Connecting {integration.name} to {workspaceName}
            </h3>
          </div>

          {/* Permissions Card */}
          <div className="border border-border/80 rounded-2xl p-5 space-y-4 bg-muted/15">
            <div className="space-y-2 border-b border-border/60 pb-4">
              <h4 className="text-sm font-semibold text-foreground leading-snug">
                This app is requesting access to your {workspaceName} account. Continue connecting if you agree
              </h4>
              <p className="text-xs text-muted-foreground leading-relaxed">
                {integration.description}
              </p>
            </div>

            <div className="space-y-4 text-xs">
              <div className="flex items-start gap-3">
                <User className="size-4 text-muted-foreground mt-0.5 shrink-0" />
                <div>
                  <p className="font-semibold text-foreground">Contact</p>
                  <p className="text-muted-foreground text-[11px]">
                    This includes project members, prospects, and assignee list.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Calendar className="size-4 text-muted-foreground mt-0.5 shrink-0" />
                <div>
                  <p className="font-semibold text-foreground">Create timeline Events</p>
                  <p className="text-muted-foreground text-[11px]">
                    Grant Access to manage custom activities and sprint deadlines on workspace records.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Zap className="size-4 text-muted-foreground mt-0.5 shrink-0" />
                <div>
                  <p className="font-semibold text-foreground">Basic Functionality</p>
                  <p className="text-muted-foreground text-[11px]">
                    The basic scope required for authentication and webhook synchronization.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Connection Vault Configuration */}
          <div className="border border-border/80 rounded-2xl p-5 space-y-3 bg-card">
            <div className="flex items-center gap-2">
              <KeyRound className="size-4 text-primary" />
              <h4 className="text-xs font-bold text-foreground">Connection Vault Credentials (Optional)</h4>
            </div>
            <div className="space-y-2.5 text-xs">
              <div>
                <label className="text-[11px] font-medium text-muted-foreground block mb-1">Workspace / Repo Key</label>
                <Input
                  value={workspaceKey}
                  onChange={(e) => setWorkspaceKey(e.target.value)}
                  placeholder="e.g. org/repo or channel-id"
                  className="h-9 text-xs rounded-xl"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-muted-foreground block mb-1">Instance / Webhook URL</label>
                <Input
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder="https://..."
                  className="h-9 text-xs rounded-xl"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-muted-foreground block mb-1">API Token / OAuth Key</label>
                <Input
                  type="password"
                  value={apiToken}
                  onChange={(e) => setApiToken(e.target.value)}
                  placeholder="Encrypted in workspace vault"
                  className="h-9 text-xs rounded-xl"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-muted-foreground block mb-1">Webhook Signing Secret</label>
                <Input
                  type="password"
                  value={webhookSecret}
                  onChange={(e) => setWebhookSecret(e.target.value)}
                  placeholder="Optional HMAC secret"
                  className="h-9 text-xs rounded-xl"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Footer Buttons */}
        <div className="grid grid-cols-2 gap-3 pt-4 border-t border-border/60">
          <Button type="button" variant="outline" onClick={onClose} className="h-10 rounded-xl text-xs font-semibold">
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={connecting}
            data-testid="btn-confirm-connect-app"
            onClick={() =>
              onConfirmConnect({
                workspaceKey: workspaceKey.trim() || undefined,
                baseUrl: baseUrl.trim() || undefined,
                apiToken: apiToken.trim() || undefined,
                webhookSecret: webhookSecret.trim() || undefined,
              })
            }
            className="h-10 rounded-xl text-xs font-semibold"
          >
            {connecting ? "Connecting..." : "Connect App"}
          </Button>
        </div>
      </div>
    </div>
  );
}
