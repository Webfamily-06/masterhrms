# Google Authentication — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Google Authentication |
| **Full Marketplace Title** | Google Authentication – Dash SaaS Add-On |
| **SEO Positioning Headline** | Google Authenticator Two-Factor Login Security Integration |
| **Slug / Product ID** | `google-authentication-dash-saas-add-on` (WP ID: `2931`) |
| **Primary Category** | Security (`security`) |
| **All Categories** | Security |
| **Catalog Popularity Rank** | #35 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 130 sales · 4.8/5 (7 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 25 May 2023 |
| **Last Updated** | 05 November 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/google-authentication-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/google-authentication-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=GoogleAuthentication |
| **Captured Media Assets** | 5 Product Images · 3 Documentation Screenshots |
| **Documentation Depth** | 5 Sections · 618 Words |

---

## 2. Core Add-On Function

Google Authentication adds standards-based Time-Based One-Time Password (TOTP) Two-Factor Authentication (2FA) to WorkDo Dash SaaS using the Google Authenticator mobile app across iOS and Android devices. Users generate an account-specific secret key and QR code inside their Profile Settings to pair their phone, enabling offline 6-digit verification codes that rotate every 30 seconds. By requiring a second verification factor after email/password sign-in for Super Admin and Company accounts, it dramatically lowers account-takeover risk from phished or reused credentials.

### Primary Roles & Actors
- **Super Administrator**
- **Company Administrator & HR Manager**
- **Individual ERP Users / Employees**
- **Security / Compliance Auditor**

### Key Functional Capabilities
- Self-service 2FA enrollment in Profile Settings via 'Generate Secret Key to Enable 2FA' producing both a scannable QR code and manual secret key entry
- Offline RFC-6238 TOTP 6-digit verification codes refreshing every 30 seconds via Google Authenticator (Android & iPhone) with multi-account support
- Two-step login enforcement prompting for 'Enter One-Time Password (OTP)' immediately after primary email/username and password authentication
- Session inactivity auto-logout and retry lockout/troubleshooting guidance for invalid or expired codes
- Administrative access governance supporting mandatory 2FA policies for privileged managers and login activity visibility

### Cross-Module Ecosystem Touchpoints
`Account` · `Super Admin`

---

## 3. High-Level Add-On Flow

Enrollment begins in Profile Settings, where a Super Admin, Company Admin, or user clicks 'Generate Secret Key to Enable 2FA'. The system generates a unique cryptographic TOTP secret and renders both a QR code and manual secret string. The user opens Google Authenticator on Android or iOS, scans the QR code (or enters the key manually), and verifies the initial 6-digit code to activate 2FA. On every subsequent login, the user first enters their email/username and password; upon valid password check, Dash SaaS intercepts session creation and presents the 'Enter One-Time Password (OTP)' verification screen. Entering the live 6-digit 30-second code completes authentication, while invalid attempts trigger guided error feedback and rate limits.

```mermaid
flowchart TD
  A["User Opens Profile Settings & Clicks Generate Secret Key to Enable 2FA"] --> B["System Generates Unique TOTP Secret & Displays QR Code"]
  B --> C["User Scans QR Code or Enters Key in Google Authenticator App"]
  C --> D["Confirm Initial 6-Digit 30-Second TOTP Code to Activate 2FA"]
  D --> E["Subsequent Login: Enter Email/Username & Password"]
  E --> F["System Intercepts Login & Prompts Enter One-Time Password (OTP)"]
  F --> G["Verify Live 6-Digit TOTP Code Against Stored Secret"]
  G --> H["Grant Authenticated Workspace Session or Show Guided Retry Error"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| TOTP Secret & QR Code Provisioning | User clicks 'Generate Secret Key to Enable 2FA' inside Profile Settings | Generates a cryptographically random Base32 TOTP secret bound to the user account and encodes an otpauth:// QR code payload | Displays the scannable QR code alongside the manual secret key and enrollment instructions |
| Enrollment Activation Verification | User adds account in Google Authenticator and submits the generated 6-digit verification code | Validates submitted OTP against current 30-second time window using stored Base32 secret and enables the user's 2FA flag | Activates 2FA protection on the account and confirms enrollment status in Profile Settings |
| Two-Step Login Challenge | 2FA-enabled Super Admin or Company user enters valid email and password on the Login page | Authenticates primary credential, detects active 2FA flag, and holds full session grant in a pending MFA state | Redirects to the 'Enter One-Time Password (OTP)' challenge screen requesting the live 6-digit authenticator code |
| OTP Validation & Lockout Handling | User submits the 6-digit OTP code on the challenge screen | Computes expected TOTP code (allowing minor clock-skew tolerance), tracks consecutive failed attempts, and enforces lockout thresholds | Grants dashboard access on match, or displays actionable troubleshooting help / temporary retry throttle on mismatch |


---

## 5. Changelog & Version History

- **Published:** 25 May 2023 | **Last Updated:** 05 November 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.6` | November 5th 2026 | Updated | Improved responsive UI & RTL in Google Authentication Add-on : Google Authentication Updated |
| `v8.0` | August 14th 2026 | Updated | UI Improvements in Google Authentication Add-on : Google Authentication Updated |
| `v1.3` | Jun 30th 2023 | Added | Add-on : Google Authentication Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Single-Use Recovery Codes, TOTP Replay Prevention & Encrypted Secrets**
   Generate 10 hashed single-use Recovery Backup Codes during 2FA enrollment (solving lost-phone lockouts without manual DB edits), cache used 30-second OTP codes in Redis to block replay attacks within the same window, and encrypt stored TOTP secrets at rest with KMS.

2. **[Master HRMS Integration] Role-Based Mandatory MFA Policy & Admin-Audited 2FA Reset Workflow**
   Allow Master HRMS security admins to enforce mandatory 2FA by role (e.g., compulsory for Payroll Processors, HR Admins, and Finance Approvers, optional for frontline staff) with a dual-approval 'Reset Lost 2FA Device' workflow logged in the security audit trail.

3. **[UX & UI] Trusted Device 'Remember for 30 Days' & WebAuthn / Passkey Biometrics**
   Support WebAuthn/FIDO2 Passkeys (Touch ID, Face ID, Windows Hello, YubiKey) alongside standard TOTP apps (Authy, 1Password, Microsoft Authenticator—not just Google Authenticator) plus revocable 'Trust this browser for 30 days' device tokens.

4. **[Architecture & API] Step-Up MFA Challenges for High-Risk Payroll & Bank-Detail Changes**
   Expose a reusable Step-Up Authentication middleware in Master HRMS so even within an active logged-in session, modifying employee bank accounts, exporting SSN/PAN datasets, or approving a payroll run demands a fresh 6-digit TOTP confirmation.
