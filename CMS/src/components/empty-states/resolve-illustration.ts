"use client";

import { createElement, useEffect, useState, type ComponentType, type SVGProps } from "react";
import { EmptyImageDefault } from "./illustrations/EmptyImageDefault";

type SvgComponent = ComponentType<SVGProps<SVGSVGElement>>;

/**
 * Lazy on-demand loaders for all 179 EmptyState SVG illustrations.
 * Each explicit dynamic import emits its own small async chunk instead of
 * eagerly bundling 2.45 MB of SVG paths into every workspace route.
 */
const ILLUSTRATION_LOADERS = {
  "default": () => Promise.resolve(EmptyImageDefault),
  "simple": () => import("./illustrations/EmptyImageSimple").then((m) => m.EmptyImageSimple),
  "achievements": () => import("./illustrations/EmptyImageAchievements").then((m) => m.EmptyImageAchievements),
  "agents": () => import("./illustrations/EmptyImageAgents").then((m) => m.EmptyImageAgents),
  "alerts": () => import("./illustrations/EmptyImageAlerts").then((m) => m.EmptyImageAlerts),
  "all-clear": () => import("./illustrations/EmptyImageAllClear").then((m) => m.EmptyImageAllClear),
  "applications": () => import("./illustrations/EmptyImageApplications").then((m) => m.EmptyImageApplications),
  "appointments": () => import("./illustrations/EmptyImageAppointments").then((m) => m.EmptyImageAppointments),
  "arrivals": () => import("./illustrations/EmptyImageArrivals").then((m) => m.EmptyImageArrivals),
  "assets": () => import("./illustrations/EmptyImageAssets").then((m) => m.EmptyImageAssets),
  "assignments": () => import("./illustrations/EmptyImageAssignments").then((m) => m.EmptyImageAssignments),
  "attachments": () => import("./illustrations/EmptyImageAttachments").then((m) => m.EmptyImageAttachments),
  "attendees": () => import("./illustrations/EmptyImageAttendees").then((m) => m.EmptyImageAttendees),
  "audiences": () => import("./illustrations/EmptyImageAudiences").then((m) => m.EmptyImageAudiences),
  "audit-logs": () => import("./illustrations/EmptyImageAuditLogs").then((m) => m.EmptyImageAuditLogs),
  "backups": () => import("./illustrations/EmptyImageBackups").then((m) => m.EmptyImageBackups),
  "bags": () => import("./illustrations/EmptyImageBags").then((m) => m.EmptyImageBags),
  "bank-accounts": () => import("./illustrations/EmptyImageBankAccounts").then((m) => m.EmptyImageBankAccounts),
  "bell": () => import("./illustrations/EmptyImageBell").then((m) => m.EmptyImageBell),
  "bids": () => import("./illustrations/EmptyImageBids").then((m) => m.EmptyImageBids),
  "blueprints": () => import("./illustrations/EmptyImageBlueprints").then((m) => m.EmptyImageBlueprints),
  "branches": () => import("./illustrations/EmptyImageBranches").then((m) => m.EmptyImageBranches),
  "buckets": () => import("./illustrations/EmptyImageBuckets").then((m) => m.EmptyImageBuckets),
  "budgets": () => import("./illustrations/EmptyImageBudgets").then((m) => m.EmptyImageBudgets),
  "builds": () => import("./illustrations/EmptyImageBuilds").then((m) => m.EmptyImageBuilds),
  "calculations": () => import("./illustrations/EmptyImageCalculations").then((m) => m.EmptyImageCalculations),
  "calls": () => import("./illustrations/EmptyImageCalls").then((m) => m.EmptyImageCalls),
  "campaigns": () => import("./illustrations/EmptyImageCampaigns").then((m) => m.EmptyImageCampaigns),
  "cancellations": () => import("./illustrations/EmptyImageCancellations").then((m) => m.EmptyImageCancellations),
  "candidates": () => import("./illustrations/EmptyImageCandidates").then((m) => m.EmptyImageCandidates),
  "cases": () => import("./illustrations/EmptyImageCases").then((m) => m.EmptyImageCases),
  "certificates": () => import("./illustrations/EmptyImageCertificates").then((m) => m.EmptyImageCertificates),
  "charging-stations": () => import("./illustrations/EmptyImageChargingStations").then((m) => m.EmptyImageChargingStations),
  "charts": () => import("./illustrations/EmptyImageCharts").then((m) => m.EmptyImageCharts),
  "chat": () => import("./illustrations/EmptyImageChat").then((m) => m.EmptyImageChat),
  "clusters": () => import("./illustrations/EmptyImageClusters").then((m) => m.EmptyImageClusters),
  "color-styles": () => import("./illustrations/EmptyImageColorStyles").then((m) => m.EmptyImageColorStyles),
  "components": () => import("./illustrations/EmptyImageComponents").then((m) => m.EmptyImageComponents),
  "concerts": () => import("./illustrations/EmptyImageConcerts").then((m) => m.EmptyImageConcerts),
  "connections": () => import("./illustrations/EmptyImageConnections").then((m) => m.EmptyImageConnections),
  "containers": () => import("./illustrations/EmptyImageContainers").then((m) => m.EmptyImageContainers),
  "contracts": () => import("./illustrations/EmptyImageContracts").then((m) => m.EmptyImageContracts),
  "conversations": () => import("./illustrations/EmptyImageConversations").then((m) => m.EmptyImageConversations),
  "courses": () => import("./illustrations/EmptyImageCourses").then((m) => m.EmptyImageCourses),
  "customers": () => import("./illustrations/EmptyImageCustomers").then((m) => m.EmptyImageCustomers),
  "dashboards": () => import("./illustrations/EmptyImageDashboards").then((m) => m.EmptyImageDashboards),
  "data-sources": () => import("./illustrations/EmptyImageDataSources").then((m) => m.EmptyImageDataSources),
  "deals": () => import("./illustrations/EmptyImageDeals").then((m) => m.EmptyImageDeals),
  "departments": () => import("./illustrations/EmptyImageDepartments").then((m) => m.EmptyImageDepartments),
  "dependencies": () => import("./illustrations/EmptyImageDependencies").then((m) => m.EmptyImageDependencies),
  "deployments": () => import("./illustrations/EmptyImageDeployments").then((m) => m.EmptyImageDeployments),
  "devices": () => import("./illustrations/EmptyImageDevices").then((m) => m.EmptyImageDevices),
  "dots": () => import("./illustrations/EmptyImageDots").then((m) => m.EmptyImageDots),
  "downloads": () => import("./illustrations/EmptyImageDownloads").then((m) => m.EmptyImageDownloads),
  "drafts": () => import("./illustrations/EmptyImageDrafts").then((m) => m.EmptyImageDrafts),
  "drivers": () => import("./illustrations/EmptyImageDrivers").then((m) => m.EmptyImageDrivers),
  "email-templates": () => import("./illustrations/EmptyImageEmailTemplates").then((m) => m.EmptyImageEmailTemplates),
  "environments": () => import("./illustrations/EmptyImageEnvironments").then((m) => m.EmptyImageEnvironments),
  "episodes": () => import("./illustrations/EmptyImageEpisodes").then((m) => m.EmptyImageEpisodes),
  "expenses": () => import("./illustrations/EmptyImageExpenses").then((m) => m.EmptyImageExpenses),
  "experiments": () => import("./illustrations/EmptyImageExperiments").then((m) => m.EmptyImageExperiments),
  "exports": () => import("./illustrations/EmptyImageExports").then((m) => m.EmptyImageExports),
  "feedback": () => import("./illustrations/EmptyImageFeedback").then((m) => m.EmptyImageFeedback),
  "ferries": () => import("./illustrations/EmptyImageFerries").then((m) => m.EmptyImageFerries),
  "flights": () => import("./illustrations/EmptyImageFlights").then((m) => m.EmptyImageFlights),
  "folder": () => import("./illustrations/EmptyImageFolder").then((m) => m.EmptyImageFolder),
  "folders": () => import("./illustrations/EmptyImageFolders").then((m) => m.EmptyImageFolders),
  "followers": () => import("./illustrations/EmptyImageFollowers").then((m) => m.EmptyImageFollowers),
  "fonts": () => import("./illustrations/EmptyImageFonts").then((m) => m.EmptyImageFonts),
  "forms": () => import("./illustrations/EmptyImageForms").then((m) => m.EmptyImageForms),
  "friends": () => import("./illustrations/EmptyImageFriends").then((m) => m.EmptyImageFriends),
  "generations": () => import("./illustrations/EmptyImageGenerations").then((m) => m.EmptyImageGenerations),
  "gift-cards": () => import("./illustrations/EmptyImageGiftCards").then((m) => m.EmptyImageGiftCards),
  "groups": () => import("./illustrations/EmptyImageGroups").then((m) => m.EmptyImageGroups),
  "help-articles": () => import("./illustrations/EmptyImageHelpArticles").then((m) => m.EmptyImageHelpArticles),
  "homework": () => import("./illustrations/EmptyImageHomework").then((m) => m.EmptyImageHomework),
  "hours-logged": () => import("./illustrations/EmptyImageHoursLogged").then((m) => m.EmptyImageHoursLogged),
  "housekeeping": () => import("./illustrations/EmptyImageHousekeeping").then((m) => m.EmptyImageHousekeeping),
  "insights": () => import("./illustrations/EmptyImageInsights").then((m) => m.EmptyImageInsights),
  "inventory": () => import("./illustrations/EmptyImageInventory").then((m) => m.EmptyImageInventory),
  "job-openings": () => import("./illustrations/EmptyImageJobOpenings").then((m) => m.EmptyImageJobOpenings),
  "knowledge-base": () => import("./illustrations/EmptyImageKnowledgeBase").then((m) => m.EmptyImageKnowledgeBase),
  "languages": () => import("./illustrations/EmptyImageLanguages").then((m) => m.EmptyImageLanguages),
  "leaderboard": () => import("./illustrations/EmptyImageLeaderboard").then((m) => m.EmptyImageLeaderboard),
  "leads": () => import("./illustrations/EmptyImageLeads").then((m) => m.EmptyImageLeads),
  "leave-requests": () => import("./illustrations/EmptyImageLeaveRequests").then((m) => m.EmptyImageLeaveRequests),
  "lessons": () => import("./illustrations/EmptyImageLessons").then((m) => m.EmptyImageLessons),
  "lights": () => import("./illustrations/EmptyImageLights").then((m) => m.EmptyImageLights),
  "likes": () => import("./illustrations/EmptyImageLikes").then((m) => m.EmptyImageLikes),
  "listings": () => import("./illustrations/EmptyImageListings").then((m) => m.EmptyImageListings),
  "lobbies": () => import("./illustrations/EmptyImageLobbies").then((m) => m.EmptyImageLobbies),
  "locations": () => import("./illustrations/EmptyImageLocations").then((m) => m.EmptyImageLocations),
  "matches": () => import("./illustrations/EmptyImageMatches").then((m) => m.EmptyImageMatches),
  "meals": () => import("./illustrations/EmptyImageMeals").then((m) => m.EmptyImageMeals),
  "mentions": () => import("./illustrations/EmptyImageMentions").then((m) => m.EmptyImageMentions),
  "menu-items": () => import("./illustrations/EmptyImageMenuItems").then((m) => m.EmptyImageMenuItems),
  "metrics": () => import("./illustrations/EmptyImageMetrics").then((m) => m.EmptyImageMetrics),
  "models": () => import("./illustrations/EmptyImageModels").then((m) => m.EmptyImageModels),
  "notes": () => import("./illustrations/EmptyImageNotes").then((m) => m.EmptyImageNotes),
  "outages": () => import("./illustrations/EmptyImageOutages").then((m) => m.EmptyImageOutages),
  "outfits": () => import("./illustrations/EmptyImageOutfits").then((m) => m.EmptyImageOutfits),
  "packages": () => import("./illustrations/EmptyImagePackages").then((m) => m.EmptyImagePackages),
  "parking": () => import("./illustrations/EmptyImageParking").then((m) => m.EmptyImageParking),
  "permissions": () => import("./illustrations/EmptyImagePermissions").then((m) => m.EmptyImagePermissions),
  "personal-records": () => import("./illustrations/EmptyImagePersonalRecords").then((m) => m.EmptyImagePersonalRecords),
  "pets": () => import("./illustrations/EmptyImagePets").then((m) => m.EmptyImagePets),
  "photos": () => import("./illustrations/EmptyImagePhotos").then((m) => m.EmptyImagePhotos),
  "pickup-points": () => import("./illustrations/EmptyImagePickupPoints").then((m) => m.EmptyImagePickupPoints),
  "pinned": () => import("./illustrations/EmptyImagePinned").then((m) => m.EmptyImagePinned),
  "pipelines": () => import("./illustrations/EmptyImagePipelines").then((m) => m.EmptyImagePipelines),
  "plants": () => import("./illustrations/EmptyImagePlants").then((m) => m.EmptyImagePlants),
  "playlists": () => import("./illustrations/EmptyImagePlaylists").then((m) => m.EmptyImagePlaylists),
  "podcasts": () => import("./illustrations/EmptyImagePodcasts").then((m) => m.EmptyImagePodcasts),
  "posts": () => import("./illustrations/EmptyImagePosts").then((m) => m.EmptyImagePosts),
  "prescriptions": () => import("./illustrations/EmptyImagePrescriptions").then((m) => m.EmptyImagePrescriptions),
  "price-history": () => import("./illustrations/EmptyImagePriceHistory").then((m) => m.EmptyImagePriceHistory),
  "promotions": () => import("./illustrations/EmptyImagePromotions").then((m) => m.EmptyImagePromotions),
  "prompts": () => import("./illustrations/EmptyImagePrompts").then((m) => m.EmptyImagePrompts),
  "properties": () => import("./illustrations/EmptyImageProperties").then((m) => m.EmptyImageProperties),
  "public-transport": () => import("./illustrations/EmptyImagePublicTransport").then((m) => m.EmptyImagePublicTransport),
  "pull-requests": () => import("./illustrations/EmptyImagePullRequests").then((m) => m.EmptyImagePullRequests),
  "queries": () => import("./illustrations/EmptyImageQueries").then((m) => m.EmptyImageQueries),
  "receipts": () => import("./illustrations/EmptyImageReceipts").then((m) => m.EmptyImageReceipts),
  "recipes": () => import("./illustrations/EmptyImageRecipes").then((m) => m.EmptyImageRecipes),
  "releases": () => import("./illustrations/EmptyImageReleases").then((m) => m.EmptyImageReleases),
  "repositories": () => import("./illustrations/EmptyImageRepositories").then((m) => m.EmptyImageRepositories),
  "restaurants": () => import("./illustrations/EmptyImageRestaurants").then((m) => m.EmptyImageRestaurants),
  "room-types": () => import("./illustrations/EmptyImageRoomTypes").then((m) => m.EmptyImageRoomTypes),
  "rooms": () => import("./illustrations/EmptyImageRooms").then((m) => m.EmptyImageRooms),
  "saved-games": () => import("./illustrations/EmptyImageSavedGames").then((m) => m.EmptyImageSavedGames),
  "saved-places": () => import("./illustrations/EmptyImageSavedPlaces").then((m) => m.EmptyImageSavedPlaces),
  "scenes": () => import("./illustrations/EmptyImageScenes").then((m) => m.EmptyImageScenes),
  "scheduled-posts": () => import("./illustrations/EmptyImageScheduledPosts").then((m) => m.EmptyImageScheduledPosts),
  "scooters": () => import("./illustrations/EmptyImageScooters").then((m) => m.EmptyImageScooters),
  "scores": () => import("./illustrations/EmptyImageScores").then((m) => m.EmptyImageScores),
  "screenshots": () => import("./illustrations/EmptyImageScreenshots").then((m) => m.EmptyImageScreenshots),
  "seats": () => import("./illustrations/EmptyImageSeats").then((m) => m.EmptyImageSeats),
  "secrets": () => import("./illustrations/EmptyImageSecrets").then((m) => m.EmptyImageSecrets),
  "segments": () => import("./illustrations/EmptyImageSegments").then((m) => m.EmptyImageSegments),
  "sellers": () => import("./illustrations/EmptyImageSellers").then((m) => m.EmptyImageSellers),
  "sensors": () => import("./illustrations/EmptyImageSensors").then((m) => m.EmptyImageSensors),
  "sessions": () => import("./illustrations/EmptyImageSessions").then((m) => m.EmptyImageSessions),
  "shared": () => import("./illustrations/EmptyImageShared").then((m) => m.EmptyImageShared),
  "shifts": () => import("./illustrations/EmptyImageShifts").then((m) => m.EmptyImageShifts),
  "shipments": () => import("./illustrations/EmptyImageShipments").then((m) => m.EmptyImageShipments),
  "shows": () => import("./illustrations/EmptyImageShows").then((m) => m.EmptyImageShows),
  "sites": () => import("./illustrations/EmptyImageSites").then((m) => m.EmptyImageSites),
  "skus": () => import("./illustrations/EmptyImageSkus").then((m) => m.EmptyImageSkus),
  "sleep": () => import("./illustrations/EmptyImageSleep").then((m) => m.EmptyImageSleep),
  "stops": () => import("./illustrations/EmptyImageStops").then((m) => m.EmptyImageStops),
  "streaks": () => import("./illustrations/EmptyImageStreaks").then((m) => m.EmptyImageStreaks),
  "students": () => import("./illustrations/EmptyImageStudents").then((m) => m.EmptyImageStudents),
  "subscribers": () => import("./illustrations/EmptyImageSubscribers").then((m) => m.EmptyImageSubscribers),
  "subscriptions": () => import("./illustrations/EmptyImageSubscriptions").then((m) => m.EmptyImageSubscriptions),
  "suppliers": () => import("./illustrations/EmptyImageSuppliers").then((m) => m.EmptyImageSuppliers),
  "surveys": () => import("./illustrations/EmptyImageSurveys").then((m) => m.EmptyImageSurveys),
  "tables": () => import("./illustrations/EmptyImageTables").then((m) => m.EmptyImageTables),
  "tabs": () => import("./illustrations/EmptyImageTabs").then((m) => m.EmptyImageTabs),
  "tags": () => import("./illustrations/EmptyImageTags").then((m) => m.EmptyImageTags),
  "teams": () => import("./illustrations/EmptyImageTeams").then((m) => m.EmptyImageTeams),
  "templates": () => import("./illustrations/EmptyImageTemplates").then((m) => m.EmptyImageTemplates),
  "test-runs": () => import("./illustrations/EmptyImageTestRuns").then((m) => m.EmptyImageTestRuns),
  "threads": () => import("./illustrations/EmptyImageThreads").then((m) => m.EmptyImageThreads),
  "tracking": () => import("./illustrations/EmptyImageTracking").then((m) => m.EmptyImageTracking),
  "trash": () => import("./illustrations/EmptyImageTrash").then((m) => m.EmptyImageTrash),
  "tray": () => import("./illustrations/EmptyImageTray").then((m) => m.EmptyImageTray),
  "vehicles": () => import("./illustrations/EmptyImageVehicles").then((m) => m.EmptyImageVehicles),
  "versions": () => import("./illustrations/EmptyImageVersions").then((m) => m.EmptyImageVersions),
  "videos": () => import("./illustrations/EmptyImageVideos").then((m) => m.EmptyImageVideos),
  "viewings": () => import("./illustrations/EmptyImageViewings").then((m) => m.EmptyImageViewings),
  "visas": () => import("./illustrations/EmptyImageVisas").then((m) => m.EmptyImageVisas),
  "voicemails": () => import("./illustrations/EmptyImageVoicemails").then((m) => m.EmptyImageVoicemails),
  "wallet": () => import("./illustrations/EmptyImageWallet").then((m) => m.EmptyImageWallet),
  "wallets": () => import("./illustrations/EmptyImageWallets").then((m) => m.EmptyImageWallets),
  "warehouses": () => import("./illustrations/EmptyImageWarehouses").then((m) => m.EmptyImageWarehouses),
  "watchlist": () => import("./illustrations/EmptyImageWatchlist").then((m) => m.EmptyImageWatchlist),
  "weather": () => import("./illustrations/EmptyImageWeather").then((m) => m.EmptyImageWeather),
  "webhooks": () => import("./illustrations/EmptyImageWebhooks").then((m) => m.EmptyImageWebhooks),
  "workouts": () => import("./illustrations/EmptyImageWorkouts").then((m) => m.EmptyImageWorkouts),
} satisfies Record<string, () => Promise<SvgComponent>>;

export type EmptyIllustrationName = keyof typeof ILLUSTRATION_LOADERS;

const LAZY_COMPONENT_CACHE = new Map<EmptyIllustrationName, SvgComponent>();
const RESOLVED_COMPONENT_CACHE = new Map<EmptyIllustrationName, SvgComponent>([
  ["default", EmptyImageDefault],
]);

const KEYWORD_RULES: ReadonlyArray<{
  pattern: RegExp;
  name: EmptyIllustrationName;
}> = [
  // Calendar, Meetings, Events & Interviews
  { pattern: /\b(interviews?|appointments?|meetings?|calendars?|events?|bookings?|sessions?|slots?)\b/i, name: "appointments" },

  // Leave, Shifts, Attendance & Time
  { pattern: /\b(leaves?|pto|vacations?|time\s*off|holidays?|absences?|sick|casual\s*leave|annual\s*leave)\b/i, name: "leave-requests" },
  { pattern: /\b(shifts?|rosters?|schedules?|rotations?|schedule\s*templates?)\b/i, name: "shifts" },
  { pattern: /\b(attendance|punch(?:es)?|clock\s*in|clock\s*out|timesheets?|overtime|hours?\s*logged|regularizations?|biometric)\b/i, name: "hours-logged" },

  // Recruitment, ATS, Hiring & Onboarding
  { pattern: /\b(job\s*openings?|job\s*postings?|requisitions?|vacanc(?:y|ies)|careers?|hiring|open\s*roles?)\b/i, name: "job-openings" },
  { pattern: /\b(candidates?|applicants?|talent\s*pool|shortlists?|resumes?|cvs?)\b/i, name: "candidates" },
  { pattern: /\b(applications?|offer\s*letters?|onboarding|offboarding|resignations?|exit|probation|terminations?)\b/i, name: "applications" },
  { pattern: /\b(attendees?|participants?|rsvps?|guests?)\b/i, name: "attendees" },

  // Payroll, Finance, Accounting, Expenses & Billing
  { pattern: /\b(expenses?|reimbursements?|petty\s*cash|claims?|travel\s*claims?)\b/i, name: "expenses" },
  { pattern: /\b(payslips?|receipts?|invoices?|vouchers?|bills?|tax(?:es)?|form\s*16|statutory|challans?)\b/i, name: "receipts" },
  { pattern: /\b(budgets?|payroll|salar(?:y|ies)|compensation|bonus(?:es)?|increments?|ctc|pay\s*runs?|fiscal|ledgers?|journals?|accounting|coa|trial\s*balance)\b/i, name: "budgets" },
  { pattern: /\b(banks?|account\s*numbers?|ifsc|routing|reconciliation)\b/i, name: "bank-accounts" },
  { pattern: /\b(wallets?|loans?|advances?|ewa|earned\s*wage|payments?|payouts?|transactions?|refunds?)\b/i, name: "wallet" },
  { pattern: /\b(calculations?|formulas?|calculators?|deductions?|allowances?|slabs?)\b/i, name: "calculations" },
  { pattern: /\b(subscriptions?|plans?|licenses?|billing\s*cycles?|renewals?)\b/i, name: "subscriptions" },
  { pattern: /\b(price\s*history|pricing|rate\s*cards?)\b/i, name: "price-history" },

  // Communication, Chat, Calls & Notifications
  { pattern: /\b(calls?|dialer|phones?|ring|missed\s*calls?|video\s*calls?|voice\s*calls?)\b/i, name: "calls" },
  { pattern: /\b(voicemails?|voice\s*notes?|audio\s*notes?|recordings?)\b/i, name: "voicemails" },
  { pattern: /\b(conversations?|inbox|direct\s*chats?|dms?)\b/i, name: "conversations" },
  { pattern: /\b(chats?|messages?|messaging|repl(?:y|ies)|discussions?|comments?)\b/i, name: "chat" },
  { pattern: /\b(threads?|sub-threads?)\b/i, name: "threads" },
  { pattern: /\b(groups?|channels?|communit(?:y|ies)|circles?)\b/i, name: "groups" },
  { pattern: /\b(mentions?|@)\b/i, name: "mentions" },
  { pattern: /\b(notifications?|announcements?|broadcasts?|notices?|bulletins?|reminders?)\b/i, name: "bell" },
  { pattern: /\b(alerts?|warnings?|escalations?|breach(?:es)?|slas?)\b/i, name: "alerts" },
  { pattern: /\b(all\s*clear|caught\s*up|zero\s*open|no\s*errors?|no\s*issues?|no\s*violations?|posh|compliance\s*clear)\b/i, name: "all-clear" },
  { pattern: /\b(email\s*templates?|mail\s*templates?|newsletters?)\b/i, name: "email-templates" },
  { pattern: /\b(surveys?|polls?|questionnaires?|votes?|pulse)\b/i, name: "surveys" },
  { pattern: /\b(feedback|reviews?|appraisals?|ratings?|stars?|performance\s*reviews?|360)\b/i, name: "feedback" },

  // Organization, People, HR & Performance
  { pattern: /\b(departments?|org\s*chart|divisions?|units?|hierarchy|reporting)\b/i, name: "departments" },
  { pattern: /\b(teams?|employees?|staff|colleagues?|members?|directory|people|workforce|managers?|hr)\b/i, name: "teams" },
  { pattern: /\b(achievements?|awards?|recognitions?|badges?|okrs?|goals?|milestones?|troph(?:y|ies))\b/i, name: "achievements" },
  { pattern: /\b(leaderboards?|rankings?|top\s*performers?)\b/i, name: "leaderboard" },
  { pattern: /\b(courses?|trainings?|learning|lms|workshops?|bootcamps?|academ(?:y|ies))\b/i, name: "courses" },
  { pattern: /\b(lessons?|modules?|curriculum)\b/i, name: "lessons" },
  { pattern: /\b(certificates?|certifications?|credentials?|diplomas?|noc|letters?)\b/i, name: "certificates" },
  { pattern: /\b(students?|learners?|trainees?|interns?|enrol)/i, name: "students" },
  { pattern: /\b(cases?|grievances?|complaints?|disciplinary|tickets?|support|disputes?|legal|compliance|policy\s*cases?)\b/i, name: "cases" },
  { pattern: /\b(help\s*articles?|helpdesk|faqs?|support\s*center)\b/i, name: "help-articles" },
  { pattern: /\b(knowledge\s*base|wiki|handbooks?|playbooks?|sops?|guides?|manuals?)\b/i, name: "knowledge-base" },

  // CRM, Sales, Commerce, Inventory & Projects
  { pattern: /\b(leads?|prospects?|funnels?|enquir(?:y|ies)|inquir(?:y|ies))\b/i, name: "leads" },
  { pattern: /\b(deals?|opportunit(?:y|ies)|pipeline\s*stages?|proposals?|quotes?|quotations?)\b/i, name: "deals" },
  { pattern: /\b(customers?|clients?|contacts?|account\s*lists?|crm)\b/i, name: "customers" },
  { pattern: /\b(contracts?|agreements?|ndas?|sla\s*contracts?|vendor\s*contracts?)\b/i, name: "contracts" },
  { pattern: /\b(campaigns?|marketing|outreach|blasts?)\b/i, name: "campaigns" },
  { pattern: /\b(promotions?|promos?|discounts?|coupons?|offers?)\b/i, name: "promotions" },
  { pattern: /\b(suppliers?|vendors?|manufacturers?)\b/i, name: "suppliers" },
  { pattern: /\b(sellers?|merchants?|stores?|pos|retail)\b/i, name: "sellers" },
  { pattern: /\b(warehouses?|godowns?|depots?|bins?|racks?)\b/i, name: "warehouses" },
  { pattern: /\b(inventory|stock|adjustments?|catalogs?|products?|items?)\b/i, name: "inventory" },
  { pattern: /\b(skus?|barcodes?|variants?|price\s*tags?)\b/i, name: "skus" },
  { pattern: /\b(shipments?|dispatch(?:es)?|deliver(?:y|ies)|couriers?|freight|transfers?)\b/i, name: "shipments" },
  { pattern: /\b(packages?|orders?|sales\s*orders?|purchase\s*orders?|parcels?)\b/i, name: "packages" },
  { pattern: /\b(tracking|routes?|field\s*visits?|check-in\s*routes?)\b/i, name: "tracking" },
  { pattern: /\b(pipelines?|kanban|boards?|sprints?|workflows?|charters?|challenges?|projects?)\b/i, name: "pipelines" },
  { pattern: /\b(tasks?|todos?|to-dos?|assignments?|checklists?|action\s*items?|backlogs?)\b/i, name: "assignments" },

  // Assets, Devices, Security, Developer & AI
  { pattern: /\b(assets?|equipment|hardware|laptops?|it\s*assets?|inventory\s*assets?)\b/i, name: "assets" },
  { pattern: /\b(devices?|terminals?|kiosks?|mobile\s*devices?|biometric\s*devices?)\b/i, name: "devices" },
  { pattern: /\b(audits?|activity\s*logs?|history|changelogs?|ledger\s*logs?|login\s*history|logs?)\b/i, name: "audit-logs" },
  { pattern: /\b(permissions?|roles?|rbac|access\s*control|security|locks?|mfa|2fa)\b/i, name: "permissions" },
  { pattern: /\b(secrets?|api\s*keys?|vaults?|tokens?|credential\s*keys?)\b/i, name: "secrets" },
  { pattern: /\b(webhooks?|callbacks?|endpoints?|event\s*hooks?)\b/i, name: "webhooks" },
  { pattern: /\b(connections?|integrations?|connectors?|sync|plugins?|marketplace)\b/i, name: "connections" },
  { pattern: /\b(backups?|snapshots?|restore|archives?)\b/i, name: "backups" },
  { pattern: /\b(agents?|copilots?|bots?|ai\s*assistants?)\b/i, name: "agents" },
  { pattern: /\b(prompts?|ai\s*writer|generations?|ocr)\b/i, name: "prompts" },
  { pattern: /\b(models?|ml|ai\s*models?)\b/i, name: "models" },
  { pattern: /\b(dashboards?|overviews?|executive|summar(?:y|ies)|kpis?)\b/i, name: "dashboards" },
  { pattern: /\b(charts?|analytics|reports?|trends?|forecasts?|insights?)\b/i, name: "charts" },
  { pattern: /\b(metrics?|scores?|benchmarks?)\b/i, name: "metrics" },
  { pattern: /\b(data\s*sources?|databases?|datasets?|imports?)\b/i, name: "data-sources" },
  { pattern: /\b(quer(?:y|ies)|sql)\b/i, name: "queries" },
  { pattern: /\b(tables?|grids?|sheets?)\b/i, name: "tables" },

  // Travel, Locations, Documents, Files & Essentials
  { pattern: /\b(visas?|passports?|immigration|work\s*permits?)\b/i, name: "visas" },
  { pattern: /\b(flights?|trips?|business\s*trips?|travel|itinerar(?:y|ies))\b/i, name: "flights" },
  { pattern: /\b(locations?|branch(?:es)?|offices?|geofences?|sites?|address(?:es)?|maps?)\b/i, name: "locations" },
  { pattern: /\b(vehicles?|fleets?|cars?|transport)\b/i, name: "vehicles" },
  { pattern: /\b(attachments?|media|shared\s*files?)\b/i, name: "attachments" },
  { pattern: /\b(photos?|images?|galler(?:y|ies)|avatars?|selfies?)\b/i, name: "photos" },
  { pattern: /\b(videos?|clips?|streams?)\b/i, name: "videos" },
  { pattern: /\b(documents?|files?|folders?|repositor(?:y|ies)|vaults?|polic(?:y|ies)|records?)\b/i, name: "folder" },
  { pattern: /\b(forms?|submissions?|custom\s*fields?|field\s*rules?)\b/i, name: "forms" },
  { pattern: /\b(templates?|blueprints?|layouts?)\b/i, name: "templates" },
  { pattern: /\b(notes?|memos?|scratchpads?|journal\s*notes?)\b/i, name: "notes" },
  { pattern: /\b(drafts?)\b/i, name: "drafts" },
  { pattern: /\b(pinned|starred|bookmarks?|saved|favorites?)\b/i, name: "pinned" },
  { pattern: /\b(downloads?)\b/i, name: "downloads" },
  { pattern: /\b(exports?|csv|xlsx|pdf)\b/i, name: "exports" },
  { pattern: /\b(trash|deleted|recycle|bins?)\b/i, name: "trash" },
  { pattern: /\b(tags?|labels?|categor(?:y|ies))\b/i, name: "tags" },
  { pattern: /\b(versions?|revisions?)\b/i, name: "versions" },
  { pattern: /\b(search|filters?|matching|no\s*results?)\b/i, name: "dots" },
];

export function resolveEmptyIllustrationName(hints: {
  illustration?: EmptyIllustrationName;
  title?: string;
  description?: string;
  pathname?: string;
}): EmptyIllustrationName {
  if (hints.illustration && Object.prototype.hasOwnProperty.call(ILLUSTRATION_LOADERS, hints.illustration)) {
    return hints.illustration;
  }

  const combined = [hints.title, hints.description, hints.pathname]
    .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
    .join(" ");

  if (combined) {
    for (const rule of KEYWORD_RULES) {
      if (rule.pattern.test(combined)) {
        return rule.name;
      }
    }
  }

  return "default";
}

export function getEmptyIllustrationComponent(name: EmptyIllustrationName): SvgComponent {
  if (name === "default") {
    return EmptyImageDefault;
  }

  const existingWrapper = LAZY_COMPONENT_CACHE.get(name);
  if (existingWrapper) {
    return existingWrapper;
  }

  const loader = ILLUSTRATION_LOADERS[name];
  if (!loader) {
    return EmptyImageDefault;
  }

  const LazyIllustration: SvgComponent = function LazyEmptyIllustration(props) {
    const [LoadedComponent, setLoadedComponent] = useState<SvgComponent | null>(
      () => RESOLVED_COMPONENT_CACHE.get(name) ?? null
    );

    useEffect(() => {
      if (LoadedComponent) return;
      let active = true;
      loader()
        .then((resolved) => {
          const component = resolved || EmptyImageDefault;
          RESOLVED_COMPONENT_CACHE.set(name, component);
          if (active) {
            setLoadedComponent(() => component);
          }
        })
        .catch(() => {
          RESOLVED_COMPONENT_CACHE.set(name, EmptyImageDefault);
          if (active) {
            setLoadedComponent(() => EmptyImageDefault);
          }
        });
      return () => {
        active = false;
      };
    }, [LoadedComponent]);

    return createElement(LoadedComponent || EmptyImageDefault, props);
  };

  LazyIllustration.displayName = `LazyEmptyIllustration(${name})`;
  LAZY_COMPONENT_CACHE.set(name, LazyIllustration);
  return LazyIllustration;
}
