"use client";

import React from "react";
import type { EmailProviderPresetKey } from "@/lib/email-provider-presets";

export function inferMailProviderFromAccount(host?: string | null, email?: string | null): EmailProviderPresetKey {
  const h = String(host || "").toLowerCase();
  const e = String(email || "").toLowerCase();
  if (h.includes("gmail") || h.includes("googlemail") || e.endsWith("@gmail.com")) return "gmail";
  if (h.includes("zoho")) return "zoho";
  if (h.includes("office365") || h.includes("outlook") || h.includes("hotmail") || e.endsWith("@outlook.com") || e.endsWith("@hotmail.com")) return "outlook";
  if (h.includes("secureserver.net")) return "godaddy";
  if (h.includes("hostinger") || h.includes("titan.email")) return "hostinger";
  if (h.includes("yahoo") || e.endsWith("@yahoo.com") || e.endsWith("@yahoo.in")) return "yahoo";
  if (h.includes("mail.me.com") || h.includes("icloud") || e.endsWith("@icloud.com") || e.endsWith("@me.com")) return "icloud";
  return "manual_imap";
}

export function MailProviderIcon({
  provider,
  size = 24,
  className,
}: {
  provider: EmailProviderPresetKey;
  size?: number;
  className?: string;
}) {
  switch (provider) {
    case "gmail":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-label="Google Mail">
          <path d="M2 6.5V18a2 2 0 0 0 2 2h2.8V11.2L2 7.5V6.5Z" fill="#4285F4" />
          <path d="M22 6.5V18a2 2 0 0 1-2 2h-2.8v-8.8L22 7.5V6.5Z" fill="#34A853" />
          <path d="M17.2 11.2V5.4L12 9.4 6.8 5.4v5.8L12 15.2l5.2-4Z" fill="#EA4335" />
          <path d="M2 6.5A2.3 2.3 0 0 1 5.7 4.6L6.8 5.4v5.8L2 7.5V6.5Z" fill="#C5221F" />
          <path d="M22 6.5a2.3 2.3 0 0 0-3.7-1.9l-1.1.8v5.8L22 7.5V6.5Z" fill="#FBBC04" />
        </svg>
      );
    case "zoho":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-label="Zoho Mail">
          <rect x="2" y="4.5" width="20" height="15" rx="3" fill="#0F172A" className="dark:fill-slate-800" />
          <rect x="3.5" y="6" width="4" height="4" rx="1" fill="#E42527" />
          <rect x="8.2" y="6" width="4" height="4" rx="1" fill="#089949" />
          <rect x="12.9" y="6" width="4" height="4" rx="1" fill="#226DB4" />
          <rect x="17.6" y="6" width="2.9" height="4" rx="0.9" fill="#F9B21D" />
          <path d="M4 11.8l8 5.1 8-5.1v5.9a1.2 1.2 0 0 1-1.2 1.2H5.2A1.2 1.2 0 0 1 4 17.7v-5.9Z" fill="#F8FAFC" />
        </svg>
      );
    case "outlook":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-label="Outlook Mail">
          <rect x="8" y="4" width="14" height="16" rx="2" fill="#0364B8" />
          <path d="M8 8l7 4.5L22 8" stroke="#50E6FF" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="2" y="6.5" width="11" height="11" rx="2" fill="#0078D4" />
          <circle cx="7.5" cy="12" r="2.7" stroke="#FFFFFF" strokeWidth="1.7" />
        </svg>
      );
    case "godaddy":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-label="GoDaddy Mail">
          <rect x="2" y="3" width="20" height="18" rx="4.5" fill="#1BDBDB" />
          <path
            d="M15.2 8.2c-1.5 0-2.6.9-3.2 2-.6-1.1-1.7-2-3.2-2-2.2 0-3.8 1.6-3.8 3.8 0 2.2 1.6 3.8 3.8 3.8 1.4 0 2.5-.8 3.2-1.9.7 1.1 1.8 1.9 3.2 1.9 2.2 0 3.8-1.6 3.8-3.8 0-2.2-1.6-3.8-3.8-3.8Zm-6.4 5.7c-1.1 0-1.9-.8-1.9-1.9s.8-1.9 1.9-1.9c1.1 0 1.9.8 1.9 1.9s-.8 1.9-1.9 1.9Zm6.4 0c-1.1 0-1.9-.8-1.9-1.9s.8-1.9 1.9-1.9c1.1 0 1.9.8 1.9 1.9s-.8 1.9-1.9 1.9Z"
            fill="#062E2E"
          />
        </svg>
      );
    case "hostinger":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-label="Hostinger Mail">
          <rect x="2" y="2.5" width="20" height="19" rx="5" fill="#673DE6" />
          <path d="M7.5 6.5v11h2.4v-4.3h4.2v4.3h2.4v-11h-2.4v4.4H9.9V6.5H7.5Z" fill="#FFFFFF" />
        </svg>
      );
    case "yahoo":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-label="Yahoo Mail">
          <rect x="2" y="2.5" width="20" height="19" rx="5" fill="#6001D2" />
          <path d="M6.5 7.5h2.7l2.2 4.9 2.2-4.9h2.7l-3.6 7.4v3.4h-2.5v-3.4L6.5 7.5Z" fill="#FFFFFF" />
          <circle cx="17.3" cy="16.8" r="1.3" fill="#FFFFFF" />
        </svg>
      );
    case "icloud":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-label="Apple iCloud Mail">
          <rect x="2" y="2.5" width="20" height="19" rx="5" fill="#0EA5E9" />
          <path
            d="M8.5 16.5h7.6a2.9 2.9 0 0 0 .4-5.77A4.2 4.2 0 0 0 8.4 9.7a3.3 3.3 0 0 0 .1 6.8Z"
            fill="#FFFFFF"
          />
        </svg>
      );
    case "manual_pop":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-label="POP3 Mail">
          <rect x="2" y="3.5" width="20" height="17" rx="4" fill="#7C3AED" />
          <path d="M4.5 7l7.5 5 7.5-5" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M12 13.5v4m0 0-2-2m2 2 2-2" stroke="#DDD6FE" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "manual_imap":
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-label="IMAP Mail">
          <rect x="2" y="3.5" width="20" height="17" rx="4" fill="#059669" />
          <rect x="5.5" y="7" width="13" height="4" rx="1.2" fill="#FFFFFF" />
          <rect x="5.5" y="13" width="13" height="4" rx="1.2" fill="#A7F3D0" />
          <circle cx="16" cy="9" r="0.9" fill="#059669" />
          <circle cx="16" cy="15" r="0.9" fill="#059669" />
        </svg>
      );
  }
}
