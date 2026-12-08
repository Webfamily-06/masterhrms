# Sign-In With Facebook — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/sign-in-with-facebook-add-on-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Sign in with Facebook – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Facebook sign-in integration in Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/sign-in-with-facebook-add-on-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=SignInWithFacebook |
| **Documented Sections** | 8 |
| **Documentation Word Count** | 474 words |
| **Embedded Workflow Screenshots** | 3 images |
| **Cross-Module References** | Account, Super Admin |
| **Detected UI Actions** | Create |

---

## 2. End-to-End Functional Flow Explanation

Setup starts at Meta for Developers (developers.facebook.com): the Super Admin clicks Create App, enters app name and contact email, selects the 'Other' use case, adds the Facebook Login product for Web/Android/iOS, copies the callback URL from Dash SaaS settings into Meta's Valid OAuth Redirect URIs, and retrieves the App ID and App Secret under App Settings > Basic. Inside Dash SaaS Super Admin > Settings > Sign-In With Facebook Settings, the admin enters the Facebook App ID and App Secret, uploads the Facebook button image, enables the toggle, and clicks Save Changes. End users on login/storefront pages can then click the Facebook button, approve Meta's OAuth dialog, and sign in without creating a separate password.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Create App in Meta for Developers & Select Other Use Case"] --> B["Add Facebook Login Product & Paste Dash SaaS Callback URL"]
  B --> C["Copy App ID & App Secret from App Settings > Basic"]
  C --> D["Enter App ID, App Secret, Logo & Enable Toggle in Dash SaaS"]
  D --> E["Expose Facebook Sign-In Button on Storefront & Login Pages"]
  E --> F["Consumer Clicks Facebook Button & Approves Meta OAuth Dialog"]
  F --> G["Exchange OAuth Code for Facebook User Profile & Email"]
  G --> H["Provision or Authenticate User Session in Dash SaaS"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Meta App Credential Saving | Super Admin enters Facebook App ID and App Secret, uploads logo image, activates toggle, and clicks Save Changes | Saves Meta OAuth credentials, stores button asset, and registers the Facebook callback handler | Displays confirmation and renders the Sign-In With Facebook option on authentication and storefront pages |
| Facebook OAuth Dialog Launch | External user clicks Sign-In With Facebook on login or signup page | Generates Facebook Graph OAuth redirect URL with App ID, state nonce, and public_profile/email permissions | Redirects user to Meta's Facebook Login consent dialog |
| Graph API Profile Exchange | Meta redirects back to the registered Dash SaaS callback URL with authorization code | Exchanges code with Facebook Graph OAuth token endpoint using App Secret and fetches id, name, and email fields | Matches existing user or creates a new end-user account and issues an authenticated session |
| Global Toggle Off | Super Admin disables the Sign-In With Facebook toggle and clicks Save Changes | Deactivates the Facebook authentication strategy and removes UI visibility flag | Hides the Facebook login button across all public authentication pages |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Sign in with Facebook Add-On offers a streamlined and secure authentication method, enabling users to log in using their Facebook credentials. This integration reduces the need for multiple passwords, enhances user trust, and leverages Facebook’s developer-focused network for identity verification. By incorporating this Add-On, businesses can boost user convenience, particularly for users active on Facebook, potentially increasing engagement and credibility. This documentation provides a complete guide for implementing and customizing the Sign-in with Facebook Add-On to ensure smooth and effective integration tailored to your business requirements.

### How To Install the Add-On?

To Set Up the Sign-In with Facebook Add-On, you can follow this link: Setup Add-On.

### How To Use The Sign-In With Facebook Add-On?

After the super admin enables the Add-On, the end users can easily access and use the Add-On.

- After the purchase process, log in to your super admin account and navigate to the settings page in the sidebar.
- In the settings, find and click on the Sign-In With Facebook Settings.
- Enter the Facebook App ID and App secret. Upload the necessary image, and then click on the save changes button.
- Once these credentials are entered, the end users will be able to sign in to your store using their Facebook accounts.
- The image that you upload on the super admin side will be visible on the login and register page in the Sign-In With Facebook button.

- **UI Screenshot:** `sign-in-with-facebook-dash1.webp` — Sign-in with facebook ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sign-in-with-facebook-dash/sign-in-with-facebook-dash1.webp))

### How to Set Up Facebook Login (OAuth) Using Meta for Developers:


#### 1. Visit Meta for Developers:

- Go to https://developers.facebook.com
- Sign in using your Facebook account.

#### 2. Create a New App:

- Click My Apps in the top-right corner.
- Click Create App.
- After clicking on the create app button, add the necessary details like name and contact email.
- After that, click on the next button and navigate to the use cases page. Scroll down, and select the “Other” option.
- Select the app type. For most login integrations, choose Consumer.
- (Optional) You can select a Business Manager account.
- Click on the create app button last.

#### 3. Add Facebook Login to Your App:

- Once the app is created, you will be taken to the App Dashboard.
- Locate Facebook Login and click Set Up.
- Choose your platform (Web, Android, or iOS).
- You need to copy the callback URL from settings and paste it while setting up the credentials.

#### 4. Get Your App ID and Secret:

- In the left menu, go to App Settings > Basic.
- You will find the following details:
- App ID – This is your Client ID
- App Secret – Click Show (you may need to enter your Facebook password) to view your Client Secret.

Once you add the credentials and activate the Sign-in with Facebook Add-On, a Facebook login button will appear on your register and login pages. By clicking it, the end users can easily log in to your store using their Facebook credentials.

- **UI Screenshot:** `sign-in-with-facebook-dash2.webp` — Sign-in with facebook ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sign-in-with-facebook-dash/sign-in-with-facebook-dash2.webp))

- **UI Screenshot:** `sign-in-with-facebook-dash3.webp` — Sign-in with facebook ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sign-in-with-facebook-dash/sign-in-with-facebook-dash3.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (3 screenshots)

> [!TIP]
> **Visual UX Review:** Backed by 5 product screenshots and 3 documentation screenshots (added in v4.5), the UI includes a Super Admin Settings panel showing the copyable Callback URL, App ID, App Secret, logo uploader, and toggle switch alongside a detailed 4-step Meta for Developers walkthrough and the updated consumer login form.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | How To Use The Sign-In With Facebook Add-On? | `sign-in-with-facebook-dash1.webp` | Sign-in with facebook | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sign-in-with-facebook-dash/sign-in-with-facebook-dash1.webp) |
| 2 | 4. Get Your App ID and Secret: | `sign-in-with-facebook-dash2.webp` | Sign-in with facebook | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sign-in-with-facebook-dash/sign-in-with-facebook-dash2.webp) |
| 3 | 4. Get Your App ID and Secret: | `sign-in-with-facebook-dash3.webp` | Sign-in with facebook | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sign-in-with-facebook-dash/sign-in-with-facebook-dash3.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 22 July 2024 | **Last Update:** 11 February 2026
- **Tracked Releases in Master Changelog:** 1
- **v4.5** (August 7th 2024) [Added]: Add-on : Sign-In With Facebook Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Mandatory Meta Data Deletion Callback Endpoint & Deauthorize Webhook

Implement Meta's required signed_request Data Deletion Callback URL and Deauthorize Callback endpoint (returning a confirmation status URL and code), without which Meta App Review blocks switching Facebook Login from Development Mode to Live Mode.

### 6.2 [UX & UI] Graceful Email-Collection Fallback for Phone-Only Facebook Accounts

Handle the common Meta edge case where users registered on Facebook with a mobile phone number (or unchecked email permission) return a null email from Graph API—prompting an inline email verification step instead of crashing with a database NOT NULL constraint error.

### 6.3 [Master HRMS Integration] Scope Social Consumer Login Strictly to External Portals (Block Internal HR Admin Login)

In Master HRMS, allow enabling Facebook Login solely for external-facing B2C storefronts, LMS learners, or event guest portals while explicitly forbidding consumer Facebook OAuth for privileged internal HR, Payroll, and Admin roles.

### 6.4 [Architecture & API] Configurable Meta Graph API Version Pinning & App Secret Proof (appsecret_proof)

Sign all server-to-server Graph API token exchanges with HMAC-SHA256 appsecret_proof headers and externalize the Meta Graph API version string (e.g., v21.0) so Meta's 2-year API deprecation cycles never break login unexpectedly.
