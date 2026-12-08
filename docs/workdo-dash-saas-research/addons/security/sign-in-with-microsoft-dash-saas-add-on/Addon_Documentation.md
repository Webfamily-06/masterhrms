# Sign-In With Microsoft — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/sign-in-with-microsoft-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Sign in with Microsoft – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Microsoft sign-in integration in Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/sign-in-with-microsoft-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=SignInWithMicrosoft |
| **Documented Sections** | 6 |
| **Documentation Word Count** | 412 words |
| **Embedded Workflow Screenshots** | 3 images |
| **Cross-Module References** | Account, Super Admin |
| **Detected UI Actions** | Generate, Search |

---

## 2. End-to-End Functional Flow Explanation

Setup begins in the Azure Portal under Microsoft Entra ID > App registrations: the administrator clicks New registration, pastes the Callback URL copied from Dash SaaS settings, copies the Application (client) ID and Directory (tenant) ID from Overview, and creates a New client secret under Certificates & secrets. In Dash SaaS Super Admin > Settings > Sign-In With Microsoft Settings, the Super Admin enables the toggle, enters Microsoft Client ID, Client Secret, and Tenant ID, uploads the Microsoft logo image, and clicks Save Changes. Once active, a Microsoft login button appears on both Register and Login pages; employees authenticate against their corporate Entra ID tenant and are redirected straight into Dash SaaS.

### Workflow Architecture Diagram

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

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Entra ID Tenant-Scoped Configuration | Super Admin enters Client ID, Client Secret, and Tenant ID, uploads logo, toggles enabled, and clicks Save Changes | Stores tenant-pinned Microsoft Entra ID OIDC/OAuth endpoints (login.microsoftonline.com/{tenant_id}) and enables provider flags | Confirms saved configuration and activates the Microsoft sign-in button on Register and Login pages |
| Tenant-Pinned OAuth Redirect | User clicks the Microsoft login button on Login or Register screen | Redirects to the configured Entra ID Tenant ID authority URL with state/nonce parameters and openid/profile/email scopes | Presents the organization's branded Microsoft Entra ID sign-in and MFA flow |
| Token Exchange & Identity Resolution | Microsoft Entra ID returns authorization code to Dash SaaS Callback URL | Validates token issuer against Tenant ID, exchanges code with Client Secret, and resolves corporate UPN/email claims | Logs the employee directly into Dash SaaS or provisions a workspace account on registration |
| Provider Toggle Deactivation | Super Admin disables Sign-In With Microsoft and saves | Clears active Entra ID provider toggle and blocks OAuth initiation route | Removes the Microsoft button from both Login and Register pages immediately |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Sign in with Microsoft Add-On provides a seamless and secure authentication method, allowing users to log in using their Microsoft credentials. This integration simplifies the login process, eliminating the need for additional passwords, and utilizes Microsoft’s robust security features to protect user information. By incorporating this Add-On, businesses can streamline access for their users, particularly those who are active on Microsoft, thereby improving user engagement and retention. This documentation offers a comprehensive guide for implementing and customizing the Sign-in with Microsoft Add-On, ensuring a smooth and efficient integration tailored to your specific requirements.

### How To Install the Add-On?

To Set Up the Sign-In with Microsoft Add-On, you can follow this link: Setup Add-On.

### How To Use The Sign-In With Microsoft Add-On?

After the super admin enables the Add-On, the end users can easily access and use the Add-On.

- After the purchase process, log in to your super admin account and navigate to the settings page in the sidebar.
- In the settings, find and click on the Sign-In With Microsoft Settings.
- Enter the Microsoft client ID, client secret, and tenant ID and Upload the necessary image, and then click on the save changes button.
- Once these credentials are entered, the end users will be able to sign in to your store using their Microsoft accounts.
- The image that you upload on the super admin side will be visible on the login and register page in the Sign-In With Microsoft button.
- To generate the credentials, you can follow these steps:

- **UI Screenshot:** `sign-in-with-microsoft-dash1.webp` — Sign-in with microsoft ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sign-in-with-microsoft-dash/sign-in-with-microsoft-dash1.webp))

#### Steps to Generate Credentials:


##### 1. Register your application in Microsoft Entra ID:

- Sign in to the Azure portal.
- Search for and select “Microsoft Entra ID”.
- In the Manage section, choose “App registrations”.
- Click “New registration”.
- Provide a name for your application.
- Choose the appropriate account type.
- Select the redirect URI type (e.g., Web, Native app).
- Click “Register”.
- Enter the redirect URI for your application.

##### 2. Get Application ID and Client Secret:

- After registration, you’ll find your Application (client) ID in the “Overview” section of your app registration.
- To generate a client secret:

- To know more about this integration, you can follow this link: https://learn.microsoft.com/en-us/entra/identity-platform/quickstart-register-app
- You need to copy the callback URL from settings and paste it while setting up the credentials.
- Once you add the credentials and activate the Sign-in with Microsoft Add-On, a Microsoft login button will appear on your register and login pages. By clicking it, the end users can easily log in to your store using their Microsoft credentials.

- **UI Screenshot:** `sign-in-with-microsoft-dash2.webp` — Sign-in with microsoft ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sign-in-with-microsoft-dash/sign-in-with-microsoft-dash2.webp))

- **UI Screenshot:** `sign-in-with-microsoft-dash3.webp` — Sign-in with microsoft ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sign-in-with-microsoft-dash/sign-in-with-microsoft-dash3.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (3 screenshots)

> [!TIP]
> **Visual UX Review:** Supported by 5 product screenshots and 3 documentation screenshots (introduced in v5.8), the settings panel notably adds the Tenant ID input and copyable Callback URL alongside Client ID, Client Secret, logo upload, and enable switch, while end-user Login and Register cards render the Microsoft SSO button.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | How To Use The Sign-In With Microsoft Add-On? | `sign-in-with-microsoft-dash1.webp` | Sign-in with microsoft | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sign-in-with-microsoft-dash/sign-in-with-microsoft-dash1.webp) |
| 2 | 2. Get Application ID and Client Secret: | `sign-in-with-microsoft-dash2.webp` | Sign-in with microsoft | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sign-in-with-microsoft-dash/sign-in-with-microsoft-dash2.webp) |
| 3 | 2. Get Application ID and Client Secret: | `sign-in-with-microsoft-dash3.webp` | Sign-in with microsoft | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sign-in-with-microsoft-dash/sign-in-with-microsoft-dash3.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 21 January 2025 | **Last Update:** 11 February 2026
- **Tracked Releases in Master Changelog:** 1
- **v5.8** (January 28th 2025) [Added]: Add-on : Sign-In With Microsoft Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Master HRMS Integration] SCIM 2.0 Automated Provisioning & Entra Security Group-to-HRMS Role Mapping

Extend Entra ID authentication into full enterprise lifecycle management via SCIM 2.0 webhooks and Entra Group Claims—automatically provisioning new Master HRMS hires, assigning HR/Manager/Employee RBAC roles from Entra Security Groups, and instantly terminating ERP sessions when an employee is disabled in Entra ID.

### 6.2 [Security & Compliance] Per-Tenant Multi-Company Entra SSO, SAML 2.0 & Local Password Disablement

Promote Entra ID configuration from Super Admin-only to per-Company (per-tenant) settings in Master HRMS, supporting domain-based Home Realm Discovery (entering user@corp.com auto-routes to Corp's Entra Tenant ID) and optional 'Enforce SSO Only' mode disabling local password login.

### 6.3 [Architecture & API] Validate OIDC ID Token Signature (JWKS), tid Claim & UPN vs Mail Fallback

Cryptographically verify Entra ID token signatures via tenant JWKS keys, strictly assert the tid claim matches the configured Tenant ID, and handle Entra accounts where the mail attribute is empty by falling back safely to verified userPrincipalName.

### 6.4 [UX & UI] Live Entra Connectivity Tester & Secret Expiration Countdown Banner

Add a 'Test Entra Configuration' validator verifying OIDC discovery metadata (/.well-known/openid-configuration) for the entered Tenant ID and track Client Secret expiry dates with 30/7-day admin reminders.
