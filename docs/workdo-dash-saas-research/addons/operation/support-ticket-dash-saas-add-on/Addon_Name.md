# Support Ticket — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Support Ticket |
| **Full Marketplace Title** | Support Ticket – Dash SaaS Add-On |
| **SEO Positioning Headline** | Help Desk Ticketing System for Support Request Tracking |
| **Slug / Product ID** | `support-ticket-dash-saas-add-on` (WP ID: `2910`) |
| **Primary Category** | Operation (`operation`) |
| **All Categories** | Operation |
| **Catalog Popularity Rank** | #15 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 203 sales · 4.7/5 (12 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 25 May 2023 |
| **Last Updated** | 06 October 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/support-ticket-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/support-ticket-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=SupportTicket |
| **Captured Media Assets** | 7 Product Images · 18 Documentation Screenshots |
| **Documentation Depth** | 21 Sections · 1636 Words |

---

## 2. Core Add-On Function

Provides an integrated helpdesk and customer/internal service ticketing portal within WorkDo Dash SaaS, pairing a white-labeled public support site with an administrative triage workspace. It enables employees, clients, vendors, and external visitors to submit issues via customizable forms, communicate through threaded attachment-enabled replies, and self-serve via categorized Knowledge Base articles and FAQs. By unifying inbound contact messages, self-service deflection, and ticket status tracking, it minimizes response latency and centralizes operational support history.

### Primary Roles & Actors
- **Support Portal Administrator**
- **Helpdesk Support Agent**
- **External Customer / Visitor**
- **Internal Staff / Client / Vendor Submitter**

### Key Functional Capabilities
- White-label frontend support portal CMS covering Brand Settings (logo, favicon, title/footer), homepage Title and CTA sections, Quick Links, Support Hours, Contact Info, and Custom Pages (Privacy Policy, Terms)
- Multi-source ticket creation via public copyable URL or admin panel with account-type binding (Custom free-text vs Staff, Client, or Vendor directory dropdowns) and auto-generated unique ticket IDs
- Threaded bidirectional ticket replies with file/image attachments, sender role attribution (user vs staff), and status lifecycle filtering (Open, In Progress, Resolved, Closed)
- Dynamic Ticket Fields builder allowing custom form inputs, field-width layout tuning, required-field enforcement, and feature toggles to show or hide FAQ and Knowledge Base portals
- Color-coded Support Categories and Knowledge Base Categories with bulk CSV/file Import utilities for both Knowledge Base articles and FAQ entries
- Inbound Website Contact Us capture table displaying visitor inquiries alongside searchable lookup by email or ticket number from the public link

### Cross-Module Ecosystem Touchpoints
`Account` · `System Setup` · `Support Ticket`

---

## 3. High-Level Add-On Flow

Setup begins in System Setup where administrators configure Support Categories, Knowledge Base Categories, Brand Settings (logo, favicon, header/footer text), homepage Title/CTA blocks, Quick Links, Support Availability hours, Contact Information, and legal Custom Pages, followed by Ticket Fields Settings to define required custom inputs and enable or disable FAQ/KB visibility. Admins populate self-service Knowledge Base articles and FAQs individually or via bulk Import. During core operations, requesters either browse FAQs/KB articles or submit a ticket through the copied public portal URL (or admins create tickets linked to Staff, Client, Vendor, or Custom accounts), generating a unique Ticket ID and queuing the case on the Tickets list and Dashboard charts. Support agents filter tickets by status (Open, In Progress, Resolved, Closed), exchange threaded attachment-backed replies visible on both admin and frontend views, and review inbound Contact Us submissions. Cross-module outputs include directory lookups against Account/Staff/Vendor records, dashboard volume telemetry (Opened, Closed, Created This Year, Tickets by Category), and API sync to the companion Support Ticket Mobile App.

```mermaid
flowchart TD
  A["Configure Brand, Categories & Custom Ticket Fields"] --> B["Publish KB Articles, FAQs & Portal Copy Link"]
  B --> C{"Requester Self-Serves or Submits Ticket?"}
  C -->|"Self-Service"| D["Browse Categorized KB & FAQ Articles"]
  C -->|"New Issue"| E["Submit Ticket Form with Custom Fields & Files"]
  E --> F["Generate Unique Ticket ID & Route to Admin Queue"]
  F --> G["Exchange Threaded Replies & Update Status"]
  G --> H["Resolve/Close Ticket & Update Dashboard Analytics"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Ticket Creation Account Type Binding | Admin selects Account Type (Custom, Staff, Client, or Vendor) in the Create Ticket form | Dynamically toggles form inputs between manual Name/Email text entry (Custom) and directory entity lookup dropdowns (Staff, Client, or Vendor) | Renders contextual identity fields and binds the resulting ticket record to either an existing ERP account or an ad-hoc external contact |
| Frontend Ticket Submission | Visitor opens the copyable portal URL, enters title, description, category, dynamic fields, and attachments, and clicks Submit | Validates required dynamic Ticket Fields, stores uploaded attachments, generates a unique ticket reference ID, and initializes status as Open | Displays confirmation with the generated Ticket ID for email/ID search tracking and immediately surfaces the ticket in the admin Tickets table and Dashboard KPI counters |
| Threaded Reply Exchange | Support staff or frontend requester submits a reply message with optional file attachments on an existing ticket | Appends a timestamped reply record linked to the ticket ID, tags sender identity (staff vs user), and persists attachment files | Updates the chronological conversation thread in both admin and frontend views so all stakeholders see real-time resolution context |
| Knowledge Base & FAQ Visibility Toggle | Admin enables or disables the FAQ or Knowledge Base toggle buttons on the Ticket Field Settings page | Updates tenant portal feature flags controlling self-service navigation and homepage CTA rendering | Immediately shows or hides the FAQ and Knowledge Base pages and links across the live frontend support portal |
| Bulk Self-Service Content Import | Admin clicks Import on the Knowledge Base or FAQ page and uploads a structured file | Parses batch article/FAQ records, validates titles, descriptions, and category mappings, and inserts entries into the database | Populates multiple KB articles or FAQ entries at once and refreshes the searchable list and public portal help center |


---

## 5. Changelog & Version History

- **Published:** 25 May 2023 | **Last Updated:** 06 October 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.3` | September 23rd 2026 | Updated | Improved responsive UI & RTL in Support Ticket Add-on : Support Ticket Updated |
| `v8.2` | September 9th 2026 | Updated | Improvements in Support Ticket Mobile App : Support Ticket Updated |
| `v5.4` | November 20th 2024 | Updated | Add-on : Support Ticket Updated |
| `v1.2` | Jun 23th 2023 | Added | Add-on : SupportTicket Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Enforce SLA Timers, Priority Tiers, and Auto-Routing Rules**
   The current flow tracks statuses (Open, In Progress, Resolved, Closed) and displays static Support Information hours, but lacks SLA countdown clocks, business-hours pause logic, and automatic agent assignment by Support Category. Introduce SLA policies tied to the configured opening/closing hours with automated escalation before breach.

2. **[UX & UI] Inline KB/FAQ Deflection Suggestions During Ticket Typing**
   Although Knowledge Base and FAQ CTAs sit on the portal homepage, users who jump directly to the Create Ticket form via the copyable link bypass self-help. Add real-time keyword search on the ticket Subject input that surfaces matching KB articles and FAQs prior to submission to deflect repetitive queries.

3. **[Security & Compliance] Replace Email+ID Public Lookup with Signed Magic Links and Upload Scanning**
   Allowing unauthenticated ticket search via email and ticket number risks enumeration or exposure of sensitive attachments if IDs are predictable. Enforce non-sequential UUID/HMAC tokens with short-lived email magic links, strict MIME/size validation, and malware scanning for ticket and reply attachments.

4. **[Architecture & API] Add Bidirectional Email Piping (IMAP/Webhook) and Canned Response Macros**
   Currently replies happen only via the admin panel or frontend portal link. Implement inbound email-to-ticket parsing with RFC Message-ID threading so replying to a notification email appends directly to the ticket thread, alongside parameterized macro templates for common agent responses.

5. **[Master HRMS Integration] Unify HR Helpdesk Cases with Employee Profiles and Confidential Queue ACLs**
   When adapting Support Ticket into Master HRMS for internal HR/IT service delivery, bind Staff-type tickets directly to employee department, location, and manager hierarchy, and add restricted confidential queues (e.g., payroll disputes, grievances) hidden from general support agents.
