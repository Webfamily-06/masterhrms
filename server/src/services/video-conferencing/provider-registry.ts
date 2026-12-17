import {
  FutureProviderCatalogEntry,
  VideoConferenceProviderAdapter,
  VideoConferenceProviderDescriptor,
  VideoConferenceError,
  VideoProviderId,
  normalizeVideoProviderId,
} from "./types";

export const FUTURE_VIDEO_PROVIDERS: FutureProviderCatalogEntry[] = [
  {
    id: "jitsi-meet",
    name: "Jitsi Meet",
    vendor: "8x8 / Jitsi",
    tagline: "Self-hosted or JaaS open-source encrypted video conferencing bridge.",
    description:
      "Connect self-hosted Jitsi domains or Jitsi-as-a-Service (JaaS) JWT rooms for privacy-first interviews and internal team calls.",
    status: "COMING_SOON",
    plannedCapabilities: ["JWT Moderator Rooms", "On-Premises Self-Hosting", "SIP Dial-In"],
    icon: "/addons-icons/VideoConferenceFuture.svg",
  },
  {
    id: "whereby",
    name: "Whereby Embedded",
    vendor: "Whereby",
    tagline: "Zero-download browser rooms embedded cleanly inside candidate and client workflows.",
    description:
      "Instant room provisioning for interviews, onboarding check-ins, and customer concierge sessions.",
    status: "COMING_SOON",
    plannedCapabilities: ["Embedded Web Rooms", "Locked Room Waiting", "Cloud Recording"],
    icon: "/addons-icons/VideoConferenceFuture.svg",
  },
  {
    id: "livestorm",
    name: "Livestorm Webinars",
    vendor: "Livestorm",
    tagline: "Large-scale town halls, campus hiring webinars, and automated registrant tracking.",
    description:
      "Publish multi-attendee hiring events and training webinars with automated attendance sync.",
    status: "COMING_SOON",
    plannedCapabilities: ["Registration Funnels", "Town Hall Webinars", "Attendance Analytics"],
    icon: "/addons-icons/VideoConferenceFuture.svg",
  },
  {
    id: "webex",
    name: "Cisco Webex",
    vendor: "Cisco",
    tagline: "Enterprise Cisco Webex meetings with compliance recording and calendar binding.",
    description:
      "Integrate corporate Webex organizations with MasterHRMS interviews, executive reviews, and project rooms.",
    status: "COMING_SOON",
    plannedCapabilities: ["Enterprise Compliance", "Webex REST v1 Sync", "PSTN Audio"],
    icon: "/addons-icons/VideoConferenceFuture.svg",
  },
  {
    id: "goto-meeting",
    name: "GoTo Meeting",
    vendor: "GoTo",
    tagline: "Scheduled business video sessions with toll-free dial-in and transcription webhooks.",
    description:
      "Provision GoTo Meeting sessions directly from CRM deals, support escalations, and project reviews.",
    status: "COMING_SOON",
    plannedCapabilities: ["Scheduled Rooms", "Dial-in Numbers", "Recording Webhooks"],
    icon: "/addons-icons/VideoConferenceFuture.svg",
  },
];

export const VERIFIED_CONFERENCING_MODULE_ROUTES: Array<{
  module: VideoConferenceProviderDescriptor["supportedModules"][number]["module"];
  label: string;
  route: string;
  description: string;
}> = [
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
  private readonly adapters = new Map<VideoProviderId, VideoConferenceProviderAdapter>();

  register(adapter: VideoConferenceProviderAdapter): void {
    this.adapters.set(adapter.descriptor.id, adapter);
  }

  has(providerId: string): boolean {
    const normalized = normalizeVideoProviderId(providerId);
    return Boolean(normalized && this.adapters.has(normalized));
  }

  get(providerId: string): VideoConferenceProviderAdapter {
    const normalized = normalizeVideoProviderId(providerId);
    if (!normalized || !this.adapters.has(normalized)) {
      throw new VideoConferenceError(
        "UNSUPPORTED_PROVIDER",
        `Video conferencing provider '${providerId}' is not registered.`,
        400,
        { providerId },
      );
    }
    return this.adapters.get(normalized)!;
  }

  list(): VideoConferenceProviderAdapter[] {
    return Array.from(this.adapters.values());
  }

  listDescriptors(): VideoConferenceProviderDescriptor[] {
    return this.list().map((a) => a.descriptor);
  }

  listFutureProviders(): FutureProviderCatalogEntry[] {
    return FUTURE_VIDEO_PROVIDERS;
  }
}

export const VideoConferenceProviderRegistry = new VideoConferenceProviderRegistryImpl();
