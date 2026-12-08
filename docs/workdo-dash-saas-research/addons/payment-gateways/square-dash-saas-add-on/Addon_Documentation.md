# Square — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/square-payment-gateway-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Square – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Square payment features in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/square-payment-gateway-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Square |
| **Documented Sections** | 15 |
| **Documentation Word Count** | 711 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Retainer, Super Admin, LMS |
| **Detected UI Actions** | Generate |

---

## 2. End-to-End Functional Flow Explanation

After purchasing and activating the Square Add-On (introduced v4.4), administrators create an application in the Square Developer Dashboard to retrieve their Application ID, Access Token, and Location ID. In Dash SaaS Payment Settings, Super Admins and Company Admins select Square Mode (Sandbox or Production), input Application ID, Access Token, and Location ID, and save. When a tenant upgrades a plan or a customer checks out an invoice, retainer, booking, LMS course, or Beauty Spa Gift Card, Dash SaaS initializes a Square payment request scoped to the merchant's Location ID, processes the card or wallet payment via Square's secure checkout, records confirmation in Dash SaaS, and activates the plan or booking.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate Square Add-On"] --> B["Configure Mode, Application ID, Access Token & Location ID"]
  B --> C["User Initiates Plan, Invoice, Retainer, Booking, or Spa Gift Card"]
  C --> D["Dash SaaS Creates Square Payment/Checkout Scoped to Location ID"]
  D --> E["Customer Authorizes Card, Apple/Google Pay, or Local Method"]
  E --> F{"Square Payments API Status Completed?"}
  F -->|"COMPLETED"| G["Update Dash Ledger & Confirm Plan, Retainer, or Service"]
  F -->|"FAILED / CANCELLED"| H["Display Square Decline Error & Preserve Unpaid Record"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Square Location & Token Setup | Admin selects Sandbox or Production, enters Application ID, Access Token, and Location ID, and clicks Save | Stores Square credentials, binds tenant transactions to the specified Square Location ID, and activates Square endpoints | Displays saved confirmation and reveals Square as a payment method across active modules |
| Checkout Session Initialization | Customer selects Square on Plan, Invoice, Retainer, Booking, LMS, or Beauty Spa Gift Card checkout | Formats smallest-unit currency amount (handling 0-decimal JPY vs. 2-decimal USD/GBP/EUR) and calls Square Checkout/Payments API | Presents Square checkout UI accepting cards and supported wallets tied to the merchant's Square location |
| Payment Completion & Receipt Sync | Square authorizes and completes the payment transaction | Confirms payment.status === 'COMPLETED', records Square payment_id, and reconciles Dash SaaS invoice/order | Marks transaction Paid, activates subscription or confirms booking/Gift Card, and displays Square receipt link |
| Invalid Location or Declined Card | Location ID mismatches currency/mode or card issuer declines CVV/3DS | Catches Square API error category (INVALID_REQUEST_ERROR or PAYMENT_METHOD_ERROR) and aborts activation | Surfaces specific payment error message without modifying plan or booking state |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Countries: United States, Canada, Australia, Japan, United Kingdom, Ireland, France, Spain

Supported Currency: USD (US Dollar), CAD (Canadian Dollar), GBP (British Pound), AUD (Australian Dollar), JPY (Japanese Yen), EUR (Euro)

### Overview

Integrate Square Payment Gateway with WorkDo Dash to accept secure, fast, and reliable payments across multiple regions. Square supports one-time payments, invoices, retainers, and subscription-based plan purchases, making it a flexible solution for both SaaS platforms and service-based businesses.

Square uses a unified API configuration that works seamlessly for both Super Admin and Company-level transactions, ensuring centralized control, simplified setup, and consistent payment handling across all supported modules.

### Benefits of Square Payment Gateway

Seamless Payment Processing: Square provides a platform for businesses to accept a wide range of payment methods, including credit cards, debit cards, bank transfers, and digital wallets, making it easy for customers to make payments.

Multi-Currency Support: Square supports various currencies, which is especially valuable for businesses operating in multiple countries, allowing them to transact in local currencies.

Local Payment Methods: Square offers support for popular local payment methods in dedicated areas, catering to the preferences of customers in the region.

### How to Access the Square Add-On?

Ready to enhance your online payment capabilities with Square? Follow these simple steps to get started:

Visit WorkDo Website: Head over to workdo.io and explore the extensive range of Dash SaaS Add-Ons.

Discover Square: Navigate to the “Dash SaaS Add-Ons” section and locate the “Square Add-On”.

Activate the Add-On: Click the “Activate” button next to the Square Add-On to enable it for your WorkDo Dash account.

### How does Square work?

Square serves as a versatile payment gateway by seamlessly integrating with your online platform. Customers are empowered to select their preferred payment method, and Square handles the payment transaction with a strong emphasis on security and reliability. The platform features a user-friendly interface and is supported by a responsive customer service team, delivering a dependable and hassle-free payment experience, which makes it a trusted choice for merchants and customers alike.

### Super Admin Settings

(Plan Purchase by the Company)

The “Super Admin Settings” are typically accessible to the highest-level administrator or super administrator within a software platform or system. These settings allow the super admin to manage various aspects of the company’s usage and subscription plans. This may include:

- Purchasing or upgrading subscription plans for the entire company.

### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

“Company Settings” in the context of retainers, and payments refers to the configuration options available to a company or organization for managing financial transactions. These settings may include:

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

- Log in to your Square account or create one if you don’t have an account yet.
- Obtain comprehensive information about Square.
- Generate the Credentials by following the link below: https://developer.squareup.com/docs/build-basics/access-tokens

#### 2. Configure Square Gateway in (Product Name):

- Log in to your (Product Name) account with administrator credentials.
- Navigate to the settings page.

#### 3. Access Payment Settings

- Within the settings page, locate and select the “Payment Settings” option.

#### 4. Set Up Square Gateway:

- Scroll down the page until you find the Square Gateway option.
- Click on the Square Gateway to access its configuration settings.

#### 5. Enter Required Details:

In the settings, provide the following essential details:

- Square Mode(Sandbox, Production)
- Application ID
- Access Token
- Location ID

- **UI Screenshot:** `square-dash1.webp` — square ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/square-dash/square-dash1.webp))

- **UI Screenshot:** `square-dash2.webp` — square ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/square-dash/square-dash2.webp))

#### 6. Save Your Settings:

- After entering the necessary details, save the settings to activate the Square Payment Gateway within your (Product Name) platform.

This detailed documentation provides an overview of Square Payment Integration, its benefits, and the integration process. By integrating Square, businesses and organizations can offer their customers a secure and flexible payment experience while streamlining their own payment processes.

> [!NOTE]
> Note: The Square Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the Square Add-On into your WorkDo Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** With 5 product screenshots and 2 documentation images, Square Settings exposes one of the more complete credential sets in the batch: a Sandbox/Production mode toggle alongside Application ID, Access Token, and Location ID fields. However, it uses static Personal Access Tokens rather than OAuth 2.0 merchant onboarding and omits a Webhook Signature Key input.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 5. Enter Required Details: | `square-dash1.webp` | square | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/square-dash/square-dash1.webp) |
| 2 | 5. Enter Required Details: | `square-dash2.webp` | square | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/square-dash/square-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 08 July 2024 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 2
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v4.4** (July 19th 2024) [Added]: Add-on : Square Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Replace Static Access Tokens with Square OAuth 2.0 & Webhook HMAC Validation

Allow Company Admins to connect via Square OAuth 2.0 (with automated 30-day token refresh) instead of manually pasting long-lived Access Tokens, and verify x-square-hmacsha256-signature on payment.updated and refund.updated webhooks.

### 6.2 [Architecture & API] Enforce UUID Idempotency Keys & Zero-Decimal JPY Handling

Square's CreatePayment and CreatePaymentLink APIs mandate an idempotency_key; generate deterministic per-attempt UUIDs and handle zero-decimal Japanese Yen (JPY) alongside 2-decimal USD/CAD/GBP/AUD/EUR currencies.

### 6.3 [UX & UI] Add Multi-Location Dropdown Discovery & Square Web Payments SDK

Auto-fetch available Locations via Square Locations API after token entry so admins pick their branch from a dropdown instead of pasting raw Location IDs, and embed Square Web Payments SDK (Apple Pay, Google Pay, Cash App Pay, Afterpay).

### 6.4 [Workflow & Automation] Sync Square Terminal POS & Square Gift Cards with Dash Beauty Spa & POS

Bridge Dash SaaS Beauty Spa Bookings/Gift Cards and retail POS orders with Square Terminal API for in-person tap-to-pay checkout and bi-directional Square Refunds synchronization.

### 6.5 [Master HRMS Integration] Align Square Location Sales & Tips with Master HRMS Shift & Payroll Calculation

In Master HRMS for retail, hospitality, and spa tenants, ingest Square location payment tips and service commission splits directly into employee shift payroll and commission payout batches.
