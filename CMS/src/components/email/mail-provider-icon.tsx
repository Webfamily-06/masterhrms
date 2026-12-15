"use client";

import React from "react";
import type { EmailProviderPresetKey } from "@/lib/email-provider-presets";

export function inferMailProviderFromAccount(host?: string | null, email?: string | null): EmailProviderPresetKey {
  const h = String(host || "").toLowerCase();
  const e = String(email || "").toLowerCase();
  if (h.includes("gmail") || h.includes("googlemail") || e.endsWith("@gmail.com")) return "gmail";
  if (h.includes("zoho")) return "zoho";
  if (
    h.includes("office365") ||
    h.includes("outlook") ||
    h.includes("hotmail") ||
    e.endsWith("@outlook.com") ||
    e.endsWith("@hotmail.com")
  )
    return "outlook";
  if (h.includes("secureserver.net")) return "godaddy";
  if (h.includes("titan.email")) return "titan";
  if (h.includes("hostinger")) return "hostinger";
  if (h.includes("yahoo") || e.endsWith("@yahoo.com") || e.endsWith("@yahoo.in")) return "yahoo";
  if (h.includes("mail.me.com") || h.includes("icloud") || e.endsWith("@icloud.com") || e.endsWith("@me.com"))
    return "icloud";
  return "manual_imap";
}

const PROVIDER_ICON_FILES: Partial<Record<EmailProviderPresetKey, { src: string; alt: string; wide: boolean }>> = {
  gmail: { src: "/addons-icons/Gmail.png", alt: "Gmail", wide: true },
  outlook: { src: "/addons-icons/outlook.png", alt: "Outlook", wide: true },
  zoho: { src: "/addons-icons/Zoho Mail Logo - Colored - zonalogo.com.svg", alt: "Zoho Mail", wide: true },
  godaddy: { src: "/addons-icons/GoDaddy.svg", alt: "GoDaddy", wide: true },
  hostinger: { src: "/addons-icons/Hostinger.svg", alt: "Hostinger", wide: true },
  titan: { src: "/addons-icons/TITAN-MAIL.svg", alt: "Titan", wide: true },
  yahoo: { src: "/addons-icons/Yahoo Logo.svg", alt: "Yahoo", wide: true },
  icloud: { src: "/addons-icons/ICloud.svg", alt: "iCloud", wide: true },
};

export function isWideMailLogo(provider: EmailProviderPresetKey): boolean {
  return Boolean(PROVIDER_ICON_FILES[provider]?.wide);
}

export function MailProviderIcon({
  provider,
  size = 24,
  fillContainer = false,
  className,
}: {
  provider: EmailProviderPresetKey;
  size?: number;
  fillContainer?: boolean;
  className?: string;
}) {
  const asset = PROVIDER_ICON_FILES[provider];
  if (asset) {
    if (fillContainer) {
      return (
        <img
          src={asset.src}
          alt={asset.alt}
          className={
            className
              ? `w-full h-full object-contain ${className}`
              : "w-full h-full object-contain"
          }
        />
      );
    }
    return (
      <img
        src={asset.src}
        alt={asset.alt}
        width={asset.wide ? undefined : size}
        height={size}
        style={asset.wide ? { height: size, width: "auto", maxWidth: "100%" } : { width: size, height: size }}
        className={className ? `object-contain shrink-0 ${className}` : "object-contain shrink-0"}
      />
    );
  }

  const svgStyle = fillContainer ? { width: "100%", height: "100%" } : undefined;

  switch (provider) {
    case "titan":
      return (
        <svg width={size} height={size} style={svgStyle} viewBox="0 0 24 24" fill="none" className={className} aria-label="Titan">
          <rect x="2" y="2.5" width="20" height="19" rx="5" fill="#0F766E" />
          <path d="M6.5 7.5h11v2.6h-4.1v7.4h-2.8v-7.4H6.5V7.5Z" fill="#FFFFFF" />
        </svg>
      );
    case "yahoo":
      return (
        <svg width={size} height={size} style={svgStyle} viewBox="0 0 24 24" fill="none" className={className} aria-label="Yahoo">
          <rect x="2" y="2.5" width="20" height="19" rx="5" fill="#6001D2" />
          <path d="M6.5 7.5h2.7l2.2 4.9 2.2-4.9h2.7l-3.6 7.4v3.4h-2.5v-3.4L6.5 7.5Z" fill="#FFFFFF" />
          <circle cx="17.3" cy="16.8" r="1.3" fill="#FFFFFF" />
        </svg>
      );
    case "icloud":
      return (
        <svg width={size} height={size} style={svgStyle} viewBox="0 0 24 24" fill="none" className={className} aria-label="iCloud">
          <rect x="2" y="2.5" width="20" height="19" rx="5" fill="#0EA5E9" />
          <path
            d="M8.5 16.5h7.6a2.9 2.9 0 0 0 .4-5.77A4.2 4.2 0 0 0 8.4 9.7a3.3 3.3 0 0 0 .1 6.8Z"
            fill="#FFFFFF"
          />
        </svg>
      );
    case "manual_pop":
      return (
        <svg width={size} height={size} style={svgStyle} viewBox="0 0 24 24" fill="none" className={className} aria-label="POP">
          <rect x="2" y="3.5" width="20" height="17" rx="4" fill="#7C3AED" />
          <path d="M4.5 7l7.5 5 7.5-5" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M12 13.5v4m0 0-2-2m2 2 2-2" stroke="#DDD6FE" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "manual_imap":
    default:
      return (
        <svg width={size} height={size} style={svgStyle} viewBox="0 0 24 24" fill="none" className={className} aria-label="IMAP">
          <rect x="2" y="3.5" width="20" height="17" rx="4" fill="#059669" />
          <rect x="5.5" y="7" width="13" height="4" rx="1.2" fill="#FFFFFF" />
          <rect x="5.5" y="13" width="13" height="4" rx="1.2" fill="#A7F3D0" />
          <circle cx="16" cy="9" r="0.9" fill="#059669" />
          <circle cx="16" cy="15" r="0.9" fill="#059669" />
        </svg>
      );
  }
}
