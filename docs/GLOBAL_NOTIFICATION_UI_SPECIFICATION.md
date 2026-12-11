# MasterHRMS — Global Notification UI Specification

## 1. Super Admin Dashboard (`/super/notifications`)

Conforms strictly to MasterHRMS Root Design System (`AGENTS.md`: `w-full min-w-0 space-y-6 page-enter`, `<PageHeader>`, `@/components/ui/*`, Phosphor icons, `<EmptyState />` animated SVG with `appearance="filled"`, `accent="primary"`, `backdrop="floor"`).

### 12 Dashboard KPI Widgets (`Overview` Section)
1. Total Notifications
2. Published
3. Scheduled
4. Drafts
5. Target Tenants
6. Target Users
7. Successfully Delivered
8. Failed Deliveries
9. Pending Deliveries
10. Read Notifications
11. Unread Notifications
12. Push Success Rate (%)

### 10 Dashboard Sections
1. **Overview:** 12 KPI cards, live Channel Health strip, recent campaigns table.
2. **Create Notification (5-Step Wizard):**
   - *Step 1 (Basic Info & Media):* Quick-fill templates, 13 categories (+ Custom), 4 priority levels, safe `{{placeholder}}` insertion chips, maintenance metadata panel (when Maintenance selected), JPG/PNG/WebP image upload with preview/replace/remove, optional PDF/image attachment, CTA label & URL.
   - *Step 2 (Audience Selection):* Global / Tenant-Specific / RBAC Roles / Department & Branch / Individual User Search + live server-resolved **Recipient Preview** card.
   - *Step 3 (Delivery Channels):* In-App, Mobile Push, In-App Popup, Web Push, Email — each displaying real configured status; unconfigured channels are locked off.
   - *Step 4 (Display Rules):* Notification Center, Popup, Push, Dashboard Banner, Login display, Pin, Allow Dismiss, Require Acknowledgement, 9 Popup Types, 5 Popup Frequency rules (`once_per_user`, `once_per_session`, `every_login_until_acknowledged`, `until_expiry`, `custom`).
   - *Step 5 (Schedule & Publish):* Save Draft / Send Immediately / Schedule UTC + Expiry + Final Confirmation Summary with explicit confirmation checkbox for broad broadcasts.
   - *Sticky Right Rail:* Live dual preview of Lock-Screen Mobile Push + In-App Popup Card.
3. **All Notifications:** Search, status/category filters, publish/report/cancel/delete actions.
4. **Scheduled Notifications:** Upcoming UTC schedules with Publish Now or Cancel.
5. **Maintenance Announcements:** Explicit lockout-separation notice + 6-stage lifecycle bar (`Draft → Scheduled → Notified → Active → Completed → Cancelled`) + one-click "Complete & Notify".
6. **Popup Announcements:** Dedicated list of popup-enabled campaigns with read/ack counts.
7. **Wishes & Greetings:** Per-tenant opt-in toggle matrix (Birthdays, Work Anniversaries, Audience Scope) + Dry-Run + Run Opt-In Engine + Global Festival Broadcast shortcut.
8. **Delivery Reports:** 5-card summary strip (separating Provider Acceptance from In-App Delivery and Read/Ack), multi-filter log table, Retry Failed action, and CSV Export.
9. **Templates:** Reusable safe template CRUD + "Use in Wizard" action.
10. **Settings:** Live Channel Health diagnostics and iOS/Android rich-image push guidance.

## 2. Web CMS Recipient Experience
- **Banner & Popup Host (`PlatformBroadcastBanner.tsx`):** Sequential priority-sorted popup queue (Critical overrides ordinary), server-backed `Acknowledge & Continue` and `Dismiss`, realtime Socket.IO updates (`popup:new`, `maintenance:updated`, `notification:ack`).
- **Workspace Notification Center (`/me/notifications`, `/hr/notifications`):** Unified `WorkspaceNotificationCenter` with 7 category filter tabs, search, pagination, attached thumbnails, full detail modal with Acknowledge/CTA/Remove, and animated `<EmptyState />`.

## 3. Mobile Recipient Experience (Native iOS 26+ Liquid Glass)
- **Notification Center (`ReanimatedNotificationsCenter`):** Segmented `Notifications | Insights` toggle, `HIGH-PRIORITY` soft-rose cards, `THIS WEEK` soft-sky cards, category pills, attached images, Reanimated stagger honoring `useReducedMotion()`.
- **Popup Showcase (`app/sheets/broadcast-popup.tsx`):** Native `presentation: 'formSheet'` with `sheetGrabberVisible`, sequential popup queue (`useBroadcastPopupStore`), server-side Acknowledge & Dismiss, and tactile haptic confirmation (`expo-haptics`).
