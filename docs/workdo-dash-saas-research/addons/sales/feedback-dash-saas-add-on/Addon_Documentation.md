# Feedback — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/feedback-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Feedback – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to collect feedback and manage responses in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/feedback-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Feedback |
| **Documented Sections** | 3 |
| **Documentation Word Count** | 396 words |
| **Embedded Workflow Screenshots** | 4 images |
| **Cross-Module References** | Accounting, Invoice |
| **Detected UI Actions** | Create |

---

## 2. End-to-End Functional Flow Explanation

Quality or service administrators open the Feedback menu card and navigate to the Templates page, clicking Create New Template. In the template form, they choose a source Add-On (such as Accounting, HRM, or POS), select the specific triggering Activity (for example, invoice generation), enter an Email Subject, and compose a personalized invitation message embedding dynamic variables like {user_name} and {url}. Thereafter, whenever a user completes that trigger activity, the system automatically resolves variables and emails the customer a direct feedback link (admins can also copy the shareable link directly from the Action column for manual distribution). Respondents—whether logged-in users or guests—open the form, pick a star rating, add written comments, and submit, immediately populating the centralized Feedback History log for service quality analysis.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Open Feedback Templates Page"] --> B["Create Template Bound to Source Add-On and Activity"]
  B --> C["Compose Message with User Name and URL Placeholders"]
  C --> D["Trigger Event Occurs in Source Module"]
  D --> E["Auto-Email Personalized Feedback Form or Copy Direct Link"]
  E --> F["Logged-In User or Guest Submits Star Rating and Comment"]
  F --> G["Store and Review Response in Feedback History"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Template & Trigger Binding | Admin clicks Create New Template, selects target Add-On and Activity, inserts placeholders, and saves | Registers an event listener linking the chosen module activity to the saved email template and generates a shareable form link | Lists the template on Feedback Templates with a copy-link action in the Action column |
| Automated Feedback Dispatch | Configured module event fires (e.g., Sales Invoice generated in Accounting) | Substitutes {user_name}, {url}, and contextual variables into the template and queues an outbound email to the associated party | Delivers a personalized feedback request email containing a direct link to the rating form |
| Guest & Authenticated Form Submission | Respondent opens emailed or copied link, enters Name/Email (if guest), selects star rating, enters comments, and submits | Validates required rating and respondent fields, associates feedback with the originating template/module, and persists the review | Displays submission confirmation to the respondent and logs the rating and comment inside Feedback History |
| Centralized Quality Review | Manager opens the Feedback History page | Aggregates submitted ratings, respondent identities, source modules, and timestamps | Presents a searchable history table enabling service quality auditing across departments |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Feedback Add-On is a vital tool for collecting, organizing, and analyzing feedback from users, customers, and stakeholders. It helps businesses refine their products and services while driving continuous improvement. By providing valuable insights, it enhances decision-making and fosters growth in both personal and professional contexts. This Add-On simplifies the feedback process, ensuring organizations gain a deeper understanding of customer experiences. Whether for business optimization or personal development, the Feedback Add-On plays a crucial role in achieving success in the digital age.

### How to Install the Add-On?

To Set Up the Feedback Add-On you can follow this link: Setup Add-On.

### How to use the Feedback Add-On?

- Find it in the menu card where you will find two pages named templates and history.
- On the template page, Click the create button or the “Create New Template” option at the top of the Feedback Templates page.
- On the template page, select an Add-On, enter the subject, and compose the feedback message in the provided box. You can also add variable messages that will be pre-filled automatically. Finally, save the template for future use. The customers can add the feedback through a copy link.
- The mail of the feedback will be sent to the customer whenever the action selected by you is compelled by the user. (For example: If you select the accounting Add-On, and select the invoice paid field in it, the mail will be sent to the customer once he pays the amount.)
- After configuring all necessary details, click “Create” to finalize the template.
- On the Feedback Templates page, view the list of existing templates with options to view, edit, delete, or copylink them as needed.
- If you click on the view button, the history of the template will be shown according to the Add-On you have selected.
- If you paste the link from the action column of the template page, your name, and email field will be visible, if you fill in those details you can easily give ratings and feedback through a description.
- Then on the history page, you can view the history of feedback given by customers. You can also view the comments, ratings, and all the related details related to feedback. You can also delete the feedback whenever you want.
- Here you can view the Add-On wise history of feedback.

- **UI Screenshot:** `feedback-dash1.webp` — inventory dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/feedback-dash/feedback-dash1.webp))

- **UI Screenshot:** `feedback-dash2.webp` — inventory dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/feedback-dash/feedback-dash2.webp))

- **UI Screenshot:** `feedback-dash3.webp` — inventory dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/feedback-dash/feedback-dash3.webp))

- **UI Screenshot:** `feedback-dash4.webp` — inventory dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/feedback-dash/feedback-dash4.webp))

So, this is how you can have access to the Feedback Add-On.


---

## 4. Visual Flow & Documentation Screenshot Inventory (4 screenshots)

> [!TIP]
> **Visual UX Review:** With 7 product screenshots and 4 documentation images, Feedback maintains a clean, compact interface split across two main pages—Feedback Templates (Create modal with Add-On/Activity dropdowns, variable helper chips, and Copy Link row actions) and History (star-rating and comment ledger)—paired with a public-facing guest-accessible rating form, polished for responsive and RTL devices in v8.3.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | How to use the Feedback Add-On? | `feedback-dash1.webp` | inventory dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/feedback-dash/feedback-dash1.webp) |
| 2 | How to use the Feedback Add-On? | `feedback-dash2.webp` | inventory dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/feedback-dash/feedback-dash2.webp) |
| 3 | How to use the Feedback Add-On? | `feedback-dash3.webp` | inventory dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/feedback-dash/feedback-dash3.webp) |
| 4 | How to use the Feedback Add-On? | `feedback-dash4.webp` | inventory dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/feedback-dash/feedback-dash4.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 24 August 2023 | **Last Update:** 24 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.3** (September 23rd 2026) [Updated]: Improved responsive UI & RTL in Feedback Add-on : Feedback Updated
- **v7.5** (May 13th 2026) [Updated]: Add-on : Feedback Updated
- **v2.3** (August 25th 2023) [Added]: Add-on : Feedback Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [UX & UI] CSAT, NPS, and Multi-Question Sentiment Analytics Dashboard

Upgrade the flat star-rating History table with an executive analytics view tracking Net Promoter Score (NPS), CSAT %, average rating trends by Add-On/Department/Staff Owner, and multi-question Likert/radio survey forms.

### 6.2 [Workflow & Automation] Low-Rating Escalation Rules and Automated Service Recovery Tickets

Trigger instant manager alerts or auto-open a High-Priority Support Case whenever a respondent submits a 1-star or 2-star review so teams can execute closed-loop service recovery immediately.

### 6.3 [Security & Compliance] Single-Use Signed Feedback Tokens and Spam/Abuse Rate Limiting

Issue expiring HMAC-signed single-use links for event-triggered emails and apply Turnstile/rate-limiting on public guest links to prevent ballot stuffing, duplicate review flooding, or anonymous spam.

### 6.4 [Architecture & API] Cooldown Throttling and Trigger Delay Windows

Add configurable send delays (e.g., 48 hours after order delivery instead of immediately on invoice creation) and per-customer cooldown rules (e.g., max one survey per 30 days) to avoid survey fatigue.

### 6.5 [Master HRMS Integration] Employee Pulse, Onboarding (30/60/90-Day), and Exit Interview Surveys

Extend Feedback triggers to Master HRMS lifecycle milestones—automatically sending anonymous onboarding satisfaction checks, training effectiveness evaluations, and exit interview forms tied to HR analytics.
