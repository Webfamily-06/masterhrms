# Sign-In with GitHub — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/sign-in-with-github-add-on-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Sign in with GitHub – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage GitHub sign-in integration in Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/sign-in-with-github-add-on-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=SignInWithGithub |
| **Documented Sections** | 3 |
| **Documentation Word Count** | 303 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Super Admin |
| **Detected UI Actions** | Create, View, Edit, Delete |

---

## 2. End-to-End Functional Flow Explanation

Setup begins on GitHub under Settings > Developer settings > OAuth Apps, where the Super Admin registers a new OAuth App with the Dash SaaS callback URL and copies the generated Client ID and Client Secret. Inside Dash SaaS Super Admin > Settings > Sign-In With GitHub Settings, the admin flips the enable toggle, inputs the GitHub Client ID and Client Secret, uploads the GitHub logo image, and clicks Save Changes. Developers and technical users then click the GitHub login button on Dash SaaS login pages, authenticate through GitHub OAuth (inheriting GitHub's mandatory 2FA protection), and land directly inside their workspace.

### Workflow Architecture Diagram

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

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| GitHub OAuth Configuration | Super Admin enters GitHub Client ID and Client Secret, uploads logo, toggles enabled, and clicks Save Changes | Persists GitHub OAuth app credentials and enables the GitHub login strategy | Saves configuration and reveals the GitHub Sign-In button on authentication pages |
| GitHub Authorization Redirect | Developer clicks Sign-In with GitHub on the login page | Constructs GitHub OAuth authorize URL (github.com/login/oauth/authorize) with Client ID, state token, and user:email scope | Redirects browser to GitHub authentication and authorization screen |
| Token Exchange & Developer Account Matching | GitHub returns authorization code to the Dash SaaS callback endpoint | Exchanges code with github.com/login/oauth/access_token using Client Secret and queries /user (and /user/emails) for identity claims | Links or creates the user account and grants an authenticated Dash SaaS session |
| Global Deactivation | Super Admin toggles Sign-In With GitHub off and clicks Save Changes | Disables GitHub OAuth routes and login button visibility | Removes the GitHub button from login forms immediately |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Sign in with GitHub Add-On provides a seamless and secure authentication method, allowing users to log in using their GitHub credentials. This integration simplifies the login process, eliminates the need for creating new passwords, and utilizes GitHub’s trusted developer platform for secure authentication. By incorporating this Add-On, businesses can enhance user convenience, especially for users in the developer community, leading to increased engagement and user satisfaction. This documentation offers a comprehensive guide for implementing and customizing the Sign-in with GitHub Add-On, ensuring a smooth and effective integration aligned with your business needs.

### How To Install The Add-On?

To Set Up the Sign-In with GitHub Add-On, you can follow this link: Setup Add-On.

### How To Use The Sign-In With GitHub Module

After the super admin enables the Add-On, the end users can easily access and use the Add-On.

- After purchasing, log in to your super admin account and navigate to the settings page in the sidebar.
- In the settings, find and click on the Sign-In With GitHub Settings.
- Enter the GitHub client ID and client secret. Upload the necessary image, and then click on the save changes button.
- Once these credentials are entered, the end users can sign in to your store using their GitHub accounts.
- The image that you upload on the super admin side will be visible on the login and register page in the Sign-In With GitHub button.
- To know how to generate the credentials, you can follow this link: https://episyche.com/blog/how-to-create-oauth-client-id-and-client-secret-for-github
- You need to copy the callback URL from settings and paste it while setting up the credentials.
- Once you add the credentials and activate the Sign-in with GitHub Add-On, a GitHub login button will appear on your register and login pages. By clicking it, the end users can easily log in to your store using their GitHub credentials.

- **UI Screenshot:** `sign-in-with-github-dash1.webp` — sign-in with github ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sign-in-with-github-dash/sign-in-with-github-dash1.webp))

- **UI Screenshot:** `sign-in-with-github-dash2.webp` — sign-in with github ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sign-in-with-github-dash/sign-in-with-github-dash2.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** Illustrated by 5 product screenshots and 2 documentation screenshots (introduced in v4.4), the module presents a clean Super Admin Settings card (enable switch, GitHub Client ID, Client Secret, logo uploader, Save Changes) and adds the uploaded GitHub icon button to the login/signup card.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | How To Use The Sign-In With GitHub Module | `sign-in-with-github-dash1.webp` | sign-in with github | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sign-in-with-github-dash/sign-in-with-github-dash1.webp) |
| 2 | How To Use The Sign-In With GitHub Module | `sign-in-with-github-dash2.webp` | sign-in with github | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sign-in-with-github-dash/sign-in-with-github-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 19 July 2024 | **Last Update:** 11 February 2026
- **Tracked Releases in Master Changelog:** 1
- **v4.4** (July 19th 2024) [Added]: Add-on : Signin with github Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Query /user/emails Endpoint for Private GitHub Emails & Verified Primary Flag

Handle developers who enable 'Keep my email addresses private' in GitHub (where /user returns email: null) by requesting the user:email scope and querying GET /user/emails, selecting strictly the primary=true and verified=true address rather than failing login or falling back to unverified aliases.

### 6.2 [Security & Compliance] GitHub Organization Membership Allowlist & GitHub Enterprise Server URL Support

Allow administrators to restrict GitHub login strictly to verified members of a specific GitHub Organization (via read:org membership verification) and support custom base URLs for self-hosted GitHub Enterprise Server deployments.

### 6.3 [Master HRMS Integration] Auto-Sync Developer Handles into Master HRMS Technical Profiles & Offboarding Audits

Store the verified GitHub username and immutable GitHub user ID on the Master HRMS Employee Technical Profile so IT Offboarding checklists automatically flag active GitHub Organization memberships for revocation upon employee exit.

### 6.4 [UX & UI] Inline Copyable Authorization Callback URL & Developer Settings Guide

Add a read-only copyable Authorization Callback URL field and concise GitHub OAuth App / GitHub App registration instructions directly inside the Dash SaaS settings screen (currently omitted from the add-on's documentation).
