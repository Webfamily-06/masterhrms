# Sign-In with GitHub — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Sign-In with GitHub |
| **Full Marketplace Title** | Sign-In with GitHub – Dash SaaS Add-On |
| **SEO Positioning Headline** | GitHub OAuth Login Integration for Developer Accounts |
| **Slug / Product ID** | `sign-in-with-github-dash-saas-add-on` (WP ID: `15833`) |
| **Primary Category** | Security (`security`) |
| **All Categories** | Security |
| **Catalog Popularity Rank** | #297 of 328 |
| **Price** | $29 |
| **Sales & Rating** | 4 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 19 July 2024 |
| **Last Updated** | 11 February 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/sign-in-with-github-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/sign-in-with-github-add-on-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=SignInWithGithub |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 3 Sections · 303 Words |

---

## 2. Core Add-On Function

Sign-In with GitHub enables software engineers, DevOps personnel, and technical teams to authenticate into WorkDo Dash SaaS using their GitHub accounts via OAuth 2.0. Super Administrators configure GitHub Client ID, Client Secret, custom button branding, and a global activation toggle inside Super Admin Settings. By aligning ERP and HRMS workspace login with the daily developer identity already used for source control, it accelerates technical onboarding and cuts down password fatigue across engineering organizations.

### Primary Roles & Actors
- **Super Administrator**
- **Software Developers & Engineering Staff**
- **Technical Contractors & DevOps Teams**
- **Engineering / IT Security Lead**

### Key Functional Capabilities
- Super Admin Sign-In With GitHub Settings panel managing GitHub Client ID, Client Secret, custom button logo upload, and enable/disable toggle
- GitHub OAuth 2.0 single sign-on delegating authentication and GitHub 2FA enforcement directly to GitHub
- One-click GitHub login button rendered on Dash SaaS authentication screens
- Automated developer account matching and session initialization without secondary ERP passwords
- Instant Super Admin activation/deactivation control across the SaaS instance

### Cross-Module Ecosystem Touchpoints
`Account` · `Super Admin`

---

## 3. High-Level Add-On Flow

Setup begins on GitHub under Settings > Developer settings > OAuth Apps, where the Super Admin registers a new OAuth App with the Dash SaaS callback URL and copies the generated Client ID and Client Secret. Inside Dash SaaS Super Admin > Settings > Sign-In With GitHub Settings, the admin flips the enable toggle, inputs the GitHub Client ID and Client Secret, uploads the GitHub logo image, and clicks Save Changes. Developers and technical users then click the GitHub login button on Dash SaaS login pages, authenticate through GitHub OAuth (inheriting GitHub's mandatory 2FA protection), and land directly inside their workspace.

```mermaid
flowchart TD
  A["Register OAuth App in GitHub Developer Settings"] --> B["Super Admin Opens Sign-In With GitHub Settings"]
  B --> C["Enable Toggle, Enter GitHub Client ID, Secret & Upload Logo"]
  C --> D["Save Changes to Show GitHub Button on Login Pages"]
  D --> E["Developer Clicks Sign-In with GitHub"]
  E --> F["Authenticate on GitHub & Approve OAuth Consent"]
  F --> G["Exchange Code for GitHub Access Token & Fetch User Email"]
  G --> H["Resolve Dash SaaS Account & Establish Authenticated Session"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| GitHub OAuth Configuration | Super Admin enters GitHub Client ID and Client Secret, uploads logo, toggles enabled, and clicks Save Changes | Persists GitHub OAuth app credentials and enables the GitHub login strategy | Saves configuration and reveals the GitHub Sign-In button on authentication pages |
| GitHub Authorization Redirect | Developer clicks Sign-In with GitHub on the login page | Constructs GitHub OAuth authorize URL (github.com/login/oauth/authorize) with Client ID, state token, and user:email scope | Redirects browser to GitHub authentication and authorization screen |
| Token Exchange & Developer Account Matching | GitHub returns authorization code to the Dash SaaS callback endpoint | Exchanges code with github.com/login/oauth/access_token using Client Secret and queries /user (and /user/emails) for identity claims | Links or creates the user account and grants an authenticated Dash SaaS session |
| Global Deactivation | Super Admin toggles Sign-In With GitHub off and clicks Save Changes | Disables GitHub OAuth routes and login button visibility | Removes the GitHub button from login forms immediately |


---

## 5. Changelog & Version History

- **Published:** 19 July 2024 | **Last Updated:** 11 February 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v4.4` | July 19th 2024 | Added | Add-on : Signin with github Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Query /user/emails Endpoint for Private GitHub Emails & Verified Primary Flag**
   Handle developers who enable 'Keep my email addresses private' in GitHub (where /user returns email: null) by requesting the user:email scope and querying GET /user/emails, selecting strictly the primary=true and verified=true address rather than failing login or falling back to unverified aliases.

2. **[Security & Compliance] GitHub Organization Membership Allowlist & GitHub Enterprise Server URL Support**
   Allow administrators to restrict GitHub login strictly to verified members of a specific GitHub Organization (via read:org membership verification) and support custom base URLs for self-hosted GitHub Enterprise Server deployments.

3. **[Master HRMS Integration] Auto-Sync Developer Handles into Master HRMS Technical Profiles & Offboarding Audits**
   Store the verified GitHub username and immutable GitHub user ID on the Master HRMS Employee Technical Profile so IT Offboarding checklists automatically flag active GitHub Organization memberships for revocation upon employee exit.

4. **[UX & UI] Inline Copyable Authorization Callback URL & Developer Settings Guide**
   Add a read-only copyable Authorization Callback URL field and concise GitHub OAuth App / GitHub App registration instructions directly inside the Dash SaaS settings screen (currently omitted from the add-on's documentation).
