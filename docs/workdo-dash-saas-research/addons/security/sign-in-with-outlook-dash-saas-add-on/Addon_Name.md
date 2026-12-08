# Sign-In With Outlook — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Sign-In With Outlook |
| **Full Marketplace Title** | Sign-In With Outlook – Dash SaaS Add-On |
| **SEO Positioning Headline** | Connect Outlook Accounts for Seamless ERP Access |
| **Slug / Product ID** | `sign-in-with-outlook-dash-saas-add-on` (WP ID: `16119`) |
| **Primary Category** | Security (`security`) |
| **All Categories** | Security |
| **Catalog Popularity Rank** | #200 of 328 |
| **Price** | $29 |
| **Sales & Rating** | 15 sales · 4.5/5 (3 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 26 July 2024 |
| **Last Updated** | 11 February 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/sign-in-with-outlook-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/sign-in-with-outlook-add-on-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=SignInWithOutlook |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 6 Sections · 464 Words |

---

## 2. Core Add-On Function

Sign-In With Outlook enables users to authenticate into WorkDo Dash SaaS with their Outlook / Microsoft accounts via Microsoft Entra ID (Azure Portal) app registration, removing separate password requirements for Microsoft-oriented organizations. Super Administrators register an application in Microsoft Entra ID, generate an Application (client) ID and client secret, and configure those credentials alongside a custom button logo and enable toggle inside Super Admin Settings. It provides streamlined one-click access tailored to users living in the Outlook ecosystem.

### Primary Roles & Actors
- **Super Administrator (Azure & ERP Setup)**
- **Outlook / Microsoft Account Users**
- **Company Employees & Storefront Users**
- **IT / Identity Administrator**

### Key Functional Capabilities
- Microsoft Entra ID App Registration workflow guided directly in docs (Azure Portal > Microsoft Entra ID > App registrations > New registration > Certificates & secrets)
- Super Admin Sign-In With Outlook Settings panel capturing Outlook Client ID, Client Secret, custom uploaded button logo, and master enable/disable toggle
- Password-free single sign-on redirecting users through Microsoft's OAuth sign-in endpoint and mapping returned Outlook identity to Dash SaaS sessions
- Rapid tenant/user onboarding eliminating secondary password management for Outlook-based teams
- Instant toggle control allowing Super Admins to expose or withdraw the Outlook login button without code changes

### Cross-Module Ecosystem Touchpoints
`Account` · `Super Admin`

---

## 3. High-Level Add-On Flow

Setup starts in the Azure Portal under Microsoft Entra ID > App registrations: the Super Admin clicks New registration, retrieves the Application (client) ID from Overview, navigates to Certificates & secrets > New client secret to obtain the secret value, and registers the Dash SaaS callback URI. Back in Dash SaaS Super Admin > Settings > Sign-In With Outlook Settings, the admin toggles the integration on, enters Outlook Client ID and Client Secret, uploads the Outlook logo image, and clicks Save Changes. End users then click the Outlook login button on Dash SaaS authentication screens, sign in via Microsoft/Outlook OAuth, and return authenticated directly into the platform.

```mermaid
flowchart TD
  A["Register New App in Azure Portal > Microsoft Entra ID"] --> B["Copy Application (Client) ID & Create New Client Secret"]
  B --> C["Open Dash SaaS Super Admin > Sign-In With Outlook Settings"]
  C --> D["Enable Toggle, Enter Client ID, Secret, Upload Logo & Save"]
  D --> E["Render Outlook Sign-In Button on Authentication Pages"]
  E --> F["User Clicks Outlook Login & Authenticates with Microsoft Account"]
  F --> G["Exchange OAuth Code at Callback for Outlook Profile Claims"]
  G --> H["Bind Local Account & Launch Authenticated Dash SaaS Session"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Entra ID Credential Persistence | Super Admin enters Outlook Client ID and Client Secret, uploads logo, toggles enabled, and clicks Save Changes | Stores Microsoft Entra OAuth client configuration and activates Outlook social authentication provider | Confirms settings updated and displays the Outlook login option on end-user login/registration forms |
| Microsoft OAuth Authorization Redirect | User clicks the Outlook Sign-In button on the login screen | Builds Microsoft OAuth authorization URL requesting user identity and email scopes against the configured client ID | Redirects the user to Microsoft's Outlook sign-in page for passwordless or MFA-protected authentication |
| Callback Validation & Account Login | Microsoft returns the authorization code to the Dash SaaS callback endpoint | Exchanges code with Client Secret for Microsoft access/ID token and extracts the user's Outlook email address and display name | Authenticates the matching Dash SaaS user (or registers a new account) and redirects into the application dashboard |
| Provider Toggle Disablement | Super Admin disables the Sign-In With Outlook toggle and saves | Deactivates Outlook OAuth login endpoints and hides the login button | Removes the Outlook sign-in button from public authentication pages immediately |


---

## 5. Changelog & Version History

- **Published:** 26 July 2024 | **Last Updated:** 11 February 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v4.5` | August 7th 2024 | Added | Add-on : Sign-In With Outlook Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Consolidate Redundant Outlook & Microsoft Sign-In Add-Ons with Explicit Authority Selector**
   Eliminate the architectural duplication between Sign-In With Outlook (no Tenant ID field) and Sign-In With Microsoft (has Tenant ID field) inside Master HRMS by merging them into a single unified Microsoft Entra Identity Provider offering an explicit Account Type selector (Personal Outlook.com / consumers, Multi-Tenant / organizations, or Single-Tenant / {tenant_id}).

2. **[Security & Compliance] Client Secret Expiry Alerts & Unverified Consumer Account Guardrails**
   Because this module omits a Tenant ID and permits consumer Outlook.com accounts, prevent account-takeover via email collision by strictly requiring verified email ownership and enforcing explicit allowlisted corporate domains for HR employee logins, plus surfacing Entra client-secret expiration warnings.

3. **[Master HRMS Integration] Seamless SSO Token Reuse with Outlook Mail & Outlook Calendar Modules**
   Allow incremental consent so employees who authenticate via Sign-In With Outlook can optionally grant Calendar/Mail scopes once, eliminating redundant second OAuth logins when accessing Outlook Mail or Zoom-to-Outlook Calendar sync.

4. **[UX & UI] Inline Copyable Redirect URI & Account Linking in User Profile**
   Display the exact Redirect URI with a one-click Copy button directly inside Sign-In With Outlook Settings (preventing AADSTS50011 redirect mismatch errors) and allow existing password-based employees to link/unlink their Outlook identity inside Profile Settings.
