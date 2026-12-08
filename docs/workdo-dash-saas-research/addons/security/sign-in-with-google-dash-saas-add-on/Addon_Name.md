# Sign-In With Google — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Sign-In With Google |
| **Full Marketplace Title** | Sign-In With Google – Dash SaaS Add-On |
| **SEO Positioning Headline** | Sign in with Google Social Login Integration for Users |
| **Slug / Product ID** | `sign-in-with-google-dash-saas-add-on` (WP ID: `16086`) |
| **Primary Category** | Security (`security`) |
| **All Categories** | Security |
| **Catalog Popularity Rank** | #80 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 65 sales · 4.8/5 (9 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 24 July 2024 |
| **Last Updated** | 11 February 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/sign-in-with-google-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/sign-in-with-google-add-on-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=SignInWithGoogle |
| **Captured Media Assets** | 5 Product Images · 3 Documentation Screenshots |
| **Documentation Depth** | 3 Sections · 311 Words |

---

## 2. Core Add-On Function

Sign-In With Google enables passwordless single sign-on (SSO) into WorkDo Dash SaaS using users' Google or Google Workspace accounts, reducing credential fatigue and accelerating onboarding for organizations standardized on Google services. Super Administrators configure Google OAuth Client ID, Client Secret, a custom button logo image, and an activation toggle centrally in System Settings. Once enabled, a Google Sign-In button renders on the authentication screens so staff and storefront/portal users can sign in with one click.

### Primary Roles & Actors
- **Super Administrator (OAuth Configuration)**
- **Google Workspace Employees & Company Users**
- **External Portal / Storefront End Users**
- **Identity & IT Security Administrator**

### Key Functional Capabilities
- Super Admin Sign-In With Google Settings card storing Google Client ID, Google Client Secret, and a custom uploaded provider logo image
- Master Super Admin enable/disable toggle dynamically controlling whether the Google Sign-In button appears on user login/registration pages
- OAuth 2.0 / OpenID Connect redirect flow delegating password verification directly to Google Accounts
- Automated local account matching and session issuance eliminating separate Dash SaaS password creation for Google-authenticated users
- Cross-workspace onboarding acceleration across both enterprise Google Workspace domains and consumer Gmail accounts

### Cross-Module Ecosystem Touchpoints
`Account` · `Super Admin`

---

## 3. High-Level Add-On Flow

Setup is performed exclusively by the Super Admin: after creating an OAuth 2.0 Web Client in Google Cloud Console with the Dash SaaS callback URI, the Super Admin opens Settings > Sign-In With Google Settings, flips the enable toggle on, enters the Google Client ID and Client Secret, uploads the custom Google button logo image, and clicks Save Changes. On the end-user side, visitors and employees see the branded Google sign-in button on login pages; clicking it redirects to Google's consent/account chooser, returns an OAuth authorization code to the Dash SaaS callback endpoint, exchanges it for Google user profile/email claims, and establishes an authenticated Dash SaaS session.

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

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Super Admin OAuth Configuration | Super Admin enables Sign-In With Google toggle, inputs Client ID and Client Secret, uploads logo image, and clicks Save Changes | Persists Google OAuth credentials, stores custom button asset, and activates the Google authentication driver | Confirms settings saved and immediately renders the Google login button on authentication screens |
| Google OAuth Redirect Initiation | End user clicks the Sign-In With Google button on the login/register page | Constructs Google OAuth 2.0 authorization URL with configured Client ID, redirect URI, and profile/email scopes | Redirects browser to Google's account chooser and consent screen |
| Callback Token Exchange & Profile Lookup | Google redirects back to the Dash SaaS callback URL after user approval | Exchanges authorization code with Google token endpoint using Client Secret and reads email, name, and Google subject ID | Matches existing user record (or creates a new user account) and initializes an authenticated workspace session |
| Global Provider Deactivation | Super Admin toggles Sign-In With Google off and saves | Disables the Google OAuth route guard and login button visibility flag | Removes the Google Sign-In button from login screens while preserving existing email/password access |


---

## 5. Changelog & Version History

- **Published:** 24 July 2024 | **Last Updated:** 11 February 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v4.5` | August 7th 2024 | Added | Add-on : Sign-In With Google Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Enforce Google Workspace Hosted Domain (hd) Pinning, PKCE & State Validation**
   Verify the Google ID Token's email_verified=true and hosted-domain (hd) claim per tenant (e.g., restrict employee login strictly to @acme.com Google Workspace accounts while blocking personal @gmail.com logins) alongside mandatory OAuth state/nonce CSRF verification and PKCE.

2. **[Master HRMS Integration] Google Workspace Directory Sync & Just-in-Time Employee Deprovisioning**
   Pair Sign-In With Google with Google Workspace Admin SDK Directory sync in Master HRMS so suspended/offboarded Workspace accounts immediately revoke active HRMS sessions and auto-sync department, manager, and profile photo changes.

3. **[Architecture & API] Per-Tenant SSO Isolation & Unified Identity Provider Broker**
   Move Google OAuth settings from a single global Super Admin config to optional tenant-level SSO overrides so enterprise HRMS customers can bind their own Google Cloud OAuth app and enforce Google-only login (disabling password fallback).

4. **[UX & UI] Google One Tap Sign-In & Official Brand-Compliant Button Rendering**
   Replace manual logo image uploads—which often violate Google's strict Sign-In Branding Guidelines—with built-in SVG brand-compliant Google buttons and optional Google One Tap prompts for frictionless returning-employee logins.
