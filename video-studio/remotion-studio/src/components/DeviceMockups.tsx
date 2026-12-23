import React from "react";
import { Img, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { THEME } from "../theme";

/**
 * 3D Perspective macOS / SaaS Studio Frame for 2x Retina Desktop Captures (2880x1620).
 * Pure GPU-smooth 60fps CSS 3D camera choreography + clipped specular light sheen (Q4).
 */
export const MacStudioWindow: React.FC<{
  src: string;
  width: number;
  height: number;
  rotateX?: number;
  rotateY?: number;
  scale?: number;
  translateX?: number;
  translateY?: number;
  innerScale?: number;
  innerPanX?: number;
  innerPanY?: number;
  showSheen?: boolean;
  urlLabel?: string;
  opacity?: number;
}> = ({
  src,
  width,
  height,
  rotateX = 0,
  rotateY = 0,
  scale = 1,
  translateX = 0,
  translateY = 0,
  innerScale = 1,
  innerPanX = 0,
  innerPanY = 0,
  showSheen = false,
  urlLabel = "apexnova.masterhrms.com",
  opacity = 1,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const sheenX = interpolate(frame, [0, Math.round(fps * 1.4)], [-45, 145], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const chromeH = 34;
  const pad = 10;
  const outerRadius = 22;
  const innerRadius = outerRadius - pad;

  const hasInnerTransform = innerScale !== 1 || innerPanX !== 0 || innerPanY !== 0;

  return (
    <div
      style={{
        opacity,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        style={{
          width: width + pad * 2,
          height: height + chromeH + pad * 2,
          borderRadius: outerRadius,
          padding: pad,
          background:
            "linear-gradient(145deg, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0.05) 48%, rgba(134,79,254,0.16) 100%)",
          border: "1px solid rgba(255, 255, 255, 0.16)",
          boxShadow:
            "0 45px 110px rgba(0,0,0,0.68), 0 0 0 1px rgba(134,79,254,0.18), inset 0 1px 0 rgba(255,255,255,0.22)",
          transform: `perspective(1800px) translate(${translateX}px, ${translateY}px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) scale(${scale})`,
          display: "flex",
          flexDirection: "column",
          position: "relative",
          overflow: "hidden",
        }}
      >
        {/* Sleek Top Window Chrome */}
        <div
          style={{
            height: chromeH,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "0 12px 6px 12px",
            flexShrink: 0,
          }}
        >
          <div style={{ display: "flex", gap: 8 }}>
            <span style={{ width: 11, height: 11, borderRadius: 99, background: "#ff5f57" }} />
            <span style={{ width: 11, height: 11, borderRadius: 99, background: "#febc2e" }} />
            <span style={{ width: 11, height: 11, borderRadius: 99, background: "#28c840" }} />
          </div>
          <div
            style={{
              padding: "3px 16px",
              borderRadius: 99,
              background: "rgba(255,255,255,0.07)",
              border: "1px solid rgba(255,255,255,0.1)",
              color: THEME.colors.textSecondary,
              fontSize: 12,
              fontWeight: 600,
              letterSpacing: "0.02em",
            }}
          >
            {urlLabel}
          </div>
          <div style={{ width: 52 }} />
        </div>

        {/* Clipped 2x Retina Screen Viewport */}
        <div
          style={{
            width,
            height,
            borderRadius: innerRadius,
            overflow: "hidden",
            position: "relative",
            backgroundColor: "#ffffff",
          }}
        >
          <Img
            src={staticFile(src)}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              objectPosition: "top center",
              ...(hasInnerTransform
                ? {
                    transform: `translate(${innerPanX}px, ${innerPanY}px) scale(${innerScale})`,
                    transformOrigin: "center top",
                  }
                : {}),
              display: "block",
            }}
          />

          {/* Single Clipped Specular Glass Light Sweep (Q4) */}
          {showSheen && (
            <div
              style={{
                position: "absolute",
                inset: 0,
                pointerEvents: "none",
                background: `linear-gradient(112deg, transparent ${sheenX - 18}%, rgba(255,255,255,0.22) ${sheenX}%, transparent ${sheenX + 18}%)`,
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
};

/**
 * Photorealistic 3D Titanium iPhone 15 Pro Frame for Native Mobile Captures (780x1688 @ 2x).
 * Supports buttery 60fps vertical scroll on full-page mobile screenshots!
 */
export const IPhone15ProMockup: React.FC<{
  src: string;
  screenWidth?: number;
  screenHeight?: number;
  rotateX?: number;
  rotateY?: number;
  rotateZ?: number;
  scale?: number;
  translateX?: number;
  translateY?: number;
  /** Vertical scroll offset in pixels on tall fullPage mobile screenshots */
  scrollY?: number;
  isFullPage?: boolean;
  showSheen?: boolean;
  opacity?: number;
}> = ({
  src,
  screenWidth = 490,
  screenHeight = 1060,
  rotateX = 0,
  rotateY = 0,
  rotateZ = 0,
  scale = 1,
  translateX = 0,
  translateY = 0,
  scrollY = 0,
  isFullPage = false,
  showSheen = false,
  opacity = 1,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const sheenX = interpolate(frame, [0, Math.round(fps * 1.1)], [-50, 150], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const bezel = 16;
  const outerRadius = 64;
  const innerRadius = outerRadius - bezel;

  return (
    <div
      style={{
        perspective: 1800,
        opacity,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        style={{
          width: screenWidth + bezel * 2,
          height: screenHeight + bezel * 2,
          borderRadius: outerRadius,
          padding: bezel,
          position: "relative",
          background:
            "linear-gradient(145deg, #3f4454 0%, #1b1e28 32%, #11131a 68%, #343949 100%)",
          border: "2px solid rgba(255, 255, 255, 0.22)",
          boxShadow:
            "0 50px 120px rgba(0, 0, 0, 0.78), 0 0 65px rgba(134, 79, 254, 0.22), inset 0 1px 2px rgba(255,255,255,0.32)",
          transform: `translate3d(${translateX}px, ${translateY}px, 0) rotateX(${rotateX}deg) rotateY(${rotateY}deg) rotateZ(${rotateZ}deg) scale(${scale})`,
          transformStyle: "preserve-3d",
        }}
      >
        {/* Subtle Titanium Side Hardware Buttons */}
        <div
          style={{
            position: "absolute",
            left: -4,
            top: 185,
            width: 4,
            height: 54,
            borderRadius: "3px 0 0 3px",
            background: "linear-gradient(180deg, #565d72, #252936)",
          }}
        />
        <div
          style={{
            position: "absolute",
            left: -4,
            top: 262,
            width: 4,
            height: 88,
            borderRadius: "3px 0 0 3px",
            background: "linear-gradient(180deg, #565d72, #252936)",
          }}
        />
        <div
          style={{
            position: "absolute",
            right: -4,
            top: 235,
            width: 4,
            height: 112,
            borderRadius: "0 3px 3px 0",
            background: "linear-gradient(180deg, #565d72, #252936)",
          }}
        />

        {/* Crisp Native Mobile OLED Screen with Realistic iOS Status Bar + Dynamic Island */}
        <div
          style={{
            width: screenWidth,
            height: screenHeight,
            borderRadius: innerRadius,
            overflow: "hidden",
            position: "relative",
            backgroundColor: "#ffffff",
            boxShadow: "inset 0 0 0 1px rgba(0,0,0,0.22)",
            display: "flex",
            flexDirection: "column",
          }}
        >
          {/* Realistic iOS 18 Status Bar (keeps Dynamic Island cleanly ABOVE the web app navbar!) */}
          <div
            style={{
              height: 48,
              width: "100%",
              flexShrink: 0,
              backgroundColor: "#ffffff",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "4px 26px 0 28px",
              position: "relative",
              zIndex: 10,
            }}
          >
            {/* Left Time */}
            <span
              style={{
                fontFamily: THEME.fonts.display,
                fontSize: 16,
                fontWeight: 700,
                color: "#0f172a",
                letterSpacing: "-0.02em",
              }}
            >
              9:41
            </span>

            {/* Centered Dynamic Island */}
            <div
              style={{
                position: "absolute",
                top: 9,
                left: "50%",
                transform: "translateX(-50%)",
                width: 124,
                height: 31,
                borderRadius: 99,
                backgroundColor: "#06070a",
                boxShadow: "0 2px 6px rgba(0,0,0,0.28), inset 0 0 0 1px rgba(255,255,255,0.08)",
                display: "flex",
                alignItems: "center",
                justifyContent: "flex-end",
                paddingRight: 11,
              }}
            >
              <span
                style={{
                  width: 11,
                  height: 11,
                  borderRadius: 99,
                  background: "radial-gradient(circle at 35% 35%, #263566, #070a14)",
                  border: "1px solid rgba(255,255,255,0.1)",
                }}
              />
            </div>

            {/* Right Signal / Wi-Fi / Battery */}
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <svg width="17" height="12" viewBox="0 0 17 12" fill="none">
                <rect x="0" y="7" width="3" height="5" rx="1" fill="#0f172a" />
                <rect x="4.5" y="5" width="3" height="7" rx="1" fill="#0f172a" />
                <rect x="9" y="2.5" width="3" height="9.5" rx="1" fill="#0f172a" />
                <rect x="13.5" y="0" width="3" height="12" rx="1" fill="#0f172a" />
              </svg>
              <svg width="24" height="12" viewBox="0 0 24 12" fill="none">
                <rect x="0.75" y="0.75" width="19.5" height="10.5" rx="2.75" stroke="#0f172a" strokeWidth="1.4" />
                <rect x="2.6" y="2.6" width="15.8" height="6.8" rx="1.4" fill="#0f172a" />
                <path d="M21.8 4.2V7.8C22.6 7.45 23.1 6.78 23.1 6C23.1 5.22 22.6 4.55 21.8 4.2Z" fill="#0f172a" />
              </svg>
            </div>
          </div>

          {/* Native Mobile 2x Retina Web Viewport with buttery 60fps scroll */}
          <div style={{ flex: 1, position: "relative", overflow: "hidden", width: "100%" }}>
            <Img
              src={staticFile(src)}
              style={{
                width: screenWidth,
                height: isFullPage ? "auto" : "100%",
                objectFit: isFullPage ? undefined : "cover",
                objectPosition: "top center",
                transform: `translate3d(0, ${-scrollY}px, 0)`,
                display: "block",
              }}
            />
          </div>

          {/* iOS Bottom Home Indicator */}
          <div
            style={{
              position: "absolute",
              bottom: 9,
              left: "50%",
              transform: "translateX(-50%)",
              width: 142,
              height: 5,
              borderRadius: 99,
              backgroundColor: "rgba(15, 23, 42, 0.34)",
              zIndex: 12,
            }}
          />

          {/* Single Clipped Specular Glass Sweep */}
          {showSheen && (
            <div
              style={{
                position: "absolute",
                inset: 0,
                pointerEvents: "none",
                zIndex: 15,
                background: `linear-gradient(115deg, transparent ${sheenX - 20}%, rgba(255,255,255,0.22) ${sheenX}%, transparent ${sheenX + 20}%)`,
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
};
