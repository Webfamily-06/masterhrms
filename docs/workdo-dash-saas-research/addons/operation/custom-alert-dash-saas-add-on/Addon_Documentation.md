# Custom Alert — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/custom-alert-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Custom Alert – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to create and manage custom alerts and notifications in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/custom-alert-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=CustomAlert |
| **Documented Sections** | 3 |
| **Documentation Word Count** | 543 words |
| **Embedded Workflow Screenshots** | 7 images |
| **Cross-Module References** | Sales, Invoice |
| **Detected UI Actions** | Create |

---

## 2. End-to-End Functional Flow Explanation

After installing the Custom Alert add-on, administrators open the Custom Alert item from the main sidebar to review existing alerts. Clicking Create opens the alert authoring form where the admin selects the appropriate Alert Type (informational, warning, urgent), crafts the message content, configures display frequency and target scope (general workspace or specific add-on context), and chooses delivery timing. Selecting 'Now' lets the admin multi-select target users for immediate display upon next load/session; selecting 'Custom' reveals audience filter rules and the 'Number of Days' delay input so the system calculates when to begin surfacing the alert. Once saved, the runtime alert evaluator checks active alerts for each signed-in user and renders styled in-app banners or popups exclusively to matching audiences during the configured window.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Open Custom Alert Sidebar & Click Create"] --> B["Select Alert Type: Info, Warning or Urgent"]
  B --> C["Author Message & Configure Display Frequency"]
  C --> D{"Choose Delivery Timing Mode"}
  D -->|"Now"| E["Multi-Select Specific Users for Immediate Broadcast"]
  D -->|"Custom"| F["Set Audience Filters, Module Scope & Number of Days Delay"]
  E --> G["Persist Alert Rule & Activate Display Engine"]
  F --> G
  G --> H["Render Targeted In-App Alert to Matching Logged-In Users"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Alert Type & Styling Selection | Admin selects an Alert Type (informational, warning, urgent) in the Create Custom Alert form | Maps the chosen type to semantic severity metadata and UI color/icon theme classes | Configures the visual presentation tier so recipients can distinguish routine updates from urgent maintenance warnings |
| Immediate vs Custom Scheduling Branch | Admin switches timing mode between 'Now' and 'Custom' | Conditionally displays multi-user selector (Now) or audience filter selectors plus 'Number of Days' offset calculator (Custom) | Dynamically adapts form inputs and computes the scheduled activation date when a day delay is entered |
| Alert Rule Persistence | Admin submits the configured Custom Alert form | Validates alert type, message body, audience targeting, and computed start timestamp, then inserts the record | Appends the new alert to the Custom Alert management table and immediately arms the frontend alert evaluator |
| Targeted User Display Evaluation | A workspace user logs in or navigates to a targeted add-on page (e.g., Sales/Invoice) | Evaluates active alerts matching the user's ID/role, current date >= computed start date, module scope, and display frequency cap | Displays the styled alert banner or dialog to authorized recipients while hiding it from non-targeted users |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Custom Alert Add-On is designed to help you create and manage personalized alerts across your platform with ease. Whether you want to notify users about important updates, scheduled maintenance, deadline reminders, or security alerts, this Add-On gives you full control over the message content, visibility, and timing. With flexible configuration options and targeted delivery, it ensures that the right users receive the right information at the right time, enhancing communication, user engagement, and operational awareness across your system.

### How to Install the Add-On?

To Set Up the Custom Alert Add-On, you can follow this link: Setup Add-On.

### to use the Custom Alert Add-On?

- After purchasing the Custom Alert Add-On, go to the sidebar and click on the Custom Alert option.
- You will see a page that displays the list of all previously created custom alerts.
- To create a new custom alert, click on the Create button given at the top of the page.
- First, you need to select the alert type that best fits your requirement.
- After selecting the alert type, you will find a show type option where you can choose between “Now” and “Custom”.
- If you choose the show type as “Now”, the alert will be sent immediately to all selected users.
- If you choose the show type as “Custom”, you can select whether the alert is related to a sales invoice or a purchase invoice.
- There is an enable button given, if you enable that button, the alert will be sent to the customer/vendor on the due date of that sales invoice or purchase invoice.
- You can also set how many times you want the alert to be shown to the selected users.
- When you select the Show Type as “Now”, you will be able to choose multiple users who will receive the alert instantly.
- When you select the Show Type as “Custom“, you will see additional fields where you can choose a module, such as “Sales Invoice” and “Purchase Invoice” from under General.
- If you select the sales Invoice module, another dropdown will appear allowing you to select a specific sales invoice from the list.
- Once you select a particular sales invoice, only the customers assigned to that invoice will see the alert when they log in.
- If you select the purchase Invoice module, another dropdown will appear allowing you to select a specific purchase Invoice from the list.
- Once you select a particular purchase invoice, only the vendors assigned to that purchase invoice will see the alert when they log in.
- There is also a “Number of Days” field where you can enter a number before the alert.
- The number you enter will be added to the current date, and the alert will start showing before the number of days that date is reached.
- This automation works on the due date of sales invoices and purchase invoices, which means the alert will be sent to the customer/vendor on the due date itself.
- After you create the custom alert, it will be visible on the custom alert page including all the details like alert type, show type, module, automation field, users, is enabled, how many times, number of days, date, and an action column from where you can edit, delete or view the details of alerts easily.

- **UI Screenshot:** `custom-alert-dash1.webp` — custom alert ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/custom-alert-dash/custom-alert-dash1.webp))

- **UI Screenshot:** `custom-alert-dash2.webp` — custom alert ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/custom-alert-dash/custom-alert-dash2.webp))

- **UI Screenshot:** `custom-alert-dash3.webp` — custom alert ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/custom-alert-dash/custom-alert-dash3.webp))

- **UI Screenshot:** `custom-alert-dash4.webp` — custom alert ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/custom-alert-dash/custom-alert-dash4.webp))

- **UI Screenshot:** `custom-alert-dash5.webp` — custom alert ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/custom-alert-dash/custom-alert-dash5.webp))

- **UI Screenshot:** `custom-alert-dash6.webp` — custom alert ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/custom-alert-dash/custom-alert-dash6.webp))

- **UI Screenshot:** `custom-alert-dash7.webp` — custom alert ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/custom-alert-dash/custom-alert-dash7.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (7 screenshots)

> [!TIP]
> **Visual UX Review:** With 5 product screenshots and 7 documentation screenshots (though the text guide is unusually brief compared to its 7 doc screenshots, indicating heavy UI reliance), the module centers on a straightforward sidebar list table and a conditional Create Alert form/modal whose fields shift based on 'Now' vs 'Custom' mode, plus styled in-app notification banners/modals rendered across workspace views (recently updated for responsive and RTL support).

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | to use the Custom Alert Add-On? | `custom-alert-dash1.webp` | custom alert | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/custom-alert-dash/custom-alert-dash1.webp) |
| 2 | to use the Custom Alert Add-On? | `custom-alert-dash2.webp` | custom alert | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/custom-alert-dash/custom-alert-dash2.webp) |
| 3 | to use the Custom Alert Add-On? | `custom-alert-dash3.webp` | custom alert | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/custom-alert-dash/custom-alert-dash3.webp) |
| 4 | to use the Custom Alert Add-On? | `custom-alert-dash4.webp` | custom alert | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/custom-alert-dash/custom-alert-dash4.webp) |
| 5 | to use the Custom Alert Add-On? | `custom-alert-dash5.webp` | custom alert | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/custom-alert-dash/custom-alert-dash5.webp) |
| 6 | to use the Custom Alert Add-On? | `custom-alert-dash6.webp` | custom alert | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/custom-alert-dash/custom-alert-dash6.webp) |
| 7 | to use the Custom Alert Add-On? | `custom-alert-dash7.webp` | custom alert | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/custom-alert-dash/custom-alert-dash7.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 14 May 2025 | **Last Update:** 26 November 2026
- **Tracked Releases in Master Changelog:** 2
- **v8.7** (November 26th 2026) [Updated]: Improved responsive UI & RTL in Custom Alert Add-on : Custom Alert Updated
- **v6.3** (May 14th 2025) [Added]: Add-on : Custom Alert Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Add Exact Date-Time Windows, Timezone Awareness, and Condition-Driven Auto-Triggers

Relying solely on a 'Number of Days' delay lacks hour-level precision for planned downtime windows (e.g., 'Maintenance Sunday 02:00–04:00 UTC') and lacks automatic expiry timestamps. Add start/end datetime pickers with timezone conversion plus event-driven rules (e.g., auto-alert users whose profile is incomplete or whose invoice is overdue).

### 6.2 [UX & UI] Differentiate Alert Placement (Top Banner, Toast, Blocking Modal) with Live Preview & Impression Metrics

Because the documentation shows no impression analytics or placement controls, admins cannot verify if critical alerts were actually seen or dismissed. Add selectable display surfaces (dismissible top ribbon, corner toast, modal), a live alert preview, and delivery/dismissal telemetry counters on the list table.

### 6.3 [Architecture & API] Consolidate Overlapping Semantics with Notice Board and Reminder Engines

Custom Alert overlaps heavily with Notice Board's Critical Pop-Up Alerts and Reminder's scheduled notifications, creating fragmented admin UX. Architect a single unified Notification & In-App Messaging Service with pluggable delivery channels (in-app banner, modal, push, email, Slack) and shared audience segmentation.

### 6.4 [Master HRMS Integration] Target Alerts by HR Org Attributes (Branch, Shift, Employment Type, Probation Status)

In Master HRMS, extend Custom Alert audience filters beyond individual user picks to dynamic HR cohorts—such as 'All Night-Shift Staff in Warehouse B', 'Employees Missing Tax Declarations', or 'Managers with Pending Leave Approvals'—with deep-link CTA buttons directly to the required HR action.
