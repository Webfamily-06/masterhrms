export interface TelemetryEvent {
  t: number;
  type: "move" | "click" | "focus" | "type_start" | "type_end" | "beat" | "zoom" | "navigate" | "success";
  nx?: number;
  ny?: number;
  nw?: number;
  nh?: number;
  zoom?: number;
  spotlight?: boolean;
  label?: string;
  chapter?: string;
  subtitle?: string;
  url?: string;
}

export interface EpisodeTelemetry {
  episodeId: string;
  title: string;
  perspective: "tenant" | "hr" | "employee";
  durationSec: number;
  superAdminGuardVerified: boolean;
  events: TelemetryEvent[];
}

export interface WordCaption {
  text: string;
  startMs: number;
  endMs: number;
  timestampMs: number;
  confidence?: number;
  beatId?: string;
}

export interface BeatTiming {
  id: string;
  chapter: string;
  headline: string;
  startMs: number;
  endMs: number;
  durationMs: number;
}

export interface VoiceTimings {
  voice: string;
  totalDurationMs: number;
  beats: BeatTiming[];
}

export interface VideoSegmentMap {
  /** Start time in output main-body timeline (seconds) */
  outStartSec: number;
  /** End time in output main-body timeline (seconds) */
  outEndSec: number;
  /** Source time in raw-blurred video (seconds) */
  srcStartSec: number;
  /** Playback rate (1.0 normal, 1.5 - 2.5 sped up) */
  playbackRate: number;
  /** Camera focal point & zoom override for crisp editorial polish */
  focus?: {
    nx: number;
    ny: number;
    zoomLandscape: number;
    zoomVertical: number;
    spotlight?: boolean;
  };
  chapterLabel?: string;
  calloutText?: string;
}

export interface EpisodeProps {
  episodeId: string;
  seriesBadge: string;
  title: string;
  subtitle: string;
  reelHookTop: string;
  reelHookAccent: string;
  outroCta: string;
  nextEpisodeLabel: string;
  rawVideoFile: string;
  voiceoverFile: string;
  captions: WordCaption[];
  timings: VoiceTimings;
  telemetry: EpisodeTelemetry;
  /** Optional explicit editorial segments; if omitted, auto-maps full raw video to VO duration */
  segments?: VideoSegmentMap[];
  enableBgm?: boolean;
  enableSfx?: boolean;
}
