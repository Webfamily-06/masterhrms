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
import { wipe } from "@remotion/transitions/wipe";
import { THEME } from "../theme";
import { BeatTiming, WordCaption } from "../types";
import { StudioCanvas } from "../components/StudioCanvas";
import { MacStudioWindow } from "../components/DeviceMockups";
import {
  FeatureCalloutChip,
  KineticHeadline,
  ProvisionCounterBadge,
} from "../components/KineticPrimitives";
import { KaraokeCaptions } from "../components/HudAndCaptions";

export interface CinematicV2Props {
  shotsBase: string;
  voiceoverFile: string;
  captions: WordCaption[];
  beats: BeatTiming[];
  totalDurationMs: number;
  enableBgm?: boolean;
  enableSfx?: boolean;
}

const EASE_OUT = Easing.bezier(0.16, 1, 0.3, 1);
const EASE_IN_OUT = Easing.bezier(0.42, 0, 0.2, 1);

/**
 * Scene 1: Zero-Fluff Frame-0 Hero Hook (Linear + Apple Keynote Style)
 * Immediate movement in Frame 0: bold kinetic statement + 3D grazing flyover of Live Dashboard!
 */
const HookScene: React.FC<{ shotsBase: string }> = ({ shotsBase }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const enter = spring({ frame, fps, config: THEME.springs.gentle });
  const rotY = interpolate(frame, [0, durationInFrames], [-14, -4], { easing: EASE_OUT, extrapolateRight: "clamp" });
  const rotX = interpolate(frame, [0, durationInFrames], [6, 2], { easing: EASE_OUT, extrapolateRight: "clamp" });
  const scale = interpolate(frame, [0, durationInFrames], [0.94, 1.02], { easing: EASE_OUT, extrapolateRight: "clamp" });

  return (
    <StudioCanvas variant="landscape">
      <AbsoluteFill
        style={{
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0 76px",
          gap: 36,
        }}
      >
        {/* Left: Crisp Apple Kinetic Headline */}
        <div style={{ width: 610, flexShrink: 0, display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 24, zIndex: 20 }}>
          <div style={{ opacity: enter, transform: `translateY(${interpolate(enter, [0, 1], [16, 0])}px)` }}>
            <Img src={staticFile("brand/white-logo.png")} style={{ height: 56, width: "auto" }} />
          </div>
          <KineticHeadline
            align="left"
            fontSize={76}
            delay={4}
            lines={[
              { text: "Enterprise HR." },
              { text: "Live in Seconds.", accent: true },
            ]}
          />
          <FeatureCalloutChip stepTag="NEW" label="Standalone Onboarding + App Tour" delay={18} />
        </div>

        {/* Right: Dramatic 3D Perspective Hero Dashboard Card */}
        <div style={{ zIndex: 10 }}>
          <MacStudioWindow
            src={`${shotsBase}/desktop_11_dashboard.png`}
            width={1060}
            height={596}
            rotateX={rotX}
            rotateY={rotY}
            scale={scale}
            showSheen
            opacity={enter}
          />
        </div>
      </AbsoluteFill>
    </StudioCanvas>
  );
};

/**
 * Scene 2: Login -> Personal Profile (3D Graze Transition + Live Preview Focus)
 */
const PersonalScene: React.FC<{ shotsBase: string }> = ({ shotsBase }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const switchF = Math.round(durationInFrames * 0.34);

  const isSecond = frame >= switchF;
  const pEnter = spring({ frame, fps, config: THEME.springs.camera });
  const pSwap = spring({ frame: Math.max(0, frame - switchF), fps, config: THEME.springs.snappy });

  const zoom = isSecond
    ? interpolate(frame, [switchF, durationInFrames], [1.0, 1.035], { easing: EASE_IN_OUT, extrapolateRight: "clamp" })
    : interpolate(frame, [0, switchF], [1.0, 1.035], { easing: EASE_OUT, extrapolateRight: "clamp" });

  const rotY = isSecond
    ? interpolate(pSwap, [0, 1], [8, 0], { extrapolateRight: "clamp" })
    : interpolate(pEnter, [0, 1], [-8, -1], { extrapolateRight: "clamp" });

  return (
    <StudioCanvas variant="landscape">
      <div style={{ position: "absolute", top: 34, left: 64, zIndex: 30 }}>
        <FeatureCalloutChip
          key={isSecond ? "p2" : "p1"}
          stepTag="01 · IDENTITY"
          label={isSecond ? "Administrator Profile & Live Preview" : "Workspace Owner Sign In"}
          delay={isSecond ? switchF : 2}
        />
      </div>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingTop: 28, paddingBottom: 64 }}>
        <MacStudioWindow
          src={`${shotsBase}/${isSecond ? "desktop_02_personal.png" : "desktop_01_login.png"}`}
          width={1500}
          height={844}
          rotateY={rotY}
          rotateX={isSecond ? 0 : 1.5}
          innerScale={zoom}
          showSheen={isSecond}
          urlLabel={isSecond ? "apexnova.masterhrms.com/onboarding/personal-profile" : "app.masterhrms.com/login"}
        />
      </AbsoluteFill>
    </StudioCanvas>
  );
};

/**
 * Scene 3: Company Profile -> Regional Currency, Date/Time & Working Days
 */
const CompanyScene: React.FC<{ shotsBase: string }> = ({ shotsBase }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const mid = Math.round(durationInFrames * 0.42);
  const inLocale = frame >= mid;

  const swap = spring({ frame: Math.max(0, frame - mid), fps, config: THEME.springs.snappy });
  const zoom = inLocale
    ? interpolate(frame, [mid, durationInFrames], [1.0, 1.045], { easing: EASE_IN_OUT, extrapolateRight: "clamp" })
    : interpolate(frame, [0, mid], [1.0, 1.035], { easing: EASE_OUT, extrapolateRight: "clamp" });

  return (
    <StudioCanvas variant="landscape">
      <div style={{ position: "absolute", top: 34, left: 64, zIndex: 30 }}>
        <FeatureCalloutChip
          key={inLocale ? "c2" : "c1"}
          stepTag="02 · WORKSPACE"
          label={inLocale ? "Currency, Timezone & Working Days" : "Brand Matrix & Company Identity"}
          delay={inLocale ? mid : 2}
        />
      </div>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingTop: 28, paddingBottom: 64 }}>
        <MacStudioWindow
          src={`${shotsBase}/${inLocale ? "desktop_04_company_locale.png" : "desktop_03_company_top.png"}`}
          width={1500}
          height={844}
          rotateX={inLocale ? interpolate(swap, [0, 1], [5, 0]) : 0}
          innerScale={zoom}
          showSheen={!inLocale}
          urlLabel="apexnova.masterhrms.com/onboarding/company-profile"
        />
      </AbsoluteFill>
    </StudioCanvas>
  );
};

/**
 * Scene 4: Payoff Beat — Live Server Provisioning (0% -> 100% + Glow Burst!)
 */
const ProvisionScene: React.FC<{ shotsBase: string }> = ({ shotsBase }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const completeF = Math.round(durationInFrames * 0.48);
  const isDone = frame >= completeF;

  const pop = spring({ frame: Math.max(0, frame - completeF), fps, config: THEME.springs.pop });
  const scale = isDone
    ? interpolate(pop, [0, 1], [0.97, 1.02])
    : interpolate(frame, [0, completeF], [0.97, 1.0], { easing: EASE_OUT, extrapolateRight: "clamp" });

  return (
    <StudioCanvas variant="landscape">
      <div style={{ position: "absolute", top: 34, left: 64, zIndex: 30 }}>
        <FeatureCalloutChip stepTag="03 · LIVE SYNC" label="Real-Time Server Provisioning" delay={2} />
      </div>

      {/* Floating 0% -> 100% Counter Payoff Card Top-Right */}
      <div style={{ position: "absolute", top: 26, right: 64, zIndex: 40 }}>
        <ProvisionCounterBadge
          targetPct={100}
          startFrame={6}
          durationFrames={Math.max(20, completeF - 8)}
          done={isDone}
        />
      </div>

      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingTop: 34, paddingBottom: 64 }}>
        <MacStudioWindow
          src={`${shotsBase}/${isDone ? "desktop_06_init_complete.png" : "desktop_05_init_running.png"}`}
          width={1500}
          height={844}
          scale={scale}
          innerScale={isDone ? 1.025 : 1.0}
          showSheen={isDone}
          urlLabel="apexnova.masterhrms.com/onboarding/initializing"
        />
      </AbsoluteFill>
    </StudioCanvas>
  );
};

/**
 * Scene 5: Welcome Launchpad -> Guided Product Tour Rapid Spotlight Showcase
 */
const TourScene: React.FC<{ shotsBase: string }> = ({ shotsBase }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const t1 = Math.round(durationInFrames * 0.28);
  const t2 = Math.round(durationInFrames * 0.56);
  const t3 = Math.round(durationInFrames * 0.78);

  const stage = frame < t1 ? 0 : frame < t2 ? 1 : frame < t3 ? 2 : 3;
  const shots = [
    { file: "desktop_07_welcome.png", label: "Welcome Launchpad · Start Guided Tour", url: "apexnova.masterhrms.com/onboarding/welcome", zoom: 1.02 },
    { file: "desktop_08_tour_step1.png", label: "Guided Tour · Dashboard Overview", url: "apexnova.masterhrms.com/tenant/dashboard?tour=1", zoom: 1.02 },
    { file: "desktop_09_tour_step2.png", label: "Guided Tour · Dynamic Role Switcher", url: "apexnova.masterhrms.com/tenant/dashboard?tour=1", zoom: 1.03 },
    { file: "desktop_10_tour_step5.png", label: "Guided Tour · Attendance & Leave Modules", url: "apexnova.masterhrms.com/tenant/dashboard?tour=1", zoom: 1.03 },
  ];
  const active = shots[stage];
  const stageStart = stage === 0 ? 0 : stage === 1 ? t1 : stage === 2 ? t2 : t3;
  const p = spring({ frame: Math.max(0, frame - stageStart), fps, config: THEME.springs.snappy });

  return (
    <StudioCanvas variant="landscape">
      <div style={{ position: "absolute", top: 34, left: 64, zIndex: 30 }}>
        <FeatureCalloutChip key={`yt-t-${stage}`} stepTag="04 · APP TOUR" label={active.label} delay={stageStart} />
      </div>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingTop: 28, paddingBottom: 64 }}>
        <MacStudioWindow
          src={`${shotsBase}/${active.file}`}
          width={1500}
          height={844}
          rotateY={interpolate(p, [0, 1], [stage % 2 === 0 ? -4 : 4, 0])}
          scale={interpolate(p, [0, 1], [0.975, 1])}
          innerScale={active.zoom}
          showSheen={stage === 0}
          urlLabel={active.url}
        />
      </AbsoluteFill>
    </StudioCanvas>
  );
};

/**
 * Scene 6: Live Command Center Showcase -> Apple Keynote 3D Fan-Out Finale + Wordmark Hold >= 1.5s (R1 & Q8)
 */
const FinaleScene: React.FC<{ shotsBase: string }> = ({ shotsBase }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const lockupF = Math.round(durationInFrames * 0.44);

  if (frame < lockupF) {
    const enter = spring({ frame, fps, config: THEME.springs.snappy });
    const zoom = interpolate(frame, [0, lockupF], [1.03, 1.0], { easing: EASE_OUT, extrapolateRight: "clamp" });
    return (
      <StudioCanvas variant="landscape">
        <div style={{ position: "absolute", top: 34, left: 64, zIndex: 30 }}>
          <FeatureCalloutChip stepTag="05 · LIVE COMMAND CENTER" label="Tenant · HR · Employee Unified" delay={2} />
        </div>
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingTop: 28, paddingBottom: 64 }}>
          <MacStudioWindow
            src={`${shotsBase}/desktop_11_dashboard.png`}
            width={1500}
            height={844}
            rotateY={interpolate(enter, [0, 1], [-6, 0])}
            scale={interpolate(enter, [0, 1], [0.96, 1])}
            innerScale={zoom}
            showSheen
            urlLabel="apexnova.masterhrms.com/tenant/dashboard"
          />
        </AbsoluteFill>
      </StudioCanvas>
    );
  }

  const lf = frame - lockupF;
  const fan = spring({ frame: lf, fps, config: THEME.springs.gentle });
  const logoS = spring({ frame: Math.max(0, lf - 6), fps, config: THEME.springs.snappy });
  const ctaS = spring({ frame: Math.max(0, lf - 20), fps, config: THEME.springs.pop });

  return (
    <StudioCanvas variant="landscape">
      {/* Flanking 3D Showcase Collage Cards Behind Center Hero */}
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", opacity: 0.42 }}>
        <div
          style={{
            position: "absolute",
            left: interpolate(fan, [0, 1], [140, -140]),
            top: 210,
          }}
        >
          <MacStudioWindow
            src={`${shotsBase}/desktop_02_personal.png`}
            width={680}
            height={382}
            rotateY={24}
            rotateX={6}
            scale={0.86}
          />
        </div>
        <div
          style={{
            position: "absolute",
            right: interpolate(fan, [0, 1], [140, -140]),
            top: 210,
          }}
        >
          <MacStudioWindow
            src={`${shotsBase}/desktop_10_tour_step5.png`}
            width={680}
            height={382}
            rotateY={-24}
            rotateX={6}
            scale={0.86}
          />
        </div>
        <div style={{ transform: `translateY(${interpolate(fan, [0, 1], [80, 220])}px)` }}>
          <MacStudioWindow
            src={`${shotsBase}/desktop_11_dashboard.png`}
            width={920}
            height={517}
            rotateX={14}
            scale={0.92}
          />
        </div>
      </AbsoluteFill>

      {/* Dark Radial Readability Wash Behind Center Wordmark */}
      <AbsoluteFill
        style={{
          background:
            "radial-gradient(circle at 50% 44%, rgba(7,11,16,0.92) 0%, rgba(7,11,16,0.72) 48%, rgba(7,11,16,0.35) 100%)",
        }}
      />

      {/* Center Brand Lockup + Single Accent CTA */}
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingBottom: 40 }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 26, textAlign: "center" }}>
          <div style={{ opacity: logoS, transform: `translateY(${interpolate(logoS, [0, 1], [24, 0])}px)` }}>
            <Img src={staticFile("brand/white-logo.png")} style={{ height: 84, width: "auto" }} />
          </div>
          <KineticHeadline
            fontSize={82}
            delay={lockupF + 10}
            lines={[
              { text: "MasterHRMS." },
              { text: "Ready From Day One.", accent: true },
            ]}
          />
          <div
            style={{
              opacity: ctaS,
              transform: `scale(${interpolate(ctaS, [0, 1], [0.85, 1])})`,
              padding: "18px 40px",
              borderRadius: 999,
              background: `linear-gradient(135deg, ${THEME.colors.primary} 0%, ${THEME.colors.primaryDeep} 100%)`,
              boxShadow: "0 16px 50px rgba(134, 79, 254, 0.52)",
              color: "#ffffff",
              fontSize: 24,
              fontWeight: 800,
              letterSpacing: "-0.01em",
            }}
          >
            Tenant · HR · Employee — Unified
          </div>
        </div>
      </AbsoluteFill>
    </StudioCanvas>
  );
};

export const CinematicYoutube: React.FC<CinematicV2Props> = ({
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
  const transF = 18; // crisp 0.30s transitions @ 60fps

  // Derive exact scene durations directly from voiceover beat timestamps!
  const beatDur = (idx: number, fallbackSec: number) => {
    const b = beats[idx];
    if (!b) return Math.round(fps * fallbackSec);
    const next = beats[idx + 1];
    const spanMs = next ? next.startMs - b.startMs : totalDurationMs - b.startMs + 1400;
    return Math.max(Math.round(fps * 3.0), Math.round((spanMs / 1000) * fps) + transF);
  };

  const d1 = beatDur(0, 5.2);
  const d2 = beatDur(1, 5.8);
  const d3 = beatDur(2, 6.8);
  const d4 = beatDur(3, 6.5);
  const d5 = beatDur(4, 7.2);
  const d6 = Math.max(Math.round(fps * 5.2), beatDur(5, 5.5));

  // Cut transition frames for synced SFX (riser -> bass hit ON cut!)
  const cutFrames = [
    d1 - transF,
    d1 + d2 - transF * 2,
    d1 + d2 + d3 - transF * 3,
    d1 + d2 + d3 + d4 - transF * 4,
    d1 + d2 + d3 + d4 + d5 - transF * 5,
  ];
  const initPayoffFrame = cutFrames[2] + Math.round(d4 * 0.48);

  const bgmVol = (f: number) => {
    const fadeIn = interpolate(f, [0, 30], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
    const fadeOut = interpolate(f, [durationInFrames - 60, durationInFrames], [1, 0], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });
    const speaking = f < durationInFrames - Math.round(fps * 1.4);
    return (speaking ? 0.11 : 0.24) * fadeIn * fadeOut;
  };

  return (
    <AbsoluteFill>
      <TransitionSeries>
        <TransitionSeries.Sequence durationInFrames={d1}>
          <HookScene shotsBase={shotsBase} />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          presentation={slide({ direction: "from-right" })}
          timing={springTiming({ config: { damping: 200 }, durationInFrames: transF })}
        />

        <TransitionSeries.Sequence durationInFrames={d2}>
          <PersonalScene shotsBase={shotsBase} />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          presentation={wipe({ direction: "from-left" })}
          timing={springTiming({ config: { damping: 200 }, durationInFrames: transF })}
        />

        <TransitionSeries.Sequence durationInFrames={d3}>
          <CompanyScene shotsBase={shotsBase} />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          presentation={slide({ direction: "from-bottom" })}
          timing={springTiming({ config: { damping: 200 }, durationInFrames: transF })}
        />

        <TransitionSeries.Sequence durationInFrames={d4}>
          <ProvisionScene shotsBase={shotsBase} />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          presentation={slide({ direction: "from-right" })}
          timing={springTiming({ config: { damping: 200 }, durationInFrames: transF })}
        />

        <TransitionSeries.Sequence durationInFrames={d5}>
          <TourScene shotsBase={shotsBase} />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          presentation={fade()}
          timing={springTiming({ config: { damping: 200 }, durationInFrames: transF })}
        />

        <TransitionSeries.Sequence durationInFrames={d6}>
          <FinaleScene shotsBase={shotsBase} />
        </TransitionSeries.Sequence>
      </TransitionSeries>

      {/* Bottom Safe-Zone Word-Synced Captions (ALWAYS LAST ON TOP) */}
      <div
        style={{
          position: "absolute",
          bottom: 22,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "center",
          zIndex: 60,
          pointerEvents: "none",
        }}
      >
        <KaraokeCaptions captions={captions} currentTimeMs={currentTimeMs} variant="landscape" />
      </div>

      {/* Audio Stack: VO + Ducked BGM + Beat-Synced Cinema SFX */}
      {enableBgm && <Audio src={staticFile("sfx/bgm-saas-bed.wav")} loop volume={bgmVol} />}
      <Audio src={staticFile(voiceoverFile)} volume={1.0} />

      {enableSfx && (
        <>
          <Sequence from={2}>
            <Audio src={staticFile("sfx/bass-hit.wav")} volume={0.45} />
          </Sequence>
          {cutFrames.map((cf, i) => (
            <React.Fragment key={cf}>
              <Sequence from={Math.max(0, cf - 8)}>
                <Audio src={staticFile("sfx/transition.wav")} volume={0.32} />
              </Sequence>
              {(i === 2 || i === 4) && (
                <Sequence from={Math.max(0, cf)}>
                  <Audio src={staticFile("sfx/bass-hit.wav")} volume={0.36} />
                </Sequence>
              )}
            </React.Fragment>
          ))}
          <Sequence from={Math.max(0, initPayoffFrame - 44)}>
            <Audio src={staticFile("sfx/riser.wav")} volume={0.3} />
          </Sequence>
          <Sequence from={Math.max(0, initPayoffFrame)}>
            <Audio src={staticFile("sfx/chime.wav")} volume={0.48} />
          </Sequence>
          <Sequence from={Math.max(0, cutFrames[4] + Math.round(d6 * 0.44))}>
            <Audio src={staticFile("sfx/bass-hit.wav")} volume={0.42} />
          </Sequence>
        </>
      )}
    </AbsoluteFill>
  );
};
