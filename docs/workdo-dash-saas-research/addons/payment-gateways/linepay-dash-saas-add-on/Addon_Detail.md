# LinePay — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/linepay-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** LinePay – Dash SaaS Add-On
- **Headline (H1):** LINE Pay Wallet Payment Integration for Japan and Taiwan
- **Category:** Payment Gateways | **Price:** $29 | **Sales:** 3 | **Rating:** 5/5 (1 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=LinePay
- **Add-On Documentation Link:** https://workdo.io/documents/linepay-payment-detailed-documentation/

### Product Summary
Supported Currencies: TWD, JPY, THB, USD

Supported Countries: Taiwan, Japan, Thailand, USA

LinePay is a widely adopted digital payment solution popular across Japan, Taiwan, and Thailand, offering businesses a fast and dependable way to collect payments online. It supports seamless transactions through the LinePay wallet, making the payment process quick and familiar for customers. With its solid security framework and easy configuration, LinePay helps businesses streamline their payment operations efficiently within their platform.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 API Key Settings Page for LinePay Integration

The API Key Settings Page allows you to establish a secure connection between your platform and the LinePay payment gateway. By entering your API credentials, your system is able to process payments, manage transactions, and handle financial operations smoothly. The Superadmin and Company accounts use separate integration setups but follow a unified integration structure for consistency, with the Superadmin handling subscription-based plan payments and the Company managing customer-facing transactions and service payments.

**Section Visuals:** `linepay-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/linepay-dash/linepay-dash2.webp))

### 2.2 Seamless Plan Payments

This payment method is used on the Superadmin side for managing platform plan purchases. It allows customers to complete a one-time payment to activate or upgrade their plan securely. All transactions are processed through LinePay and updated in real time for accurate record-keeping.

**Section Visuals:** `linepay-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/linepay-dash/linepay-dash3.webp))

### 2.3 Payment Management

On the Company side, LinePay supports the collection of payments for various business transactions and customer billing needs. Companies can accept payments for bookings, appointments, beauty spa services, course purchases (LMS), hotel and room reservations, and other similar services. All transactions are monitored and recorded in real time, giving businesses complete visibility over their financial activity.

- Bookings
- Beauty Spa Management
- LMS Course Purchases
- Laundry Management
- Events Management
- Parking Management
- Hotel & Room Management
- More+

**Section Visuals:** `linepay-dash4.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/linepay-dash/linepay-dash4.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
The 5 product showcase screenshots and 2 documentation images show a clean three-field settings form (`Select LinePay Mode`, `Channel ID`, `Channel Secret Key`) placed under Settings -> System Settings -> LinePay Settings on the Company side, alongside wallet checkout views. Because LINE Pay requires a mandatory two-phase `/request` -> `/confirm` lifecycle and strict zero-decimal formatting for JPY/TWD, the minimal settings screen currently hides important diagnostic details such as Sandbox IP whitelisting and regional market availability (noting LINE Pay's Japan sunset migration to PayPay while Taiwan and Thailand remain major markets).

### Complete Product Image & Screenshot Inventory (5 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `linepay-dash-banner.webp` | LinePay | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/linepay-dash/linepay-dash-banner.webp) |
| 2 | `feature` | `linepay-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/linepay-dash/linepay-dash1.webp) |
| 3 | `feature` | `linepay-dash2.webp` | API Key Settings Page for LinePay Integration | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/linepay-dash/linepay-dash2.webp) |
| 4 | `feature` | `linepay-dash3.webp` | Seamless Plan Payments | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/linepay-dash/linepay-dash3.webp) |
| 5 | `feature` | `linepay-dash4.webp` | Payment Management | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/linepay-dash/linepay-dash4.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| LINE Pay Channel Configuration | Admin selects Sandbox/Live mode and enters Channel ID and Channel Secret Key in LinePay Settings | Stores credentials targeting `sandbox-api-pay.line.me` or `api-pay.line.me` and enables LINE Pay checkout | Displays saved confirmation and reveals LINE Pay payment tab on eligible APAC checkouts |
| Online API v3 Payment Request | Customer clicks Pay with LINE Pay on a Plan, Booking, Beauty Spa Gift Card, or LMS course | Generates UUID nonce and HMAC-SHA256 `X-LINE-Authorization` header using Channel Secret Key, posting order to `/v3/payments/request` | Returns `paymentUrl.web` / `paymentUrl.app` and launches LINE Pay authorization flow |
| Two-Phase Confirm Capture | Customer authorizes payment in LINE app and redirects back to `confirmUrl` with `transactionId` | Server immediately invokes `POST /v3/payments/{transactionId}/confirm` with exact amount and currency, verifying `returnCode === '0000'` | Captures wallet funds, records LINE transactionId, and activates booking, course, or plan upgrade |
| Currency Precision Error or Cancelled Wallet Auth | Decimal amount sent for JPY/TWD (`returnCode 1104/1172`) or customer taps Cancel inside LINE app | Logs LINE Pay numeric returnCode and aborts capture without activating service | Displays clear payment failure toast prompting customer to retry |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (2 extracted of 1)
- **Antonio Esposito** (2025-09-24) : Platform feels secure and modern
- **Antonio Esposito** (2025-09-24) : Platform feels secure and modern


---

## 6. Related Add-Ons Featured on Page

- **Mobile Service Management** (`mobile-service-management-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/mobile-service-management-dash-saas-add-on/)
- **influencer-marketing** (`influencer-marketing-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/influencer-marketing-dash-saas-add-on/)
- **Midtrans** (`midtrans-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/midtrans-dash-saas-add-on/)
- **Outlook Mail** (`outlook-mail-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/outlook-mail-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Enforce LINE Pay Online API v3 HMAC-SHA256 Signing & Idempotent /confirm Recovery (`Architecture & API`)
Ensure full Online API v3 compliance (`X-LINE-ChannelId`, `X-LINE-Authorization-Nonce`, `X-LINE-Authorization`) and add a background `/v3/payments/requests/{transactionId}/check` reconciliation job so users who close the LINE app before returning to `confirmUrl` never leave authorized funds uncaptured.

### 2. Enforce Zero-Decimal Currency Validation (TWD/JPY vs THB/USD) & Nonce Replay Guards (`Security & Compliance`)
LINE Pay rejects fractional decimals on `TWD` and `JPY` while allowing decimals on `THB` and `USD`. Enforce strict currency precision rules before signing and bind each `orderId` to an idempotent state lock to prevent double-confirmation.

### 3. Integrate LINE Pay Refund API & Mobile App Deep-Link Routing (`Workflow & Automation`)
Detect mobile user agents to open `paymentUrl.app` directly inside the native LINE app instead of forcing desktop QR scans, and wire `POST /v3/payments/{transactionId}/refund` into Dash SaaS booking/spa cancellation buttons.

### 4. Surface Regional Market Guidance (Taiwan/Thailand Active vs Japan Migration) (`UX & UI`)
Add inline regional currency hints in LinePay Settings guiding Japanese merchants to pair or transition to the PayPay gateway following LINE Pay Japan's service consolidation, while highlighting Taiwan (`TWD`) and Thailand (`THB`) optimization.

### 5. APAC Employee Welfare/Event Wallet Checkout & LINE Messaging Receipt Alerts (`Master HRMS Integration`)
Pair LINE Pay with Master HRMS in Taiwan and Thailand so employees and external learners pay for corporate events, training modules, or HRIS plans via LINE Wallet and receive instant payment receipts via LINE Messaging API.
