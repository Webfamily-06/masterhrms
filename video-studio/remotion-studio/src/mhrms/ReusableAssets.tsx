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
import {
  ClickEventPoint,
  CursorPoint,
  SentenceCaptionUnit,
  WordTimingUnit,
  WorkflowDiagramStep,
  YoutubeThumbnailProps,
  ZoomSpec,
} from "./types";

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
const DEFAULT_WORKFLOW_STEPS: WorkflowDiagramStep[] = [
  { num: "01", title: "Owner Sign-In", desc: "Verified workspace entry" },
  { num: "02", title: "Personal Profile", desc: "Role & live admin card" },
  { num: "03", title: "Company & Locale", desc: "Currency, time & schedule" },
  { num: "04", title: "Live Setup & Tour", desc: "100% provisioned & guided" },
];

export const OnboardingWorkflowDiagram: React.FC<{
  startFrame?: number;
  steps?: WorkflowDiagramStep[];
  words?: WordTimingUnit[];
  speechDurationMs?: number;
}> = ({ startFrame = 6, steps = DEFAULT_WORKFLOW_STEPS, words, speechDurationMs }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const timeMs = (frame / fps) * 1000;

  const totalSpeechMs = speechDurationMs && speechDurationMs > 500 ? speechDurationMs : ((durationInFrames - 20) / fps) * 1000;

  // Determine exact voiceover-synced activation ms for each stage card
  const triggerTimesMs = steps.map((s, idx) => {
    if (words && words.length > 0 && s.triggerWord) {
      const target = s.triggerWord.toLowerCase();
      const hit = words.find((w) => w.text.toLowerCase().replace(/[^a-z0-9]/g, "").includes(target.replace(/[^a-z0-9]/g, "")));
      if (hit) return Math.max(150, hit.startMs - 80);
    }
    return 250 + (idx / Math.max(1, steps.length)) * (totalSpeechMs * 0.82);
  });

  const lastTrigger = triggerTimesMs[triggerTimesMs.length - 1] || 2000;
  const beamProgress = words && words.length > 0
    ? interpolate(timeMs, [150, lastTrigger + 450], [6, 100], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })
    : interpolate(frame, [startFrame, startFrame + 28], [0, 100], {
        easing: EASE_OUT_EXPO,
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      });

  const cols = steps.length;

  return (
    <div style={{ position: "relative", width: "100%" }}>
      {/* Recurring Motif: Voice-Synced Electric Blue Signal Beam connecting all stages */}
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
            boxShadow: "0 0 12px rgba(37, 99, 235, 0.7)",
          }}
        />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: 14, paddingTop: 10 }}>
        {steps.map((s, idx) => {
          const trigMs = triggerTimesMs[idx];
          const isUnlocked = words && words.length > 0 ? timeMs >= trigMs : frame >= startFrame + idx * 5;
          const localFrames = words && words.length > 0
            ? Math.max(0, ((timeMs - trigMs) / 1000) * fps)
            : Math.max(0, frame - (startFrame + idx * 5));
          const p = isUnlocked
            ? spring({ frame: localFrames, fps, config: MHRMS_BRAND.springs.criticallyDamped })
            : 0;
          const isJustActivated = isUnlocked && localFrames < 22;

          // Character-by-character typing on stage title right as voice hits it
          const typedChars = isUnlocked
            ? Math.min(s.title.length, Math.max(1, Math.floor((localFrames / 10) * s.title.length)))
            : 0;
          const shownTitle = isUnlocked ? s.title.slice(0, typedChars) : s.title;

          return (
            <div
              key={s.num}
              style={{
                padding: cols >= 5 ? "15px 16px" : "18px 22px",
                borderRadius: 12,
                backgroundColor: isUnlocked ? MHRMS_BRAND.colors.deepNavySurface : "rgba(16, 27, 50, 0.45)",
                border: `1.5px solid ${
                  isJustActivated
                    ? MHRMS_BRAND.colors.electricBlueLight
                    : isUnlocked
                    ? MHRMS_BRAND.colors.borderAccent
                    : MHRMS_BRAND.colors.borderSubtle
                }`,
                boxShadow: isJustActivated ? "0 0 24px rgba(37, 99, 235, 0.34)" : "none",
                opacity: isUnlocked ? interpolate(p, [0, 1], [0.35, 1]) : 0.24,
                transform: `translateY(${isUnlocked ? interpolate(p, [0, 1], [10, 0]) : 8}px) scale(${
                  isJustActivated ? 1.02 : 1
                })`,
                display: "flex",
                flexDirection: "column",
                gap: 5,
              }}
            >
              <span
                style={{
                  alignSelf: "flex-start",
                  fontFamily: MHRMS_FONTS.body,
                  fontSize: 12,
                  fontWeight: 700,
                  letterSpacing: "0.08em",
                  padding: "3px 8px",
                  borderRadius: 5,
                  backgroundColor: isUnlocked ? MHRMS_BRAND.colors.electricBlue : "rgba(37, 99, 235, 0.16)",
                  color: MHRMS_BRAND.colors.cleanWhite,
                }}
              >
                STAGE {s.num}
              </span>
              <div
                style={{
                  fontFamily: MHRMS_FONTS.title,
                  fontSize: cols >= 5 ? 19 : 22,
                  fontWeight: 700,
                  color: MHRMS_BRAND.colors.cleanWhite,
                  marginTop: 2,
                  minHeight: 26,
                }}
              >
                {shownTitle}
                {isUnlocked && typedChars < s.title.length && (
                  <span style={{ color: MHRMS_BRAND.colors.electricBlueLight, fontWeight: 800 }}>|</span>
                )}
              </div>
              <div
                style={{
                  fontFamily: MHRMS_FONTS.body,
                  fontSize: cols >= 5 ? 14 : 16,
                  fontWeight: 400,
                  color: MHRMS_BRAND.colors.slate,
                  lineHeight: 1.32,
                  opacity: isUnlocked ? 1 : 0.55,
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
 * 3. Voiceover-Synced Kinetic Typing Intro Slate
 *    - Headline types character-by-character with live Electric Blue cursor caret
 *    - Live spoken words reveal 1-by-1 locked to exact `WordBoundary` audio timestamps
 *    - Bottom Stage Roadmap cards ignite 1-by-1 as each stage is spoken
 */
export const BrandIntroSlate: React.FC<{
  badge: string;
  title: string;
  subtitle: string;
  previewImage?: string;
  workflowSteps?: WorkflowDiagramStep[];
  words?: WordTimingUnit[];
  highlights?: string[];
  speechDurationMs?: number;
}> = ({
  badge,
  title,
  subtitle,
  previewImage = "mhrms-v1/plates/dashboard_plate.png",
  workflowSteps,
  words,
  highlights,
  speechDurationMs,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const timeMs = (frame / fps) * 1000;

  const enter = interpolate(frame, [0, 8], [0.35, 1], { easing: EASE_OUT_EXPO, extrapolateRight: "clamp" });
  const cardScale = interpolate(frame, [0, durationInFrames], [0.97, 1.04], { extrapolateRight: "clamp" });
  const cardDrift = interpolate(frame, [0, durationInFrames], [6, -12], { extrapolateRight: "clamp" });
  const plateBlur = interpolate(frame, [0, 14], [9, 0], { easing: EASE_OUT_EXPO, extrapolateRight: "clamp" });
  const exitOp = interpolate(frame, [durationInFrames - 7, durationInFrames], [1, 0], {
    easing: EASE_IN_EXPO,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Character-by-character kinetic typing of Main Title (completes briskly in ~30 frames = 1.0s)
  const titleCharCount = Math.min(title.length, Math.max(1, Math.floor((frame / 28) * title.length)));
  const typedTitle = title.slice(0, titleCharCount);
  const titleTypingDone = titleCharCount >= title.length;
  const caretVisible = Math.floor(frame / 6) % 2 === 0;

  // Voiceover-Synced One-by-One Word & Character Typing Stream!
  const hasWordTimings = Boolean(words && words.length > 0);
  const visibleWords: Array<{ text: string; isHighlight: boolean }> = [];
  if (hasWordTimings && words) {
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      if (timeMs < w.startMs) break;
      const dur = Math.max(60, w.endMs - w.startMs);
      const charProg = Math.min(1, Math.max(0.2, (timeMs - w.startMs) / dur));
      const chars = timeMs >= w.endMs ? w.text.length : Math.max(1, Math.ceil(w.text.length * charProg));
      const cleanW = w.text.replace(/[^a-zA-Z0-9-]/g, "").toLowerCase();
      const isHl = Boolean(
        highlights?.some((h) =>
          h
            .toLowerCase()
            .split(/\s+/)
            .some((tok) => tok.replace(/[^a-z0-9-]/g, "") === cleanW && cleanW.length >= 3)
        )
      );
      visibleWords.push({ text: w.text.slice(0, chars), isHighlight: isHl });
    }
  } else {
    const subChars = Math.min(subtitle.length, Math.max(0, Math.floor(((frame - 16) / 48) * subtitle.length)));
    if (subChars > 0) visibleWords.push({ text: subtitle.slice(0, subChars), isHighlight: false });
  }

  return (
    <NavyAtmosphereBackground>
      <AbsoluteFill
        style={{
          padding: "52px 96px 76px 96px",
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
          <Img src={staticFile("brand/white-logo.png")} style={{ height: 48, width: "auto" }} />
          <span
            style={{
              fontFamily: MHRMS_FONTS.body,
              fontSize: 14,
              fontWeight: 700,
              letterSpacing: "0.1em",
              padding: "7px 16px",
              borderRadius: 999,
              backgroundColor: "rgba(37, 99, 235, 0.18)",
              border: `1.5px solid ${MHRMS_BRAND.colors.electricBlue}`,
              color: MHRMS_BRAND.colors.cleanWhite,
            }}
          >
            {badge}
          </span>
        </div>

        {/* Center Split: Left Audio-Synced Typing Stream + Right Rack-Focus 2.5D UI Plate */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 44 }}>
          <div style={{ flex: "0 0 880px", display: "flex", flexDirection: "column", gap: 20 }}>
            <div
              style={{
                fontFamily: MHRMS_FONTS.title,
                fontSize: 68,
                fontWeight: 800,
                lineHeight: 1.08,
                letterSpacing: "-0.025em",
                color: MHRMS_BRAND.colors.cleanWhite,
                minHeight: 148,
              }}
            >
              {typedTitle}
              {!titleTypingDone && (
                <span
                  style={{
                    display: "inline-block",
                    marginLeft: 4,
                    color: MHRMS_BRAND.colors.electricBlueLight,
                    opacity: caretVisible ? 1 : 0.25,
                  }}
                >
                  |
                </span>
              )}
            </div>

            {/* Voice-Synced Live Typing Terminal Box */}
            <div
              style={{
                padding: "18px 22px",
                borderRadius: 12,
                backgroundColor: "rgba(10, 18, 34, 0.78)",
                borderLeft: `4px solid ${MHRMS_BRAND.colors.electricBlue}`,
                borderTop: `1px solid ${MHRMS_BRAND.colors.borderSubtle}`,
                borderRight: `1px solid ${MHRMS_BRAND.colors.borderSubtle}`,
                borderBottom: `1px solid ${MHRMS_BRAND.colors.borderSubtle}`,
                minHeight: 108,
                maxWidth: 840,
                display: "flex",
                alignItems: "center",
              }}
            >
              <div
                style={{
                  fontFamily: MHRMS_FONTS.body,
                  fontSize: 24,
                  fontWeight: 500,
                  lineHeight: 1.48,
                  color: MHRMS_BRAND.colors.cleanWhite,
                }}
              >
                {visibleWords.map((w, i) => (
                  <React.Fragment key={i}>
                    <span
                      style={{
                        color: w.isHighlight ? MHRMS_BRAND.colors.electricBlueLight : MHRMS_BRAND.colors.cleanWhite,
                        fontWeight: w.isHighlight ? 700 : 500,
                      }}
                    >
                      {w.text}
                    </span>
                    {i < visibleWords.length - 1 ? " " : ""}
                  </React.Fragment>
                ))}
                {titleTypingDone && (
                  <span
                    style={{
                      display: "inline-block",
                      width: 3,
                      height: 24,
                      marginLeft: 5,
                      verticalAlign: "text-bottom",
                      backgroundColor: MHRMS_BRAND.colors.electricBlueLight,
                      opacity: caretVisible ? 1 : 0.15,
                    }}
                  />
                )}
              </div>
            </div>
          </div>

          {/* Right Restrained 2.5D Preview Card with Opening Blur-to-Focus Pull + Dynamic Push */}
          <div
            style={{
              width: 740,
              height: 418,
              borderRadius: 14,
              padding: 8,
              backgroundColor: "rgba(29, 46, 82, 0.78)",
              border: `1.5px solid ${MHRMS_BRAND.colors.borderAccent}`,
              boxShadow: "0 28px 70px rgba(4, 9, 20, 0.68)",
              transform: `perspective(1600px) rotateY(-8deg) translateY(${cardDrift.toFixed(2)}px) scale(${cardScale.toFixed(3)})`,
              filter: plateBlur > 0.15 ? `blur(${plateBlur.toFixed(2)}px)` : "none",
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

        {/* Bottom Voiceover-Synced Sequential Stage Cards */}
        <OnboardingWorkflowDiagram
          startFrame={6}
          steps={workflowSteps}
          words={words}
          speechDurationMs={speechDurationMs}
        />
      </AbsoluteFill>
    </NavyAtmosphereBackground>
  );
};

/**
 * 3b. Fast-Cut Animated Stage Kinetic Reveal Overlay ("STAGE 01 : CREATE A BRANCH" before live UI action!)
 */
export const StageKineticBanner: React.FC<{
  stepBadge: string;
  stageTitle: string;
  holdFrames?: number;
  variant?: "landscape" | "vertical";
}> = ({ stepBadge, stageTitle, holdFrames = 34, variant = "landscape" }) => {
  const frame = useCurrentFrame();
  if (frame >= holdFrames) return null;

  const enter = interpolate(frame, [0, 6], [0, 1], { easing: EASE_OUT_EXPO, extrapolateRight: "clamp" });
  const exit = interpolate(frame, [holdFrames - 7, holdFrames], [1, 0], {
    easing: EASE_IN_EXPO,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const op = enter * exit;
  const slideX = interpolate(frame, [0, 8], [-28, 0], { easing: EASE_OUT_EXPO, extrapolateRight: "clamp" });
  const exitScale = interpolate(frame, [holdFrames - 7, holdFrames], [1, 1.04], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Rapid kinetic typing of the stage command title across frames 2..20
  const typedCount = Math.min(stageTitle.length, Math.max(1, Math.floor(((frame - 1) / 18) * stageTitle.length)));
  const shown = stageTitle.slice(0, typedCount);
  const scanProgress = interpolate(frame, [2, holdFrames - 6], [0, 100], {
    easing: EASE_OUT_EXPO,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const isVert = variant === "vertical";

  return (
    <AbsoluteFill
      style={{
        backgroundColor: "rgba(9, 15, 29, 0.72)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        opacity: op,
        zIndex: 35,
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          padding: isVert ? "24px 32px" : "28px 48px",
          borderRadius: 16,
          backgroundColor: MHRMS_BRAND.colors.deepNavyDark,
          border: `1.5px solid ${MHRMS_BRAND.colors.electricBlue}`,
          boxShadow: "0 28px 80px rgba(0, 0, 0, 0.72), 0 0 40px rgba(37, 99, 235, 0.28)",
          transform: `translateX(${slideX.toFixed(1)}px) scale(${exitScale.toFixed(3)})`,
          maxWidth: isVert ? 420 : 980,
          width: isVert ? "88%" : "auto",
          minWidth: isVert ? 320 : 620,
          position: "relative",
          overflow: "hidden",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 10 }}>
          <span
            style={{
              width: 10,
              height: 10,
              borderRadius: 99,
              backgroundColor: MHRMS_BRAND.colors.electricBlueLight,
              boxShadow: "0 0 10px #60A5FA",
            }}
          />
          <span
            style={{
              fontFamily: MHRMS_FONTS.body,
              fontSize: isVert ? 13 : 15,
              fontWeight: 800,
              letterSpacing: "0.14em",
              textTransform: "uppercase",
              color: MHRMS_BRAND.colors.electricBlueLight,
            }}
          >
            {stepBadge}
          </span>
        </div>

        <div
          style={{
            fontFamily: MHRMS_FONTS.title,
            fontSize: isVert ? 28 : 44,
            fontWeight: 800,
            letterSpacing: "-0.02em",
            lineHeight: 1.15,
            color: MHRMS_BRAND.colors.cleanWhite,
          }}
        >
          {shown}
          <span
            style={{
              color: MHRMS_BRAND.colors.electricBlueLight,
              marginLeft: 3,
              opacity: typedCount < stageTitle.length || frame % 6 < 3 ? 1 : 0.2,
            }}
          >
            _
          </span>
        </div>

        {/* High-velocity Electric Blue laser progress bar */}
        <div
          style={{
            marginTop: 18,
            height: 3,
            width: "100%",
            borderRadius: 99,
            backgroundColor: "rgba(203, 213, 225, 0.14)",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              width: `${scanProgress}%`,
              height: "100%",
              background: `linear-gradient(90deg, ${MHRMS_BRAND.colors.electricBlue} 0%, #60A5FA 100%)`,
            }}
          />
        </div>
      </div>
    </AbsoluteFill>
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
 * Fast-Cut SmartFocus Camera Transform + Dynamic Punch-In Zoom (up to 1.30x with crisp 11-frame outExpo push!)
 */
export function computeSmartFocusTransform(
  frame: number,
  durationInFrames: number,
  zooms: ZoomSpec[],
  viewportW: number,
  viewportH: number
): { scale: number; tx: number; ty: number } {
  const ambientPush = interpolate(frame, [0, durationInFrames], [1.0, 1.022], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  if (!zooms || zooms.length === 0) return { scale: ambientPush, tx: 0, ty: 0 };

  const rampIn = 11; // Fast-cut 0.36s outExpo punch-in zoom!
  const rampOut = 10; // Snappy 0.33s pull-back
  let activeScale = ambientPush;
  let focusNx = 0.5;
  let focusNy = 0.5;

  for (const z of zooms) {
    if (frame >= z.startF - rampIn && frame <= z.endF + rampOut) {
      let w = 0;
      if (frame < z.startF) {
        w = EASE_OUT_EXPO((frame - (z.startF - rampIn)) / rampIn);
      } else if (frame <= z.endF) {
        w = 1;
      } else {
        w = 1 - EASE_IN_OUT((frame - z.endF) / rampOut);
      }
      const s = ambientPush + (Math.min(1.30, z.scale) - ambientPush) * w;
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
  const rawTx = (0.5 - focusNx) * viewportW * (activeScale - 1) * 1.38;
  const rawTy = (0.5 - focusNy) * viewportH * (activeScale - 1) * 1.38;

  return {
    scale: activeScale,
    tx: Math.max(-maxTx, Math.min(maxTx, rawTx)),
    ty: Math.max(-maxTy, Math.min(maxTy, rawTy)),
  };
}

/**
 * Optical Rack-Focus (Blur-to-Focus) Engine:
 *  1. Pulls crisp focus (`blur 11px -> 0px`) as the Stage Kinetic Banner retracts into live UI.
 *  2. On EVERY real click (`clicks` telemetry), fires an optical Blur-to-Focus snap (`5.2px -> 0px`)
 *     + focal vignette coordinates `(nx, ny)` so every click feels like a precision cinema lens locking target!
 */
export function computeRackFocusState(
  frame: number,
  clicks: ClickEventPoint[] = [],
  hasStageBanner = false,
  stageBannerFrames = 34
): { blurPx: number; vignetteAlpha: number; focusNx: number; focusNy: number } {
  let blurPx = 0;
  let vignetteAlpha = 0;
  let focusNx = 0.5;
  let focusNy = 0.5;

  if (hasStageBanner && frame < stageBannerFrames + 6) {
    const stageBlur = interpolate(
      frame,
      [0, stageBannerFrames - 8, stageBannerFrames + 5],
      [11, 8.5, 0],
      { easing: EASE_OUT_EXPO, extrapolateLeft: "clamp", extrapolateRight: "clamp" }
    );
    blurPx = Math.max(blurPx, stageBlur);
  }

  for (const c of clicks) {
    const dt = frame - c.f;
    // Blur ramps in 3 frames before click impact and snaps into razor-sharp 0px focus over 9 frames after click!
    if (dt >= -3 && dt <= 10) {
      let clickBlur = 0;
      if (dt < 0) {
        clickBlur = interpolate(dt, [-3, 0], [0, 5.2], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
      } else {
        clickBlur = interpolate(dt, [0, 10], [5.2, 0], {
          easing: EASE_OUT_EXPO,
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        });
      }
      const vig = dt < 0
        ? interpolate(dt, [-3, 0], [0, 0.34], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })
        : interpolate(dt, [0, 14], [0.34, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

      if (clickBlur >= blurPx) {
        blurPx = clickBlur;
      }
      if (vig >= vignetteAlpha) {
        vignetteAlpha = vig;
        focusNx = c.nx;
        focusNy = c.ny;
      }
    }
  }

  return { blurPx, vignetteAlpha, focusNx, focusNy };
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
        if (dt < 0 || dt > 18) return null;
        const p = EASE_OUT_EXPO(dt / 18);
        const r = interpolate(p, [0, 1], [12, 64]);
        const ring2 = interpolate(p, [0, 1], [24, 96]);
        const alpha = interpolate(dt, [0, 3, 18], [0.95, 0.78, 0], { extrapolateRight: "clamp" });
        const cx = c.nx * width;
        const cy = c.ny * height;
        return (
          <React.Fragment key={`${c.f}-${idx}`}>
            {/* Outer Precision Focus Lock Ring */}
            <div
              style={{
                position: "absolute",
                left: cx - ring2 / 2,
                top: cy - ring2 / 2,
                width: ring2,
                height: ring2,
                borderRadius: "50%",
                border: `1.5px solid rgba(96, 165, 250, ${(alpha * 0.65).toFixed(3)})`,
                opacity: alpha,
              }}
            />
            {/* Primary Electric Blue Click Shockwave */}
            <div
              style={{
                position: "absolute",
                left: cx - r / 2,
                top: cy - r / 2,
                width: r,
                height: r,
                borderRadius: "50%",
                border: `2.5px solid ${MHRMS_BRAND.colors.electricBlue}`,
                backgroundColor: `rgba(37, 99, 235, ${(alpha * 0.22).toFixed(3)})`,
                boxShadow: "0 0 18px rgba(37, 99, 235, 0.45)",
                opacity: alpha,
              }}
            />
          </React.Fragment>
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
 * 8. Opaque High-Contrast Sentence-Case Caption Plate — 9:16 Vertical Social Reels Only
 * (16:9 Landscape Tutorials use clean UI + external .srt/.vtt sidecars with zero burned-in bottom bar)
 */
export const SentenceCaptionBar: React.FC<{
  captions: SentenceCaptionUnit[];
  highlights?: string[];
  variant?: "vertical";
}> = ({ captions, highlights }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const timeMs = (frame / fps) * 1000;

  const active = captions.find((c) => timeMs >= c.startMs && timeMs <= c.endMs);
  if (!active) return null;

  const ageF = Math.max(0, ((timeMs - active.startMs) / 1000) * fps);
  const fade = Math.min(1, ageF / 4);

  return (
    <div
      style={{
        padding: "16px 24px",
        borderRadius: 14,
        backgroundColor: MHRMS_BRAND.colors.deepNavyDark,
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
};

/**
 * 9. Branded Recap & CTA End Card (craft.md: Every frame edge-to-edge designed; holds still >= 1.5s at end)
 */
const DEFAULT_RECAP_ITEMS = [
  "Administrator profile & live role card configured",
  "Regional currency, timezone & working days verified",
  "Workspace roles & core HR modules 100% provisioned",
  "Guided Product Tour available anytime from Help",
];

export const BrandOutroCard: React.FC<{
  badge: string;
  headline: string;
  subtitle?: string;
  variant: "landscape" | "vertical";
  previewImage?: string;
  recapItems?: string[];
}> = ({
  badge,
  headline,
  subtitle,
  variant,
  previewImage = variant === "vertical" ? "mhrms-v1/plates/mobile_dashboard_plate.png" : undefined,
  recapItems = DEFAULT_RECAP_ITEMS,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p1 = spring({ frame, fps, config: MHRMS_BRAND.springs.criticallyDamped });
  const p2 = spring({ frame: Math.max(0, frame - 6), fps, config: MHRMS_BRAND.springs.criticallyDamped });
  const p3 = spring({ frame: Math.max(0, frame - 12), fps, config: MHRMS_BRAND.springs.criticallyDamped });

  const isVert = variant === "vertical";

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
export const YoutubeThumbnailStill: React.FC<YoutubeThumbnailProps> = ({
  tag = "TENANT SETUP GUIDE",
  headline = "HR Workspace Live in 4 Steps",
  badge = "100% Provisioned + App Tour",
  plateImage = "mhrms-v1/plates/ready_plate.png",
}) => {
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
            {tag}
          </span>
          <div
            style={{
              fontFamily: MHRMS_FONTS.title,
              fontSize: 62,
              fontWeight: 800,
              lineHeight: 1.06,
              letterSpacing: "-0.03em",
              color: MHRMS_BRAND.colors.cleanWhite,
            }}
          >
            {headline}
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
            {badge}
          </div>
        </div>

        {/* Money-Shot Verified UI Plate */}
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
            src={staticFile(plateImage)}
            style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "center top", borderRadius: 10 }}
          />
        </div>
      </AbsoluteFill>
    </NavyAtmosphereBackground>
  );
};
