# PayTR — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/payment-gateway-paytr/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | PayTR – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to accept online payments securely with PayTR in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/payment-gateway-paytr/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=PayTR |
| **Documented Sections** | 12 |
| **Documentation Word Count** | 500 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Invoice, Retainer, Super Admin, LMS |
| **Detected UI Actions** | Generate |

---

## 2. End-to-End Functional Flow Explanation

Administrators purchase and activate the PayTR Add-On, log into paytr.com to obtain their Merchant ID, Merchant Key, and Merchant Salt (guided by dev.paytr.com/en/direkt-api), and configure them alongside Sandbox or Live mode under Settings -> PayTR Gateway for Super Admin or Company scope. At checkout for a plan, invoice, retainer, booking, LMS course, or Beauty Spa Gift Card, Dash SaaS generates a base64 HMAC-SHA256 paytr_token using Merchant ID, Merchant Key, and Merchant Salt, initializes PayTR's payment session in kurus (TRY * 100), validates PayTR's signed callback hash upon card/3DS completion, responds 'OK', and updates the Dash SaaS order or invoice automatically.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate PayTR Add-On"] --> B["Configure Mode, Merchant ID, Merchant Key & Merchant Salt"]
  B --> C["User Initiates TRY Plan, Invoice, Retainer, Booking, or Spa Gift Card"]
  C --> D["Dash SaaS Computes HMAC-SHA256 PayTR Token & User Basket"]
  D --> E["Render PayTR Hosted/iFrame Checkout with 3D Secure"]
  E --> F{"Verify PayTR Callback Hash with Merchant Salt & Key"}
  F -->|"Valid & Status Success"| G["Return OK, Mark TRY Order Paid & Activate Entitlement"]
  F -->|"Hash Invalid or Failed"| H["Reject Callback & Keep Order Unpaid"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| PayTR Cryptographic Setup | Admin selects Sandbox or Live mode, enters Merchant ID, Merchant Key, and Merchant Salt, and clicks Save | Stores credentials and HMAC salt securely for Super Admin or Company scope and enables PayTR | Displays saved confirmation and surfaces PayTR on Turkish Lira checkout screens |
| Tokenized Session Initialization | Customer chooses PayTR on a Plan, Invoice, Retainer, Booking, LMS course, or Gift Card | Encodes user_basket, converts TRY amount to kurus (x100), signs paytr_token with Merchant Salt + Key, and calls PayTR get-token API | Opens PayTR 3D Secure card/bank checkout frame with localized Turkish payment options |
| Signed Callback Verification | PayTR posts payment result (merchant_oid, status, total_amount, hash) to Dash SaaS notification URL | Recomputes base64 HMAC-SHA256 using merchant_oid + merchant_salt + status + total_amount and verifies constant-time equality | Returns plain-text 'OK' to PayTR, marks invoice/plan/booking Paid, and triggers receipt generation |
| 3DS Failure or Invalid Hash | Cardholder fails Turkish bank 3DS SMS verification or callback fails HMAC check | Logs failed_reason_code/failed_reason_msg and rejects entitlement activation | Displays Turkish/localized decline reason to buyer while preserving unpaid order |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Benefits Of PayTR Payment Gateway

- Seamless Payment Processing : PayTR provides a platform for businesses to accept a wide range of payment methods, including credit cards, debit cards, bank transfers, and digital wallets, making it easy for customers to make payments.
- Effortless Integration : Seamlessly integrate PayTR into your website, enabling you to accept payments quickly and easily.
- Local Payment Methods : PayTR offers support for popular local payment methods in dedicated areas, catering to the preferences of customers in the region.
- Quick and Easy Integration : PayTR offers developer-friendly APIs and tools for easy integration into websites and mobile applications, reducing the technical complexity of payment processing.

### How To Access The PayTR Add-On?

- Visit WorkDo Website : Head over to https://workdo.io/ and explore the extensive range of Dash SaaS Add-Ons.
- Discover PayTR : Navigate to the “Dash SaaS Add-Ons” section and locate the “PayTR Add-On”.
- Activate the Add-On : Click the “Activate” button next to the PayTR Add-On to enable it for your WorkDo Dash account.

### How Does PayTR Work?


### Super Admin Settings

- Purchasing or upgrading subscription plans for the entire company.

### Company Settings

- Configuring invoice templates and customization options.
- Setting up payment gateways for accepting payments from clients or customers.
- Defining retainer or deposit policies for services or products.
- Managing tax settings and compliance.
- Setting payment terms and conditions
- This Payment Gateway Supports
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


#### 1. Log In To The PayTR Portal

- Click on the following link to access the PayTR Portal: https://www.paytr.com/
- Log in using your credentials to access your PayTR account.

#### 2. Generate API Key

- Visit the following link: https://dev.paytr.com/en/direkt-api
- This reference guide will provide you with detailed instructions on how to generate the API key. Follow the guide to generate the required API key.

#### 3. Configuring PayTR Gateway In (Product Name)

- Log in to your (Product name) account as an administrator.
- Navigate to the settings page.

#### 4. Configure PayTR Gateway

- Scroll down the page until you find the PayTR gateway option.
- Click on the PayTR gateway to access its configuration settings.

#### 5. Enter Required Information

- PayTR Mode: Select PayTR Mode sandbox or live.
- Merchant ID: Input your PayTR Merchant ID.
- Merchant Key: Enter your PayTR Merchant Key.
- Merchant Salt: Specify your Merchant Salt for added security.

- **UI Screenshot:** `paytr-dash1.webp` — paytr ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/paytr-dash/paytr-dash1.webp))

- **UI Screenshot:** `paytr-dash2.webp` — paytr ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/paytr-dash/paytr-dash2.webp))

#### 6. Save Settings

- After entering the necessary details, save the settings to activate the PayTR Payment Gateway within your (Product Name) platform.

This detailed documentation provides an overview of PayTR Payment Integration, its benefits, and the integration process. By integrating PayTR, businesses and organizations can offer their customers a secure and flexible payment experience while streamlining their payment processes.

> [!NOTE]
> Note: The PayTR Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the PayTR Add-On into your WorkDo Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** Backed by 5 product images and 2 documentation screenshots, PayTR's Settings form is notably thorough on security parameters, capturing PayTR Mode (Sandbox/Live), Merchant ID, Merchant Key, and Merchant Salt. However, the documentation leaves the 'How Does PayTR Work?' section blank and does not document Turkish installment count (`max_installment`), callback URL registration inside PayTR Mağaza Paneli, or `user_ip` proxy forwarding.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 5. Enter Required Information | `paytr-dash1.webp` | paytr | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/paytr-dash/paytr-dash1.webp) |
| 2 | 5. Enter Required Information | `paytr-dash2.webp` | paytr | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/paytr-dash/paytr-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 21 July 2023 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v5.7** (January 10th 2025) [Updated]: Add-on : PayTR Updated
- **v2.0** (Jul 25th 2023) [Added]: Payment Gateway Add-on : PayTR Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [UX & UI] Expose Turkish Credit Card Installment (Taksit) Controls & Callback URL Copy Widget

Add configurable no_installment and max_installment (1–12 months) selectors in Company Settings for Turkish Bonus/World/Axess/Maximum cards, plus a read-only copyable Callback URL box admins must paste into PayTR's Merchant Panel.

### 6.2 [Architecture & API] Enforce Accurate Client IP Resolution & Idempotent merchant_oid Handling

PayTR strictly validates user_ip and rejects non-alphanumeric merchant_oid strings; ensure reverse-proxy X-Forwarded-For sanitization, alphanumeric-only merchant_oid generation, and idempotent 'OK' responses when PayTR retries callbacks.

### 6.3 [Security & Compliance] Restrict PayTR Callback Endpoint & Add PayTR Return/Refund API

Log and alert on HMAC hash mismatches, enforce TLS 1.2+, and wire PayTR's /odeme/iade refund API so Turkish admins can execute partial/full TRY refunds directly from Dash SaaS bookings and invoices.

### 6.4 [Workflow & Automation] Support PayTR Link API & Card Storage (CAPI) for Recurring SaaS Plans

Integrate PayTR's stored-card tokenization (utoken/ctoken) so Turkish companies on Dash SaaS can auto-renew monthly TRY plans and recurring retainers seamlessly.

### 6.5 [Master HRMS Integration] Connect PayTR TRY Collections with Turkish e-Fatura & KDV Tax Reporting

In Master HRMS for Turkish employers, export PayTR installment commission differentials and verified payment references into Turkish KDV (VAT) ledgers and GIB e-Fatura / e-Arşiv reconciliation feeds.
