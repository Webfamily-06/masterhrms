# Moneris — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/moneris-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Moneris – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Moneris integration in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/moneris-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Moneris |
| **Documented Sections** | 24 |
| **Documentation Word Count** | 691 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Super Admin, LMS |
| **Detected UI Actions** | Generate |

---

## 2. End-to-End Functional Flow Explanation

Administrators activate the Moneris Add-On, register an application at the Moneris Developer Portal (api-developer.moneris.com) under Access & Credentials to generate an API Key, Client ID, and Client Secret for OAuth communication, and enter Key, Client Key, and Client Secret Key under Super Admin Settings -> Moneris Settings or Company Login -> Settings -> Moneris Settings. When a tenant upgrades a plan or a customer checks out for a booking, spa gift card, or LMS course, Dash SaaS authenticates with Moneris, renders the card payment flow, authorizes the charge in real time, and syncs the confirmed receipt into Dash SaaS billing ledgers.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate Moneris Add-On"] --> B["Configure Key, Client Key, and Client Secret Key"]
  B --> C["Request OAuth Token and Preload Moneris Session"]
  C --> D["Customer Enters Visa, Mastercard, or Debit Details"]
  D --> E["Moneris Runs Fraud Checks and Real-Time Auth"]
  E --> F{"Moneris Receipt Approved?"}
  F -->|"Approved"| G["Auto-Sync Ledger and Unlock Plan or Booking"]
  F -->|"Declined"| H["Display Card Decline Error and Retain Unpaid State"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Moneris OAuth Credential Save | Admin enters Key, Client Key, and Client Secret Key in Moneris Settings and clicks Save | Saves OAuth application credentials under the active tenant scope and enables Moneris gateway routing | Displays saved toast notification and unlocks Moneris payment selection at checkout |
| Checkout Session Preload | Customer selects Moneris on a Plan, Booking, Beauty Spa Gift Card, or LMS Course checkout | Authenticates via OAuth credentials and initializes Moneris payment session with order amount and CAD/USD currency | Presents Moneris encrypted payment form to capture card or debit details |
| Real-Time Authorization & Receipt Sync | Customer submits payment and Moneris returns an approved authorization receipt | Verifies receipt status server-side, records Moneris reference number, and reconciles Dash SaaS invoice/booking | Marks order Paid immediately and provisions booking confirmation or subscription plan upgrade |
| Decline or OAuth Token Expiry | Card is declined by Canadian issuer or OAuth token fails validation | Logs Moneris response code without activating service or plan quota | Renders inline payment error alert prompting retry or admin credential inspection |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Country: United States of America, Canada, United Kingdom, Australia, Japan, India, China.

Supported Currency: USD, EUR, GBP, AUD, CAD, JPY, INR, CNY, and more.

### Benefits of Moneris Payment Gateway


#### Reliable Encrypted Transaction Security

Moneris protects every payment with advanced encryption and dedicated fraud prevention systems, ensuring that all transactions are conducted in a safe and secure environment that both merchants and customers can trust.

#### Diverse Payment Method Support

Moneris accommodates a wide variety of payment preferences, including credit and debit cards, Visa, Mastercard, and more, giving businesses the ability to serve customers with different payment needs conveniently and efficiently.

#### Automated Payment Reconciliation

Payment statuses are automatically updated and synced within the platform, reducing the need for manual intervention and keeping financial records consistently accurate and up to date with minimal administrative effort.

#### Instant Real-Time Payment Processing

Every transaction is authorized and confirmed in real time through Moneris, enabling fast payment verification and eliminating unnecessary delays in order fulfillment or service delivery for a smoother customer experience.

### How to Access Moneris Add-On?

Ready to enhance your online payment capabilities with Moneris? Follow these simple steps to get started:

1. Visit WorkDo Website: Head over to https://workdo.io/ and explore the extensive range of Dash SaaS Add-Ons.
2. Discover Moneris:Navigate to the “Dash SaaS Add-Ons” section and locate the “Moneris Add-On”.
3. Activate the Add-On: Click the “Activate” button next to the Moneris Add-On to enable it for your WorkDo Dash account.

### How Does Moneris Work?

The Moneris integration provides a seamless and secure payment processing solution, enabling businesses to accept a wide range of payment methods, including credit and debit cards. It simplifies transaction management by offering real-time payment authorization, settlement, and detailed reporting features. With this integration, businesses can enhance their customer experience by ensuring fast, reliable, and convenient payment processing directly within their existing systems.

### Super Admin Settings

(Plan Purchase by the Company)

The Super Admin Settings are accessible only to the highest-level administrator. These settings allow the Super Admin to manage company-level subscriptions and payment configurations.

#### Key Capabilities:

- Purchase or upgrade company subscription plans
- Configure Moneris API credentials for plan payments
- Enable or disable Moneris as a payment gateway

#### Configuration Path:

Super Admin Login → Settings → Moneris Settings

### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

Company Settings allow organizations to configure Moneris for receiving payments from customers across multiple modules.

#### Supported Modules Include:

- Plans
- Bookings
- Beauty Spa Management
- LMS Course Purchases
- Laundry Management
- Events Management
- Parking Management
- Hotel & Room Management
- More+

#### Configuration Path:

Company Login → Settings → Moneris Settings

#### Company-Level Capabilities:

- Configure Moneris API credentials
- Enable Moneris for selected modules
- Accept online payments from customers
- Manage Bookings, Beauty Spa, and service
- Handle tax, coupon, and discount calculations

### How to Generate a Key


#### Generate API Key:

To integrate Moneris with WorkDo Dash, obtain API credentials from your Moneris Developer Portal:

##### 1. Register a Developer Account

- Visit the official Moneris Developer Portal: https://api-developer.moneris.com/
- Sign up for a developer account.

##### 2. Access Your API Credentials

- After logging in, navigate to your account settings.
- Locate the “Access & Credentials” section.
- Generate a new application to obtain your API Key, Client ID, and Client Secret.

> [!NOTE]
> Note: Moneris uses OAuth for secure API communication.

#### Configure Moneris Gateway:

- Log in to your account with administrator credentials.
- Navigate to the settings page.

#### Access Payment Settings:

- Within the settings page, locate and select the “Payment Settings” option.

#### Set Up Moneris Gateway:

- Scroll down the page until you find the Moneris Gateway option.
- Click on the Moneris Gateway to access its configuration settings.

#### Enter Required Details:

- In the settings, provide the following essential details: Key, Client Key, Client Secret Key

- **UI Screenshot:** `moneris-dash1.webp` — moneris ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/moneris-dash/moneris-dash1.webp))

- **UI Screenshot:** `moneris-dash2.webp` — moneris ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/moneris-dash/moneris-dash2.webp))

#### Save Your Settings:

- After entering the necessary details, save the settings to activate the Moneris Payment Gateway within your platform.

This process will enable you to seamlessly integrate Moneris as a payment gateway, allowing your users to make secure and efficient online payments in various cryptocurrencies.

> [!NOTE]
> Note: The Moneris Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the Moneris Add-On into your Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** Across the 5 product images and 2 guide visuals, Moneris exposes a three-field settings form (Key, Client Key, Client Secret Key) plus an activation switch under both Super Admin and Company Settings. Close review reveals notable UX and documentation gaps: there is no QA/Sandbox vs Production environment toggle, the form omits Moneris Checkout's widely used `Store ID` and `Checkout ID` parameters, the product page merges Company Payment Management copy under the 'Seamless Plan Payments' heading, and Step 6 mistakenly references 'online payments in various cryptocurrencies'.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Enter Required Details: | `moneris-dash1.webp` | moneris | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/moneris-dash/moneris-dash1.webp) |
| 2 | Enter Required Details: | `moneris-dash2.webp` | moneris | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/moneris-dash/moneris-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 12 February 2025 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v7.5** (May 13th 2026) [Updated]: Add-on : Moneris Updated
- **v5.9** (February 19th 2025) [Added]: Add-on : Moneris Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Align Credential Model with Moneris Checkout (Store ID, API Token, Checkout ID) & QA/Prod Toggle

Production Canadian merchants typically operate Moneris Checkout (`store_id`, `api_token`, `checkout_id`, `environment: qa|prod`) or Moneris Gateway OAuth with cached access tokens. Add an explicit QA/Production selector, align field labels with Moneris portal terminology, and cache OAuth tokens safely until expiry.

### 6.2 [Workflow & Automation] Add Moneris Vault Tokenization for Recurring SaaS Plans & Interac Debit Support

Enable Moneris Vault data keys so Canadian SaaS tenants can set up automated monthly subscription billing without re-entering cards, and explicitly handle Interac Debit/Online redirect confirmation flows for domestic Canadian payers.

### 6.3 [Security & Compliance] Enforce Moneris Checkout Hosted Tokenization & Receipt Inquiry Verification

Keep Dash SaaS within PCI SAQ-A by preloading Moneris Checkout hosted iframes and executing a mandatory server-side `receipt` API call using the returned ticket before fulfilling orders.

### 6.4 [UX & UI] Support Canadian Provincial Tax Breakdown (GST/HST/PST/QST) and Fix Misleading Copy

Pass itemized Canadian provincial tax fields into Moneris receipts for compliant customer billing, add a 'Test Moneris Auth' button, and remove the erroneous cryptocurrency claim from setup documentation.

### 6.5 [Master HRMS Integration] Canadian Multi-Province HRIS Billing & Bilingual EN/FR Receipt Sync

Integrate Moneris into Master HRMS for Canadian enterprises to collect CAD/USD HRIS tenant subscriptions, corporate training enrollments, and bilingual English/French (Quebec) tax-compliant payment receipts.
