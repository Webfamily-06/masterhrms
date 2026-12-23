import React, { useMemo } from "react";
import {
  OffthreadVideo,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { THEME } from "../theme";
import { TelemetryEvent } from "../types";

interface CameraKeyframe {
  t: number;
  nx: number;
  ny: number;
  zoom: number;
  spotlight: boolean;
}

/**
 * Spring-Physics Auto-Focus Camera + Synthetic Smooth Cursor + Click Ripples.
 *
 * - Landscape (16:9): Renders the 2K raw-blurred capture inside a sleek floating macOS
 *   studio window bezel and smoothly spring-zooms (1.0x -> 1.55x) onto active buttons,
 *   forms, and modals from Playwright's 60Hz `.events.json`.
 * - Vertical (9:16 Reels/Shorts): Uses a dynamic Action-Tracking Smart Camera that
 *   magnifies (1.85x - 2.35x) and pans smoothly to keep the active UI element centered
 *   and crystal-clear on mobile phones (zero squished unreadable desktop!).
 */
export const AutoFocusCamera: React.FC<{
  rawVideoFile: string;
  events: TelemetryEvent[];
  mode: "landscape" | "vertical";
  /** Playback speed factor mapping composition time -> source video time */
  playbackRate?: number;
  /** Source offset in seconds */
  srcStartSec?: number;
  /** Window dimensions inside parent container */
  stageWidth: number;
  stageHeight: number;
}> = ({
  rawVideoFile,
  events,
  mode,
  playbackRate = 1,
  srcStartSec = 0,
  stageWidth,
  stageHeight,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const compTimeSec = frame / fps;
  const srcTimeSec = srcStartSec + compTimeSec * playbackRate;

  // Build ordered camera keyframes from zoom, click, navigate & beat events
  const keyframes = useMemo<CameraKeyframe[]>(() => {
    const baseZoom = mode === "vertical" ? 1.95 : 1.04;
    const list: CameraKeyframe[] = [
      { t: 0, nx: 0.5, ny: 0.45, zoom: baseZoom, spotlight: false },
    ];

    for (const ev of events) {
      if (ev.type === "zoom" || ev.type === "click") {
        const rawZoom = ev.zoom ?? 1.42;
        const z =
          mode === "vertical"
            ? Math.min(2.45, Math.max(1.85, rawZoom * 1.48))
            : Math.min(1.62, Math.max(1.0, rawZoom));
        const nx = ev.nx ?? 0.5;
        const ny = ev.ny ?? 0.48;
        const prev = list[list.length - 1];
        // Avoid redundant micro-keyframes closer than 0.45s
        if (ev.t - prev.t > 0.45 || Math.abs(nx - prev.nx) > 0.08 || Math.abs(ny - prev.ny) > 0.08) {
          list.push({
            t: Math.max(0, ev.t - 0.35), // anticipate focus slightly before click!
            nx,
            ny,
            zoom: z,
            spotlight: Boolean(ev.spotlight),
          });
        }
      } else if (ev.type === "navigate") {
        list.push({
          t: ev.t,
          nx: 0.5,
          ny: 0.44,
          zoom: mode === "vertical" ? 1.88 : 1.03,
          spotlight: false,
        });
      }
    }

    return list.sort((a, b) => a.t - b.t);
  }, [events, mode]);

  // Smooth spring-interpolated camera state between active keyframes
  let activeIdx = 0;
  for (let i = 0; i < keyframes.length; i++) {
    if (keyframes[i].t <= srcTimeSec) activeIdx = i;
    else break;
  }

  const prevKf = keyframes[Math.max(0, activeIdx - 1)];
  const curKf = keyframes[activeIdx];
  const framesSinceKf = Math.max(0, (srcTimeSec - curKf.t) * (fps / playbackRate));
  const moveProgress = spring({
    frame: framesSinceKf,
    fps,
    config: THEME.springs.camera,
    durationInFrames: Math.round(fps * 0.72),
  });

  const nx = interpolate(moveProgress, [0, 1], [prevKf.nx, curKf.nx], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const ny = interpolate(moveProgress, [0, 1], [prevKf.ny, curKf.ny], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const zoom = interpolate(moveProgress, [0, 1], [prevKf.zoom, curKf.zoom], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const spotlightAmt = interpolate(
    moveProgress,
    [0, 1],
    [prevKf.spotlight ? 1 : 0, curKf.spotlight ? 1 : 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );

  // Subtle idle breathing (remotion-motion-graphics Rule #7)
  const breatheScale = 1 + Math.sin(compTimeSec * 1.1) * 0.004;
  const effectiveZoom = zoom * breatheScale;

  // Compute source 16:9 display box inside the stage container
  const videoAspect = 16 / 9;
  const baseW =
    mode === "vertical"
      ? stageHeight * videoAspect * 0.86
      : stageWidth;
  const baseH = baseW / videoAspect;

  // Clamp pan so no black edges ever appear inside the rounded frame
  const scaledW = baseW * effectiveZoom;
  const scaledH = baseH * effectiveZoom;
  const maxPanX = Math.max(0, (scaledW - stageWidth) / 2);
  const maxPanY = Math.max(0, (scaledH - stageHeight) / 2);

  const rawTx = (0.5 - nx) * scaledW;
  const rawTy = (0.5 - ny) * scaledH;
  const tx = Math.max(-maxPanX, Math.min(maxPanX, rawTx));
  const ty = Math.max(-maxPanY, Math.min(maxPanY, rawTy));

  // Interpolate synthetic cursor position from move/click events
  const moveEvents = useMemo(
    () => events.filter((e) => (e.type === "move" || e.type === "click") && e.nx !== undefined && e.ny !== undefined),
    [events]
  );

  let cursorNx = 0.5;
  let cursorNy = 0.5;
  if (moveEvents.length > 0) {
    let mIdx = 0;
    for (let i = 0; i < moveEvents.length; i++) {
      if (moveEvents[i].t <= srcTimeSec) mIdx = i;
      else break;
    }
    const m0 = moveEvents[mIdx];
    const m1 = moveEvents[Math.min(moveEvents.length - 1, mIdx + 1)];
    if (m1.t > m0.t) {
      const ratio = Math.max(0, Math.min(1, (srcTimeSec - m0.t) / (m1.t - m0.t)));
      // Smooth cubic ease
      const ease = ratio < 0.5 ? 4 * ratio * ratio * ratio : 1 - Math.pow(-2 * ratio + 2, 3) / 2;
      cursorNx = (m0.nx ?? 0.5) + ((m1.nx ?? 0.5) - (m0.nx ?? 0.5)) * ease;
      cursorNy = (m0.ny ?? 0.5) + ((m1.ny ?? 0.5) - (m0.ny ?? 0.5)) * ease;
    } else {
      cursorNx = m0.nx ?? 0.5;
      cursorNy = m0.ny ?? 0.5;
    }
  }

  // Active click ripples within last 0.48s
  const activeRipples = events.filter(
    (e) => e.type === "click" && srcTimeSec >= e.t && srcTimeSec <= e.t + 0.48
  );

  const outerRadius = mode === "vertical" ? 30 : 22;
  const bezelPad = mode === "vertical" ? 10 : 12;
  const innerRadius = Math.max(outerRadius - bezelPad, 8);

  // Subtle entrance spring
  const enter = spring({
    frame,
    fps,
    config: THEME.springs.gentle,
    durationInFrames: Math.round(fps * 0.65),
  });
  const enterY = interpolate(enter, [0, 1], [28, 0], { extrapolateRight: "clamp" });
  const enterScale = interpolate(enter, [0, 1], [0.96, 1], { extrapolateRight: "clamp" });

  return (
    <div
      style={{
        width: stageWidth + bezelPad * 2,
        height: stageHeight + bezelPad * 2 + (mode === "landscape" ? 34 : 0),
        borderRadius: outerRadius,
        padding: bezelPad,
        background:
          "linear-gradient(155deg, rgba(255,255,255,0.13) 0%, rgba(255,255,255,0.04) 48%, rgba(134,79,254,0.14) 100%)",
        border: `1px solid ${THEME.colors.borderSubtle}`,
        boxShadow:
          "0 32px 90px rgba(0, 0, 0, 0.62), 0 0 0 1px rgba(134, 79, 254, 0.16), inset 0 1px 0 rgba(255,255,255,0.16)",
        transform: `translateY(${enterY}px) scale(${enterScale})`,
        opacity: enter,
        display: "flex",
        flexDirection: "column",
      }}
    >
      {/* Sleek macOS-style SaaS Window Chrome for Landscape */}
      {mode === "landscape" && (
        <div
          style={{
            height: 34,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "0 12px 8px 12px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ width: 11, height: 11, borderRadius: 99, background: "#ff5f57" }} />
            <span style={{ width: 11, height: 11, borderRadius: 99, background: "#febc2e" }} />
            <span style={{ width: 11, height: 11, borderRadius: 99, background: "#28c840" }} />
          </div>
          <div
            style={{
              padding: "3px 16px",
              borderRadius: 99,
              background: "rgba(255,255,255,0.06)",
              border: "1px solid rgba(255,255,255,0.08)",
              color: THEME.colors.textMuted,
              fontSize: 12,
              fontWeight: 600,
              letterSpacing: "0.02em",
            }}
          >
            app.masterhrms.com
          </div>
          <div style={{ width: 52 }} />
        </div>
      )}

      {/* Clipped Viewport Frame */}
      <div
        style={{
          width: stageWidth,
          height: stageHeight,
          borderRadius: innerRadius,
          overflow: "hidden",
          position: "relative",
          backgroundColor: "#ffffff",
        }}
      >
        {/* Auto-Focus Transformed World Layer */}
        <div
          style={{
            position: "absolute",
            left: (stageWidth - baseW) / 2,
            top: (stageHeight - baseH) / 2,
            width: baseW,
            height: baseH,
            transform: `translate3d(${tx}px, ${ty}px, 0) scale(${effectiveZoom})`,
            transformOrigin: "center center",
          }}
        >
          <OffthreadVideo
            src={staticFile(rawVideoFile)}
            startFrom={Math.round(srcStartSec * fps)}
            playbackRate={playbackRate}
            muted
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              display: "block",
            }}
          />

          {/* Subtle Radial Spotlight Matte during Focus Zooms */}
          {spotlightAmt > 0.02 && (
            <div
              style={{
                position: "absolute",
                inset: 0,
                pointerEvents: "none",
                opacity: spotlightAmt * 0.55,
                background: `radial-gradient(circle at ${nx * 100}% ${ny * 100}%, rgba(0,0,0,0) 14%, rgba(7,11,16,0.48) 54%)`,
              }}
            />
          )}

          {/* Branded Tactile Click Ripples */}
          {activeRipples.map((r, idx) => {
            const p = (srcTimeSec - r.t) / 0.48;
            const ringScale = interpolate(p, [0, 1], [0.25, 2.3], { extrapolateRight: "clamp" });
            const ringOpacity = interpolate(p, [0, 0.2, 1], [0.95, 0.75, 0], {
              extrapolateRight: "clamp",
            });
            return (
              <div
                key={`${r.t}-${idx}`}
                style={{
                  position: "absolute",
                  left: `${(r.nx ?? 0.5) * 100}%`,
                  top: `${(r.ny ?? 0.5) * 100}%`,
                  width: 34,
                  height: 34,
                  marginLeft: -17,
                  marginTop: -17,
                  borderRadius: 999,
                  border: `3px solid ${THEME.colors.primary}`,
                  boxShadow: `0 0 18px ${THEME.colors.accentCyan}`,
                  transform: `scale(${ringScale})`,
                  opacity: ringOpacity,
                  pointerEvents: "none",
                }}
              />
            );
          })}

          {/* Crisp Synthetic Eased Vector Cursor */}
          <div
            style={{
              position: "absolute",
              left: `${cursorNx * 100}%`,
              top: `${cursorNy * 100}%`,
              transform: "translate(-3px, -3px)",
              pointerEvents: "none",
              filter: "drop-shadow(0 4px 8px rgba(0,0,0,0.42))",
            }}
          >
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
              <path
                d="M4 3L19.5 11.2L12.6 13.1L9.8 19.8L4 3Z"
                fill="#ffffff"
                stroke="#0f172a"
                strokeWidth="1.9"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
};
