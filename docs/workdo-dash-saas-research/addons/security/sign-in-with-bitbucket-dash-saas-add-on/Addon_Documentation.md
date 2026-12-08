# Sign-In With Bitbucket — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/sign-in-with-bitbucket-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Sign in with Bitbucket – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Bitbucket sign-in integration in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/sign-in-with-bitbucket-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=SignInWithBitbucket |
| **Documented Sections** | 10 |
| **Documentation Word Count** | 425 words |
| **Embedded Workflow Screenshots** | 3 images |
| **Cross-Module References** | Account, Project, Workspace, Super Admin |
| **Detected UI Actions** | Generate, Create, Assign |

---

## 2. End-to-End Functional Flow Explanation

Setup begins on bitbucket.org with an Atlassian account: the administrator creates or selects a project, opens Settings > Workspace Settings > OAuth Consumers, clicks Add consumer, enters details, pastes the Callback URL copied from Dash SaaS Settings, assigns the required account/email permissions, saves, and expands the newly created consumer to copy its Key (Bitbucket Client ID) and Secret (Bitbucket Client Secret). Back in Dash SaaS Super Admin > Settings > Sign-In With Bitbucket Settings, the Super Admin enables the toggle, enters the Client ID and Client Secret, uploads the Bitbucket logo image, and clicks Save Changes. Engineering staff can then click the Bitbucket button on login screens, grant OAuth access via Atlassian/Bitbucket, and sign straight into Dash SaaS.

### Workflow Architecture Diagram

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

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Bitbucket OAuth Consumer Configuration | Super Admin enters Bitbucket Consumer Key (Client ID) and Secret, uploads logo, activates toggle, and clicks Save Changes | Persists Bitbucket OAuth Consumer credentials and enables the Bitbucket authentication route | Confirms saved configuration and renders the Bitbucket Sign-In option on authentication pages |
| Bitbucket OAuth Redirect | Engineer clicks Sign-In With Bitbucket on the login screen | Redirects browser to bitbucket.org/site/oauth2/authorize with Consumer Key, state parameter, and callback URL | Displays Atlassian/Bitbucket login and consumer permission consent dialog |
| Callback Exchange & User Resolution | Bitbucket redirects back to the configured Callback URL with authorization code | Exchanges code at bitbucket.org/site/oauth2/access_token using Consumer Key/Secret and queries Bitbucket 2.0 user and email endpoints | Resolves the user's Bitbucket identity to a Dash SaaS account and establishes an authenticated workspace session |
| Provider Deactivation | Super Admin toggles Sign-In With Bitbucket off and clicks Save Changes | Deactivates Bitbucket OAuth handler and hides login button flag | Removes the Bitbucket button from public authentication forms immediately |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Sign in with Bitbucket Add-On offers a streamlined and secure authentication method, enabling users to log in using their Bitbucket credentials. This integration reduces the need for multiple passwords, enhances user trust, and leverages Bitbucket’s developer-focused network for identity verification. By incorporating this Add-On, businesses can boost user convenience, particularly for users active on Bitbucket, potentially increasing engagement and credibility. This documentation provides a complete guide for implementing and customizing the Sign-in with Bitbucket Add-On to ensure smooth and effective integration tailored to your business requirements.

### How To Install the Add-On?

To Set Up the Sign-In with Bitbucket Add-On, you can follow this link: Setup Add-On.

### How To Use The Sign-In With Bitbucket Add-On?

After the super admin enables the Add-On, the end users can easily access and use the Add-On.

- After the purchase process, log in to your super admin account and navigate to the settings page in the sidebar.
- In the settings, find and click on the Sign-In With Bitbucket Settings .
- Enter the Bitbucket client ID and client secret. Upload the necessary image, and then click on the save changes button.
- Once these credentials are entered, the end users will be able to sign in to your store using their Bitbucket accounts.
- The image that you upload on the super admin side will be visible on the login and register page in the Sign-In With Bitbucket button.

- **UI Screenshot:** `sign-in-with-bitbucket-dash1.webp` — Sign-in with bitbucket ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sign-in-with-bitbucket-dash/sign-in-with-bitbucket-dash1.webp))

To generate the credentials, you can follow these steps:

#### Steps to Generate Credentials:


##### 1. Sign In to Bitbucket

- Go to https://bitbucket.org/ and sign in using your Atlassian account credentials.

##### 2. Create a New Project

- After logging in, create a new project as per your requirements.

##### 3. Access Workspace Settings

- Click on the Settings icon.
- Then select Workspace Settings from the dropdown menu.

##### 4. Navigate to OAuth Consumers

- From the left sidebar, select OAuth Consumers.

##### 5. Add a New OAuth Consumer

- Click Add consumer.
- Enter the required details.
- Copy the callback URL from your application settings and paste it into the corresponding field here.
- Assign the necessary permissions based on your use case.
- Save the consumer.

##### 6. Get Client ID and Secret

- After saving, click on the newly created consumer.
- You will find the Key and Secret.
  - The Key is your Bitbucket Client ID.
  - The Secret is your Bitbucket Client Secret.

Once you add the credentials and activate the Sign-in with Bitbucket Add-On, a Bitbucket login button will appear on your register and login pages. By clicking it, the end users can easily log in to your store using their Bitbucket credentials.

- **UI Screenshot:** `sign-in-with-bitbucket-dash2.webp` — Sign-in with bitbucket ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sign-in-with-bitbucket-dash/sign-in-with-bitbucket-dash2.webp))

- **UI Screenshot:** `sign-in-with-bitbucket-dash3.webp` — Sign-in with bitbucket ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sign-in-with-bitbucket-dash/sign-in-with-bitbucket-dash3.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (3 screenshots)

> [!TIP]
> **Visual UX Review:** Supported by 5 product screenshots and 3 documentation screenshots (introduced in v4.4), the UI includes the Super Admin Settings block with copyable Callback URL, Bitbucket Client ID, Client Secret, logo uploader, and toggle switch, backed by an explicit 6-step Bitbucket Workspace OAuth Consumer guide in documentation.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | How To Use The Sign-In With Bitbucket Add-On? | `sign-in-with-bitbucket-dash1.webp` | Sign-in with bitbucket | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sign-in-with-bitbucket-dash/sign-in-with-bitbucket-dash1.webp) |
| 2 | 6. Get Client ID and Secret | `sign-in-with-bitbucket-dash2.webp` | Sign-in with bitbucket | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sign-in-with-bitbucket-dash/sign-in-with-bitbucket-dash2.webp) |
| 3 | 6. Get Client ID and Secret | `sign-in-with-bitbucket-dash3.webp` | Sign-in with bitbucket | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sign-in-with-bitbucket-dash/sign-in-with-bitbucket-dash3.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 19 July 2024 | **Last Update:** 11 February 2026
- **Tracked Releases in Master Changelog:** 1
- **v4.4** (July 19th 2024) [Added]: Add-on : Sign-In With Bitbucket Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Fetch Verified Primary Email via /2.0/user/emails & Support Atlassian OAuth 2.0 (3LO)

Ensure the callback handler explicitly queries Bitbucket's GET /2.0/user/emails endpoint (filtering is_primary=true and is_confirmed=true) since GET /2.0/user does not return email addresses, and plan a migration path to unified Atlassian OAuth 2.0 (3LO) supporting Jira/Confluence/Bitbucket Cloud simultaneously.

### 6.2 [Security & Compliance] Enforce Bitbucket Workspace Membership Verification & Immutable account_id Linking

Restrict sign-in strictly to members of the company's specific Bitbucket Workspace UUID (preventing any external Atlassian user from authenticating via a public consumer) and store Atlassian's immutable account_id rather than mutable nicknames.

### 6.3 [Master HRMS Integration] Atlassian Engineering Onboarding/Offboarding Sync for Master HRMS IT Checklists

Bind authenticated Bitbucket account_ids directly to Master HRMS Employee profiles so engineering hires and departures automatically reconcile Bitbucket Workspace seats and repository access in IT Clearance workflows.

### 6.4 [UX & UI] Explicit Minimum-Scope Checklist in Settings UI

Instead of telling admins vaguely to 'Assign the necessary permissions based on your use case' in Bitbucket OAuth Consumers, list the exact minimal checkboxes required (Account: Read, Account: Email) directly inside the Dash SaaS Settings panel to prevent over-privileged repository write scopes.
