import React from "react";
import { Composition, Still } from "remotion";
import { MHRMS_BRAND } from "./mhrms/brand";
import { MasterTutorial16x9, getTutorialSceneFrames } from "./mhrms/MasterTutorial16x9";
import { SocialFeatureReel9x16, getReelSceneFrames } from "./mhrms/SocialFeatureReel9x16";
import { YoutubeThumbnailStill } from "./mhrms/ReusableAssets";
import { MasterTutorialProps, SocialReelProps, YoutubeThumbnailProps } from "./mhrms/types";

const DEFAULT_TUTORIAL_PROPS: MasterTutorialProps = {
  scenes: [],
  takes: {},
  showCaptions: false,
  enableMusic: true,
  enableSfx: true,
};

const DEFAULT_REEL_PROPS: SocialReelProps = {
  scenes: [],
  takes: {},
  showCaptions: true,
  enableMusic: true,
  enableSfx: true,
};

export const RemotionRoot: React.FC = () => {
  return (
    <>
      {/* MasterHRMS Standard v1.0 — Style B: 16:9 Professional Product Tutorial (1920x1080 @ 30 FPS) */}
      <Composition
        id="MHRMS-Tutorial-16x9"
        component={MasterTutorial16x9 as unknown as React.FC<Record<string, unknown>>}
        durationInFrames={2700}
        fps={MHRMS_BRAND.fps}
        width={1920}
        height={1080}
        defaultProps={DEFAULT_TUTORIAL_PROPS as unknown as Record<string, unknown>}
        calculateMetadata={({ props }) => {
          const p = props as unknown as MasterTutorialProps;
          const total = p.scenes.reduce((acc, sc) => acc + getTutorialSceneFrames(sc, p.takes), 0);
          return {
            durationInFrames: Math.max(90, total),
            fps: MHRMS_BRAND.fps,
            width: 1920,
            height: 1080,
          };
        }}
      />

      {/* MasterHRMS Standard v1.0 — Style C: 9:16 Social Feature Reel (1080x1920 @ 30 FPS) */}
      <Composition
        id="MHRMS-SocialReel-9x16"
        component={SocialFeatureReel9x16 as unknown as React.FC<Record<string, unknown>>}
        durationInFrames={1050}
        fps={MHRMS_BRAND.fps}
        width={1080}
        height={1920}
        defaultProps={DEFAULT_REEL_PROPS as unknown as Record<string, unknown>}
        calculateMetadata={({ props }) => {
          const p = props as unknown as SocialReelProps;
          const total = p.scenes.reduce((acc, sc) => acc + getReelSceneFrames(sc, p.takes), 0);
          return {
            durationInFrames: Math.max(90, total),
            fps: MHRMS_BRAND.fps,
            width: 1080,
            height: 1920,
          };
        }}
      />

      {/* `thumbnails` Skill — Official YouTube 1280x720 High-Contrast Thumbnail */}
      <Still
        id="MHRMS-Youtube-Thumbnail"
        component={YoutubeThumbnailStill as unknown as React.FC<Record<string, unknown>>}
        width={1280}
        height={720}
        defaultProps={
          {
            tag: "TENANT SETUP GUIDE",
            headline: "HR Workspace Live in 4 Steps",
            badge: "100% Provisioned + App Tour",
            plateImage: "mhrms-v1/plates/ready_plate.png",
          } as YoutubeThumbnailProps as unknown as Record<string, unknown>
        }
      />
    </>
  );
};
