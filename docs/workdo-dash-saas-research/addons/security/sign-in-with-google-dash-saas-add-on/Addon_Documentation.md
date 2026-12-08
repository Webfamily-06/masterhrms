# Sign-In With Google — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/sign-in-with-google-add-on-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Sign in with Google – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Google sign-in integration in Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/sign-in-with-google-add-on-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=SignInWithGoogle |
| **Documented Sections** | 3 |
| **Documentation Word Count** | 311 words |
| **Embedded Workflow Screenshots** | 3 images |
| **Cross-Module References** | Account, Super Admin |
| **Detected UI Actions** | Create, View, Edit, Delete |

---

## 2. End-to-End Functional Flow Explanation

Setup is performed exclusively by the Super Admin: after creating an OAuth 2.0 Web Client in Google Cloud Console with the Dash SaaS callback URI, the Super Admin opens Settings > Sign-In With Google Settings, flips the enable toggle on, enters the Google Client ID and Client Secret, uploads the custom Google button logo image, and clicks Save Changes. On the end-user side, visitors and employees see the branded Google sign-in button on login pages; clicking it redirects to Google's consent/account chooser, returns an OAuth authorization code to the Dash SaaS callback endpoint, exchanges it for Google user profile/email claims, and establishes an authenticated Dash SaaS session.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Create Web OAuth Client in Google Cloud Console"] --> B["Super Admin Opens Sign-In With Google Settings"]
  B --> C["Enable Toggle, Enter Client ID, Client Secret & Upload Logo"]
  C --> D["Click Save Changes to Expose Google Button on Login Screen"]
  D --> E["End User Clicks Sign-In With Google & Chooses Google Account"]
  E --> F["Google Redirects Back with OAuth Authorization Code"]
  F --> G["Exchange Code for Google ID Token & Verified Email Claims"]
  G --> H["Match or Provision Dash SaaS Account & Issue Session"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Super Admin OAuth Configuration | Super Admin enables Sign-In With Google toggle, inputs Client ID and Client Secret, uploads logo image, and clicks Save Changes | Persists Google OAuth credentials, stores custom button asset, and activates the Google authentication driver | Confirms settings saved and immediately renders the Google login button on authentication screens |
| Google OAuth Redirect Initiation | End user clicks the Sign-In With Google button on the login/register page | Constructs Google OAuth 2.0 authorization URL with configured Client ID, redirect URI, and profile/email scopes | Redirects browser to Google's account chooser and consent screen |
| Callback Token Exchange & Profile Lookup | Google redirects back to the Dash SaaS callback URL after user approval | Exchanges authorization code with Google token endpoint using Client Secret and reads email, name, and Google subject ID | Matches existing user record (or creates a new user account) and initializes an authenticated workspace session |
| Global Provider Deactivation | Super Admin toggles Sign-In With Google off and saves | Disables the Google OAuth route guard and login button visibility flag | Removes the Google Sign-In button from login screens while preserving existing email/password access |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Sign in with Google Add-On provides a seamless and secure authentication method, allowing users to log in using their Google credentials. This integration simplifies the login process, eliminating the need for additional passwords, and leverages Google’s robust security infrastructure to safeguard user information. By incorporating this Add-On, businesses can enhance user convenience and improve access for those who are active on Google services, leading to increased engagement and user satisfaction. This documentation offers a comprehensive guide for implementing and customizing the Sign-in with Google Add-On, ensuring a smooth and effective integration aligned with your business needs.

### How to Install the Add-On?

To Set Up the Sign-In With Google Add-On, you can follow this link: Setup Add-On.

### How To Use The Sign-In With Google Add-On?

After the super admin enables the Add-On, the end users can easily access and use the Add-On.

- After purchasing, log in to your super admin account and navigate to the settings page in the sidebar.
- In the settings, find and click on the Sign-In With Google Settings.
- Enter the Google client ID and client secret. Upload the necessary image, and then click on the save changes button.
- Once these credentials are entered, your the end user will be able to sign in to your store using their Google accounts.
- The image that you upload on the super admin side will be visible on the login and register page in the Sign-In With Google button.

- **UI Screenshot:** `sign-in-with-google-dash1.webp` — sign-in with google ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sign-in-with-google-dash/sign-in-with-google-dash1.webp))

- To know how to generate the credentials, you can follow this link: https://www.balbooa.com/help/gridbox-documentation/integrations/other/google-client-id
- You need to copy the callback URL from settings and paste it while setting up the credentials.
- Once you add the credentials and activate the Sign-in with Google Add-On, a Google login button will appear on your register and login pages. By clicking it, the end users can easily log in to your store using their Google credentials.

- **UI Screenshot:** `sign-in-with-google-dash2.webp` — sign-in with google ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sign-in-with-google-dash/sign-in-with-google-dash2.webp))

- **UI Screenshot:** `sign-in-with-google-dash3.webp` — sign-in with google ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sign-in-with-google-dash/sign-in-with-google-dash3.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (3 screenshots)

> [!TIP]
> **Visual UX Review:** Illustrated across 5 product screenshots and 3 documentation screenshots (added in v4.5), the admin view is a concise Super Admin Settings form (enable toggle, Google Client ID, Google Client Secret, logo file uploader, and Save Changes button), while the user-facing login/registration card displays the uploaded Google icon button beneath standard credential inputs.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | How To Use The Sign-In With Google Add-On? | `sign-in-with-google-dash1.webp` | sign-in with google | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sign-in-with-google-dash/sign-in-with-google-dash1.webp) |
| 2 | How To Use The Sign-In With Google Add-On? | `sign-in-with-google-dash2.webp` | sign-in with google | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sign-in-with-google-dash/sign-in-with-google-dash2.webp) |
| 3 | How To Use The Sign-In With Google Add-On? | `sign-in-with-google-dash3.webp` | sign-in with google | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sign-in-with-google-dash/sign-in-with-google-dash3.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 24 July 2024 | **Last Update:** 11 February 2026
- **Tracked Releases in Master Changelog:** 1
- **v4.5** (August 7th 2024) [Added]: Add-on : Sign-In With Google Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Enforce Google Workspace Hosted Domain (hd) Pinning, PKCE & State Validation

Verify the Google ID Token's email_verified=true and hosted-domain (hd) claim per tenant (e.g., restrict employee login strictly to @acme.com Google Workspace accounts while blocking personal @gmail.com logins) alongside mandatory OAuth state/nonce CSRF verification and PKCE.

### 6.2 [Master HRMS Integration] Google Workspace Directory Sync & Just-in-Time Employee Deprovisioning

Pair Sign-In With Google with Google Workspace Admin SDK Directory sync in Master HRMS so suspended/offboarded Workspace accounts immediately revoke active HRMS sessions and auto-sync department, manager, and profile photo changes.

### 6.3 [Architecture & API] Per-Tenant SSO Isolation & Unified Identity Provider Broker

Move Google OAuth settings from a single global Super Admin config to optional tenant-level SSO overrides so enterprise HRMS customers can bind their own Google Cloud OAuth app and enforce Google-only login (disabling password fallback).

### 6.4 [UX & UI] Google One Tap Sign-In & Official Brand-Compliant Button Rendering

Replace manual logo image uploads—which often violate Google's strict Sign-In Branding Guidelines—with built-in SVG brand-compliant Google buttons and optional Google One Tap prompts for frictionless returning-employee logins.
