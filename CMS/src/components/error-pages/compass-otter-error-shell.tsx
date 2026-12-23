"use client";

import React, { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { ArrowLeft } from "lucide-react";
import type { CompassOtterController } from "./compass-otter-scene";

// Lazy-split three.js (~577 KB) out of all workspace/root route entries so WebGL loads only when an error shell mounts
const CompassOtterScene = dynamic(
  () => import("./compass-otter-scene").then((m) => m.CompassOtterScene),
  { ssr: false }
);

export interface CompassOtterErrorShellProps {
  /** 2–4 character code extruded in 3D cream numerals behind the otter (e.g. "404", "403", "500", "503", "401", "OFF"). */
  code: string;
  headline: string;
  subcopy: React.ReactNode;
  /** Primary orange CTA button */
  primaryLabel: string;
  primaryHref?: string;
  onPrimaryClick?: () => void;
  primaryIcon?: React.ReactNode;
  primaryDisabled?: boolean;
  /** Optional secondary frosted action next to primary CTA */
  secondaryAction?: React.ReactNode;
  /** Optional small status pill above the headline */
  statusBadge?: React.ReactNode;
  /** Optional extra interactive slot below the CTA (e.g. diagnostics drawer, countdown, or re-auth card) */
  extraContent?: React.ReactNode;
  /** Top-right frosted pill action (defaults to Sign in -> /auth) */
  topActionLabel?: string;
  topActionHref?: string;
  onTopActionClick?: () => void;
  /** Brand destination in top-left */
  brandHref?: string;
  brandName?: string;
  /** Render full-viewport overlay covering any parent layout chrome (default true) */
  fullScreen?: boolean;
  /** Vertical placement of the otter's feet (default 0.74; lower values leave more bottom space for extra cards) */
  feetYFraction?: number;
  /** Optional data-testid attribute for E2E verification */
  testId?: string;
}

const STAGE_BG_STYLE: React.CSSProperties = {
  background: [
    "radial-gradient(ellipse 58% 44% at 50% 20%, rgba(255, 244, 204, 0.70) 0%, rgba(255, 238, 186, 0.18) 55%, transparent 78%)",
    "radial-gradient(ellipse 90% 26% at 50% 80%, rgba(255, 255, 255, 0.95) 0%, rgba(255, 255, 255, 0.55) 45%, transparent 75%)",
    "linear-gradient(180deg, #F0C968 0%, #F3D37F 20%, #F6DD98 38%, #F9E8BC 54%, #FCF4DF 64%, #FFFCF5 71%, #FFFFFF 78%, #FFFFFF 100%)",
  ].join(", "),
};

const PRIMARY_CTA_STYLE: React.CSSProperties = {
  background: "linear-gradient(180deg, #F9A64F 0%, #EC8429 100%)",
  boxShadow:
    "inset 0 1px 0 rgba(255, 255, 255, 0.34), inset 0 -1px 0 rgba(150, 66, 0, 0.22), 0 10px 22px -8px rgba(214, 108, 18, 0.62), 0 2px 5px rgba(160, 84, 12, 0.16)",
};

const FROSTED_PILL_STYLE: React.CSSProperties = {
  background: "rgba(255, 255, 255, 0.66)",
  border: "1px solid rgba(42, 32, 18, 0.11)",
  WebkitBackdropFilter: "blur(14px) saturate(1.2)",
  backdropFilter: "blur(14px) saturate(1.2)",
  boxShadow: "0 1px 2px rgba(92, 64, 18, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.9)",
};

export function CompassOtterErrorShell({
  code,
  headline,
  subcopy,
  primaryLabel,
  primaryHref,
  onPrimaryClick,
  primaryIcon,
  primaryDisabled = false,
  secondaryAction,
  statusBadge,
  extraContent,
  topActionLabel = "Sign in",
  topActionHref = "/auth",
  onTopActionClick,
  brandHref = "/",
  brandName = "MasterHRMS",
  fullScreen = true,
  feetYFraction = 0.74,
  testId,
}: CompassOtterErrorShellProps) {
  const brandRef = useRef<HTMLAnchorElement | null>(null);
  const topActionRef = useRef<HTMLButtonElement | null>(null);
  const ctaRef = useRef<HTMLButtonElement | null>(null);
  const controllerRef = useRef<CompassOtterController | null>(null);

  function handleBrandClick(e: React.MouseEvent<HTMLAnchorElement>) {
    controllerRef.current?.kickLeftEar();
    if (!brandHref || brandHref === "#") {
      e.preventDefault();
    }
  }

  function handleTopAction() {
    controllerRef.current?.kickRightEar();
    if (onTopActionClick) {
      onTopActionClick();
      return;
    }
    if (topActionHref && typeof window !== "undefined") {
      setTimeout(() => {
        window.location.href = topActionHref;
      }, 140);
    }
  }

  function handlePrimary() {
    if (primaryDisabled) return;
    controllerRef.current?.triggerJoyHop();
    if (onPrimaryClick) {
      onPrimaryClick();
      return;
    }
    if (primaryHref && typeof window !== "undefined") {
      setTimeout(() => {
        window.location.href = primaryHref;
      }, 240);
    }
  }

  const wrapperClass = fullScreen
    ? "fixed inset-0 z-[80] w-full h-full overflow-hidden text-[#19140D] select-none"
    : "relative w-full min-h-[680px] rounded-2xl overflow-hidden text-[#19140D] select-none border border-[#E9D7AA]/80";

  return (
    <div
      className={wrapperClass}
      style={{
        backgroundColor: "#FFFFFF",
        fontFamily: "var(--font-public-sans), 'Public Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
      }}
      data-compass-otter-error={code}
      data-testid={testId}
    >
      {/* Sunlit honey wall transitioning into a crisp white studio floor */}
      <div
        aria-hidden="true"
        className={fullScreen ? "fixed inset-0 z-0" : "absolute inset-0 z-0"}
        style={STAGE_BG_STYLE}
      />

      {/* Interactive WebGL Three.js 3D numerals + Compass Otter rig */}
      <CompassOtterScene
        code={code}
        brandRef={brandRef}
        actionRef={topActionRef}
        ctaRef={ctaRef}
        controllerRef={controllerRef}
        fullViewport={fullScreen}
        feetYFraction={feetYFraction}
      />

      {/* Top Header */}
      <header
        className={
          fullScreen
            ? "pointer-events-none fixed inset-x-0 top-0 z-20 flex items-center justify-between px-[clamp(20px,3.2vw,46px)] pt-[24px] sm:pt-[30px]"
            : "pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between px-6 pt-6"
        }
      >
        <a
          ref={brandRef}
          href={brandHref}
          onClick={handleBrandClick}
          aria-label={`${brandName} home`}
          className="pointer-events-auto inline-flex items-center gap-2.5 text-[#2A2012] no-underline transition-transform duration-200 hover:scale-[1.02] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EC8429] rounded-lg"
        >
          <svg className="block h-[26px] w-[26px] shrink-0" viewBox="0 0 28 28" fill="none" aria-hidden="true">
            <circle cx="14" cy="14" r="11.2" stroke="#2A2012" strokeWidth="2.5" />
            <path d="M14 6.4 L17.0 14 L14 14 L11.0 14 Z" fill="#C45D14" />
            <path d="M14 21.6 L17.0 14 L14 14 L11.0 14 Z" fill="#2A2012" />
            <circle cx="14" cy="14" r="2.0" fill="#F2D27C" stroke="#2A2012" strokeWidth="1.1" />
          </svg>
          <span
            className="text-[20px] sm:text-[22px] font-extrabold leading-none tracking-[-0.03em]"
            style={{ fontFamily: "var(--font-public-sans), 'Public Sans', sans-serif" }}
          >
            {brandName}
          </span>
        </a>

        {topActionLabel ? (
          <button
            ref={topActionRef}
            type="button"
            onClick={handleTopAction}
            style={FROSTED_PILL_STYLE}
            className="pointer-events-auto inline-flex h-[40px] min-w-[44px] items-center justify-center rounded-[11px] px-[18px] text-[13.5px] font-semibold tracking-[-0.01em] text-[#2A2012] transition-all duration-200 hover:bg-white/90 hover:-translate-y-0.5 active:translate-y-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EC8429]"
          >
            {topActionLabel}
          </button>
        ) : null}
      </header>

      {/* Bottom Copy & Interactive Actions */}
      <main
        className={
          fullScreen
            ? "pointer-events-none fixed inset-x-0 bottom-[max(20px,2.8vh)] z-20 flex flex-col items-center px-5 text-center"
            : "pointer-events-none absolute inset-x-0 bottom-6 z-20 flex flex-col items-center px-5 text-center"
        }
      >
        {statusBadge ? <div className="pointer-events-auto mb-2">{statusBadge}</div> : null}

        <h1
          className="max-w-2xl text-[clamp(24px,2.75vw,42px)] font-bold leading-[1.08] tracking-[-0.032em] text-[#19140D]"
          style={{ fontFamily: "var(--font-sora), var(--font-public-sans), sans-serif" }}
        >
          {headline}
        </h1>

        <p className="mt-2.5 max-w-xl text-[clamp(14.5px,1.1vw,16.5px)] font-normal leading-[1.45] tracking-[-0.006em] text-[#6E655B]">
          {subcopy}
        </p>

        <div className="pointer-events-auto mt-5 flex flex-wrap items-center justify-center gap-2.5">
          <button
            ref={ctaRef}
            type="button"
            disabled={primaryDisabled}
            onClick={handlePrimary}
            style={PRIMARY_CTA_STYLE}
            className="group inline-flex h-[46px] min-w-[44px] items-center justify-center gap-2 rounded-[12px] px-[22px] pl-[18px] text-[15px] font-semibold tracking-[-0.012em] text-white transition-all duration-300 ease-out hover:-translate-y-0.5 hover:brightness-[1.03] active:translate-y-0 active:scale-[0.97] disabled:opacity-60 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2A2012] focus-visible:ring-offset-2"
          >
            <span className="transition-transform duration-300 group-hover:-translate-x-0.5">
              {primaryIcon ?? <ArrowLeft className="h-[15px] w-[15px]" strokeWidth={2.25} />}
            </span>
            <span>{primaryLabel}</span>
          </button>

          {secondaryAction}
        </div>

        {extraContent ? (
          <div className="pointer-events-auto mt-3 w-full max-w-lg">{extraContent}</div>
        ) : null}
      </main>
    </div>
  );
}

/**
 * Compact animated Compass Otter medallion for inline card-level ErrorState / AccessDenied views.
 * Includes live pointer-tracking amber irises and realistic periodic blinking.
 */
export function CompassOtterMini({
  code = "!",
  size = 96,
}: {
  code?: string;
  size?: number;
}) {
  const [gaze, setGaze] = useState({ x: 0, y: 0 });
  const [blinking, setBlinking] = useState(false);

  useEffect(() => {
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;

    const onMove = (e: PointerEvent) => {
      const nx = Math.max(-1, Math.min(1, (e.clientX / (window.innerWidth || 1) - 0.5) * 2));
      const ny = Math.max(-1, Math.min(1, (e.clientY / (window.innerHeight || 1) - 0.45) * 2));
      setGaze({ x: nx, y: ny });
    };
    window.addEventListener("pointermove", onMove, { passive: true });

    let timer: ReturnType<typeof setTimeout>;
    const loop = () => {
      timer = setTimeout(() => {
        setBlinking(true);
        setTimeout(() => {
          setBlinking(false);
          loop();
        }, 140);
      }, 3200 + Math.random() * 2400);
    };
    loop();

    return () => {
      window.removeEventListener("pointermove", onMove);
      clearTimeout(timer);
    };
  }, []);

  const eyeShiftX = gaze.x * 16;
  const eyeShiftY = gaze.y * 12;

  return (
    <div
      className="relative inline-flex items-end justify-center overflow-hidden rounded-3xl border border-[#EBD5A0] shadow-xs select-none"
      style={{
        width: size,
        height: size,
        background:
          "linear-gradient(180deg, #F0C968 0%, #F6DD98 48%, #FCF4DF 78%, #FFFFFF 100%)",
      }}
      aria-hidden="true"
    >
      <span
        className="absolute inset-x-0 top-[10%] text-center font-extrabold leading-none tracking-tight text-[#FFF9EE]"
        style={{
          fontSize: Math.round(size * 0.34),
          textShadow: "0 2px 0 #EEDBB4, 0 5px 10px rgba(122, 84, 20, 0.22)",
        }}
      >
        {code}
      </span>

      <div
        className="relative"
        style={{
          height: Math.round(size * 0.9),
          aspectRatio: "835 / 1624",
          transform: "translateY(8%)",
        }}
      >
        <img
          src="/assets/error-otter/otter.webp"
          alt=""
          className="h-full w-full object-contain"
          draggable={false}
        />
        {[
          { left: "31.61%", top: "24.43%" },
          { left: "68.28%", top: "24.48%" },
        ].map((pos, idx) => (
          <div
            key={idx}
            className="absolute overflow-hidden rounded-full"
            style={{
              left: pos.left,
              top: pos.top,
              width: "16.8%",
              height: "7.8%",
              transform: "translate(-50%, -50%)",
              background: "#F4EBE0",
            }}
          >
            <div
              className="absolute inset-0 flex items-center justify-center transition-transform duration-100 ease-out"
              style={{ transform: `translate(${eyeShiftX}%, ${eyeShiftY}%)` }}
            >
              <div className="relative flex h-[86%] aspect-square items-center justify-center overflow-hidden rounded-full">
                <img
                  src="/assets/error-otter/otter-iris.webp"
                  alt=""
                  className="h-full w-full object-cover"
                  draggable={false}
                />
                <span className="absolute h-[54%] w-[54%] rounded-full bg-[#180E08]" />
                <span
                  className="absolute rounded-full bg-white/95"
                  style={{ width: "26%", height: "22%", top: "17%", left: "21%" }}
                />
              </div>
            </div>
            <div
              className="absolute inset-x-0 top-0 transition-all duration-100"
              style={{
                height: blinking ? "100%" : "0%",
                backgroundColor: "#78533B",
              }}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
