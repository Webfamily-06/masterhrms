import React, { useMemo } from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { THEME } from "../theme";
import { BeatTiming, WordCaption } from "../types";

/**
 * Top Chapter Step Progress HUD (follows Step Progress Visibility UX law)
 */
export const ChapterHud: React.FC<{
  beats: BeatTiming[];
  currentTimeMs: number;
  variant: "landscape" | "vertical";
}> = ({ beats, currentTimeMs, variant }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  if (!beats.length) return null;

  let activeIndex = 0;
  for (let i = 0; i < beats.length; i++) {
    if (currentTimeMs >= beats[i].startMs) activeIndex = i;
  }
  const active = beats[activeIndex];
  const progressPct = ((activeIndex + 1) / beats.length) * 100;

  const beatFrame = Math.max(0, ((currentTimeMs - active.startMs) / 1000) * fps);
  const pop = spring({ frame: beatFrame, fps, config: THEME.springs.snappy });

  const isVertical = variant === "vertical";

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 14,
        padding: isVertical ? "10px 20px" : "8px 18px",
        borderRadius: 999,
        background: "rgba(15, 18, 23, 0.84)",
        border: `1px solid ${THEME.colors.borderSubtle}`,
        backdropFilter: "blur(10px)",
        boxShadow: "0 10px 30px rgba(0,0,0,0.38)",
        transform: `translateY(${interpolate(pop, [0, 1], [-8, 0])}px)`,
        opacity: Math.min(1, frame / 12),
      }}
    >
      <span
        style={{
          padding: "4px 11px",
          borderRadius: 999,
          background: THEME.colors.primary,
          color: "#ffffff",
          fontSize: isVertical ? 18 : 13,
          fontWeight: 800,
          letterSpacing: "0.04em",
        }}
      >
        {String(activeIndex + 1).padStart(2, "0")} / {String(beats.length).padStart(2, "0")}
      </span>

      <span
        style={{
          color: THEME.colors.textPrimary,
          fontSize: isVertical ? 22 : 16,
          fontWeight: 700,
          letterSpacing: "-0.01em",
        }}
      >
        {active.chapter || active.headline}
      </span>

      {/* Mini Step Progress Track */}
      <div
        style={{
          width: isVertical ? 96 : 84,
          height: 6,
          borderRadius: 99,
          background: "rgba(255,255,255,0.14)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: `${progressPct}%`,
            height: "100%",
            borderRadius: 99,
            background: `linear-gradient(90deg, ${THEME.colors.primary} 0%, ${THEME.colors.accentCyan} 100%)`,
          }}
        />
      </div>
    </div>
  );
};

interface CaptionPage {
  startMs: number;
  endMs: number;
  words: WordCaption[];
}

/**
 * Word-Synced Karaoke Captions (Always rendered LAST on top — Hard Rule #1)
 * - Landscape (16:9): Clean 6-word glass pill at bottom safe zone
 * - Vertical (9:16): High-retention 3-word bold Reels/Shorts pop captions in lower safe zone
 */
export const KaraokeCaptions: React.FC<{
  captions: WordCaption[];
  currentTimeMs: number;
  variant: "landscape" | "vertical";
}> = ({ captions, currentTimeMs, variant }) => {
  const { fps } = useVideoConfig();
  const isVertical = variant === "vertical";
  const wordsPerPage = isVertical ? 3 : 7;

  const pages = useMemo<CaptionPage[]>(() => {
    const result: CaptionPage[] = [];
    for (let i = 0; i < captions.length; i += wordsPerPage) {
      const slice = captions.slice(i, i + wordsPerPage);
      if (!slice.length) continue;
      result.push({
        startMs: slice[0].startMs,
        endMs: slice[slice.length - 1].endMs + 220,
        words: slice,
      });
    }
    return result;
  }, [captions, wordsPerPage]);

  const activePage = pages.find(
    (p) => currentTimeMs >= p.startMs && currentTimeMs <= p.endMs
  );
  if (!activePage) return null;

  const pageAgeFrames = Math.max(0, ((currentTimeMs - activePage.startMs) / 1000) * fps);
  const pagePop = spring({ frame: pageAgeFrames, fps, config: THEME.springs.pop });

  if (isVertical) {
    return (
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "center",
          alignItems: "center",
          gap: 12,
          padding: "16px 28px",
          borderRadius: 24,
          background: "rgba(7, 11, 16, 0.78)",
          border: `1px solid rgba(255,255,255,0.14)`,
          boxShadow: "0 18px 46px rgba(0,0,0,0.55)",
          transform: `scale(${interpolate(pagePop, [0, 1], [0.9, 1])}) translateY(${interpolate(pagePop, [0, 1], [12, 0])}px)`,
          maxWidth: 920,
        }}
      >
        {activePage.words.map((w, idx) => {
          const isActive = currentTimeMs >= w.startMs && currentTimeMs <= w.endMs + 90;
          const isSpoken = currentTimeMs > w.endMs + 90;
          return (
            <span
              key={`${w.startMs}-${idx}`}
              style={{
                fontFamily: THEME.fonts.display,
                fontSize: 52,
                fontWeight: 800,
                letterSpacing: "-0.02em",
                textTransform: "uppercase",
                padding: isActive ? "4px 14px" : "4px 6px",
                borderRadius: 14,
                backgroundColor: isActive ? THEME.colors.primary : "transparent",
                color: isActive
                  ? "#ffffff"
                  : isSpoken
                  ? THEME.colors.accentCyan
                  : THEME.colors.textPrimary,
                textShadow: "0 3px 10px rgba(0,0,0,0.75)",
              }}
            >
              {w.text.trim()}
            </span>
          );
        })}
      </div>
    );
  }

  return (
    <div
      style={{
        display: "inline-flex",
        flexWrap: "wrap",
        justifyContent: "center",
        alignItems: "center",
        gap: 8,
        padding: "12px 26px",
        borderRadius: 16,
        background: "rgba(9, 13, 22, 0.86)",
        border: `1px solid ${THEME.colors.borderSubtle}`,
        boxShadow: "0 12px 32px rgba(0,0,0,0.48)",
        transform: `translateY(${interpolate(pagePop, [0, 1], [8, 0])}px)`,
        maxWidth: 1380,
      }}
    >
      {activePage.words.map((w, idx) => {
        const isActive = currentTimeMs >= w.startMs && currentTimeMs <= w.endMs + 80;
        return (
          <span
            key={`${w.startMs}-${idx}`}
            style={{
              fontFamily: THEME.fonts.body,
              fontSize: 28,
              fontWeight: isActive ? 800 : 600,
              color: isActive ? THEME.colors.accentCyan : THEME.colors.textPrimary,
              textShadow: "0 2px 6px rgba(0,0,0,0.6)",
            }}
          >
            {w.text.trim()}
          </span>
        );
      })}
    </div>
  );
};
