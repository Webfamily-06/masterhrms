# Feedback — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Feedback |
| **Full Marketplace Title** | Feedback – Dash SaaS Add-On |
| **SEO Positioning Headline** | Customer Feedback Management Software for Service Quality |
| **Slug / Product ID** | `feedback-dash-saas-add-on` (WP ID: `3606`) |
| **Primary Category** | Sales (`sales`) |
| **All Categories** | Sales |
| **Catalog Popularity Rank** | #68 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 73 sales · 4.8/5 (5 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 24 August 2023 |
| **Last Updated** | 24 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/feedback-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/feedback-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Feedback |
| **Captured Media Assets** | 7 Product Images · 4 Documentation Screenshots |
| **Documentation Depth** | 3 Sections · 396 Words |

---

## 2. Core Add-On Function

The Feedback Add-On is an event-triggered customer and stakeholder voice-of-customer engine for WorkDo Dash SaaS that automatically dispatches personalized feedback invitations when configured cross-module activities complete (such as invoice creation, appointment completion, or HR milestones). Supporting both emailed forms and shareable direct links for logged-in users or anonymous guests, it captures structured star ratings and comments into a centralized History console.

### Primary Roles & Actors
- **Customer Experience / Quality Manager**
- **Service Desk / Operations Lead**
- **HR Employee Experience Manager**
- **External Customer / Guest Respondent**

### Key Functional Capabilities
- Two-section management interface dividing Feedback Templates (rule & message configuration) and History (centralized response log)
- Event-driven cross-module trigger binding across WorkDo add-ons including Accounting (e.g., invoice generation), HRM, POS, Support Ticketing, Appointments, Form Builders, Hospital, Garage, Freight, and Insurance
- Dynamic template personalization supporting auto-filled placeholder variables such as {user_name} and {url}
- Dual collection channels: automated email delivery on trigger completion plus copyable direct public feedback links from the Action column
- Frictionless submission UX allowing both authenticated users and anonymous guests (entering Name and Email) to submit star ratings and qualitative comments

### Cross-Module Ecosystem Touchpoints
`Accounting` · `Invoice`

---

## 3. High-Level Add-On Flow

Quality or service administrators open the Feedback menu card and navigate to the Templates page, clicking Create New Template. In the template form, they choose a source Add-On (such as Accounting, HRM, or POS), select the specific triggering Activity (for example, invoice generation), enter an Email Subject, and compose a personalized invitation message embedding dynamic variables like {user_name} and {url}. Thereafter, whenever a user completes that trigger activity, the system automatically resolves variables and emails the customer a direct feedback link (admins can also copy the shareable link directly from the Action column for manual distribution). Respondents—whether logged-in users or guests—open the form, pick a star rating, add written comments, and submit, immediately populating the centralized Feedback History log for service quality analysis.

```mermaid
flowchart TD
  A["Open Feedback Templates Page"] --> B["Create Template Bound to Source Add-On and Activity"]
  B --> C["Compose Message with User Name and URL Placeholders"]
  C --> D["Trigger Event Occurs in Source Module"]
  D --> E["Auto-Email Personalized Feedback Form or Copy Direct Link"]
  E --> F["Logged-In User or Guest Submits Star Rating and Comment"]
  F --> G["Store and Review Response in Feedback History"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Template & Trigger Binding | Admin clicks Create New Template, selects target Add-On and Activity, inserts placeholders, and saves | Registers an event listener linking the chosen module activity to the saved email template and generates a shareable form link | Lists the template on Feedback Templates with a copy-link action in the Action column |
| Automated Feedback Dispatch | Configured module event fires (e.g., Sales Invoice generated in Accounting) | Substitutes {user_name}, {url}, and contextual variables into the template and queues an outbound email to the associated party | Delivers a personalized feedback request email containing a direct link to the rating form |
| Guest & Authenticated Form Submission | Respondent opens emailed or copied link, enters Name/Email (if guest), selects star rating, enters comments, and submits | Validates required rating and respondent fields, associates feedback with the originating template/module, and persists the review | Displays submission confirmation to the respondent and logs the rating and comment inside Feedback History |
| Centralized Quality Review | Manager opens the Feedback History page | Aggregates submitted ratings, respondent identities, source modules, and timestamps | Presents a searchable history table enabling service quality auditing across departments |


---

## 5. Changelog & Version History

- **Published:** 24 August 2023 | **Last Updated:** 24 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.3` | September 23rd 2026 | Updated | Improved responsive UI & RTL in Feedback Add-on : Feedback Updated |
| `v7.5` | May 13th 2026 | Updated | Add-on : Feedback Updated |
| `v2.3` | August 25th 2023 | Added | Add-on : Feedback Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[UX & UI] CSAT, NPS, and Multi-Question Sentiment Analytics Dashboard**
   Upgrade the flat star-rating History table with an executive analytics view tracking Net Promoter Score (NPS), CSAT %, average rating trends by Add-On/Department/Staff Owner, and multi-question Likert/radio survey forms.

2. **[Workflow & Automation] Low-Rating Escalation Rules and Automated Service Recovery Tickets**
   Trigger instant manager alerts or auto-open a High-Priority Support Case whenever a respondent submits a 1-star or 2-star review so teams can execute closed-loop service recovery immediately.

3. **[Security & Compliance] Single-Use Signed Feedback Tokens and Spam/Abuse Rate Limiting**
   Issue expiring HMAC-signed single-use links for event-triggered emails and apply Turnstile/rate-limiting on public guest links to prevent ballot stuffing, duplicate review flooding, or anonymous spam.

4. **[Architecture & API] Cooldown Throttling and Trigger Delay Windows**
   Add configurable send delays (e.g., 48 hours after order delivery instead of immediately on invoice creation) and per-customer cooldown rules (e.g., max one survey per 30 days) to avoid survey fatigue.

5. **[Master HRMS Integration] Employee Pulse, Onboarding (30/60/90-Day), and Exit Interview Surveys**
   Extend Feedback triggers to Master HRMS lifecycle milestones—automatically sending anonymous onboarding satisfaction checks, training effectiveness evaluations, and exit interview forms tied to HR analytics.
