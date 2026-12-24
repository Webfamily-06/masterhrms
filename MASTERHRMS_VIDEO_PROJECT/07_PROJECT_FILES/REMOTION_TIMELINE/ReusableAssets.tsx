/**
 * MasterHRMS Reusable Motion & UI Asset Library (V02)
 *
 * Upgraded with craft laws from:
 *  - `masterhrms-video-production` v1.0 (Section 3, 9, 12, 17.1)
 *  - `motion-graphics` (`craft.md`: Frame-0 money-shot density, recurring Electric Blue light-line motif,
 *    outExpo snap-hold-snap, opaque plates, subjects wholly inside overlay bands)
 *  - `motion-design-craft` (`damping: 200` no-bounce springs, 70% faster exits, 4.5:1+ contrast)
 *  - `vertical-shorts` (380px bottom safe zone, 110px right icon-column clearance)
 *  - `thumbnails` (1280x720 YouTube Thumbnail with bottom-right badge clearance & 1080x1920 Vertical Cover)
 */
import React from "react";
import {
  AbsoluteFill,
  Easing,
  Img,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { MHRMS_BRAND } from "./brand";
import { MHRMS_FONTS } from "./fonts";
import { ClickEventPoint, CursorPoint, SentenceCaptionUnit, ZoomSpec } from "./types";

const EASE_OUT_EXPO = Easing.bezier(0.16, 1, 0.3, 1);
const EASE_IN_EXPO = Easing.bezier(0.7, 0, 0.84, 0);
const EASE_IN_OUT = Easing.bezier(0.37, 0, 0.23, 1);

/**
 * 1. Approved Deep Navy (#101B32) Canvas with subtle architectural grid + two-tone depth (craft.md: "Never flat black")
 */
export const NavyAtmosphereBackground: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
  return (
    <AbsoluteFill
      style={{
        backgroundColor: MHRMS_BRAND.colors.deepNavy,
        backgroundImage: `
          radial-gradient(circle at 14% 16%, rgba(37, 99, 235, 0.22) 0%, transparent 46%),
          radial-gradient(circle at 86% 78%, rgba(37, 99, 235, 0.14) 0%, transparent 50%),
          linear-gradient(180deg, ${MHRMS_BRAND.colors.deepNavy} 0%, ${MHRMS_BRAND.colors.deepNavyDark} 100%)
        `,
        fontFamily: MHRMS_FONTS.body,
        color: MHRMS_BRAND.colors.cleanWhite,
      }}
    >
      {/* Subtle architectural precision grid (very low alpha so it never costs bitrate or distracts) */}
      <AbsoluteFill
        style={{
          backgroundImage: `
            linear-gradient(rgba(203, 213, 225, 0.03) 1px, transparent 1px),
            linear-gradient(90deg, rgba(203, 213, 225, 0.03) 1px, transparent 1px)
          `,
          backgroundSize: "64px 64px",
          pointerEvents: "none",
        }}
      />
      {children}
    </AbsoluteFill>
  );
};

/**
 * 2. Recurring Electric Blue (#2563EB) Light-Line Motif & 4-Step Workflow Diagram (craft.md: "Introduce, then combine")
 */
export const OnboardingWorkflowDiagram: React.FC<{ startFrame?: number }> = ({ startFrame = 10 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const steps = [
    { num: "01", title: "Owner Sign-In", desc: "Verified workspace entry" },
    { num: "02", title: "Personal Profile", desc: "Role & live admin card" },
    { num: "03", title: "Company & Locale", desc: "Currency, time & schedule" },
    { num: "04", title: "Live Setup & Tour", desc: "100% provisioned & guided" },
  ];

  const beamProgress = interpolate(frame, [startFrame, startFrame + 28], [0, 100], {
    easing: EASE_OUT_EXPO,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <div style={{ position: "relative", width: "100%" }}>
      {/* Recurring Motif: Continuous Electric Blue Signal Beam connecting all 4 stages */}
      <div
        style={{
          position: "absolute",
          top: -12,
          left: 0,
          right: 0,
          height: 3,
          borderRadius: 99,
          backgroundColor: "rgba(203, 213, 225, 0.14)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: `${beamProgress}%`,
            height: "100%",
            background: `linear-gradient(90deg, ${MHRMS_BRAND.colors.electricBlue} 0%, ${MHRMS_BRAND.colors.electricBlueLight} 100%)`,
          }}
        />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 18, paddingTop: 10 }}>
        {steps.map((s, idx) => {
          const delay = startFrame + idx * 5; // 5-frame stagger per `motion-design-craft` (3-6 frames)
          const p = spring({ frame: Math.max(0, frame - delay), fps, config: MHRMS_BRAND.springs.criticallyDamped });
          return (
            <div
              key={s.num}
              style={{
                padding: "18px 22px",
                borderRadius: 12,
                backgroundColor: MHRMS_BRAND.colors.deepNavySurface,
                border: `1px solid ${idx === 0 ? MHRMS_BRAND.colors.borderAccent : MHRMS_BRAND.colors.borderSubtle}`,
                opacity: p,
                transform: `translateY(${interpolate(p, [0, 1], [14, 0])}px)`,
                display: "flex",
                flexDirection: "column",
                gap: 6,
              }}
            >
              <span
                style={{
                  alignSelf: "flex-start",
                  fontFamily: MHRMS_FONTS.body,
                  fontSize: 13,
                  fontWeight: 700,
                  letterSpacing: "0.07em",
                  padding: "3px 9px",
                  borderRadius: 5,
                  backgroundColor: idx === 0 ? MHRMS_BRAND.colors.electricBlue : "rgba(37, 99, 235, 0.2)",
                  color: MHRMS_BRAND.colors.cleanWhite,
                }}
              >
                STEP {s.num}
              </span>
              <div
                style={{
                  fontFamily: MHRMS_FONTS.title,
                  fontSize: 22,
                  fontWeight: 700,
                  color: MHRMS_BRAND.colors.cleanWhite,
                  marginTop: 2,
                }}
              >
                {s.title}
              </div>
              <div
                style={{
                  fontFamily: MHRMS_FONTS.body,
                  fontSize: 16,
                  fontWeight: 400,
                  color: MHRMS_BRAND.colors.slate,
                  lineHeight: 1.35,
                }}
              >
                {s.desc}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/**
 * 3. Frame-0 Money-Shot Branded Intro Slate (craft.md: Frame 0 has visual density + 2.5D real UI preview + wholly clears caption band)
 */
export const BrandIntroSlate: React.FC<{
  badge: string;
  title: string;
  subtitle: string;
  previewImage?: string;
}> = ({ badge, title, subtitle, previewImage = "mhrms-v1/plates/dashboard_plate.png" }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  // Fast outExpo entrance on Frame 0 so Frame 0 already looks designed (craft.md: hook in first 1.5s)
  const enter = interpolate(frame, [0, 12], [0.25, 1], { easing: EASE_OUT_EXPO, extrapolateRight: "clamp" });
  const titleP = spring({ frame, fps, config: MHRMS_BRAND.springs.criticallyDamped });
  const cardDrift = interpolate(frame, [0, durationInFrames], [0, -14], { extrapolateRight: "clamp" });
  // 70% faster exit per `motion-design-craft` (10 frames)
  const exitOp = interpolate(frame, [durationInFrames - 10, durationInFrames], [1, 0], {
    easing: EASE_IN_EXPO,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <NavyAtmosphereBackground>
      <AbsoluteFill
        style={{
          padding: "56px 104px 92px 104px", // 92px bottom padding clears the 62px caption band completely!
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          opacity: exitOp,
        }}
      >
        {/* Top Brand Row */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            opacity: enter,
          }}
        >
          <Img src={staticFile("brand/white-logo.png")} style={{ height: 50, width: "auto" }} />
          <span
            style={{
              fontFamily: MHRMS_FONTS.body,
              fontSize: 15,
              fontWeight: 600,
              letterSpacing: "0.08em",
              padding: "7px 16px",
              borderRadius: 999,
              backgroundColor: MHRMS_BRAND.colors.deepNavySurface,
              border: `1px solid ${MHRMS_BRAND.colors.borderAccent}`,
              color: MHRMS_BRAND.colors.softBlue,
            }}
          >
            {badge}
          </span>
        </div>

        {/* Center Split: Left Editorial Statement + Right Restrained 2.5D Verified UI Plate */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 48 }}>
          <div style={{ flex: "0 0 860px", display: "flex", flexDirection: "column", gap: 18 }}>
            <div
              style={{
                fontFamily: MHRMS_FONTS.title,
                fontSize: 74,
                fontWeight: 800,
                lineHeight: 1.07,
                letterSpacing: "-0.025em",
                color: MHRMS_BRAND.colors.cleanWhite,
                transform: `translateY(${interpolate(titleP, [0, 1], [16, 0])}px)`,
                opacity: enter,
              }}
            >
              {title}
            </div>
            <div
              style={{
                fontFamily: MHRMS_FONTS.body,
                fontSize: 27,
                fontWeight: 400,
                lineHeight: 1.45,
                color: MHRMS_BRAND.colors.slate,
                maxWidth: 800,
                opacity: enter,
              }}
            >
              {subtitle}
            </div>
          </div>

          {/* Right Restrained 2.5D Preview Card (Section 9.2: 2.5D parallax on Hero dashboard reveal) */}
          <div
            style={{
              width: 760,
              height: 428,
              borderRadius: 14,
              padding: 8,
              backgroundColor: "rgba(29, 46, 82, 0.72)",
              border: `1px solid ${MHRMS_BRAND.colors.borderAccent}`,
              boxShadow: "0 28px 70px rgba(4, 9, 20, 0.62)",
              transform: `perspective(1600px) rotateY(-8deg) translateY(${cardDrift.toFixed(2)}px)`,
              opacity: enter,
              overflow: "hidden",
              flexShrink: 0,
            }}
          >
            <div style={{ width: "100%", height: "100%", borderRadius: 8, overflow: "hidden", backgroundColor: "#FFFFFF" }}>
              <Img
                src={staticFile(previewImage)}
                style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "top left" }}
              />
            </div>
          </div>
        </div>

        {/* Bottom 4-Step Workflow Diagram (sits cleanly above y=988px, zero collision with y=1018px caption strip!) */}
        <OnboardingWorkflowDiagram startFrame={8} />
      </AbsoluteFill>
    </NavyAtmosphereBackground>
  );
};

/**
 * 4. Top Editorial Chapter & Segmented Step Progress Bar (sits cleanly ABOVE the 16:9 UI viewport — ZERO overlap)
 */
export const TopEditorialChapterBar: React.FC<{
  stepNumber: number;
  totalSteps: number;
  chapter: string;
}> = ({ stepNumber, totalSteps, chapter }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = spring({ frame, fps, config: MHRMS_BRAND.springs.criticallyDamped });

  return (
    <div
      style={{
        height: 54,
        padding: "0 104px",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        opacity: p,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <Img src={staticFile("brand/white-logo.png")} style={{ height: 26, width: "auto", opacity: 0.95 }} />
        <span style={{ color: "rgba(203,213,225,0.32)", fontSize: 18 }}>|</span>
        <span
          style={{
            fontFamily: MHRMS_FONTS.body,
            fontSize: 13,
            fontWeight: 700,
            letterSpacing: "0.07em",
            padding: "4px 10px",
            borderRadius: 5,
            backgroundColor: MHRMS_BRAND.colors.electricBlue,
            color: MHRMS_BRAND.colors.cleanWhite,
          }}
        >
          STEP {String(stepNumber).padStart(2, "0")} OF {String(totalSteps).padStart(2, "0")}
        </span>
        <span
          style={{
            fontFamily: MHRMS_FONTS.title,
            fontSize: 20,
            fontWeight: 700,
            color: MHRMS_BRAND.colors.cleanWhite,
          }}
        >
          {chapter}
        </span>
      </div>

      {/* 5-Segment Step Motif Indicator (recurring Electric Blue light-line motif across all chapters!) */}
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        {Array.from({ length: totalSteps }).map((_, i) => {
          const idx = i + 1;
          const isCompleted = idx < stepNumber;
          const isCurrent = idx === stepNumber;
          return (
            <div
              key={idx}
              style={{
                width: isCurrent ? 44 : 24,
                height: 6,
                borderRadius: 99,
                backgroundColor: isCompleted
                  ? MHRMS_BRAND.colors.successGreen
                  : isCurrent
                  ? MHRMS_BRAND.colors.electricBlue
                  : "rgba(203, 213, 225, 0.2)",
              }}
            />
          );
        })}
      </div>
    </div>
  );
};

/**
 * 5. Opaque Editorial Annotation Plate (craft.md: "Panels that carry text are opaque"; motion-design-craft: fast 12f enter, 8f exit)
 */
export const EditorialCalloutCard: React.FC<{
  title: string;
  body: string;
  showFrom?: number;
  showUntil?: number;
}> = ({ title, body, showFrom = 16, showUntil = 132 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (frame < showFrom || frame > showUntil + 10) return null;

  const enter = spring({ frame: Math.max(0, frame - showFrom), fps, config: MHRMS_BRAND.springs.criticallyDamped });
  const exit = interpolate(frame, [showUntil, showUntil + 10], [1, 0], {
    easing: EASE_IN_EXPO,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const op = enter * exit;

  return (
    <div
      style={{
        position: "absolute",
        bottom: 22,
        left: 22,
        maxWidth: 420,
        padding: "16px 20px",
        borderRadius: 12,
        backgroundColor: MHRMS_BRAND.colors.deepNavy, // Opaque per craft.md so background labels never bleed through
        borderLeft: `4px solid ${MHRMS_BRAND.colors.electricBlue}`,
        borderTop: `1px solid ${MHRMS_BRAND.colors.borderSubtle}`,
        borderRight: `1px solid ${MHRMS_BRAND.colors.borderSubtle}`,
        borderBottom: `1px solid ${MHRMS_BRAND.colors.borderSubtle}`,
        boxShadow: "0 16px 38px rgba(10, 18, 34, 0.42)",
        opacity: op,
        transform: `translateY(${interpolate(enter, [0, 1], [14, 0])}px)`,
        pointerEvents: "none",
        zIndex: 25,
      }}
    >
      <div
        style={{
          fontFamily: MHRMS_FONTS.title,
          fontSize: 20,
          fontWeight: 700,
          color: MHRMS_BRAND.colors.cleanWhite,
          marginBottom: 4,
        }}
      >
        {title}
      </div>
      <div
        style={{
          fontFamily: MHRMS_FONTS.body,
          fontSize: 16,
          fontWeight: 400,
          lineHeight: 1.4,
          color: MHRMS_BRAND.colors.slate,
        }}
      >
        {body}
      </div>
    </div>
  );
};

/**
 * 6. Genuine Verified State Indicator (#16A34A Green — icon + explicit label)
 */
export const GenuineVerifiedBadge: React.FC<{ startFrame: number; label?: string }> = ({
  startFrame,
  label = "Verified: 6 of 6 workspace services active",
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (frame < startFrame) return null;

  const p = spring({ frame: frame - startFrame, fps, config: MHRMS_BRAND.springs.criticallyDamped });
  return (
    <div
      style={{
        position: "absolute",
        top: 18,
        right: 20,
        display: "inline-flex",
        alignItems: "center",
        gap: 10,
        padding: "10px 18px",
        borderRadius: 999,
        backgroundColor: MHRMS_BRAND.colors.deepNavy,
        border: `1.5px solid ${MHRMS_BRAND.colors.successGreen}`,
        boxShadow: "0 12px 28px rgba(10, 18, 34, 0.35)",
        opacity: p,
        transform: `translateY(${interpolate(p, [0, 1], [-10, 0])}px)`,
        zIndex: 28,
      }}
    >
      <span
        style={{
          width: 22,
          height: 22,
          borderRadius: 99,
          backgroundColor: MHRMS_BRAND.colors.successGreen,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <svg width="13" height="10" viewBox="0 0 13 10" fill="none">
          <path d="M1.5 5.2L4.8 8.5L11.5 1.5" stroke="#F8FAFC" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <span
        style={{
          fontFamily: MHRMS_FONTS.body,
          fontSize: 16,
          fontWeight: 600,
          color: MHRMS_BRAND.colors.cleanWhite,
        }}
      >
        {label}
      </span>
    </div>
  );
};

/**
 * Eased SmartFocus Camera Transform + Gentle 2% Ambient Push (`craft.md: "A slow push keeps even a still view alive"`)
 */
export function computeSmartFocusTransform(
  frame: number,
  durationInFrames: number,
  zooms: ZoomSpec[],
  viewportW: number,
  viewportH: number
): { scale: number; tx: number; ty: number } {
  const ambientPush = interpolate(frame, [0, durationInFrames], [1.0, 1.018], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  if (!zooms || zooms.length === 0) return { scale: ambientPush, tx: 0, ty: 0 };

  const rampIn = 20; // 0.67s ease-in-out move per `motion-design-craft`
  const rampOut = 16; // 70-80% faster return
  let activeScale = ambientPush;
  let focusNx = 0.5;
  let focusNy = 0.5;

  for (const z of zooms) {
    if (frame >= z.startF - rampIn && frame <= z.endF + rampOut) {
      let w = 0;
      if (frame < z.startF) {
        w = EASE_IN_OUT((frame - (z.startF - rampIn)) / rampIn);
      } else if (frame <= z.endF) {
        w = 1;
      } else {
        w = 1 - EASE_IN_OUT((frame - z.endF) / rampOut);
      }
      const s = ambientPush + (Math.min(1.24, z.scale) - ambientPush) * w;
      if (s > activeScale) {
        activeScale = s;
        focusNx = 0.5 + (z.nx - 0.5) * w;
        focusNy = 0.5 + (z.ny - 0.5) * w;
      }
    }
  }

  if (activeScale <= 1.001) return { scale: 1, tx: 0, ty: 0 };

  const maxTx = ((activeScale - 1) * viewportW) / 2;
  const maxTy = ((activeScale - 1) * viewportH) / 2;
  const rawTx = (0.5 - focusNx) * viewportW * (activeScale - 1) * 1.35;
  const rawTy = (0.5 - focusNy) * viewportH * (activeScale - 1) * 1.35;

  return {
    scale: activeScale,
    tx: Math.max(-maxTx, Math.min(maxTx, rawTx)),
    ty: Math.max(-maxTy, Math.min(maxTy, rawTy)),
  };
}

/**
 * 7. Deliberate Smoothed Cursor, Soft Spotlight & Genuine-Click Electric Blue Ripple (Section 9.1)
 */
export const DeliberateCursorOverlay: React.FC<{
  cursor: CursorPoint[];
  clicks: ClickEventPoint[];
  width: number;
  height: number;
  isTouch?: boolean;
}> = ({ cursor, clicks, width, height, isTouch = false }) => {
  const frame = useCurrentFrame();
  if (!cursor || cursor.length === 0) return null;

  const getPoint = (f: number) => {
    const idx = Math.max(0, Math.min(cursor.length - 1, f));
    return cursor[idx];
  };

  const pPrev = getPoint(frame - 1);
  const pCur = getPoint(frame);
  const pNext = getPoint(frame + 1);

  const onExactClick = clicks.some((c) => Math.abs(c.f - frame) <= 1);
  const nx = onExactClick ? pCur.nx : pPrev.nx * 0.22 + pCur.nx * 0.56 + pNext.nx * 0.22;
  const ny = onExactClick ? pCur.ny : pPrev.ny * 0.22 + pCur.ny * 0.56 + pNext.ny * 0.22;

  const x = nx * width;
  const y = ny * height;

  const recentClick = clicks.find((c) => frame >= c.f && frame <= c.f + 6);
  const pointerScale = recentClick
    ? interpolate(frame - recentClick.f, [0, 2, 6], [1, 0.86, 1], { extrapolateRight: "clamp" })
    : 1;

  return (
    <div style={{ position: "absolute", inset: 0, pointerEvents: "none", overflow: "hidden", zIndex: 20 }}>
      {!isTouch && (
        <div
          style={{
            position: "absolute",
            left: x - 115,
            top: y - 115,
            width: 230,
            height: 230,
            borderRadius: "50%",
            background: "radial-gradient(circle, rgba(37, 99, 235, 0.085) 0%, transparent 70%)",
          }}
        />
      )}

      {clicks.map((c, idx) => {
        const dt = frame - c.f;
        if (dt < 0 || dt > 16) return null;
        const p = EASE_OUT_EXPO(dt / 16);
        const r = interpolate(p, [0, 1], [10, 54]);
        const alpha = interpolate(dt, [0, 3, 16], [0.9, 0.7, 0], { extrapolateRight: "clamp" });
        const cx = c.nx * width;
        const cy = c.ny * height;
        return (
          <div
            key={`${c.f}-${idx}`}
            style={{
              position: "absolute",
              left: cx - r / 2,
              top: cy - r / 2,
              width: r,
              height: r,
              borderRadius: "50%",
              border: `2.5px solid ${MHRMS_BRAND.colors.electricBlue}`,
              backgroundColor: `rgba(37, 99, 235, ${alpha * 0.2})`,
              opacity: alpha,
            }}
          />
        );
      })}

      {!isTouch && (
        <div
          style={{
            position: "absolute",
            left: x,
            top: y,
            transform: `scale(${pointerScale})`,
            transformOrigin: "2px 2px",
            filter: "drop-shadow(0 3px 6px rgba(15, 23, 42, 0.35))",
          }}
        >
          <svg width="26" height="30" viewBox="0 0 24 28" fill="none">
            <path
              d="M2.2 2.2L2.2 21.8L7.4 16.9L11.3 25.2L14.8 23.6L10.9 15.3L18.4 15.3L2.2 2.2Z"
              fill="#FFFFFF"
              stroke={MHRMS_BRAND.colors.deepNavy}
              strokeWidth="1.9"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      )}
    </div>
  );
};

function renderHighlightedCaption(text: string, highlights?: string[]) {
  if (!highlights || highlights.length === 0) return text;
  const escaped = highlights
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)
    .map((h) => h.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (escaped.length === 0) return text;

  const regex = new RegExp(`(${escaped.join("|")})`, "gi");
  const parts = text.split(regex);
  return parts.map((part, idx) => {
    const isMatch = highlights.some((h) => h.toLowerCase() === part.toLowerCase());
    if (!isMatch) return <React.Fragment key={idx}>{part}</React.Fragment>;
    return (
      <span
        key={idx}
        style={{
          color: MHRMS_BRAND.colors.electricBlueLight,
          fontWeight: 600,
        }}
      >
        {part}
      </span>
    );
  });
}

/**
 * 8. Opaque High-Contrast Sentence-Case Caption Plate (Section 12 + captions-subtitles + craft.md)
 */
export const SentenceCaptionBar: React.FC<{
  captions: SentenceCaptionUnit[];
  highlights?: string[];
  variant: "landscape" | "vertical";
}> = ({ captions, highlights, variant }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const timeMs = (frame / fps) * 1000;

  const active = captions.find((c) => timeMs >= c.startMs && timeMs <= c.endMs);
  if (!active) return null;

  const ageF = Math.max(0, ((timeMs - active.startMs) / 1000) * fps);
  const fade = Math.min(1, ageF / 4);

  if (variant === "vertical") {
    return (
      <div
        style={{
          padding: "16px 24px",
          borderRadius: 14,
          backgroundColor: MHRMS_BRAND.colors.deepNavyDark, // Opaque plate per craft.md
          border: `1.5px solid ${MHRMS_BRAND.colors.borderAccent}`,
          boxShadow: "0 14px 36px rgba(0, 0, 0, 0.5)",
          maxWidth: 850,
          textAlign: "center",
          opacity: fade,
        }}
      >
        <span
          style={{
            fontFamily: MHRMS_FONTS.body,
            fontSize: 34,
            fontWeight: 600,
            lineHeight: 1.32,
            color: MHRMS_BRAND.colors.cleanWhite,
          }}
        >
          {renderHighlightedCaption(active.text, highlights)}
        </span>
      </div>
    );
  }

  return (
    <div
      style={{
        height: 62,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "0 80px",
        opacity: fade,
      }}
    >
      <div
        style={{
          padding: "8px 24px",
          borderRadius: 10,
          backgroundColor: MHRMS_BRAND.colors.deepNavyDark,
          border: `1px solid ${MHRMS_BRAND.colors.borderSubtle}`,
          maxWidth: 1520,
          textAlign: "center",
        }}
      >
        <span
          style={{
            fontFamily: MHRMS_FONTS.body,
            fontSize: 28,
            fontWeight: 500,
            letterSpacing: "-0.005em",
            color: MHRMS_BRAND.colors.cleanWhite,
          }}
        >
          {renderHighlightedCaption(active.text, highlights)}
        </span>
      </div>
    </div>
  );
};

/**
 * 9. Branded Recap & CTA End Card (craft.md: Every frame edge-to-edge designed; holds still >= 1.5s at end)
 */
export const BrandOutroCard: React.FC<{
  badge: string;
  headline: string;
  subtitle?: string;
  variant: "landscape" | "vertical";
  previewImage?: string;
}> = ({
  badge,
  headline,
  subtitle,
  variant,
  previewImage = variant === "vertical" ? "mhrms-v1/plates/mobile_dashboard_plate.png" : undefined,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p1 = spring({ frame, fps, config: MHRMS_BRAND.springs.criticallyDamped });
  const p2 = spring({ frame: Math.max(0, frame - 6), fps, config: MHRMS_BRAND.springs.criticallyDamped });
  const p3 = spring({ frame: Math.max(0, frame - 12), fps, config: MHRMS_BRAND.springs.criticallyDamped });

  const isVert = variant === "vertical";

  const recapItems = [
    "Administrator profile & live role card configured",
    "Regional currency, timezone & working days verified",
    "Workspace roles & core HR modules 100% provisioned",
    "Guided Product Tour available anytime from Help",
  ];

  return (
    <NavyAtmosphereBackground>
      <AbsoluteFill
        style={{
          padding: isVert ? "120px 68px 390px 68px" : "78px 112px 92px 112px",
          display: "flex",
          flexDirection: "column",
          alignItems: isVert ? "center" : "flex-start",
          justifyContent: "center",
          textAlign: isVert ? "center" : "left",
          gap: isVert ? 26 : 28,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 18,
            opacity: p1,
            transform: `translateY(${interpolate(p1, [0, 1], [12, 0])}px)`,
          }}
        >
          <Img src={staticFile("brand/white-logo.png")} style={{ height: isVert ? 58 : 54, width: "auto" }} />
          <span
            style={{
              fontSize: 14,
              fontWeight: 700,
              letterSpacing: "0.08em",
              padding: "6px 14px",
              borderRadius: 999,
              backgroundColor: "rgba(22, 163, 74, 0.2)",
              border: `1px solid ${MHRMS_BRAND.colors.successGreen}`,
              color: MHRMS_BRAND.colors.cleanWhite,
            }}
          >
            {badge}
          </span>
        </div>

        <div
          style={{
            fontFamily: MHRMS_FONTS.title,
            fontSize: isVert ? 58 : 66,
            fontWeight: 800,
            lineHeight: 1.1,
            letterSpacing: "-0.025em",
            color: MHRMS_BRAND.colors.cleanWhite,
            maxWidth: 1180,
            opacity: p2,
            transform: `translateY(${interpolate(p2, [0, 1], [16, 0])}px)`,
          }}
        >
          {headline}
        </div>

        {/* Vertical End Card includes verified mobile preview card + 2-pill summary so no empty void exists */}
        {isVert && previewImage ? (
          <div
            style={{
              width: 390,
              height: 520,
              borderRadius: 28,
              padding: 10,
              backgroundColor: MHRMS_BRAND.colors.deepNavySurface,
              border: `1.5px solid ${MHRMS_BRAND.colors.borderAccent}`,
              boxShadow: "0 24px 60px rgba(4, 9, 20, 0.6)",
              opacity: p2,
              transform: `translateY(${interpolate(p2, [0, 1], [20, 0])}px)`,
              overflow: "hidden",
            }}
          >
            <Img
              src={staticFile(previewImage)}
              style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "top center", borderRadius: 20 }}
            />
          </div>
        ) : (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 16,
              width: "100%",
              maxWidth: 1260,
              opacity: p2,
            }}
          >
            {recapItems.map((item) => (
              <div
                key={item}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  padding: "16px 20px",
                  borderRadius: 12,
                  backgroundColor: MHRMS_BRAND.colors.deepNavySurface,
                  border: `1px solid ${MHRMS_BRAND.colors.borderSubtle}`,
                }}
              >
                <span
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 99,
                    backgroundColor: MHRMS_BRAND.colors.successGreen,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  <svg width="12" height="9" viewBox="0 0 13 10" fill="none">
                    <path d="M1.5 5.2L4.8 8.5L11.5 1.5" stroke="#F8FAFC" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
                <span style={{ fontSize: 20, fontWeight: 500, color: MHRMS_BRAND.colors.cleanWhite }}>{item}</span>
              </div>
            ))}
          </div>
        )}

        {subtitle && (
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 12,
              padding: isVert ? "16px 32px" : "15px 28px",
              borderRadius: 10,
              backgroundColor: MHRMS_BRAND.colors.electricBlue,
              color: MHRMS_BRAND.colors.cleanWhite,
              fontFamily: MHRMS_FONTS.body,
              fontSize: isVert ? 25 : 22,
              fontWeight: 600,
              opacity: p3,
              transform: `translateY(${interpolate(p3, [0, 1], [12, 0])}px)`,
            }}
          >
            {subtitle}
          </div>
        )}
      </AbsoluteFill>
    </NavyAtmosphereBackground>
  );
};

/**
 * 10. Official YouTube Thumbnail Still (1280x720 — `thumbnails` skill: 3-5 word punchy headline, high contrast, bottom-right duration badge clear!)
 */
export const YoutubeThumbnailStill: React.FC = () => {
  return (
    <NavyAtmosphereBackground>
      <AbsoluteFill
        style={{
          padding: "54px 64px",
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 36,
        }}
      >
        <div style={{ width: 500, display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 22 }}>
          <Img src={staticFile("brand/white-logo.png")} style={{ height: 42, width: "auto" }} />
          <span
            style={{
              fontFamily: MHRMS_FONTS.body,
              fontSize: 15,
              fontWeight: 700,
              letterSpacing: "0.08em",
              padding: "6px 14px",
              borderRadius: 6,
              backgroundColor: MHRMS_BRAND.colors.electricBlue,
              color: MHRMS_BRAND.colors.cleanWhite,
            }}
          >
            TENANT SETUP GUIDE
          </span>
          <div
            style={{
              fontFamily: MHRMS_FONTS.title,
              fontSize: 64,
              fontWeight: 800,
              lineHeight: 1.06,
              letterSpacing: "-0.03em",
              color: MHRMS_BRAND.colors.cleanWhite,
            }}
          >
            HR Workspace Live in 4 Steps
          </div>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 10,
              padding: "10px 18px",
              borderRadius: 999,
              backgroundColor: "rgba(22, 163, 74, 0.22)",
              border: `1.5px solid ${MHRMS_BRAND.colors.successGreen}`,
              color: MHRMS_BRAND.colors.cleanWhite,
              fontSize: 18,
              fontWeight: 600,
            }}
          >
            100% Provisioned + App Tour
          </div>
        </div>

        {/* Money-Shot Verified UI Plate (shifted slightly above bottom-right so YouTube timestamp badge never covers text) */}
        <div
          style={{
            width: 630,
            height: 490,
            marginBottom: 28,
            borderRadius: 16,
            padding: 8,
            backgroundColor: MHRMS_BRAND.colors.deepNavySurface,
            border: `2px solid ${MHRMS_BRAND.colors.borderAccent}`,
            boxShadow: "0 28px 70px rgba(4, 9, 20, 0.7)",
            overflow: "hidden",
          }}
        >
          <Img
            src={staticFile("mhrms-v1/plates/ready_plate.png")}
            style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "center top", borderRadius: 10 }}
          />
        </div>
      </AbsoluteFill>
    </NavyAtmosphereBackground>
  );
};
