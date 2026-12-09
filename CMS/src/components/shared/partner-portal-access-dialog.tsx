"use client";

import React, { useState, useEffect } from "react";
import { useMutation } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";

export interface PartnerPortalRecord {
  id: string;
  name: string;
  email?: string | null;
  portalUserId?: string | null;
  portalApprovalStatus?: string | null;
  portalLoginEnabled?: boolean | null;
  portalApprovedAt?: string | null;
}

interface PartnerPortalAccessDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kind: "customer" | "vendor";
  partner: PartnerPortalRecord | null;
  onUpdated: () => void;
}

export function PartnerPortalStatusBadge({
  status,
  enabled,
}: {
  status?: string | null;
  enabled?: boolean | null;
}) {
  if (status === "approved" && enabled) {
    return (
      <Badge variant="success" className="gap-1">
        <i className="ph-fill ph-check-circle text-xs" />
        <span>Approved</span>
      </Badge>
    );
  }
  if (status === "suspended") {
    return (
      <Badge variant="destructive" className="gap-1">
        <i className="ph-fill ph-prohibit text-xs" />
        <span>Suspended</span>
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="gap-1 text-muted-foreground">
      <i className="ph ph-clock text-xs" />
      <span>Pending</span>
    </Badge>
  );
}

export function PartnerPortalAccessDialog({
  open,
  onOpenChange,
  kind,
  partner,
  onUpdated,
}: PartnerPortalAccessDialogProps) {
  const [password, setPassword] = useState("");
  const [issuedCredentials, setIssuedCredentials] = useState<{
    email: string;
    temporaryPassword?: string;
  } | null>(null);

  useEffect(() => {
    if (!open) {
      setPassword("");
      setIssuedCredentials(null);
    }
  }, [open, partner?.id]);

  const label = kind === "customer" ? "Customer" : "Vendor";
  const endpointBase = kind === "customer" ? "/api/customers" : "/api/suppliers";
  const isApproved = partner?.portalApprovalStatus === "approved" && Boolean(partner?.portalLoginEnabled);

  const mutation = useMutation({
    mutationFn: async (action: "approve" | "reset_password" | "suspend" | "revoke") => {
      if (!partner) throw new Error("No partner selected");
      const res = await api.post<any>(`${endpointBase}/${partner.id}/portal-access`, {
        action,
        ...(password.trim() ? { password: password.trim() } : {}),
      });
      return res?.data || res;
    },
    onSuccess: (payload: any, action) => {
      const data = payload?.data || payload || {};
      if (action === "approve" || action === "reset_password") {
        toast.success(payload?.message || `${label} portal login approved and active.`);
        setIssuedCredentials({
          email: data.email || partner?.email || "",
          temporaryPassword: data.temporaryPassword,
        });
        setPassword("");
      } else {
        toast.success(payload?.message || `${label} portal login access disabled.`);
        setIssuedCredentials(null);
      }
      onUpdated();
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || `Failed to update ${label.toLowerCase()} login access.`);
    },
  });

  const copyText = (text: string, what: string) => {
    navigator.clipboard?.writeText(text);
    toast.success(`${what} copied to clipboard`);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <i className="ph-duotone ph-key text-primary text-xl" />
            <span>{label} Portal Login Access</span>
          </DialogTitle>
          <DialogDescription>
            Approve and provision workspace login credentials for <strong>{partner?.name}</strong>. Only approved{" "}
            {label.toLowerCase()}s can sign into the workspace portal.
          </DialogDescription>
        </DialogHeader>

        {partner ? (
          <div className="space-y-5 py-2">
            <div className="rounded-xl border border-border/80 bg-muted/30 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted-foreground">Portal Status</span>
                <PartnerPortalStatusBadge
                  status={partner.portalApprovalStatus}
                  enabled={partner.portalLoginEnabled}
                />
              </div>
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="text-xs font-medium text-muted-foreground">Login Email</span>
                <span className="font-mono text-xs text-foreground">{partner.email || "No email set"}</span>
              </div>
              {partner.portalApprovedAt ? (
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="text-xs font-medium text-muted-foreground">Approved On</span>
                  <span className="text-xs text-foreground">
                    {new Date(partner.portalApprovedAt).toLocaleString()}
                  </span>
                </div>
              ) : null}
            </div>

            {!partner.email ? (
              <Alert variant="warning">
                Add an email address to this {label.toLowerCase()} record first before approving portal login.
              </Alert>
            ) : (
              <>
                <div className="space-y-2">
                  <Label htmlFor="partner-portal-password">
                    {isApproved ? "New Password (optional — for password reset)" : "Portal Password (optional)"}
                  </Label>
                  <Input
                    id="partner-portal-password"
                    type="password"
                    placeholder="Leave blank to auto-generate a secure password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    minLength={8}
                  />
                  <p className="text-xs text-muted-foreground">
                    Minimum 8 characters. If left blank on first approval, a strong temporary password is generated once.
                  </p>
                </div>

                {issuedCredentials ? (
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-2">
                    <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-semibold text-xs">
                      <i className="ph-fill ph-shield-check text-base" />
                      <span>Workspace Login Ready — Share With {label}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-muted-foreground">Email:</span>
                      <div className="flex items-center gap-1.5">
                        <code className="font-mono font-semibold">{issuedCredentials.email}</code>
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          onClick={() => copyText(issuedCredentials.email, "Login email")}
                        >
                          <i className="ph ph-copy text-xs" />
                        </Button>
                      </div>
                    </div>
                    {issuedCredentials.temporaryPassword ? (
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-muted-foreground">Temporary Password:</span>
                        <div className="flex items-center gap-1.5">
                          <code className="font-mono font-semibold">{issuedCredentials.temporaryPassword}</code>
                          <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            onClick={() =>
                              copyText(issuedCredentials.temporaryPassword!, "Temporary password")
                            }
                          >
                            <i className="ph ph-copy text-xs" />
                          </Button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </>
            )}
          </div>
        ) : null}

        <DialogFooter className="gap-2">
          {isApproved ? (
            <>
              <Button
                type="button"
                variant="destructive"
                disabled={mutation.isPending}
                onClick={() => mutation.mutate("suspend")}
              >
                <i className="ph ph-prohibit me-1.5" />
                Suspend Login
              </Button>
              <Button
                type="button"
                variant="primary"
                disabled={mutation.isPending || !partner?.email || password.trim().length < 8}
                onClick={() => mutation.mutate("reset_password")}
              >
                <i className="ph ph-key me-1.5" />
                Update Password
              </Button>
            </>
          ) : (
            <Button
              type="button"
              variant="primary"
              disabled={mutation.isPending || !partner?.email}
              onClick={() => mutation.mutate("approve")}
            >
              <i className="ph ph-check-circle me-1.5" />
              {mutation.isPending ? "Approving..." : `Approve & Enable ${label} Login`}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
