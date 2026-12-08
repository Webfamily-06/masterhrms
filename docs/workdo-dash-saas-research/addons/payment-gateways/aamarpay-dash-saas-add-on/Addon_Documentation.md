# aamarPay — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/payment-gateway-aamarpay/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Aamarpay – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to accept online payments securely with Aamarpay in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/payment-gateway-aamarpay/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Aamarpay |
| **Documented Sections** | 14 |
| **Documentation Word Count** | 635 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Retainer, Super Admin, LMS |
| **Detected UI Actions** | Generate |

---

## 2. End-to-End Functional Flow Explanation

Administrators purchase and activate the aamarPay Add-On, log into merchant.aamarpay.com to obtain their Store ID and Signature Key (per aamarpay.com/index.php/docs), and configure Aamarpay Mode (Sandbox or Live), Store ID, and Signature Key under Settings -> Payment Settings -> aamarPay Gateway for Super Admin or Company scope. When a tenant buys a plan or a customer checks out a booking, retainer, LMS course, or Beauty Spa Gift Card in BDT, Dash SaaS calls aamarPay's JSON checkout endpoint (sandbox.aamarpay.com or secure.aamarpay.com), redirects to aamarPay's hosted payment screen, validates the returned transaction via aamarPay's Transaction Search/Validation API, and activates the plan or booking.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate aamarPay Add-On"] --> B["Configure Sandbox/Live Mode, Store ID & Signature Key"]
  B --> C["User Initiates BDT Plan, Retainer, Booking, LMS, or Spa Gift Card"]
  C --> D["Dash SaaS Calls aamarPay jsonpost Checkout API in BDT"]
  D --> E["Redirect Buyer to aamarPay Hosted Page bKash/Nagad/Rocket/Cards"]
  E --> F["Backend Calls aamarPay trxcheck Validation API with Store ID & Key"]
  F -->|"pay_status Successful"| G["Update BDT Ledger & Activate Plan, Retainer, or Booking"]
  F -->|"Failed / Cancelled"| H["Preserve Unpaid Order & Display aamarPay Decline Notice"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| aamarPay Credential Configuration | Admin selects Sandbox or Live mode, enters Store ID and Signature Key, and clicks Save | Stores store_id and signature_key scoped to Super Admin or Company tenant and routes to sandbox.aamarpay.com or secure.aamarpay.com | Displays saved confirmation and adds aamarPay to BDT checkout screens |
| Checkout Session Initialization | Customer chooses aamarPay on a Plan, Retainer, Booking, LMS course, or Beauty Spa Gift Card | Posts JSON payload (store_id, signature_key, tran_id, amount, currency='BDT', customer info, success/fail/cancel URLs) to aamarPay jsonpost.php | Redirects buyer to aamarPay payment_url displaying Bangladeshi MFS wallets (bKash, Nagad, Rocket, Upay) and cards |
| Transaction Verification | Customer completes bKash/Nagad/card payment and aamarPay posts back to success_url | Queries aamarPay /api/v1/trxcheck/request.php with request_id, store_id, and signature_key to verify pay_status === 'Successful' and amount | Marks Dash SaaS order/retainer Paid, unlocks subscription or confirms booking/Gift Card, and logs pg_txnid |
| Failed or Cancelled MFS Payment | Customer cancels bKash PIN prompt or card OTP fails and aamarPay routes to fail_url/cancel_url | Records gateway reason code without activating entitlements | Displays failure/cancellation notice with option to re-initiate payment |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Countries: Bangladesh

Supported Currencies: Bangladeshi Taka (BDT)

### Benefits of aamarPay Payment Gateway

Seamless Payment Processing: aamarPay provides a platform for businesses to accept a wide range of payment methods, including credit cards, debit cards, bank transfers, and digital wallets, making it easy for customers to make payments.

Multi-Currency Support: aamarPay supports various currencies, which is especially valuable for businesses operating in multiple countries, allowing them to transact in local currencies.

Local Payment Methods: aamarPay offers support for popular local payment methods in Southeast Asia, catering to the preferences of customers in the region.

### How to Access aamarPay Add-On?

Ready to enhance your online payment capabilities with aamarPay? Follow these simple steps to get started:

Visit WorkDo Website: Head over to https://workdo.io/ and explore the extensive range of Dash SaaS Add-Ons.

Discover aamarPay: Navigate to the “Dash SaaS Add-Ons” section and locate the “aamarPay Add-On”.

Activate the Add-On: Click the “Activate” button next to the aamarPay Add-On to enable it for your WorkDo Dash account.

### How does aamarPay Work?

aamarPay serves as a versatile payment gateway by seamlessly integrating with your online platform. Customers are empowered to select their preferred payment method, and aamarPay handles the payment transaction with a strong emphasis on security and reliability. The platform features a user-friendly interface and is supported by a responsive customer service team, delivering a dependable and hassle-free payment experience, which makes it a trusted choice for merchants and customers alike.

### Super Admin Settings

(Plan Purchase by the Company)

The “Super Admin Settings” are typically accessible to the highest-level administrator or super administrator within a software platform or system. These settings allow the super admin to manage various aspects of the company’s usage and subscription plans. This may include:

- Purchasing or upgrading subscription plans for the entire company.

### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

“Company Settings” in the context of invoices, retainers, and payments refer to the configuration options available to a company or organization for managing financial transactions. These settings may include:

- Setting up payment gateways for accepting payments from clients or customers.
- Defining retainer or deposit policies for services or products.
- Managing tax settings and compliance.
- Setting payment terms and conditions
- This Payment Gateway Supports

#### Supported Modules Include:

- Plans
- Bookings
- Beauty Spa Management
- LMS Course Purchases
- Laundry Management
- Event Management
- Parking Slot Bookings
- Hotel & Room Management (Holidayz)
- More+

### How to Generate the API Key?


#### 1. Generate API Key:

- Log in to your aamarPay account or create one if you don’t have an account yet.
- Obtain comprehensive information about aamarPay.
- To generate the aamarPay Store Id Key and Signature Key you can follow this: https://www.aamarpay.com/index.php/docs
- Click on the following link to access the aamarPay Merchant Portal: https://merchant.aamarpay.com/login

#### 2. Configure aamarPay Gateway in (Product Name):

- Log in to your (Product Name) account with administrator credentials.
- Navigate to the settings page.

#### 3. Access Payment Settings

- Within the settings page, locate and select the “Payment Settings” option.

#### 4. Set Up aamarPay Gateway:

- Scroll down until you find the aamarPay Gateway option.
- Click on the aamarPay Gateway to access its configuration settings.

#### 5. Enter Required Details:

In the settings, provide the following essential details:

- Aamarpay Mode (Sandbox or Live),
- Store ID,
- Signature Key

- **UI Screenshot:** `aamarpay-dash1.webp` — aamarpay ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/aamarpay-dash/aamarpay-dash1.webp))

- **UI Screenshot:** `aamarpay-dash2.webp` — aamarpay ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/aamarpay-dash/aamarpay-dash2.webp))

#### 6. Save Your Settings:

- After entering the necessary details, save the settings to activate the aamarPay Payment Gateway within your (Product Name) platform.

This detailed documentation provides an overview of aamarPay Payment Integration, its benefits, and the integration process. By integrating aamarPay, businesses, and organizations can offer their customers a secure and flexible payment experience while streamlining their own payment processes.

> [!NOTE]
> Note: The aamarPay Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the aamarPay Add-On into your WorkDo Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** Supported by 5 product images and 2 doc screenshots, aamarPay Settings cleanly exposes Aamarpay Mode (Sandbox/Live), Store ID, and Signature Key. Documentation contains a mild geographic copy-paste error stating 'popular local payment methods in Southeast Asia' instead of South Asia/Bangladesh (bKash, Nagad, Rocket, DBBL NexusPay).

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 5. Enter Required Details: | `aamarpay-dash1.webp` | aamarpay | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/aamarpay-dash/aamarpay-dash1.webp) |
| 2 | 5. Enter Required Details: | `aamarpay-dash2.webp` | aamarpay | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/aamarpay-dash/aamarpay-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 21 July 2023 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 2
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v2.0** (Jul 25th 2023) [Added]: Payment Gateway Add-on : AamarPay Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Mandate Server-Side trxcheck Verification & IPN Listener Against POST Spoofing

aamarPay sends transaction results via browser form POST to success_url, which can be forged if trusted directly; enforce mandatory server-side verification against `/api/v1/trxcheck/request.php` comparing `amount_original` and `currency` plus an asynchronous IPN handler.

### 6.2 [UX & UI] Surface Bangladeshi MFS Badges (bKash, Nagad, Rocket) & Validate Mandatory Phone Fields

aamarPay rejects checkout requests missing valid Bangladeshi customer phone/address fields; validate customer phone formatting prior to calling jsonpost.php, highlight bKash/Nagad/Rocket/NexusPay badges, and fix the 'Southeast Asia' doc copy.

### 6.3 [Architecture & API] Enforce Unique tran_id Retries & Capture Gateway Charge Deductions

Ensure every retry generates a fresh unique tran_id (preventing duplicate transaction ID errors in aamarPay) and persist `store_amount` vs. `amount` so Bangladeshi accounting tracks net settlement after MFS/card MDR fees.

### 6.4 [Workflow & Automation] Add Scheduled Reconciliation for Interrupted bKash/Nagad Callbacks

Poll `/api/v1/trxcheck/request.php` automatically for pending orders older than 5 minutes so customers who completed bKash OTP on poor mobile networks still receive automated LMS or booking confirmation.

### 6.5 [Master HRMS Integration] Reconcile BDT Collections with Bangladeshi NBR VAT (Mushak) & Payroll Ledgers

In Master HRMS for Bangladeshi enterprises, link verified aamarPay BDT transaction IDs and net bank settlements into Mushak-6.3 VAT invoices and BDT payroll cash-flow projections.
