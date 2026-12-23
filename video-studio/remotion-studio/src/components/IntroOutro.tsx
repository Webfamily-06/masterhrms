import React from "react";
import {
  AbsoluteFill,
  Img,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { THEME } from "../theme";
import { StudioCanvas } from "./StudioCanvas";

export const IntroScene: React.FC<{
  seriesBadge: string;
  title: string;
  subtitle: string;
  variant: "landscape" | "vertical";
}> = ({ seriesBadge, title, subtitle, variant }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const isVertical = variant === "vertical";

  // Staggered multi-property spring entrances (opacity + translateY + scale)
  const logoSpring = spring({ frame, fps, config: THEME.springs.snappy });
  const badgeSpring = spring({ frame: Math.max(0, frame - 6), fps, config: THEME.springs.snappy });
  const titleSpring = spring({ frame: Math.max(0, frame - 12), fps, config: THEME.springs.snappy });
  const subSpring = spring({ frame: Math.max(0, frame - 18), fps, config: THEME.springs.gentle });

  // Fast exit in final 12 frames
  const exitFrames = 12;
  const exitP = interpolate(
    frame,
    [durationInFrames - exitFrames, durationInFrames],
    [0, 1],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );
  const exitOpacity = 1 - exitP;
  const exitScale = interpolate(exitP, [0, 1], [1, 1.04], { extrapolateRight: "clamp" });

  return (
    <StudioCanvas variant={variant}>
      <AbsoluteFill
        style={{
          alignItems: "center",
          justifyContent: "center",
          padding: isVertical ? "0 68px" : "0 140px",
          opacity: exitOpacity,
          transform: `scale(${exitScale})`,
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            textAlign: "center",
            gap: isVertical ? 28 : 22,
            maxWidth: isVertical ? 920 : 1260,
          }}
        >
          {/* Official MasterHRMS Logo Lockup */}
          <div
            style={{
              opacity: logoSpring,
              transform: `translateY(${interpolate(logoSpring, [0, 1], [24, 0])}px) scale(${interpolate(logoSpring, [0, 1], [0.88, 1])})`,
            }}
          >
            <Img
              src={staticFile("brand/white-logo.png")}
              style={{
                height: isVertical ? 82 : 76,
                width: "auto",
                objectFit: "contain",
              }}
            />
          </div>

          {/* Series Badge Pill */}
          <div
            style={{
              opacity: badgeSpring,
              transform: `translateY(${interpolate(badgeSpring, [0, 1], [18, 0])}px) scale(${interpolate(badgeSpring, [0, 1], [0.92, 1])})`,
              padding: "10px 24px",
              borderRadius: 999,
              background: "rgba(134, 79, 254, 0.16)",
              border: `1px solid ${THEME.colors.borderGlow}`,
              color: THEME.colors.accentCyan,
              fontSize: isVertical ? 24 : 18,
              fontWeight: 700,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
            }}
          >
            {seriesBadge}
          </div>

          {/* Kinetic Hero Title */}
          <h1
            style={{
              margin: 0,
              fontFamily: THEME.fonts.display,
              fontSize: isVertical ? 80 : 84,
              fontWeight: 800,
              lineHeight: 1.06,
              letterSpacing: "-0.03em",
              color: THEME.colors.textPrimary,
              opacity: titleSpring,
              transform: `translateY(${interpolate(titleSpring, [0, 1], [34, 0])}px) scale(${interpolate(titleSpring, [0, 1], [0.96, 1])})`,
            }}
          >
            {title}
          </h1>

          {/* Subtitle */}
          <p
            style={{
              margin: 0,
              fontSize: isVertical ? 32 : 28,
              lineHeight: 1.4,
              fontWeight: 500,
              color: THEME.colors.textSecondary,
              maxWidth: isVertical ? 800 : 960,
              opacity: subSpring,
              transform: `translateY(${interpolate(subSpring, [0, 1], [22, 0])}px)`,
            }}
          >
            {subtitle}
          </p>
        </div>
      </AbsoluteFill>
    </StudioCanvas>
  );
};

export const OutroScene: React.FC<{
  ctaTitle: string;
  nextEpisodeLabel: string;
  variant: "landscape" | "vertical";
}> = ({ ctaTitle, nextEpisodeLabel, variant }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const isVertical = variant === "vertical";

  const s1 = spring({ frame, fps, config: THEME.springs.snappy });
  const s2 = spring({ frame: Math.max(0, frame - 10), fps, config: THEME.springs.snappy });
  const s3 = spring({ frame: Math.max(0, frame - 20), fps, config: THEME.springs.pop });

  return (
    <StudioCanvas variant={variant}>
      <AbsoluteFill
        style={{
          alignItems: "center",
          justifyContent: "center",
          padding: isVertical ? "0 68px" : "0 140px",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            textAlign: "center",
            gap: isVertical ? 30 : 24,
          }}
        >
          <div
            style={{
              opacity: s1,
              transform: `translateY(${interpolate(s1, [0, 1], [24, 0])}px) scale(${interpolate(s1, [0, 1], [0.9, 1])})`,
            }}
          >
            <Img
              src={staticFile("brand/white-logo.png")}
              style={{ height: isVertical ? 84 : 74, width: "auto" }}
            />
          </div>

          <h2
            style={{
              margin: 0,
              fontFamily: THEME.fonts.display,
              fontSize: isVertical ? 68 : 66,
              fontWeight: 800,
              letterSpacing: "-0.025em",
              lineHeight: 1.1,
              color: THEME.colors.textPrimary,
              maxWidth: isVertical ? 860 : 1080,
              opacity: s2,
              transform: `translateY(${interpolate(s2, [0, 1], [28, 0])}px)`,
            }}
          >
            {ctaTitle}
          </h2>

          {/* Single Accent CTA Pill (Von Restorff Law) */}
          <div
            style={{
              opacity: s3,
              transform: `scale(${interpolate(s3, [0, 1], [0.85, 1])})`,
              padding: isVertical ? "20px 40px" : "16px 34px",
              borderRadius: 999,
              background: `linear-gradient(135deg, ${THEME.colors.primary} 0%, ${THEME.colors.primaryDeep} 100%)`,
              boxShadow: "0 14px 40px rgba(134, 79, 254, 0.45)",
              color: "#ffffff",
              fontSize: isVertical ? 28 : 22,
              fontWeight: 700,
            }}
          >
            {nextEpisodeLabel}
          </div>
        </div>
      </AbsoluteFill>
    </StudioCanvas>
  );
};
