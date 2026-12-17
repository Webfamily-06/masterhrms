import { normalizeVideoProviderId, VideoProviderId } from "./types";

export type BridgeProviderId = "google-meet" | "microsoft-teams" | "zoho-meeting";

export const PROVIDER_HOSTS_GROUP = "tenant_conferencing_hosts";
export const VIDEO_MEETINGS_STORE_GROUP = "video_conference_meetings";
export const VIDEO_MEETINGS_STORE_KEY = "meetings_v1";
export const VIDEO_RETRY_QUEUE_GROUP = "video_conference_retry_queue";
export const VIDEO_RETRY_QUEUE_KEY = "jobs_v1";
export const VIDEO_WEBHOOK_LOG_GROUP = "video_conference_webhook_logs";
export const VIDEO_WEBHOOK_LOG_KEY = "events_v1";

export function normalizeProviderKey(raw?: string | null): VideoProviderId | null {
  return normalizeVideoProviderId(raw);
}
