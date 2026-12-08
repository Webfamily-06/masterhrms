# Bulk SMS — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/bulk-sms-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Bulk SMS – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Bulk SMS integration in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/bulk-sms-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=BulkSMS |
| **Documented Sections** | 7 |
| **Documentation Word Count** | 709 words |
| **Embedded Workflow Screenshots** | 4 images |
| **Cross-Module References** | HRM, Account, CRM |
| **Detected UI Actions** | Create |

---

## 2. End-to-End Functional Flow Explanation

Setup begins by registering an account on bulksms.com and entering the BulkSMS Username and Password under System Settings > Bulk SMS Settings. Once authenticated, opening Bulk SMS in the sidebar reveals three sequential modules. First, on Manage Contacts, users add individual recipients (name, email, phone) or build their contact base. Second, on Manage Groups, they create audience segments (such as specific departments, client tiers, or event attendees) by selecting saved contacts from the directory and managing group membership via the View action. Third, on Manage Single and Group SMS, users select either the Single SMS subpage (to text one contact) or the Bulk SMS subpage (to broadcast to a selected group), type their message, and dispatch—immediately logging each sent transmission for review.

### Workflow Architecture Diagram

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

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Gateway Authentication Setup | Admin saves BulkSMS.com Username and Password in System Settings > Bulk SMS Settings | Persists gateway credentials for outbound Basic/Token HTTP requests to the BulkSMS.com API | Enables outbound SMS dispatch and unlocks the three-page Bulk SMS workspace in the sidebar |
| Contact Directory Creation | User clicks Create on Manage Contacts and enters person's name, email ID, and mobile number | Validates contact fields and inserts the recipient into the Bulk SMS contacts table | Makes the new contact immediately selectable in Single SMS recipients and Manage Groups multi-select pickers |
| Contact Group Segmentation | User clicks Create on Manage Groups, enters a group name, selects contacts from the directory, and saves | Creates the contact group and binds contact foreign keys; clicking View queries all linked phone numbers and supports per-member deletion | Lists the group for one-click bulk targeting and lets admins inspect or trim group phone numbers on demand |
| Single SMS Dispatch | User opens the Single SMS subpage, picks a target contact, composes the SMS text, and submits | Authenticates with BulkSMS.com API, submits the single-recipient payload, and records a sent-log row | Delivers the text message to the recipient's phone and appends the transmission entry to the Single SMS log |
| Group Bulk SMS Broadcast | User opens the Bulk SMS subpage, clicks Create, selects a Contact Group, types the campaign text, and submits | Expands all contact numbers in the selected group and transmits the batch message via BulkSMS.com | Broadcasts the SMS to every group member and logs the bulk dispatch record with viewable recipient details |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Bulk SMS Add-On enables users to send mass text messages directly from the system, making communication faster and more streamlined. Ideal for sending notifications, updates, or alerts to employees, clients, or partners, this Add-On integrates smoothly with core areas such as HRM and CRM. With a simple interface and single-gateway setup, it offers an efficient way to manage SMS campaigns, ensuring messages are delivered promptly and accurately. The Bulk SMS Add-On is a powerful tool for businesses looking to improve outreach and maintain consistent communication from within the platform.

### How To Install the Add-On?

To Set Up the Bulk SMS Add-On, you can follow this link: Setup Add-On.

### How to Use the Bulk SMS Add-On?


#### System Settings

- After purchasing the Bulk SMS Add-On, go to the sidebar and navigate to the system settings.
- On the system settings page, find Bulk SMS Settings and add your Bulk SMS Username and password.
- You need to add the username and password that you have used on the https://www.bulksms.com/ while creating the account.
- Once you add these credentials, search for the Bulk SMS page in the sidebar. Here you will see three pages.

- **UI Screenshot:** `bulk-sms-dash1.webp` — Bulk SMS Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/bulk-sms-dash/bulk-sms-dash1.webp))

#### Manage Contacts

- The first page is for contacts, where you can add the contacts you need to send SMS to. Just click on the “Create” button given at the top, enter the name of that person, email ID, mobile number, city, state, and zip code. Once you save all these details, it will be visible on the contact list page, including all the necessary details and an action column from where you can easily edit or delete the contacts whenever you want. You can also import the list of contacts whenever you want.

- **UI Screenshot:** `bulk-sms-dash2.webp` — Bulk SMS Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/bulk-sms-dash/bulk-sms-dash2.webp))

#### Manage Groups

- The second page is for groups; here you can easily add new groups. For example, if you want to send a particular message to a particular group of people then you can simply select that group and send the message to those people.
- To create a group just click on the create button given at the top, add the group name, and select the contacts from the list that will be generated from the contacts page. Once you create the group the entry of that group will be done on the group list page, with the help of an action column you can easily view, edit or delete the group details easily.
- If you click on the view button, you will see the list of contact numbers included in the group, and you can also delete the contacts whenever you want.

- **UI Screenshot:** `bulk-sms-dash3.webp` — Bulk SMS Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/bulk-sms-dash/bulk-sms-dash3.webp))

#### Manage Single and Group SMS

- The last page is for managing sms, under which there are two sub pages. The first sub page is for sending single sms. Suppose if you can to send any sms to any particular person then you can navigate to this page, click on the “create” button, select the name of that person from the dropdown that will be generated from the contacts page, and if you select the name the phone number will be generated automatically.
- After this type the sms that you are willing to send, after which the message will be sent to that particular person. Once the message is sent, the entry of that message will be done on that particular page including the necessary contact details, status, and the message that you have sent. Beside this there is an action column from where you can delete the message if you want.
- Then the second sub page is for sending bulk messages, here you can send the messages to more than one person. Simply click on the “create” button given at the top, select the group from the dropdown list that will be generated from the groups page. Write the SMS that you want to send, and the message will be sent to that group. Once the message is sent the entry of that message will be done on the list page including all the necessary details along with an action column from where you can view and delete the sms whenever you want.
- If you click on the view button, you will see the list of contact numbers included in the group, and you can also delete the contacts whenever you want.

- **UI Screenshot:** `bulk-sms-dash4.webp` — Bulk SMS Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/bulk-sms-dash/bulk-sms-dash4.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (4 screenshots)

> [!TIP]
> **Visual UX Review:** Backed by 7 product screenshots and 4 guide images, Bulk SMS offers a self-contained three-menu sidebar workflow (Manage Contacts, Manage Groups, and Manage Single & Group SMS with two dedicated subpages) plus a minimal System Settings credential form. Note that the marketing page mentions importing entire contact lists and managing credits, whereas the documentation explicitly walks through manual Create modals and shows no credit-balance widget, scheduled send picker, or CSV import template screen.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | System Settings | `bulk-sms-dash1.webp` | Bulk SMS Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/bulk-sms-dash/bulk-sms-dash1.webp) |
| 2 | Manage Contacts | `bulk-sms-dash2.webp` | Bulk SMS Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/bulk-sms-dash/bulk-sms-dash2.webp) |
| 3 | Manage Groups | `bulk-sms-dash3.webp` | Bulk SMS Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/bulk-sms-dash/bulk-sms-dash3.webp) |
| 4 | Manage Single and Group SMS | `bulk-sms-dash4.webp` | Bulk SMS Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/bulk-sms-dash/bulk-sms-dash4.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 02 July 2025 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 1
- **v6.5** (July 14th 2025) [Added]: Add-on : Bulk SMS Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Migrate from Account Username/Password to BulkSMS API Token ID/Secret

Storing a user's primary bulksms.com account username and password violates least-privilege credential security. Support BulkSMS.com scoped API Token ID + Token Secret authentication, enforce opt-out/unsubscribe tracking per contact, and log sender identity for compliance.

### 6.2 [Workflow & Automation] Add CSV/Excel Contact Import, Credit Balance Pre-Check, and Async Batch Queuing

Large group broadcasts executed synchronously in a web request risk PHP timeouts and partial sends if BulkSMS credits run dry mid-batch. Add a live BulkSMS credit-balance widget, pre-send cost estimation (recipients x SMS segments), validated CSV import, and chunked background queue dispatch with per-recipient delivery statuses.

### 6.3 [UX & UI] Support Reusable Message Templates, Merge Tags, and Scheduled Campaigns

Allow users to save reusable campaign templates with personalization tokens ({{first_name}}), display a live GSM/Unicode character-segment meter, and schedule bulk broadcasts for future dates/times.

### 6.4 [Master HRMS Integration] Dynamic Employee Segments Synced Automatically from HRMS Departments, Branches & Shifts

Maintaining a separate manual Contacts & Groups list creates stale phone numbers when staff join or leave. In Master HRMS, auto-generate dynamic smart groups from live Employee records (by Branch, Department, Shift, or Employment Status) for instant HR emergency broadcasts, holiday notices, and open-enrollment reminders.
