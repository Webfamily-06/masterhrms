"use client";

import React from "react";
import { Plus, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { useTenantBranding } from "@/lib/useTenantBranding";
import { useAppConfig } from "@/lib/useAppConfig";
import { isWideAddonLogoUrl } from "@/components/addons/addon-marketplace-icons";

export interface AddonConnectModalShowcaseProps {
  addonName: string;
  description?: string;
  /** Optional custom icon node (e.g. <MailProviderIcon /> or <MarketplaceAddonIcon />) */
  addonLogo?: React.ReactNode;
  /** Optional raw image URL if addonLogo is not supplied */
  addonImageUrl?: string | null;
  /** Mark true when the addon logo is a horizontal wordmark so it spans full width & height */
  addonLogoWide?: boolean;
  /** Checklist items under "<Org Name> would like to:" */
  permissions?: string[];
  permissionsHeading?: string;
  /** Optional secondary section (e.g. "What Data Is Collected") */
  dataCollected?: string[];
  /** Compact spacing for side drawers */
  compact?: boolean;
  className?: string;
}

export function AddonConnectModalShowcase({
  addonName,
  description,
  addonLogo,
  addonImageUrl,
  addonLogoWide,
  permissions = [],
  permissionsHeading,
  dataCollected = [],
  compact = false,
  className,
}: AddonConnectModalShowcaseProps) {
  const { branding } = useTenantBranding();
  const { appConfig } = useAppConfig();

  const orgName =
    (branding?.resolved && branding?.slug !== "default" ? branding.name : "") ||
    appConfig?.appName ||
    branding?.name ||
    "MasterHRMS";

  const orgLightLogo =
    (branding?.isWhiteLabeled && branding?.logoUrl ? branding.logoUrl : null) ||
    appConfig?.logoLightUrl ||
    branding?.logoUrl ||
    "/logo.webp";

  const orgDarkLogo =
    (branding?.isWhiteLabeled && branding?.logoDark ? branding.logoDark : null) ||
    appConfig?.logoDarkUrl ||
    branding?.logoDark ||
    orgLightLogo;

  const isWideAddon =
    addonLogoWide !== undefined ? addonLogoWide : isWideAddonLogoUrl(addonImageUrl);

  return (
    <div className={cn("space-y-4", className)}>
      {/* ── SCREENSHOT 2 TOP ROW: [ORGANIZATION LOGO] + [ADDON LOGO] ── */}
      <div className="flex flex-col items-center text-center space-y-3 pt-1">
        <div className="flex items-center justify-center gap-3 flex-wrap">
          {/* Organization Brand Tile */}
          <div
            className="h-14 min-w-[3.5rem] max-w-[155px] px-3 py-2 rounded-2xl border border-border/80 bg-background dark:bg-slate-900 shadow-xs flex items-center justify-center overflow-hidden"
            title={orgName}
          >
            <img
              src={orgLightLogo}
              alt={orgName}
              className="h-full w-auto max-w-full object-contain dark:hidden"
            />
            <img
              src={orgDarkLogo}
              alt={orgName}
              className="h-full w-auto max-w-full object-contain hidden dark:block"
            />
          </div>

          <Plus className="size-4 text-muted-foreground shrink-0" strokeWidth={2.2} />

          {/* Add-on / Provider Brand Tile */}
          <div
            className={cn(
              "h-14 rounded-2xl border border-border/80 bg-white dark:bg-slate-100 shadow-xs flex items-center justify-center overflow-hidden",
              isWideAddon ? "min-w-[130px] max-w-[190px] px-3 py-2" : "w-14 p-2"
            )}
            title={addonName}
          >
            {addonLogo ? (
              addonLogo
            ) : addonImageUrl ? (
              <img
                src={addonImageUrl}
                alt={addonName}
                className="w-full h-full object-contain"
              />
            ) : (
              <span className="text-sm font-bold text-primary">{addonName.slice(0, 2).toUpperCase()}</span>
            )}
          </div>
        </div>

        {/* Centered Headline + Concise Summary */}
        <div className="space-y-1 max-w-md mx-auto">
          <h3 className={cn("font-bold text-foreground tracking-tight", compact ? "text-base" : "text-lg")}>
            Connect {orgName} with {addonName}
          </h3>
          {description && (
            <p className="text-xs text-muted-foreground leading-relaxed">
              {description}
            </p>
          )}
        </div>
      </div>

      {/* ── SCREENSHOT 2 DOTTED PERMISSIONS CHECKLIST CARD ── */}
      {permissions.length > 0 && (
        <div className="rounded-xl border border-dashed border-border bg-muted/20 p-4 space-y-2.5 text-left">
          <p className="text-xs font-semibold text-foreground">
            {permissionsHeading || `${orgName} would like to:`}
          </p>
          <ul className="space-y-2">
            {permissions.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2.5 text-xs text-muted-foreground leading-snug">
                <span className="size-4 rounded-[5px] bg-primary text-primary-foreground flex items-center justify-center shrink-0 mt-0.5">
                  <Check className="size-2.5 stroke-[3]" />
                </span>
                <span className="text-foreground/90">{item}</span>
              </li>
            ))}
          </ul>

          {dataCollected.length > 0 && (
            <div className="pt-2.5 mt-2.5 border-t border-dashed border-border space-y-2">
              <p className="text-xs font-semibold text-foreground">Data collected &amp; stored securely:</p>
              <ul className="space-y-1.5">
                {dataCollected.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-[11px] text-muted-foreground leading-snug">
                    <span className="size-4 rounded-[5px] bg-emerald-600 text-white flex items-center justify-center shrink-0 mt-0.5">
                      <Check className="size-2.5 stroke-[3]" />
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
