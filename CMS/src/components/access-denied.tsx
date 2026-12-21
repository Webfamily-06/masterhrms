"use client";

import React from "react";
import { ArrowLeft, LayoutGrid, ShieldAlert } from "lucide-react";
import { usePermissions } from "@/lib/permissions";
import { CompassOtterErrorShell } from "@/components/error-pages/compass-otter-error-shell";

interface AccessDeniedProps {
  requiredPermission?: string;
  moduleName?: string;
  message?: string;
}

export function AccessDenied({
  requiredPermission,
  moduleName,
  message,
}: AccessDeniedProps) {
  const { workspaceRole } = usePermissions();

  return (
    <div className="w-full py-2">
      <CompassOtterErrorShell
        code="403"
        fullScreen={false}
        brandName="MasterHRMS"
        brandHref="/hrm-dashboard"
        topActionLabel="Dashboard"
        topActionHref="/hrm-dashboard"
        feetYFraction={moduleName || requiredPermission || workspaceRole ? 0.66 : 0.72}
        headline="Access Denied"
        subcopy={
          message ||
          "You don't have permission to access this module. Contact your Workspace Administrator if you need access."
        }
        primaryLabel="Back to Dashboard"
        primaryHref="/hrm-dashboard"
        primaryIcon={<LayoutGrid className="h-[15px] w-[15px]" />}
        secondaryAction={
          <button
            type="button"
            onClick={() => {
              if (typeof window !== "undefined") window.history.back();
            }}
            className="inline-flex h-[46px] items-center justify-center gap-2 rounded-[12px] border border-[#2A2012]/15 bg-white/80 px-4 text-[14px] font-semibold text-[#2A2012] backdrop-blur-md transition-all hover:bg-white cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Go Back</span>
          </button>
        }
        extraContent={
          moduleName || requiredPermission || workspaceRole ? (
            <div className="mx-auto inline-flex flex-wrap items-center justify-center gap-2.5 rounded-xl border border-[#2A2012]/10 bg-white/85 px-3.5 py-2 text-xs text-[#5E5245] shadow-xs backdrop-blur-md">
              <ShieldAlert className="h-3.5 w-3.5 text-[#C45D14]" />
              {workspaceRole ? (
                <span>
                  Role: <strong className="font-semibold text-[#2A2012]">{workspaceRole.name}</strong>
                </span>
              ) : null}
              {moduleName ? (
                <span>
                  Module: <strong className="font-semibold text-[#2A2012]">{moduleName}</strong>
                </span>
              ) : null}
              {requiredPermission ? (
                <span>
                  Code:{" "}
                  <code className="rounded bg-[#FFF4DC] px-1.5 py-0.5 font-mono text-[11px] text-[#B44D12]">
                    {requiredPermission}
                  </code>
                </span>
              ) : null}
            </div>
          ) : undefined
        }
      />
    </div>
  );
}
