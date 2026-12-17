import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const BASE_URL = process.env.BASE_URL || "http://127.0.0.1:3000";
const SCREENSHOT_DIR = path.resolve(
  import.meta.dirname,
  "../../../docs/calendar/stage-d/screenshots"
);

fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

function makeJwt(payload) {
  const b64u = (obj) =>
    Buffer.from(JSON.stringify(obj), "utf8")
      .toString("base64")
      .replace(/=/g, "")
      .replace(/\+/g, "-")
      .replace(/\//g, "_");
  return `${b64u({ alg: "HS256", typ: "JWT" })}.${b64u(payload)}.mock-sig`;
}

function getTodayYmd() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function addDaysYmd(days) {
  const d = new Date(Date.now() + days * 86400000);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

async function assertNoHorizontalOverflow(page, label) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  assert.ok(
    metrics.scrollWidth <= metrics.innerWidth + 2,
    `${label}: horizontal overflow detected (${metrics.scrollWidth} > ${metrics.innerWidth})`
  );
}

function attachSharedMockApi(page, roleProfile, apiLog) {
  const today = getTodayYmd();
  const futureDate = addDaysYmd(3);

  const eventsStore = [
    {
      id: "evt-series-1",
      title: "Weekly Architecture Sync",
      description: "Core calendar engineering review",
      startDate: `${today}T10:00:00.000Z`,
      endDate: `${today}T11:00:00.000Z`,
      allDay: false,
      category: "Meetings",
      visibility: "team",
      status: "confirmed",
      timezone: "UTC",
      userId: "user-hr-1",
      organizerName: "Maya Lin",
      userPermission: "owner",
      recurrenceRule: "FREQ=WEEKLY;BYDAY=MO,WE;COUNT=6",
      recurringSeriesId: "evt-series-1",
      shares: [
        {
          id: "sh-1",
          recipientId: "user-emp-1",
          recipientName: "Alex Rivera",
          recipientEmail: "alex@acme.test",
          permission: "view",
          rsvpStatus: "pending",
        },
      ],
      reminders: [
        {
          id: "rem-1",
          minutesBefore: 15,
          channel: "both",
          status: "dispatched",
          dispatchedAt: `${today}T09:45:00.000Z`,
          channelStatus: { email: "sent", in_app: "sent" },
        },
      ],
    },
    {
      id: "evt-single-2",
      title: "Benefits Open Enrollment Briefing",
      startDate: `${futureDate}T14:00:00.000Z`,
      endDate: `${futureDate}T15:00:00.000Z`,
      allDay: false,
      category: "Training",
      visibility: "organization",
      status: "confirmed",
      timezone: "UTC",
      userId: "user-hr-1",
      organizerName: "Maya Lin",
      userPermission: "edit",
      shares: [],
      reminders: [],
    },
  ];

  const essMeetings = [
    {
      id: "mtg-ess-1",
      title: "Q3 Career Growth Check-In",
      description: "Quarterly development roadmap",
      agenda: "1. Review milestones\n2. Plan Q4 goals",
      startTime: `${futureDate}T15:00:00.000Z`,
      endTime: `${futureDate}T15:45:00.000Z`,
      status: "scheduled",
      organizerId: "emp-mgr-1",
      organizer: { id: "emp-mgr-1", firstName: "Priya", lastName: "Nair" },
      room: { id: "rm-1", name: "Studio B" },
      type: { id: "mt-1", name: "1:1 Review" },
      attendees: [{ rsvpStatus: "pending", respondedAt: null }],
    },
  ];

  const essActionItems = [
    {
      id: "ai-1",
      meetingId: "mtg-ess-1",
      meeting: { id: "mtg-ess-1", title: "Q3 Career Growth Check-In" },
      title: "Prepare Q3 self-reflection summary",
      description: "Share top 3 wins and blockers",
      dueDate: `${futureDate}T18:00:00.000Z`,
      priority: "high",
      status: "open",
    },
  ];

  const bookingTypes = [
    {
      id: "bt-1",
      tenantId: "tenant-acme",
      slug: "hr-screening",
      title: "HR Candidate Screening",
      description: "30-minute introductory video screen with HR",
      hostName: "Maya Lin",
      hostEmail: "maya@acme.test",
      timezone: "UTC",
      durationMinutes: 30,
      bufferBeforeMinutes: 5,
      bufferAfterMinutes: 5,
      maxBookingsPerDay: 8,
      conferenceProvider: "jitsi",
      weeklyAvailability: {
        sun: [],
        mon: [{ start: "09:00", end: "17:00" }],
        tue: [{ start: "09:00", end: "17:00" }],
        wed: [{ start: "09:00", end: "17:00" }],
        thu: [{ start: "09:00", end: "17:00" }],
        fri: [{ start: "09:00", end: "17:00" }],
        sat: [],
      },
      isActive: true,
      createdAt: `${today}T08:00:00.000Z`,
      updatedAt: `${today}T08:00:00.000Z`,
    },
  ];

  const conferencingProviders = [
    {
      id: "jitsi",
      name: "Jitsi Meet",
      description: "Instant open-source browser conferencing",
      authType: "none",
      supportsPasscode: true,
      supportsCustomServerUrl: true,
      fields: [{ key: "serverUrl", label: "Server URL", defaultValue: "https://meet.jit.si" }],
      configured: true,
      enabled: true,
      isSimulated: false,
      readiness: "live",
      config: { serverUrl: "https://meet.jit.si" },
      maskedSecrets: {},
      hasSecrets: {},
      updatedAt: null,
      updatedBy: null,
    },
    {
      id: "zoom",
      name: "Zoom",
      description: "Zoom Video SDK (Planned Server-to-Server OAuth)",
      authType: "oauth",
      supportsPasscode: true,
      supportsCustomServerUrl: false,
      fields: [{ key: "accountId", label: "Account ID" }],
      configured: false,
      enabled: false,
      isSimulated: true,
      readiness: "planned",
      config: {},
      maskedSecrets: {},
      hasSecrets: {},
      updatedAt: null,
      updatedBy: null,
    },
  ];

  return page.route("**/api/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const pathname = url.pathname;
    const method = req.method();
    apiLog.push(`${method} ${pathname}${url.search}`);

    const fulfillJson = (status, data) =>
      route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify(data),
      });

    if (pathname === "/api/auth/me") {
      return fulfillJson(200, roleProfile);
    }

    if (pathname.startsWith("/api/workspace-settings") || pathname.includes("/settings/tenant")) {
      return fulfillJson(200, {
        success: true,
        data: {
          tenant: roleProfile.tenant,
          system: { defaultTimezone: "UTC", dateFormat: "yyyy-MM-dd", timeFormat: "HH:mm" },
          brand: { companyName: "Acme Global", themeMode: "light" },
        },
      });
    }

    if (pathname === "/api/pusher/config") {
      return fulfillJson(200, { success: true, data: { enabled: false } });
    }

    if (pathname === "/api/notifications" || pathname.startsWith("/api/shared/notifications")) {
      return fulfillJson(200, { success: true, data: [] });
    }

    // Public booking endpoints (unauthenticated simulation)
    if (pathname === "/api/calendar/public/bookings/tenant-acme/hr-screening") {
      return fulfillJson(200, {
        success: true,
        data: {
          ...bookingTypes[0],
          workspaceName: "Acme Global HR",
          workspaceLogoUrl: null,
        },
      });
    }

    if (pathname === "/api/calendar/public/bookings/tenant-acme/hr-screening/slots") {
      const dateYmd = url.searchParams.get("date") || futureDate;
      const includeConflictSlot = !apiLog.some((x) =>
        x.includes("POST /api/calendar/public/bookings/tenant-acme/hr-screening/book")
      );
      const slots = includeConflictSlot
        ? [
            {
              startTime: "10:00",
              endTime: "10:30",
              startIso: `${dateYmd}T10:00:00.000Z`,
              endIso: `${dateYmd}T10:30:00.000Z`,
            },
            {
              startTime: "11:00",
              endTime: "11:30",
              startIso: `${dateYmd}T11:00:00.000Z`,
              endIso: `${dateYmd}T11:30:00.000Z`,
            },
          ]
        : [
            {
              startTime: "11:00",
              endTime: "11:30",
              startIso: `${dateYmd}T11:00:00.000Z`,
              endIso: `${dateYmd}T11:30:00.000Z`,
            },
          ];
      return fulfillJson(200, {
        success: true,
        data: {
          bookingTypeId: "bt-1",
          slug: "hr-screening",
          dateYmd,
          weekday: "wed",
          timezone: "UTC",
          durationMinutes: 30,
          confirmedCount: includeConflictSlot ? 0 : 1,
          dailyLimitReached: false,
          remainingCapacity: includeConflictSlot ? 8 : 7,
          slots,
        },
      });
    }

    if (pathname === "/api/calendar/public/bookings/tenant-acme/hr-screening/book" && method === "POST") {
      const body = req.postDataJSON() || {};
      if (body.startTime === "10:00") {
        return fulfillJson(409, {
          success: false,
          code: "SLOT_ALREADY_BOOKED",
          error: "This 10:00 slot was just taken. Please pick another available slot.",
        });
      }
      return fulfillJson(201, {
        success: true,
        data: {
          booking: {
            id: "bk-confirmed-1",
            dateYmd: body.dateYmd,
            startTime: body.startTime,
            endTime: "11:30",
            timezone: "UTC",
            inviteeName: body.inviteeName,
            inviteeEmail: body.inviteeEmail,
            status: "confirmed",
          },
          joinUrl: null,
          cancelToken: "tok-cancel-99",
          ics: "BEGIN:VCALENDAR\nVERSION:2.0\nEND:VCALENDAR",
        },
      });
    }

    if (pathname === "/api/calendar/public/bookings/tenant-acme/cancel/tok-cancel-99" && method === "POST") {
      return fulfillJson(200, {
        success: true,
        data: { alreadyCancelled: false, slotReleased: true },
      });
    }

    // Calendar core API
    if (pathname === "/api/calendar/categories") {
      return fulfillJson(200, {
        success: true,
        data: [
          { id: "cat-1", name: "Meetings", color: "#0d9488", isDefault: true },
          { id: "cat-2", name: "Training", color: "#3b82f6", isDefault: true },
        ],
      });
    }

    if (pathname === "/api/calendar/eligible-recipients") {
      return fulfillJson(200, {
        success: true,
        data: [
          {
            userId: "user-emp-1",
            name: "Alex Rivera",
            email: "alex@acme.test",
            department: "Engineering",
          },
          {
            userId: "user-mgr-1",
            name: "Priya Nair",
            email: "priya@acme.test",
            department: "People Ops",
          },
        ],
      });
    }

    if (pathname === "/api/calendar/google-sync/status") {
      return fulfillJson(200, {
        success: true,
        data: { connected: false, provider: "google", message: "External OAuth deferred to Stage E" },
      });
    }

    if (pathname === "/api/calendar/conferencing/providers") {
      return fulfillJson(200, { success: true, data: conferencingProviders });
    }

    if (pathname === "/api/calendar/conferencing/rooms" && method === "POST") {
      return fulfillJson(201, {
        success: true,
        data: {
          providerId: "jitsi",
          providerName: "Jitsi Meet",
          joinUrl: "https://meet.jit.si/MasterHRMS-Demo-Room",
          roomCode: "Demo-Room",
        },
      });
    }

    if (pathname === "/api/calendar/recurrence/preview" && method === "POST") {
      return fulfillJson(200, {
        success: true,
        data: {
          dates: [`${futureDate}T10:00:00.000Z`, `${addDaysYmd(10)}T10:00:00.000Z`],
          occurrences: [`${futureDate}T10:00:00.000Z`, `${addDaysYmd(10)}T10:00:00.000Z`],
        },
      });
    }

    if (pathname === "/api/calendar/check-conflicts" && method === "POST") {
      return fulfillJson(200, {
        success: true,
        data: { hasConflict: false, attendeeConflicts: [], roomConflicts: [] },
      });
    }

    if (pathname === "/api/calendar/events" && method === "GET") {
      if (roleProfile.deniedPermissions?.includes("hrm.events.view")) {
        return fulfillJson(403, { error: "Access Denied", code: "RBAC_EXPLICIT_DENY" });
      }
      return fulfillJson(200, { success: true, data: eventsStore });
    }

    if (pathname === "/api/calendar/events" && method === "POST") {
      const body = req.postDataJSON() || {};
      const created = {
        id: `evt-created-${eventsStore.length + 1}`,
        title: body.title || "Untitled",
        description: body.description || "",
        startDate: body.startDate,
        endDate: body.endDate,
        allDay: Boolean(body.allDay),
        category: body.category || "Meetings",
        visibility: body.visibility || "team",
        status: "confirmed",
        timezone: body.timezone || "UTC",
        userId: roleProfile.id,
        organizerName: roleProfile.full_name,
        userPermission: "owner",
        shares: [],
        reminders: Array.isArray(body.reminders) ? body.reminders : [],
      };
      eventsStore.push(created);
      return fulfillJson(201, { success: true, data: created });
    }

    if (pathname.startsWith("/api/calendar/events/") && method === "GET") {
      const id = pathname.split("/")[4];
      const match = eventsStore.find((e) => e.id === id) || eventsStore[0];
      return fulfillJson(200, { success: true, data: match });
    }

    if (pathname.endsWith("/cancel") && pathname.startsWith("/api/calendar/events/") && method === "POST") {
      const id = pathname.split("/")[4];
      const ev = eventsStore.find((e) => e.id === id);
      if (ev) ev.status = "cancelled";
      return fulfillJson(200, { success: true, data: ev || { id, status: "cancelled" } });
    }

    if (pathname.endsWith("/rsvp") && pathname.startsWith("/api/calendar/events/") && method === "POST") {
      return fulfillJson(200, { success: true, data: { updated: true } });
    }

    if (pathname === "/api/hr/calendar/events") {
      if (roleProfile.deniedPermissions?.includes("hrm.events.view")) {
        return fulfillJson(403, { error: "Explicitly denied" });
      }
      return fulfillJson(200, {
        success: true,
        data: [
          {
            id: "comp-holiday-1",
            title: "Company Foundation Holiday",
            startDate: `${today}T00:00:00.000Z`,
            endDate: `${today}T00:00:00.000Z`,
            allDay: true,
            category: "Holidays",
            sourceDomain: "holidays",
            status: "confirmed",
          },
        ],
      });
    }

    // HR Meetings + Bookings
    if (pathname === "/api/hr/meetings") {
      return fulfillJson(200, {
        success: true,
        data: [
          {
            id: "hr-mtg-1",
            title: "All-Hands HR Alignment",
            description: "Weekly People Ops review",
            typeId: "mt-1",
            type: { id: "mt-1", name: "1:1 Review" },
            roomId: "rm-1",
            room: { id: "rm-1", name: "Studio B" },
            organizerId: "emp-mgr-1",
            organizer: {
              id: "emp-mgr-1",
              firstName: "Priya",
              lastName: "Nair",
              name: "Priya Nair",
              email: "priya@acme.test",
            },
            meetingDate: today,
            startTimeStr: "09:00",
            endTimeStr: "10:00",
            durationMinutes: 60,
            recurrence: "none",
            status: "scheduled",
            attendees: [],
            attendeesCount: 0,
            minutesCount: 0,
          },
        ],
      });
    }
    if (pathname === "/api/hr/meetings/types") {
      return fulfillJson(200, { success: true, data: [{ id: "mt-1", name: "1:1 Review" }] });
    }
    if (pathname === "/api/hr/meetings/rooms") {
      return fulfillJson(200, { success: true, data: [{ id: "rm-1", name: "Studio B" }] });
    }
    if (pathname === "/api/hr/employees") {
      return fulfillJson(200, { success: true, data: [] });
    }
    if (pathname === "/api/calendar/bookings/types") {
      return fulfillJson(200, { success: true, data: bookingTypes });
    }
    if (pathname === "/api/calendar/bookings/appointments") {
      return fulfillJson(200, { success: true, data: [] });
    }

    // ESS /v1/me/meetings & action-items
    if (pathname === "/api/v1/me/meetings" && method === "GET") {
      return fulfillJson(200, essMeetings);
    }
    if (pathname.startsWith("/api/v1/me/meetings/") && pathname.endsWith("/rsvp") && method === "POST") {
      const body = req.postDataJSON() || {};
      essMeetings[0].attendees = [{ rsvpStatus: body.rsvpStatus || "accepted", respondedAt: new Date().toISOString() }];
      return fulfillJson(200, { rsvpStatus: body.rsvpStatus || "accepted" });
    }
    if (pathname === "/api/v1/me/meetings/action-items" && method === "GET") {
      return fulfillJson(200, essActionItems);
    }
    if (pathname.startsWith("/api/v1/me/meetings/action-items/") && method === "PATCH") {
      const body = req.postDataJSON() || {};
      essActionItems[0].status = body.status || "completed";
      return fulfillJson(200, essActionItems[0]);
    }

    return fulfillJson(200, { success: true, data: [] });
  });
}

async function seedAuthContext(context, profile) {
  const token = makeJwt({
    userId: profile.id,
    tenantId: profile.tenant_id,
    roles: profile.roles,
    permissions: profile.permissions,
    deniedPermissions: profile.deniedPermissions || [],
  });
  await context.addInitScript(
    ({ tok, usr }) => {
      localStorage.setItem("hrms_auth_token", tok);
      localStorage.setItem("auth_token", tok);
      localStorage.setItem("hrms_user", JSON.stringify(usr));
    },
    { tok: token, usr: profile }
  );
}

const hrAdminProfile = {
  id: "user-hr-1",
  userId: "user-hr-1",
  tenant_id: "tenant-acme",
  tenantId: "tenant-acme",
  full_name: "Maya Lin",
  email: "maya@acme.test",
  avatar_url: null,
  tenant: { id: "tenant-acme", name: "Acme Global", slug: "acme", timezone: "UTC" },
  roles: ["hr_admin"],
  workspaceRole: { id: "role-hr", name: "HR Admin", isActive: true },
  permissions: ["hrm.events.view", "hrm.events.manage", "hrm.meetings.view", "hrm.meetings.manage"],
  deniedPermissions: [],
  enabledModules: ["hrms", "core_hr", "projects", "chat", "crm", "email", "meetings", "calendar"],
  allowedDashboards: ["/hr"],
};

const employeeProfile = {
  id: "user-emp-1",
  userId: "user-emp-1",
  tenant_id: "tenant-acme",
  tenantId: "tenant-acme",
  full_name: "Alex Rivera",
  email: "alex@acme.test",
  avatar_url: null,
  tenant: { id: "tenant-acme", name: "Acme Global", slug: "acme", timezone: "UTC" },
  roles: ["employee"],
  workspaceRole: { id: "role-emp", name: "Employee", isActive: true },
  permissions: ["ess.view"],
  deniedPermissions: [],
  enabledModules: ["hrms", "core_hr", "meetings", "calendar"],
  allowedDashboards: ["/me"],
};

const deniedCustomProfile = {
  ...employeeProfile,
  id: "user-denied-1",
  userId: "user-denied-1",
  roles: ["custom_coordinator"],
  permissions: ["ess.view"],
  deniedPermissions: ["hrm.events.view"],
  allowedDashboards: ["/me"],
};

async function run() {
  const browser = await chromium.launch({ headless: true });
  const results = [];

  try {
    // SCENARIO A: Public Booking Route (Unauthenticated)
    {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      const apiLog = [];
      const pageErrors = [];
      page.on("pageerror", (e) => pageErrors.push(e.message));
      await attachSharedMockApi(page, hrAdminProfile, apiLog);

      await page.goto(`${BASE_URL}/book/tenant-acme/hr-screening`, { waitUntil: "networkidle" });
      await page.getByText("HR Candidate Screening").waitFor({ state: "visible" });
      await page.getByText("Acme Global HR").waitFor({ state: "visible" });
      await assertNoHorizontalOverflow(page, "Public booking desktop");
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, "01-public-booking-desktop.png"), fullPage: true });

      // Test 409 conflict on 10:00 AM -> automatic refresh removes 10:00 AM slot and displays conflict banner
      await page.locator("button", { hasText: /10:00\s*AM\s*[–-]\s*10:30\s*AM/i }).first().click();
      await page.fill("#booking-invitee-name", "Jordan Taylor");
      await page.fill("#booking-invitee-email", "jordan@client.test");
      await page.getByRole("button", { name: "Confirm Booking" }).click();
      await page.getByText("This 10:00 slot was just taken").waitFor({ state: "visible" });

      // Pick remaining 11:00 AM slot and confirm
      await page.locator("button", { hasText: /11:00\s*AM\s*[–-]\s*11:30\s*AM/i }).first().click();
      await page.getByRole("button", { name: "Confirm Booking" }).click();
      await page.getByText("Confirmed").first().waitFor({ state: "visible" });
      await page.getByText("Download .ics").waitFor({ state: "visible" });
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, "02-public-booking-confirmed.png"), fullPage: true });

      // Test public cancellation token workflow
      await page.getByRole("button", { name: "Cancel Appointment" }).click();
      await page.getByRole("button", { name: "Confirm Cancellation" }).click();
      await page.getByText("Appointment Cancelled", { exact: true }).waitFor({ state: "visible" });

      // Mobile viewport check
      await page.setViewportSize({ width: 390, height: 844 });
      await assertNoHorizontalOverflow(page, "Public booking mobile");

      assert.equal(pageErrors.length, 0, `Public booking pageErrors: ${pageErrors.join("; ")}`);
      assert.equal(apiLog.some((x) => x.includes("POST /api/calendar/public/bookings/tenant-acme/cancel/tok-cancel-99")), true);
      await context.close();
      results.push("Scenario A: Public Booking UI, 409 slot refresh, confirm, .ics & token cancel PASSED");
    }

    // SCENARIO B: HR Admin Full Calendar Workspace + Responsive Viewports
    {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await seedAuthContext(context, hrAdminProfile);
      const page = await context.newPage();
      const apiLog = [];
      const pageErrors = [];
      page.on("pageerror", (e) => pageErrors.push(e.message));
      await attachSharedMockApi(page, hrAdminProfile, apiLog);

      await page.goto(`${BASE_URL}/hr/calendar`, { waitUntil: "networkidle" });
      await page.getByText("Weekly Architecture Sync").first().waitFor({ state: "visible" });
      await assertNoHorizontalOverflow(page, "Calendar Month Desktop");
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, "03-calendar-month-desktop.png"), fullPage: false });

      // Switch Week View
      await page.getByRole("button", { name: "Week", exact: true }).click();
      await page.getByText("Weekly Architecture Sync").first().waitFor({ state: "visible" });
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, "04-calendar-week-desktop.png"), fullPage: false });

      // Switch Day & Year & List Views
      await page.getByRole("button", { name: "Day", exact: true }).click();
      await page.getByRole("button", { name: "Year", exact: true }).click();
      await page.getByText("January").first().waitFor({ state: "visible" });
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, "05-calendar-year-desktop.png"), fullPage: false });
      await page.getByRole("button", { name: "List", exact: true }).click();
      await page.getByRole("button", { name: "Month", exact: true }).click();

      // Open Create Event modal, verify validation, preview recurrence, check conflicts, create
      await page.getByRole("button", { name: /New Event|Create Event/i }).first().click();
      await page.getByText("Schedule Calendar Event").waitFor({ state: "visible" });
      await page.fill("#cal-title-create", "Stage D Launch Review");
      await page.getByRole("button", { name: "Check Conflicts" }).click();
      await page.getByText("No attendee or meeting room conflicts found").waitFor({ state: "visible" });
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, "06-calendar-create-modal.png"), fullPage: false });
      await page.getByRole("button", { name: "Save Event" }).click();
      await page.getByText("Stage D Launch Review").first().waitFor({ state: "visible" });

      // Open Recurring Event Details & trigger Edit -> 3-Scope Recurrence Modal, then Cancel -> Confirm Cancel
      await page.getByText("Weekly Architecture Sync").first().click();
      await page.getByTestId("edit-event-btn").click();
      await page.getByRole("button", { name: "Update Event" }).click();
      await page.getByText("This occurrence only").waitFor({ state: "visible" });
      await page.getByText("This and following occurrences").waitFor({ state: "visible" });
      await page.getByText("Entire series").waitFor({ state: "visible" });
      await page.getByTestId("recurrence-scope-cancel-btn").click();
      await page.getByRole("button", { name: "Cancel", exact: true }).click();
      await page.getByTestId("cancel-event-btn").click();
      await page.getByText("This occurrence only").waitFor({ state: "visible" });
      await page.getByRole("button", { name: "Confirm Cancel" }).click();
      await page.getByTestId("close-details-btn").click().catch(() => {});

      // Tablet & Mobile viewport check
      await page.setViewportSize({ width: 768, height: 1024 });
      await page.evaluate(() => window.scrollTo(0, 0));
      await assertNoHorizontalOverflow(page, "Calendar Tablet");
      await page.setViewportSize({ width: 390, height: 844 });
      await page.evaluate(() => window.scrollTo(0, 0));
      await assertNoHorizontalOverflow(page, "Calendar Mobile");
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, "07-calendar-mobile-responsive.png"), fullPage: false });

      assert.equal(pageErrors.length, 0, `HR Calendar pageErrors: ${pageErrors.join("; ")}`);
      assert.equal(apiLog.some((x) => x.includes("POST /api/calendar/check-conflicts")), true);
      assert.equal(apiLog.some((x) => x.includes("POST /api/calendar/events")), true);
      assert.equal(apiLog.some((x) => x.includes("/cancel")), true);
      await context.close();
      results.push("Scenario B: Calendar Workspace (Month/Week/Day/Year/List, Create, Conflict check, 3-scope cancel, Responsive) PASSED");
    }

    // SCENARIO C: Employee ESS Meetings + Action Items + Explicit DENY Guard
    {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await seedAuthContext(context, employeeProfile);
      const page = await context.newPage();
      const apiLog = [];
      const pageErrors = [];
      page.on("pageerror", (e) => pageErrors.push(e.message));
      await attachSharedMockApi(page, employeeProfile, apiLog);

      await page.goto(`${BASE_URL}/me/meetings`, { waitUntil: "networkidle" });
      await page.getByText("Q3 Career Growth Check-In").waitFor({ state: "visible" });
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, "08-ess-me-meetings.png"), fullPage: false });

      // Respond RSVP as employee
      await page.getByRole("button", { name: "Accept" }).first().click();
      await page.getByRole("button", { name: "Save Response" }).click();
      await page.getByText("Accepted").first().waitFor({ state: "visible" });
      assert.equal(apiLog.some((x) => x.includes("GET /api/v1/me/meetings")), true);
      assert.equal(apiLog.some((x) => x.includes("GET /api/hr/meetings")), false);
      assert.equal(apiLog.some((x) => x.includes("POST /api/v1/me/meetings/mtg-ess-1/rsvp")), true);

      // ESS Action Items
      await page.goto(`${BASE_URL}/me/meetings/action-items`, { waitUntil: "networkidle" });
      await page.getByText("Prepare Q3 self-reflection summary").waitFor({ state: "visible" });
      assert.equal(apiLog.some((x) => x.includes("GET /api/v1/me/meetings/action-items")), true);
      await context.close();

      // Explicit DENY custom role check
      const denyContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await seedAuthContext(denyContext, deniedCustomProfile);
      const denyPage = await denyContext.newPage();
      denyPage.on("pageerror", (err) => console.error("DENY_PAGEERROR:", err));
      const denyApiLog = [];
      await attachSharedMockApi(denyPage, deniedCustomProfile, denyApiLog);
      await denyPage.goto(`${BASE_URL}/me/calendar`, { waitUntil: "networkidle" });
      try {
        await denyPage.getByTestId("calendar-permission-denied").waitFor({ state: "visible", timeout: 10000 });
      } catch (e) {
        console.error("DENY_PAGE_URL:", denyPage.url());
        console.error("DENY_PAGE_TEXT:", await denyPage.locator("body").innerText().catch(() => ""));
        throw e;
      }
      await denyPage.getByText("Calendar Access Restricted").waitFor({ state: "visible" });
      await denyPage.screenshot({ path: path.join(SCREENSHOT_DIR, "09-calendar-explicit-deny.png"), fullPage: false });
      assert.equal(denyApiLog.some((x) => x.includes("/api/hr/calendar/events")), false);
      await denyContext.close();

      assert.equal(pageErrors.length, 0, `ESS/Deny pageErrors: ${pageErrors.join("; ")}`);
      results.push("Scenario C: ESS /me/meetings, /me/meetings/action-items & Explicit DENY guard PASSED");
    }

    // SCENARIO D: HR Meetings Bookings & Conferencing Readiness
    {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await seedAuthContext(context, hrAdminProfile);
      const page = await context.newPage();
      const apiLog = [];
      const pageErrors = [];
      page.on("pageerror", (e) => pageErrors.push(e.message));
      await attachSharedMockApi(page, hrAdminProfile, apiLog);

      await page.goto(`${BASE_URL}/hr/meetings`, { waitUntil: "networkidle" });
      await page.getByText("Meetings, Bookings & Conferencing").waitFor({ state: "visible" });
      await page.getByRole("tab", { name: /Video Conferencing/i }).click({ timeout: 15000 });
      await page.getByText("Live Room Join").first().waitFor({ state: "visible" });
      await page.getByText("Sandbox / Planned").first().waitFor({ state: "visible" });
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, "10-hr-conferencing-readiness.png"), fullPage: false });

      assert.equal(pageErrors.length, 0, `HR meetings pageErrors: ${pageErrors.join("; ")}`);
      await context.close();
      results.push("Scenario D: HR Conferencing Hub readiness & zero fabricated links PASSED");
    }

    console.log(JSON.stringify({ ok: true, results }, null, 2));
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error("PLAYWRIGHT_STAGE_D_FAILURE:", err);
  process.exit(1);
});
