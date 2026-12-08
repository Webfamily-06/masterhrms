# LinePay — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | LinePay |
| **Full Marketplace Title** | LinePay – Dash SaaS Add-On |
| **SEO Positioning Headline** | LINE Pay Wallet Payment Integration for Japan and Taiwan |
| **Slug / Product ID** | `linepay-dash-saas-add-on` (WP ID: `20825`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #316 of 328 |
| **Price** | $29 |
| **Sales & Rating** | 3 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 04 March 2025 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/linepay-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/linepay-payment-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=LinePay |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 22 Sections · 664 Words |

---

## 2. Core Add-On Function

LINE Pay integrates East and Southeast Asia's iconic messaging-linked digital wallet into WorkDo Dash SaaS, targeting Taiwan, Japan, Thailand, and US cross-border merchants across TWD, JPY, THB, and USD. Priced at $29, it allows Super Admins to process one-time SaaS plan purchases and Companies to collect frictionless wallet payments across Bookings, Beauty Spa Management (including v8.2 Gift Cards), LMS Course Purchases, Laundry, and Events Management. By tapping directly into the massive daily active user base of the LINE messaging super-app, it eliminates card entry friction and lifts APAC mobile checkout conversions.

### Primary Roles & Actors
- **Super Admin (APAC SaaS Platform Operator)**
- **Company Merchant Administrator (Taiwan / Thailand / Japan)**
- **LINE App Digital Wallet User**
- **APAC Operations & Workflow Manager**

### Key Functional Capabilities
- Mode-aware configuration storing LinePay Mode (Sandbox/Live), Channel ID, and Channel Secret Key across Super Admin and Company Settings
- Regional APAC digital wallet support serving Taiwan (TWD), Japan (JPY), Thailand (THB), and USD transactions
- Direct LINE messaging app wallet checkout delivering instant payment confirmation and real-time Dash SaaS workflow updates
- One-time Super Admin plan checkout isolated from Company Login -> Settings -> System Settings -> LinePay Settings
- Cross-module payment collection covering Bookings, Beauty Spa Management (plus v8.2 Gift Cards), LMS, Laundry, and Events

### Cross-Module Ecosystem Touchpoints
`Account` · `Super Admin` · `Workflow` · `LMS`

---

## 3. High-Level Add-On Flow

Administrators register through LINE Pay's Sandbox portal (`developers-pay.line.me/sandbox`) or Merchant Center (`pay.line.me`) to obtain their Channel ID and Channel Secret Key, then configure LinePay Mode, Channel ID, and Channel Secret Key under Super Admin Settings -> LinePay Settings or Company Login -> Settings -> System Settings -> LinePay Settings. When a customer selects LINE Pay at checkout for a plan, booking, spa gift card, or LMS course, Dash SaaS signs a payment request with the Channel Secret and sends the user into their LINE wallet to approve the charge. Upon approval and redirect to the confirmation callback, Dash SaaS executes LINE Pay's final confirm API call, marks the order Paid, and provisions the service or plan.

```mermaid
flowchart TD
  A["Activate LINE Pay and Save Mode, Channel ID, and Secret Key"] --> B["Sign HMAC-SHA256 /v3/payments/request Call"]
  B --> C["Open LINE Pay Web or LINE Mobile App Wallet"]
  C --> D["User Approves Payment Inside LINE App"]
  D --> E["Callback Receives transactionId and Calls /confirm API"]
  E --> F{"LINE Pay ReturnCode Equals 0000?"}
  F -->|"0000 Confirmed"| G["Mark Plan, Booking, LMS, or Spa Gift Card Paid"]
  F -->|"Error or Unconfirmed"| H["Keep Order Unpaid and Log LINE Error Code"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| LINE Pay Channel Configuration | Admin selects Sandbox/Live mode and enters Channel ID and Channel Secret Key in LinePay Settings | Stores credentials targeting `sandbox-api-pay.line.me` or `api-pay.line.me` and enables LINE Pay checkout | Displays saved confirmation and reveals LINE Pay payment tab on eligible APAC checkouts |
| Online API v3 Payment Request | Customer clicks Pay with LINE Pay on a Plan, Booking, Beauty Spa Gift Card, or LMS course | Generates UUID nonce and HMAC-SHA256 `X-LINE-Authorization` header using Channel Secret Key, posting order to `/v3/payments/request` | Returns `paymentUrl.web` / `paymentUrl.app` and launches LINE Pay authorization flow |
| Two-Phase Confirm Capture | Customer authorizes payment in LINE app and redirects back to `confirmUrl` with `transactionId` | Server immediately invokes `POST /v3/payments/{transactionId}/confirm` with exact amount and currency, verifying `returnCode === '0000'` | Captures wallet funds, records LINE transactionId, and activates booking, course, or plan upgrade |
| Currency Precision Error or Cancelled Wallet Auth | Decimal amount sent for JPY/TWD (`returnCode 1104/1172`) or customer taps Cancel inside LINE app | Logs LINE Pay numeric returnCode and aborts capture without activating service | Displays clear payment failure toast prompting customer to retry |


---

## 5. Changelog & Version History

- **Published:** 04 March 2025 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v7.4` | April 21st 2026 | Updated | Add-on : LinePay Updated |
| `v6.1` | March 21st 2025 | Added | Add-on : LinePay Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Enforce LINE Pay Online API v3 HMAC-SHA256 Signing & Idempotent /confirm Recovery**
   Ensure full Online API v3 compliance (`X-LINE-ChannelId`, `X-LINE-Authorization-Nonce`, `X-LINE-Authorization`) and add a background `/v3/payments/requests/{transactionId}/check` reconciliation job so users who close the LINE app before returning to `confirmUrl` never leave authorized funds uncaptured.

2. **[Security & Compliance] Enforce Zero-Decimal Currency Validation (TWD/JPY vs THB/USD) & Nonce Replay Guards**
   LINE Pay rejects fractional decimals on `TWD` and `JPY` while allowing decimals on `THB` and `USD`. Enforce strict currency precision rules before signing and bind each `orderId` to an idempotent state lock to prevent double-confirmation.

3. **[Workflow & Automation] Integrate LINE Pay Refund API & Mobile App Deep-Link Routing**
   Detect mobile user agents to open `paymentUrl.app` directly inside the native LINE app instead of forcing desktop QR scans, and wire `POST /v3/payments/{transactionId}/refund` into Dash SaaS booking/spa cancellation buttons.

4. **[UX & UI] Surface Regional Market Guidance (Taiwan/Thailand Active vs Japan Migration)**
   Add inline regional currency hints in LinePay Settings guiding Japanese merchants to pair or transition to the PayPay gateway following LINE Pay Japan's service consolidation, while highlighting Taiwan (`TWD`) and Thailand (`THB`) optimization.

5. **[Master HRMS Integration] APAC Employee Welfare/Event Wallet Checkout & LINE Messaging Receipt Alerts**
   Pair LINE Pay with Master HRMS in Taiwan and Thailand so employees and external learners pay for corporate events, training modules, or HRIS plans via LINE Wallet and receive instant payment receipts via LINE Messaging API.
