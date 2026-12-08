# PayTabs — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/payment-gateway-paytabs/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | PayTabs – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to accept online payments securely with PayTabs in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/payment-gateway-paytabs/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=PayTab |
| **Documented Sections** | 19 |
| **Documentation Word Count** | 687 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Super Admin, Workflow, LMS |
| **Detected UI Actions** | Track, Generate |

---

## 2. End-to-End Functional Flow Explanation

After activating the paid PayTabs Add-On, merchants register on PayTabs, obtain their Profile ID and Server Key from the Developers portal, and select their business region code (ARE, SAU, OMN, EGY). Super Admins and Company Admins enter Profile ID, Server Key, and Region under Settings -> PayTabs Settings and save. When a tenant purchases a subscription plan or a customer checks out a booking, LMS course, or Beauty Spa Gift Card, Dash SaaS initiates a PayTabs Hosted Payment Page session routed to the regional endpoint, verifies the outcome via PayTabs Query API upon return, automatically updates module payment status, and confirms the booking or plan activation.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate PayTabs Add-On"] --> B["Enter Profile ID, Server Key & Region Code ARE/SAU/OMN/EGY"]
  B --> C["User Initiates Plan, Booking, LMS, or Spa Gift Card Payment"]
  C --> D["Dash SaaS Calls Regional PayTabs API to Create Hosted Payment Page"]
  D --> E["Customer Completes Visa, Mastercard, Regional Card, or Wallet Payment"]
  E --> F{"PayTabs Query API Verification Passed?"}
  F -->|"Authorized"| G["Sync Paid Status to Dash Module & Confirm Plan/Service"]
  F -->|"Declined or Mismatch"| H["Mark Transaction Failed & Prompt Retry"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Regional Credential Setup | Admin enters PayTab Profile ID, PayTab Server Key, selects PayTab Region (ARE/SAU/OMN/EGY), and saves | Maps selected region code to the corresponding regional PayTabs API base URL and stores encrypted credentials | Confirms configuration saved and enables PayTabs checkout option for the active scope |
| Hosted Payment Page Creation | Customer selects PayTabs on Plan Subscription, Booking, LMS, or Beauty Spa Gift Card checkout | Sends payment page creation request with cart_id, cart_currency, cart_amount, and callback/return URLs to regional PayTabs endpoint | Redirects customer browser to PayTabs' PCI-DSS compliant hosted checkout page |
| Query API Reconciliation | PayTabs redirects customer back with tranRef after card/wallet authorization | Calls PayTabs Transaction Query API using Server Key to validate response_status ('A' authorized) and amount integrity | Automatically reconciles order as Paid, activates tenant plan or confirms booking/Gift Card, and updates transaction log |
| Region Mismatch or Authorization Decline | Merchant configures wrong region code or issuing bank declines 3DS authentication | Receives API auth error or non-approved status from PayTabs Query API and halts fulfillment | Displays actionable payment failure banner without activating subscription or reservation |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Countries: United Arab Emirates, Saudi Arabia, Egypt, Oman, Jordan, Kuwait, Iraq

Supported Currencies: USD, EUR, GBP, AUD, CAD, JPY, INR, CNY, and other

### Benefits of PayTabs Payment Gateway

- Secure Transactions: PayTabs uses encrypted communication, PCI-DSS–compliant infrastructure, and advanced fraud prevention mechanisms to ensure all transactions are processed securely, protecting both merchants and customers.
- Multiple Payment Methods: Customers can make payments using Visa, Mastercard, regional payment methods, and supported wallets, offering flexibility and convenience across different regions and customer preferences.
- Automatic Payment Reconciliation: Payment statuses are automatically verified and updated within WorkDo Dash SaaS, reducing manual intervention and simplifying payment tracking across modules.
- Real-Time Payment Processing: Transactions are processed instantly via PayTabs’ hosted payment page, allowing immediate confirmation and smooth continuation of services or bookings.

### How to Access PayTabs Add-On?

- Visit WorkDo Website: Go to https://workdo.io/ and explore the available Dash SaaS Add-Ons.
- Discover PayTabs Add-On: Navigate to the “Dash SaaS Add-Ons” section and locate PayTabs Payment Gateway.
- Activate the Add-On: Click the Activate button to enable PayTabs for your WorkDo Dash account.

> [!NOTE]
> Note: PayTabs is a paid Add-On and must be purchased before use.

### How Does PayTabs Work?

PayTabs integrates seamlessly with WorkDo Dash SaaS through a secure, hosted payment page model. After activating the PayTabs Add-On and configuring the required credentials, businesses can accept online payments across multiple modules.

Key highlights of the integration:

- Payments are redirected to PayTabs’ secure hosted payment page
- Transactions are verified using PayTabs Query API
- Region-based API endpoints ensure accurate processing
- Payment status is automatically synced with Dash SaaS modules
- Centralized tracking of orders, bookings, and subscriptions

This integration ensures a reliable, compliant, and scalable payment experience for businesses operating in the Middle East and supported regions.

### Super Admin Settings

The Super Admin Settings are accessible only to the highest-level administrator and are primarily used for subscription plan payments.

Super Admin Capabilities:

- Purchase or upgrade company subscription plans
- Configure PayTabs credentials for plan payments
- Enable or disable PayTabs for subscription checkout

Configuration Path:

Super Admin Login → Settings → PayTabs Setting

### Company Settings

Company Settings allow organizations to configure PayTabs for accepting customer payments across supported modules.

#### Configuration Path:

Company Login → Settings → PayTabs Settings

#### Company-Level Capabilities:

- Configure PayTabs Profile ID, Server Key, and Region
- Accept online payments from customers
- Automatically verify and confirm transactions
- Track payment status per module
- Manage taxes, coupons, and discounts (where applicable)

#### Supported Modules Include:

- Plans
- Bookings
- Beauty Spa Management
- LMS
- Laundry Management
- Event Management
- Parking Management
- Hotel & Room Management
- More+

Each module follows its own workflow while using the centralized PayTabs integration for payment processing and verification.

### How to Generate PayTabs Credentials


#### 1. Register a Merchant Account

- Visit the official PayTabs website: https://www.paytabs.com
- Sign up and complete merchant onboarding.

#### 2. Access Your Credentials

After logging in:

- Go to the Developers section
- Copy your Profile ID and Server Key

#### 3. Identify Your Region

Select the correct region code based on your business location:

- ARE – United Arab Emirates
- SAU – Saudi Arabia
- OMN – Oman
- EGY – Egypt
- JOR – Jordan
- GLOBAL – Global

> [!NOTE]
> Note: PayTabs does not require sandbox/live mode switching. Transactions are processed automatically based on your account and selected region.

### Configure PayTabs Gateway in (Product Name)


#### Login to Admin Panel

Log in to your (Product Name) account with administrator credentials.

#### Access Payment Settings

Navigate to Settings → Payment Settings.

#### Set Up PayTabs Gateway

Scroll down to find the PayTabs Gateway option and open its configuration panel.

#### Enter Required Details

Provide the following information:

- PayTab Profile Id
- PayTab Server Key
- PayTab Region

- **UI Screenshot:** `paytabs-dash1.webp` — payment gateway paytabs ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/paytabs-dash/paytabs-dash1.webp))

- **UI Screenshot:** `paytabs-dash2.webp` — payment gateway paytabs ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/paytabs-dash/paytabs-dash2.webp))

#### Save Your Settings

Click Save to activate the PayTabs Payment Gateway within your platform.

Once saved, PayTabs becomes available as a payment option across all enabled modules.

This process will enable you to seamlessly integrate PayTabs as a payment gateway, allowing your users to make secure and efficient online payments in various cryptocurrencies.

> [!NOTE]
> Note: The PayTabs Add-On is a paid feature and is available only to users who have purchased it. By integrating PayTabs Add-On into your WorkDo Dash SaaS account, you enable a secure, region-focused, and reliable payment gateway that supports multi-module business operations and international transactions.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** Illustrated across 5 product screenshots and 2 doc images, the settings interface includes dedicated inputs for PayTab Profile ID, PayTab Server Key, and a PayTab Region selector (ARE, SAU, OMN, EGY) within Payment Settings. Notably, the closing paragraph of the vendor documentation contains a copy-paste defect falsely stating 'online payments in various cryptocurrencies', highlighting the need for accurate UI helper copy.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Enter Required Details | `paytabs-dash1.webp` | payment gateway paytabs | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/paytabs-dash/paytabs-dash1.webp) |
| 2 | Enter Required Details | `paytabs-dash2.webp` | payment gateway paytabs | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/paytabs-dash/paytabs-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 11 July 2023 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 2
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v5.7** (January 10th 2025) [Updated]: Add-on : PayTabs Updated

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Complete Region Map for All Documented MENA Countries (JOR, KWT, IRQ, GLOBAL)

Overview lists Jordan, Kuwait, and Iraq alongside UAE/Saudi/Oman/Egypt, yet setup step 3 only enumerates ARE, SAU, OMN, and EGY; add JOR, KWT, GLOBAL endpoint mappings and auto-validate Profile ID against the chosen regional cluster on save.

### 6.2 [Security & Compliance] Verify HMAC-SHA256 Signatures on PayTabs Server-to-Server IPN Callbacks

Supplement synchronous Query API checks on browser redirect with an asynchronous IPN callback handler verifying the PayTabs HMAC signature header using the Server Key so dropped mobile redirects still reconcile accurately.

### 6.3 [Workflow & Automation] Support PayTabs Tokenization & Recurring Agreements for Plan Renewals

Implement PayTabs Tokenization (tokenise parameter) and recurring agreement charges to automate monthly/annual tenant subscription renewals and retainer auto-debits in SAR/AED.

### 6.4 [UX & UI] Expose Arabic/English RTL Checkout Switching & Fix Boilerplate Copy

Pass the active Dash SaaS locale (ar/en) to PayTabs Hosted Payment Page so Gulf customers see native Arabic RTL checkout forms with mada/Apple Pay badges, and remove erroneous 'cryptocurrency' copy from onboarding docs/tooltips.

### 6.5 [Master HRMS Integration] Bind PayTabs Settlements to GCC VAT (ZATCA/FTA) Invoicing

In Master HRMS for Saudi Arabia and UAE tenants, link PayTabs verified transaction references and payment timestamps directly into ZATCA Phase 2 / UAE FTA compliant tax invoices and GL cash-clearing accounts.
