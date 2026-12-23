import React from "react";
import { Composition } from "remotion";
import { YoutubeEpisode } from "./templates/YoutubeEpisode";
import { VerticalReel } from "./templates/VerticalReel";
import { CinematicYoutube, CinematicV2Props } from "./templates/CinematicYoutube";
import { NativeMobileReel } from "./templates/NativeMobileReel";
import { EpisodeProps } from "./types";
import { THEME } from "./theme";

const DEFAULT_V2: CinematicV2Props = {
  shotsBase: "episodes/s1-e1-v2/shots",
  voiceoverFile: "episodes/s1-e1-v2/youtube_voiceover.wav",
  captions: [],
  beats: [],
  totalDurationMs: 36000,
  enableBgm: true,
  enableSfx: true,
};

const DEFAULT_PLACEHOLDER: EpisodeProps = {
  episodeId: "s1-e1-onboarding",
  seriesBadge: "Series 01 · Onboarding",
  title: "Workspace Setup in 4 Steps",
  subtitle: "From first login to a live multi-branch enterprise HRMS workspace",
  reelHookTop: "Launch Your HRMS",
  reelHookAccent: "In 4 Steps",
  outroCta: "Your Workspace Is Live!",
  nextEpisodeLabel: "Next: 6-Step Payroll Launch Wizard →",
  rawVideoFile: "episodes/s1-e1/s1-e1-onboarding_raw_blurred.mp4",
  voiceoverFile: "episodes/s1-e1/youtube_voiceover.wav",
  captions: [],
  timings: { voice: "en-IN-PrabhatNeural", totalDurationMs: 20000, beats: [] },
  telemetry: {
    episodeId: "s1-e1-onboarding",
    title: "Workspace Setup in 4 Steps",
    perspective: "tenant",
    durationSec: 20,
    superAdminGuardVerified: true,
    events: [],
  },
  enableBgm: true,
  enableSfx: true,
};

export const RemotionRoot: React.FC = () => {
  return (
    <>
      {/* Model 1: YouTube / Docs Landscape (16:9 · 1920x1080 @ 60fps) */}
      <Composition
        id="YoutubeEpisode"
        component={YoutubeEpisode as unknown as React.FC<Record<string, unknown>>}
        durationInFrames={1800}
        fps={THEME.fps}
        width={1920}
        height={1080}
        defaultProps={DEFAULT_PLACEHOLDER as unknown as Record<string, unknown>}
        calculateMetadata={({ props }) => {
          const p = props as unknown as EpisodeProps;
          const intro = Math.round(THEME.fps * 3.0);
          const outro = Math.round(THEME.fps * 3.2);
          const trans = Math.round(THEME.fps * 0.45);
          const main = Math.max(
            Math.round(THEME.fps * 8),
            Math.round((p.timings.totalDurationMs / 1000) * THEME.fps) + Math.round(THEME.fps * 0.6)
          );
          return {
            durationInFrames: intro + main + outro - trans * 2,
            fps: THEME.fps,
            width: 1920,
            height: 1080,
          };
        }}
      />

      {/* Model 2: YouTube Shorts / Instagram Reels (9:16 · 1080x1920 @ 60fps) */}
      <Composition
        id="VerticalReel"
        component={VerticalReel as unknown as React.FC<Record<string, unknown>>}
        durationInFrames={1800}
        fps={THEME.fps}
        width={1080}
        height={1920}
        defaultProps={DEFAULT_PLACEHOLDER as unknown as Record<string, unknown>}
        calculateMetadata={({ props }) => {
          const p = props as unknown as EpisodeProps;
          const intro = Math.round(THEME.fps * 1.9);
          const outro = Math.round(THEME.fps * 2.3);
          const trans = Math.round(THEME.fps * 0.35);
          const main = Math.max(
            Math.round(THEME.fps * 8),
            Math.round((p.timings.totalDurationMs / 1000) * THEME.fps) + Math.round(THEME.fps * 0.5)
          );
          return {
            durationInFrames: intro + main + outro - trans * 2,
            fps: THEME.fps,
            width: 1080,
            height: 1920,
          };
        }}
      />

      {/* V2 Flagship Model 1: 60fps Cinematic Launch YouTube (16:9 · 1920x1080 @ 60fps) */}
      <Composition
        id="CinematicYoutube"
        component={CinematicYoutube as unknown as React.FC<Record<string, unknown>>}
        durationInFrames={2160}
        fps={THEME.fps}
        width={1920}
        height={1080}
        defaultProps={DEFAULT_V2 as unknown as Record<string, unknown>}
        calculateMetadata={({ props }) => {
          const p = props as unknown as CinematicV2Props;
          const transF = 18;
          const beatDur = (idx: number, fallbackSec: number) => {
            const b = p.beats[idx];
            if (!b) return Math.round(THEME.fps * fallbackSec);
            const next = p.beats[idx + 1];
            const spanMs = next ? next.startMs - b.startMs : p.totalDurationMs - b.startMs + 1400;
            return Math.max(Math.round(THEME.fps * 3.0), Math.round((spanMs / 1000) * THEME.fps) + transF);
          };
          const d1 = beatDur(0, 5.2);
          const d2 = beatDur(1, 5.8);
          const d3 = beatDur(2, 6.8);
          const d4 = beatDur(3, 6.5);
          const d5 = beatDur(4, 7.2);
          const d6 = Math.max(Math.round(THEME.fps * 5.2), beatDur(5, 5.5));
          return {
            durationInFrames: d1 + d2 + d3 + d4 + d5 + d6 - transF * 5,
            fps: THEME.fps,
            width: 1920,
            height: 1080,
          };
        }}
      />

      {/* V2 Flagship Model 2: 60fps Native Mobile Reels / Shorts (9:16 · 1080x1920 @ 60fps) */}
      <Composition
        id="NativeMobileReel"
        component={NativeMobileReel as unknown as React.FC<Record<string, unknown>>}
        durationInFrames={1440}
        fps={THEME.fps}
        width={1080}
        height={1920}
        defaultProps={DEFAULT_V2 as unknown as Record<string, unknown>}
        calculateMetadata={({ props }) => {
          const p = props as unknown as CinematicV2Props;
          const transF = 14;
          const beatDur = (idx: number, fallbackSec: number) => {
            const b = p.beats[idx];
            if (!b) return Math.round(THEME.fps * fallbackSec);
            const next = p.beats[idx + 1];
            const spanMs = next ? next.startMs - b.startMs : p.totalDurationMs - b.startMs + 2400;
            return Math.max(Math.round(THEME.fps * 3.2), Math.round((spanMs / 1000) * THEME.fps) + transF);
          };
          const d1 = beatDur(0, 4.5);
          const d2 = beatDur(1, 5.8);
          const d3 = beatDur(2, 4.4);
          const d4 = Math.max(Math.round(THEME.fps * 7.2), beatDur(3, 8.2));
          return {
            durationInFrames: d1 + d2 + d3 + d4 - transF * 3,
            fps: THEME.fps,
            width: 1080,
            height: 1920,
          };
        }}
      />
    </>
  );
};
