# Sign-In With Slack — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Sign-In With Slack |
| **Full Marketplace Title** | Sign-In With Slack – Dash SaaS Add-On |
| **SEO Positioning Headline** | Enable Team Access with Slack Authentication |
| **Slug / Product ID** | `sign-in-with-slack-dash-saas-add-on` (WP ID: `16118`) |
| **Primary Category** | Security (`security`) |
| **All Categories** | Security |
| **Catalog Popularity Rank** | #298 of 328 |
| **Price** | $29 |
| **Sales & Rating** | 4 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 26 July 2024 |
| **Last Updated** | 11 February 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/sign-in-with-slack-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/sign-in-with-slack-add-on-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=SignInWithSlack |
| **Captured Media Assets** | 5 Product Images · 3 Documentation Screenshots |
| **Documentation Depth** | 3 Sections · 302 Words |

---

## 2. Core Add-On Function

Sign-In With Slack lets workspace teams authenticate into WorkDo Dash SaaS directly with their Slack accounts, removing redundant passwords for organizations that coordinate daily work in Slack. Super Administrators configure the Slack Client ID, Client Secret, custom logo upload, and enable toggle inside Super Admin Settings. Because Slack already serves as the operational communication hub for modern companies (and connects with Dash SaaS's Slack notification ecosystem), Slack SSO accelerates team adoption and simplifies day-to-day ERP access.

### Primary Roles & Actors
- **Super Administrator**
- **Slack Workspace Employees & Team Members**
- **HR & Operations Coordinators**
- **IT / Collaboration Administrator**

### Key Functional Capabilities
- Super Admin Sign-In With Slack Settings form capturing Slack Client ID, Slack Client Secret, custom uploaded button image, and master enable/disable toggle
- One-click Sign-In With Slack authentication button displayed on Dash SaaS login/storefront screens
- Password-free single sign-on leveraging users' active Slack workspace identities
- Streamlined team onboarding aligned with companies already utilizing the Dash SaaS Slack integration
- Centralized Super Admin toggle governance enabling rapid rollout or suspension

### Cross-Module Ecosystem Touchpoints
`Account` · `Super Admin` · `Slack`

---

## 3. High-Level Add-On Flow

Setup starts at api.slack.com/apps, where the Super Admin creates a Slack App, registers the Dash SaaS redirect URL under OAuth & Permissions, configures Sign in with Slack scopes, and copies the Client ID and Client Secret from Basic Information. In Dash SaaS Super Admin > Settings > Sign-In With Slack Settings, the admin enables the toggle, enters Slack Client ID and Client Secret, uploads the Slack button logo, and clicks Save Changes. End users then click Sign-In With Slack on Dash SaaS authentication screens, approve access in their Slack workspace, and land authenticated inside Dash SaaS.

```mermaid
flowchart TD
  A["Create Slack App & Register Redirect URL at api.slack.com/apps"] --> B["Super Admin Opens Sign-In With Slack Settings"]
  B --> C["Enable Toggle, Enter Slack Client ID, Secret & Upload Logo"]
  C --> D["Save Changes to Render Slack Button on Authentication Screens"]
  D --> E["Team Member Clicks Sign-In With Slack"]
  E --> F["Authenticate in Slack Workspace & Approve Identity Scopes"]
  F --> G["Exchange OAuth Code for Slack OpenID Profile & Email"]
  G --> H["Bind Local Account & Initialize Authenticated Dash SaaS Session"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Slack OAuth Settings Save | Super Admin enters Slack Client ID and Client Secret, uploads logo, turns toggle ON, and clicks Save Changes | Stores Slack App OAuth credentials and activates the Slack authentication driver | Confirms settings saved and injects the Sign-In With Slack button into login forms |
| Slack Authorization Redirect | User clicks the Sign-In With Slack button | Redirects browser to Slack's OpenID Connect authorization endpoint (slack.com/openid/connect/authorize) with Client ID, state, and nonce | Prompts the user to select their Slack workspace and confirm sign-in |
| Token Exchange & Session Binding | Slack redirects back to the Dash SaaS callback URL with authorization code | Exchanges code at Slack token endpoint using Client Secret and extracts verified user email, name, and Slack team_id | Authenticates the matching Dash SaaS user (or registers a new account) and opens the workspace dashboard |
| Provider Disablement | Super Admin switches Sign-In With Slack OFF and saves | Deactivates Slack authentication endpoints and button rendering flag | Removes the Slack login button from end-user authentication screens |


---

## 5. Changelog & Version History

- **Published:** 26 July 2024 | **Last Updated:** 11 February 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v4.5` | August 7th 2024 | Added | Add-on : Sign-In With Slack Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Enforce Allowed Slack Workspace team_id Pinning**
   Add a mandatory 'Allowed Slack Workspace ID (team_id)' restriction per company so only members of the organization's official Slack workspace can authenticate—blocking external users from logging in via arbitrary personal Slack workspaces.

2. **[Architecture & API] Migrate Strictly to Slack OpenID Connect (openid.connect.token) Away from Deprecated identity.* Scopes**
   Verify the backend uses Slack's current OpenID Connect Sign in with Slack API (openid, profile, email scopes + openid.connect.userInfo) rather than Slack's retired legacy identity.basic / identity.email OAuth scopes which are blocked for new Slack apps.

3. **[Master HRMS Integration] Link Slack User IDs Automatically to Master HRMS Leave, Attendance & Notification Bots**
   Persist the authenticated Slack user_id (sub) and team_id on the employee's Master HRMS profile during login so HR leave approvals, payslip alerts, and daily check-in slash commands (/checkin, /leave) work immediately with zero manual Slack-ID mapping.

4. **[UX & UI] Expose Copyable Redirect URL & Handle Multi-Workspace Slack Enterprise Grid**
   Surface a copyable Redirect URL and Slack App manifest template inside Settings so admins can provision a compliant Slack App in 30 seconds, and pass the team parameter automatically on multi-workspace Enterprise Grid tenants.
