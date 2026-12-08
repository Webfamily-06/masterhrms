# Sign-In With LinkedIn — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Sign-In With LinkedIn |
| **Full Marketplace Title** | Sign-In With LinkedIn – Dash SaaS Add-On |
| **SEO Positioning Headline** | LinkedIn Social Login Integration for B2B Registration |
| **Slug / Product ID** | `sign-in-with-linkedin-dash-saas-add-on` (WP ID: `15991`) |
| **Primary Category** | Security (`security`) |
| **All Categories** | Security |
| **Catalog Popularity Rank** | #208 of 328 |
| **Price** | $29 |
| **Sales & Rating** | 14 sales · 4.5/5 (3 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 22 July 2024 |
| **Last Updated** | 11 February 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/sign-in-with-linkedin-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/sign-in-with-linkedin-add-on-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=SignInWithLinkedIn |
| **Captured Media Assets** | 5 Product Images · 3 Documentation Screenshots |
| **Documentation Depth** | 3 Sections · 301 Words |

---

## 2. Core Add-On Function

Sign-In With LinkedIn brings professional B2B identity authentication to WorkDo Dash SaaS so business users, partners, and job applicants can register and log in using their existing LinkedIn credentials. Super Administrators configure LinkedIn Client ID, Client Secret, custom button branding, and an activation toggle inside Super Admin Settings. For B2B SaaS workspaces and recruitment-focused Master HRMS deployments, LinkedIn authentication substantially accelerates verified professional onboarding while reducing password abandonment.

### Primary Roles & Actors
- **Super Administrator (LinkedIn App Configuration)**
- **B2B Business Users & Partners**
- **Job Candidates & External Applicants (Recruitment Fit)**
- **HR Recruitment Operations Lead**

### Key Functional Capabilities
- Super Admin Sign-In With LinkedIn Settings panel storing LinkedIn Client ID, Client Secret, custom uploaded button logo, and global enable/disable toggle
- Passwordless single sign-on via LinkedIn OAuth delegating identity verification to LinkedIn's professional network
- One-click LinkedIn login button surfaced on user registration and sign-in screens
- Streamlined B2B user account creation and matching using LinkedIn profile identity
- Centralized Super Admin governance to activate or suppress LinkedIn authentication across the workspace

### Cross-Module Ecosystem Touchpoints
`Account` · `Super Admin`

---

## 3. High-Level Add-On Flow

Setup begins in the LinkedIn Developer Portal, where the Super Admin creates an application, enables Sign In with LinkedIn, configures the Dash SaaS callback URL, and retrieves the LinkedIn Client ID and Client Secret. In Dash SaaS Super Admin > Settings > Sign-In With LinkedIn Settings, the admin flips the enable toggle, enters LinkedIn Client ID and Client Secret, uploads the LinkedIn button image, and clicks Save Changes. End users visiting login or B2B signup pages click the LinkedIn button, authenticate with LinkedIn, authorize profile/email sharing, and return to Dash SaaS logged directly into their workspace or storefront session.

```mermaid
flowchart TD
  A["Create App & Enable Sign In with LinkedIn in LinkedIn Developer Portal"] --> B["Super Admin Opens Sign-In With LinkedIn Settings"]
  B --> C["Enable Toggle, Enter Client ID, Client Secret & Upload Logo"]
  C --> D["Save Changes to Display LinkedIn Button on Login/Register Pages"]
  D --> E["B2B User or Applicant Clicks Sign-In With LinkedIn"]
  E --> F["User Approves LinkedIn Consent Dialog"]
  F --> G["Exchange OAuth Code for LinkedIn Profile & Email Claims"]
  G --> H["Match or Create User Record & Start Dash SaaS Session"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| LinkedIn Credential Configuration | Super Admin enters LinkedIn Client ID and Client Secret, uploads logo, enables toggle, and clicks Save Changes | Persists LinkedIn OAuth credentials and activates LinkedIn login driver across authentication routes | Confirms settings saved and renders the LinkedIn Sign-In button on login and registration views |
| LinkedIn OAuth Handshake | User clicks Sign-In With LinkedIn on the authentication page | Generates LinkedIn OAuth authorization URL with Client ID, redirect URI, and identity scopes | Redirects user to LinkedIn's sign-in and permission authorization page |
| Profile Retrieval & Session Creation | LinkedIn redirects to Dash SaaS callback URL with authorization code | Exchanges code using Client Secret for access/ID token and retrieves the member's verified email and full name | Links or creates the Dash SaaS account and signs the user directly into their dashboard |
| Provider Disablement | Super Admin turns off the Sign-In With LinkedIn toggle and saves | Disables LinkedIn authentication routes and clears UI display flag | Immediately hides the LinkedIn sign-in button across public login pages |


---

## 5. Changelog & Version History

- **Published:** 22 July 2024 | **Last Updated:** 11 February 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v4.5` | August 7th 2024 | Added | Add-on : Sign-In With LinkedIn Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Migrate Strictly to LinkedIn OpenID Connect (openid, profile, email) Standard**
   Verify the backend uses LinkedIn's current 'Sign In with LinkedIn using OpenID Connect' product (/v2/userinfo with openid, profile, email scopes and JWKS ID-token verification) rather than LinkedIn's deprecated legacy v2 r_liteprofile and r_emailaddress scopes which fail on newly created LinkedIn apps.

2. **[Master HRMS Integration] 1-Click Candidate Portal Login & ATS Profile Auto-Population**
   Integrate Sign-In With LinkedIn directly into Master HRMS Careers & Candidate Self-Service Portals so job applicants authenticate in one click, auto-fill their name, verified email, and profile photo, and track interview stages without remembering another portal password.

3. **[UX & UI] Embed Copyable Callback URL & LinkedIn Developer Portal Setup Checklist**
   Unlike the Facebook/Microsoft/Bitbucket docs, the LinkedIn documentation lacks step-by-step developer portal credential instructions—add an inline setup guide plus a read-only copyable Authorized Redirect URL inside Settings.

4. **[Security & Compliance] Prevent Silent Account Takeover on Unverified Email Collisions**
   Verify LinkedIn's email_verified=true claim before auto-linking a LinkedIn sign-in to an existing local ERP user account, and prompt existing users to confirm their password once when binding a LinkedIn identity for the first time.
