import React from "react";
import {
  AbsoluteFill,
  Audio,
  Easing,
  Img,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { TransitionSeries, springTiming } from "@remotion/transitions";
import { slide } from "@remotion/transitions/slide";
import { fade } from "@remotion/transitions/fade";
import { THEME } from "../theme";
import { CinematicV2Props } from "./CinematicYoutube";
import { StudioCanvas } from "../components/StudioCanvas";
import { IPhone15ProMockup } from "../components/DeviceMockups";
import {
  FeatureCalloutChip,
  KineticHeadline,
  ProvisionCounterBadge,
} from "../components/KineticPrimitives";
import { KaraokeCaptions } from "../components/HudAndCaptions";

const EASE_OUT = Easing.bezier(0.16, 1, 0.3, 1);
const EASE_IN_OUT = Easing.bezier(0.42, 0, 0.2, 1);

/**
 * Scene 1: Native Mobile Hook — 3D Titanium iPhone 15 Pro swings in on Frame 0!
 */
const MobileHookScene: React.FC<{ shotsBase: string }> = ({ shotsBase }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const enter = spring({ frame, fps, config: THEME.springs.snappy });

  const rotY = interpolate(frame, [0, durationInFrames], [22, -6], { easing: EASE_OUT, extrapolateRight: "clamp" });
  const rotX = interpolate(frame, [0, durationInFrames], [10, 2], { easing: EASE_OUT, extrapolateRight: "clamp" });
  const swapF = Math.round(durationInFrames * 0.55);
  const showLogin = frame < swapF;

  return (
    <StudioCanvas variant="vertical">
      <div
        style={{
          position: "absolute",
          top: 95,
          left: 48,
          right: 48,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 16,
          zIndex: 30,
        }}
      >
        <FeatureCalloutChip stepTag="MOBILE" label="MasterHRMS Onboarding" delay={2} size="lg" />
        <KineticHeadline
          fontSize={72}
          delay={5}
          lines={[
            { text: "Launch Your HRMS" },
            { text: "In 60 Seconds", accent: true },
          ]}
        />
      </div>

      <div
        style={{
          position: "absolute",
          top: 392,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "center",
          zIndex: 20,
        }}
      >
        <IPhone15ProMockup
          src={`${shotsBase}/${showLogin ? "mobile_01_login.png" : "mobile_02_personal_view.png"}`}
          screenWidth={472}
          screenHeight={1040}
          rotateY={rotY}
          rotateX={rotX}
          scale={interpolate(enter, [0, 1], [0.88, 1.0])}
          showSheen
        />
      </div>
    </StudioCanvas>
  );
};

/**
 * Scene 2: Native Mobile Personal Scroll -> Regional Locale, Currency & Timezone!
 */
const MobileSetupScene: React.FC<{ shotsBase: string }> = ({ shotsBase }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const mid = Math.round(durationInFrames * 0.45);
  const inCompany = frame >= mid;

  const swap = spring({ frame: Math.max(0, frame - mid), fps, config: THEME.springs.snappy });
  const scrollPersonal = interpolate(frame, [8, mid - 8], [0, 560], {
    easing: EASE_IN_OUT,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <StudioCanvas variant="vertical">
      <div
        style={{
          position: "absolute",
          top: 96,
          left: 48,
          right: 48,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 14,
          zIndex: 30,
        }}
      >
        <FeatureCalloutChip
          key={inCompany ? "c-chip" : "p-chip"}
          stepTag={inCompany ? "STEP 2" : "STEP 1"}
          label={inCompany ? "Currency, Timezone & Format" : "Owner Profile & Live Card"}
          delay={inCompany ? mid : 0}
          size="lg"
        />
        <KineticHeadline
          key={inCompany ? "c-head" : "p-head"}
          fontSize={62}
          delay={inCompany ? mid + 2 : 3}
          lines={[
            { text: inCompany ? "Regional Locale" : "Instant Admin" },
            { text: inCompany ? "& Live Preview" : "Mobile Setup", accent: true },
          ]}
        />
      </div>

      <div
        style={{
          position: "absolute",
          top: 392,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "center",
          zIndex: 20,
        }}
      >
        <IPhone15ProMockup
          src={`${shotsBase}/${inCompany ? "mobile_04_company_locale.png" : "mobile_02_personal.png"}`}
          screenWidth={472}
          screenHeight={1040}
          isFullPage={!inCompany}
          scrollY={inCompany ? 0 : scrollPersonal}
          rotateY={inCompany ? interpolate(swap, [0, 1], [-14, 0]) : 0}
          scale={inCompany ? interpolate(swap, [0, 1], [0.96, 1.0]) : 1.0}
          showSheen={inCompany}
        />
      </div>
    </StudioCanvas>
  );
};

/**
 * Scene 3: Live 100% Provisioning Payoff inside Native Mobile Frame!
 */
const MobileInitScene: React.FC<{ shotsBase: string }> = ({ shotsBase }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const doneF = Math.round(durationInFrames * 0.45);
  const isDone = frame >= doneF;
  const pop = spring({ frame: Math.max(0, frame - doneF), fps, config: THEME.springs.pop });

  return (
    <StudioCanvas variant="vertical">
      <div
        style={{
          position: "absolute",
          top: 92,
          left: 48,
          right: 48,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 16,
          zIndex: 35,
        }}
      >
        <FeatureCalloutChip stepTag="STEP 3" label="Live Server Provisioning" delay={0} size="lg" />
        <ProvisionCounterBadge
          targetPct={100}
          startFrame={4}
          durationFrames={Math.max(18, doneF - 6)}
          done={isDone}
        />
      </div>

      <div
        style={{
          position: "absolute",
          top: 392,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "center",
          zIndex: 20,
        }}
      >
        <IPhone15ProMockup
          src={`${shotsBase}/${isDone ? "mobile_06_init_complete.png" : "mobile_05_init_running.png"}`}
          screenWidth={472}
          screenHeight={1040}
          scale={isDone ? interpolate(pop, [0, 1], [0.96, 1.02]) : 0.99}
          showSheen={isDone}
        />
      </div>
    </StudioCanvas>
  );
};

/**
 * Scene 4: Native Mobile Welcome -> Guided App Tour -> Live Dashboard -> Dual Floating iPhones Finale!
 */
const MobileTourFinaleScene: React.FC<{ shotsBase: string }> = ({ shotsBase }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const tour1F = Math.round(durationInFrames * 0.22);
  const tour2F = Math.round(durationInFrames * 0.42);
  const dashF = Math.round(durationInFrames * 0.57);
  const finaleF = Math.round(durationInFrames * 0.74);

  if (frame >= finaleF) {
    const p = spring({ frame: frame - finaleF, fps, config: THEME.springs.snappy });
    const ctaP = spring({ frame: Math.max(0, frame - finaleF - 14), fps, config: THEME.springs.pop });

    return (
      <StudioCanvas variant="vertical">
        <div
          style={{
            position: "absolute",
            top: 135,
            left: 52,
            right: 52,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 20,
            zIndex: 40,
          }}
        >
          <Img
            src={staticFile("brand/white-logo.png")}
            style={{
              height: 76,
              width: "auto",
              opacity: p,
              transform: `translateY(${interpolate(p, [0, 1], [20, 0])}px)`,
            }}
          />
          <KineticHeadline
            fontSize={68}
            delay={finaleF + 3}
            lines={[
              { text: "Built for Modern" },
              { text: "HR Teams.", accent: true },
            ]}
          />
          <div
            style={{
              opacity: ctaP,
              transform: `scale(${interpolate(ctaP, [0, 1], [0.85, 1])})`,
              padding: "16px 38px",
              borderRadius: 999,
              background: `linear-gradient(135deg, ${THEME.colors.primary} 0%, ${THEME.colors.primaryDeep} 100%)`,
              boxShadow: "0 16px 48px rgba(134, 79, 254, 0.5)",
              color: "#ffffff",
              fontSize: 26,
              fontWeight: 800,
            }}
          >
            Tenant · HR · Employee
          </div>
        </div>

        {/* Dual Angled 3D Titanium iPhones Finale */}
        <div
          style={{
            position: "absolute",
            top: 645,
            left: 0,
            right: 0,
            display: "flex",
            justifyContent: "center",
            zIndex: 20,
          }}
        >
          <div style={{ position: "absolute", transform: `translateX(${interpolate(p, [0, 1], [-40, -172])}px) translateY(55px)` }}>
            <IPhone15ProMockup
              src={`${shotsBase}/mobile_08_tour_step1.png`}
              screenWidth={392}
              screenHeight={866}
              rotateY={18}
              rotateZ={-7}
              scale={0.94}
            />
          </div>
          <div style={{ position: "absolute", transform: `translateX(${interpolate(p, [0, 1], [40, 168])}px) translateY(15px)` }}>
            <IPhone15ProMockup
              src={`${shotsBase}/mobile_11_dashboard.png`}
              screenWidth={402}
              screenHeight={888}
              rotateY={-16}
              rotateZ={6}
              scale={0.98}
              showSheen
            />
          </div>
        </div>
      </StudioCanvas>
    );
  }

  const stage = frame < tour1F ? 0 : frame < tour2F ? 1 : frame < dashF ? 2 : 3;
  const subStart = stage === 0 ? 0 : stage === 1 ? tour1F : stage === 2 ? tour2F : dashF;
  const p = spring({ frame: Math.max(0, frame - subStart), fps, config: THEME.springs.snappy });

  const stageCfg = [
    { shot: "mobile_07_welcome.png", tag: "WELCOME", label: "Ready to Launch", top: "Welcome To", accent: "MasterHRMS", full: false },
    { shot: "mobile_08_tour_step1.png", tag: "APP TOUR", label: "Interactive Guided Tour", top: "Guided Mobile", accent: "Spotlight Tour", full: false },
    { shot: "mobile_09_tour_step2.png", tag: "ROLE SWITCH", label: "Tenant · HR · Employee", top: "Dynamic Role", accent: "Switcher", full: false },
    { shot: "mobile_11_dashboard_full.png", tag: "LIVE APP", label: "Mobile Command Center", top: "Your Whole Team", accent: "In Your Pocket", full: true },
  ][stage];

  const scrollDash =
    stage === 3
      ? interpolate(frame, [dashF, finaleF], [0, 520], { easing: EASE_IN_OUT, extrapolateRight: "clamp" })
      : 0;

  return (
    <StudioCanvas variant="vertical">
      <div
        style={{
          position: "absolute",
          top: 96,
          left: 48,
          right: 48,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 14,
          zIndex: 30,
        }}
      >
        <FeatureCalloutChip
          key={`t-chip-${stage}`}
          stepTag={stageCfg.tag}
          label={stageCfg.label}
          delay={subStart}
          size="lg"
        />
        <KineticHeadline
          key={`t-head-${stage}`}
          fontSize={62}
          delay={subStart + 2}
          lines={[
            { text: stageCfg.top },
            { text: stageCfg.accent, accent: true },
          ]}
        />
      </div>

      <div
        style={{
          position: "absolute",
          top: 392,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "center",
          zIndex: 20,
        }}
      >
        <IPhone15ProMockup
          src={`${shotsBase}/${stageCfg.shot}`}
          screenWidth={472}
          screenHeight={1040}
          isFullPage={stageCfg.full}
          scrollY={scrollDash}
          rotateY={interpolate(p, [0, 1], [stage % 2 === 0 ? 10 : -10, 0])}
          scale={interpolate(p, [0, 1], [0.96, 1.0])}
          showSheen={stage === 1}
        />
      </div>
    </StudioCanvas>
  );
};

export const NativeMobileReel: React.FC<CinematicV2Props> = ({
  shotsBase,
  voiceoverFile,
  captions,
  beats,
  totalDurationMs,
  enableBgm = true,
  enableSfx = true,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const currentTimeMs = (frame / fps) * 1000;
  const transF = 14; // ultra-snappy 0.23s reel whip @ 60fps

  const beatDur = (idx: number, fallbackSec: number) => {
    const b = beats[idx];
    if (!b) return Math.round(fps * fallbackSec);
    const next = beats[idx + 1];
    const spanMs = next ? next.startMs - b.startMs : totalDurationMs - b.startMs + 2400;
    return Math.max(Math.round(fps * 3.2), Math.round((spanMs / 1000) * fps) + transF);
  };

  const d1 = beatDur(0, 4.5);
  const d2 = beatDur(1, 5.8);
  const d3 = beatDur(2, 4.4);
  const d4 = Math.max(Math.round(fps * 7.2), beatDur(3, 8.2));

  const cut1 = d1 - transF;
  const cut2 = cut1 + d2 - transF;
  const cut3 = cut2 + d3 - transF;
  const initDoneF = cut2 + Math.round(d3 * 0.45);

  const bgmVol = (f: number) => {
    const fadeIn = interpolate(f, [0, 20], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
    const fadeOut = interpolate(f, [durationInFrames - 45, durationInFrames], [1, 0], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });
    const speaking = f < durationInFrames - Math.round(fps * 1.8);
    return (speaking ? 0.12 : 0.26) * fadeIn * fadeOut;
  };

  return (
    <AbsoluteFill>
      <TransitionSeries>
        <TransitionSeries.Sequence durationInFrames={d1}>
          <MobileHookScene shotsBase={shotsBase} />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          presentation={slide({ direction: "from-bottom" })}
          timing={springTiming({ config: { damping: 200 }, durationInFrames: transF })}
        />

        <TransitionSeries.Sequence durationInFrames={d2}>
          <MobileSetupScene shotsBase={shotsBase} />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          presentation={slide({ direction: "from-right" })}
          timing={springTiming({ config: { damping: 200 }, durationInFrames: transF })}
        />

        <TransitionSeries.Sequence durationInFrames={d3}>
          <MobileInitScene shotsBase={shotsBase} />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          presentation={fade()}
          timing={springTiming({ config: { damping: 200 }, durationInFrames: transF })}
        />

        <TransitionSeries.Sequence durationInFrames={d4}>
          <MobileTourFinaleScene shotsBase={shotsBase} />
        </TransitionSeries.Sequence>
      </TransitionSeries>

      {/* Lower Safe-Zone Bold Reels/Shorts Pop Captions (below iPhone, above IG/Shorts buttons!) */}
      {frame < cut3 + Math.round(d4 * 0.74) && (
        <div
          style={{
            position: "absolute",
            bottom: 225,
            left: 44,
            right: 44,
            display: "flex",
            justifyContent: "center",
            zIndex: 65,
            pointerEvents: "none",
          }}
        >
          <KaraokeCaptions captions={captions} currentTimeMs={currentTimeMs} variant="vertical" />
        </div>
      )}

      {/* Audio Stack: Energetic VO + Ducked BGM + Beat-Synced Impacts/Whooshes */}
      {enableBgm && <Audio src={staticFile("sfx/bgm-saas-bed.wav")} loop volume={bgmVol} />}
      <Audio src={staticFile(voiceoverFile)} volume={1.0} />

      {enableSfx && (
        <>
          <Sequence from={2}>
            <Audio src={staticFile("sfx/bass-hit.wav")} volume={0.46} />
          </Sequence>
          {[cut1, cut2, cut3].map((cf) => (
            <Sequence key={cf} from={Math.max(0, cf - 6)}>
              <Audio src={staticFile("sfx/transition.wav")} volume={0.34} />
            </Sequence>
          ))}
          <Sequence from={Math.max(0, initDoneF - 42)}>
            <Audio src={staticFile("sfx/riser.wav")} volume={0.28} />
          </Sequence>
          <Sequence from={Math.max(0, initDoneF)}>
            <Audio src={staticFile("sfx/chime.wav")} volume={0.48} />
          </Sequence>
          <Sequence from={Math.max(0, cut3 + Math.round(d4 * 0.74))}>
            <Audio src={staticFile("sfx/bass-hit.wav")} volume={0.4} />
          </Sequence>
        </>
      )}
    </AbsoluteFill>
  );
};
