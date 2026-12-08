# Tap — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/payment-gateway-tap/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Tap – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Tap payment integration in Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/payment-gateway-tap/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Tap |
| **Documented Sections** | 14 |
| **Documentation Word Count** | 703 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Retainer, Super Admin, LMS |
| **Detected UI Actions** | Generate |

---

## 2. End-to-End Functional Flow Explanation

Administrators activate the paid Tap Add-On and generate a Tap Secret Key from their Tap Payments merchant portal. Within Dash SaaS, Super Admins and Company Admins open Settings -> Payment Settings -> Tap Gateway, enter their Tap Secret Key, and save. When a tenant upgrades a plan or a Gulf customer checks out a booking, retainer, LMS course, or Beauty Spa Gift Card, they choose Tap, submit payment details via Tap's checkout experience, and Tap authorizes and confirms the charge in AED/SAR/KWD/BHD/QAR/OMR or major global currencies, updating Dash SaaS orders and confirming the service automatically.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate Tap Payments Add-On"] --> B["Enter Tap Secret Key in Super Admin or Company Payment Settings"]
  B --> C["User Selects Tap for Plan, Retainer, Booking, LMS, or Spa Gift Card"]
  C --> D["Dash SaaS Creates Tap Charge Request in GCC or Global Currency"]
  D --> E["Customer Completes Regional GCC Card or Wallet Authorization on Tap"]
  E --> F{"Tap Charge Capture Verification"}
  F -->|"CAPTURED"| G["Update Dash SaaS Ledger & Activate Plan, Booking, or Gift Card"]
  F -->|"DECLINED / ABANDONED"| H["Keep Order Unpaid & Display Tap Decline Message"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Tap Secret Key Setup | Admin enters Tap Secret Key in Settings -> Payment Settings -> Tap Gateway and clicks Save | Persists sk_test_/sk_live_ bearer token for the active Super Admin or Company scope and activates Tap | Saves configuration and lists Tap as an active checkout option for enabled GCC currencies |
| Charge Creation & Redirect | Customer selects Tap on a Plan, Retainer, Booking, LMS, or Beauty Spa Gift Card checkout | Calls Tap Charges API (/v2/charges) with amount, 3-decimal-aware currency (KWD/BHD/OMR), customer details, and redirect URL | Redirects customer to Tap's secure payment page for 3DS card or regional GCC debit authorization |
| Charge Verification & Fulfillment | Tap redirects back with tap_id after authorization | Queries GET /v2/charges/{tap_id} using Tap Secret Key to verify status === 'CAPTURED' | Marks Dash SaaS transaction Paid, confirms plan upgrade or service booking/Gift Card, and emits receipt |
| Authorization Failure | Customer fails 3DS OTP or Tap returns DECLINED/CANCELLED status | Logs gateway response code and leaves order or retainer unpaid | Displays decline notice prompting customer to retry or pick an alternative payment method |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

- Supported County: Saudi Arabia, Kuwait, Bahrain, UAE, and Qatar
- Supported Currency: UAE Dirham (AED)​, Bahraini Dinar (BHD)​, Euro (EUR)​, UK Pound Sterling (GBP)​, Kuwaiti Dinar (KWD)​, Omani Riyal (OMR), Qatari Riyal (QAR), Saudi Riyal (SAR)​, US Dollar (USD)

### Benefits of Tap Payment Gateway

- Enhanced Accessibility: By incorporating Tap, Dash SaaS opens up opportunities for users in the United Arab Emirates (UAE) to seamlessly transact using their preferred payment method. This accessibility not only caters to the needs of users in the UAE but also expands Dash SaaS’s global reach, attracting new customers and markets.
- Secure Transactions: Tap Payment Gateway prioritizes security, offering users a trusted and reliable platform for conducting transactions within Dash SaaS. With Tap’s robust security measures in place, users can have confidence in the safety of their financial data, reducing the risk of fraud or unauthorized access. This instills trust in the platform and fosters long-term relationships with users, ultimately contributing to higher customer satisfaction and retention rates.

#### How to Access Tap Add-On?

Ready to enhance your online payment capabilities with Tap? Follow these simple steps to get started:

Visit WorkDo Website: Head over to https://workdo.io/ and explore the extensive range of Dash SaaS Add-Ons.

Discover Tap: Navigate to the “Dash SaaS Add-Ons” section and locate the “Tap Add-On”.

Activate the Add-On: Click the “Activate” button next to the Tap Add-On to enable it for your WorkDo Dash account.

### How does Tap Work?

Tap Payment Gateway operates by facilitating secure online transactions between merchants and customers. When a customer initiates a purchase, they select Tap as their payment option and enter their payment details. Tap securely transmits this information to the customer’s bank for authorization, where it undergoes verification for fund availability. Upon approval, Tap notifies the merchant, and funds are transferred from the customer’s bank to the merchant’s account. Throughout this process, Tap employs robust encryption and security measures to protect sensitive data and ensure transaction integrity, thereby providing a seamless and trustworthy payment experience for both parties involved.

### Super Admin Settings

(Plan Purchase by the Company)

The “Super Admin Settings” are typically accessible to the highest-level administrator or super administrator within a software platform or system. These settings allow the super admin to manage various aspects of the company’s usage and subscription plans. This may include:

- Purchasing or upgrading subscription plans for the entire company.

### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

“Company Settings” in the context of retainers and payments refers to the configuration options available to a company or organization for managing financial transactions. These settings may include:

- Setting up payment gateways for accepting payments from clients or customers.
- Defining retainer or deposit policies for services or products.
- Managing tax settings and compliance.
- Setting payment terms and conditions
- This Payment Gateway Supports

#### This Payment Gateway Supports

- Plans
- Bookings
- Beauty Spa Management
- LMS Course Purchases
- Laundry Management
- Event Management
- Parking Slot Bookings
- Hotel & Room Management (Holidayz)
- More+

#### How to Generate a Key?


##### Generate API Key:

- Log in to your Tap account or create one if you don’t have an account yet.
- Obtain comprehensive information about Tap.
- Proceed to generate your API key by visiting:

##### Configure Tap Gateway in (Product Name):

- Log in to your (Product Name) account with administrator credentials.
- Navigate to the settings page.

##### Access Payment Settings:

- Within the settings page, locate and select the “Payment Settings” option.

##### Set Up Tap Gateway:

- Scroll down the page until you find the Tap Gateway option.
- Click on the Tap Gateway to access its configuration settings.

##### Enter Required Details:

In the settings, provide the following essential details:

- Tap Secret Key: Enter your Tap Secret Key.

- **UI Screenshot:** `tap-dash1.webp` — payment-gateway ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tap-dash/tap-dash1.webp))

- **UI Screenshot:** `tap-dash2.webp` — payment-gateway ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tap-dash/tap-dash2.webp))

##### Save Your Settings:

- After entering the necessary details, save the settings to activate the Tap Payment Gateway within your (Product Name) platform.

This detailed documentation provides an overview of Tap Payment Integration, its benefits, and the integration process. By integrating Tap, businesses and organizations can offer their customers a secure and flexible payment experience while streamlining their payment processes.

> [!NOTE]
> Note: The Tap Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the Tap Add-On into your WorkDo Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** Represented by 5 product images and 2 documentation screenshots, Tap's configuration panel is minimalist, containing only a single Tap Secret Key field and enable switch under Payment Settings. There is no explicit Test/Live mode switch, Publishable Key field for Tap's Card SDK v2, or Arabic/English checkout language selector.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Enter Required Details: | `tap-dash1.webp` | payment-gateway | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tap-dash/tap-dash1.webp) |
| 2 | Enter Required Details: | `tap-dash2.webp` | payment-gateway | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tap-dash/tap-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 28 December 2023 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v5.7** (January 10th 2025) [Updated]: Add-on : Tap Updated
- **v3.3** (January 11th 2024) [Added]: Add-on : Tap Payment Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Enforce 3-Decimal Currency Precision for KWD, BHD & OMR

Kuwaiti Dinar (KWD), Bahraini Dinar (BHD), and Omani Riyal (OMR) use 3 decimal places (fils/baisa) unlike 2-decimal SAR/AED/USD; validate and format Tap Charge payloads dynamically by ISO-4217 exponent so Gulf transactions never fail rounding validation.

### 6.2 [Security & Compliance] Verify Tap Webhook Hashstring Signatures & Separate Test/Live Vaults

Implement Tap's post URL webhook listener validating the HMAC-SHA256 hashstring header (id, amount, currency, gateway_reference, payment_reference, status, created) and separate Test (sk_test_) vs. Live (sk_live_) key fields with an explicit mode switch.

### 6.3 [UX & UI] Expose Explicit GCC Local Payment Badges (mada, KNET, BENEFIT, Apple Pay)

Add Tap Publishable Key support for goSell/Card SDK v2 and dynamically surface country-specific rails (KNET in Kuwait, mada/STC Pay in Saudi Arabia, BENEFIT in Bahrain, Apple Pay) plus bilingual Arabic/English checkout.

### 6.4 [Workflow & Automation] Add In-App Tap Refunds API & Split/Marketplace Settlement Support

Expose Tap Refunds API (/v2/refunds) directly inside Dash SaaS Booking and Spa views to automate cancellation refunds, and support Tap Destinations API for multi-branch Gulf franchises.

### 6.5 [Master HRMS Integration] Reconcile Multi-Currency GCC Receipts with WPS & Corporate Treasury

In Master HRMS for Gulf enterprises, feed Tap captured charges with currency-specific fee breakdowns into multi-entity treasury accounts to support cash forecasting ahead of Saudi/UAE WPS payroll runs.
