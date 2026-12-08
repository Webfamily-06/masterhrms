# toyyibPay — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/payment-gateway-toyyibpay/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | ToyyibPay – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to accept secure online payments through ToyyibPay in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/payment-gateway-toyyibpay/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Toyyibpay |
| **Documented Sections** | 13 |
| **Documentation Word Count** | 591 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Invoice, Retainer, Super Admin, LMS |
| **Detected UI Actions** | Generate |

---

## 2. End-to-End Functional Flow Explanation

Administrators purchase and activate the toyyibPay Add-On, log into toyyibpay.com to generate a User Secret Key and create a Bill Category Code (following toyyibpay.com/apireference/), and enter both under Settings -> toyyibPay Settings in Super Admin or Company scope. When a customer checks out a subscription plan, invoice, retainer, booking, LMS course, or Beauty Spa Gift Card, Dash SaaS calls toyyibPay's createBill endpoint using the Category Code and Secret Key, redirects the payer to toyyibPay's FPX banking page, receives payment completion status, and automatically confirms the order and service entitlement in Dash SaaS.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate toyyibPay Add-On"] --> B["Enter Secret Key & Category Code in Super Admin or Company Settings"]
  B --> C["User Initiates MYR Plan, Invoice, Retainer, Booking, or Spa Gift Card"]
  C --> D["Dash SaaS Calls toyyibPay createBill API with Category Code"]
  D --> E["Redirect Customer to toyyibPay FPX Online Banking Portal"]
  E --> F{"FPX Bank Authorization & Status Callback"}
  F -->|"Status 1 Paid"| G["Record MYR Payment & Activate Plan, Invoice, or Booking"]
  F -->|"Status 2 Pending or 3 Failed"| H["Hold Entitlement & Display FPX Payment Notice"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| toyyibPay Configuration | Admin enters toyyibPay Secret Key and Category Code in Settings -> toyyibPay Gateway and clicks Save | Stores userSecretKey and categoryCode for Super Admin or Company tenant and enables toyyibPay | Displays saved confirmation and adds toyyibPay as an FPX checkout option across enabled modules |
| FPX Bill Creation | Customer clicks Pay via toyyibPay on a Plan, Invoice, Retainer, Booking, LMS course, or Gift Card | Converts MYR total to sen (amount * 100) and invokes toyyibPay createBill API returning a BillCode | Redirects customer browser to https://toyyibpay.com/{BillCode} displaying Malaysian FPX bank options (Maybank2u, CIMB Clicks, Public Bank, etc.) |
| Payment Status Processing | Customer authorizes FPX bank transfer and toyyibPay redirects/posts status_id=1 with transaction_id | Verifies BillCode and paid status against stored Dash SaaS bill reference and updates Account records | Transitions invoice/retainer/plan to Paid, activates booking or Gift Card, and shows payment receipt |
| Pending or Failed FPX Transfer | Malaysian bank times out or returns status_id=2 (Pending) or status_id=3 (Fail) | Prevents entitlement provisioning and records FPX status code for reconciliation | Displays pending/failed FPX notice instructing customer not to double-pay until bank status clears |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Country: Malaysia

Supported Currency: Malaysian Ringgit (MYR)

### Benefits Of ToyyibPay Payment Gateway

- Effortless online payments: toyyibPay enables customers to make purchases and payments for your products through local online banking via FPX, ensuring a smooth and convenient payment process.
- Secure Payment Processing: toyyibPay incorporates special encryption and verification technology to ensure the security of transactions.
- Quick and Easy Integration: toyyibPay offers developer-friendly APIs and tools for easy integration into websites and mobile applications.

### How To Access The ToyyibPay Add-On?

Ready to enhance your online payment capabilities with toyyibPay? Follow these simple steps:

1. Visit WorkDo Website: Head over to https://workdo.io/ and explore the Dash SaaS Add-Ons.
2. Discover toyyibPay: Locate the “toyyibPay Add-On”.
3. Activate the Add-On: Click Activate to enable it.

### How Does ToyyibPay Work?

toyyibPay Payment Gateway operates by facilitating secure online transactions between merchants and customers. When a customer initiates a purchase, they select toyyibPay as their payment option and enter their payment details. toyyibPay securely transmits this information to the customer’s bank for authorization, where it undergoes verification for fund availability. Upon approval, toyyibPay notifies the merchant, and funds are transferred from the customer’s bank to the merchant’s account. Throughout this process, toyyibPay employs robust encryption and security measures to protect sensitive data and ensure transaction integrity, thereby providing a seamless and trustworthy payment experience for both parties involved.

#### Super Admin Settings (Plan Purchase by the Company)

The “Super Admin Settings” are typically accessible to the highest-level administrator or super administrator within a software platform or system. These settings allow the super admin to manage various aspects of the company’s usage and subscription plans. This may include:

- Purchasing or upgrading subscription plans for the entire company.

#### Company Settings (Bookings, Beauty Spa, LMS & Other Payments)

Company-level financial configuration options include:

- Configuring invoice templates.
- Setting up payment gateways.
- Defining retainer policies.
- Managing tax settings.
- Setting payment terms.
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

### How To Generate A Key?


#### 1. Log In To The ToyyibPay Portal

- Click on the following link to access the toyyibPay Portal: https://toyyibpay.com/access/login
- Log in using your credentials to access your toyyibPay account.

#### 2. Generate API Key

To generate an API key, follow these steps

- Visit the following link: https://toyyibpay.com/apireference/
- This reference guide will provide you with detailed instructions on how to generate the API key. Follow the guide to generate the required API key.

#### 3. Configuring ToyyibPay Gateway In (Product Name)

Access (Product name) Settings

- Log in to your (Product name) account as an administrator.
- Navigate to the settings page.

#### 4. Configure ToyyibPay Gateway

- Scroll down the page until you find the toyyibPay gateway option.
- Click on the toyyibPay gateway to access its configuration settings.

#### 5. Enter Required Information

In the toyyibPay settings, you’ll need to enter the following information

- Secret Key:Enter the Secret Key associated with your toyyibPay account.
- Category Code:Enter the Category Code for your transactions.

- **UI Screenshot:** `toyyibpay-dash1.webp` — toyyibpay ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/toyyibpay-dash/toyyibpay-dash1.webp))

- **UI Screenshot:** `toyyibpay-dash2.webp` — toyyibpay ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/toyyibpay-dash/toyyibpay-dash2.webp))

#### 6. Save Settings

- After entering the necessary details, save the settings to activate the toyyibPay Payment Gateway within your (Product Name) platform.

This detailed documentation provides an overview of toyyibPay Payment Integration, its benefits, and the integration process. By integrating toyyibPay, businesses and organizations can offer their customers a secure and flexible payment experience while streamlining their payment processes.

> [!NOTE]
> Note:The toyyibPay Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the toyyibPay Add-On into your WorkDo Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** Shown in 5 product images and 2 documentation screenshots, toyyibPay Settings presents a lightweight form with Secret Key and Category Code inputs plus an activation toggle. Notably, there is no Sandbox/Production mode switch (toyyibPay uses a separate dev.toyyibpay.com domain with distinct credentials) and no selectable FPX vs. Credit Card payment channel control.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 5. Enter Required Information | `toyyibpay-dash1.webp` | toyyibpay | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/toyyibpay-dash/toyyibpay-dash1.webp) |
| 2 | 5. Enter Required Information | `toyyibpay-dash2.webp` | toyyibpay | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/toyyibpay-dash/toyyibpay-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 26 June 2023 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 2
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v1.4** (Jul 11th 2023) [Added]: Payment Gateway Add-on : Toyyibpay Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Add Dev Sandbox Toggle (dev.toyyibpay.com) & Server-Side getBillTransactions Check

Add an explicit Sandbox/Live switch routing to dev.toyyibpay.com vs. toyyibpay.com, and call getBillTransactions server-side using the BillCode before activating plans rather than trusting client-side return URL query parameters.

### 6.2 [Security & Compliance] Validate toyyibPay MD5 Callback Hash & Prevent Duplicate Bill Callbacks

Verify toyyibPay's callback hash (`md5(userSecretKey + status + order_id + refno + 'ok')`) on the server-to-server callback_url and enforce idempotency on refno so delayed FPX status retries never double-credit invoices.

### 6.3 [UX & UI] Resolve Currency Discrepancy & Enforce MYR Sen Conversion Rules

The intro mentions USD while the Overview strictly scopes MYR; add a clear MYR-only guardrail (or explicit FX display) in checkout and expose configurable billPaymentChannel (FPX Only, Credit Card Only, or Both) plus FPX transaction fee pass-through toggle.

### 6.4 [Workflow & Automation] Auto-Reconcile Pending FPX Status 2 Bills via Scheduled Polling

Malaysian FPX B2B/B2C transfers occasionally remain in status_id=2 (Pending) during bank maintenance windows; run a scheduled job querying getBillTransactions to auto-settle delayed approvals into Dash SaaS.

### 6.5 [Master HRMS Integration] Align MYR Fee Deductions with Malaysian LHDN e-Invoicing & SST Accounting

In Master HRMS for Malaysian SMEs, post toyyibPay's flat MYR 1.00 FPX transaction charge separately from gross invoice revenue and link FPX refno directly to LHDN MyInvois e-Invoice payment proof fields.
