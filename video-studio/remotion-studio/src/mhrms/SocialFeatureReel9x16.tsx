/**
 * MasterHRMS 9:16 Social Feature Reel Composition (Skill v1.0 — Style C: Social Feature Reel)
 *
 * Designed for Instagram Reels, YouTube Shorts & LinkedIn Vertical (1080x1920 @ 30fps):
 *  - Immediate hook, one clear workflow story, real Native Mobile 30fps CFR live screen recordings
 *  - Approved MasterHRMS Deep Navy (#101B32) + Electric Blue (#2563EB) + Clean White (#F8FAFC) palette
 *  - Distortion-free front-facing mobile device frame with realistic status bar (never obscures app header)
 *  - Sentence-case captions in safe lower zone (above platform UI overlays, below mobile frame)
 */
import React from "react";
import {
  AbsoluteFill,
  Audio,
  OffthreadVideo,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { MHRMS_BRAND } from "./brand";
import { MHRMS_FONTS } from "./fonts";
import { RecordedTakeTelemetry, ReelSceneSpec, SocialReelProps } from "./types";
import {
  BrandOutroCard,
  DeliberateCursorOverlay,
  GenuineVerifiedBadge,
  NavyAtmosphereBackground,
  SentenceCaptionBar,
  StageKineticBanner,
  computeRackFocusState,
} from "./ReusableAssets";

export function getReelSceneFrames(
  scene: ReelSceneSpec,
  takes: Record<string, RecordedTakeTelemetry>
): number {
  const voFrames = scene.recommendedFrames30;
  if (scene.kind !== "mobile_take" || !scene.takeId) return voFrames;
  const take = takes[scene.takeId];
  if (!take) return voFrames;
  const minForSuccess = take.successFrame ? take.successFrame + 48 : 0;
  return Math.min(take.totalFrames, Math.max(voFrames, minForSuccess));
}

const MobileReelTakeStage: React.FC<{
  scene: ReelSceneSpec;
  take?: RecordedTakeTelemetry;
  showCaptions: boolean;
  enableSfx: boolean;
}> = ({ scene, take, showCaptions, enableSfx }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const headerP = spring({ frame, fps, config: MHRMS_BRAND.springs.restrained });
  const fade =
    interpolate(frame, [0, 4], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) *
    interpolate(frame, [durationInFrames - 4, durationInFrames], [1, 0], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });

  const hasStageBanner = Boolean(scene.stageTitle);
  const rack = computeRackFocusState(frame, take?.clicks || [], hasStageBanner, 24);
  const typedHeadlineCount = Math.min(
    scene.headline.length,
    Math.max(1, Math.floor((frame / 18) * scene.headline.length))
  );

  // `vertical-shorts` Safe-Zone Sizing:
  // Top >= 110px clear, Bottom >= 380px clear, Right >= 110px clear for Reels/Shorts action icons!
  // Exact 390:844 aspect ratio -> 446 x 965 web viewport + 42px status bar = 446 x 1007 inner OLED
  const screenW = 446;
  const webH = 965;
  const statusH = 42;
  const bezel = 12;

  return (
    <NavyAtmosphereBackground>
      <AbsoluteFill style={{ opacity: fade }}>
        {/* Upper Safe-Zone Editorial Hook / Step Header (y = 112..290px) */}
        <div
          style={{
            position: "absolute",
            top: 112,
            left: 64,
            right: 84,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 12,
            textAlign: "center",
            opacity: headerP,
            transform: `translateY(${interpolate(headerP, [0, 1], [12, 0])}px)`,
          }}
        >
          <span
            style={{
              fontFamily: MHRMS_FONTS.body,
              fontSize: 17,
              fontWeight: 700,
              letterSpacing: "0.08em",
              padding: "6px 16px",
              borderRadius: 999,
              backgroundColor: MHRMS_BRAND.colors.electricBlue,
              color: MHRMS_BRAND.colors.cleanWhite,
            }}
          >
            {scene.stepBadge}
          </span>
          <div
            style={{
              fontFamily: MHRMS_FONTS.title,
              fontSize: 44,
              fontWeight: 800,
              lineHeight: 1.14,
              letterSpacing: "-0.02em",
              color: MHRMS_BRAND.colors.cleanWhite,
              maxWidth: 880,
            }}
          >
            {scene.headline.slice(0, typedHeadlineCount)}
            {typedHeadlineCount < scene.headline.length && (
              <span style={{ color: MHRMS_BRAND.colors.electricBlueLight }}>|</span>
            )}
          </div>
        </div>

        {/* Center Distortion-Free Native Mobile Live Recording Frame (y = 304..1335px) */}
        <div
          style={{
            position: "absolute",
            top: 304,
            left: 0,
            right: 24, // Slight left balance so right-edge Reels Like/Share column has >= 285px margin!
            display: "flex",
            justifyContent: "center",
          }}
        >
          <div
            style={{
              width: screenW + bezel * 2,
              height: webH + statusH + bezel * 2,
              padding: bezel,
              borderRadius: 48,
              backgroundColor: "#1B2845",
              border: `2px solid rgba(203, 213, 225, 0.28)`,
              boxShadow: "0 30px 76px rgba(4, 9, 20, 0.65)",
              position: "relative",
            }}
          >
            <div
              style={{
                width: screenW,
                height: webH + statusH,
                borderRadius: 36,
                overflow: "hidden",
                backgroundColor: "#FFFFFF",
                display: "flex",
                flexDirection: "column",
                position: "relative",
              }}
            >
              {/* Clean Mobile Status Bar (keeps hardware notch cleanly ABOVE web app navbar!) */}
              <div
                style={{
                  height: statusH,
                  width: "100%",
                  backgroundColor: "#FFFFFF",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "2px 26px 0 28px",
                  flexShrink: 0,
                  borderBottom: "1px solid rgba(15, 23, 42, 0.05)",
                }}
              >
                <span
                  style={{
                    fontFamily: MHRMS_FONTS.title,
                    fontSize: 15,
                    fontWeight: 700,
                    color: "#0F172A",
                  }}
                >
                  9:41
                </span>
                <div
                  style={{
                    width: 110,
                    height: 26,
                    borderRadius: 99,
                    backgroundColor: "#0B1324",
                  }}
                />
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <svg width="16" height="11" viewBox="0 0 17 12" fill="none">
                    <rect x="0" y="7" width="3" height="5" rx="1" fill="#0F172A" />
                    <rect x="4.5" y="5" width="3" height="7" rx="1" fill="#0F172A" />
                    <rect x="9" y="2.5" width="3" height="9.5" rx="1" fill="#0F172A" />
                    <rect x="13.5" y="0" width="3" height="12" rx="1" fill="#0F172A" />
                  </svg>
                  <svg width="22" height="11" viewBox="0 0 24 12" fill="none">
                    <rect x="0.75" y="0.75" width="19.5" height="10.5" rx="2.75" stroke="#0F172A" strokeWidth="1.4" />
                    <rect x="2.6" y="2.6" width="15.8" height="6.8" rx="1.4" fill="#0F172A" />
                  </svg>
                </div>
              </div>

              {/* Live 30.00 FPS Native Mobile Recording + On-Tap Blur-to-Focus + Electric Blue Ripple */}
              <div
                style={{
                  width: screenW,
                  height: webH,
                  position: "relative",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    width: screenW,
                    height: webH,
                    position: "relative",
                    filter: rack.blurPx > 0.12 ? `blur(${rack.blurPx.toFixed(2)}px)` : "none",
                  }}
                >
                  {take && (
                    <OffthreadVideo
                      src={staticFile(take.videoFile)}
                      muted
                      style={{
                        width: screenW,
                        height: webH,
                        objectFit: "fill",
                        display: "block",
                      }}
                    />
                  )}
                  {take && (
                    <DeliberateCursorOverlay
                      cursor={take.cursor}
                      clicks={take.clicks}
                      width={screenW}
                      height={webH}
                      isTouch
                    />
                  )}
                </div>

                {scene.stageTitle && (
                  <StageKineticBanner
                    stepBadge={scene.stepBadge}
                    stageTitle={scene.stageTitle}
                    holdFrames={24}
                    variant="vertical"
                  />
                )}
              </div>
            </div>

            {take?.successFrame !== undefined && (
              <GenuineVerifiedBadge
                startFrame={take.successFrame}
                label={take.verifiedLabel || "Verified: Live"}
              />
            )}
          </div>
        </div>

        {/* Lower Safe-Zone Sentence-Case Captions (`vertical-shorts` skill: >= 380px bottom clear & >= 110px right clear!) */}
        {showCaptions && (
          <div
            style={{
              position: "absolute",
              bottom: 385,
              left: 56,
              right: 112,
              display: "flex",
              justifyContent: "center",
              zIndex: 40,
            }}
          >
            <SentenceCaptionBar
              captions={scene.captions}
              highlights={scene.highlights}
              variant="vertical"
            />
          </div>
        )}

        {/* A1: Scene-Locked 48 kHz Narration */}
        <Audio src={staticFile(scene.voiceoverFile)} volume={1.0} />

        {/* A4: Restrained UI Tap & Success Sounds */}
        {enableSfx && (
          <>
            <Sequence from={0}>
              <Audio src={staticFile("sfx/whoosh-in.wav")} volume={0.14} />
            </Sequence>
            {take?.clicks.map((c, idx) => (
              <Sequence key={`${c.f}-${idx}`} from={Math.max(0, c.f)}>
                <Audio src={staticFile("sfx/click.wav")} volume={0.2} />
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

export const SocialFeatureReel9x16: React.FC<SocialReelProps> = ({
  scenes,
  takes,
  outroPreviewImage,
  showCaptions,
  enableMusic,
  enableSfx,
}) => {
  const { durationInFrames } = useVideoConfig();

  let cursorFrame = 0;
  const timeline = scenes.map((sc) => {
    const dur = getReelSceneFrames(sc, takes);
    const start = cursorFrame;
    cursorFrame += dur;
    return { scene: sc, start, dur };
  });

  const musicVolume = (f: number) => {
    const fadeIn = interpolate(f, [0, 20], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
    const fadeOut = interpolate(f, [durationInFrames - 36, durationInFrames], [1, 0], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });
    return 0.08 * fadeIn * fadeOut;
  };

  return (
    <AbsoluteFill style={{ backgroundColor: MHRMS_BRAND.colors.deepNavy }}>
      {enableMusic && <Audio src={staticFile("sfx/bgm-saas-bed.wav")} loop volume={musicVolume} />}

      {timeline.map(({ scene, start, dur }) => (
        <Sequence key={scene.id} from={start} durationInFrames={dur}>
          {scene.kind === "outro" ? (
            <AbsoluteFill>
              <BrandOutroCard
                badge={scene.stepBadge}
                headline={scene.headline}
                subtitle={scene.subtitle}
                previewImage={outroPreviewImage}
                variant="vertical"
              />
              {showCaptions && (
                <div
                  style={{
                    position: "absolute",
                    bottom: 385,
                    left: 56,
                    right: 112,
                    display: "flex",
                    justifyContent: "center",
                  }}
                >
                  <SentenceCaptionBar
                    captions={scene.captions}
                    highlights={scene.highlights}
                    variant="vertical"
                  />
                </div>
              )}
              <Audio src={staticFile(scene.voiceoverFile)} volume={1.0} />
              {enableSfx && (
                <Sequence from={3}>
                  <Audio src={staticFile("sfx/chime.wav")} volume={0.24} />
                </Sequence>
              )}
            </AbsoluteFill>
          ) : (
            <MobileReelTakeStage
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
