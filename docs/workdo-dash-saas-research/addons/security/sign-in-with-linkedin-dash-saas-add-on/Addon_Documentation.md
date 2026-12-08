# Sign-In With LinkedIn — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/sign-in-with-linkedin-add-on-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Sign in with LinkedIn – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage LinkedIn sign-in integration in Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/sign-in-with-linkedin-add-on-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=SignInWithLinkedIn |
| **Documented Sections** | 3 |
| **Documentation Word Count** | 301 words |
| **Embedded Workflow Screenshots** | 3 images |
| **Cross-Module References** | Account, Super Admin |
| **Detected UI Actions** | Create, View, Edit, Delete |

---

## 2. End-to-End Functional Flow Explanation

Setup begins in the LinkedIn Developer Portal, where the Super Admin creates an application, enables Sign In with LinkedIn, configures the Dash SaaS callback URL, and retrieves the LinkedIn Client ID and Client Secret. In Dash SaaS Super Admin > Settings > Sign-In With LinkedIn Settings, the admin flips the enable toggle, enters LinkedIn Client ID and Client Secret, uploads the LinkedIn button image, and clicks Save Changes. End users visiting login or B2B signup pages click the LinkedIn button, authenticate with LinkedIn, authorize profile/email sharing, and return to Dash SaaS logged directly into their workspace or storefront session.

### Workflow Architecture Diagram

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

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| LinkedIn Credential Configuration | Super Admin enters LinkedIn Client ID and Client Secret, uploads logo, enables toggle, and clicks Save Changes | Persists LinkedIn OAuth credentials and activates LinkedIn login driver across authentication routes | Confirms settings saved and renders the LinkedIn Sign-In button on login and registration views |
| LinkedIn OAuth Handshake | User clicks Sign-In With LinkedIn on the authentication page | Generates LinkedIn OAuth authorization URL with Client ID, redirect URI, and identity scopes | Redirects user to LinkedIn's sign-in and permission authorization page |
| Profile Retrieval & Session Creation | LinkedIn redirects to Dash SaaS callback URL with authorization code | Exchanges code using Client Secret for access/ID token and retrieves the member's verified email and full name | Links or creates the Dash SaaS account and signs the user directly into their dashboard |
| Provider Disablement | Super Admin turns off the Sign-In With LinkedIn toggle and saves | Disables LinkedIn authentication routes and clears UI display flag | Immediately hides the LinkedIn sign-in button across public login pages |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Sign in with LinkedIn Add-On offers a streamlined and secure authentication method, enabling users to log in using their LinkedIn credentials. This integration reduces the need for multiple passwords, enhances user trust, and leverages LinkedIn’s professional network for identity verification. By incorporating this Add-On, businesses can boost user convenience, particularly for users active on LinkedIn, potentially increasing engagement and credibility. This documentation provides a complete guide for implementing and customizing the Sign-in with LinkedIn Add-On to ensure smooth and effective integration tailored to your business requirements.

### How To Install the Add-On?

To Set Up the Sign-In with LinkedIn Add-On, you can follow this link: Setup Add-On.

### How To Use The Sign-In With LinkedIn Add-On?

After the super admin enables the Add-On, the end users can easily access and use the Add-On.

- After the purchase process, log in to your super admin account and navigate to the settings page in the sidebar.
- In the settings, find and click on the Sign-In With LinkedIn Settings.
- Enter the LinkedIn client ID and client secret. Upload the necessary image, and then click on the save changes button.
- Once these credentials are entered, the end users will be able to sign in to your store using their LinkedIn accounts.
- The image that you upload on the super admin side will be visible on the login and register page in the Sign-In With LinkedIn button.

- **UI Screenshot:** `sign-in-with-linkedin-dash1.webp` — Sign-in with LinkedIn ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sign-in-with-linkedin-dash/sign-in-with-linkedin-dash1.webp))

- To know how to generate the credentials, you can follow this link:https://www.knowband.com/blog/user-manual/get-linkedin-api-key-app-secret-key-details
- You need to copy the callback URL from settings and paste it while setting up the credentials.
- Once you add the credentials and activate the Sign-in with LinkedIn Add-On, a LinkedIn login button will appear on your register and login pages. By clicking it, the end users can easily log in to your store using their LinkedIn credentials.

- **UI Screenshot:** `sign-in-with-linkedin-dash2.webp` — Sign-in with LinkedIn ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sign-in-with-linkedin-dash/sign-in-with-linkedin-dash2.webp))

- **UI Screenshot:** `sign-in-with-linkedin-dash3.webp` — Sign-in with LinkedIn ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sign-in-with-linkedin-dash/sign-in-with-linkedin-dash3.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (3 screenshots)

> [!TIP]
> **Visual UX Review:** Supported by 5 product screenshots and 3 documentation screenshots (added in v4.5), the interface provides a streamlined Super Admin Settings block (enable switch, LinkedIn Client ID, Client Secret, logo upload, Save Changes) and a clean LinkedIn social sign-in button rendered on the main authentication card.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | How To Use The Sign-In With LinkedIn Add-On? | `sign-in-with-linkedin-dash1.webp` | Sign-in with LinkedIn | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sign-in-with-linkedin-dash/sign-in-with-linkedin-dash1.webp) |
| 2 | How To Use The Sign-In With LinkedIn Add-On? | `sign-in-with-linkedin-dash2.webp` | Sign-in with LinkedIn | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sign-in-with-linkedin-dash/sign-in-with-linkedin-dash2.webp) |
| 3 | How To Use The Sign-In With LinkedIn Add-On? | `sign-in-with-linkedin-dash3.webp` | Sign-in with LinkedIn | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sign-in-with-linkedin-dash/sign-in-with-linkedin-dash3.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 22 July 2024 | **Last Update:** 11 February 2026
- **Tracked Releases in Master Changelog:** 1
- **v4.5** (August 7th 2024) [Added]: Add-on : Sign-In With LinkedIn Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Migrate Strictly to LinkedIn OpenID Connect (openid, profile, email) Standard

Verify the backend uses LinkedIn's current 'Sign In with LinkedIn using OpenID Connect' product (/v2/userinfo with openid, profile, email scopes and JWKS ID-token verification) rather than LinkedIn's deprecated legacy v2 r_liteprofile and r_emailaddress scopes which fail on newly created LinkedIn apps.

### 6.2 [Master HRMS Integration] 1-Click Candidate Portal Login & ATS Profile Auto-Population

Integrate Sign-In With LinkedIn directly into Master HRMS Careers & Candidate Self-Service Portals so job applicants authenticate in one click, auto-fill their name, verified email, and profile photo, and track interview stages without remembering another portal password.

### 6.3 [UX & UI] Embed Copyable Callback URL & LinkedIn Developer Portal Setup Checklist

Unlike the Facebook/Microsoft/Bitbucket docs, the LinkedIn documentation lacks step-by-step developer portal credential instructions—add an inline setup guide plus a read-only copyable Authorized Redirect URL inside Settings.

### 6.4 [Security & Compliance] Prevent Silent Account Takeover on Unverified Email Collisions

Verify LinkedIn's email_verified=true claim before auto-linking a LinkedIn sign-in to an existing local ERP user account, and prompt existing users to confirm their password once when binding a LinkedIn identity for the first time.
