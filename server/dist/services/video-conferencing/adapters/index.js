"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getConferencingFetchTransport = exports.resetConferencingFetchTransport = exports.setConferencingFetchTransport = exports.MicrosoftTeamsProviderAdapter = exports.ZohoMeetingProviderAdapter = exports.GoogleMeetProviderAdapter = exports.ZoomProviderAdapter = void 0;
exports.ensureVideoProvidersRegistered = ensureVideoProvidersRegistered;
const provider_registry_1 = require("../provider-registry");
const zoom_adapter_1 = require("./zoom.adapter");
Object.defineProperty(exports, "ZoomProviderAdapter", { enumerable: true, get: function () { return zoom_adapter_1.ZoomProviderAdapter; } });
const google_meet_adapter_1 = require("./google-meet.adapter");
Object.defineProperty(exports, "GoogleMeetProviderAdapter", { enumerable: true, get: function () { return google_meet_adapter_1.GoogleMeetProviderAdapter; } });
const zoho_meeting_adapter_1 = require("./zoho-meeting.adapter");
Object.defineProperty(exports, "ZohoMeetingProviderAdapter", { enumerable: true, get: function () { return zoho_meeting_adapter_1.ZohoMeetingProviderAdapter; } });
const microsoft_teams_adapter_1 = require("./microsoft-teams.adapter");
Object.defineProperty(exports, "MicrosoftTeamsProviderAdapter", { enumerable: true, get: function () { return microsoft_teams_adapter_1.MicrosoftTeamsProviderAdapter; } });
let registered = false;
function ensureVideoProvidersRegistered() {
    if (registered)
        return;
    provider_registry_1.VideoConferenceProviderRegistry.register(new zoom_adapter_1.ZoomProviderAdapter());
    provider_registry_1.VideoConferenceProviderRegistry.register(new google_meet_adapter_1.GoogleMeetProviderAdapter());
    provider_registry_1.VideoConferenceProviderRegistry.register(new zoho_meeting_adapter_1.ZohoMeetingProviderAdapter());
    provider_registry_1.VideoConferenceProviderRegistry.register(new microsoft_teams_adapter_1.MicrosoftTeamsProviderAdapter());
    registered = true;
}
ensureVideoProvidersRegistered();
var adapter_utils_1 = require("./adapter-utils");
Object.defineProperty(exports, "setConferencingFetchTransport", { enumerable: true, get: function () { return adapter_utils_1.setConferencingFetchTransport; } });
Object.defineProperty(exports, "resetConferencingFetchTransport", { enumerable: true, get: function () { return adapter_utils_1.resetConferencingFetchTransport; } });
Object.defineProperty(exports, "getConferencingFetchTransport", { enumerable: true, get: function () { return adapter_utils_1.getConferencingFetchTransport; } });
