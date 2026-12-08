# BTCPay — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/btcpay-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** BTCPay – Dash SaaS Add-On
- **Headline (H1):** BTCPay Server Integration for Self-Hosted Bitcoin Payments
- **Category:** Payment Gateways | **Price:** $29 | **Sales:** 4 | **Rating:** 5/5 (1 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=BTCPay
- **Add-On Documentation Link:** https://workdo.io/documents/btcpay-integration-in-dash-saas/

### Product Summary
Supported Country: United States, Germany, France, Italy, Spain, Netherlands, United Kingdom, Australia, Canada, Brazil, Hong Kong, and all other countries (no geographical restrictions)

Supported Currency: USD, EUR, GBP, JPY, CAD, AUD, and more.

BTCPay Server is an open-source cryptocurrency payment processor that allows businesses to accept Bitcoin and other cryptocurrencies securely. Designed with privacy, security, and freedom in mind, BTCPay can be self-hosted or deployed on cloud platforms. It provides seamless payment processing for websites, mobile apps, and online stores, enabling merchants to receive crypto payments directly without relying on third-party intermediaries.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 API Key Settings Page for BTCPay Integration

The API Key Settings Page for BTCPay Integration allows you to securely connect your application or website with the BTCPay payment gateway. By configuring your API keys on this page, you enable your platform to interact with BTCPay services, providing seamless payment processing and transaction management. The Superadmin and Company accounts use separate integration setups but follow a unified integration structure for consistency, with the Superadmin handling subscription-based plan payments and the Company managing customer-facing transactions and service payments.

**Section Visuals:** `btcpay-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/btcpay-dash/btcpay-dash2.webp))

### 2.2 Seamless Plan Payments

BTCPay Payment allows you to manage recurring payments for subscription-based plans effortlessly. Enable customers to initiate and authorize plan payments securely, ensuring a smooth and consistent payment process for ongoing services.

**Section Visuals:** `btcpay-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/btcpay-dash/btcpay-dash3.webp))

### 2.3 Payment Management

This payment method is used on the Company side to collect payments across a variety of business services and customer transactions, such as bookings, appointments, beauty spa services, course purchases (LMS), hotel and room reservations, and other similar services. Companies can accept payments from their customers through BTCPay using Bitcoin, Litecoin, and Dash, all processed securely with real-time tracking and complete transaction transparency.

- Bookings
- Beauty Spa Management
- LMS
- Parking Management
- Laundry Management
- Events Management
- Hotel&Room Management
- More+

**Section Visuals:** `btcpay-dash4.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/btcpay-dash/btcpay-dash4.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
With 5 product screenshots and 2 documentation visuals, BTCPay provides one of the more technically detailed guides in the batch—explicitly walking through Store creation, granular API key permissions (`CanCreateInvoice`, `CanViewInvoice`), Notify URL webhooks, Return URLs, and API-based transaction verification. However, labeling the API Key as 'Public Key' in Step 4 is misleading (Greenfield API keys are bearer secrets!), and the settings form lacks a Webhook Secret input and SSRF host validation for custom Server URLs.

### Complete Product Image & Screenshot Inventory (5 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `btcpay-dash-banner.webp` | BTCPay | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/btcpay-dash/btcpay-dash-banner.webp) |
| 2 | `feature` | `btcpay-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/btcpay-dash/btcpay-dash1.webp) |
| 3 | `feature` | `btcpay-dash2.webp` | API Key Settings Page for BTCPay Integration | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/btcpay-dash/btcpay-dash2.webp) |
| 4 | `feature` | `btcpay-dash3.webp` | Seamless Plan Payments | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/btcpay-dash/btcpay-dash3.webp) |
| 5 | `feature` | `btcpay-dash4.webp` | Payment Management | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/btcpay-dash/btcpay-dash4.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| Self-Hosted Store Binding | Admin enters BTCPay Server URL, Store ID, and API Key in BTCPay Settings and saves | Stores custom server base URL, Store ID, and token credentials for the active Super Admin or Company tenant | Confirms configuration save and activates BTCPay across enabled billing modules |
| Greenfield Invoice Creation | Customer clicks Pay with BTCPay on a Plan, Invoice, Booking, Beauty Spa Gift Card, or LMS course | Sends `POST /api/v1/stores/{storeId}/invoices` authenticated with `Authorization: token {apiKey}` and fiat amount/currency | Receives BTCPay `checkoutLink` and redirects customer to the merchant's self-hosted Bitcoin/Lightning invoice screen |
| Webhook & API Verification | Customer completes Bitcoin or Lightning transfer and triggers Notify URL webhook or Return URL redirect | Calls `GET /api/v1/stores/{storeId}/invoices/{invoiceId}` verifying `status === 'Settled'` and matching metadata | Marks Dash SaaS invoice, booking, or subscription Paid and records BTCPay invoice ID |
| Invoice Expiration or Unreachable Node | 15-minute BTCPay FX rate window expires unpaid or merchant's self-hosted BTCPay server is offline | Handles `InvoiceExpired` state or HTTP connection timeout without mutating booking/plan status | Shows clear timeout/unavailable alert prompting customer to generate a fresh invoice or pick another method |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (2 extracted of 1)
- **Ewa Kowalczyk** (2025-09-09) : So happy we chose WorkDo
- **Ewa Kowalczyk** (2025-09-09) : So happy we chose WorkDo


---

## 6. Related Add-Ons Featured on Page

- **Financial Goal** (`financial-goal-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/financial-goal-dash-saas-add-on/)
- **Legal Case Management** (`legal-case-management-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/legal-case-management-dash-saas-add-on/)
- **Tawk.to Messenger** (`tawk-to-messenger-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/tawk-to-messenger-dash-saas-add-on/)
- **Feedback** (`feedback-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/feedback-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Enforce HTTPS SSRF Protection on Server URL & Verify BTCPay-Sig Webhooks (`Security & Compliance`)
Because Company Admins supply arbitrary `BTCPay Server URL` endpoints, strictly block private/loopback RFC1918 IP ranges and non-HTTPS schemes to prevent tenant SSRF attacks, rename 'Public Key' to 'Greenfield API Token', and add a `Webhook Secret` field validating `BTCPay-Sig` (`sha256=...`) headers.

### 2. Differentiate Lightning Instant Settlement vs On-Chain Processing States (`Workflow & Automation`)
Handle `InvoiceProcessing` (0-conf mempool detected) distinctly from `InvoiceSettled` (confirmed or instant Lightning BOLT11) so time-sensitive Bookings/LMS enrollments unlock instantly over Lightning while holding high-value SaaS plans until required on-chain confirmations.

### 3. Integrate BTCPay Pull Payments for Automated Self-Custodial Refunds (`Architecture & API`)
Add optional `btcpay.store.cancreatepullpayments` support so cancelling a Booking or Beauty Spa Gift Card generates a claimable BTCPay Pull Payment refund link automatically without requiring manual wallet payouts.

### 4. Add Live Greenfield Connectivity & Permission Scope Checker in Settings (`UX & UI`)
Provide a 'Test BTCPay Server' button that queries `/api/v1/api-keys/current` and `/api/v1/stores/{storeId}` to confirm the self-hosted node is reachable, TLS is valid, and `CanCreateInvoice`/`CanViewInvoice` scopes are granted.

### 5. Zero-Fee Sovereign HRIS Billing & Lightning Micro-Payments for Global Teams (`Master HRMS Integration`)
Embed BTCPay Server into Master HRMS for privacy-first global enterprises to accept zero-fee SaaS subscriptions and instant Lightning micro-payments for modular LMS certifications, while logging locked fiat cost-basis per invoice.
