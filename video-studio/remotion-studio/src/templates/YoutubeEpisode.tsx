import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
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

const MainLandscapeBody: React.FC<{
  props: EpisodeProps;
  playbackRate: number;
}> = ({ props, playbackRate }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const currentTimeMs = (frame / fps) * 1000;

  return (
    <StudioCanvas variant="landscape">
      {/* Top Chapter Progress HUD */}
      <div
        style={{
          position: "absolute",
          top: 22,
          left: 48,
          zIndex: 30,
        }}
      >
        <ChapterHud
          beats={props.timings.beats}
          currentTimeMs={currentTimeMs}
          variant="landscape"
        />
      </div>

      {/* Subtle Brand Pill Top-Right */}
      <div
        style={{
          position: "absolute",
          top: 26,
          right: 48,
          zIndex: 30,
          padding: "7px 16px",
          borderRadius: 999,
          background: "rgba(15, 18, 23, 0.72)",
          border: `1px solid ${THEME.colors.borderSubtle}`,
          color: THEME.colors.textSecondary,
          fontSize: 13,
          fontWeight: 700,
          letterSpacing: "0.06em",
          textTransform: "uppercase",
        }}
      >
        MasterHRMS · {props.seriesBadge}
      </div>

      {/* Center Auto-Focus Floating App Studio Window */}
      <AbsoluteFill
        style={{
          alignItems: "center",
          justifyContent: "center",
          paddingTop: 22,
          paddingBottom: 56,
        }}
      >
        <AutoFocusCamera
          rawVideoFile={props.rawVideoFile}
          events={props.telemetry.events}
          mode="landscape"
          playbackRate={playbackRate}
          stageWidth={1648}
          stageHeight={927}
        />
      </AbsoluteFill>

      {/* Bottom Safe-Zone Word-Synced Captions (ALWAYS LAST ON TOP) */}
      <div
        style={{
          position: "absolute",
          bottom: 24,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "center",
          zIndex: 50,
          pointerEvents: "none",
        }}
      >
        <KaraokeCaptions
          captions={props.captions}
          currentTimeMs={currentTimeMs}
          variant="landscape"
        />
      </div>
    </StudioCanvas>
  );
};

export const YoutubeEpisode: React.FC<EpisodeProps> = (props) => {
  const { fps } = useVideoConfig();
  const introFrames = Math.round(fps * 3.0);
  const outroFrames = Math.round(fps * 3.2);
  const transFrames = Math.round(fps * 0.45);
  const mainFrames = Math.max(
    Math.round(fps * 8),
    Math.round((props.timings.totalDurationMs / 1000) * fps) + Math.round(fps * 0.6)
  );

  // Sync raw footage duration smoothly to voiceover duration
  const mainSec = mainFrames / fps;
  const rawSec = Math.max(1, props.telemetry.durationSec);
  const playbackRate = Math.max(0.75, Math.min(2.2, rawSec / mainSec));

  return (
    <AbsoluteFill>
      <TransitionSeries>
        <TransitionSeries.Sequence durationInFrames={introFrames}>
          <IntroScene
            seriesBadge={props.seriesBadge}
            title={props.title}
            subtitle={props.subtitle}
            variant="landscape"
          />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          presentation={slide({ direction: "from-right" })}
          timing={springTiming({ config: { damping: 200 }, durationInFrames: transFrames })}
        />

        <TransitionSeries.Sequence durationInFrames={mainFrames}>
          <MainLandscapeBody props={props} playbackRate={playbackRate} />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          presentation={fade()}
          timing={springTiming({ config: { damping: 200 }, durationInFrames: transFrames })}
        />

        <TransitionSeries.Sequence durationInFrames={outroFrames}>
          <OutroScene
            ctaTitle={props.outroCta}
            nextEpisodeLabel={props.nextEpisodeLabel}
            variant="landscape"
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
