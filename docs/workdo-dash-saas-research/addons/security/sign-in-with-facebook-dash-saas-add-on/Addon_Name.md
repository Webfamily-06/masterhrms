# Sign-In With Facebook — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Sign-In With Facebook |
| **Full Marketplace Title** | Sign-In With Facebook – Dash SaaS Add-On |
| **SEO Positioning Headline** | Facebook Social Login Integration for Consumer Signups |
| **Slug / Product ID** | `sign-in-with-facebook-dash-saas-add-on` (WP ID: `15988`) |
| **Primary Category** | Security (`security`) |
| **All Categories** | Security |
| **Catalog Popularity Rank** | #207 of 328 |
| **Price** | $29 |
| **Sales & Rating** | 14 sales · 5/5 (3 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 22 July 2024 |
| **Last Updated** | 11 February 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/sign-in-with-facebook-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/sign-in-with-facebook-add-on-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=SignInWithFacebook |
| **Captured Media Assets** | 5 Product Images · 3 Documentation Screenshots |
| **Documentation Depth** | 8 Sections · 474 Words |

---

## 2. Core Add-On Function

Sign-In With Facebook provides consumer-friendly OAuth 2.0 social authentication for WorkDo Dash SaaS portals, storefronts, and external registration flows using Meta for Developers App ID and App Secret credentials. Super Administrators configure the Facebook App in Meta for Developers (adding the Facebook Login product and Dash SaaS callback URL), upload a custom button icon, and toggle activation globally. It reduces signup friction for B2C customers, course learners, event attendees, and external community users accessing Dash SaaS portals.

### Primary Roles & Actors
- **Super Administrator (Meta App Configuration)**
- **B2C Storefront / LMS / Portal End Users**
- **External Customers & Consumer Signups**
- **Marketing / Growth Operations Manager**

### Key Functional Capabilities
- End-to-end Meta for Developers setup workflow (My Apps > Create App > Other use case > Add Facebook Login product > Web/Android/iOS platform > copy callback URL > App Settings Basic App ID & Secret)
- Super Admin Sign-In With Facebook Settings storing Facebook App ID (Client ID), App Secret (Client Secret), custom uploaded logo image, and master enable toggle
- One-click Facebook OAuth login button injected onto Dash SaaS authentication and storefront signup screens
- Automated profile retrieval and local session creation reducing password abandonment during consumer registration
- Centralized Super Admin toggle control to activate or disable Facebook login globally

### Cross-Module Ecosystem Touchpoints
`Account` · `Super Admin`

---

## 3. High-Level Add-On Flow

Setup starts at Meta for Developers (developers.facebook.com): the Super Admin clicks Create App, enters app name and contact email, selects the 'Other' use case, adds the Facebook Login product for Web/Android/iOS, copies the callback URL from Dash SaaS settings into Meta's Valid OAuth Redirect URIs, and retrieves the App ID and App Secret under App Settings > Basic. Inside Dash SaaS Super Admin > Settings > Sign-In With Facebook Settings, the admin enters the Facebook App ID and App Secret, uploads the Facebook button image, enables the toggle, and clicks Save Changes. End users on login/storefront pages can then click the Facebook button, approve Meta's OAuth dialog, and sign in without creating a separate password.

```mermaid
flowchart TD
  A["Create App in Meta for Developers & Select Other Use Case"] --> B["Add Facebook Login Product & Paste Dash SaaS Callback URL"]
  B --> C["Copy App ID & App Secret from App Settings > Basic"]
  C --> D["Enter App ID, App Secret, Logo & Enable Toggle in Dash SaaS"]
  D --> E["Expose Facebook Sign-In Button on Storefront & Login Pages"]
  E --> F["Consumer Clicks Facebook Button & Approves Meta OAuth Dialog"]
  F --> G["Exchange OAuth Code for Facebook User Profile & Email"]
  G --> H["Provision or Authenticate User Session in Dash SaaS"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Meta App Credential Saving | Super Admin enters Facebook App ID and App Secret, uploads logo image, activates toggle, and clicks Save Changes | Saves Meta OAuth credentials, stores button asset, and registers the Facebook callback handler | Displays confirmation and renders the Sign-In With Facebook option on authentication and storefront pages |
| Facebook OAuth Dialog Launch | External user clicks Sign-In With Facebook on login or signup page | Generates Facebook Graph OAuth redirect URL with App ID, state nonce, and public_profile/email permissions | Redirects user to Meta's Facebook Login consent dialog |
| Graph API Profile Exchange | Meta redirects back to the registered Dash SaaS callback URL with authorization code | Exchanges code with Facebook Graph OAuth token endpoint using App Secret and fetches id, name, and email fields | Matches existing user or creates a new end-user account and issues an authenticated session |
| Global Toggle Off | Super Admin disables the Sign-In With Facebook toggle and clicks Save Changes | Deactivates the Facebook authentication strategy and removes UI visibility flag | Hides the Facebook login button across all public authentication pages |


---

## 5. Changelog & Version History

- **Published:** 22 July 2024 | **Last Updated:** 11 February 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v4.5` | August 7th 2024 | Added | Add-on : Sign-In With Facebook Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Mandatory Meta Data Deletion Callback Endpoint & Deauthorize Webhook**
   Implement Meta's required signed_request Data Deletion Callback URL and Deauthorize Callback endpoint (returning a confirmation status URL and code), without which Meta App Review blocks switching Facebook Login from Development Mode to Live Mode.

2. **[UX & UI] Graceful Email-Collection Fallback for Phone-Only Facebook Accounts**
   Handle the common Meta edge case where users registered on Facebook with a mobile phone number (or unchecked email permission) return a null email from Graph API—prompting an inline email verification step instead of crashing with a database NOT NULL constraint error.

3. **[Master HRMS Integration] Scope Social Consumer Login Strictly to External Portals (Block Internal HR Admin Login)**
   In Master HRMS, allow enabling Facebook Login solely for external-facing B2C storefronts, LMS learners, or event guest portals while explicitly forbidding consumer Facebook OAuth for privileged internal HR, Payroll, and Admin roles.

4. **[Architecture & API] Configurable Meta Graph API Version Pinning & App Secret Proof (appsecret_proof)**
   Sign all server-to-server Graph API token exchanges with HMAC-SHA256 appsecret_proof headers and externalize the Meta Graph API version string (e.g., v21.0) so Meta's 2-year API deprecation cycles never break login unexpectedly.
