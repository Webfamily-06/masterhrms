"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.VideoConferenceProviderRegistry = exports.VERIFIED_CONFERENCING_MODULE_ROUTES = exports.FUTURE_VIDEO_PROVIDERS = void 0;
const types_1 = require("./types");
exports.FUTURE_VIDEO_PROVIDERS = [
    {
        id: "jitsi-meet",
        name: "Jitsi Meet",
        vendor: "8x8 / Jitsi",
        tagline: "Self-hosted or JaaS open-source encrypted video conferencing bridge.",
        description: "Connect self-hosted Jitsi domains or Jitsi-as-a-Service (JaaS) JWT rooms for privacy-first interviews and internal team calls.",
        status: "COMING_SOON",
        plannedCapabilities: ["JWT Moderator Rooms", "On-Premises Self-Hosting", "SIP Dial-In"],
        icon: "/addons-icons/VideoConferenceFuture.svg",
    },
    {
        id: "whereby",
        name: "Whereby Embedded",
        vendor: "Whereby",
        tagline: "Zero-download browser rooms embedded cleanly inside candidate and client workflows.",
        description: "Instant room provisioning for interviews, onboarding check-ins, and customer concierge sessions.",
        status: "COMING_SOON",
        plannedCapabilities: ["Embedded Web Rooms", "Locked Room Waiting", "Cloud Recording"],
        icon: "/addons-icons/VideoConferenceFuture.svg",
    },
    {
        id: "livestorm",
        name: "Livestorm Webinars",
        vendor: "Livestorm",
        tagline: "Large-scale town halls, campus hiring webinars, and automated registrant tracking.",
        description: "Publish multi-attendee hiring events and training webinars with automated attendance sync.",
        status: "COMING_SOON",
        plannedCapabilities: ["Registration Funnels", "Town Hall Webinars", "Attendance Analytics"],
        icon: "/addons-icons/VideoConferenceFuture.svg",
    },
    {
        id: "webex",
        name: "Cisco Webex",
        vendor: "Cisco",
        tagline: "Enterprise Cisco Webex meetings with compliance recording and calendar binding.",
        description: "Integrate corporate Webex organizations with MasterHRMS interviews, executive reviews, and project rooms.",
        status: "COMING_SOON",
        plannedCapabilities: ["Enterprise Compliance", "Webex REST v1 Sync", "PSTN Audio"],
        icon: "/addons-icons/VideoConferenceFuture.svg",
    },
    {
        id: "goto-meeting",
        name: "GoTo Meeting",
        vendor: "GoTo",
        tagline: "Scheduled business video sessions with toll-free dial-in and transcription webhooks.",
        description: "Provision GoTo Meeting sessions directly from CRM deals, support escalations, and project reviews.",
        status: "COMING_SOON",
        plannedCapabilities: ["Scheduled Rooms", "Dial-in Numbers", "Recording Webhooks"],
        icon: "/addons-icons/VideoConferenceFuture.svg",
    },
];
exports.VERIFIED_CONFERENCING_MODULE_ROUTES = [
    {
        module: "recruitment",
        label: "Recruitment Interviews",
        route: "/hr/recruitment/interviews",
        description: "Online & hybrid candidate interviews, external panelists, and automated ICS invites.",
    },
    {
        module: "hr_meetings",
        label: "HR Meetings",
        route: "/hr/meetings",
        description: "Organization & department meetings with agendas, minutes, rooms, and action items.",
    },
    {
        module: "projects",
        label: "Projects Workspace",
        route: "/projects",
        description: "Kickoff, Sprint Planning, Sprint Review, Stand-ups, and client review sessions.",
    },
    {
        module: "crm",
        label: "CRM Deals & Customers",
        route: "/crm",
        description: "Customer discovery, demo calls, and negotiation meetings linked to leads & deals.",
    },
    {
        module: "helpdesk",
        label: "Helpdesk Support",
        route: "/me/helpdesk",
        description: "Live troubleshooting calls scheduled directly from support tickets.",
    },
    {
        module: "calendar",
        label: "Unified Calendar",
        route: "/hr/calendar",
        description: "Cross-module meeting feed, join buttons, and ICS calendar export.",
    },
];
class VideoConferenceProviderRegistryImpl {
    adapters = new Map();
    register(adapter) {
        this.adapters.set(adapter.descriptor.id, adapter);
    }
    has(providerId) {
        const normalized = (0, types_1.normalizeVideoProviderId)(providerId);
        return Boolean(normalized && this.adapters.has(normalized));
    }
    get(providerId) {
        const normalized = (0, types_1.normalizeVideoProviderId)(providerId);
        if (!normalized || !this.adapters.has(normalized)) {
            throw new types_1.VideoConferenceError("UNSUPPORTED_PROVIDER", `Video conferencing provider '${providerId}' is not registered.`, 400, { providerId });
        }
        return this.adapters.get(normalized);
    }
    list() {
        return Array.from(this.adapters.values());
    }
    listDescriptors() {
        return this.list().map((a) => a.descriptor);
    }
    listFutureProviders() {
        return exports.FUTURE_VIDEO_PROVIDERS;
    }
}
exports.VideoConferenceProviderRegistry = new VideoConferenceProviderRegistryImpl();
