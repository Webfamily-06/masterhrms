import { VideoConferenceProviderRegistry } from "../provider-registry";
import { ZoomProviderAdapter } from "./zoom.adapter";
import { GoogleMeetProviderAdapter } from "./google-meet.adapter";
import { ZohoMeetingProviderAdapter } from "./zoho-meeting.adapter";
import { MicrosoftTeamsProviderAdapter } from "./microsoft-teams.adapter";

let registered = false;

export function ensureVideoProvidersRegistered(): void {
  if (registered) return;
  VideoConferenceProviderRegistry.register(new ZoomProviderAdapter());
  VideoConferenceProviderRegistry.register(new GoogleMeetProviderAdapter());
  VideoConferenceProviderRegistry.register(new ZohoMeetingProviderAdapter());
  VideoConferenceProviderRegistry.register(new MicrosoftTeamsProviderAdapter());
  registered = true;
}

ensureVideoProvidersRegistered();

export {
  ZoomProviderAdapter,
  GoogleMeetProviderAdapter,
  ZohoMeetingProviderAdapter,
  MicrosoftTeamsProviderAdapter,
};
export {
  setConferencingFetchTransport,
  resetConferencingFetchTransport,
  getConferencingFetchTransport,
  type ConferencingFetchFn,
} from "./adapter-utils";
