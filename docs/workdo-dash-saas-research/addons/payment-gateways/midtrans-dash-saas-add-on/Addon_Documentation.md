# Midtrans — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/midtrans-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Midtrans – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to accept payments and manage transactions with Midtrans in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/midtrans-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Midtrans |
| **Documented Sections** | 12 |
| **Documentation Word Count** | 604 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Retainer, Super Admin, LMS |
| **Detected UI Actions** | Generate |

---

## 2. End-to-End Functional Flow Explanation

Administrators purchase and activate the Midtrans Add-On, sign in to the Midtrans Merchant Administration Portal (MAP) to copy their Server/Secret Key, and enter Midtrans Environment (Sandbox/Live) and Midtrans Secret Key under Settings -> Midtrans Gateway for Super Admin or Company scope. When a user checks out a plan, retainer, booking, LMS course, or Beauty Spa Gift Card, Dash SaaS initializes a Midtrans Snap/hosted transaction in IDR, lets the customer choose GoPay, QRIS, Indonesian bank Virtual Account, or card, verifies completion via Midtrans status/callback, and updates Dash SaaS Account and module records.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate Midtrans Add-On"] --> B["Select Sandbox/Live Environment & Enter Midtrans Secret Key"]
  B --> C["User Initiates IDR Plan, Retainer, Booking, LMS, or Spa Gift Card"]
  C --> D["Dash SaaS Calls Midtrans Snap API for Transaction Token/Redirect"]
  D --> E["Customer Pays via GoPay, QRIS, Bank Virtual Account, or Card"]
  E --> F{"Midtrans Settlement / Capture Verification"}
  F -->|"settlement / capture"| G["Confirm IDR Payment & Activate Plan, Booking, or Gift Card"]
  F -->|"pending / deny / expire"| H["Hold Entitlement & Display Pending VA or Failure Notice"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Midtrans Environment Setup | Admin selects Sandbox or Live environment, enters Midtrans Secret Key, and clicks Save | Routes requests to app.sandbox.midtrans.com or app.midtrans.com and stores Basic-Auth Server Key | Displays saved confirmation and surfaces Midtrans across active IDR checkout modules |
| Snap Token / Redirect Generation | Customer clicks Pay with Midtrans on a Plan, Retainer, Booking, LMS course, or Beauty Spa Gift Card | Formats integer IDR gross_amount (zero-decimal) and posts transaction_details to Midtrans Snap API | Opens Midtrans Snap payment interface displaying GoPay, QRIS, BCA/BNI/BRI/Mandiri Virtual Accounts, and cards |
| Payment Settlement Confirmation | Customer completes QRIS/GoPay scan or Virtual Account transfer and Midtrans emits settlement notification | Verifies transaction_status ('settlement' or 'capture' with fraud_status === 'accept') against order_id | Marks order/retainer Paid, unlocks plan or confirms booking/Gift Card, and generates receipt |
| Pending Virtual Account / Challenge Review | Customer chooses Bank Virtual Account/Alfamart (pending) or Midtrans FDS flags card as challenge | Retains Pending status without premature entitlement activation until settlement webhook arrives | Shows VA number/payment instructions or review notice with automatic status refresh once settled |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

- Supported Countries: Indonesia
- Supported Currencies: Indonesian Rupiah (IDR)

### Benefits Of Midtrans Payment Gateway

- Wide Regional Coverage: Midtrans primarily serves Southeast Asia, making it an ideal choice for regional businesses. It supports a variety of countries, allowing you to tap into a diverse customer base.
- Multi-Currency Support: Midtrans can process transactions in multiple currencies, which is beneficial for businesses that serve customers from different countries, simplifying international transactions.
- Multiple Payment Methods: Midtrans supports a range of payment options, including credit cards, debit cards, bank transfers, digital wallets, and various local payment methods, ensuring convenience for customers.
- Security and Fraud Prevention: Midtrans incorporates robust security measures to protect against fraudulent transactions, assuring both businesses and customers of safe payment processing.

### How To Access Midtrans Add-On?

Ready to enhance your online payment capabilities with Midtrans? Follow these simple steps to get started:

- Visit WorkDo Website: Head over to https://workdo.io/ and explore the extensive range of Dash SaaS Add-Ons.
- Discover Midtrans: Navigate to the “Dash SaaS Add-Ons” section and locate the “Midtrans Add-On”.
- Activate the Add-On: Click the “Activate” button next to the Midtrans Add-On to enable it for your WorkDo Dash account

### How Does Midtrans Work?

Midtrans operates as a versatile payment gateway that seamlessly integrates with your online platform. Customers can choose their preferred payment method, and Midtrans securely manages the payment transaction with a strong focus on security and dependability. The platform is designed with a user-friendly interface and is backed by a responsive customer support team, ensuring a reliable and smooth payment experience, and making it a trusted and favored choice for both merchants and customers.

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

### How To Generate Key


#### 1. Generate API Key:

- Log in to your Midtrans account or create one if you don’t have an account yet.
- Obtain comprehensive information about Midtrans.
- To learn how to generate the secret key, you can follow this link: https://docs.midtrans.com/docs/midtrans-account

#### 2. Configure Midtrans Gateway In (Product Name):

- Log in to your (Product Name) account with administrator credentials.
- Navigate to the settings page.

#### 3. Set Up Midtrans Gateway:

- Scroll down the page until you find the Midtrans Gateway option.
- Click on the Midtrans Gateway to access its configuration settings.

#### 4. Enter Required Details:

In the settings, provide the following essential details:

- Midtrans Environment (Sandbox / Live)
- Midtrans Secret Key

- **UI Screenshot:** `midtrans-dash1.webp` — midtrans ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/midtrans-dash/midtrans-dash1.webp))

- **UI Screenshot:** `midtrans-dash2.webp` — midtrans ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/midtrans-dash/midtrans-dash2.webp))

#### 5. Save Your Settings:

- After entering the necessary details, save the settings to activate the Midtrans Payment Gateway within your (Product Name) platform.

This detailed documentation overviews Midtrans Payment Integration, its benefits, and the integration process. By integrating Midtrans, businesses and organizations can offer their customers a secure and flexible payment experience while streamlining their payment processes.

> [!NOTE]
> Note: The Midtrans Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the Midtrans Add-On into your WorkDo Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** With 5 product screenshots and 2 documentation images, the Midtrans configuration panel includes Environment (Sandbox/Live) and Midtrans Secret Key inputs. Notably, Feature 1's description contains a copy-paste error referencing 'Razorpay' instead of 'Midtrans', and the form omits the Midtrans Client Key (needed for inline Snap.js popups) as well as explicit webhook Notification URL documentation.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 4. Enter Required Details: | `midtrans-dash1.webp` | midtrans | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/midtrans-dash/midtrans-dash1.webp) |
| 2 | 4. Enter Required Details: | `midtrans-dash2.webp` | midtrans | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/midtrans-dash/midtrans-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 17 October 2023 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 2
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v3.0** (November 20th 2023) [Added]: Payment Gateway Add-on : Midtrans Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Verify SHA-512 signature_key on Midtrans HTTP Notification Webhooks

Implement a dedicated Midtrans HTTP notification webhook verifying `SHA512(order_id + status_code + gross_amount + ServerKey)` and explicitly evaluating both `transaction_status` and `fraud_status` ('accept' vs 'challenge') before granting entitlements.

### 6.2 [UX & UI] Add Midtrans Client Key for Inline Snap.js Modal & Fix Razorpay Copy Typo

Add a Midtrans Client Key field so Dash SaaS can launch Midtrans Snap.js in-page (avoiding mobile redirect drop-offs for GoPay/QRIS deep links) and correct the erroneous 'Razorpay' reference in Feature 1.

### 6.3 [Workflow & Automation] Support Asynchronous Pending States for Indonesian Virtual Accounts & Indomaret/Alfamart

Persist generated BCA/Mandiri/BRI/BNI VA numbers and Alfamart/Indomaret payment codes inside the customer's Dash SaaS invoice detail view with countdown timers and automatic webhook-driven activation upon payment.

### 6.4 [Architecture & API] Enforce Zero-Decimal IDR Formatting & Expose Midtrans Core/Refunds API

Guarantee integer IDR rounding (Midtrans rejects fractional decimals in IDR), enforce unique order_id retries on abandoned Snap sessions, and integrate Midtrans Direct Refund API for booking/spa cancellations.

### 6.5 [Master HRMS Integration] Connect Midtrans Settlements with Indonesian PPN (VAT) & GoTo Iris Disbursements

In Master HRMS for Indonesian entities, reconcile Midtrans IDR payouts with Indonesian 11%/12% PPN tax invoices and optionally pair with Midtrans Iris Payouts for domestic employee payroll and reimbursement transfers.
