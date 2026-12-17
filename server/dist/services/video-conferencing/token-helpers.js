"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.VIDEO_WEBHOOK_LOG_KEY = exports.VIDEO_WEBHOOK_LOG_GROUP = exports.VIDEO_RETRY_QUEUE_KEY = exports.VIDEO_RETRY_QUEUE_GROUP = exports.VIDEO_MEETINGS_STORE_KEY = exports.VIDEO_MEETINGS_STORE_GROUP = exports.PROVIDER_HOSTS_GROUP = void 0;
exports.normalizeProviderKey = normalizeProviderKey;
const types_1 = require("./types");
exports.PROVIDER_HOSTS_GROUP = "tenant_conferencing_hosts";
exports.VIDEO_MEETINGS_STORE_GROUP = "video_conference_meetings";
exports.VIDEO_MEETINGS_STORE_KEY = "meetings_v1";
exports.VIDEO_RETRY_QUEUE_GROUP = "video_conference_retry_queue";
exports.VIDEO_RETRY_QUEUE_KEY = "jobs_v1";
exports.VIDEO_WEBHOOK_LOG_GROUP = "video_conference_webhook_logs";
exports.VIDEO_WEBHOOK_LOG_KEY = "events_v1";
function normalizeProviderKey(raw) {
    return (0, types_1.normalizeVideoProviderId)(raw);
}
