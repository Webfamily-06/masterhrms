import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { THEME } from "../theme";

/**
 * 5-Layer Pro Visual Stack Backdrop + Finishing Layer
 * Layer 1: Animated Brand Mesh (slow sinusoidal indigo + cyan luminance orbs)
 * Layer 2-3: Children (AutoFocusCamera, Callouts, HUD)
 * Layer 4-5: Micro film grain + soft vignette (always on top of visual canvas)
 */
export const StudioCanvas: React.FC<{
  children: React.ReactNode;
  variant?: "landscape" | "vertical";
}> = ({ children, variant = "landscape" }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;

  const orb1X = 18 + Math.sin(t * 0.42) * 8;
  const orb1Y = 20 + Math.cos(t * 0.35) * 6;
  const orb2X = 82 + Math.cos(t * 0.38) * 7;
  const orb2Y = 78 + Math.sin(t * 0.45) * 7;
  const orb3X = 52 + Math.sin(t * 0.25 + 1.2) * 10;
  const orb3Y = variant === "vertical" ? 48 : 88;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: THEME.colors.bgDeep,
        fontFamily: THEME.fonts.body,
        overflow: "hidden",
      }}
    >
      {/* Layer 1: Animated Multi-Orb Mesh Backdrop */}
      <AbsoluteFill
        style={{
          background: [
            `radial-gradient(circle at ${orb1X}% ${orb1Y}%, rgba(134, 79, 254, 0.28) 0%, rgba(134, 79, 254, 0) 46%)`,
            `radial-gradient(circle at ${orb2X}% ${orb2Y}%, rgba(35, 238, 214, 0.16) 0%, rgba(35, 238, 214, 0) 44%)`,
            `radial-gradient(circle at ${orb3X}% ${orb3Y}%, rgba(109, 31, 226, 0.18) 0%, rgba(7, 11, 16, 0) 52%)`,
            `linear-gradient(160deg, #090d16 0%, #070b10 55%, #0c1020 100%)`,
          ].join(", "),
        }}
      />

      {/* Subtle architectural dot grid for studio depth */}
      <AbsoluteFill
        style={{
          backgroundImage:
            "radial-gradient(rgba(255,255,255,0.055) 1px, transparent 1px)",
          backgroundSize: variant === "vertical" ? "28px 28px" : "34px 34px",
          opacity: 0.7,
        }}
      />

      {/* Layers 2 & 3: Main Scene Stage */}
      {children}

      {/* Layer 4-5: Soft Cinematic Vignette */}
      <AbsoluteFill
        style={{
          pointerEvents: "none",
          background:
            "radial-gradient(ellipse at 50% 50%, rgba(0,0,0,0) 58%, rgba(4,6,11,0.44) 100%)",
        }}
      />
    </AbsoluteFill>
  );
};
