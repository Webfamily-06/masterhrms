/**
 * MasterHRMS 16:9 Master Tutorial Composition (Skill v1.0 — Style B: Professional Product Tutorial)
 *
 * Multitrack Architecture (Section 8.2):
 *  - V1 / V2: Real 1920x1080 @ 30fps CFR workflow recording + eased 112-120% SmartFocus camera
 *  - V3: Deliberate smoothed cursor, soft spotlight, #2563EB real-click ripple, concise callout, verified #16A34A badge
 *  - V4: Top editorial chapter/step bar + dedicated bottom sentence-case caption strip (zero UI overlap)
 *  - V5: Branded Deep Navy (#101B32) Intro Slate (with 4-step workflow diagram) & Recap Outro Card
 *  - A1: Scene-locked 48 kHz narration (zero cumulative transition drift)
 *  - A3: Restrained corporate ambient bed (-24 dBFS below narration)
 *  - A4 / A5: Restrained light UI clicks (strictly on real clicks), soft chapter whoosh, genuine success chime
 */
import React from "react";
import {
  AbsoluteFill,
  Audio,
  OffthreadVideo,
  Sequence,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { MHRMS_BRAND } from "./brand";
import { MasterTutorialProps, RecordedTakeTelemetry, TutorialSceneSpec } from "./types";
import {
  BrandIntroSlate,
  BrandOutroCard,
  DeliberateCursorOverlay,
  EditorialCalloutCard,
  GenuineVerifiedBadge,
  NavyAtmosphereBackground,
  SentenceCaptionBar,
  TopEditorialChapterBar,
  computeSmartFocusTransform,
} from "./ReusableAssets";

export function getTutorialSceneFrames(
  scene: TutorialSceneSpec,
  takes: Record<string, RecordedTakeTelemetry>
): number {
  const voFrames = scene.recommendedFrames30;
  if (scene.kind !== "take" || !scene.takeId) return voFrames;
  const take = takes[scene.takeId];
  if (!take) return voFrames;
  // Ensure we never cut before a genuine success state has been clearly shown for >= 2.2s
  const minForSuccess = take.successFrame ? take.successFrame + 66 : 0;
  // Never exceed recorded take length so video never freezes on last frame unintentionally
  return Math.min(take.totalFrames, Math.max(voFrames, minForSuccess));
}

const TutorialTakeStage: React.FC<{
  scene: TutorialSceneSpec;
  take?: RecordedTakeTelemetry;
  showCaptions: boolean;
  enableSfx: boolean;
}> = ({ scene, take, showCaptions, enableSfx }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();

  // Exact 16:9 viewport dimensions that leave dedicated non-overlapping top & bottom bars
  const vpW = showCaptions ? 1712 : 1792;
  const vpH = showCaptions ? 963 : 1008;
  const vpLeft = Math.round((1920 - vpW) / 2);

  // Subtle 8-frame dissolve in/out between chapters (calm, zero whip/bounce)
  const sceneOpacity =
    interpolate(frame, [0, 8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) *
    interpolate(frame, [durationInFrames - 8, durationInFrames], [1, 0], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });

  const cam = take
    ? computeSmartFocusTransform(frame, durationInFrames, take.zooms, vpW, vpH)
    : { scale: 1, tx: 0, ty: 0 };

  return (
    <NavyAtmosphereBackground>
      <AbsoluteFill style={{ opacity: sceneOpacity }}>
        {/* V4 Top: Editorial Step & Chapter Progress Bar (y = 0..54px — zero UI overlap) */}
        <TopEditorialChapterBar
          stepNumber={scene.stepNumber || 1}
          totalSteps={scene.totalSteps || 5}
          chapter={scene.chapter}
        />

        {/* V1 + V2 + V3: Crisp Flat 16:9 Application Stage (y = 54..1017px) */}
        <div
          style={{
            position: "absolute",
            top: 54,
            left: vpLeft,
            width: vpW,
            height: vpH,
            borderRadius: 12,
            overflow: "hidden",
            backgroundColor: "#FFFFFF",
            boxShadow: "0 22px 56px rgba(5, 10, 22, 0.52), 0 0 0 1px rgba(203, 213, 225, 0.22)",
          }}
        >
          {/* Synchronised SmartFocus Camera Wrapper (locks Video + Cursor + Click Ripples 1:1!) */}
          <div
            style={{
              width: vpW,
              height: vpH,
              position: "relative",
              transform: `translate(${cam.tx.toFixed(2)}px, ${cam.ty.toFixed(2)}px) scale(${cam.scale.toFixed(4)})`,
              transformOrigin: "center center",
            }}
          >
            {take && (
              <OffthreadVideo
                src={staticFile(take.videoFile)}
                muted
                style={{
                  width: vpW,
                  height: vpH,
                  objectFit: "fill",
                  display: "block",
                }}
              />
            )}

            {take && (
              <DeliberateCursorOverlay
                cursor={take.cursor}
                clicks={take.clicks}
                width={vpW}
                height={vpH}
              />
            )}
          </div>

          {/* V3: Concise Sentence-Case Editorial Callout (auto-dismisses cleanly) */}
          {scene.calloutTitle && scene.calloutBody && (
            <EditorialCalloutCard
              title={scene.calloutTitle}
              body={scene.calloutBody}
              showFrom={20}
              showUntil={145}
            />
          )}

          {/* V3: Genuine Verified Success State Badge (#16A34A Green — ONLY after real 100% completion!) */}
          {take?.successFrame !== undefined && (
            <GenuineVerifiedBadge startFrame={take.successFrame} />
          )}
        </div>

        {/* V4 Bottom: Sentence-Sized Accessible Caption Strip (y = 1018..1080px — zero UI overlap!) */}
        {showCaptions && (
          <div style={{ position: "absolute", bottom: 0, left: 0, right: 0 }}>
            <SentenceCaptionBar
              captions={scene.captions}
              highlights={scene.highlights}
              variant="landscape"
            />
          </div>
        )}

        {/* A1: Scene-Locked 48 kHz Narration */}
        <Audio src={staticFile(scene.voiceoverFile)} volume={1.0} />

        {/* A4 / A5: Restrained UI Sounds (strictly synced to real clicks & verified success) */}
        {enableSfx && (
          <>
            <Sequence from={0}>
              <Audio src={staticFile("sfx/whoosh-in.wav")} volume={0.14} />
            </Sequence>
            {take?.clicks.map((c, idx) => (
              <Sequence key={`${c.f}-${idx}`} from={Math.max(0, c.f)}>
                <Audio src={staticFile("sfx/click.wav")} volume={0.22} />
              </Sequence>
            ))}
            {take?.successFrame !== undefined && (
              <Sequence from={Math.max(0, take.successFrame)}>
                <Audio src={staticFile("sfx/chime.wav")} volume={0.32} />
              </Sequence>
            )}
          </>
        )}
      </AbsoluteFill>
    </NavyAtmosphereBackground>
  );
};

export const MasterTutorial16x9: React.FC<MasterTutorialProps> = ({
  scenes,
  takes,
  showCaptions,
  enableMusic,
  enableSfx,
}) => {
  const { durationInFrames } = useVideoConfig();

  let cursorFrame = 0;
  const timeline = scenes.map((sc) => {
    const dur = getTutorialSceneFrames(sc, takes);
    const start = cursorFrame;
    cursorFrame += dur;
    return { scene: sc, start, dur };
  });

  // A3: Dynamic ducking music bed (`audio-mixing` skill: breathes gently to 0.14 on intro/outro/pauses, ducks to 0.068 under speech)
  const musicVolume = (f: number) => {
    const fadeIn = interpolate(f, [0, 30], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
    const fadeOut = interpolate(f, [durationInFrames - 48, durationInFrames], [1, 0], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });
    const active = timeline.find((t) => f >= t.start && f < t.start + t.dur);
    let base = 0.072;
    if (active) {
      const localF = f - active.start;
      const speechEndF = Math.round(((active.scene.speechDurationMs + 350) / 1000) * 30);
      if (localF < 10 || localF > speechEndF) {
        base = 0.135;
      }
    }
    return base * fadeIn * fadeOut;
  };

  return (
    <AbsoluteFill style={{ backgroundColor: MHRMS_BRAND.colors.deepNavy }}>
      {enableMusic && <Audio src={staticFile("sfx/bgm-saas-bed.wav")} loop volume={musicVolume} />}

      {timeline.map(({ scene, start, dur }) => (
        <Sequence key={scene.id} from={start} durationInFrames={dur}>
          {scene.kind === "intro" ? (
            <AbsoluteFill>
              <BrandIntroSlate
                badge={scene.stepBadge}
                title={scene.chapter}
                subtitle={scene.subtitle || ""}
              />
              {showCaptions && (
                <div style={{ position: "absolute", bottom: 14, left: 0, right: 0 }}>
                  <SentenceCaptionBar
                    captions={scene.captions}
                    highlights={scene.highlights}
                    variant="landscape"
                  />
                </div>
              )}
              <Audio src={staticFile(scene.voiceoverFile)} volume={1.0} />
            </AbsoluteFill>
          ) : scene.kind === "outro" ? (
            <AbsoluteFill>
              <BrandOutroCard
                badge={scene.stepBadge}
                headline={scene.chapter}
                subtitle={scene.subtitle}
                variant="landscape"
              />
              {showCaptions && (
                <div style={{ position: "absolute", bottom: 14, left: 0, right: 0 }}>
                  <SentenceCaptionBar
                    captions={scene.captions}
                    highlights={scene.highlights}
                    variant="landscape"
                  />
                </div>
              )}
              <Audio src={staticFile(scene.voiceoverFile)} volume={1.0} />
              {enableSfx && (
                <Sequence from={4}>
                  <Audio src={staticFile("sfx/chime.wav")} volume={0.22} />
                </Sequence>
              )}
            </AbsoluteFill>
          ) : (
            <TutorialTakeStage
              scene={scene}
              take={scene.takeId ? takes[scene.takeId] : undefined}
              showCaptions={showCaptions}
              enableSfx={enableSfx}
            />
          )}
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};
