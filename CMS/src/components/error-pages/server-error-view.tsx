"use client";

import React, { useState, useMemo, useEffect } from "react";
import {
  ArrowLeft,
  RefreshCw,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  X,
} from "lucide-react";
import { useCurrentProfile } from "@/lib/session";
import { getAuthToken } from "@/lib/api";
import { resolveDefaultRoute, extractRolesFromToken } from "@/lib/auth-navigation";
import { useTenantBranding } from "@/lib/useTenantBranding";
import { CompassOtterErrorShell } from "./compass-otter-error-shell";

export interface ServerErrorViewProps {
  error?: Error | any;
  reset?: () => void;
  customTitle?: string;
  customMessage?: string;
}

/**
 * Sanitize error message and stack trace to prevent leaking credentials,
 * API tokens, database connection strings, or internal secrets to end users.
 */
function sanitizeError(
  error: Error | any,
  incidentId: string,
  timestampIso: string
): { summary: string; details: string; incidentId: string } {
  if (!error) {
    return {
      summary: "Internal Server Error (HTTP 500)",
      details: `Incident ID: ${incidentId}\nTimestamp: ${timestampIso}\nStatus: 500 Internal Server Error\nDescription: An unexpected server-side error interrupted request processing.`,
      incidentId,
    };
  }

  let errorName = "Error";
  let errorMessage = "An unexpected server condition was encountered.";
  let errorStack = "";

  if (typeof error === "string") {
    errorMessage = error;
  } else if (error instanceof Error) {
    errorName = error.name || "Error";
    errorMessage = error.message || String(error);
    errorStack = error.stack || "";
  } else if (typeof error === "object") {
    try {
      errorName = error.name || error.status || "Error";
      errorMessage = error.message || error.statusText || JSON.stringify(error);
      errorStack = error.stack || "";
    } catch {
      errorMessage = String(error);
    }
  }

  const sanitize = (text: string) =>
    text
      .replace(/(mysql|postgres|postgresql|mongodb(?:\+srv)?):\/\/([^:]+):([^@]+)@/gi, "$1://$2:***@")
      .replace(/Bearer\s+[A-Za-z0-9-_=]+\.[A-Za-z0-9-_=]+\.?[A-Za-z0-9-_.+/=]*/gi, "Bearer [REDACTED_TOKEN]")
      .replace(/(password|secret|apiKey|api_key|token|access_token|authorization)(["':= ]+)([^&\s"',]+)/gi, "$1$2[REDACTED]")
      .replace(/eyJ[A-Za-z0-9-_=]+\.[A-Za-z0-9-_=]+\.?[A-Za-z0-9-_.+/=]*/g, "[REDACTED_JWT]");

  const cleanSummary = `${errorName}: ${sanitize(errorMessage)}`;
  const isDev = typeof process !== "undefined" ? process.env.NODE_ENV !== "production" : false;

  let details = `Incident ID: ${incidentId}\nTimestamp: ${timestampIso}\nError: ${cleanSummary}`;
  if (isDev && errorStack) {
    details += `\n\nStack Trace (Dev Only):\n${sanitize(errorStack)}`;
  } else if (!isDev) {
    details += `\nEnvironment: Production\nNote: Detailed server callstack is withheld in production for security. Reference incident ID ${incidentId} in support tickets.`;
  }

  return {
    summary: cleanSummary,
    details,
    incidentId,
  };
}

export function ServerErrorView({
  error,
  reset,
  customTitle = "Uh-oh! Something went off course",
  customMessage,
}: ServerErrorViewProps) {
  const { data: profile } = useCurrentProfile();
  const { branding } = useTenantBranding();
  const [showDetails, setShowDetails] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const [incidentMeta, setIncidentMeta] = useState<{ id: string; iso: string }>({
    id: "ERR-500",
    iso: "",
  });

  useEffect(() => {
    const now = new Date();
    setIncidentMeta({
      id: `ERR-500-${now.getTime().toString(36).toUpperCase()}`,
      iso: now.toISOString(),
    });
  }, [error]);

  const token = typeof window !== "undefined" ? getAuthToken() : "";
  const tokenRoles = useMemo(() => extractRolesFromToken(token).roles, [token]);
  const activeRoles = profile?.roles?.length ? profile.roles : tokenRoles;
  const dashboardUrl = resolveDefaultRoute(activeRoles);

  const diagnostic = useMemo(
    () => sanitizeError(error, incidentMeta.id, incidentMeta.iso || "Client Session"),
    [error, incidentMeta.id, incidentMeta.iso]
  );

  function handleCopy() {
    try {
      navigator.clipboard.writeText(diagnostic.details);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  }

  function handleRetry() {
    if (isRetrying) return;
    setIsRetrying(true);
    try {
      if (reset) {
        reset();
        setTimeout(() => setIsRetrying(false), 1200);
      } else if (typeof window !== "undefined") {
        setTimeout(() => window.location.reload(), 220);
      }
    } catch {
      if (typeof window !== "undefined") {
        window.location.reload();
      }
    }
  }

  return (
    <>
      <CompassOtterErrorShell
        code="500"
        brandName={branding?.name || "MasterHRMS"}
        brandHref={dashboardUrl}
        topActionLabel="Support"
        topActionHref="/support-dashboard"
        headline={customTitle}
        subcopy={
          customMessage ||
          "Server Error 500 — our engineering crew is already on deck. You can retry safely or return to your dashboard."
        }
        primaryLabel={reset ? (isRetrying ? "Retrying..." : "Try Again") : "Back to Dashboard"}
        primaryHref={reset ? undefined : dashboardUrl}
        onPrimaryClick={reset ? handleRetry : undefined}
        primaryDisabled={isRetrying}
        primaryIcon={
          reset ? (
            <RefreshCw className={`h-[15px] w-[15px] ${isRetrying ? "animate-spin" : ""}`} />
          ) : (
            <ArrowLeft className="h-[15px] w-[15px]" strokeWidth={2.25} />
          )
        }
        feetYFraction={0.71}
        secondaryAction={
          <>
            {reset ? (
              <a
                href={dashboardUrl}
                className="inline-flex h-[46px] items-center justify-center gap-2 rounded-[12px] border border-[#2A2012]/15 bg-white/80 px-4 text-[14px] font-semibold text-[#2A2012] no-underline backdrop-blur-md transition-all hover:bg-white"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Dashboard</span>
              </a>
            ) : (
              <button
                type="button"
                onClick={handleRetry}
                disabled={isRetrying}
                className="inline-flex h-[46px] items-center justify-center gap-2 rounded-[12px] border border-[#2A2012]/15 bg-white/80 px-4 text-[14px] font-semibold text-[#2A2012] backdrop-blur-md transition-all hover:bg-white disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw className={`h-4 w-4 ${isRetrying ? "animate-spin" : ""}`} />
                <span>{isRetrying ? "Retrying..." : "Retry"}</span>
              </button>
            )}
          </>
        }
        extraContent={
          <div className="flex flex-col items-center">
            <button
              type="button"
              onClick={() => setShowDetails((prev) => !prev)}
              aria-expanded={showDetails}
              aria-controls="technical-diagnostic-panel"
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-[#6E655B] transition-colors hover:text-[#19140D] cursor-pointer"
            >
              {showDetails ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              <span>{showDetails ? "Hide diagnostic" : "Technical diagnostic"}</span>
              <span className="font-mono text-[11px] opacity-75">({diagnostic.incidentId})</span>
            </button>
          </div>
        }
      />

      {showDetails ? (
        <div
          id="technical-diagnostic-panel"
          role="dialog"
          aria-label="Sanitized Technical Diagnostic"
          className="fixed inset-0 z-[95] flex items-center justify-center bg-[#19140D]/40 p-4 backdrop-blur-xs"
          onClick={() => setShowDetails(false)}
        >
          <div
            className="w-full max-w-xl overflow-hidden rounded-2xl border border-[#2A2012]/20 bg-[#1B1611] text-[#F6EFE4] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3 text-xs">
              <span className="flex items-center gap-2 font-semibold text-[#F6DD98]">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                Sanitized Diagnostic Output
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-white/20 cursor-pointer"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? "Copied" : "Copy"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowDetails(false)}
                  aria-label="Close diagnostics"
                  className="rounded-lg p-1 text-white/70 hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <pre className="max-h-72 overflow-y-auto p-4 font-mono text-[11.5px] leading-relaxed whitespace-pre-wrap break-all text-[#E5DBCE] select-text">
              {diagnostic.details}
            </pre>
          </div>
        </div>
      ) : null}
    </>
  );
}
