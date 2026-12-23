import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { THEME } from "../theme";

/**
 * Linear / Apple Mask-Clipped Kinetic Word Reveal (words slide cleanly from an invisible baseline).
 */
export const KineticHeadline: React.FC<{
  lines: Array<{ text: string; accent?: boolean }>;
  fontSize: number;
  delay?: number;
  align?: "left" | "center";
}> = ({ lines, fontSize, delay = 0, align = "center" }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: align === "center" ? "center" : "flex-start",
        gap: Math.round(fontSize * 0.08),
      }}
    >
      {lines.map((line, li) => {
        const p = spring({
          frame: Math.max(0, frame - delay - li * 7),
          fps,
          config: THEME.springs.snappy,
        });
        const ty = interpolate(p, [0, 1], [fontSize * 1.15, 0], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        });
        return (
          <div key={li} style={{ overflow: "hidden", paddingBottom: 4 }}>
            <div
              style={{
                fontFamily: THEME.fonts.display,
                fontSize,
                fontWeight: 800,
                lineHeight: 1.04,
                letterSpacing: "-0.035em",
                textAlign: align,
                color: line.accent ? THEME.colors.accentCyan : THEME.colors.textPrimary,
                textShadow: line.accent
                  ? `0 0 42px rgba(35, 238, 214, 0.35)`
                  : "0 8px 30px rgba(0, 0, 0, 0.48)",
                transform: `translateY(${ty}px)`,
                opacity: interpolate(p, [0, 0.25, 1], [0, 1, 1], {
                  extrapolateLeft: "clamp",
                  extrapolateRight: "clamp",
                }),
              }}
            >
              {line.text}
            </div>
          </div>
        );
      })}
    </div>
  );
};

/**
 * Floating Glassmorphic Feature Tag (staggered spring rise + scale).
 */
export const FeatureCalloutChip: React.FC<{
  stepTag: string;
  label: string;
  delay?: number;
  size?: "md" | "lg";
}> = ({ stepTag, label, delay = 4, size = "md" }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = spring({
    frame: Math.max(0, frame - delay),
    fps,
    config: THEME.springs.snappy,
  });

  const isLg = size === "lg";
  return (
    <div
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: isLg ? 14 : 12,
        padding: isLg ? "10px 24px 10px 12px" : "8px 20px 8px 10px",
        borderRadius: 999,
        background: "rgba(15, 18, 25, 0.86)",
        border: "1px solid rgba(255, 255, 255, 0.14)",
        boxShadow: "0 16px 40px rgba(0, 0, 0, 0.45)",
        opacity: p,
        transform: `translateY(${interpolate(p, [0, 1], [18, 0])}px) scale(${interpolate(p, [0, 1], [0.92, 1])})`,
      }}
    >
      <span
        style={{
          padding: isLg ? "5px 14px" : "4px 12px",
          borderRadius: 999,
          background: `linear-gradient(135deg, ${THEME.colors.primary} 0%, ${THEME.colors.primaryDeep} 100%)`,
          color: "#ffffff",
          fontSize: isLg ? 18 : 14,
          fontWeight: 800,
          letterSpacing: "0.05em",
        }}
      >
        {stepTag}
      </span>
      <span
        style={{
          color: THEME.colors.textPrimary,
          fontFamily: THEME.fonts.display,
          fontSize: isLg ? 24 : 18,
          fontWeight: 700,
          letterSpacing: "-0.015em",
        }}
      >
        {label}
      </span>
    </div>
  );
};

/**
 * Animated Tabular-Nums Provisioning Counter (0% -> 100%) for the Payoff Beat!
 */
export const ProvisionCounterBadge: React.FC<{
  targetPct: number;
  startFrame?: number;
  durationFrames?: number;
  done?: boolean;
}> = ({ targetPct, startFrame = 0, durationFrames = 75, done = false }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const localF = Math.max(0, frame - startFrame);
  const progress = interpolate(localF, [0, durationFrames], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  // Ease-out cubic for silky counter landing
  const eased = 1 - Math.pow(1 - progress, 3);
  const val = Math.round(eased * targetPct);

  const pop = spring({
    frame: done ? Math.max(0, frame - startFrame - durationFrames) : 0,
    fps,
    config: THEME.springs.pop,
  });

  return (
    <div
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 16,
        padding: "14px 28px",
        borderRadius: 22,
        background: done ? "rgba(16, 185, 129, 0.16)" : "rgba(15, 18, 25, 0.92)",
        border: done
          ? "1.5px solid rgba(52, 211, 153, 0.65)"
          : "1px solid rgba(134, 79, 254, 0.45)",
        boxShadow: done
          ? "0 18px 52px rgba(16, 185, 129, 0.32)"
          : "0 18px 52px rgba(134, 79, 254, 0.28)",
        transform: `scale(${done ? interpolate(pop, [0, 1], [0.94, 1.04]) : 1})`,
      }}
    >
      <span
        style={{
          fontFamily: THEME.fonts.display,
          fontSize: 44,
          fontWeight: 800,
          fontVariantNumeric: "tabular-nums",
          color: done ? THEME.colors.success : THEME.colors.accentCyan,
          letterSpacing: "-0.03em",
        }}
      >
        {val}%
      </span>
      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <span
          style={{
            color: THEME.colors.textPrimary,
            fontSize: 18,
            fontWeight: 700,
          }}
        >
          {done ? "Workspace Live!" : "Provisioning Live"}
        </span>
        <span
          style={{
            color: THEME.colors.textMuted,
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          {done ? "6/6 Server Tasks Verified" : "RBAC · Modules · HQ Branch"}
        </span>
      </div>
    </div>
  );
};
