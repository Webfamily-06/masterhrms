# Checkout Payment — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/checkout-payment-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** Checkout Payment – Dash SaaS Add-On
- **Headline (H1):** Checkout.com Payment Gateway Integration for High Volume
- **Category:** Payment Gateways | **Price:** $29 | **Sales:** 3 | **Rating:** 5/5 (1 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=Checkout
- **Add-On Documentation Link:** https://workdo.io/documents/checkout-integration-in-dash-saas/

### Product Summary
Supported Country: United States, Germany, France, Italy, Spain, Netherlands, United Kingdom, Australia, Canada, India, China

Supported Currency: USD, EUR, GBP, AUD, CAD, JPY, INR, CNY, and more.

Discover the power of Checkout payment integration, a seamless gateway that transforms the way transactions are conducted within your platform. With its secure and user-friendly features, Checkout opens doors to a world of efficient payment processing and enhanced user satisfaction.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 API Key Settings Page for Checkout Payment Integration

The API Key Settings Page for Checkout Payment Integration allows you to securely connect your application or website with the Checkout Payment payment gateway. By configuring your API keys on this page, you enable your platform to interact with Checkout Payment services, providing seamless payment processing and transaction management. The Superadmin and Company accounts use separate integration setups but follow a unified integration structure for consistency, with the Superadmin handling subscription-based plan payments and the Company managing customer-facing transactions and service payments.

**Section Visuals:** `checkout-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/checkout-dash/checkout-dash2.webp))

### 2.2 Seamless Plan Payments

Checkout Payment allows you to manage recurring payments for subscription-based plans effortlessly. Enable customers to initiate and authorize plan payments securely, ensuring a smooth and consistent payment process for ongoing services.

**Section Visuals:** `checkout-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/checkout-dash/checkout-dash3.webp))

### 2.3 Payment Management

This payment method is used on the Company side to collect payments across a variety of business services and customer transactions, such as bookings, appointments, beauty spa services, course purchases (LMS), hotel and room reservations, and other similar services. Companies can accept payments from their customers through Checkout using globally supported methods such as mobile money (EcoCash, OneMoney), Visa/Mastercard, and more, all processed securely with real-time tracking and complete transaction transparency.

- Bookings
- Beauty Spa Management
- LMS
- Parking Management
- Laundry Management
- Events Management
- Hotel & Room Management
- More+

**Section Visuals:** `checkout-dash4.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/checkout-dash/checkout-dash4.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
The 5 product screenshots and 2 guide visuals display a three-field settings card (`Mode`, `Secret API Key`, `Channel ID`) nested under System Settings on the Company side. Crucially, the Checkout Payment documentation suffers from severe copy-paste contamination across four sections: Benefits erroneously cites 'mobile money (EcoCash, OneMoney)' from Paynow, Step 1 instructs admins to 'obtain API credentials from your BlueSnap Merchant Portal' and contains a raw `?utm_source=chatgpt.com` tracking parameter, Step 4 mentions 'Patnow Gateway', and Step 6 claims 'online payments in various cryptocurrencies'—while omitting `Public Key` (required for Checkout.com Frames/Flow client tokenization) and `Webhook Signature Key`.

### Complete Product Image & Screenshot Inventory (5 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `checkout-dash-banner.webp` | Checkout | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/checkout-dash/checkout-dash-banner.webp) |
| 2 | `feature` | `checkout-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/checkout-dash/checkout-dash1.webp) |
| 3 | `feature` | `checkout-dash2.webp` | API Key Settings Page for Checkout Payment Integration | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/checkout-dash/checkout-dash2.webp) |
| 4 | `feature` | `checkout-dash3.webp` | Seamless Plan Payments | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/checkout-dash/checkout-dash3.webp) |
| 5 | `feature` | `checkout-dash4.webp` | Payment Management | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/checkout-dash/checkout-dash4.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| Checkout.com NAS Setup | Admin selects Sandbox/Live Mode and saves Secret API Key and Processing Channel ID | Stores mode-aware NAS credentials targeting api.sandbox.checkout.com or api.checkout.com | Displays saved confirmation and activates Checkout Payment across enabled modules |
| Payment Session / Hosted Page Initiation | Customer clicks Pay via Checkout Payment on a Plan, Booking, Beauty Spa Gift Card, or LMS invoice | Calls Checkout.com Payments/Hosted Payments API with Bearer Secret Key, `processing_channel_id`, minor-unit amount, and currency | Presents Checkout.com payment flow and handles 3D Secure 2 authentication redirect when required |
| Real-Time Capture & Reconciliation | Checkout.com approves authorization and returns `approved: true` with action/payment ID | Logs Checkout.com `id` (`pay_...`) and `reference`, marks Dash SaaS transaction Paid, and triggers fulfillment | Updates tenant payment dashboard automatically and activates booking, course, or subscription |
| Channel Mismatch or Issuer Decline | Currency is unsupported by the assigned `processing_channel_id` or card issuer returns soft/hard decline | Captures Checkout.com `response_code` (e.g., `20005` Do Not Honor) without fulfilling order | Shows clear decline banner and preserves unpaid invoice state for retry |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (2 extracted of 1)
- **Fahad Al-Harthy** (2025-09-20) : Great range of addons to choose from
- **Fahad Al-Harthy** (2025-09-20) : Great range of addons to choose from


---

## 6. Related Add-Ons Featured on Page

- **Trello** (`trello-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/trello-dash-saas-add-on/)
- **art-showcase** (`art-showcase-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/art-showcase-dash-saas-add-on/)
- **Assets** (`assets-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/assets-dash-saas-add-on/)
- **Procurement** (`procurement-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/procurement-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Add Public Key (Frames/Flow Tokenization) & Cko-Signature Webhook Verification (`Security & Compliance`)
Add Checkout.com's `Public Key` (enabling PCI SAQ-A Checkout Flow/Frames card tokenization) and `Webhook Signature Key` so inbound `payment_captured`, `payment_declined`, and `dispute_received` webhooks are verified via HMAC-SHA256 `Cko-Signature` headers.

### 2. Support Checkout.com NAS OAuth2 Client Credentials & Multi-Channel Currency Routing (`Architecture & API`)
Checkout.com's modern NAS API favors OAuth2 (`client_id`/`client_secret`) with scoped gateway/flow permissions alongside Processing Channel IDs bound per legal entity or currency. Support OAuth token refresh and map currencies to specific `processing_channel_id` values.

### 3. Implement Async Capture, Void, Partial Refund & 3DS2 Challenge Orchestration (`Workflow & Automation`)
Handle 3DS2 (`status: Pending` + `_links.redirect.href`) reliably for EU/UK PSD2 compliance, and wire `POST /payments/{id}/refunds` and `/voids` directly into Dash SaaS booking and spa gift card cancellation controls.

### 4. Purge Copy-Paste Documentation Errors & Add Channel-Currency Validator (`UX & UI`)
Remove erroneous EcoCash/BlueSnap/Patnow/cryptocurrency copy and ChatGPT UTM query strings from admin help guides, and validate `processing_channel_id` connectivity on Save.

### 5. High-Volume Multinational Enterprise HRIS Billing & Entity-Isolated Channels (`Master HRMS Integration`)
Connect Checkout.com's multi-channel NAS architecture into Master HRMS so global enterprises assign separate Processing Channel IDs per regional subsidiary, maximizing approval rates and automating multi-currency AR reconciliation.
