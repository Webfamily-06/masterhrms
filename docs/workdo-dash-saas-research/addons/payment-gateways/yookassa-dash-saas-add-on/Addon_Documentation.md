# YooKassa — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/payment-gateway-yookassa/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | YooKassa – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to accept online payments securely with YooKassa in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/payment-gateway-yookassa/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=YooKassa |
| **Documented Sections** | 13 |
| **Documentation Word Count** | 588 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Retainer, Super Admin, LMS |
| **Detected UI Actions** | Pay, Generate |

---

## 2. End-to-End Functional Flow Explanation

Administrators purchase and activate the YooKassa Add-On, register and pass merchant approval on YooKassa, and copy their Shop ID and Secret Key from Settings -> API Keys in the YooKassa Merchant Profile. They enter Shop ID and Secret Key under Settings -> Payment Settings -> YooKassa Gateway for Super Admin or Company scope and save. When a user pays for a plan, retainer, booking, LMS course, or Beauty Spa Gift Card in RUB, Dash SaaS calls YooKassa's Create Payment API with HTTP Basic Auth (Shop ID:Secret Key), redirects the buyer to YooKassa's confirmation URL (supporting SberPay, Tinkoff Pay, MIR/bank cards, wallets), verifies payment capture upon return, and activates the purchased plan or service.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate YooKassa Add-On"] --> B["Enter Shop ID & Secret Key in Super Admin or Company Settings"]
  B --> C["User Initiates RUB Plan, Retainer, Booking, LMS, or Spa Gift Card"]
  C --> D["Dash SaaS Calls YooKassa POST /v3/payments with Idempotence-Key"]
  D --> E["Redirect Buyer to YooKassa Confirmation URL SberPay/T-Pay/MIR/Wallet"]
  E --> F{"YooKassa Payment Status Succeeded?"}
  F -->|"succeeded"| G["Update RUB Ledger & Activate Plan, Retainer, or Booking"]
  F -->|"pending / canceled"| H["Hold Entitlement & Display Payment Status Notice"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| YooKassa Credential Setup | Admin enters Shop ID and Secret Key in Payment Settings -> YooKassa Gateway and clicks Save | Stores Basic Auth credentials (shopId:secretKey) for Super Admin or Company scope and activates YooKassa | Displays saved confirmation and adds YooKassa to RUB checkout options across enabled modules |
| Payment Creation & Redirect | Customer chooses YooKassa on a Plan, Retainer, Booking, LMS course, or Beauty Spa Gift Card | Sends POST /v3/payments with RUB amount, capture flag, and return_url using Shop ID/Secret Key | Redirects buyer to confirmation_url displaying MIR/bank cards, SberPay, Tinkoff Pay, and local wallet choices |
| Payment Verification & Capture | Customer authorizes SberPay/card payment and returns to Dash SaaS | Queries GET /v3/payments/{payment_id} to verify status === 'succeeded' and paid === true | Marks order/retainer Paid, unlocks tenant plan or confirms booking/Gift Card, and logs YooKassa payment ID |
| Canceled or Waiting for Capture State | User cancels on YooKassa page or payment enters waiting_for_capture / canceled status | Prevents entitlement unlock and logs cancellation_details reason code | Returns buyer to checkout with clear failure/cancellation banner |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Countries: Russia

Supported Currencies: Russian Ruble (RUB)

### Benefits of YooKassa Payment Gateway

- Seamless Payment Processing: YooKassa allows businesses to accept a wide variety of payment methods, including bank cards, online banking, mobile payments, e-wallets, and even cash via payment kiosks, ensuring customers in Russia and beyond have flexible options.
- Multi-Currency Support: YooKassa supports payments in Russian rubles and can accept international cards, making it suitable for both local and global transactions.
- Localized Payment Methods: YooKassa is optimized for the Russian market, supporting popular local payment services like SberPay, Tinkoff Pay, QIWI, WebMoney, and more, ensuring better conversion rates for regional users.
- Quick and Easy Integration: provides APIs that make integration into your website or mobile app straightforward for developers.

### How to Access the YooKassa Add-On?

Ready to boost your online payments with YooKassa? Follow these steps:

1. Visit WorkDo Website: Navigate to https://workdo.io/ and browse the collection of Dash SaaS Add-Ons.
2. Discover YooKassa: In the “Dash SaaS Add-Ons” section, find the “YooKassa Add-On”.
3. Activate the Add-On: Click the “Activate” button next to the YooKassa Add-On to enable it for your WorkDo Dash account.

### How does YooKassa work?

YooKassa acts as a comprehensive payment gateway that integrates smoothly with your platform. Customers choose from a wide range of local and international payment methods. YooKassa handles the payment securely and reliably, with robust fraud protection and an easy-to-use interface, providing both merchants and customers with a hassle-free transaction experience.

#### Super Admin Settings

(Plan Purchase by the Company)

The “Super Admin Settings” are typically accessible to the highest-level administrator or super administrator within a software platform or system. These settings allow the super admin to manage various aspects of the company’s usage and subscription plans. This may include:

- Purchasing or upgrading subscription plans for the entire company.

#### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

“Company Settings” in the context of retainers and payments refers to the configuration options available to a company or organization for managing financial transactions. These settings may include:

- Setting up payment gateways for accepting payments from clients or customers.
- Defining retainer or deposit policies for services or products.
- Managing tax settings and compliance.
- Setting payment terms and conditions
- This Payment Gateway Supports

### How to Generate the API Key?


#### 1. Generate API Key:

- Go to YooKassa’s official website and register for a merchant account.
- After account approval, log in to your YooKassa Merchant Profile.
- Navigate to Settings > API Keys.
- Generate your Shop ID and Secret Key.
- Official guide: API Key Setup.

#### 2. Configure YooKassa Gateway in (Product Name):

- Log in to your (Product Name) account with administrator credentials.
- Navigate to the settings page.

#### 3. Access Payment Settings:

- Within the settings page, locate and select the “Payment Settings” option.

#### 4. Set Up YooKassa Gateway:

- Scroll down the page until you find the YooKassa Gateway option.
- Click on the YooKassa Gateway to access its configuration settings.

#### 5. Enter Required Details:

In the settings, provide the following essential details:

- Shop ID
- Secret Key

- **UI Screenshot:** `yookassa-dash1.webp` — yookassa dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yookassa-dash/yookassa-dash1.webp))

- **UI Screenshot:** `yookassa-dash2.webp` — yookassa dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yookassa-dash/yookassa-dash2.webp))

#### 6. Save Your Settings:

- After entering the necessary details, save the settings to activate the YooKassa Payment Gateway within your (Product Name) platform.

This detailed documentation provides an overview of YooKassa Payment Integration, its benefits, and the integration process. By integrating YooKassa, businesses and organizations can offer their customers a secure and flexible payment experience while streamlining their payment processes.

> [!NOTE]
> Note: The YooKassa Add-On is a paid feature. By activating it within your WorkDo Dash SaaS platform, you enable a trusted, secure, and customer-preferred payment solution, especially well-suited for the Russian market and beyond.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** Backed by 5 product screenshots and 2 documentation images, YooKassa Settings exposes only Shop ID and Secret Key inputs. There is no Sandbox/Test Shop toggle, no 54-FZ fiscal receipt configuration (VAT rate codes / tax system code), and the Benefits copy still cites discontinued/restricted rails ('QIWI, WebMoney') instead of current Russian rails like SBP (Faster Payments System) and MIR cards.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 5. Enter Required Details: | `yookassa-dash1.webp` | yookassa dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yookassa-dash/yookassa-dash1.webp) |
| 2 | 5. Enter Required Details: | `yookassa-dash2.webp` | yookassa dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yookassa-dash/yookassa-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 11 July 2023 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v3.0** (November 20th 2023) [Added]: Payment Gateway Add-on : YooKassa Added
- **v1.4** (Jul 11th 2023) [Added]: Payment Gateway Add-on : YooKassa Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Add Mandatory Russian 54-FZ Fiscal Receipt (Online Cash Register) Payload Support

Russian law (54-FZ) mandates sending itemized fiscal receipt objects (customer email/phone, line-item description, quantity, amount, vat_code, tax_system_code) with YooKassa payments for online KKT transmission; add 54-FZ tax mapping fields in Company Settings.

### 6.2 [Architecture & API] Enforce UUID Idempotence-Key Headers & Verify YooKassa Webhook Source IPs

YooKassa requires an Idempotence-Key header on POST /v3/payments and POST /v3/refunds and does not sign webhooks with HMAC—instead requiring IP allowlist verification against YooKassa's official CIDR blocks plus server-side GET /v3/payments/{id} confirmation.

### 6.3 [UX & UI] Update Payment Rails for SBP (Faster Payments System) & MIR, Plus Test/Live Shop Toggle

Replace outdated QIWI/WebMoney references with SBP QR, SberPay, T-Pay (Tinkoff), and MIR cards, and add separate Test Shop ID / Live Shop ID slots so admins can test safely without replacing production credentials.

### 6.4 [Workflow & Automation] Enable save_payment_method Auto-Payments for Recurring RUB Subscriptions

Pass save_payment_method=true during initial Super Admin plan purchase and charge stored payment_method_id tokens on renewal cycles with automated YooKassa Refund API support for cancellations.

### 6.5 [Master HRMS Integration] Reconcile YooKassa RUB Settlements with 1C Accounting & Russian Payroll Ledgers

In Master HRMS for Russian entities, export YooKassa settlement registries and 54-FZ fiscal receipt IDs in formats compatible with 1C:Enterprise accounting and Russian RUB treasury reporting.
