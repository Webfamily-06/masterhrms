# Paytm — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/payment-gateway-paytm/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Paytm – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to accept secure online payments through Paytm in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/payment-gateway-paytm/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Paytm |
| **Documented Sections** | 20 |
| **Documentation Word Count** | 570 words |
| **Embedded Workflow Screenshots** | 1 images |
| **Cross-Module References** | Account, Super Admin |
| **Detected UI Actions** | Pay, Generate |

---

## 2. End-to-End Functional Flow Explanation

Administrators activate the Paytm Add-On, sign in at dashboard.paytm.com under Developer Settings -> API Keys to choose Staging or Production credentials, and copy their Merchant ID, Merchant Key, and Industry Type. They configure these credentials in Super Admin Login -> Settings -> Paytm Settings or Company Login -> Settings -> Paytm Settings and save. When a user pays for a SaaS subscription plan, company service, or Beauty Spa Gift Card, Dash SaaS calculates taxes, coupons, and discounts, signs a Paytm payment request, redirects/launches Paytm checkout (UPI/Wallet/Card/BNPL/EMI), verifies the callback transaction status, and updates the order ledger with real-time payment confirmation.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate Paytm Add-On"] --> B["Configure Merchant ID, Merchant Key & Industry Type in Settings"]
  B --> C["User Initiates Plan or Service Checkout with Tax & Coupon Calc"]
  C --> D["Dash SaaS Generates Signed Paytm Transaction Token"]
  D --> E["Customer Pays via UPI, Paytm Wallet, Card, Postpaid BNPL, or EMI"]
  E --> F{"Paytm Checksum & Order Status Verification"}
  F -->|"TXN_SUCCESS"| G["Activate Plan or Confirm Gift Card/Service & Log Transaction"]
  F -->|"TXN_FAILURE / PENDING"| H["Halt Activation & Show Payment Status Error"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Paytm Credential Configuration | Admin enters Merchant ID, Merchant Key, and Industry Type in Paytm Settings and clicks Save | Stores Paytm merchant credentials in Super Admin or Company settings storage and activates the gateway | Displays saved confirmation and surfaces Paytm on eligible Plan and Gift Card checkout pages |
| Checksum & Checkout Initiation | User selects Paytm at checkout after applying optional coupons and tax rules | Generates unique ORDER_ID, computes Paytm checksum signature using Merchant Key, and opens Paytm payment flow | Presents Paytm payment screen with UPI apps, Paytm Wallet, Net Banking, Postpaid, and EMI tabs |
| Transaction Verification | Paytm returns signed callback response after customer completes UPI or wallet payment | Verifies Paytm checksum hash and confirms TXN_SUCCESS status against Paytm Transaction Status API | Marks Dash SaaS order Paid, activates tenant plan or Gift Card, and writes transaction ID into payment history |
| Pending / Declined UPI or Wallet Transfer | UPI payment times out or Paytm returns TXN_FAILURE / PENDING | Prevents plan/service activation and preserves pending transaction reference for status re-check | Displays failure/pending alert so user can retry or verify bank debit status |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Country : India, United States, Eurozone Countries, and Kuwait

Supported Currencies : INR, USD, EUR, KWD

### Benefits of Paytm Payment Gateway


#### Massive Customer Base Accessibility

Paytm is one of India’s most widely used digital payment platforms, giving businesses instant access to a vast and diverse user base spanning both urban and rural regions across the country.

#### Extensive Payment Method Flexibility

Paytm supports an impressive range of payment options, including digital wallets, UPI, credit and debit cards, net banking, Paytm Postpaid (Buy Now Pay Later), and EMI plans, ensuring every customer can pay in the way that suits them best.

#### Fast & Reliable Merchant Settlements

Paytm delivers quick and direct settlements into merchant bank accounts, helping businesses maintain healthy cash flow and reducing the wait time between transaction completion and fund availability.

#### International Payment Acceptance

Through Paytm’s international payment gateway, Indian merchants can accept payments in over 95 currencies from customers around the world, making it a strong choice for businesses with a global customer reach.

#### Advanced Security & Fraud Prevention

Paytm employs robust encryption standards and intelligent fraud detection mechanisms to protect every transaction, significantly reducing chargeback risks and maintaining a secure payment environment for both merchants and customers.

### How to Access Paytm Add-On?

Ready to enhance your online payment capabilities with Paytm? Follow these simple steps to get started:

1. Visit WorkDo Website:
2. Discover Paytm:
3. Activate the Add-On:

#### Super Admin Settings

(Plan Purchase by the Company)

The Super Admin Settings are accessible only to the highest-level administrator. These settings allow the Super Admin to manage company-level subscriptions and payment configurations.

#### Key Capabilities:

- Purchase or upgrade company subscription plans
- Configure Paytm API credentials for plan payments
- Enable or disable Paytm as a payment gateway

#### Configuration Path:

Super Admin Login → Settings → Paytm Settings

### Company Settings

Company Settings allow organizations to configure Paytm for receiving payments from customers in the Plan module.

#### Configuration Path:

Company Login → Settings → Paytm Settings

#### Company-Level Capabilities:

- Configure Paytm API credentials
- Enable Paytm for selected modules
- Accept online payments from customers
- Handle tax, coupon, and discount calculations

### How to Generate Paytm API Keys?

To integrate Paytm into your (Product Name), follow the steps below:

#### 1. Generate API Key

- Go to https://dashboard.paytm.com/
- Sign in with your business account.
- Navigate to “Developer Settings” or “API Keys”
- Select Staging (for testing) or Production environment.
- Copy the Merchant ID (MID) and Merchant Key.
- Optional: You may also need Website, Industry Type, and Channel ID (usually WEB).

#### 2. Configure Paytm Gateway:

- Log in to your account with administrator credentials.
- Navigate to the settings page.

#### 3. Set Up Paytm Gateway:

- Scroll down the page until you find the Paytm Gateway option.
- Click on the Paytm Gateway to access its configuration settings.

#### 4. Enter Required Details:

In the settings, provide the following essential details:

- Merchant ID
- Merchant Key
- Industry Type

- **UI Screenshot:** `paytm-dash1.webp` — paytm ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/paytm-dash/paytm-dash1.webp))

#### 5. Save Your Settings:

- After entering the necessary details, save the settings to activate the Paytm Payment Gateway within your platform.
- This detailed documentation provides an overview of Paytm Payment Integration, its benefits, and the integration process. By integrating Paytm, businesses and organizations can offer their customers a secure and flexible payment experience while streamlining their payment processes.

> [!NOTE]
> Note : The Paytm Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the Paytm Add-On into your WorkDo Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions.


---

## 4. Visual Flow & Documentation Screenshot Inventory (1 screenshots)

> [!TIP]
> **Visual UX Review:** With 4 product images and 1 doc screenshot, Paytm shares the leaner documentation footprint seen in Skrill—focusing primarily on Plan module billing and company plan services rather than enumerating Parking/Laundry/Hotel modules in its docs (though v7.6 and v8.2 updated it including Gift Cards). The Settings form captures Merchant ID, Merchant Key, and Industry Type, notably omitting explicit Staging/Production environment, Website Name (`WEBSTAGING`/`DEFAULT`), and Channel ID inputs.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 4. Enter Required Details: | `paytm-dash1.webp` | paytm | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/paytm-dash/paytm-dash1.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 25 May 2023 | **Last Update:** 29 May 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v7.6** (May 29th 2026) [Updated]: Add-on : Paytm Updated
- **v1.3** (Jun 30th 2023) [Added]: Payment Gateway Add-on : Paytm Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Add Explicit Staging/Production Mode, Website & Channel ID Configuration

Paytm's Initiate Transaction API requires explicit Website (`WEBSTAGING` vs. `DEFAULT`), Channel ID (`WEB`/`WAP`), and Staging vs. Production host URLs; expose these fields in Paytm Settings instead of hardcoding defaults that break production cutovers.

### 6.2 [Security & Compliance] Mandate Server-to-Server Order Status API Verification & Webhook Checksums

Validate CHECKSUMHASH via Paytm's official AES/SHA-256 checksum library AND execute a server-to-server call to Paytm's /v3/order/status endpoint before marking plans Paid, plus add a webhook handler for delayed UPI PENDING->SUCCESS transitions.

### 6.3 [Workflow & Automation] Adopt Paytm Subscriptions API (UPI AutoPay / Card SI) for SaaS Renewals

Enable recurring mandates via Paytm Subscriptions API so Indian SaaS tenants automatically renew monthly/annual WorkDo plans in compliance with RBI e-Mandate pre-debit notification rules.

### 6.4 [UX & UI] Upgrade to Paytm JS Checkout Modal & Expand Company Module Coverage

Embed Paytm's JS Checkout overlay for zero-redirect UPI QR scanning and bring module parity across Invoices, Bookings, LMS, and Hotel Management alongside existing Plan and Beauty Spa Gift Card flows.

### 6.5 [Master HRMS Integration] Integrate Paytm Payouts & GST-Compliant Tax Receipts for Indian Employers

In Master HRMS, pair inbound Paytm collections (capturing merchant GSTIN and settlement UTRs) with Paytm Payouts API to disburse employee travel advances, meal allowances, and contractor payouts instantly to UPI/bank accounts.
