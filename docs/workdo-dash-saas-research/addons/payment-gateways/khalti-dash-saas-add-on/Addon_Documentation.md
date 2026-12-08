# Khalti — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/payment-gateway-khalti/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Khalti – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Khalti payment integration in Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/payment-gateway-khalti/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Khalti |
| **Documented Sections** | 21 |
| **Documentation Word Count** | 658 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Invoice, Retainer, Super Admin, LMS |
| **Detected UI Actions** | Generate |

---

## 2. End-to-End Functional Flow Explanation

Administrators activate the Khalti Add-On, retrieve their Public Key and Secret Key from the Khalti merchant dashboard (khalti.com/payment-gateway/), and save them under Super Admin Settings -> Khalti Settings or Company Login -> Settings -> Khalti Settings. When a customer pays a SaaS plan, sales invoice, retainer advance, booking, spa gift card, or LMS course, Dash SaaS initiates a Khalti payment session in NPR. The payer authenticates via Khalti Wallet MPIN/OTP, E-banking, or SCT card; upon callback, Dash SaaS verifies the transaction using the Secret Key, marks the Invoice/Retainer/Booking as Paid, and updates company receivables.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate Khalti Add-On"] --> B["Save Khalti Public Key and Secret Key"]
  B --> C["Customer Selects Khalti on Plan, Invoice, or Retainer"]
  C --> D["Initiate Khalti Checkout Session in NPR"]
  D --> E["Payer Authenticates via Wallet, E-Banking, or SCT Card"]
  E --> F{"Server-Side Khalti Verification Passed?"}
  F -->|"Completed"| G["Post Payment to Invoice, Retainer, Plan, or LMS"]
  F -->|"Failed or Pending"| H["Retain Unpaid Balance and Notify Payer"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Khalti Key Configuration | Super Admin or Company Admin saves Khalti Public Key and Secret Key | Persists tenant-level keys and registers Khalti across Plan, Invoice, Retainer, and service checkout screens | Displays saved confirmation and activates Khalti payment button for customer checkouts |
| Invoice & Retainer Checkout Initiation | Client clicks Pay via Khalti on a Dash SaaS Invoice, Retainer, Booking, or Beauty Spa Gift Card | Converts NPR amount to paisa units, attaches order/invoice metadata, and initializes Khalti checkout flow | Opens Khalti payment portal displaying Khalti Wallet, E-banking, and SCT card tabs |
| Server-Side Payment Verification | Customer completes Khalti OTP/MPIN authorization and returns to Dash SaaS callback | Backend verifies transaction token/pidx and exact NPR amount against Khalti API using Secret Key | Marks Invoice or Retainer as Paid (or partially paid), logs transaction ID, and issues payment receipt |
| Plan Upgrade Fulfillment | Company Admin pays platform subscription via Super Admin Khalti gateway | Verifies Khalti settlement and updates company subscription package and expiry timestamp | Activates upgraded plan features immediately and records receipt in Plan Order history |
| Verification Mismatch or Cancelled Wallet Auth | Payer cancels OTP or verification lookup returns non-Completed status or mismatched paisa amount | Rejects fulfillment and logs discrepancy alert for fraud review | Displays transaction-unverified error while keeping invoice/retainer balance open |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

- Supported Countries : Nepal
- Supported Currency : NPR (Nepalese Rupee)

### Benefits of Khalti Payment Gateway


#### Strong Regional Presence

Khalti is a well-established payment solution serving businesses across Nepal and the broader South Asian region, making it an ideal choice for merchants looking to connect with a localized and regionally familiar customer base.

#### Flexible Multi-Currency Transactions

Khalti’s ability to handle transactions across multiple currencies makes it a practical option for businesses catering to customers from different countries, removing complexity from cross-border payment processing.

#### Diverse Payment Method Support

Customers can complete payments through E-banking, SCT cards, and a range of locally preferred payment methods, giving merchants the ability to accommodate various user preferences and improve transaction completion rates.

#### Robust Fraud Prevention & Security

Khalti employs strong security measures to detect and prevent fraudulent transactions, providing both businesses and their customers with a reliable and well-protected payment environment they can trust with confidence.

### How to Access Khalti Add-On?

Ready to enhance your online payment capabilities with Khalti? Follow these simple steps to get started:

1. Visit WorkDo Website: Head over to https://workdo.io/ and explore the extensive range of Dash SaaS Add-Ons.
2. Discover Khalti: Navigate to the “Dash SaaS Add-Ons” section and locate the “Khalti Add-On”.
3. Activate the Add-On: Click the “Activate” button next to the Khalti Add-On to enable it for your WorkDo Dash account.

### How does Khalti work?

Khalti operates as a versatile payment gateway that seamlessly integrates with your online platform. Customers can choose their preferred payment method, and Khalti securely manages the payment transaction with a strong focus on security and dependability. The platform is designed with a user-friendly interface and is backed by a responsive customer support team, ensuring a reliable and smooth payment experience and making it a trusted and favored choice for both merchants and customers.

### Super Admin Settings

(Plan Purchase by the Company)

The Super Admin Settings are accessible only to the highest-level administrator. These settings allow the Super Admin to manage company-level subscriptions and payment configurations.

#### Key Capabilities:

- Purchase or upgrade company subscription plans
- Configure Khalti API keys for plan payments
- Enable or disable Khalti as a payment gateway

#### Configuration Path:

Super Admin Login → Settings → Khalti Settings

### Company Settings

(Invoices, Retainer & Other Payments)

Company Settings allow organizations to configure Khalti for receiving payments from customers across multiple modules.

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

Company Login → Settings → Khalti Settings

#### Company-Level Capabilities:

- Configure Khalti API credentials
- Enable Khalti for selected modules
- Accept online payments from customers
- Manage invoice, retainer, and service payments
- Handle tax, coupon, and discount calculations

### How to Generate Khalti API Keys?

To integrate Khalti into your (Product Name), follow the steps below:

#### 1. Generate API Key:

- Log in to your Khalti account or create one if you don’t have an account yet.
- Obtain comprehensive information about Khalti.
- To learn how to generate the secret key, you can follow this link: https://khalti.com/payment-gateway/

#### 2. Configure Khalti Gateway:

- Log in to your account with administrator credentials.
- Navigate to the settings page.

#### 3. Set Up Khalti Gateway:

- Scroll down the page until you find the Khalti Gateway option.
- Click on the Khalti Gateway to access its configuration settings.

#### 4. Enter Required Details:

In the settings, provide the following essential details:

- Khalti Public Key.
- Khalti Secret Key.

- **UI Screenshot:** `khalti-dash1.webp` — khalti ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/khalti-dash/khalti-dash1.webp))

- **UI Screenshot:** `khalti-dash2.webp` — khalti ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/khalti-dash/khalti-dash2.webp))

#### 5. Save Your Settings:

- After entering the necessary details, save the settings to activate the Khalti Payment Gateway within your platform.

This detailed documentation overviews Khalti Payment Integration, its benefits, and the integration process. By integrating Khalti, businesses and organizations can offer their customers a secure and flexible payment experience while streamlining their payment processes.

> [!NOTE]
> Note: The Khalti Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the Khalti Add-On into your WorkDo Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** The 5 product images and 2 documentation visuals show a focused two-input Khalti Settings form (Public Key and Secret Key) under both Super Admin and Company Settings, plus customer checkout views integrated into Invoices, Retainers, Plans, and service bookings. Because the form exposes both Public Key and Secret Key without a Sandbox/Live toggle, it reflects Khalti's older Web Checkout widget pattern rather than the newer ePayment API v2 (`pidx` lookup) structure, and docs briefly overstate multi-currency support despite the Overview restricting currency to NPR.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 4. Enter Required Details: | `khalti-dash1.webp` | khalti | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/khalti-dash/khalti-dash1.webp) |
| 2 | 4. Enter Required Details: | `khalti-dash2.webp` | khalti | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/khalti-dash/khalti-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 29 December 2023 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v7.4** (April 21st 2026) [Updated]: Add-on : Khalti Updated
- **v3.3** (January 11th 2024) [Added]: Add-on : Khalti Payment Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Migrate from Legacy Public/Secret Widget to Khalti ePayment API v2 (pidx)

Khalti deprecated its legacy Public-Key Web Checkout in favor of ePayment API v2 (`/api/v2/epayment/initiate/` and `/api/v2/epayment/lookup/`). Upgrade the adapter to support API v2 with a dedicated Sandbox (`a.khalti.com`) vs Production (`khalti.com`) switch.

### 6.2 [Security & Compliance] Enforce Strict Paisa Integer Conversion and Server Lookup Validation

Always multiply NPR amounts by 100 into integer paisa, verify `status === 'Completed'` AND `total_amount === expectedPaisa` via server-side `/epayment/lookup/`, and reject any callback relying solely on query-string parameters.

### 6.3 [Workflow & Automation] Add Scheduled Re-Query Job for Abandoned Mobile Wallet Redirects

Nepali mobile users frequently close the browser after approving payment inside the Khalti app. Poll pending `pidx` records for 30 minutes via background worker so paid Invoices and Retainers auto-reconcile without manual finance tickets.

### 6.4 [UX & UI] Support Partial Retainer/Invoice Payments & Khalti Fee Transparency

Allow customers paying large Dash SaaS Invoices or Retainers via Khalti to make split installment payments within Nepal Rastra Bank (NRB) per-transaction wallet limits and clearly display applicable NPR transaction caps at checkout.

### 6.5 [Master HRMS Integration] Nepali Employee Training Billing, Advance Recovery & IRD Ledger Integration

Integrate Khalti ePayment v2 into Master HRMS for Nepali employers to collect LMS exam/certification fees, reconcile employee salary-advance repayments, and emit Nepal IRD-compliant VAT receipts linked to the HRMS accounting ledger.
