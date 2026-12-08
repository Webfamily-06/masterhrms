# Sign-In With Microsoft — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Sign-In With Microsoft |
| **Full Marketplace Title** | Sign-In With Microsoft – Dash SaaS Add-On |
| **SEO Positioning Headline** | Enterprise Microsoft Authentication Made Simple |
| **Slug / Product ID** | `sign-in-with-microsoft-dash-saas-add-on` (WP ID: `20022`) |
| **Primary Category** | Security (`security`) |
| **All Categories** | Security |
| **Catalog Popularity Rank** | #209 of 328 |
| **Price** | $29 |
| **Sales & Rating** | 14 sales · 5/5 (3 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 21 January 2025 |
| **Last Updated** | 11 February 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/sign-in-with-microsoft-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/sign-in-with-microsoft-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=SignInWithMicrosoft |
| **Captured Media Assets** | 5 Product Images · 3 Documentation Screenshots |
| **Documentation Depth** | 6 Sections · 412 Words |

---

## 2. Core Add-On Function

Sign-In With Microsoft delivers enterprise-ready Microsoft Entra ID (formerly Azure Active Directory) single sign-on for WorkDo Dash SaaS, explicitly incorporating Tenant ID alongside Client ID, Client Secret, callback URL, and custom button branding. Released later than the Outlook variant (v5.8, January 2025), it is engineered for organizations standardized on Microsoft 365 and Azure AD that require explicit tenant-scoped identity federation across both registration and login pages. It simplifies corporate access governance while reducing password sprawl across enterprise staff.

### Primary Roles & Actors
- **Enterprise IT / Microsoft Entra ID Administrator**
- **Super Administrator**
- **Microsoft 365 Corporate Employees**
- **HR Security & Identity Governance Officer**

### Key Functional Capabilities
- Explicit Microsoft Entra ID three-part credential configuration capturing Microsoft Client ID, Client Secret, and Tenant ID plus copyable Callback URL and custom logo upload
- Built-in documentation walkthrough linking directly to Microsoft Entra ID Quickstart App Registration (Azure Portal > Microsoft Entra ID > App registrations > Certificates & secrets)
- Super Admin activation toggle automatically rendering the Microsoft login button across both Register and Login pages
- Enterprise Single Sign-On (SSO) enforcing organization-level Entra ID authentication policies (including Azure MFA and Conditional Access) before issuing Dash SaaS sessions
- Passwordless corporate onboarding streamlining employee first-day workspace access

### Cross-Module Ecosystem Touchpoints
`Account` · `Super Admin`

---

## 3. High-Level Add-On Flow

Setup begins in the Azure Portal under Microsoft Entra ID > App registrations: the administrator clicks New registration, pastes the Callback URL copied from Dash SaaS settings, copies the Application (client) ID and Directory (tenant) ID from Overview, and creates a New client secret under Certificates & secrets. In Dash SaaS Super Admin > Settings > Sign-In With Microsoft Settings, the Super Admin enables the toggle, enters Microsoft Client ID, Client Secret, and Tenant ID, uploads the Microsoft logo image, and clicks Save Changes. Once active, a Microsoft login button appears on both Register and Login pages; employees authenticate against their corporate Entra ID tenant and are redirected straight into Dash SaaS.

```mermaid
flowchart TD
  A["Register App in Microsoft Entra ID & Paste Callback URL"] --> B["Collect Application Client ID, Client Secret & Tenant ID"]
  B --> C["Super Admin Enters Client ID, Secret, Tenant ID & Logo in Settings"]
  C --> D["Enable Toggle & Save to Show Microsoft Button on Login/Register"]
  D --> E["Employee Clicks Microsoft Button & Redirects to Entra Tenant"]
  E --> F["Entra ID Evaluates Corporate Credentials, MFA & Conditional Access"]
  F --> G["Exchange Authorization Code for Entra ID OIDC Tokens"]
  G --> H["Match or Provision User & Grant Authenticated ERP Session"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Entra ID Tenant-Scoped Configuration | Super Admin enters Client ID, Client Secret, and Tenant ID, uploads logo, toggles enabled, and clicks Save Changes | Stores tenant-pinned Microsoft Entra ID OIDC/OAuth endpoints (login.microsoftonline.com/{tenant_id}) and enables provider flags | Confirms saved configuration and activates the Microsoft sign-in button on Register and Login pages |
| Tenant-Pinned OAuth Redirect | User clicks the Microsoft login button on Login or Register screen | Redirects to the configured Entra ID Tenant ID authority URL with state/nonce parameters and openid/profile/email scopes | Presents the organization's branded Microsoft Entra ID sign-in and MFA flow |
| Token Exchange & Identity Resolution | Microsoft Entra ID returns authorization code to Dash SaaS Callback URL | Validates token issuer against Tenant ID, exchanges code with Client Secret, and resolves corporate UPN/email claims | Logs the employee directly into Dash SaaS or provisions a workspace account on registration |
| Provider Toggle Deactivation | Super Admin disables Sign-In With Microsoft and saves | Clears active Entra ID provider toggle and blocks OAuth initiation route | Removes the Microsoft button from both Login and Register pages immediately |


---

## 5. Changelog & Version History

- **Published:** 21 January 2025 | **Last Updated:** 11 February 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v5.8` | January 28th 2025 | Added | Add-on : Sign-In With Microsoft Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Master HRMS Integration] SCIM 2.0 Automated Provisioning & Entra Security Group-to-HRMS Role Mapping**
   Extend Entra ID authentication into full enterprise lifecycle management via SCIM 2.0 webhooks and Entra Group Claims—automatically provisioning new Master HRMS hires, assigning HR/Manager/Employee RBAC roles from Entra Security Groups, and instantly terminating ERP sessions when an employee is disabled in Entra ID.

2. **[Security & Compliance] Per-Tenant Multi-Company Entra SSO, SAML 2.0 & Local Password Disablement**
   Promote Entra ID configuration from Super Admin-only to per-Company (per-tenant) settings in Master HRMS, supporting domain-based Home Realm Discovery (entering user@corp.com auto-routes to Corp's Entra Tenant ID) and optional 'Enforce SSO Only' mode disabling local password login.

3. **[Architecture & API] Validate OIDC ID Token Signature (JWKS), tid Claim & UPN vs Mail Fallback**
   Cryptographically verify Entra ID token signatures via tenant JWKS keys, strictly assert the tid claim matches the configured Tenant ID, and handle Entra accounts where the mail attribute is empty by falling back safely to verified userPrincipalName.

4. **[UX & UI] Live Entra Connectivity Tester & Secret Expiration Countdown Banner**
   Add a 'Test Entra Configuration' validator verifying OIDC discovery metadata (/.well-known/openid-configuration) for the entered Tenant ID and track Client Secret expiry dates with 30/7-day admin reminders.
