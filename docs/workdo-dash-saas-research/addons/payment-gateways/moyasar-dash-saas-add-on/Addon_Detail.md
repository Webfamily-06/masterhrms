# Moyasar — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/moyasar-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** Moyasar – Dash SaaS Add-On
- **Headline (H1):** Moyasar Payment Gateway Integration for Saudi Arabia
- **Category:** Payment Gateways | **Price:** $19 | **Sales:** 14 | **Rating:** 5/5 (2 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=Moyasar
- **Add-On Documentation Link:** https://workdo.io/documents/moyasar-detailed-documentation/

### Product Summary
Supported Currencies: SAR (Saudi Riyal), KWD (Kuwaiti Dinar), USD (United States Dollar), and More

Supported Countries: Saudi Arabia, Kuwait, United States, and More

Moyasar is a secure and versatile payment gateway designed to meet the needs of businesses operating across the Middle East and beyond. It supports multiple currencies and payment methods, enabling merchants to deliver a smooth and efficient checkout experience to their customers. With its reliable infrastructure, intuitive configuration, and real-time transaction management, Moyasar simplifies payment operations and helps businesses of all sizes handle their financial workflows with confidence and ease.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 API Key Settings Page for Moyasar Integration

The API Key Settings Page allows you to establish a secure and seamless connection between your platform and the Moyasar payment gateway. By entering your credentials here, your system can interact directly with Moyasar services to process payments, verify transactions, and manage financial operations efficiently. Both Superadmin and Company accounts share the same unified integration setup, with the Superadmin handling subscription-based plan payments and the Company managing customer-facing invoices, retainer billing, and other one-time transactions, ensuring a consistent and straightforward experience across the entire platform.

**Section Visuals:** `moyasar-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/moyasar-dash/moyasar-dash2.webp))

### 2.2 Seamless Plan Payments

This payment method operates on the Superadmin side, enabling customers to purchase platform plans through a secure and reliable one-time payment process. All transactions are processed efficiently through Moyasar and updated in real time, ensuring full visibility and accurate financial records at every stage.

**Section Visuals:** `moyasar-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/moyasar-dash/moyasar-dash3.webp))

### 2.3 Payment Management

This payment method is used on the Company side to collect payments across a variety of business services and customer transactions, including invoice collections and retainer billing. Companies can accept payments from their customers through Moyasar using multiple supported methods, all handled securely with real-time tracking and complete transaction transparency.

- Plans
- Bookings
- Beauty Spa Management
- LMS
- Parking Management
- Laundry Management
- Events Management
- Hotel & Room Management
- More+

**Section Visuals:** `moyasar-dash4.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/moyasar-dash/moyasar-dash4.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
Represented by 5 product images and 2 documentation screenshots, Moyasar Settings features an Enable Moyasar toggle plus API Key and Secret Key inputs without a separate Sandbox/Live mode switch (relying on pk_test_/sk_test_ vs. pk_live_/sk_live_ key prefixes). There is no Webhook Secret Token field or explicit STC Pay / Apple Pay domain verification helper in the UI.

### Complete Product Image & Screenshot Inventory (5 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `moyasar-dash-banner.webp` | Moyasar | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/moyasar-dash/moyasar-dash-banner.webp) |
| 2 | `feature` | `moyasar-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/moyasar-dash/moyasar-dash1.webp) |
| 3 | `feature` | `moyasar-dash2.webp` | API Key Settings Page for Moyasar Integration | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/moyasar-dash/moyasar-dash2.webp) |
| 4 | `feature` | `moyasar-dash3.webp` | Seamless Plan Payments | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/moyasar-dash/moyasar-dash3.webp) |
| 5 | `feature` | `moyasar-dash4.webp` | Payment Management | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/moyasar-dash/moyasar-dash4.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| Moyasar API Key Configuration | Admin toggles Enable Moyasar, enters API Key and Secret Key in Settings -> Moyasar Settings, and clicks Save | Stores publishable pk_test_/pk_live_ API Key and secret sk_test_/sk_live_ Secret Key scoped to Super Admin or Company | Displays settings saved notice and exposes Moyasar on configured Plan, Invoice, Retainer, and Service checkouts |
| Checkout Form Launch | Customer clicks Pay with Moyasar on an Invoice, Retainer, Plan, Booking, LMS course, or Beauty Spa Gift Card | Converts SAR/USD to 2-decimal halalas/cents (or 3-decimal fils for KWD) and mounts Moyasar checkout with callback_url | Presents Moyasar checkout form supporting Saudi mada cards, Visa/Mastercard, Apple Pay, and STC Pay |
| Server-Side Secret Key Verification | Moyasar completes 3DS verification and redirects back with payment id and status | Calls GET https://api.moyasar.com/v1/payments/{id} using HTTP Basic Auth with Secret Key to verify status === 'paid' and exact amount/currency | Marks Dash invoice/retainer/plan Paid, unlocks service or Gift Card, and stores Moyasar payment UUID |
| 3DS Challenge Failure or Insufficient Funds | Saudi mada/card bank declines OTP or Moyasar returns status === 'failed' | Logs source.message decline reason and withholds plan/booking confirmation | Displays localized error message and allows buyer to re-attempt payment |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (4 extracted of 2)
- **Pavel Ivanov** (2025-08-13) : Customizable themes
- **Pavel Ivanov** (2025-08-13) : Customizable themes
- **Andrei Rusu** (2025-07-17) : Documentation reduced our learning time
- **Andrei Rusu** (2025-07-17) : Documentation reduced our learning time


---

## 6. Related Add-Ons Featured on Page

- **senangPay** (`senangpay-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/senangpay-dash-saas-add-on/)
- **Facebook Post** (`facebook-post-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/facebook-post-dash-saas-add-on/)
- **Procurement** (`procurement-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/procurement-dash-saas-add-on/)
- **Skrill** (`skrill-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/skrill-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Enable Native Saudi mada, STC Pay & Apple Pay Express Checkout + Arabic UI (`UX & UI`)
Configure Moyasar Web Form v1.x with `methods: ['creditcard', 'stcpay', 'applepay']`, pass `language: 'ar'` for Arabic workspaces, and include an Apple Pay domain association file uploader in Moyasar Settings.

### 2. Add Moyasar Webhook Secret Verification & Test/Live Credential Isolation (`Security & Compliance`)
Add a Webhook Secret Token field to verify Moyasar payment_paid/payment_refunded webhooks (preventing loss of mobile STC Pay or 3DS completions when browsers close) and split Test vs. Live key slots.

### 3. Enforce KWD 3-Decimal Scaling & Add Moyasar Refunds/Void API (`Architecture & API`)
Ensure subunit calculation multiplies SAR/USD by 100 (halalas/cents) and KWD by 1000 (fils) dynamically, and integrate POST /v1/payments/{id}/refund and /void for automated spa/booking cancellations.

### 4. Leverage Moyasar Save-Card Tokenization for Recurring Saudi SaaS Subscriptions (`Workflow & Automation`)
Use Moyasar's card tokenization (`save_only` / token payments) to automate recurring monthly SAR plan billing and retainer auto-collections for Saudi corporate tenants.

### 5. Link Moyasar SAR Settlements Directly to ZATCA Phase 2 Fatoora E-Invoicing (`Master HRMS Integration`)
In Master HRMS for Saudi Arabia, attach Moyasar verified payment IDs, mada card fee breakdowns, and timestamps to ZATCA Phase 2 XML/QR invoices and corporate treasury cash books.
