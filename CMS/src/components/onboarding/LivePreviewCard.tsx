"use client";

import React, { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Building2, Globe, Mail, MapPin, Moon, Phone, ShieldCheck, Sun, User } from "lucide-react";
import { cn } from "@/lib/utils";

export interface LivePreviewCardProps {
  mode: "personal" | "company";
  title: string;
  subtitle?: string;
  badgeText?: string;
  imageUrl?: string;
  /** Optional dark-mode horizontal logo shown when Dark preview is toggled */
  darkImageUrl?: string;
  /** Optional light-mode vertical logo preview badge */
  verticalImageUrl?: string;
  /** Optional dark-mode vertical logo preview badge */
  verticalDarkImageUrl?: string;
  /** Allow switching the preview surface between Light & Dark mode */
  allowThemePreviewToggle?: boolean;
  fallbackInitials?: string;
  details: Array<{
    icon: "phone" | "email" | "location" | "globe" | "shield" | "user";
    text: string;
  }>;
  primarySectionLabel?: string;
  primaryPills?: string[];
  secondarySectionLabel?: string;
  secondaryPills?: string[];
  className?: string;
}

const ICON_MAP = {
  phone: Phone,
  email: Mail,
  location: MapPin,
  globe: Globe,
  shield: ShieldCheck,
  user: User,
};

/**
 * Sticky Right-Side Double-Framed Live Preview Card.
 * Supports optional Light / Dark preview surface switching for Company Logos
 * (Horizontal + Vertical) while preserving the crisp Reference Image 1 card geometry.
 */
export function LivePreviewCard({
  mode,
  title,
  subtitle,
  badgeText,
  imageUrl,
  darkImageUrl,
  verticalImageUrl,
  verticalDarkImageUrl,
  allowThemePreviewToggle = false,
  fallbackInitials = "MH",
  details,
  primarySectionLabel,
  primaryPills = [],
  secondarySectionLabel,
  secondaryPills = [],
  className,
}: LivePreviewCardProps) {
  const prefersReduced = useReducedMotion();
  const [previewSurface, setPreviewSurface] = useState<"light" | "dark">("light");
  const isForcedLight = allowThemePreviewToggle && previewSurface === "light";
  const isDarkSurface = allowThemePreviewToggle && previewSurface === "dark";

  const activePrimaryLogo = isDarkSurface
    ? darkImageUrl || imageUrl
    : imageUrl || darkImageUrl;
  const activeVerticalLogo = isDarkSurface
    ? verticalDarkImageUrl || verticalImageUrl
    : verticalImageUrl || verticalDarkImageUrl;

  return (
    <motion.div
      initial={prefersReduced ? false : { opacity: 0, x: 14 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.44, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
      className={cn(
        "rounded-[20px] border border-zinc-200/80 dark:border-zinc-800/90 bg-[#F9FAFB] dark:bg-zinc-900/50 p-2.5",
        className
      )}
      data-testid="onboarding-live-preview-card"
    >
      <div
        className={cn(
          "rounded-[14px] border p-4 sm:p-5 shadow-[0_2px_10px_rgba(15,23,42,0.03)] space-y-5 transition-colors",
          isDarkSurface
            ? "border-zinc-800 bg-[#11151E] text-white"
            : isForcedLight
              ? "border-zinc-200/90 bg-white text-zinc-950"
              : "border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-[#151821]"
        )}
      >
        {/* Soft Warm Pastel / Dark Mesh Cover Strip */}
        <div className="relative">
          <div
            className={cn(
              "h-[88px] w-full rounded-xl overflow-hidden border relative",
              isDarkSurface
                ? "border-white/[0.08] bg-[linear-gradient(122deg,#141824_0%,#1D2233_55%,#1A1D2B_100%)]"
                : isForcedLight
                  ? "border-black/[0.04] bg-[linear-gradient(122deg,#F3F4F6_0%,#F6EEE6_46%,#F8DFC8_76%,#EAE6FA_100%)]"
                  : "border-black/[0.04] dark:border-white/[0.06] bg-[linear-gradient(122deg,#F3F4F6_0%,#F6EEE6_46%,#F8DFC8_76%,#EAE6FA_100%)] dark:bg-[linear-gradient(122deg,#1A1E29_0%,#26212A_55%,#1F2034_100%)]"
            )}
          >
            {allowThemePreviewToggle && (
              <div
                className={cn(
                  "absolute top-2.5 right-2.5 inline-flex items-center rounded-full border p-0.5 text-[10px] font-semibold backdrop-blur-sm",
                  isDarkSurface
                    ? "border-zinc-700/80 bg-zinc-900/85 text-zinc-300"
                    : "border-zinc-200/90 bg-white/90 text-zinc-600"
                )}
                data-testid="preview-theme-toggle"
              >
                <button
                  type="button"
                  onClick={() => setPreviewSurface("light")}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full px-2 py-0.5 transition-colors cursor-pointer",
                    !isDarkSurface
                      ? "bg-zinc-900 text-white"
                      : "text-zinc-400 hover:text-zinc-200"
                  )}
                  data-testid="preview-surface-light-btn"
                >
                  <Sun className="size-2.5" />
                  Light
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewSurface("dark")}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full px-2 py-0.5 transition-colors cursor-pointer",
                    isDarkSurface
                      ? "bg-white text-zinc-950"
                      : "text-zinc-500 hover:text-zinc-900"
                  )}
                  data-testid="preview-surface-dark-btn"
                >
                  <Moon className="size-2.5" />
                  Dark
                </button>
              </div>
            )}
          </div>

          {/* Overlapping Brand Logo / Avatar Tile (+ optional Vertical mark) */}
          <div className="relative -mt-9 ml-3 mr-3 flex items-end justify-between gap-2">
            <div className="flex items-end gap-2">
              <div
                className={cn(
                  "rounded-xl border shadow-xs flex items-center justify-center overflow-hidden transition-colors",
                  mode === "company"
                    ? activePrimaryLogo
                      ? "h-14 min-w-[56px] max-w-[168px] px-2.5 py-1.5"
                      : "size-14 p-1.5"
                    : "size-14 p-1.5",
                  isDarkSurface
                    ? "border-zinc-700 bg-[#0F131B]"
                    : isForcedLight
                      ? "border-zinc-200/90 bg-white"
                      : "border-zinc-200/90 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                )}
              >
                {activePrimaryLogo ? (
                  <img
                    src={activePrimaryLogo}
                    alt={title || "Preview"}
                    className={cn(
                      "max-h-full max-w-full",
                      mode === "personal" ? "size-full object-cover rounded-lg" : "object-contain"
                    )}
                    data-testid="preview-primary-logo"
                  />
                ) : mode === "company" ? (
                  <Building2
                    className={cn(
                      "size-6",
                      isDarkSurface
                        ? "text-zinc-300"
                        : isForcedLight
                          ? "text-zinc-700"
                          : "text-zinc-700 dark:text-zinc-300"
                    )}
                  />
                ) : (
                  <span className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                    {fallbackInitials}
                  </span>
                )}
              </div>

              {mode === "company" && activeVerticalLogo && (
                <div
                  className={cn(
                    "h-12 w-10 rounded-lg border shadow-2xs flex items-center justify-center overflow-hidden p-1",
                    isDarkSurface
                      ? "border-zinc-700 bg-[#0F131B]"
                      : isForcedLight
                        ? "border-zinc-200/90 bg-white"
                        : "border-zinc-200/90 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                  )}
                  title="Vertical Logo"
                  data-testid="preview-vertical-logo-tile"
                >
                  <img
                    src={activeVerticalLogo}
                    alt="Vertical Logo"
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
              )}
            </div>

            {badgeText && (
              <span className="mb-1 inline-flex items-center gap-1 rounded-full border border-emerald-200/90 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                <ShieldCheck className="size-3" />
                {badgeText}
              </span>
            )}
          </div>
        </div>

        {/* Entity Heading */}
        <div className="space-y-0.5 px-0.5">
          <h3
            className={cn(
              "text-[17px] font-semibold tracking-tight truncate",
              isDarkSurface
                ? "text-white"
                : isForcedLight
                  ? "text-zinc-950"
                  : "text-zinc-950 dark:text-white"
            )}
          >
            {title || (mode === "company" ? "Your Company Name" : "Administrator Name")}
          </h3>
          {subtitle && (
            <p
              className={cn(
                "text-xs truncate",
                isDarkSurface
                  ? "text-zinc-400"
                  : isForcedLight
                    ? "text-zinc-500"
                    : "text-zinc-500 dark:text-zinc-400"
              )}
            >
              {subtitle}
            </p>
          )}
        </div>

        {/* DETAILS Section */}
        {details.length > 0 && (
          <div
            className={cn(
              "space-y-2.5 pt-3 border-t border-dashed",
              isDarkSurface
                ? "border-zinc-800"
                : isForcedLight
                  ? "border-zinc-200/80"
                  : "border-zinc-200/80 dark:border-zinc-800"
            )}
          >
            <p className="text-[10px] font-semibold uppercase tracking-[0.09em] text-zinc-400">
              Details
            </p>
            <div className="space-y-2">
              {details.map((row, idx) => {
                const Icon = ICON_MAP[row.icon];
                return (
                  <div
                    key={`${row.icon}-${idx}`}
                    className={cn(
                      "flex items-start gap-2 text-xs",
                      isDarkSurface
                        ? "text-zinc-300"
                        : isForcedLight
                          ? "text-zinc-600"
                          : "text-zinc-600 dark:text-zinc-300"
                    )}
                  >
                    <Icon className="size-3.5 text-zinc-400 mt-0.5 shrink-0" />
                    <span className="leading-snug break-words min-w-0">
                      {row.text || <span className="text-zinc-400/70">—</span>}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Primary Pills Section */}
        {primarySectionLabel && primaryPills.length > 0 && (
          <div
            className={cn(
              "space-y-2.5 pt-3 border-t border-dashed",
              isDarkSurface
                ? "border-zinc-800"
                : isForcedLight
                  ? "border-zinc-200/80"
                  : "border-zinc-200/80 dark:border-zinc-800"
            )}
          >
            <p className="text-[10px] font-semibold uppercase tracking-[0.09em] text-zinc-400">
              {primarySectionLabel}
            </p>
            <div className="flex flex-wrap gap-1.5">
              <AnimatePresence mode="popLayout">
                {primaryPills.map((pill) => (
                  <motion.span
                    key={pill}
                    layout={!prefersReduced}
                    initial={prefersReduced ? false : { opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={prefersReduced ? undefined : { opacity: 0, scale: 0.88 }}
                    transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                    className={cn(
                      "inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-medium",
                      isDarkSurface
                        ? "border-zinc-700/80 bg-zinc-900 text-zinc-200"
                        : isForcedLight
                          ? "border-zinc-200/90 bg-zinc-50/90 text-zinc-700"
                          : "border-zinc-200/90 dark:border-zinc-700/80 bg-zinc-50/90 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200"
                    )}
                  >
                    {pill}
                  </motion.span>
                ))}
              </AnimatePresence>
            </div>
          </div>
        )}

        {/* Secondary Pills Section */}
        {secondarySectionLabel && secondaryPills.length > 0 && (
          <div
            className={cn(
              "space-y-2.5 pt-3 border-t border-dashed",
              isDarkSurface
                ? "border-zinc-800"
                : isForcedLight
                  ? "border-zinc-200/80"
                  : "border-zinc-200/80 dark:border-zinc-800"
            )}
          >
            <p className="text-[10px] font-semibold uppercase tracking-[0.09em] text-zinc-400">
              {secondarySectionLabel}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {secondaryPills.map((pill) => (
                <span
                  key={pill}
                  className={cn(
                    "inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-medium",
                    isDarkSurface
                      ? "border-zinc-700/70 bg-zinc-900 text-zinc-300"
                      : isForcedLight
                        ? "border-zinc-200/80 bg-white text-zinc-600"
                        : "border-zinc-200/80 dark:border-zinc-700/70 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300"
                  )}
                >
                  {pill}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
}
