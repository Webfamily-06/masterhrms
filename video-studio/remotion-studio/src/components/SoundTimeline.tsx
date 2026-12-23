import React from "react";
import { Audio, Sequence, interpolate, staticFile, useVideoConfig } from "remotion";
import { TelemetryEvent, WordCaption } from "../types";

/**
 * Centralized Timeline-Level Sound Design (video-shotcraft / video-use standard):
 * - Voiceover at full presence (0.98)
 * - Modern SaaS BGM loop automatically ducked (-14 dB) under narration
 * - Frame-exact UI SFX (click, zoom whoosh, transitions, success chimes) with
 *   attack-offset compensation so transients hit on the visual action frame!
 */
export const SoundTimeline: React.FC<{
  voiceoverFile: string;
  introFrames: number;
  mainFrames: number;
  outroFrames: number;
  events: TelemetryEvent[];
  captions: WordCaption[];
  playbackRate: number;
  enableBgm?: boolean;
  enableSfx?: boolean;
}> = ({
  voiceoverFile,
  introFrames,
  mainFrames,
  outroFrames,
  events,
  captions,
  playbackRate,
  enableBgm = true,
  enableSfx = true,
}) => {
  const { fps } = useVideoConfig();
  const totalFrames = introFrames + mainFrames + outroFrames;

  // Build deduplicated SFX triggers locked to main timeline frames
  const sfxCues: Array<{ from: number; file: string; volume: number }> = [];

  if (enableSfx) {
    // Intro pop + transition into screen capture
    sfxCues.push({ from: Math.round(fps * 0.15), file: "sfx/pop.wav", volume: 0.32 });
    sfxCues.push({ from: Math.max(0, introFrames - Math.round(fps * 0.18)), file: "sfx/transition.wav", volume: 0.36 });

    // Transition into Outro + warm completion chime
    sfxCues.push({
      from: Math.max(0, introFrames + mainFrames - Math.round(fps * 0.18)),
      file: "sfx/transition.wav",
      volume: 0.35,
    });
    sfxCues.push({
      from: introFrames + mainFrames + Math.round(fps * 0.12),
      file: "sfx/chime.wav",
      volume: 0.44,
    });

    let lastClickFrame = -999;
    let lastWhooshFrame = -999;

    for (const ev of events) {
      const compSec = ev.t / playbackRate;
      const evFrame = introFrames + Math.round(compSec * fps);
      if (evFrame < introFrames || evFrame >= introFrames + mainFrames - 10) continue;

      if (ev.type === "click" && evFrame - lastClickFrame > Math.round(fps * 0.25)) {
        // Compensate 2ms attack + ~1 frame AAC priming
        sfxCues.push({ from: Math.max(0, evFrame - 1), file: "sfx/click.wav", volume: 0.38 });
        lastClickFrame = evFrame;
      } else if (ev.type === "zoom" && evFrame - lastWhooshFrame > Math.round(fps * 1.4)) {
        const isIn = (ev.zoom ?? 1) > 1.15;
        const attackFrames = Math.round((isIn ? 0.17 : 0.12) * fps);
        sfxCues.push({
          from: Math.max(0, evFrame - attackFrames),
          file: isIn ? "sfx/whoosh-in.wav" : "sfx/whoosh-out.wav",
          volume: 0.24,
        });
        lastWhooshFrame = evFrame;
      } else if (ev.type === "success") {
        sfxCues.push({ from: Math.max(0, evFrame - 1), file: "sfx/chime.wav", volume: 0.42 });
      }
    }
  }

  // Compute ducked BGM volume dynamically per frame
  const bgmVolume = (f: number) => {
    const fadeIn = interpolate(f, [0, fps * 0.6], [0, 1], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });
    const fadeOut = interpolate(f, [totalFrames - fps * 1.0, totalFrames], [1, 0], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });

    // Duck BGM to 0.095 whenever narrator is speaking during main tutorial body
    const isSpeaking =
      f >= introFrames - 6 &&
      f <= introFrames + mainFrames + 10 &&
      captions.length > 0;
    const baseGain = isSpeaking ? 0.095 : 0.22;
    return baseGain * fadeIn * fadeOut;
  };

  return (
    <>
      {/* Looping SaaS Ambient BGM Bed */}
      {enableBgm && (
        <Audio
          src={staticFile("sfx/bgm-saas-bed.wav")}
          loop
          volume={bgmVolume}
        />
      )}

      {/* Main Narrator Voiceover synced to main body start */}
      <Sequence from={introFrames} durationInFrames={mainFrames}>
        <Audio src={staticFile(voiceoverFile)} volume={0.98} />
      </Sequence>

      {/* Frame-Exact UI SFX Timeline */}
      {sfxCues.map((cue, idx) => (
        <Sequence key={`${cue.file}-${cue.from}-${idx}`} from={cue.from}>
          <Audio src={staticFile(cue.file)} volume={cue.volume} />
        </Sequence>
      ))}
    </>
  );
};
