# Sign-In With Slack — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/sign-in-with-slack-add-on-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Sign in with Slack – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Slack sign-in integration in Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/sign-in-with-slack-add-on-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=SignInWithSlack |
| **Documented Sections** | 3 |
| **Documentation Word Count** | 302 words |
| **Embedded Workflow Screenshots** | 3 images |
| **Cross-Module References** | Account, Super Admin, Slack |
| **Detected UI Actions** | Create, View, Edit, Delete |

---

## 2. End-to-End Functional Flow Explanation

Setup starts at api.slack.com/apps, where the Super Admin creates a Slack App, registers the Dash SaaS redirect URL under OAuth & Permissions, configures Sign in with Slack scopes, and copies the Client ID and Client Secret from Basic Information. In Dash SaaS Super Admin > Settings > Sign-In With Slack Settings, the admin enables the toggle, enters Slack Client ID and Client Secret, uploads the Slack button logo, and clicks Save Changes. End users then click Sign-In With Slack on Dash SaaS authentication screens, approve access in their Slack workspace, and land authenticated inside Dash SaaS.

### Workflow Architecture Diagram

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

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Slack OAuth Settings Save | Super Admin enters Slack Client ID and Client Secret, uploads logo, turns toggle ON, and clicks Save Changes | Stores Slack App OAuth credentials and activates the Slack authentication driver | Confirms settings saved and injects the Sign-In With Slack button into login forms |
| Slack Authorization Redirect | User clicks the Sign-In With Slack button | Redirects browser to Slack's OpenID Connect authorization endpoint (slack.com/openid/connect/authorize) with Client ID, state, and nonce | Prompts the user to select their Slack workspace and confirm sign-in |
| Token Exchange & Session Binding | Slack redirects back to the Dash SaaS callback URL with authorization code | Exchanges code at Slack token endpoint using Client Secret and extracts verified user email, name, and Slack team_id | Authenticates the matching Dash SaaS user (or registers a new account) and opens the workspace dashboard |
| Provider Disablement | Super Admin switches Sign-In With Slack OFF and saves | Deactivates Slack authentication endpoints and button rendering flag | Removes the Slack login button from end-user authentication screens |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Sign in with Slack Add-On offers a streamlined and secure authentication method, enabling users to log in using their Slack credentials. This integration reduces the need for multiple passwords, enhances user trust, and leverages Slack’s collaboration-focused network for identity verification. By incorporating this Add-On, businesses can boost user convenience, particularly for users active on Slack, potentially increasing engagement and credibility. This documentation provides a complete guide for implementing and customizing the Sign-in with Slack Add-On to ensure smooth and effective integration tailored to your business requirements.

### How To Install the Add-On?

To Set Up the Sign-In with Slack Add-On, you can follow this link: Setup Add-On.

### How To Use The Sign-In With Slack Add-On?

After the super admin enables the Add-On, the end users can easily access and use the Add-On.

- After the purchase process, log in to your super admin account and navigate to the settings page in the sidebar.
- In the settings, find and click on the Sign-In With Slack Settings.
- Enter the Slack client ID and client secret. Upload the necessary image, and then click on the save changes button.
- Once these credentials are entered, the end users will be able to sign in to your store using their Slack accounts.
- The image that you upload on the super admin side will be visible on the login and register page in the Sign-In With Slack button.

- **UI Screenshot:** `sign-in-with-slack-dash1.webp` — Sign-in with slack ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sign-in-with-slack-dash/sign-in-with-slack-dash1.webp))

- To know how to generate the credentials, you can follow this link: https://www.itsolutionstuff.com/post/laravel-11-socialite-login-with-slack-account-exampleexample.html
- You need to copy the callback URL from settings and paste it while setting up the credentials.
- Once you add the credentials and activate the Sign-in with Slack Add-On, a Slack login button will appear on your register and login pages. By clicking it, the end users can easily log in to your store using their Slack credentials.

- **UI Screenshot:** `sign-in-with-slack-dash2.webp` — Sign-in with slack ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sign-in-with-slack-dash/sign-in-with-slack-dash2.webp))

- **UI Screenshot:** `sign-in-with-slack-dash3.webp` — Sign-in with slack ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sign-in-with-slack-dash/sign-in-with-slack-dash3.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (3 screenshots)

> [!TIP]
> **Visual UX Review:** Illustrated by 5 product screenshots and 3 documentation screenshots (added in v4.5), the UI consists of a compact Super Admin Settings section (enable toggle, Slack Client ID, Client Secret, logo uploader, Save Changes) and the Slack sign-in button rendered on the main authentication page.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | How To Use The Sign-In With Slack Add-On? | `sign-in-with-slack-dash1.webp` | Sign-in with slack | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sign-in-with-slack-dash/sign-in-with-slack-dash1.webp) |
| 2 | How To Use The Sign-In With Slack Add-On? | `sign-in-with-slack-dash2.webp` | Sign-in with slack | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sign-in-with-slack-dash/sign-in-with-slack-dash2.webp) |
| 3 | How To Use The Sign-In With Slack Add-On? | `sign-in-with-slack-dash3.webp` | Sign-in with slack | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sign-in-with-slack-dash/sign-in-with-slack-dash3.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 26 July 2024 | **Last Update:** 11 February 2026
- **Tracked Releases in Master Changelog:** 1
- **v4.5** (August 7th 2024) [Added]: Add-on : Sign-In With Slack Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Enforce Allowed Slack Workspace team_id Pinning

Add a mandatory 'Allowed Slack Workspace ID (team_id)' restriction per company so only members of the organization's official Slack workspace can authenticate—blocking external users from logging in via arbitrary personal Slack workspaces.

### 6.2 [Architecture & API] Migrate Strictly to Slack OpenID Connect (openid.connect.token) Away from Deprecated identity.* Scopes

Verify the backend uses Slack's current OpenID Connect Sign in with Slack API (openid, profile, email scopes + openid.connect.userInfo) rather than Slack's retired legacy identity.basic / identity.email OAuth scopes which are blocked for new Slack apps.

### 6.3 [Master HRMS Integration] Link Slack User IDs Automatically to Master HRMS Leave, Attendance & Notification Bots

Persist the authenticated Slack user_id (sub) and team_id on the employee's Master HRMS profile during login so HR leave approvals, payslip alerts, and daily check-in slash commands (/checkin, /leave) work immediately with zero manual Slack-ID mapping.

### 6.4 [UX & UI] Expose Copyable Redirect URL & Handle Multi-Workspace Slack Enterprise Grid

Surface a copyable Redirect URL and Slack App manifest template inside Settings so admins can provision a compliant Slack App in 30 seconds, and pass the team parameter automatically on multi-workspace Enterprise Grid tenants.
