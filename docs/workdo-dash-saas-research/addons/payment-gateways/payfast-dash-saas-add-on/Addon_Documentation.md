# Payfast — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/payment-gateway-payfast/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | PayFast – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to accept secure online payments through PayFast in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/payment-gateway-payfast/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Payfast |
| **Documented Sections** | 13 |
| **Documentation Word Count** | 633 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Retainer, Super Admin, LMS |
| **Detected UI Actions** | Generate |

---

## 2. End-to-End Functional Flow Explanation

Administrators purchase and activate the PayFast Add-On, obtain Sandbox or Live Merchant ID and Merchant Key from the Payfast developer portal, and configure them under Settings -> Payment Settings -> PayFast Gateway for either Super Admin or Company scope. When a South African company upgrades a subscription plan or a customer settles a retainer, booking, LMS course, or Beauty Spa Gift Card, Dash SaaS submits a signed ZAR checkout form to Payfast's hosted engine. The customer pays via Instant EFT, card, or Masterpass, Payfast transmits confirmation/ITN back to Dash SaaS, and the platform reconciles the payment record and activates the plan or customer booking immediately.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate PayFast Add-On"] --> B["Configure Sandbox/Live Mode, Merchant ID & Merchant Key"]
  B --> C["User Initiates ZAR Plan, Retainer, Booking, LMS, or Spa Gift Card"]
  C --> D["Dash SaaS Submits Checkout Form to PayFast Hosted Engine"]
  D --> E["Customer Completes Instant EFT, Card, or Masterpass Payment"]
  E --> F{"PayFast ITN / Confirmation Reconciliation"}
  F -->|"Complete"| G["Update Payment Record & Confirm Plan, Retainer, or Booking"]
  F -->|"Cancelled or Failed"| H["Keep Order Pending & Display Payment Retry Screen"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Payfast Credential Configuration | Admin selects Sandbox or Live mode, enters Merchant ID and Merchant Key, and clicks Save | Points gateway endpoints to sandbox.payfast.co.za or www.payfast.co.za and stores merchant credentials | Confirms PayFast activation and makes ZAR PayFast checkout available in enabled modules |
| Hosted ZAR Checkout Launch | Customer chooses PayFast at Plan, Retainer, Booking, LMS, or Beauty Spa Gift Card checkout | Formats ZAR amount, merchant_id, merchant_key, item_name, and return/cancel/notify URLs for PayFast redirect | Redirects customer to PayFast hosted checkout presenting Instant EFT, Card, and Masterpass payment tabs |
| Automatic Reconciliation | PayFast confirms successful Instant EFT or card settlement via notify/return flow | Validates payment completion against Dash SaaS order/retainer ID and posts ledger update | Marks order Paid, unlocks tenant plan or confirms service/Gift Card booking, and generates confirmation receipt |
| Checkout Cancellation / Bank Decline | Customer cancels Instant EFT banking flow or card 3DS check fails | Handles cancel_url return without altering subscription or retainer balances | Returns user to Dash SaaS checkout with clear cancellation message and retry option |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported County: South Africa

Supported Currency: (ZAR)

### Benefits Of PayFast Payment Gateway

- Secure Transactions: PayFast uses encrypted technology and fraud prevention systems to ensure safe and secure transactions, giving both merchants and customers peace of mind.
- Multiple Payment Methods: Customers can pay using mobile money (EcoCash, OneMoney), Visa/Mastercard, and more, offering flexibility and convenience for various user preferences.
- Automatic Payment Reconciliation: Payment statuses are automatically updated in systems like Dash SaaS, minimizing manual intervention and reducing administrative overhead.
- Real-Time Payment Processing: Transactions are processed instantly, enabling fast payment confirmation and reducing delays in order fulfillment or service delivery.

### How To Access PayFast Add-On?

Ready to enhance your online payment capabilities with PayFast? Follow these simple steps to get started:

- Visit WorkDo Website: Head over to https://workdo.io/ and explore the extensive range of Dash SaaS Add-Ons.
- Discover Payfast: Navigate to the “Dash SaaS Add-Ons” section and locate the “PayFast Add-On”.
- Activate the Add-On: Click the “Activate” button next to the PayFast Add-On to enable it for your WorkDo Dash account.

### How Does PayFast Work?

PayFast integrates with Dash SaaS to provide a secure and user-friendly payment solution tailored for South African businesses. By activating the PayFast Add-On within Dash, administrators can configure API credentials to enable various payment methods, including credit/debit cards, instant EFT, and Masterpass. This integration supports both recurring subscriptions and one-time transactions, such as invoices and retainers, ensuring a seamless payment experience for users. PayFast’s robust security features, including PCI DSS compliance and advanced fraud protection, safeguard all transactions, while its intuitive interface simplifies payment management for businesses and customers alike.

### Super Admin Settings (Plan Purchase by the Company)

The “Super Admin Settings” are typically accessible to the highest-level administrator or super administrator within a software platform or system. These settings allow the super admin to manage various aspects of the company’s usage and subscription plans. This may include:

- Purchasing or upgrading subscription plans for the entire company.

### Company Settings (Bookings, Beauty Spa, LMS & Other Payments)

“Company Settings” in the context of retainers and payments refers to the configuration options available to a company or organization for managing financial transactions. These settings may include:

- Setting up payment gateways for accepting payments from clients or customers.
- Defining retainer or deposit policies for services or products.
- Managing tax settings and compliance.
- Setting payment terms and conditions.
- This Payment Gateway Supports

Supported Modules Include:

- Plans
- Bookings
- Beauty Spa Management
- LMS
- Laundry Management
- Event Management
- Parking Management
- Hotel & Room Management
- More+

### How To Generate a Key?


#### 1. Generate API Key :

To integrate Payfast with WorkDo Dash, you need to obtain API credentials from the Payfast developer portal. Follow these steps:

> [!NOTE]
> Note: Use sandbox credentials for testing purposes only. For real transactions, switch to live mode and obtain production credentials from the PayFast team.

#### 2. Configure PayFast Gateway:

- Log in to your account with administrator credentials.
- Navigate to the settings page.

#### 3. Access Payment Settings:

- Within the settings page, locate and select the “Payment Settings” option.

#### 4. Set Up PayFast Gateway:

- Scroll down the page until you find the PayFast Gateway option.
- Click on the Patnow Gateway to access its configuration settings.

#### 5. Enter Required Details:

- In the settings, provide the following essential details:
- Payfast Mode (Sandbox / Live)
- Merchant ID
- Merchant Key
- Salt Passphrase

- **UI Screenshot:** `payfast-dash1.webp` — payfast ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/payfast-dash/payfast-dash1.webp))

- **UI Screenshot:** `payfast-dash2.webp` — payfast ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/payfast-dash/payfast-dash2.webp))

#### 6. Save Settings :

- After entering the necessary details, save the settings to activate the PayFast Payment Gateway within your platform.

This process will enable you to seamlessly integrate PayFast as a payment gateway, allowing your users to make secure and efficient online payments in various cryptocurrencies.

> [!NOTE]
> Note: The PayFast Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the PayFast Add-On into your Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** Supported by 5 product screenshots and 2 documentation images, the PayFast Settings card provides Sandbox/Live radio selection plus Merchant ID and Merchant Key text inputs. Notably, the official documentation contains multiple copy-paste template errors—erroneously naming Zimbabwean mobile wallets ('EcoCash, OneMoney'), calling the settings panel 'Patnow Gateway', and ending with 'online payments in various cryptocurrencies'—confirming the UI lacks PayFast's critical Passphrase configuration field.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 5. Enter Required Details: | `payfast-dash1.webp` | payfast | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/payfast-dash/payfast-dash1.webp) |
| 2 | 5. Enter Required Details: | `payfast-dash2.webp` | payfast | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/payfast-dash/payfast-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 26 June 2023 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v5.7** (January 10th 2025) [Updated]: Add-on : Payfast Updated
- **v1.4** (Jul 11th 2023) [Added]: Payment Gateway Add-on : Payfast Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Add Mandatory PayFast Passphrase, Signature Validation & IP Allowlist

PayFast production security requires a custom Passphrase for MD5 parameter signing plus ITN verification checks (validating PayFast source IPs, confirming server-to-server /eng/query/validate response, and verifying gross amount); add a Passphrase field and enforce full 4-step ITN validation.

### 6.2 [Workflow & Automation] Enable PayFast Recurring Billing & Ad-Hoc Tokenization for SaaS Plans

Pass subscription_type=1/2 parameters and store PayFast billing tokens so South African SaaS tenants and retainer clients can automate recurring monthly ZAR renewals.

### 6.3 [UX & UI] Enforce ZAR Currency Guardrails & Fix Misleading Copy

Display a pre-checkout warning or automatic FX notice if a tenant's workspace currency is not ZAR (since PayFast strictly settles ZAR), and replace erroneous EcoCash/Patnow/cryptocurrency copy with accurate Instant EFT, SnapScan, Zapper, and Masterpass descriptions.

### 6.4 [Architecture & API] Support PayFast Onsite Payments Modal for Lower Checkout Drop-Off

Upgrade from full-page redirect forms to PayFast's Onsite Payments UUID modal so customers complete Instant EFT and card payments without leaving the Dash SaaS booking or LMS screen.

### 6.5 [Master HRMS Integration] Link ZAR Collections to South African SARS VAT & Payroll Cashflow

In Master HRMS for South African organizations, map PayFast ITN fee deductions (amount_fee vs. amount_net) directly into accounting fee expense ledgers and SARS 15% VAT reporting.
