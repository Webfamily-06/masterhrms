# Sign-In With Microsoft — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/sign-in-with-microsoft-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** Sign-In With Microsoft – Dash SaaS Add-On
- **Headline (H1):** Enterprise Microsoft Authentication Made Simple
- **Category:** Security | **Price:** $29 | **Sales:** 14 | **Rating:** 5/5 (3 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=SignInWithMicrosoft
- **Add-On Documentation Link:** https://workdo.io/documents/sign-in-with-microsoft-detailed-documentation/

### Product Summary
The "Sign In with Microsoft" Add-On enables users to log in using their Microsoft accounts, offering a quick and secure authentication method. Administrators can configure Microsoft credentials and choose whether to display the Microsoft login button. This Add-On helps reduce password fatigue, speeds up user onboarding, and is especially useful for organizations already using Microsoft services.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 Microsoft Login Settings for Super Admin

Super Admins can configure Microsoft login integration with ease. In the Microsoft Login settings section, enter the Microsoft Client ID, Client Secret, Tenant ID and upload a logo. Additionally, a toggle option is available to enable or disable on the super admin side. The Microsoft login button on the login and register pages gives you full control over its visibility and user access.

**Section Visuals:** `sign-in-with-microsoft-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/sign-in-with-microsoft-dash/sign-in-with-microsoft-dash2.webp))

### 2.2 Microsoft Integration

Microsoft Integration enables users to log in with their Microsoft accounts after configuring the Client ID, Secret, and Tenant ID in Super Admin settings. It supports secure single sign-on (SSO), offering a seamless, password-free login experience. This simplifies access and enhances security. Organizations also benefit from consistent identity management across Microsoft-connected tools.

**Section Visuals:** `sign-in-with-microsoft-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/sign-in-with-microsoft-dash/sign-in-with-microsoft-dash3.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
Supported by 5 product screenshots and 3 documentation screenshots (introduced in v5.8), the settings panel notably adds the Tenant ID input and copyable Callback URL alongside Client ID, Client Secret, logo upload, and enable switch, while end-user Login and Register cards render the Microsoft SSO button.

### Complete Product Image & Screenshot Inventory (5 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `sign-in-with-microsoft-dash-banner.webp` | Sign-In With Microsoft | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/sign-in-with-microsoft-dash/sign-in-with-microsoft-dash-banner.webp) |
| 2 | `feature` | `sign-in-with-microsoft-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/sign-in-with-microsoft-dash/sign-in-with-microsoft-dash1.webp) |
| 3 | `feature` | `sign-in-with-microsoft-dash2.webp` | Microsoft Login Settings for Super Admin | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/sign-in-with-microsoft-dash/sign-in-with-microsoft-dash2.webp) |
| 4 | `feature` | `sign-in-with-microsoft-dash3.webp` | Microsoft Integration | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/sign-in-with-microsoft-dash/sign-in-with-microsoft-dash3.webp) |
| 5 | `screenshot` | `sign-in-with-microsoft-dash4.webp` | Sign-In With Microsoft | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/sign-in-with-microsoft-dash/sign-in-with-microsoft-dash4.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| Entra ID Tenant-Scoped Configuration | Super Admin enters Client ID, Client Secret, and Tenant ID, uploads logo, toggles enabled, and clicks Save Changes | Stores tenant-pinned Microsoft Entra ID OIDC/OAuth endpoints (login.microsoftonline.com/{tenant_id}) and enables provider flags | Confirms saved configuration and activates the Microsoft sign-in button on Register and Login pages |
| Tenant-Pinned OAuth Redirect | User clicks the Microsoft login button on Login or Register screen | Redirects to the configured Entra ID Tenant ID authority URL with state/nonce parameters and openid/profile/email scopes | Presents the organization's branded Microsoft Entra ID sign-in and MFA flow |
| Token Exchange & Identity Resolution | Microsoft Entra ID returns authorization code to Dash SaaS Callback URL | Validates token issuer against Tenant ID, exchanges code with Client Secret, and resolves corporate UPN/email claims | Logs the employee directly into Dash SaaS or provisions a workspace account on registration |
| Provider Toggle Deactivation | Super Admin disables Sign-In With Microsoft and saves | Clears active Entra ID provider toggle and blocks OAuth initiation route | Removes the Microsoft button from both Login and Register pages immediately |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (6 extracted of 3)
- **Dalal Hamdan** (2025-08-06) : Flexibility makes this addon universal
- **Dalal Hamdan** (2025-08-06) : Flexibility makes this addon universal
- **Katja Müller** (2025-07-24) : Documentation for all modules
- **Katja Müller** (2025-07-24) : Documentation for all modules
- **Mahmoud Abdelrahman** (2025-05-13) : Customization is effortless
- **Mahmoud Abdelrahman** (2025-05-13) : Customization is effortless


---

## 6. Related Add-Ons Featured on Page

- **Google Meet** (`google-meet-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/google-meet-dash-saas-add-on/)
- **Sign-In With Bitbucket** (`sign-in-with-bitbucket-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/sign-in-with-bitbucket-dash-saas-add-on/)
- **Yoco** (`yoco-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/yoco-dash-saas-add-on/)
- **OneDrive** (`onedrive-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/onedrive-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. SCIM 2.0 Automated Provisioning & Entra Security Group-to-HRMS Role Mapping (`Master HRMS Integration`)
Extend Entra ID authentication into full enterprise lifecycle management via SCIM 2.0 webhooks and Entra Group Claims—automatically provisioning new Master HRMS hires, assigning HR/Manager/Employee RBAC roles from Entra Security Groups, and instantly terminating ERP sessions when an employee is disabled in Entra ID.

### 2. Per-Tenant Multi-Company Entra SSO, SAML 2.0 & Local Password Disablement (`Security & Compliance`)
Promote Entra ID configuration from Super Admin-only to per-Company (per-tenant) settings in Master HRMS, supporting domain-based Home Realm Discovery (entering user@corp.com auto-routes to Corp's Entra Tenant ID) and optional 'Enforce SSO Only' mode disabling local password login.

### 3. Validate OIDC ID Token Signature (JWKS), tid Claim & UPN vs Mail Fallback (`Architecture & API`)
Cryptographically verify Entra ID token signatures via tenant JWKS keys, strictly assert the tid claim matches the configured Tenant ID, and handle Entra accounts where the mail attribute is empty by falling back safely to verified userPrincipalName.

### 4. Live Entra Connectivity Tester & Secret Expiration Countdown Banner (`UX & UI`)
Add a 'Test Entra Configuration' validator verifying OIDC discovery metadata (/.well-known/openid-configuration) for the entered Tenant ID and track Client Secret expiry dates with 30/7-day admin reminders.
