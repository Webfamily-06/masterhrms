# Sign-In With Bitbucket — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Sign-In With Bitbucket |
| **Full Marketplace Title** | Sign-In With Bitbucket – Dash SaaS Add-On |
| **SEO Positioning Headline** | Bitbucket OAuth Login Integration for Engineering Teams |
| **Slug / Product ID** | `sign-in-with-bitbucket-dash-saas-add-on` (WP ID: `15839`) |
| **Primary Category** | Security (`security`) |
| **All Categories** | Security |
| **Catalog Popularity Rank** | #322 of 328 |
| **Price** | $29 |
| **Sales & Rating** | 2 sales · 4/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 19 July 2024 |
| **Last Updated** | 11 February 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/sign-in-with-bitbucket-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/sign-in-with-bitbucket-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=SignInWithBitbucket |
| **Captured Media Assets** | 5 Product Images · 3 Documentation Screenshots |
| **Documentation Depth** | 10 Sections · 425 Words |

---

## 2. Core Add-On Function

Sign-In With Bitbucket brings Atlassian Bitbucket OAuth Consumer authentication to WorkDo Dash SaaS, enabling software engineering and DevOps teams standardized on Atlassian tools to sign in without separate ERP passwords. Super Administrators create an OAuth Consumer inside Bitbucket Workspace Settings (receiving a Key as Client ID and Secret as Client Secret), bind the Dash SaaS callback URL, upload a custom button logo, and activate the toggle globally. It provides frictionless identity continuity for Atlassian-centric technical organizations.

### Primary Roles & Actors
- **Super Administrator**
- **Atlassian / Bitbucket Workspace Administrator**
- **Engineering & DevOps Team Members**
- **Technical Project Managers**

### Key Functional Capabilities
- Detailed 6-step Bitbucket Workspace OAuth Consumer setup workflow (Bitbucket login > Create Project > Workspace Settings > OAuth Consumers > Add consumer with callback URL & permissions > copy Key as Client ID and Secret as Client Secret)
- Super Admin Sign-In With Bitbucket Settings panel storing Bitbucket Client ID (Consumer Key), Client Secret (Consumer Secret), uploaded button logo, and global enable toggle
- Password-free single sign-on via Bitbucket OAuth 2.0 delegating credential verification to Atlassian accounts
- One-click Bitbucket sign-in button surfaced across Dash SaaS authentication screens
- Centralized Super Admin toggle control to activate or disable Bitbucket login without downtime

### Cross-Module Ecosystem Touchpoints
`Account` · `Project` · `Workspace` · `Super Admin`

---

## 3. High-Level Add-On Flow

Setup begins on bitbucket.org with an Atlassian account: the administrator creates or selects a project, opens Settings > Workspace Settings > OAuth Consumers, clicks Add consumer, enters details, pastes the Callback URL copied from Dash SaaS Settings, assigns the required account/email permissions, saves, and expands the newly created consumer to copy its Key (Bitbucket Client ID) and Secret (Bitbucket Client Secret). Back in Dash SaaS Super Admin > Settings > Sign-In With Bitbucket Settings, the Super Admin enables the toggle, enters the Client ID and Client Secret, uploads the Bitbucket logo image, and clicks Save Changes. Engineering staff can then click the Bitbucket button on login screens, grant OAuth access via Atlassian/Bitbucket, and sign straight into Dash SaaS.

```mermaid
flowchart TD
  A["Open Bitbucket Workspace Settings > OAuth Consumers"] --> B["Add Consumer, Paste Callback URL & Assign Permissions"]
  B --> C["Copy Consumer Key (Client ID) & Secret (Client Secret)"]
  C --> D["Super Admin Saves Client ID, Secret, Logo & Toggle in Dash SaaS"]
  D --> E["Expose Bitbucket Button on Dash SaaS Login Pages"]
  E --> F["Engineer Clicks Sign-In With Bitbucket & Approves Atlassian OAuth"]
  F --> G["Exchange Code for Bitbucket Token & Fetch Primary Verified Email"]
  G --> H["Match or Provision User & Start Authenticated ERP Session"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Bitbucket OAuth Consumer Configuration | Super Admin enters Bitbucket Consumer Key (Client ID) and Secret, uploads logo, activates toggle, and clicks Save Changes | Persists Bitbucket OAuth Consumer credentials and enables the Bitbucket authentication route | Confirms saved configuration and renders the Bitbucket Sign-In option on authentication pages |
| Bitbucket OAuth Redirect | Engineer clicks Sign-In With Bitbucket on the login screen | Redirects browser to bitbucket.org/site/oauth2/authorize with Consumer Key, state parameter, and callback URL | Displays Atlassian/Bitbucket login and consumer permission consent dialog |
| Callback Exchange & User Resolution | Bitbucket redirects back to the configured Callback URL with authorization code | Exchanges code at bitbucket.org/site/oauth2/access_token using Consumer Key/Secret and queries Bitbucket 2.0 user and email endpoints | Resolves the user's Bitbucket identity to a Dash SaaS account and establishes an authenticated workspace session |
| Provider Deactivation | Super Admin toggles Sign-In With Bitbucket off and clicks Save Changes | Deactivates Bitbucket OAuth handler and hides login button flag | Removes the Bitbucket button from public authentication forms immediately |


---

## 5. Changelog & Version History

- **Published:** 19 July 2024 | **Last Updated:** 11 February 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v4.4` | July 19th 2024 | Added | Add-on : Sign-In With Bitbucket Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Fetch Verified Primary Email via /2.0/user/emails & Support Atlassian OAuth 2.0 (3LO)**
   Ensure the callback handler explicitly queries Bitbucket's GET /2.0/user/emails endpoint (filtering is_primary=true and is_confirmed=true) since GET /2.0/user does not return email addresses, and plan a migration path to unified Atlassian OAuth 2.0 (3LO) supporting Jira/Confluence/Bitbucket Cloud simultaneously.

2. **[Security & Compliance] Enforce Bitbucket Workspace Membership Verification & Immutable account_id Linking**
   Restrict sign-in strictly to members of the company's specific Bitbucket Workspace UUID (preventing any external Atlassian user from authenticating via a public consumer) and store Atlassian's immutable account_id rather than mutable nicknames.

3. **[Master HRMS Integration] Atlassian Engineering Onboarding/Offboarding Sync for Master HRMS IT Checklists**
   Bind authenticated Bitbucket account_ids directly to Master HRMS Employee profiles so engineering hires and departures automatically reconcile Bitbucket Workspace seats and repository access in IT Clearance workflows.

4. **[UX & UI] Explicit Minimum-Scope Checklist in Settings UI**
   Instead of telling admins vaguely to 'Assign the necessary permissions based on your use case' in Bitbucket OAuth Consumers, list the exact minimal checkboxes required (Account: Read, Account: Email) directly inside the Dash SaaS Settings panel to prevent over-privileged repository write scopes.
