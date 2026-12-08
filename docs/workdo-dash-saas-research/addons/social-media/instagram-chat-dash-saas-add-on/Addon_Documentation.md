# Instagram Chat — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/how-to-generate-token-of-meta/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Meta Token Generation Guide |
| **Guide Subtitle** | Learn how to generate and configure Meta tokens with simple setup instructions. |
| **Official Guide URL** | https://workdo.io/documents/how-to-generate-token-of-meta/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=InstagramChat |
| **Documented Sections** | 1 |
| **Documentation Word Count** | 778 words |
| **Embedded Workflow Screenshots** | 28 images |
| **Cross-Module References** | Webhook, WhatsApp |
| **Detected UI Actions** | Create, Save Changes, Generate |

---

## 2. End-to-End Functional Flow Explanation

Setup follows the 28-screenshot Meta Token Generation Guide: the administrator links an Instagram Professional Account to a Facebook Page, creates a Meta App with Instagram messaging permissions, subscribes the app to the Dash SaaS Instagram Webhook URL, activates Live Mode, and generates the Client ID and Instagram Access Token. After saving those credentials in Dash SaaS settings, incoming Instagram Direct Messages sent by customers trigger webhook callbacks that populate threads inside the Dash Instagram Chat portal. Agents view the incoming thread, attach media or write replies inside Dash, and submit—causing Dash SaaS to call Meta's Instagram Send API so responses appear immediately inside the customer's Instagram DM inbox.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Link IG Professional Account and Meta App Live Mode"] --> B["Save Webhook URL Client ID and Access Token in Dash"]
  B --> C["Customer Sends Instagram Direct Message"]
  C --> D["Meta Dispatches Webhook Event to Dash Portal"]
  D --> E["DM Thread Appears in Centralized Dash Inbox"]
  E --> F["Agent Composes Text or Media Reply in Portal"]
  F --> G["Dash Calls Instagram Messaging Send API"]
  G --> H["Customer Receives Instant Reply on Instagram"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Instagram Webhook & Token Configuration | Admin enters Instagram Webhook URL, Client ID, and Instagram Access Token and clicks Save Changes | Stores credentials and responds to Meta's webhook verification challenge to bind Instagram message events to the tenant workspace | Confirms active Instagram Messaging sync and enables real-time inbox ingestion |
| Incoming DM Webhook Ingestion | Instagram user sends a direct message (or story reply) to the brand's Instagram Professional account | Webhook endpoint extracts Instagram-Scoped User ID (IGSID), message text/attachments, and timestamp, upserting the conversation thread | Displays the incoming customer DM inside the Dash SaaS Instagram Chat conversation list |
| Real-Time Agent Reply & Media Send | Agent opens a DM thread, writes a response or attaches media, and clicks Send | Posts payload to Meta's Instagram Graph Send API targeting the recipient's IGSID with the stored Instagram Access Token | Appends the outbound bubble to the Dash transcript and delivers the message instantly to the customer's Instagram app |
| Expired Token or Window Error Handling | Agent replies after the Instagram Access Token expires or outside Meta's 24-hour standard messaging window (or 7-day Human Agent tag window) | Meta returns an OAuthException (code 190) or policy window rejection error | Outbound DM fails to deliver until the administrator refreshes the token or the user re-initiates contact |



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
> **Visual UX Review:** Supported by 4 product screenshots and the shared 28-screenshot Meta Token Generation Guide, the UI comprises a concise credential setup panel (Webhook URL, Client ID, Access Token) and a two-pane live messaging portal listing Instagram contacts on the left and active DM message bubbles with a reply/media bar on the right. There is no unified omnichannel merge with Facebook Chat or WhatsApp Chat, nor visible support for Instagram Story mention previews, ice-breaker quick replies, or CRM lead tagging.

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
- **v6.0** (March 3rd 2025) [Added]: Add-on : Instagram Chat Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Unified Meta Omnichannel Inbox (WhatsApp + Instagram + Facebook)

Instead of forcing agents to monitor three separate paid add-on screens (WhatsApp Chat, Instagram Chat, Facebook Chat), merge all three Meta webhooks into a single Omnichannel Inbox with channel badges, unified customer identity resolution, and shared WebSocket delivery.

### 6.2 [Workflow & Automation] Instagram Story Mention, Comment-to-DM & Ice-Breaker Automation

Extend webhook parsing to handle Instagram Story replies, Story mentions, and Post Comment private-reply triggers, plus configurable Instagram Ice-Breaker FAQ buttons that auto-route inquiries to sales or support.

### 6.3 [UX & UI] Rich Instagram Profile Context Card & Human-Agent 7-Day Tag Support

Display the sender's Instagram username, follower count, and prior CRM/order history in a collapsible right sidebar, and explicitly utilize Meta's HUMAN_AGENT message tag when permitted to extend agent reply windows from 24 hours to 7 days.

### 6.4 [Security & Compliance] Automated Meta Token Health Monitor & Webhook Signature Validation

Verify Meta X-Hub-Signature-256 headers on every webhook request, encrypt tokens at rest, and proactively alert workspace admins via email/dashboard banner 7 days before an Instagram Access Token nears expiration or loses pages_messaging permissions.

### 6.5 [Master HRMS Integration] Employer-Brand Recruitment DM Desk for Early-Career & Retail Hiring

Integrate Instagram Chat with Master HRMS Recruitment so retail, hospitality, and creative employers who attract talent via Instagram Reels/Stories can capture inbound candidate DMs and convert them directly into ATS Applicant profiles with conversation transcripts attached.
