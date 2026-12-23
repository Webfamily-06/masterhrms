import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { TransitionSeries, springTiming } from "@remotion/transitions";
import { slide } from "@remotion/transitions/slide";
import { fade } from "@remotion/transitions/fade";
import { EpisodeProps } from "../types";
import { StudioCanvas } from "../components/StudioCanvas";
import { AutoFocusCamera } from "../components/AutoFocusCamera";
import { IntroScene, OutroScene } from "../components/IntroOutro";
import { ChapterHud, KaraokeCaptions } from "../components/HudAndCaptions";
import { SoundTimeline } from "../components/SoundTimeline";
import { THEME } from "../theme";

/**
 * Model 2 — High-Retention YouTube Shorts / Instagram Reels (9:16 · 1080x1920 @ 60fps)
 * Safe-zone layout engineered for mobile feeds:
 *   - Top 16% (y: 90..310): Bold Hook Headline + Step Progress Pill
 *   - Middle 54% (y: 340..1360): Action-Tracking Magnified UI Stage (auto-pans to clicks!)
 *   - Lower Safe Zone (y: 1400..1620): Bold 3-Word Kinetic Pop Captions (above IG/Shorts chrome)
 */
const MainVerticalBody: React.FC<{
  props: EpisodeProps;
  playbackRate: number;
}> = ({ props, playbackRate }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const currentTimeMs = (frame / fps) * 1000;

  const hookEnter = spring({ frame, fps, config: THEME.springs.snappy });

  return (
    <StudioCanvas variant="vertical">
      {/* Top Safe-Zone Hook Banner + Step HUD */}
      <div
        style={{
          position: "absolute",
          top: 96,
          left: 48,
          right: 48,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          textAlign: "center",
          gap: 18,
          zIndex: 35,
          opacity: hookEnter,
          transform: `translateY(${interpolate(hookEnter, [0, 1], [-18, 0])}px)`,
        }}
      >
        <ChapterHud
          beats={props.timings.beats}
          currentTimeMs={currentTimeMs}
          variant="vertical"
        />

        <div
          style={{
            fontFamily: THEME.fonts.display,
            fontSize: 54,
            fontWeight: 800,
            lineHeight: 1.08,
            letterSpacing: "-0.025em",
            color: THEME.colors.textPrimary,
            textShadow: "0 6px 24px rgba(0,0,0,0.65)",
          }}
        >
          {props.reelHookTop}{" "}
          <span style={{ color: THEME.colors.accentCyan }}>{props.reelHookAccent}</span>
        </div>
      </div>

      {/* Middle Action-Tracking Magnified UI Stage */}
      <div
        style={{
          position: "absolute",
          top: 372,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "center",
          zIndex: 20,
        }}
      >
        <AutoFocusCamera
          rawVideoFile={props.rawVideoFile}
          events={props.telemetry.events}
          mode="vertical"
          playbackRate={playbackRate}
          stageWidth={976}
          stageHeight={986}
        />
      </div>

      {/* Lower Safe-Zone Bold 3-Word Karaoke Captions (above IG/Shorts UI icons) */}
      <div
        style={{
          position: "absolute",
          bottom: 270,
          left: 48,
          right: 48,
          display: "flex",
          justifyContent: "center",
          zIndex: 55,
          pointerEvents: "none",
        }}
      >
        <KaraokeCaptions
          captions={props.captions}
          currentTimeMs={currentTimeMs}
          variant="vertical"
        />
      </div>
    </StudioCanvas>
  );
};

export const VerticalReel: React.FC<EpisodeProps> = (props) => {
  const { fps } = useVideoConfig();
  const introFrames = Math.round(fps * 1.9);
  const outroFrames = Math.round(fps * 2.3);
  const transFrames = Math.round(fps * 0.35);
  const mainFrames = Math.max(
    Math.round(fps * 8),
    Math.round((props.timings.totalDurationMs / 1000) * fps) + Math.round(fps * 0.5)
  );

  // Punchy Reel pacing: dynamically speeds up raw footage to fit tight vertical narration
  const mainSec = mainFrames / fps;
  const rawSec = Math.max(1, props.telemetry.durationSec);
  const playbackRate = Math.max(1.0, Math.min(3.2, rawSec / mainSec));

  return (
    <AbsoluteFill>
      <TransitionSeries>
        <TransitionSeries.Sequence durationInFrames={introFrames}>
          <IntroScene
            seriesBadge={props.seriesBadge}
            title={`${props.reelHookTop} ${props.reelHookAccent}`}
            subtitle={props.subtitle}
            variant="vertical"
          />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          presentation={slide({ direction: "from-bottom" })}
          timing={springTiming({ config: { damping: 200 }, durationInFrames: transFrames })}
        />

        <TransitionSeries.Sequence durationInFrames={mainFrames}>
          <MainVerticalBody props={props} playbackRate={playbackRate} />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          presentation={fade()}
          timing={springTiming({ config: { damping: 200 }, durationInFrames: transFrames })}
        />

        <TransitionSeries.Sequence durationInFrames={outroFrames}>
          <OutroScene
            ctaTitle={props.outroCta}
            nextEpisodeLabel={props.nextEpisodeLabel}
            variant="vertical"
          />
        </TransitionSeries.Sequence>
      </TransitionSeries>

      <SoundTimeline
        voiceoverFile={props.voiceoverFile}
        introFrames={introFrames - transFrames}
        mainFrames={mainFrames}
        outroFrames={outroFrames}
        events={props.telemetry.events}
        captions={props.captions}
        playbackRate={playbackRate}
        enableBgm={props.enableBgm ?? true}
        enableSfx={props.enableSfx ?? true}
      />
    </AbsoluteFill>
  );
};
