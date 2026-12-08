# Sign-In With Outlook — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/sign-in-with-outlook-add-on-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Sign in with Outlook – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Outlook sign-in integration in Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/sign-in-with-outlook-add-on-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=SignInWithOutlook |
| **Documented Sections** | 6 |
| **Documentation Word Count** | 464 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Super Admin |
| **Detected UI Actions** | Generate, Search |

---

## 2. End-to-End Functional Flow Explanation

Setup starts in the Azure Portal under Microsoft Entra ID > App registrations: the Super Admin clicks New registration, retrieves the Application (client) ID from Overview, navigates to Certificates & secrets > New client secret to obtain the secret value, and registers the Dash SaaS callback URI. Back in Dash SaaS Super Admin > Settings > Sign-In With Outlook Settings, the admin toggles the integration on, enters Outlook Client ID and Client Secret, uploads the Outlook logo image, and clicks Save Changes. End users then click the Outlook login button on Dash SaaS authentication screens, sign in via Microsoft/Outlook OAuth, and return authenticated directly into the platform.

### Workflow Architecture Diagram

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

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Entra ID Credential Persistence | Super Admin enters Outlook Client ID and Client Secret, uploads logo, toggles enabled, and clicks Save Changes | Stores Microsoft Entra OAuth client configuration and activates Outlook social authentication provider | Confirms settings updated and displays the Outlook login option on end-user login/registration forms |
| Microsoft OAuth Authorization Redirect | User clicks the Outlook Sign-In button on the login screen | Builds Microsoft OAuth authorization URL requesting user identity and email scopes against the configured client ID | Redirects the user to Microsoft's Outlook sign-in page for passwordless or MFA-protected authentication |
| Callback Validation & Account Login | Microsoft returns the authorization code to the Dash SaaS callback endpoint | Exchanges code with Client Secret for Microsoft access/ID token and extracts the user's Outlook email address and display name | Authenticates the matching Dash SaaS user (or registers a new account) and redirects into the application dashboard |
| Provider Toggle Disablement | Super Admin disables the Sign-In With Outlook toggle and saves | Deactivates Outlook OAuth login endpoints and hides the login button | Removes the Outlook sign-in button from public authentication pages immediately |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Sign in with Outlook Add-On offers a convenient and secure authentication method, allowing users to log in using their Outlook credentials. This integration streamlines the sign-in process, removing the need for separate passwords, and leverages Microsoft’s trusted security infrastructure to safeguard user data. By adding this Add-On, businesses can enhance accessibility for users who primarily use Outlook, thereby improving user experience and retention. This documentation provides a detailed guide for implementing and customizing the Sign-In with Outlook Add-On, ensuring a smooth and effective integration that suits your specific needs.

### How To Install the Add-On?

To Set Up the Sign-In with Outlook Add-On, you can follow this link: Setup Add-On.

### How To Use The Sign-In With Outlook Add-On?

After the super admin enables the Add-On, the end users can easily access and use the Add-On.

- After the purchase process, log in to your super admin account and navigate to the settings page in the sidebar.
- In the settings, find and click on the Sign-In With Outlook Settings.
- Enter the Outlook Client ID and client secret and then click on the save changes button.
- Once these credentials are entered, the end users will be able to sign in to your store using their Microsoft accounts.
- The image that you upload on the super admin side will be visible on the login and register page in the Sign-In With Outlook button.

- **UI Screenshot:** `sign-in-with-outlook-dash1.webp` — sign-in with outlook ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sign-in-with-outlook-dash/sign-in-with-outlook-dash1.webp))

- To generate the credentials, you can follow these steps:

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
- You need to copy the callback URL from settings and paste it while setting up the credentials.

##### 2. Get Application ID and Client Secret:

- After registration, you’ll find your Application (client) ID in the “Overview” section of your app registration.
- To generate a client secret:
- Go to “Certificates & secrets” in the Manage section of your app registration.
- Click “New client secret”.
- Provide a description and choose an expiration date.
- Copy the generated client secret value and store it securely (it will only be visible once).
- For the Outlook Client ID, use the Application (client) ID obtained from Microsoft, and for the Outlook Client Secret, use the client secret value generated during the setup process.

- To know more about this integration, you can follow this link: https://learn.microsoft.com/en-us/azure/healthcare-apis/register-application
- Once you add the credentials and activate the Sign-in with Outlook Add-On, an Outlook login button will appear on your register and login pages. By clicking it, the end users can easily log in to your store using their Outlook credentials.

- **UI Screenshot:** `sign-in-with-outlook-dash2.webp` — sign-in with outlook ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sign-in-with-outlook-dash/sign-in-with-outlook-dash2.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** Documented across 5 product screenshots and 2 documentation screenshots (added in v4.5), the settings UI mirrors Dash SaaS's social-login pattern (enable toggle, Outlook Client ID, Outlook Client Secret, logo upload, Save Changes), while documentation walks visually through Azure Portal > Microsoft Entra ID > App registrations and Certificates & secrets.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | How To Use The Sign-In With Outlook Add-On? | `sign-in-with-outlook-dash1.webp` | sign-in with outlook | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sign-in-with-outlook-dash/sign-in-with-outlook-dash1.webp) |
| 2 | 2. Get Application ID and Client Secret: | `sign-in-with-outlook-dash2.webp` | sign-in with outlook | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sign-in-with-outlook-dash/sign-in-with-outlook-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 26 July 2024 | **Last Update:** 11 February 2026
- **Tracked Releases in Master Changelog:** 1
- **v4.5** (August 7th 2024) [Added]: Add-on : Sign-In With Outlook Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Consolidate Redundant Outlook & Microsoft Sign-In Add-Ons with Explicit Authority Selector

Eliminate the architectural duplication between Sign-In With Outlook (no Tenant ID field) and Sign-In With Microsoft (has Tenant ID field) inside Master HRMS by merging them into a single unified Microsoft Entra Identity Provider offering an explicit Account Type selector (Personal Outlook.com / consumers, Multi-Tenant / organizations, or Single-Tenant / {tenant_id}).

### 6.2 [Security & Compliance] Client Secret Expiry Alerts & Unverified Consumer Account Guardrails

Because this module omits a Tenant ID and permits consumer Outlook.com accounts, prevent account-takeover via email collision by strictly requiring verified email ownership and enforcing explicit allowlisted corporate domains for HR employee logins, plus surfacing Entra client-secret expiration warnings.

### 6.3 [Master HRMS Integration] Seamless SSO Token Reuse with Outlook Mail & Outlook Calendar Modules

Allow incremental consent so employees who authenticate via Sign-In With Outlook can optionally grant Calendar/Mail scopes once, eliminating redundant second OAuth logins when accessing Outlook Mail or Zoom-to-Outlook Calendar sync.

### 6.4 [UX & UI] Inline Copyable Redirect URI & Account Linking in User Profile

Display the exact Redirect URI with a one-click Copy button directly inside Sign-In With Outlook Settings (preventing AADSTS50011 redirect mismatch errors) and allow existing password-based employees to link/unlink their Outlook identity inside Profile Settings.
