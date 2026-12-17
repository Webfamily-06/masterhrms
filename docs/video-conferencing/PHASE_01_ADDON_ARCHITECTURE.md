# PHASE 1–3 — ADDON MARKETPLACE, PROVIDER INDEPENDENCE & INTEGRATION ARCHITECTURE

## 1. Four Independent Video Conferencing Add-ons

Each external video provider is modeled as an independent purchasable add-on with isolated entitlement verification (`ConferencingEntitlementService`) and OAuth credentials (`ConferencingTokenService`):

| Provider ID | Addon Name | Catalog Code | Canonical Slug | Accepted Alias Slugs | Category |
|---|---|---|---|---|---|
| `zoom` | Zoom Meeting | `ADDON-022` | `zoom` | `zoom`, `zoom-meeting` | Video Conferencing |
| `google-meet` | Google Meet | `ADDON-020` | `google-meet` | `google-meet` | Video Conferencing |
| `zoho-meeting` | Zoho Meeting | `ADDON-023` | `zoho` | `zoho`, `zoho-meeting` | Video Conferencing |
| `microsoft-teams` | Microsoft Teams | `ADDON-024` | `microsoft-teams` | `microsoft-teams`, `teams` | Video Conferencing |

### Marketplace Fixes Implemented
- Reclassified `ADDON-020` (`google-meet`), `ADDON-022` (`zoom`), `ADDON-023` (`zoho`), and `ADDON-024` (`microsoft-teams`) in `server/src/seeds/canonical-133-addons.seed.ts` from `"Social Media"` (`status: "available"`) to `"Video Conferencing"` (`status: "active"`) with updated enterprise descriptions and conferencing features.
- Upgraded `CMS/src/components/addons/tenant-addon-storefront.tsx` to query `GET /api/video-conferencing/marketplace` and display **Add-on Entitlement** separately from **OAuth Connection Health** (`OAuth Connected` / `Reconnect Needed` / `OAuth Not Connected`), plus a clickable deep link (`Manage & Modules →`) to `/addons/[slug]`.
- Built `CMS/src/components/addons/VideoAddonMarketplaceDetail.tsx` mounted on `CMS/src/app/(workspace)/addons/[slug]/page.tsx`, separating 4 independent dimensions:
  1. Add-on Entitlement (Purchased / Trial / Expired / Not Purchased)
  2. Provider OAuth Connection Status (Connected host account / Not connected / Reconnect needed)
  3. User Access Permission (`meetings.create`, `meetings.manage_provider`, `meetings.invite_external`)
  4. Overall Module Readiness + Clickable Verified Module Links + Host Account Directory.

## 2. OAuth Strategy & Real Provider Adapters (`server/src/services/video-conferencing/adapters/`)

| Adapter | Real API Endpoints | Lifecycle Supported | Capabilities |
|---|---|---|---|
| `ZoomProviderAdapter` | `POST /v2/users/{host}/meetings`, `GET /v2/meetings/{id}`, `PATCH /v2/meetings/{id}`, `DELETE /v2/meetings/{id}`, `GET /v2/users/me` | Create, Get, Update, Cancel, Health Check, HMAC Webhooks (`ZoomWebhookService`) | Passcode, Waiting Room, Auto-Recording, Mute-on-Entry, Host Selection |
| `GoogleMeetProviderAdapter` | Google Calendar v3 `/calendar/v3/calendars/{cal}/events?conferenceDataVersion=1` (`POST`, `GET`, `PATCH`, `DELETE`) | Create (Hangouts Meet `conferenceData`), Get, Update, Cancel, Health Check | External Attendees, Calendar Sync |
| `ZohoMeetingProviderAdapter` | Multi-DC (`com`, `in`, `eu`, `com.au`, `jp`, `ca`) `/api/v2/user.json`, `/api/v2/{zsoid}/sessions.json` (`POST`, `GET`, `PUT`, `DELETE`) | Org Discovery, Create, Get, Update, Cancel, Health Check | Multi-DC OAuth, Passcode, External Attendees |
| `MicrosoftTeamsProviderAdapter` | Graph v1.0 `/me/onlineMeetings` (`POST`, `GET`, `PATCH`, `DELETE`), `/v1.0/me` | Create, Get, Update, Cancel, Health Check | Lobby Bypass (`Waiting Room`), Auto-Recording, External Invite Tracking |

### Critical Defect Eliminated: No Fake / Simulated Links
- Removed silent `.catch(() => null)` swallowing in `MeetingOAuthBridgeService.createLiveMeetingRoomStrict(...)`.
- Removed random fake `https://zoom.us/j/${Math.random()}` generation in `server/src/routes/hr-zoom-meetings.routes.ts`.
- Enforced strict live provisioning in `BookingConferencingService.provisionMeetingRoom` for `PrismaBookingConferencingStore` / `requireLive: true` and across `VideoConferenceOrchestrator`: if entitlement is missing, OAuth is disconnected/expired, or remote API fails, an explicit `VideoConferenceError` is thrown (`ADDON_NOT_ENTITLED`, `PROVIDER_NOT_CONNECTED`, `PROVIDER_TOKEN_EXPIRED`, `PROVIDER_RATE_LIMITED`, `PROVIDER_API_ERROR`).
