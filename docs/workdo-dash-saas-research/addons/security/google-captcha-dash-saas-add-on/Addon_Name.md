# Google Captcha — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Google Captcha |
| **Full Marketplace Title** | Google Captcha – Dash SaaS Add-On |
| **SEO Positioning Headline** | Google reCAPTCHA Integration for Form Spam Prevention |
| **Slug / Product ID** | `google-captcha-dash-saas-add-on` (WP ID: `2933`) |
| **Primary Category** | Security (`security`) |
| **All Categories** | Security |
| **Catalog Popularity Rank** | #30 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 148 sales · 4.7/5 (11 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 25 May 2023 |
| **Last Updated** | 11 February 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/google-captcha-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/google-captcha-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=GoogleCaptcha |
| **Captured Media Assets** | 4 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 6 Sections · 367 Words |

---

## 2. Core Add-On Function

Google Captcha fortifies WorkDo Dash SaaS public authentication and onboarding entry points against automated bots, credential stuffing, and spam signups using Google reCAPTCHA. Super Administrators configure reCAPTCHA globally in System Settings by selecting either interactive reCAPTCHA v2 (checkbox/image challenge) or invisible behavioral reCAPTCHA v3 alongside Google Site Key and Secret Key credentials. Once activated, bot verification deploys automatically across Login, Registration, Password Recovery, and Pricing pages without per-page manual coding.

### Primary Roles & Actors
- **Super Administrator (Global Security Configuration)**
- **Unauthenticated Visitors & New Tenant Signups**
- **Existing ERP Users (Login & Password Reset)**
- **Security / Platform Operations Engineer**

### Key Functional Capabilities
- Global Super Admin System Settings panel with master Enable/Disable Google reCAPTCHA toggle
- Selectable reCAPTCHA Version dropdown supporting both v2 (interactive 'I'm not a robot' checkbox / image challenge) and v3 (invisible behavioral risk-scoring)
- Site Key (public frontend widget identifier) and Secret Key (server-side verification credential) configuration from Google reCAPTCHA Admin Console
- Automatic multi-page security deployment protecting Login, Registration, Password Recovery, and Pricing pages immediately upon saving
- Server-side challenge validation blocking automated bot submissions before authentication or registration handlers execute

### Cross-Module Ecosystem Touchpoints
_Standalone within WorkDo Dash SaaS workspace shell._

---

## 3. High-Level Add-On Flow

Configuration is centralized under the Super Admin panel: the Super Admin generates a Site Key and Secret Key pair in the Google reCAPTCHA Admin Console for the chosen version (v2 or v3), navigates to System Settings > Google ReCaptcha Settings in Dash SaaS, enables the Google ReCaptcha toggle, chooses ReCaptcha Version (V2 or V3) from the dropdown, enters the Site Key and Secret Key, and saves. Upon saving, Dash SaaS automatically injects the appropriate reCAPTCHA client script into the Login, Registration, Password Reset, and Pricing pages; when any visitor submits those forms, the backend verifies the submitted reCAPTCHA response token against Google's siteverify API using the Secret Key, allowing legitimate human submissions while rejecting suspected bots.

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

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Super Admin Toggle & Conditional Form Reveal | Super Admin toggles Google ReCaptcha setting ON in System Settings | Reveals version selection and API key configuration inputs dynamically in the settings panel | Displays ReCaptcha Version dropdown (V2/V3), Site Key, and Secret Key input fields ready for entry |
| Security Policy Activation | Super Admin selects V2 or V3, enters Site Key and Secret Key, and saves settings | Persists global reCAPTCHA flags and secret credentials into platform-wide security configuration | Automatically activates reCAPTCHA rendering and server-side validation across Login, Registration, Password Recovery, and Pricing forms |
| Frontend Challenge Rendering | Visitor opens Login, Register, Password Reset, or Pricing page | Reads active reCAPTCHA version and Site Key to load Google reCAPTCHA v2 checkbox widget or v3 invisible badge/token generator | Presents the interactive checkbox challenge (V2) or attaches an invisible behavioral token on form submit (V3) |
| Server-Side Token Verification | Visitor submits a protected form with g-recaptcha-response token | Server posts Secret Key and token to Google siteverify endpoint and checks success status (and score for V3) | Permits normal auth/signup execution on pass, or halts processing with an invalid CAPTCHA error message on failure |


---

## 5. Changelog & Version History

- **Published:** 25 May 2023 | **Last Updated:** 11 February 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v1.3` | Jun 30th 2023 | Added | Add-on : Google ReCaptcha Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Configurable V3 Score Threshold, Action Matching & Fail-Safe Lockout Protection**
   Expose a configurable reCAPTCHA v3 minimum risk score slider (default 0.5) with strict action-name and hostname validation on server-side siteverify responses, plus a pre-save key verification check so mistyping a Site/Secret Key never locks the Super Admin out of the Login page.

2. **[Architecture & API] Pluggable Bot-Defense Abstraction Supporting Cloudflare Turnstile & hCaptcha**
   Abstract bot verification behind a provider interface supporting privacy-first, GDPR-friendly alternatives like Cloudflare Turnstile and hCaptcha alongside Google reCAPTCHA—especially critical for EU/enterprise Master HRMS deployments blocking Google trackers.

3. **[Master HRMS Integration] Extend Bot Protection to Public Careers Job Application & Candidate Portals**
   Extend automatic CAPTCHA protection beyond SaaS Login/Pricing pages to Master HRMS public Job Application forms, Referral links, External Vendor Registration, and Public Support Ticket submission endpoints where spam bots heavily target HR teams.

4. **[UX & UI] Per-Page Toggle Controls & Adaptive Risk-Based Triggering**
   Allow Super Admins to toggle CAPTCHA independently per endpoint (e.g., always on for Registration/Careers, only triggered on Login after 3 failed password attempts) to eliminate daily friction for returning employees.
