"use client";

import React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export type ApprovalVisualState = "approved" | "pending" | "rejected";

interface StatePalette {
  orbGradient: string;
  orbShadow: string;
  badgeBg: string;
  badgeShadow: string;
  stampColor: string;
  closeColor: string;
  defaultStamp: string;
  defaultTitle: string;
  defaultSubtitle: string;
  defaultHelper: string;
  defaultCta: string;
}

const PALETTES: Record<ApprovalVisualState, StatePalette> = {
  rejected: {
    orbGradient: "radial-gradient(circle at 40% 30%, #FF6B9E 0%, #FF1766 58%, #D90B52 100%)",
    orbShadow: "0 14px 34px rgba(255, 23, 102, 0.34), inset 0 1.5px 0 rgba(255, 255, 255, 0.42)",
    badgeBg: "#FF1766",
    badgeShadow: "0 8px 18px rgba(255, 23, 102, 0.38)",
    stampColor: "#E11D48",
    closeColor: "text-rose-600 dark:text-rose-400",
    defaultStamp: "REJECTED",
    defaultTitle: "Application rejected",
    defaultSubtitle: "This request could not be approved based on the provided details.",
    defaultHelper: "For any questions, please reach out to HR or your reporting manager.",
    defaultCta: "Visit help center",
  },
  pending: {
    orbGradient: "radial-gradient(circle at 40% 30%, #FFA64D 0%, #FF6B00 58%, #E04800 100%)",
    orbShadow: "0 14px 34px rgba(255, 107, 0, 0.34), inset 0 1.5px 0 rgba(255, 255, 255, 0.42)",
    badgeBg: "#FF5C00",
    badgeShadow: "0 8px 18px rgba(255, 92, 0, 0.38)",
    stampColor: "#EA580C",
    closeColor: "text-rose-600 dark:text-amber-400",
    defaultStamp: "PENDING",
    defaultTitle: "Application pending",
    defaultSubtitle: "We are currently in the process of reviewing your application.",
    defaultHelper: "You will be notified as soon as a reviewer completes this step.",
    defaultCta: "Got it",
  },
  approved: {
    orbGradient: "radial-gradient(circle at 40% 30%, #4ADE80 0%, #10B981 58%, #047857 100%)",
    orbShadow: "0 14px 34px rgba(16, 185, 129, 0.34), inset 0 1.5px 0 rgba(255, 255, 255, 0.42)",
    badgeBg: "#10B981",
    badgeShadow: "0 8px 18px rgba(16, 185, 129, 0.38)",
    stampColor: "#059669",
    closeColor: "text-emerald-600 dark:text-emerald-400",
    defaultStamp: "APPROVED",
    defaultTitle: "Application approved",
    defaultSubtitle: "This request has been verified and approved in Master HRMS.",
    defaultHelper: "All employee records and workflow timelines have been synced.",
    defaultCta: "Done",
  },
};

const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

export function resolveApprovalVisualState(status?: string | null): ApprovalVisualState {
  const s = String(status || "").toUpperCase();
  if (s.includes("APPROV") || s === "COMPLETED" || s === "ACTIVE") return "approved";
  if (s.includes("REJECT") || s.includes("DECLIN") || s.includes("CANCEL") || s.includes("DENI")) {
    return "rejected";
  }
  return "pending";
}

export interface ApprovalStatusHeroStageProps {
  state: ApprovalVisualState;
  stampLabel?: string;
  onClose?: () => void;
  closeDisabled?: boolean;
  compact?: boolean;
  className?: string;
}

/**
 * Reanimate frame-verified Liquid Glass Application Status Hero Stage:
 * - Soft tonal backdrop with carved concave corner cutout & interactive glass close button
 * - Glowing radial orb with subtle breathing halo
 * - 3-sheet fanned document stack with staggered spring rise & rotation
 * - Floating tilted status badge tile (× / hourglass / checkmark)
 * - Elastic rubber ink-stamp slam (REJECTED / APPROVED)
 */
export function ApprovalStatusHeroStage({
  state,
  stampLabel,
  onClose,
  closeDisabled = false,
  compact = false,
  className,
}: ApprovalStatusHeroStageProps) {
  const reduced = useReducedMotion();
  const pal = PALETTES[state];
  const showStamp = state === "rejected" || state === "approved";
  const effectiveStamp = stampLabel || pal.defaultStamp;

  return (
    <div
      data-reanimate="hero-stage"
      className={cn(
        "relative w-full overflow-hidden rounded-[24px] flex items-center justify-center select-none",
        "bg-gradient-to-b from-[#F4F5F9] via-[#F8F9FC] to-white/60",
        "dark:from-white/[0.06] dark:via-white/[0.03] dark:to-transparent",
        "border border-slate-900/[0.04] dark:border-white/[0.08]",
        compact ? "h-[168px]" : "h-[212px]",
        className
      )}
    >
      {/* Carved Concave Corner Notch + Floating Liquid Glass Close Button */}
      {onClose ? (
        <div
          className={cn(
            "absolute -top-1 -right-1 z-20 flex h-[54px] w-[54px] items-center justify-center",
            "rounded-bl-[26px] rounded-tr-[24px] bg-white dark:bg-[#141722]"
          )}
        >
          <motion.button
            type="button"
            data-reanimate="close-btn"
            aria-label="Close"
            disabled={closeDisabled}
            whileHover={reduced ? undefined : { scale: 1.06 }}
            whileTap={reduced ? undefined : { scale: 0.92 }}
            onClick={onClose}
            className={cn(
              "flex h-9 w-9 items-center justify-center rounded-full border transition-shadow",
              "bg-white/85 dark:bg-white/10 backdrop-blur-md",
              "border-slate-200/80 dark:border-white/15 shadow-sm hover:shadow-md",
              "disabled:opacity-45 cursor-pointer",
              pal.closeColor
            )}
          >
            <X className="h-4 w-4 stroke-[2.25]" />
          </motion.button>
        </div>
      ) : null}

      {/* Centered 3-Layer Animated Emblem */}
      <div
        className={cn(
          "relative flex h-[156px] w-[176px] items-center justify-center",
          compact && "scale-[0.84]"
        )}
      >
        {/* Layer 1: Luminous Radial Halo Orb */}
        <motion.div
          key={`orb-${state}`}
          data-reanimate="halo-orb"
          initial={reduced ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.72 }}
          animate={
            reduced
              ? { opacity: 1, scale: 1 }
              : {
                  opacity: 1,
                  scale: [0.72, 1.045, 1],
                }
          }
          transition={{ delay: 0.07, duration: 0.48, ease: EASE_OUT_EXPO }}
          className="absolute h-[130px] w-[130px] rounded-full"
          style={{
            background: pal.orbGradient,
            boxShadow: pal.orbShadow,
          }}
        >
          {!reduced ? (
            <motion.div
              aria-hidden
              animate={{ scale: [1, 1.038, 1], opacity: [0.32, 0.52, 0.32] }}
              transition={{ delay: 0.6, duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
              className="h-full w-full rounded-full"
              style={{ background: pal.orbGradient, filter: "blur(10px)" }}
            />
          ) : null}
        </motion.div>

        {/* Layer 2: Fanned 3-Sheet Stacked Paper Cards */}
        <motion.div
          animate={
            !reduced && state === "pending"
              ? { y: [0, -3.5, 0] }
              : { y: 0 }
          }
          transition={
            state === "pending"
              ? { delay: 0.7, duration: 2.8, repeat: Infinity, ease: "easeInOut" }
              : undefined
          }
          className="relative mt-5 flex h-[118px] w-[112px] items-center justify-center"
        >
          {/* Back Sheet (-10deg) */}
          <motion.div
            key={`doc-back-${state}`}
            data-reanimate="doc-back"
            initial={reduced ? { opacity: 1, y: 0, rotate: -10 } : { opacity: 0, y: 22, rotate: 0 }}
            animate={{ opacity: 1, y: 0, rotate: -10 }}
            transition={{ delay: 0.13, duration: 0.42, ease: EASE_OUT_EXPO }}
            className="absolute h-[94px] w-[72px] -translate-x-3 rounded-[10px] border border-slate-900/[0.07] bg-slate-50 shadow-[0_8px_18px_rgba(15,23,42,0.12)]"
            style={{ transformOrigin: "50% 90%" }}
          />

          {/* Middle Sheet (-4deg) */}
          <motion.div
            key={`doc-mid-${state}`}
            data-reanimate="doc-mid"
            initial={reduced ? { opacity: 1, y: 0, rotate: -4 } : { opacity: 0, y: 20, rotate: 0 }}
            animate={{ opacity: 1, y: 0, rotate: -4 }}
            transition={{ delay: 0.195, duration: 0.42, ease: EASE_OUT_EXPO }}
            className="absolute h-[100px] w-[76px] -translate-x-1 rounded-[10px] border border-slate-900/[0.07] bg-[#FCFDFE] shadow-[0_8px_20px_rgba(15,23,42,0.13)]"
            style={{ transformOrigin: "50% 90%" }}
          />

          {/* Front Sheet (+2deg) with crisp avatar + skeleton lines */}
          <motion.div
            key={`doc-front-${state}`}
            data-reanimate="doc-front"
            initial={reduced ? { opacity: 1, y: 0, rotate: 2 } : { opacity: 0, y: 18, rotate: 0 }}
            animate={{ opacity: 1, y: 0, rotate: 2 }}
            transition={{ delay: 0.26, duration: 0.42, ease: EASE_OUT_EXPO }}
            className="relative z-10 flex h-[106px] w-[82px] translate-x-1 flex-col gap-2 rounded-[10px] border border-slate-900/[0.07] bg-white p-2.5 shadow-[0_12px_26px_rgba(15,23,42,0.16)]"
            style={{ transformOrigin: "50% 90%" }}
          >
            <div className="flex items-center gap-1.5">
              <div className="h-4 w-4 shrink-0 rounded-full bg-slate-200/90" />
              <div className="flex flex-1 flex-col gap-1">
                <div className="h-1.5 w-8 rounded-full bg-slate-200/90" />
                <div className="h-1 w-5 rounded-full bg-slate-200/60" />
              </div>
            </div>
            <div className="h-[22px] w-full rounded-[5px] bg-slate-100/95" />
            <div className="flex flex-col gap-1">
              <div className="h-1 w-[92%] rounded-full bg-slate-200/80" />
              <div className="h-1 w-[76%] rounded-full bg-slate-200/75" />
              <div className="h-1 w-[58%] rounded-full bg-slate-200/70" />
            </div>
          </motion.div>

          {/* Layer 3a: Tilted Corner Status Badge Tile */}
          <motion.div
            key={`badge-${state}`}
            data-reanimate="corner-badge"
            initial={
              reduced
                ? { opacity: 1, scale: 1, rotate: state === "pending" ? 10 : -11 }
                : { opacity: 0, scale: 0.35, rotate: -24 }
            }
            animate={{
              opacity: 1,
              scale: 1,
              rotate: state === "pending" ? 10 : -11,
            }}
            transition={{
              delay: 0.34,
              type: "spring",
              stiffness: 420,
              damping: 16,
            }}
            className={cn(
              "absolute z-20 flex h-7 w-7 items-center justify-center rounded-[8px] border-[1.5px] border-white/90 text-white",
              state === "pending" ? "right-0.5 bottom-1.5" : "left-0.5 top-7"
            )}
            style={{
              backgroundColor: pal.badgeBg,
              boxShadow: pal.badgeShadow,
            }}
          >
            {state === "pending" ? (
              <motion.svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                animate={reduced ? undefined : { scale: [1, 1.1, 1] }}
                transition={{ delay: 0.85, duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
              >
                <path
                  d="M6 3h12M6 21h12M7.5 3v4.2c0 1.4.7 2.7 1.8 3.5L12 12l-2.7 1.3c-1.1.8-1.8 2.1-1.8 3.5V21M16.5 3v4.2c0 1.4-.7 2.7-1.8 3.5L12 12l2.7 1.3c1.1.8 1.8 2.1 1.8 3.5V21"
                  stroke="#FFFFFF"
                  strokeWidth="2.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </motion.svg>
            ) : state === "approved" ? (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                <path
                  d="M5 13l4.5 4.5L19 7.5"
                  stroke="#FFFFFF"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            ) : (
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none">
                <path
                  d="M6.5 6.5l11 11M17.5 6.5l-11 11"
                  stroke="#FFFFFF"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
              </svg>
            )}
          </motion.div>

          {/* Layer 3b: Angled Rubber Ink-Stamp (REJECTED / APPROVED) */}
          {showStamp ? (
            <motion.div
              key={`stamp-${state}-${effectiveStamp}`}
              data-reanimate="ink-stamp"
              initial={
                reduced
                  ? { opacity: 1, scale: 1, rotate: -8 }
                  : { opacity: 0, scale: 1.9, rotate: -16 }
              }
              animate={{ opacity: 1, scale: 1, rotate: -8 }}
              transition={{
                delay: 0.45,
                type: "spring",
                stiffness: 460,
                damping: 18,
              }}
              className="absolute -right-2.5 bottom-2 z-30 rounded-[5px] border-[1.5px] bg-white/95 p-[2px] shadow-[0_5px_12px_rgba(15,23,42,0.14)]"
              style={{ borderColor: pal.stampColor }}
            >
              <div
                className="rounded-[3px] border px-1.5 py-[1px] text-[9.5px] font-black uppercase tracking-[0.09em] leading-none"
                style={{
                  borderColor: pal.stampColor,
                  color: pal.stampColor,
                }}
              >
                {effectiveStamp}
              </div>
            </motion.div>
          ) : null}
        </motion.div>
      </div>
    </div>
  );
}

export interface ApprovalStatusCardModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  state: ApprovalVisualState;
  title?: string;
  subtitle?: string;
  metaPill?: string;
  helperNote?: string;
  stampLabel?: string;
  /** Optional custom form content (e.g. rejection remarks textarea / checklist). */
  children?: React.ReactNode;
  primaryLabel?: string;
  primaryVariant?: "dark" | "approve" | "reject";
  primaryDisabled?: boolean;
  primaryLoading?: boolean;
  onPrimaryClick?: () => void;
  secondaryLabel?: string;
  onSecondaryClick?: () => void;
}

/**
 * Floating Liquid Glass Application Status / Decision Popup Modal matching the uploaded reference:
 * - Rounded 32px continuous card over frosted blurred backdrop
 * - Carved concave corner notch close button
 * - Animated 3-layer emblem (orb + 3-sheet fanned documents + corner icon + rubber ink stamp)
 * - Glossy graphite pill primary CTA (or semantic Approve/Reject action pills)
 */
export function ApprovalStatusCardModal({
  open,
  onOpenChange,
  state,
  title,
  subtitle,
  metaPill,
  helperNote,
  stampLabel,
  children,
  primaryLabel,
  primaryVariant = "dark",
  primaryDisabled = false,
  primaryLoading = false,
  onPrimaryClick,
  secondaryLabel,
  onSecondaryClick,
}: ApprovalStatusCardModalProps) {
  const reduced = useReducedMotion();
  const pal = PALETTES[state];
  const resolvedTitle = title || pal.defaultTitle;
  const resolvedSubtitle = subtitle || pal.defaultSubtitle;
  const resolvedHelper = helperNote ?? pal.defaultHelper;
  const resolvedPrimary = primaryLabel || pal.defaultCta;

  const primaryBgClass =
    primaryVariant === "approve"
      ? "bg-gradient-to-b from-emerald-500 to-emerald-600 text-white shadow-[0_10px_24px_rgba(16,185,129,0.32),inset_0_1px_0_rgba(255,255,255,0.34)] hover:from-emerald-500 hover:to-emerald-700"
      : primaryVariant === "reject"
      ? "bg-gradient-to-b from-rose-500 to-rose-600 text-white shadow-[0_10px_24px_rgba(225,29,72,0.32),inset_0_1px_0_rgba(255,255,255,0.34)] hover:from-rose-500 hover:to-rose-700"
      : "bg-gradient-to-b from-[#343841] to-[#15171D] dark:from-white dark:to-slate-200 text-white dark:text-slate-950 shadow-[0_10px_24px_rgba(15,23,42,0.26),inset_0_1px_0_rgba(255,255,255,0.22)] hover:brightness-110";

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay
          className={cn(
            "fixed inset-0 z-[10000] bg-slate-950/45 dark:bg-black/65 backdrop-blur-md",
            "data-[state=open]:animate-in data-[state=closed]:animate-out",
            "data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 duration-200"
          )}
        />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className={cn(
            "fixed left-1/2 top-1/2 z-[10001] -translate-x-1/2 -translate-y-1/2",
            "w-[calc(100vw-2rem)] max-w-[404px] max-h-[90dvh] overflow-y-auto",
            "p-3.5 rounded-[32px] outline-none",
            "bg-white/95 dark:bg-[#141722]/95 backdrop-blur-2xl",
            "border border-white/85 dark:border-white/12",
            "shadow-[0_28px_72px_rgba(15,23,42,0.26)] dark:shadow-[0_28px_72px_rgba(0,0,0,0.68)]"
          )}
        >
          <DialogPrimitive.Title className="sr-only">{resolvedTitle}</DialogPrimitive.Title>

          <AnimatePresence mode="wait">
            <motion.div
              key={`card-${state}-${resolvedTitle}`}
              data-reanimate="status-card"
              initial={reduced ? { opacity: 1, scale: 1, y: 0 } : { opacity: 0, scale: 0.94, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 8 }}
              transition={{ duration: 0.36, ease: EASE_OUT_EXPO }}
              className="flex flex-col gap-4"
            >
              {/* Top Carved Hero Stage */}
              <ApprovalStatusHeroStage
                state={state}
                stampLabel={stampLabel}
                compact={Boolean(children)}
                onClose={() => onOpenChange(false)}
                closeDisabled={primaryLoading}
              />

              {/* Centered Title & Calm Copy Cascade */}
              <div className="flex flex-col items-center text-center px-3 pt-0.5 gap-2">
                <motion.h2
                  data-reanimate="status-title"
                  initial={reduced ? false : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.22, duration: 0.32, ease: EASE_OUT_EXPO }}
                  className="text-[22px] font-bold tracking-[-0.025em] text-slate-900 dark:text-white leading-tight"
                >
                  {resolvedTitle}
                </motion.h2>
                <motion.p
                  data-reanimate="status-subtitle"
                  initial={reduced ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.29, duration: 0.32, ease: EASE_OUT_EXPO }}
                  className="text-[13.5px] leading-relaxed text-slate-500 dark:text-slate-400 max-w-[295px]"
                >
                  {resolvedSubtitle}
                </motion.p>

                {metaPill ? (
                  <motion.span
                    initial={reduced ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.33, duration: 0.3, ease: EASE_OUT_EXPO }}
                    className="inline-flex items-center rounded-full border border-slate-200/80 dark:border-white/10 bg-slate-100/80 dark:bg-white/[0.06] px-3 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300"
                  >
                    {metaPill}
                  </motion.span>
                ) : null}
              </div>

              {/* Optional Decision Form Content (remarks / checklist) */}
              {children ? <div className="px-2">{children}</div> : null}

              {/* Footer Helper + Glossy Pill CTA(s) */}
              <motion.div
                data-reanimate="status-cta"
                initial={reduced ? false : { opacity: 0, y: 12, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ delay: 0.38, duration: 0.32, ease: EASE_OUT_EXPO }}
                className="flex flex-col gap-3 px-2 pb-1 pt-1"
              >
                {resolvedHelper && !children ? (
                  <p className="text-center text-[12.5px] leading-relaxed text-slate-400 dark:text-slate-500 px-4">
                    {resolvedHelper}
                  </p>
                ) : null}

                <div className={cn("flex items-center gap-2.5", secondaryLabel ? "flex-row" : "flex-col")}>
                  {secondaryLabel ? (
                    <motion.button
                      type="button"
                      whileTap={reduced ? undefined : { scale: 0.97 }}
                      disabled={primaryLoading}
                      onClick={onSecondaryClick || (() => onOpenChange(false))}
                      className={cn(
                        "flex-1 h-[48px] rounded-full border border-slate-200/90 dark:border-white/12",
                        "bg-slate-100/80 dark:bg-white/[0.07] backdrop-blur-md",
                        "text-sm font-semibold text-slate-700 dark:text-slate-200",
                        "hover:bg-slate-200/70 dark:hover:bg-white/[0.12] transition cursor-pointer disabled:opacity-50"
                      )}
                    >
                      {secondaryLabel}
                    </motion.button>
                  ) : null}

                  <motion.button
                    type="button"
                    whileTap={reduced ? undefined : { scale: 0.97 }}
                    disabled={primaryDisabled || primaryLoading}
                    onClick={onPrimaryClick || (() => onOpenChange(false))}
                    className={cn(
                      "h-[48px] rounded-full text-sm font-semibold transition cursor-pointer",
                      "disabled:opacity-45 disabled:cursor-not-allowed",
                      secondaryLabel ? "flex-[1.45]" : "w-full",
                      primaryBgClass
                    )}
                  >
                    {primaryLoading ? "Processing..." : resolvedPrimary}
                  </motion.button>
                </div>
              </motion.div>
            </motion.div>
          </AnimatePresence>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
