# Skrill — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/payment-gateway-skrill/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Skrill – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to accept secure online payments through Skrill in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/payment-gateway-skrill/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Skrill |
| **Documented Sections** | 20 |
| **Documentation Word Count** | 548 words |
| **Embedded Workflow Screenshots** | 1 images |
| **Cross-Module References** | Account, Super Admin |
| **Detected UI Actions** | Generate |

---

## 2. End-to-End Functional Flow Explanation

After activating the Skrill Add-On, administrators log into their Skrill merchant account (account.skrill.com) and review API guidelines at developer-psd2.skrill.com. In Dash SaaS, Super Admins navigate to Settings -> Skrill Settings and Companies navigate to Company Login -> Settings -> Skrill Settings, enter their Skrill Email ID, and save. When a tenant purchases a subscription plan or a customer pays for a company plan-linked service or Beauty Spa Gift Card, Dash SaaS calculates applicable taxes, coupons, and discounts, forwards the checkout payload to Skrill, processes the wallet/card/bank transaction, and confirms payment upon Skrill's response.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate Skrill Add-On in Dash SaaS"] --> B["Configure Skrill Merchant Email in Super Admin or Company Settings"]
  B --> C["User Initiates Plan Purchase or Tax/Coupon-Adjusted Service Checkout"]
  C --> D["Dash SaaS Calculates Tax, Coupons & Discounts and Builds Skrill Session"]
  D --> E["Redirect to Skrill Hosted Checkout for Wallet, Card, or Bank Payment"]
  E --> F{"Skrill Transaction Status Response"}
  F -->|"Processed / Paid"| G["Activate Plan or Confirm Service/Gift Card & Log Receipt"]
  F -->|"Failed / Cancelled"| H["Abort Activation & Return Customer to Checkout"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Merchant Email Configuration | Admin enters Skrill Email ID in Settings -> Skrill Settings and clicks Save | Stores pay_to_email merchant identifier for Super Admin or Company scope and toggles Skrill active | Displays saved confirmation and reveals Skrill as a selectable gateway on Plan checkout pages |
| Checkout Calculation & Redirect | Company purchases a plan or customer initiates payment with optional coupon code | Computes net subtotal after discounts and taxes, attaches transaction_id and return/status URLs, and initializes Skrill checkout | Redirects user to Skrill Quick Checkout showing Skrill Wallet login and card/local bank options |
| Payment Status Confirmation | Customer authorizes Skrill Wallet or card charge and Skrill returns processed status | Matches transaction_id with pending Dash SaaS order and records gross/net paid total | Transitions plan order to Paid, upgrades tenant entitlements, and displays receipt summary |
| Cancelled or Declined Wallet Transfer | Customer cancels on Skrill hosted page or lacks sufficient wallet balance | Receives cancel redirect or failed status and leaves Dash SaaS plan/order unactivated | Redirects back to Dash SaaS with payment cancelled warning so user can retry or choose another gateway |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Countries : United Kingdom, United States, Canada, Australia, United Arab Emirates, Germany, France, Spain, Italy, and More

Supported Currencies : USD, EUR, GBP, AUD, CAD, JPY, INR, CNY, and More

### Benefits of Skrill Payment Gateway


#### Wide Payment Method Acceptance

Skrill enables businesses to accept an extensive range of payment options, including credit cards, debit cards, bank transfers, and digital wallets, ensuring every customer can complete their transaction using the method they trust and prefer most.

#### Broad Multi-Currency Support

Skrill accommodates payments across a wide variety of currencies, making it an ideal solution for businesses operating in multiple countries and allowing transactions to be conducted smoothly in local currencies without friction.

#### Locally Preferred Payment Options

Skrill supports popular local payment methods across different regions, giving businesses the ability to cater directly to the payment preferences of their specific customer base and improve overall satisfaction.

#### Fast & Developer-Friendly Integration

Skrill provides well-documented APIs and accessible integration tools that allow development teams to embed payment functionality into websites and mobile applications quickly, minimizing technical complexity and reducing time to deployment.

### How to Access the Skrill Add-On?

Ready to enhance your online payment capabilities with Skrill? Follow these simple steps to get started:

1. Visit WorkDo Website:
2. Discover Skrill:
3. Activate the Add-On:

### Super Admin Settings

(Plan Purchase by the Company)

The Super Admin Settings are accessible only to the highest-level administrator. These settings allow the Super Admin to manage company-level subscriptions and payment configurations.

#### Key Capabilities:

- Purchase or upgrade company subscription plans
- Configure Skrill credentials for plan payments
- Enable or disable Skrill as a payment gateway

#### Configuration Path:

Super Admin Login → Settings → Skrill Settings

#### Company Settings

Company Settings allow organizations to configure Skrill for receiving payments from customers in the Plan module.

#### Configuration Path:

Company Login → Settings → Skrill Settings

#### Company-Level Capabilities:

- Configure Skrill credentials
- Enable Skrill for selected modules
- Accept online payments from customers
- Handle tax, coupon, and discount calculations

### How to Generate Skrill API Keys?


#### 1. Log In to the Skrill Portal:

- Click on the provided link to access the Skrill dashboard: https://account.skrill.com/wallet/account/login
- Log in using your credentials to access your Skrill account.

#### 2. Obtain API Key:

- Explore the Skrill API documentation by visiting: https://developer-psd2.skrill.com/
- Follow the guidelines provided in the documentation to generate your API key.

#### 3. Configure Skrill in (Product Name):

- Log in to your (Product Name) account as an administrator.
- Navigate to the settings page.

#### 4. Set Up Skrill Gateway:

- Keep scrolling until you find the “Skrill Payment Gateway” option.
- Click on the Skrill Payment Gateway to access its configuration settings.

#### 5. Enter Required Information:

Within the Skrill settings, enter the following key details:

- Skrill Email: Enter your Skrill Email ID

- **UI Screenshot:** `skrill-dash1.webp` — skrill ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/skrill-dash/skrill-dash1.webp))

#### 6. Save and Activate:

- After entering the necessary details, save the settings to activate the Skrill Payment Gateway within your (Product Name) platform.

This detailed documentation provides an overview of Skrill payment integration, its benefits, and the integration process. By integrating Skrill, businesses and organizations can offer their customers a secure and flexible payment experience while streamlining their payment processes.

> [!NOTE]
> Note : The Skrill Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the Skrill Add-On into your WorkDo Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions.


---

## 4. Visual Flow & Documentation Screenshot Inventory (1 screenshots)

> [!TIP]
> **Visual UX Review:** With a leaner asset footprint (4 product screenshots and 1 documentation screenshot vs. 5/2 on most peers), Skrill's settings UI is markedly minimal, exposing only a Skrill Email input field and enable toggle. Documentation reflects a narrower module list centered on Plan purchases and company plan services rather than full multi-vertical bookings/parking/laundry suites, though v8.2 added Beauty Spa Gift Card support.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 5. Enter Required Information: | `skrill-dash1.webp` | skrill | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/skrill-dash/skrill-dash1.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 25 May 2023 | **Last Update:** 29 May 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v7.6** (May 29th 2026) [Updated]: Add-on : Skrill Updated
- **v1.4** (Jul 11th 2023) [Added]: Payment Gateway Add-on : Skrill Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Require Skrill Secret Word & Validate md5sig/sha2sig Status Callbacks

Configuring only Skrill Email (pay_to_email) leaves status_url callbacks vulnerable to spoofing; add a Secret Word field in Skrill Settings and verify Skrill's SHA-2/MD5 signature (merchant_id + transaction_id + strtoupper(md5(secret_word)) + mb_amount + mb_currency + status) before granting plan access.

### 6.2 [Architecture & API] Add MQI Password for Server-Side Status Polling & Automated Refunds

Integrate Skrill's Merchant Query Interface (MQI) using an encrypted MQI password so Dash SaaS can verify uncertain pending transactions and issue refunds programmatically from the admin panel.

### 6.3 [Workflow & Automation] Align Module Parity Across Invoices, Bookings, LMS & Retainers

Expand Skrill checkout bindings beyond Plan/Gift Card modules to match peer gateways across Invoices, Retainers, LMS, Bookings, and Hotel Management, and enable Skrill On-Demand/Recurring billing for plan renewals.

### 6.4 [UX & UI] Add Sandbox Test Environment & Clearer API Docs Link

Documentation links to developer-psd2.skrill.com (Open Banking PSD2 portal) instead of Skrill Quick Checkout merchant guides; update inline help text and add a dedicated Skrill Test/Live account switch.

### 6.5 [Master HRMS Integration] Support Skrill Mass Payouts for Global Remote Contractors

In Master HRMS, pair Skrill inbound merchant collections with Skrill Automated Payments Interface (API) payouts to settle freelance/remote contractor stipends across 130+ countries directly into employee Skrill wallets.
