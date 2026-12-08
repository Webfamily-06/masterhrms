# Paypay — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Paypay |
| **Full Marketplace Title** | Paypay – Dash SaaS Add-On |
| **SEO Positioning Headline** | PayPay QR Code Payment Integration for Japanese Business |
| **Slug / Product ID** | `paypay-dash-saas-add-on` (WP ID: `20406`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #323 of 328 |
| **Price** | $29 |
| **Sales & Rating** | 2 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 17 February 2025 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/paypay-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/paypay-payment-gateway/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Paypay |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 22 Sections · 712 Words |

---

## 2. Core Add-On Function

PayPay integrates Japan's dominant QR-code and mobile digital wallet (65M+ Japanese users) into WorkDo Dash SaaS for seamless Japanese Yen (JPY) online payments. Priced at $29, it empowers Super Admins to collect one-time platform plan payments and Companies to accept instant tap-to-pay wallet transactions across Bookings, Beauty Spa Management (including v8.2 Gift Cards), LMS Course Purchases, Laundry, and Events Management. With instant confirmation, automatic status updates, and deep consumer adoption across Japan, PayPay lets Japanese merchants convert mobile-first customers who avoid credit card entry.

### Primary Roles & Actors
- **Super Admin (Japanese SaaS Platform Operator)**
- **Company Merchant Administrator (Japan)**
- **Japanese PayPay Mobile Wallet Customer (JPY Payer)**
- **Store / Booking Operations Clerk**

### Key Functional Capabilities
- Complete four-parameter PayPay Open Payment API configuration storing PayPay Mode (Sandbox/Live), API Key, Secret Key, and Merchant ID
- Native Japanese Yen (JPY) digital wallet and dynamic QR code checkout designed specifically for Japan
- Instant real-time payment authorization with automated payment status updates synced back into Dash SaaS
- Dual-tenant configuration separating Super Admin Settings -> PayPay Settings from Company Settings -> System Settings -> PayPay Settings
- Multi-module Company collection across Bookings, Beauty Spa Management (plus v8.2 Gift Cards), LMS, Laundry, and Events

### Cross-Module Ecosystem Touchpoints
`Account` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

Administrators register at the PayPay Developer Portal (developer.paypay.ne.jp) to retrieve their API Key, Secret Key, and Merchant ID, then save PayPay Mode, API Key, Secret Key, and Merchant ID under Super Admin Settings -> PayPay Settings or Company Login -> Settings -> System Settings -> PayPay Settings. At checkout for a plan, booking, spa gift card, or LMS course, Dash SaaS signs an Open Payment API request creating a dynamic PayPay QR / Web Cashier code in JPY. The customer scans the QR code or jumps straight into the PayPay mobile app to authorize from their balance; PayPay confirms payment in real time and Dash SaaS updates order status automatically.

```mermaid
flowchart TD
  A["Activate PayPay and Save Mode, API Key, Secret, and Merchant ID"] --> B["Sign OPA HMAC-SHA256 Request to POST /v2/codes"]
  B --> C["Display Dynamic PayPay QR or Deep-Link to PayPay App"]
  C --> D["User Taps Pay from JPY Balance Inside PayPay App"]
  D --> E["Poll PayPay Payment Status API or Receive Webhook"]
  E --> F{"PayPay Payment Status COMPLETED?"}
  F -->|"COMPLETED"| G["Auto-Update Ledger and Unlock Plan, LMS, or Booking"]
  F -->|"EXPIRED or FAILED"| H["Expire QR Code and Prompt Fresh Payment"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| PayPay OPA Credential Setup | Admin selects Sandbox/Live mode and enters API Key, Secret Key, and Merchant ID in PayPay Settings | Stores credentials targeting `stg-api.sandbox.paypay.ne.jp` or `api.paypay.ne.jp` with `X-ASSUME-MERCHANT` header binding | Displays saved confirmation and enables PayPay checkout across JPY-configured modules |
| Dynamic QR / Web Cashier Creation | Customer clicks Pay via PayPay on a Plan, Booking, Beauty Spa Gift Card, or LMS invoice | Computes PayPay `hmac OPA-Auth` HMAC-SHA256 signature and calls `POST /v2/codes` with unique `merchantPaymentId` and integer JPY amount | Returns PayPay cashier URL / dynamic QR code so customer can authorize in PayPay app |
| Real-Time Wallet Confirmation | Customer approves payment inside PayPay mobile app | Receives PayPay webhook or polls `GET /v2/codes/payments/{merchantPaymentId}` confirming `status === 'COMPLETED'` | Records PayPay `paymentId`, updates Dash SaaS status to Paid automatically, and activates booking or plan |
| QR Expiry or Non-JPY Currency Rejection | Dynamic QR expiry timer elapses unpaid or workspace attempts checkout in non-JPY currency | Receives `EXPIRED` status or currency validation error without fulfilling order | Displays expired/unsupported notice allowing customer to regenerate a fresh PayPay QR code |


---

## 5. Changelog & Version History

- **Published:** 17 February 2025 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v7.4` | April 21st 2026 | Updated | Add-on : Paypay Updated |
| `v5.9` | February 19th 2025 | Added | Add-on : Paypay Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Add Cross-Device QR Polling Fallback & Idempotent merchantPaymentId Tracking**
   Desktop users scanning a PayPay QR on their phone often never trigger the desktop browser's `redirectUrl`. Implement a 3-second frontend status poller backed by `GET /v2/codes/payments/{merchantPaymentId}` plus PayPay webhook verification so desktop checkout screens update instantly upon mobile approval.

2. **[Security & Compliance] Enforce Strict OPA HMAC-SHA256 Signing, JPY Integer Validation & QR Expiry Guard**
   Strictly enforce `currency === 'JPY'` integer amounts (zero decimals), set explicit QR `expiryDate` timestamps matching booking hold windows, and validate PayPay OPA HMAC-SHA256 epoch/nonce headers against clock skew.

3. **[Architecture & API] Support PayPay PreAuth & Continuous Payments (userAuthorizationId) + Refund API**
   Integrate PayPay Continuous Payments (`/v1/subscription/payments`) for automated monthly Japanese SaaS plan renewals, Auth/Capture (`/v2/payments/preauthorize`) for hotel/spa booking holds, and `POST /v2/refunds` for instant JPY wallet refunds.

4. **[UX & UI] Render Native Mobile App Deep-Link (WEB_LINK) vs Desktop QR Mode Automatically**
   Pass `redirectType: 'WEB_LINK'` with mobile deep-link detection so smartphone shoppers launch the PayPay app in one tap while desktop shoppers see an inline scannable QR code with live countdown.

5. **[Master HRMS Integration] Japanese Enterprise HRIS Billing, Employee QR Welfare & Qualified Invoice (JCT) Sync**
   Connect PayPay into Master HRMS for Japanese organizations to collect JPY HRIS subscriptions and employee cafeteria/event QR payments while stamping Japan Qualified Invoice System (Tekikaku Seikyusho / 10% JCT) registration numbers onto receipts.
