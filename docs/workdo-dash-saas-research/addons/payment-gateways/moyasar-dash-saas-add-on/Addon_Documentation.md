# Moyasar — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/moyasar-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Moyasar – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Moyasar integration in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/moyasar-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Moyasar |
| **Documented Sections** | 23 |
| **Documentation Word Count** | 642 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Invoice, Retainer, Super Admin, LMS |
| **Detected UI Actions** | Generate |

---

## 2. End-to-End Functional Flow Explanation

Administrators purchase and activate the Moyasar Add-On (introduced v4.4, updated v7.4 and v8.2), sign up at dashboard.moyasar.com, and copy their Publishable API Key and Secret Key from Account Settings -> API Keys. In Dash SaaS, Super Admins and Company Admins open Settings -> Moyasar Settings, enable the Moyasar toggle, enter API Key and Secret Key, and save. When a tenant purchases a subscription plan or a customer checks out an invoice, retainer, booking, LMS course, or Beauty Spa Gift Card, Dash SaaS initializes Moyasar's payment form/checkout in SAR/KWD/USD, processes 3DS card or regional wallet authorization, verifies payment status server-side using the Secret Key, and automatically updates Dash SaaS ledgers and entitlements.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate Moyasar Add-On"] --> B["Toggle Enable Moyasar & Enter API Key + Secret Key in Settings"]
  B --> C["User Initiates Plan, Invoice, Retainer, Booking, or Spa Gift Card"]
  C --> D["Dash SaaS Converts Amount to Halalas/Subunits & Launches Moyasar Checkout"]
  D --> E["Customer Completes mada, Visa/Mastercard, Apple Pay, or STC Pay 3DS"]
  E --> F["Backend Queries Moyasar GET /v1/payments/ID Using Secret Key"]
  F -->|"status == paid"| G["Update Invoice/Retainer/Plan & Confirm Service or Gift Card"]
  F -->|"failed / initiated"| H["Reject Activation & Display Moyasar Decline Reason"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Moyasar API Key Configuration | Admin toggles Enable Moyasar, enters API Key and Secret Key in Settings -> Moyasar Settings, and clicks Save | Stores publishable pk_test_/pk_live_ API Key and secret sk_test_/sk_live_ Secret Key scoped to Super Admin or Company | Displays settings saved notice and exposes Moyasar on configured Plan, Invoice, Retainer, and Service checkouts |
| Checkout Form Launch | Customer clicks Pay with Moyasar on an Invoice, Retainer, Plan, Booking, LMS course, or Beauty Spa Gift Card | Converts SAR/USD to 2-decimal halalas/cents (or 3-decimal fils for KWD) and mounts Moyasar checkout with callback_url | Presents Moyasar checkout form supporting Saudi mada cards, Visa/Mastercard, Apple Pay, and STC Pay |
| Server-Side Secret Key Verification | Moyasar completes 3DS verification and redirects back with payment id and status | Calls GET https://api.moyasar.com/v1/payments/{id} using HTTP Basic Auth with Secret Key to verify status === 'paid' and exact amount/currency | Marks Dash invoice/retainer/plan Paid, unlocks service or Gift Card, and stores Moyasar payment UUID |
| 3DS Challenge Failure or Insufficient Funds | Saudi mada/card bank declines OTP or Moyasar returns status === 'failed' | Logs source.message decline reason and withholds plan/booking confirmation | Displays localized error message and allows buyer to re-attempt payment |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Countries: Saudi Arabia, Kuwait, United States, and More

Supported Currencies: SAR (Saudi Riyal), KWD (Kuwaiti Dinar), USD (United States Dollar), and More

### Benefits of Moyasar Payment Gateway


#### Advanced Payment Security

Moyasar protects every transaction with robust encryption and security protocols, ensuring that all payments processed within the platform remain safe, reliable, and fully secured against unauthorized access.

#### Flexible Payment Options

Customers can choose from a variety of payment methods including cards and bank transfers, giving businesses the ability to cater to different preferences and deliver a more convenient checkout experience.

#### Global Payment Reach

With support across Saudi Arabia, Kuwait, the United States, and beyond, Moyasar enables businesses to accept payments from a wide international customer base without geographical limitations.

#### Frictionless User Experience

Moyasar’s seamless integration ensures a smooth and intuitive payment journey for customers, minimizing drop-offs at checkout and contributing to higher satisfaction and improved transaction success rates.

#### Dependable Operational Reliability

Moyasar offers consistent uptime and responsive support, ensuring that payment operations run without interruption and businesses can always rely on a stable and efficient gateway experience.

### How to Access Moyasar Add-On?

1. Visit the WorkDo Dash website:Go to https://workdo.io/ to access the WorkDo Dash platform.
2. Navigate to Dash SaaS Add-Ons:Explore the “Dash SaaS Add-Ons” section on the website to discover available Add-Ons.
3. Discover Moyasar Add-On:Browse the list of available Add-Ons and find the “Moyasar Payment Gateway.”
4. Activate the Add-On:Click the “Activate” button next to the Moyasar Add-On to enable it for your WorkDo Dash account.

### Super Admin Settings

(Plan Purchase by the Company)

The Super Admin Settings are accessible only to the highest-level administrator. These settings allow the Super Admin to manage company-level subscriptions and payment configurations.

#### Key Capabilities:

- Purchase or upgrade company subscription plans
- Configure Moyasar API keys for plan payments
- Enable or disable Moyasar as a payment gateway

#### Configuration Path:

Super Admin Login → Settings → Moyasar Settings

### Company Settings

(Invoices, Retainer & Other Payments)

Company Settings allow organizations to configure Moyasar for receiving payments from customers across multiple modules.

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

Company Login → Settings → Moyasar Settings

#### Company-Level Capabilities:

- Configure Moyasar API keys
- Enable Moyasar for selected modules
- Accept online payments from customers
- Manage invoice, retainer, and service payments
- Handle tax, coupon, and discount calculations

### How to Generate Moyasar API Keys?

To integrate Moyasar into your (Product Name), follow the steps below:

#### 1. Register a Developer Account

Visit the Moyasar Portal: https://dashboard.moyasar.com/login/new Sign up or log in to your existing Moyasar account.

#### 2. Access Your API Credentials

After logging in, navigate to your account settings and locate the API Keys section. Copy your credentials for use in the configuration.

You will receive:

- API Key – Used for authenticating payment requests
- Secret Key – Used for secure server-side verification

#### 3. Configure Moyasar Gateway in (Product Name)


##### 1. Login to Admin Panel

Log in to your (Product Name) account using administrator credentials.

##### 2. Access Moyasar Settings

Navigate to the Settings section and select Moyasar Settings.

##### 3. Enter Required Details

Provide the following details carefully:

- Enable Moyasar – Toggle to activate the gateway
- API Key – Enter your Moyasar API Key
- Secret Key – Enter your Moyasar Secret Key

- **UI Screenshot:** `moyasar-dash1.webp` — Moyasar ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/moyasar-dash/moyasar-dash1.webp))

- **UI Screenshot:** `moyasar-dash2.webp` — Moyasar ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/moyasar-dash/moyasar-dash2.webp))

##### 4. Save Settings

Click Save to apply the configuration. Moyasar will now be active across all enabled modules.

This documentation provides a complete overview of the Moyasar Payment Gateway integration, covering its key benefits and step-by-step setup process. By integrating Moyasar, businesses operating across the Middle East and beyond can offer customers a secure, flexible, and locally relevant payment experience while keeping their financial workflows efficient and well-organized.

> [!NOTE]
> Note: The information provided in this documentation is intended for guidance purposes. Please ensure your Moyasar account and API credentials are handled securely to guarantee smooth and proper payment processing.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** Represented by 5 product images and 2 documentation screenshots, Moyasar Settings features an Enable Moyasar toggle plus API Key and Secret Key inputs without a separate Sandbox/Live mode switch (relying on pk_test_/sk_test_ vs. pk_live_/sk_live_ key prefixes). There is no Webhook Secret Token field or explicit STC Pay / Apple Pay domain verification helper in the UI.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 3. Enter Required Details | `moyasar-dash1.webp` | Moyasar | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/moyasar-dash/moyasar-dash1.webp) |
| 2 | 3. Enter Required Details | `moyasar-dash2.webp` | Moyasar | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/moyasar-dash/moyasar-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 16 July 2024 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v7.4** (April 21st 2026) [Updated]: Add-on : Moyasar Updated
- **v4.4** (July 19th 2024) [Added]: Add-on : Moyasar Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [UX & UI] Enable Native Saudi mada, STC Pay & Apple Pay Express Checkout + Arabic UI

Configure Moyasar Web Form v1.x with `methods: ['creditcard', 'stcpay', 'applepay']`, pass `language: 'ar'` for Arabic workspaces, and include an Apple Pay domain association file uploader in Moyasar Settings.

### 6.2 [Security & Compliance] Add Moyasar Webhook Secret Verification & Test/Live Credential Isolation

Add a Webhook Secret Token field to verify Moyasar payment_paid/payment_refunded webhooks (preventing loss of mobile STC Pay or 3DS completions when browsers close) and split Test vs. Live key slots.

### 6.3 [Architecture & API] Enforce KWD 3-Decimal Scaling & Add Moyasar Refunds/Void API

Ensure subunit calculation multiplies SAR/USD by 100 (halalas/cents) and KWD by 1000 (fils) dynamically, and integrate POST /v1/payments/{id}/refund and /void for automated spa/booking cancellations.

### 6.4 [Workflow & Automation] Leverage Moyasar Save-Card Tokenization for Recurring Saudi SaaS Subscriptions

Use Moyasar's card tokenization (`save_only` / token payments) to automate recurring monthly SAR plan billing and retainer auto-collections for Saudi corporate tenants.

### 6.5 [Master HRMS Integration] Link Moyasar SAR Settlements Directly to ZATCA Phase 2 Fatoora E-Invoicing

In Master HRMS for Saudi Arabia, attach Moyasar verified payment IDs, mada card fee breakdowns, and timestamps to ZATCA Phase 2 XML/QR invoices and corporate treasury cash books.
