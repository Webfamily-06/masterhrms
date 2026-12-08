# Mailchimp — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/mailchimp-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Mailchimp – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to sync contacts and manage email campaigns in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/mailchimp-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Mailchimp |
| **Documented Sections** | 3 |
| **Documentation Word Count** | 452 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | HRM, Account, CRM, Sales |
| **Detected UI Actions** | Create |

---

## 2. End-to-End Functional Flow Explanation

To activate the bridge, administrators generate an API key in Mailchimp (Account -> Extras -> API Keys -> Create a Key), then navigate to WorkDo Dash SaaS System Settings -> Mailchimp to paste the API Key and toggle on desired module triggers—such as General (new user creation), Account (customers/vendors), CRM, Sales, or HRM. Once saved, the integration dashboard confirms connection status and active linked modules. Thereafter, whenever staff create a new user, customer, or contact in an enabled module, the Mailchimp Add-On automatically pushes that email address and contact metadata to the connected Mailchimp audience so marketers can immediately run segmented campaigns.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Generate API Key in Mailchimp Account"] --> B["Paste API Key in System Settings Mailchimp"]
  B --> C["Enable Module Event Toggles General, Account, CRM, Sales, HRM"]
  C --> D["New User, Customer, or Contact Created in Enabled Module"]
  D --> E["Trigger Automated Mailchimp API Contact Push"]
  E --> F["Add Subscriber to Mailchimp Audience List"]
  F --> G["Launch Targeted Email Campaigns in Mailchimp"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| API Key & Scope Activation | Admin enters Mailchimp API Key, toggles module sync triggers, and saves settings | Parses Mailchimp datacenter prefix from the API key, validates authentication, and registers module event listeners | Displays active connection status and connected modules on the Mailchimp integration panel |
| Event-Driven Contact Push | A new User, Customer, Lead, or Contact is created in an enabled WorkDo module | Captures email and profile fields from the creation event and dispatches a subscriber upsert request to Mailchimp API | Automatically enrolls the new contact into the connected Mailchimp audience list without manual export |
| Selective Module Gating | Admin disables a specific module toggle (e.g., HRM) in Mailchimp Settings | Deactivates the event hook for the unchecked module while keeping other enabled modules active | Stops syncing contacts from the disabled module immediately without disrupting remaining integrations |
| Integration Disablement | Admin disables Mailchimp integration globally | Suspends all outbound Mailchimp sync hooks while retaining stored configuration | Halts automated API traffic cleanly with status reflected on the dashboard |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The MailChimp Add-On helps you send emails to your customers automatically. When you add new people to your system, their email addresses are sent to your MailChimp account. This way, you can send marketing emails to all your customers without adding their emails manually. The Add-On works with different parts of your system like creating users, customers, employees, and support tickets. It only sends information from your system to MailChimp, not the other way around.

### How to Install the Add-On?

To Set Up the Mailchimp Add-On, you can follow this link: Setup Add-On.

### How to Use The Mailchimp Add-On?

- After you buy and turn on the Mailchimp Add-On, go to System Settings and click on Mailchimp. This page lets you set up and control how your system connects to your MailChimp account.
- You need to add your Mailchimp API Key on the settings page. This key lets your system connect safely to your Mailchimp account. Think of the API key like a password that allows the two systems to talk to each other.
- To get your MailChimp API key, go to https://login.mailchimp.com/ and log into your account. Click on Account, then Extras, then API Keys, and click Create a Key. Copy this new key and paste it into your system’s Mailchimp settings page.
- You can choose which parts of your system will send emails to MailChimp. In the General section, you can turn on email sending when you create a new user. In the Account section, turn it on for creating customers and vendors. In the HRM section, turn it on for creating employees. In the CRM section, turn it on for creating leads and adding extra emails for leads and deals. In the Sales section, turn it on for creating accounts and contracts. In the SupportTicket section, turn it on for creating tickets. You can turn each one on or off as needed.
- After turning on the parts you want, you must choose which MailChimp email list to use. This step is required so that new contacts go to the right email list in your MailChimp account. The audience is just another name for your email list.
- Once you set up everything, the system starts working by itself. For example, if you turn on email sending for creating new users, every time someone creates a new user in your system, that person’s email will automatically go to your chosen MailChimp email list. You don’t need to do anything else.
- Make sure your chosen email list in MailChimp is working and set up properly. You can see and manage all the emails from your MailChimp dashboard. Remember that emails only go from your system to MailChimp, not back to your system.

- **UI Screenshot:** `mailchimp-dash1.webp` — mailchimp ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mailchimp-dash/mailchimp-dash1.webp))

| Module | Mail Event |
| --- | --- |
| General | New User |
| Account | New Customer, New Vendor |
| HRM | New Employee |
| CRM | New Lead, Lead Additional Email, Deal Additional Email |
| Sales | New Account, New Contract |
| SupportTicket | New Ticket |

- **UI Screenshot:** `mailchimp-dash2.webp` — zatca ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mailchimp-dash/mailchimp-dash2.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** Illustrated across 5 product images and 2 documentation screenshots, Mailchimp is a compact settings-driven connector consisting of an API key configuration form paired with module-grouped toggle checkboxes and a lightweight integration status overview card.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | How to Use The Mailchimp Add-On? | `mailchimp-dash1.webp` | mailchimp | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mailchimp-dash/mailchimp-dash1.webp) |
| 2 | How to Use The Mailchimp Add-On? | `mailchimp-dash2.webp` | zatca | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mailchimp-dash/mailchimp-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 01 September 2023 | **Last Update:** 29 May 2026
- **Tracked Releases in Master Changelog:** 2
- **v7.6** (May 29th 2026) [Updated]: Add-on : MailChimp Updated
- **v2.4** (September 1st 2023) [Added]: Add-on : Mailchimp Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Per-Module Audience List Mapping, Merge Fields, and Tag Segmentation

Allow administrators to map each WorkDo module/entity to a specific Mailchimp Audience ID and auto-attach Mailchimp Tags and Merge Fields (e.g., Customer Tier, Deal Stage, Industry, Country) rather than dumping every contact into a single undifferentiated list.

### 6.2 [Security & Compliance] Double Opt-In Enforcement, Consent Recording, and Bidirectional Unsubscribe Webhooks

Support Mailchimp `pending` (double opt-in) subscriber status, respect explicit marketing-consent checkboxes before pushing leads/employees, and listen to Mailchimp unsubscribe/bounce webhooks to mirror opt-out status back into WorkDo.

### 6.3 [Workflow & Automation] Historical Backfill Bulk Sync and Failed-Push Retry Log

Add a one-time Sync Existing Contacts backfill job for historical customers/leads plus an activity log showing API failures (e.g., compliance-blocked or previously forgotten addresses) with safe retries.

### 6.4 [UX & UI] Test Connection Button and Audience Health Preview Card

Add an explicit Test API Connection button that immediately lists fetched Mailchimp Audiences and subscriber counts inside System Settings, eliminating silent misconfiguration from malformed API keys.

### 6.5 [Master HRMS Integration] Employer Branding Talent Pools and Alumni Newsletter Sync

Enable Master HRMS Recruitment to opt consenting silver-medalist candidates and departing alumni employees into dedicated Mailchimp Talent Community and Alumni audiences for ongoing employer branding.
