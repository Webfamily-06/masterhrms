# WhatsApp Chat — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/how-to-generate-token-of-meta/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Meta Token Generation Guide |
| **Guide Subtitle** | Learn how to generate and configure Meta tokens with simple setup instructions. |
| **Official Guide URL** | https://workdo.io/documents/how-to-generate-token-of-meta/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=WhatsAppChat |
| **Documented Sections** | 1 |
| **Documentation Word Count** | 778 words |
| **Embedded Workflow Screenshots** | 28 images |
| **Cross-Module References** | Webhook, WhatsApp |
| **Detected UI Actions** | Create, Save Changes, Generate |

---

## 2. End-to-End Functional Flow Explanation

Setup follows the comprehensive 28-screenshot Meta Token Generation Guide: the administrator creates a Meta Developer App, configures the WhatsApp product, registers the Dash SaaS webhook callback URL and verify token, switches the Meta App into Live Mode, and generates the Client ID and Access Token. Inside Dash SaaS Settings, the admin saves the Client ID and Access Token to establish the bidirectional webhook bridge. During daily operations, whenever a customer sends a WhatsApp message to the business number, Meta pushes a webhook event into Dash SaaS that renders the message inside the centralized WhatsApp Chat portal; when an agent replies from the portal, Dash SaaS calls Meta's Cloud API to deliver the response immediately back into the customer's WhatsApp chat thread.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Create Meta App and Enable Live Mode"] --> B["Configure Webhook URL Client ID and Token in Dash"]
  B --> C["Customer Sends WhatsApp Message to Business"]
  C --> D["Meta Pushes Inbound Webhook to Dash Portal"]
  D --> E["Message Syncs to Centralized Contact Chat Thread"]
  E --> F["Agent Composes and Sends Reply in Dash Portal"]
  F --> G["Dash Calls Meta API to Deliver Reply"]
  G --> H["Customer Receives Instant Response on WhatsApp"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Meta App & Webhook Handshake | Admin enters Client ID and Access Token in Dash settings and configures the callback URL in Meta Developers | Handles Meta's GET hub.challenge webhook verification handshake and stores validated app credentials | Activates live inbound message subscription and marks the WhatsApp Chat portal ready for syncing |
| Inbound Customer Message Sync | Customer sends a WhatsApp message to the connected business phone number | Webhook receiver parses sender phone/profile metadata and message body, creates or matches the contact thread, and stores the inbound message | Thread appears or moves to top of the Dash WhatsApp Chat inbox with the customer's incoming message visible to agents |
| Agent Outbound Reply | Support or sales agent selects a conversation thread, types a response, and clicks Send | Validates active session credentials, dispatches POST request to Meta's WhatsApp messages API, and records the outbound message locally | Reply appends immediately to the portal chat transcript and delivers in real time to the customer's WhatsApp app |
| Contact Thread Switching | Agent clicks a different contact in the centralized conversation sidebar | Fetches paginated message history for the selected WhatsApp contact ID from the portal database | Re-renders the right-hand conversation pane with chronological inbound and outbound bubbles |
| 24-Hour Customer Care Window Expiry | Agent attempts to send a free-form reply more than 24 hours after the customer's last inbound WhatsApp message | Meta API rejects free-form text outside the 24-hour messaging window unless an approved template is sent | Message dispatch fails on Meta's side, requiring template re-engagement or waiting for customer contact |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

- Create App
- WhatsApp setup
- live mode
- Instagram and facebook setup

1. Go to https://developer.facebook.com/apps and click on the Create App button.

- **UI Screenshot:** `1.webp` — create app ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/1.webp))

2. Add the App Name and Contact Email, then click on the Next button.

- **UI Screenshot:** `2.webp` — create app ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/2.webp))

3. Select the Other option and click on the Next button.

- **UI Screenshot:** `3.webp` — create app ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/3.webp))

4. On the Select an App Type page, select the Business option and click on the Next button.

- **UI Screenshot:** `4.webp` — create app ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/4.webp))

5. Enter the App Name and Email, then click on the Create App button given below.

- **UI Screenshot:** `5.webp` — create app ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/5.webp))

6. Click on the Set Up App button.

- **UI Screenshot:** `6.webp` — whatsapp setup ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/6.webp))

7. Once you set up the app, you will see a section for WhatsApp Configuration in the sidebar. Here, you will see three options. Click on the Quickstart option, select the Business Portfolio from the dropdown, and then click on the Continue button.

- **UI Screenshot:** `7.webp` — whatsapp setup ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/7.webp))

8. Once you do that, click on the Start Using the API button.

- **UI Screenshot:** `8.webp` — whatsapp setup ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/8.webp))

9. Once you click on this button, you will be redirected to the API Setup page. Here, you will see a button for generating an Access Token. Click on that button, and your new access token will be generated. Once your token is generated, copy it and store it in your web application’s settings.

- **UI Screenshot:** `9.webp` — whatsapp setup ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/9.webp))

10. After this, you will need to configure webhooks, so click on the Configure Webhooks button given over there.

- **UI Screenshot:** `10.webp` — whatsapp setup ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/10.webp))

11. Once you click on that button, you will be navigated to a page. On that page, you have to copy the WhatsApp Chat Webhook URL from your web application and paste it into the Callback URL section of the configuration page. Below that, there is a field for Verify Token. Enter 12345678 and click on the Verify and Save button.

- **UI Screenshot:** `11A.webp` — whatsapp setup ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/11A.webp))

- **UI Screenshot:** `11B.webp` — whatsapp setup ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/11B.webp))

12. After clicking on that button, you will be navigated to a Subscription section, where you have to subscribe to Messages.

- **UI Screenshot:** `12.webp` — whatsapp setup ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/12.webp))

13. After completing this process, you will see a button named App Mode at the top. Enabling that button is mandatory to use the WhatsApp API, so do not forget to enable it. You can also generate a Permanent Access Token if you need long-term access to the WhatsApp API.

- **UI Screenshot:** `13.webp` — live mode ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/13.webp))

14. When you try to enable this button, you will see a popup. Click on the Basic Settings button over there.

- **UI Screenshot:** `14.webp` — live mode ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/14.webp))

15. On the Basic Settings page, you have to add the necessary details like Display Name, App Domains, Contact Email, Privacy Policy URL, Terms of Service URL, and App Icon. Once you add these details, click on the Save Changes button.

- **UI Screenshot:** `15.webp` — live mode ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/15.webp))

16. After completing this process, you will see that the Live Mode is displayed at the top.

- **UI Screenshot:** `16.webp` — live mode ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/16.webp))

17. After setting up the WhatsApp API, you can also set up Messenger and Instagram from the Add Products page given in the sidebar.

- **UI Screenshot:** `17.webp` — instagram and facebook ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/17.webp))

18. After you click on the Set Up App button, click on the Messenger button given in the sidebar. Click on the Messenger API Settings button and add the Callback URL copied from the Facebook Chat Settings or Instagram Chat Settings section of your web application, along with the Verify Token number 12345678. Finally, click on the Verify and Save button.

- **UI Screenshot:** `18.webp` — instagram and facebook ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/18.webp))

19. You will also see the Generate Access Token section. Over there, click on the Connect button.

- **UI Screenshot:** `19.webp` — instagram and facebook ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/19.webp))

20. After clicking on the Connect button, you will be redirected to a new page, where you have to click on the Add Subscriptions button.

- **UI Screenshot:** `20.webp` — instagram and facebook ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/20.webp))

21. After clicking on that button, you will see a popup where you have to select the particular Page Subscriptions given. Once you check them, click on the Confirm button.

- **UI Screenshot:** `21.webp` — instagram and facebook ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/21.webp))

22. After that, go to the Instagram Settings and click on the Add or Remove button given over there.

- **UI Screenshot:** `22.webp` — instagram and facebook ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/22.webp))

23. Once you click on that button, a Page List of Facebook will be displayed in front of you. Select the page and click on the Continue button.

- **UI Screenshot:** `23.webp` — instagram and facebook ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/23.webp))

24. Once you click on the Continue button, a Page List of Instagram will be displayed in front of you. Select the page and click on the Continue button.

- **UI Screenshot:** `24.webp` — instagram and facebook ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/24.webp))

25. Once you click on this button, you will be directed to a page where you have to click on the Generate Token button.

- **UI Screenshot:** `25.webp` — instagram and facebook ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/25.webp))

26. After you click on that button, a popup will be displayed, where you can see your Access Token. Copy your access token from there and paste it into the Facebook/Instagram Chat Settings of your web application.

- **UI Screenshot:** `26.webp` — instagram and facebook ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/26.webp))

27. You will also see a section for Callback URL and Verify Token. Paste the Callback URL from the Facebook Chat Settings or Instagram Chat Settings section of your web application and enter the Verify Token number 12345678. Finally, save the settings.

- **UI Screenshot:** `27.webp` — instagram and facebook ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/27.webp))

Your Facebook app is now fully configured for WhatsApp, Messenger, and Instagram integrations.


---

## 4. Visual Flow & Documentation Screenshot Inventory (28 screenshots)

> [!TIP]
> **Visual UX Review:** Supported by 5 product screenshots and a shared 28-image Meta Token Generation Guide, the UX consists of two primary surfaces: a minimal System Settings credential form (Client ID, Access Token, and webhook details) and a classic split-pane two-way chat workspace inside Dash SaaS featuring a left contact/thread list and a right real-time conversation transcript with message composer. Notably, the documented setup heavily depends on manual Meta Developer Console steps, and lacks visible multi-agent assignment queues, canned replies, or CRM contact sidebars.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Overview | `1.webp` | create app | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/1.webp) |
| 2 | Overview | `2.webp` | create app | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/2.webp) |
| 3 | Overview | `3.webp` | create app | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/3.webp) |
| 4 | Overview | `4.webp` | create app | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/4.webp) |
| 5 | Overview | `5.webp` | create app | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/5.webp) |
| 6 | Overview | `6.webp` | whatsapp setup | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/6.webp) |
| 7 | Overview | `7.webp` | whatsapp setup | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/7.webp) |
| 8 | Overview | `8.webp` | whatsapp setup | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/8.webp) |
| 9 | Overview | `9.webp` | whatsapp setup | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/9.webp) |
| 10 | Overview | `10.webp` | whatsapp setup | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/10.webp) |
| 11 | Overview | `11A.webp` | whatsapp setup | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/11A.webp) |
| 12 | Overview | `11B.webp` | whatsapp setup | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/11B.webp) |
| 13 | Overview | `12.webp` | whatsapp setup | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/12.webp) |
| 14 | Overview | `13.webp` | live mode | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/13.webp) |
| 15 | Overview | `14.webp` | live mode | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/14.webp) |
| 16 | Overview | `15.webp` | live mode | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/15.webp) |
| 17 | Overview | `16.webp` | live mode | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/16.webp) |
| 18 | Overview | `17.webp` | instagram and facebook | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/17.webp) |
| 19 | Overview | `18.webp` | instagram and facebook | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/18.webp) |
| 20 | Overview | `19.webp` | instagram and facebook | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/19.webp) |
| 21 | Overview | `20.webp` | instagram and facebook | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/20.webp) |
| 22 | Overview | `21.webp` | instagram and facebook | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/21.webp) |
| 23 | Overview | `22.webp` | instagram and facebook | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/22.webp) |
| 24 | Overview | `23.webp` | instagram and facebook | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/23.webp) |
| 25 | Overview | `24.webp` | instagram and facebook | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/24.webp) |
| 26 | Overview | `25.webp` | instagram and facebook | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/25.webp) |
| 27 | Overview | `26.webp` | instagram and facebook | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/26.webp) |
| 28 | Overview | `27.webp` | instagram and facebook | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meta-addon/27.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 21 February 2025 | **Last Update:** 11 February 2026
- **Tracked Releases in Master Changelog:** 1
- **v6.0** (March 3rd 2025) [Added]: Add-on : Whatsapp Chat Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [UX & UI] Multi-Agent Shared Inbox with Assignment, Collision Detection & 24h Window Timer

Upgrade the flat chat portal into a true team helpdesk inbox featuring agent assignment, Open/Pending/Resolved conversation states, live agent-typing collision locks, a visible 24-hour Meta session countdown timer, and one-click approved template picker when a window expires.

### 6.2 [Architecture & API] WebSocket Real-Time Updates & Rich Media Attachment Pipeline

Replace polling with WebSocket/SSE push updates for sub-second message arrival and add full support for Meta Media APIs (downloading/uploading PDFs, images, voice notes, and delivery double-tick/read-receipt status webhooks).

### 6.3 [Security & Compliance] X-Hub-Signature-256 Webhook Verification & Role-Based Transcript Access

Enforce mandatory HMAC-SHA256 verification of Meta's X-Hub-Signature-256 header on every incoming webhook payload to prevent spoofed messages, and apply department-scoped RBAC so agents only view conversations assigned to their queue.

### 6.4 [Workflow & Automation] One-Click Conversion to CRM Lead or Support Ticket

Add contextual sidebar actions inside each WhatsApp chat thread to link the sender's phone number to an existing CRM Contact/Account or escalate the conversation into a tracked Support Ticket with full chat transcript attached.

### 6.5 [Master HRMS Integration] HR Helpdesk & Candidate Recruitment WhatsApp Inbox

Adapt this two-way WhatsApp inbox inside Master HRMS as a unified HR Service Desk and Candidate Messaging Hub—allowing employees to ask payroll/leave questions or submit medical certificates via WhatsApp while HR recruiters converse directly with job applicants inside the ATS candidate profile.
