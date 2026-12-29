"use client";

import React, { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Fingerprint, ShieldAlert, ShieldCheck, Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  AADHAAR_WORKFLOW_LABELS,
  type AadhaarEsignEspStatus,
  type HrLetterWorkflowType,
} from "@/lib/constants/aadhaar-esign";

export { AADHAAR_WORKFLOW_LABELS };
export type { AadhaarEsignEspStatus, HrLetterWorkflowType };

interface AadhaarEsignInitiateResponse {
  provider?: string;
  externalDocumentId?: string;
  data?: {
    provider?: string;
    externalDocumentId?: string;
  };
}

export function useAadhaarEsignEspStatus(enabled = true) {
  return useQuery<AadhaarEsignEspStatus | null>({
    queryKey: ["aadhaar-esign-esp-status"],
    enabled,
    staleTime: 60_000,
    queryFn: async () => {
      try {
        const res = await api.get<AadhaarEsignEspStatus | { data?: AadhaarEsignEspStatus }>(
          "/esignature/aadhaar-esp/status"
        );
        if (res && typeof res === "object" && "data" in res && res.data) {
          return res.data;
        }
        return (res as AadhaarEsignEspStatus) || null;
      } catch {
        return null;
      }
    },
  });
}

export function AadhaarEsignStatusBar({ enabled = true }: { enabled?: boolean }) {
  const { data: status, isLoading } = useAadhaarEsignEspStatus(enabled);
  const configured = Boolean(status?.configured);

  return (
    <div
      role="region"
      aria-label="India Aadhaar eSign ESP Status"
      data-testid="aadhaar-esign-status-bar"
      className={`rounded-xl border p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4 ${
        configured
          ? "border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-100"
          : "border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100"
      }`}
    >
      <div className="flex items-start gap-3 min-w-0">
        {configured ? (
          <ShieldCheck className="size-5 text-emerald-700 dark:text-emerald-300 shrink-0 mt-0.5" aria-hidden="true" />
        ) : (
          <ShieldAlert className="size-5 text-amber-800 dark:text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
        )}
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold leading-snug">
              India Aadhaar eSign / CCA DSC Gateway
            </h3>
            <Badge
              variant="outline"
              data-testid="aadhaar-esp-badge"
              className={
                configured
                  ? "border-emerald-600/40 bg-emerald-100 text-emerald-900 dark:bg-emerald-900/50 dark:text-emerald-100 font-semibold"
                  : "border-amber-700/40 bg-amber-100 text-amber-950 dark:bg-amber-900/50 dark:text-amber-100 font-semibold"
              }
            >
              {isLoading
                ? "Checking ESP..."
                : configured
                  ? `ESP Active (${status?.provider?.toUpperCase()})`
                  : "ESP Not Configured"}
            </Badge>
          </div>
          <p className="text-sm leading-relaxed opacity-90">
            {status?.message ||
              "ESP Not Configured — Connect a CCA-licensed ESP (Leegality or Digio) to enable legally binding IT Act Section 3A Aadhaar eSign for Offer Letters, Employment Contracts, and Exit Letters."}
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {(Object.keys(AADHAAR_WORKFLOW_LABELS) as HrLetterWorkflowType[]).map((wf) => (
              <span
                key={wf}
                className="inline-flex items-center gap-1 rounded-md border border-current/20 px-2 py-0.5 text-xs font-medium"
              >
                <Fingerprint className="size-3" aria-hidden="true" />
                {AADHAAR_WORKFLOW_LABELS[wf]}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function AadhaarEsignInitiateButton({
  envelopeId,
  workflowType = "offer_letter",
  disabled = false,
  espConfigured,
}: {
  envelopeId: string;
  workflowType?: HrLetterWorkflowType;
  disabled?: boolean;
  espConfigured?: boolean;
}) {
  const [lastNotice, setLastNotice] = useState<string | null>(null);

  const initiateMutation = useMutation({
    mutationFn: async () => {
      return await api.post<AadhaarEsignInitiateResponse>(
        `/esignature/envelopes/${envelopeId}/initiate-aadhaar-esign`,
        {
          workflowType,
          signMode: "aadhaar_esign",
        }
      );
    },
    onSuccess: (res) => {
      setLastNotice(null);
      const provider = res?.provider || res?.data?.provider || "ESP";
      const externalId = res?.externalDocumentId || res?.data?.externalDocumentId || "queued";
      toast.success(`Aadhaar eSign initiated via ${String(provider).toUpperCase()} (${externalId}).`);
    },
    onError: (err: unknown) => {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : "ESP Not Configured — Aadhaar eSign fails closed without CCA credentials.";
      setLastNotice(msg);
      toast.error(msg);
    },
  });

  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      className="min-h-11 gap-1.5"
      disabled={disabled || initiateMutation.isPending}
      title={
        lastNotice ||
        (espConfigured
          ? "Initiate legally binding CCA Aadhaar eSign"
          : "ESP Not Configured — fails closed until Leegality/Digio credentials are configured")
      }
      onClick={() => initiateMutation.mutate()}
    >
      {initiateMutation.isPending ? (
        <Loader2 className="size-4 animate-spin" />
      ) : (
        <Fingerprint className="size-4" />
      )}
      <span>{espConfigured ? "Aadhaar eSign" : "Aadhaar eSign (ESP Not Configured)"}</span>
    </Button>
  );
}
