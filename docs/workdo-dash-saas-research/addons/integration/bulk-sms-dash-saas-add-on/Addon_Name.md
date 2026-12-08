# Bulk SMS — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Bulk SMS |
| **Full Marketplace Title** | Bulk SMS – Dash SaaS Add-On |
| **SEO Positioning Headline** | Bulk SMS Campaign Integration for Customer Outreach |
| **Slug / Product ID** | `bulk-sms-dash-saas-add-on` (WP ID: `24430`) |
| **Primary Category** | Integration (`integration`) |
| **All Categories** | Integration |
| **Catalog Popularity Rank** | #210 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 14 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 02 July 2025 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/bulk-sms-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/bulk-sms-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=BulkSMS |
| **Captured Media Assets** | 7 Product Images · 4 Documentation Screenshots |
| **Documentation Depth** | 7 Sections · 709 Words |

---

## 2. Core Add-On Function

Integrates the BulkSMS.com gateway directly into WorkDo Dash SaaS as a standalone campaign and mass-messaging workspace with three dedicated screens—Manage Contacts, Manage Groups, and Manage Single & Group SMS. Unlike WorkDo's passive event-triggered SMS add-ons, it equips HR teams, marketers, and operations managers to build recipient directories, segment contact groups, and dispatch on-demand individual or bulk SMS blasts with delivery history tracking.

### Primary Roles & Actors
- **Company Workspace Admin**
- **Marketing / Outreach Coordinator**
- **HR Internal Communications Manager**
- **Employees & Customer Contact Groups (Recipients)**

### Key Functional Capabilities
- Simple BulkSMS.com credential configuration (Username and Password) under System Settings > Bulk SMS Settings
- Dedicated Manage Contacts directory supporting individual contact creation (name, email ID, mobile number) and bulk list building
- Manage Groups segmentation engine allowing admins to assemble named recipient lists from saved contacts, inspect included phone numbers via View, and prune group members anytime
- Dual-mode SMS dispatcher split into Single SMS (targeted one-to-one messages) and Bulk/Group SMS (mass broadcast to entire contact groups)
- Persistent outbound message log recording every sent single and bulk SMS entry for audit and future reference

### Cross-Module Ecosystem Touchpoints
`HRM` · `Account` · `CRM`

---

## 3. High-Level Add-On Flow

Setup begins by registering an account on bulksms.com and entering the BulkSMS Username and Password under System Settings > Bulk SMS Settings. Once authenticated, opening Bulk SMS in the sidebar reveals three sequential modules. First, on Manage Contacts, users add individual recipients (name, email, phone) or build their contact base. Second, on Manage Groups, they create audience segments (such as specific departments, client tiers, or event attendees) by selecting saved contacts from the directory and managing group membership via the View action. Third, on Manage Single and Group SMS, users select either the Single SMS subpage (to text one contact) or the Bulk SMS subpage (to broadcast to a selected group), type their message, and dispatch—immediately logging each sent transmission for review.

```mermaid
flowchart TD
  A["Configure BulkSMS.com Username and Password in System Settings"] --> B["Open Bulk SMS Sidebar Workspace"]
  B --> C["Manage Contacts Add Recipient Profiles"]
  C --> D["Manage Groups Assemble Targeted Contact Segments"]
  D --> E{"Select Outbound Messaging Mode"}
  E -->|"One-to-One"| F["Compose and Send Single SMS"]
  E -->|"Broadcast"| G["Select Group and Dispatch Bulk SMS Campaign"]
  F --> H["Record Sent Message Entry in History Log"]
  G --> H
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Gateway Authentication Setup | Admin saves BulkSMS.com Username and Password in System Settings > Bulk SMS Settings | Persists gateway credentials for outbound Basic/Token HTTP requests to the BulkSMS.com API | Enables outbound SMS dispatch and unlocks the three-page Bulk SMS workspace in the sidebar |
| Contact Directory Creation | User clicks Create on Manage Contacts and enters person's name, email ID, and mobile number | Validates contact fields and inserts the recipient into the Bulk SMS contacts table | Makes the new contact immediately selectable in Single SMS recipients and Manage Groups multi-select pickers |
| Contact Group Segmentation | User clicks Create on Manage Groups, enters a group name, selects contacts from the directory, and saves | Creates the contact group and binds contact foreign keys; clicking View queries all linked phone numbers and supports per-member deletion | Lists the group for one-click bulk targeting and lets admins inspect or trim group phone numbers on demand |
| Single SMS Dispatch | User opens the Single SMS subpage, picks a target contact, composes the SMS text, and submits | Authenticates with BulkSMS.com API, submits the single-recipient payload, and records a sent-log row | Delivers the text message to the recipient's phone and appends the transmission entry to the Single SMS log |
| Group Bulk SMS Broadcast | User opens the Bulk SMS subpage, clicks Create, selects a Contact Group, types the campaign text, and submits | Expands all contact numbers in the selected group and transmits the batch message via BulkSMS.com | Broadcasts the SMS to every group member and logs the bulk dispatch record with viewable recipient details |


---

## 5. Changelog & Version History

- **Published:** 02 July 2025 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v6.5` | July 14th 2025 | Added | Add-on : Bulk SMS Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Migrate from Account Username/Password to BulkSMS API Token ID/Secret**
   Storing a user's primary bulksms.com account username and password violates least-privilege credential security. Support BulkSMS.com scoped API Token ID + Token Secret authentication, enforce opt-out/unsubscribe tracking per contact, and log sender identity for compliance.

2. **[Workflow & Automation] Add CSV/Excel Contact Import, Credit Balance Pre-Check, and Async Batch Queuing**
   Large group broadcasts executed synchronously in a web request risk PHP timeouts and partial sends if BulkSMS credits run dry mid-batch. Add a live BulkSMS credit-balance widget, pre-send cost estimation (recipients x SMS segments), validated CSV import, and chunked background queue dispatch with per-recipient delivery statuses.

3. **[UX & UI] Support Reusable Message Templates, Merge Tags, and Scheduled Campaigns**
   Allow users to save reusable campaign templates with personalization tokens ({{first_name}}), display a live GSM/Unicode character-segment meter, and schedule bulk broadcasts for future dates/times.

4. **[Master HRMS Integration] Dynamic Employee Segments Synced Automatically from HRMS Departments, Branches & Shifts**
   Maintaining a separate manual Contacts & Groups list creates stale phone numbers when staff join or leave. In Master HRMS, auto-generate dynamic smart groups from live Employee records (by Branch, Department, Shift, or Employment Status) for instant HR emergency broadcasts, holiday notices, and open-enrollment reminders.
