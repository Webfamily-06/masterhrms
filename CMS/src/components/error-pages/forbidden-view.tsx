"use client";

import React from "react";
import { ArrowLeft, Home, ShieldAlert } from "lucide-react";
import { useTenantBranding } from "@/lib/useTenantBranding";
import { CompassOtterErrorShell } from "./compass-otter-error-shell";

export interface ForbiddenViewProps {
  customTitle?: string;
  customMessage?: string;
  requiredRole?: string;
  requiredPermission?: string;
}

export function ForbiddenView({
  customTitle = "Hold on! This area is restricted",
  customMessage = "You do not have the required workspace role or permissions to enter this module.",
  requiredRole,
  requiredPermission,
}: ForbiddenViewProps) {
  const { branding } = useTenantBranding();

  return (
    <CompassOtterErrorShell
      code="403"
      brandName={branding?.name || "MasterHRMS"}
      brandHref="/hrm-dashboard"
      topActionLabel="Switch Account"
      topActionHref="/auth"
      headline={customTitle}
      subcopy={customMessage}
      primaryLabel="Return to Dashboard"
      primaryHref="/hrm-dashboard"
      primaryIcon={<Home className="h-[15px] w-[15px]" strokeWidth={2.2} />}
      feetYFraction={requiredRole || requiredPermission ? 0.69 : 0.74}
      secondaryAction={
        <button
          type="button"
          onClick={() => {
            if (typeof window !== "undefined" && window.history.length > 1) {
              window.history.back();
            } else if (typeof window !== "undefined") {
              window.location.href = "/hrm-dashboard";
            }
          }}
          className="inline-flex h-[46px] items-center justify-center gap-2 rounded-[12px] border border-[#2A2012]/15 bg-white/80 px-4 text-[14px] font-semibold text-[#2A2012] backdrop-blur-md transition-all hover:bg-white cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Previous Page</span>
        </button>
      }
      extraContent={
        requiredRole || requiredPermission ? (
          <div className="mx-auto inline-flex flex-wrap items-center justify-center gap-2 rounded-xl border border-[#2A2012]/10 bg-white/85 px-3.5 py-2 text-xs text-[#5E5245] shadow-xs backdrop-blur-md">
            <ShieldAlert className="h-3.5 w-3.5 text-[#C45D14]" />
            {requiredRole ? (
              <span>
                Role: <strong className="font-mono text-[#2A2012] capitalize">{requiredRole}</strong>
              </span>
            ) : null}
            {requiredPermission ? (
              <span>
                Permission:{" "}
                <code className="rounded bg-[#FFF4DC] px-1.5 py-0.5 font-mono text-[11px] text-[#B44D12]">
                  {requiredPermission}
                </code>
              </span>
            ) : null}
          </div>
        ) : undefined
      }
    />
  );
}
