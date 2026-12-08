# Google Captcha — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/google-captcha-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Google Captcha – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to secure forms and prevent spam with Google Captcha in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/google-captcha-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=GoogleCaptcha |
| **Documented Sections** | 6 |
| **Documentation Word Count** | 367 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Core Dash SaaS Workspace |
| **Detected UI Actions** | Create, View, Edit, Delete |

---

## 2. End-to-End Functional Flow Explanation

Configuration is centralized under the Super Admin panel: the Super Admin generates a Site Key and Secret Key pair in the Google reCAPTCHA Admin Console for the chosen version (v2 or v3), navigates to System Settings > Google ReCaptcha Settings in Dash SaaS, enables the Google ReCaptcha toggle, chooses ReCaptcha Version (V2 or V3) from the dropdown, enters the Site Key and Secret Key, and saves. Upon saving, Dash SaaS automatically injects the appropriate reCAPTCHA client script into the Login, Registration, Password Reset, and Pricing pages; when any visitor submits those forms, the backend verifies the submitted reCAPTCHA response token against Google's siteverify API using the Secret Key, allowing legitimate human submissions while rejecting suspected bots.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Register Domain & Generate Keys in Google reCAPTCHA Console"] --> B["Super Admin Enables Toggle, Picks V2/V3 & Saves Keys"]
  B --> C["Auto-Inject Protection on Login, Register, Reset & Pricing"]
  C --> D["User Completes V2 Checkbox or Invisible V3 Token"]
  D --> E["Backend Calls Google siteverify API with Secret Key"]
  E --> F{"Human Verification Passed?"}
  F -->|"Yes"| G["Proceed with Login, Registration or Reset Workflow"]
  F -->|"No"| H["Block Request & Return Spam/Bot Validation Error"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Super Admin Toggle & Conditional Form Reveal | Super Admin toggles Google ReCaptcha setting ON in System Settings | Reveals version selection and API key configuration inputs dynamically in the settings panel | Displays ReCaptcha Version dropdown (V2/V3), Site Key, and Secret Key input fields ready for entry |
| Security Policy Activation | Super Admin selects V2 or V3, enters Site Key and Secret Key, and saves settings | Persists global reCAPTCHA flags and secret credentials into platform-wide security configuration | Automatically activates reCAPTCHA rendering and server-side validation across Login, Registration, Password Recovery, and Pricing forms |
| Frontend Challenge Rendering | Visitor opens Login, Register, Password Reset, or Pricing page | Reads active reCAPTCHA version and Site Key to load Google reCAPTCHA v2 checkbox widget or v3 invisible badge/token generator | Presents the interactive checkbox challenge (V2) or attaches an invisible behavioral token on form submit (V3) |
| Server-Side Token Verification | Visitor submits a protected form with g-recaptcha-response token | Server posts Secret Key and token to Google siteverify endpoint and checks success status (and score for V3) | Permits normal auth/signup execution on pass, or halts processing with an invalid CAPTCHA error message on failure |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

System Settings is a comprehensive configuration Add-On that allows Super Admins to manage and customize various security and operational features of the software platform. This Add-On provides essential administrative controls to enhance system security, prevent spam, and optimize user experience across the entire platform. The settings configured here will automatically apply to key areas like login, and registration pages.

### How to Install the Add-On?

To Set Up the Google ReCaptcha Add-On, you can follow this link: Setup Add-On.

### How To Use The Google Captcha Add-On?


#### System Settings


##### ReCaptcha Settings

- To configure Google ReCaptcha protection for your platform, navigate to the Settings section and locate the Google ReCaptcha Settings. Start by toggling the Google Recaptcha setting from “Disabled” to “Enabled”. This activation will unlock the configuration options and allow you to set up comprehensive spam protection across multiple pages of your system.
- Once you have enabled the ReCaptcha setting, you will see additional configuration fields that need to be completed. First, locate the Recaptcha Version dropdown menu and select your preferred option.
- You can choose between V2, which requires users to click a checkbox or solve image challenges, or V3, which works invisibly in the background by analyzing user behavior patterns.
- Next, you need to enter your Recaptcha Site Key in the designated field. This Site key identifies your website to Google’s ReCaptcha service and is safe to include in your website’s HTML code. After that, enter your Recaptcha Secret Key in the corresponding field. This Secret key is used for communication between your server and Google’s ReCaptcha service and should be kept secure.
- Both the Site Key and Secret Key are provided by Google when you register your website with their ReCaptcha service. You must obtain these keys directly from Google’s ReCaptcha admin console before configuring this Add-On. Once you have filled in all the required fields with the correct Recaptcha Version, Site Key, and Secret Key, click the “Save” button to apply your configuration.
- To generate the credentials you can follow this link: https://www.google.com/recaptcha/admin/create

- **UI Screenshot:** `google-captcha-dash1.webp` — Google Captcha ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-captcha-dash/google-captcha-dash1.webp))

#### Configuration For Different Pages

- After saving these settings, Google reCAPTCHA protection will be automatically activated and applied to critical pages of your platform, including the Login page where users sign in.

- **UI Screenshot:** `google-captcha-dash2.webp` — Google Captcha ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-captcha-dash/google-captcha-dash2.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** Illustrated by 4 product screenshots and 2 documentation screenshots (released in v1.3), the admin surface is a focused Super Admin System Settings card with an enable switch, Version dropdown (V2 / V3), Site Key, and Secret Key fields, while public Login, Register, Forgot Password, and Pricing forms display the familiar reCAPTCHA checkbox or floating v3 badge.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | ReCaptcha Settings | `google-captcha-dash1.webp` | Google Captcha | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-captcha-dash/google-captcha-dash1.webp) |
| 2 | Configuration For Different Pages | `google-captcha-dash2.webp` | Google Captcha | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-captcha-dash/google-captcha-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 25 May 2023 | **Last Update:** 11 February 2026
- **Tracked Releases in Master Changelog:** 1
- **v1.3** (Jun 30th 2023) [Added]: Add-on : Google ReCaptcha Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Configurable V3 Score Threshold, Action Matching & Fail-Safe Lockout Protection

Expose a configurable reCAPTCHA v3 minimum risk score slider (default 0.5) with strict action-name and hostname validation on server-side siteverify responses, plus a pre-save key verification check so mistyping a Site/Secret Key never locks the Super Admin out of the Login page.

### 6.2 [Architecture & API] Pluggable Bot-Defense Abstraction Supporting Cloudflare Turnstile & hCaptcha

Abstract bot verification behind a provider interface supporting privacy-first, GDPR-friendly alternatives like Cloudflare Turnstile and hCaptcha alongside Google reCAPTCHA—especially critical for EU/enterprise Master HRMS deployments blocking Google trackers.

### 6.3 [Master HRMS Integration] Extend Bot Protection to Public Careers Job Application & Candidate Portals

Extend automatic CAPTCHA protection beyond SaaS Login/Pricing pages to Master HRMS public Job Application forms, Referral links, External Vendor Registration, and Public Support Ticket submission endpoints where spam bots heavily target HR teams.

### 6.4 [UX & UI] Per-Page Toggle Controls & Adaptive Risk-Based Triggering

Allow Super Admins to toggle CAPTCHA independently per endpoint (e.g., always on for Registration/Careers, only triggered on Login after 3 failed password attempts) to eliminate daily friction for returning employees.
