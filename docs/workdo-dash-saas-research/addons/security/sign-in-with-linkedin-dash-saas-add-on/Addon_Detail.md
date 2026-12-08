# Sign-In With LinkedIn — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/sign-in-with-linkedin-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** Sign-In With LinkedIn – Dash SaaS Add-On
- **Headline (H1):** LinkedIn Social Login Integration for B2B Registration
- **Category:** Security | **Price:** $29 | **Sales:** 14 | **Rating:** 4.5/5 (3 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=SignInWithLinkedIn
- **Add-On Documentation Link:** https://workdo.io/documents/sign-in-with-linkedin-add-on-integration-in-dash-saas/

### Product Summary
The "Sign In with LinkedIn" Add-On enables users to log in using their LinkedIn accounts, offering a quick and secure authentication method. Administrators can configure LinkedIn credentials and choose whether to display the LinkedIn login button. This Add-On helps reduce password fatigue, speeds up user onboarding, and is especially useful for organizations already using LinkedIn services.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 LinkedIn Login Settings for Super Admin

Super Admins can configure LinkedIn login integration with ease. In the LinkedIn Login settings section, enter the LinkedIn Client ID, Client Secret, and upload a logo. Additionally, a toggle option is available to enable or disable on the super admin side. The LinkedIn login button on the login and register pages gives you full control over its visibility and user access.

**Section Visuals:** `sign-in-with-linkedin-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/sign-in-with-linkedin-dash/sign-in-with-linkedin-dash2.webp))

### 2.2 LinkedIn Integration

LinkedIn Integration enables users to log in with their LinkedIn accounts after configuring the Client ID and Secret in Super Admin settings. It supports secure single sign-on (SSO), offering a seamless, password-free login experience. This simplifies access and enhances security. Organizations also benefit from consistent identity management across LinkedIn-connected tools.

**Section Visuals:** `sign-in-with-linkedin-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/sign-in-with-linkedin-dash/sign-in-with-linkedin-dash3.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
Supported by 5 product screenshots and 3 documentation screenshots (added in v4.5), the interface provides a streamlined Super Admin Settings block (enable switch, LinkedIn Client ID, Client Secret, logo upload, Save Changes) and a clean LinkedIn social sign-in button rendered on the main authentication card.

### Complete Product Image & Screenshot Inventory (5 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `sign-in-with-linkedin-dash-banner.webp` | Sign-In With LinkedIn | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/sign-in-with-linkedin-dash/sign-in-with-linkedin-dash-banner.webp) |
| 2 | `feature` | `sign-in-with-linkedin-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/sign-in-with-linkedin-dash/sign-in-with-linkedin-dash1.webp) |
| 3 | `feature` | `sign-in-with-linkedin-dash2.webp` | LinkedIn Login Settings for Super Admin | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/sign-in-with-linkedin-dash/sign-in-with-linkedin-dash2.webp) |
| 4 | `feature` | `sign-in-with-linkedin-dash3.webp` | LinkedIn Integration | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/sign-in-with-linkedin-dash/sign-in-with-linkedin-dash3.webp) |
| 5 | `screenshot` | `sign-in-with-linkedin-dash4.webp` | Sign-In With LinkedIn | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/sign-in-with-linkedin-dash/sign-in-with-linkedin-dash4.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| LinkedIn Credential Configuration | Super Admin enters LinkedIn Client ID and Client Secret, uploads logo, enables toggle, and clicks Save Changes | Persists LinkedIn OAuth credentials and activates LinkedIn login driver across authentication routes | Confirms settings saved and renders the LinkedIn Sign-In button on login and registration views |
| LinkedIn OAuth Handshake | User clicks Sign-In With LinkedIn on the authentication page | Generates LinkedIn OAuth authorization URL with Client ID, redirect URI, and identity scopes | Redirects user to LinkedIn's sign-in and permission authorization page |
| Profile Retrieval & Session Creation | LinkedIn redirects to Dash SaaS callback URL with authorization code | Exchanges code using Client Secret for access/ID token and retrieves the member's verified email and full name | Links or creates the Dash SaaS account and signs the user directly into their dashboard |
| Provider Disablement | Super Admin turns off the Sign-In With LinkedIn toggle and saves | Disables LinkedIn authentication routes and clears UI display flag | Immediately hides the LinkedIn sign-in button across public login pages |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (6 extracted of 3)
- **Miguel Ángel Torres** (2025-07-25) : Elegant and professional design style
- **Miguel Ángel Torres** (2025-07-25) : Elegant and professional design style
- **Khadija Ibrahim** (2025-07-15) : Feature availability is always expanding
- **Khadija Ibrahim** (2025-07-15) : Feature availability is always expanding
- **Rola Al-Shami** (2025-06-12) : Documentation with FAQs
- **Rola Al-Shami** (2025-06-12) : Documentation with FAQs


---

## 6. Related Add-Ons Featured on Page

- **Sign-In With Outlook** (`sign-in-with-outlook-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/sign-in-with-outlook-dash-saas-add-on/)
- **ZATCA** (`zatca-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/zatca-dash-saas-add-on/)
- **Fatora** (`fatora-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/fatora-dash-saas-add-on/)
- **blog-and-article** (`blog-article-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/blog-article-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Migrate Strictly to LinkedIn OpenID Connect (openid, profile, email) Standard (`Architecture & API`)
Verify the backend uses LinkedIn's current 'Sign In with LinkedIn using OpenID Connect' product (/v2/userinfo with openid, profile, email scopes and JWKS ID-token verification) rather than LinkedIn's deprecated legacy v2 r_liteprofile and r_emailaddress scopes which fail on newly created LinkedIn apps.

### 2. 1-Click Candidate Portal Login & ATS Profile Auto-Population (`Master HRMS Integration`)
Integrate Sign-In With LinkedIn directly into Master HRMS Careers & Candidate Self-Service Portals so job applicants authenticate in one click, auto-fill their name, verified email, and profile photo, and track interview stages without remembering another portal password.

### 3. Embed Copyable Callback URL & LinkedIn Developer Portal Setup Checklist (`UX & UI`)
Unlike the Facebook/Microsoft/Bitbucket docs, the LinkedIn documentation lacks step-by-step developer portal credential instructions—add an inline setup guide plus a read-only copyable Authorized Redirect URL inside Settings.

### 4. Prevent Silent Account Takeover on Unverified Email Collisions (`Security & Compliance`)
Verify LinkedIn's email_verified=true claim before auto-linking a LinkedIn sign-in to an existing local ERP user account, and prompt existing users to confirm their password once when binding a LinkedIn identity for the first time.
