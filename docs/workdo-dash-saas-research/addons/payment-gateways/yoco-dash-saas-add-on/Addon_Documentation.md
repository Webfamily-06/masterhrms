# Yoco — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/yoco-add-on-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Yoco – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Yoco payment integration in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/yoco-add-on-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Yoco |
| **Documented Sections** | 23 |
| **Documentation Word Count** | 617 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Super Admin, LMS |
| **Detected UI Actions** | Pay, Generate |

---

## 2. End-to-End Functional Flow Explanation

Administrators activate the Yoco Add-On, retrieve their Public Key (client-side) and Secret Key (server-side verification) from the Yoco Developer Portal (developer.yoco.com/online/resources/integration-keys/), and enter them alongside the Enable Yoco switch in Super Admin Settings -> Yoco Settings or Company Login -> Settings -> Yoco Settings. At checkout for a plan, booking, spa gift card, or LMS course, Dash SaaS initializes a ZAR payment session via Yoco's API and presents the Yoco card/Apple Pay checkout experience. Once Yoco authorizes and confirms the charge using the Secret Key, Dash SaaS marks the order Paid in real time and unlocks the purchased service or subscription.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate Yoco Add-On"] --> B["Toggle Enable Yoco and Save Public and Secret Keys"]
  B --> C["Customer Selects Yoco at ZAR Checkout"]
  C --> D["Create Yoco Checkout Session in ZAR Cents"]
  D --> E["Payer Completes Visa, Mastercard, or Apple Pay 3DS"]
  E --> F{"Yoco Webhook or Server Verification Succeeded?"}
  F -->|"Succeeded"| G["Confirm Plan, LMS, Booking, or Spa Gift Card"]
  F -->|"Failed or Cancelled"| H["Return to Checkout and Display Error Banner"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Yoco Credential Activation | Admin enables Yoco toggle and submits Public Key and Secret Key under Yoco Settings | Stores tenant-level Yoco keys and registers Yoco across enabled South African checkout modules | Confirms settings save and renders Yoco payment tab for ZAR transactions |
| Checkout Session Creation | Customer clicks Pay with Yoco on a Plan, Booking, Beauty Spa Gift Card, or LMS invoice | Converts ZAR total to integer cents, attaches success/cancel URLs and metadata, and calls Yoco Checkout API with Bearer Secret Key | Opens Yoco hosted checkout / card & Apple Pay payment interface |
| Payment Authorization & Ledger Sync | Customer completes 3D Secure card or Apple Pay authentication | Validates payment completion via server-side Secret Key verification and reconciles checkout ID | Updates Dash SaaS payment status to Paid in real time and confirms booking, course, or plan upgrade |
| Minimum Amount or 3DS Failure | Transaction amount falls below Yoco R2.00 (200 cents) minimum or 3DS authentication fails | Catches Yoco API 400/declined response and leaves order unpaid | Displays actionable checkout error prompting customer to retry with another card |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Countries: South Africa

Supported Currencies: ZAR (South African Rand)

### Benefits of Yoco Payment Gateway


#### Versatile Payment Acceptance

Yoco empowers businesses to accept a wide range of payment methods including Visa, Mastercard, and Apple Pay, both online and in-store, giving customers the flexibility to pay however they prefer.

#### Hassle-Free Setup

Getting started with Yoco requires minimal technical knowledge, making it an ideal choice for startups, small businesses, and merchants looking to begin accepting payments quickly and confidently.

#### No Fixed Monthly Costs

Yoco operates on a transaction-based pricing model with no monthly fees or hidden charges, allowing businesses to manage costs more effectively and only pay when they earn.

#### Fast Fund Transfers

Merchants receive their earnings directly into their bank accounts within one to two business days, ensuring consistent and predictable cash flow for everyday business operations.

#### End-to-End Payment Security

Every transaction processed through Yoco is protected with advanced encryption technology, reducing fraud risks and giving both merchants and customers complete confidence in every payment.

### How to Access Yoco Add-On?

Ready to enhance your online payment capabilities with Yoco? Follow these simple steps to get started:

- Visit WorkDo Website:Head over to workdo.io and explore the extensive range of Dash SaaS Add-Ons.
- Discover Yoco:Navigate to the “Dash SaaS Add-Ons” section and locate the “Yoco Add-On”.
- Activate the Add-On:Click the “Activate” button next to the Yoco Add-On to enable it for your WorkDo Dash account.

### Super Admin Settings

(Plan Purchase by the Company)

The Super Admin Settings are accessible only to the highest-level administrator. These settings allow the Super Admin to manage company-level subscriptions and payment configurations.

#### Key Capabilities:

- Purchase or upgrade company subscription plans
- Configure Yoco API keys for plan payments
- Enable or disable Yoco as a payment gateway

#### Configuration Path:

Super Admin Login → Settings → Yoco Settings

### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

Company Settings allow organizations to configure Yoco for receiving payments from customers across multiple modules.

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

Company Login → Settings → Yoco Settings

#### Company-Level Capabilities:

- Configure Yoco API keys
- Enable Yoco for selected modules
- Accept online payments from customers
- Manage service and booking payments
- Handle tax, coupon, and discount calculations

### How to Generate Yoco API Keys?

To integrate Yoco into your (Product Name), follow the steps below:

#### 1. Generate API Keys

Visit the Yoco Developer Portal: https://developer.yoco.com/online/resources/integration-keys/ Log in or create a Yoco account and retrieve your credentials.

You will receive:

- Public Key – Used for client-side integration
- Secret Key – Used for server-side payment verification

#### 2. Configure Razorpay Gateway in (Product Name)


##### 1. Login to Admin Panel

Log in to your (Product Name) account using administrator credentials.

##### 2. Access Yoco Settings

Navigate to the Settings section and select Yoco Settings.

##### 3. Open Yoco Gateway Settings

Scroll down to find the Yoco Payment Gateway option and click to configure it.

##### 4. Enter Required Details

Provide the following details carefully:

- Enable Yoco – Toggle to activate the gateway
- Public Key – Enter your Yoco Public Key
- Secret Key – Enter your Yoco Secret Key

- **UI Screenshot:** `yoco-dash1.webp` — Yoco Settings ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoco-dash/yoco-dash1.webp))

- **UI Screenshot:** `yoco-dash2.webp` — Yoco Configuration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoco-dash/yoco-dash2.webp))

##### 5. Save Settings

Click Save to apply the configuration. Yoco will now be active across all enabled modules.

This documentation provides a complete overview of the Yoco Payment Gateway integration, covering its key benefits and step-by-step setup process. By integrating Yoco, businesses operating in South Africa can offer customers a secure, fast, and flexible payment experience while keeping their financial operations smooth and well-organized.

> [!NOTE]
> Note: The information provided in this documentation is intended for guidance purposes. Please ensure your Yoco account and API credentials are handled securely to guarantee smooth and proper payment processing.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** The 5 product showcase images and 2 guide visuals show a straightforward settings form with an Enable Yoco toggle, Public Key, and Secret Key mirrored across Super Admin and Company Settings. Two notable artifacts appear in the documentation: Step 2's heading erroneously reads 'Configure Razorpay Gateway in (Product Name)' (copy-paste error), and the UI relies on key prefixes (`sk_test_` vs `sk_live_`) without displaying an explicit Sandbox/Live badge or registering Yoco Checkout API webhooks.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 4. Enter Required Details | `yoco-dash1.webp` | Yoco Settings | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoco-dash/yoco-dash1.webp) |
| 2 | 4. Enter Required Details | `yoco-dash2.webp` | Yoco Configuration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoco-dash/yoco-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 11 July 2025 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v7.3** (April 3rd 2026) [Updated]: Add-on : Yoco Updated
- **v6.5** (July 14th 2025) [Added]: Add-on : Yoco Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Auto-Register Yoco Checkout Webhooks & Verify Svix HMAC Signatures

Modern Yoco Checkout API (`payments.yoco.com/api/checkouts`) delivers asynchronous `payment.succeeded` webhooks signed via `webhook-id`, `webhook-timestamp`, and `webhook-signature` headers. Auto-register the tenant webhook via `/api/webhooks`, store the returned signing secret encrypted, and verify HMAC signatures on every event.

### 6.2 [UX & UI] Auto-Detect sk_test_ vs sk_live_ Key Mode & Fix Razorpay Copy-Paste Heading

Inspect key prefixes (`pk_test_`/`sk_test_` vs `pk_live_`/`sk_live_`) on input to render an unmistakable Sandbox vs Live status badge, prevent mixing test public keys with live secret keys, and correct the 'Configure Razorpay Gateway' heading.

### 6.3 [Workflow & Automation] Integrate Yoco Refunds API with Idempotency Keys & R2 Minimum Guard

Expose one-click full/partial refunds (`POST /api/checkouts/{id}/refund`) with UUID `Idempotency-Key` headers for Beauty Spa and Booking cancellations, and validate `amount >= 200` cents (R2.00 ZAR) before calling Yoco.

### 6.4 [Architecture & API] Align Adapter Fully with Yoco Checkout API v1 (Deprecating Legacy Inline SDK)

Yoco deprecated its legacy client-side Public Key Inline SDK in favor of server-initiated Checkout API v1 using Bearer Secret Keys. Make Public Key optional for legacy fallback while defaulting new tenants to Checkout API v1 with Apple Pay and Instant EFT support.

### 6.5 [Master HRMS Integration] South African SME HRIS Subscription Checkout & Employee Perk Store Billing

Integrate Yoco Checkout into Master HRMS for South African SMEs to pay monthly HRIS workspace subscriptions in ZAR, collect employee merchandise/training fees via Apple Pay or card, and match 1-2 day bank settlements to accounting journals.
