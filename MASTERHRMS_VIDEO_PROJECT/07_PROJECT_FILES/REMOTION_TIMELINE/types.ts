export interface SentenceCaptionUnit {
  text: string;
  startMs: number;
  endMs: number;
}

export interface CursorPoint {
  f: number;
  nx: number;
  ny: number;
}

export interface ClickEventPoint {
  f: number;
  nx: number;
  ny: number;
  label: string;
}

export interface ZoomSpec {
  startF: number;
  endF: number;
  nx: number;
  ny: number;
  scale: number;
}

export interface RecordedTakeTelemetry {
  takeId: string;
  mode: "desktop" | "mobile";
  fps: number;
  width: number;
  height: number;
  totalFrames: number;
  durationSec: number;
  videoFile: string;
  cursor: CursorPoint[];
  clicks: ClickEventPoint[];
  zooms: ZoomSpec[];
  successFrame?: number;
}

export interface TutorialSceneSpec {
  id: string;
  kind: "intro" | "take" | "outro";
  takeId?: string;
  stepNumber?: number;
  totalSteps?: number;
  stepBadge: string;
  chapter: string;
  subtitle?: string;
  calloutTitle?: string;
  calloutBody?: string;
  text: string;
  highlights?: string[];
  voiceoverFile: string;
  speechDurationMs: number;
  totalSceneDurationMs: number;
  recommendedFrames30: number;
  captions: SentenceCaptionUnit[];
}

export interface ReelSceneSpec {
  id: string;
  kind: "mobile_take" | "outro";
  takeId?: string;
  stepBadge: string;
  headline: string;
  subtitle?: string;
  text: string;
  highlights?: string[];
  voiceoverFile: string;
  speechDurationMs: number;
  totalSceneDurationMs: number;
  recommendedFrames30: number;
  captions: SentenceCaptionUnit[];
}

export interface MasterTutorialProps {
  scenes: TutorialSceneSpec[];
  takes: Record<string, RecordedTakeTelemetry>;
  showCaptions: boolean;
  enableMusic: boolean;
  enableSfx: boolean;
}

export interface SocialReelProps {
  scenes: ReelSceneSpec[];
  takes: Record<string, RecordedTakeTelemetry>;
  showCaptions: boolean;
  enableMusic: boolean;
  enableSfx: boolean;
}
