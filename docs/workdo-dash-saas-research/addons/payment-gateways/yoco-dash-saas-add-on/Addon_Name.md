# Yoco — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Yoco |
| **Full Marketplace Title** | Yoco – Dash SaaS Add-On |
| **SEO Positioning Headline** | Yoco Payment Gateway Integration for South African SMEs |
| **Slug / Product ID** | `yoco-dash-saas-add-on` (WP ID: `24681`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #292 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 5 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 11 July 2025 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/yoco-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/yoco-add-on-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Yoco |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 23 Sections · 617 Words |

---

## 2. Core Add-On Function

Yoco equips South African SMEs on WorkDo Dash SaaS with a modern, transaction-fee-only (zero fixed monthly fee) ZAR payment gateway supporting Visa, Mastercard, and Apple Pay across online checkouts and omnichannel operations. Super Admins utilize Yoco for straightforward one-time platform plan purchases, while Company tenants collect ZAR customer payments across Bookings, Beauty Spa Management (including v8.2 Gift Cards), LMS Course Purchases, Parking, Hotel, Laundry, and Events with 1-2 business day direct bank settlement. Its clean API and frictionless SME onboarding make it an accessible alternative to traditional South African merchant bank accounts.

### Primary Roles & Actors
- **Super Admin (South African SaaS Plan Billing)**
- **South African SME Company Owner / Admin**
- **ZAR Online Shopper (Card / Apple Pay Payer)**
- **SME Bookkeeper**

### Key Functional Capabilities
- Clean three-control configuration panel featuring Enable Yoco toggle, Public Key, and Secret Key for Super Admin and Company levels
- South African Rand (ZAR) online payment acceptance supporting Visa, Mastercard, and Apple Pay
- Real-time one-time Super Admin subscription plan billing with accurate status tracking
- Comprehensive Company-side checkout coverage across Plans, LMS, Bookings, Beauty Spa Management (plus v8.2 Gift Cards), Parking, Hotel, Laundry, and Events
- Transaction-based pricing alignment with fast 1-2 business day bank payout settlements

### Cross-Module Ecosystem Touchpoints
`Account` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

Administrators activate the Yoco Add-On, retrieve their Public Key (client-side) and Secret Key (server-side verification) from the Yoco Developer Portal (developer.yoco.com/online/resources/integration-keys/), and enter them alongside the Enable Yoco switch in Super Admin Settings -> Yoco Settings or Company Login -> Settings -> Yoco Settings. At checkout for a plan, booking, spa gift card, or LMS course, Dash SaaS initializes a ZAR payment session via Yoco's API and presents the Yoco card/Apple Pay checkout experience. Once Yoco authorizes and confirms the charge using the Secret Key, Dash SaaS marks the order Paid in real time and unlocks the purchased service or subscription.

```mermaid
flowchart TD
  A["Activate Yoco Add-On"] --> B["Toggle Enable Yoco and Save Public and Secret Keys"]
  B --> C["Customer Selects Yoco at ZAR Checkout"]
  C --> D["Create Yoco Checkout Session in ZAR Cents"]
  D --> E["Payer Completes Visa, Mastercard, or Apple Pay 3DS"]
  E --> F{"Yoco Webhook or Server Verification Succeeded?"}
  F -->|"Succeeded"| G["Confirm Plan, LMS, Booking, or Spa Gift Card"]
  F -->|"Failed or Cancelled"| H["Return to Checkout and Display Error Banner"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Yoco Credential Activation | Admin enables Yoco toggle and submits Public Key and Secret Key under Yoco Settings | Stores tenant-level Yoco keys and registers Yoco across enabled South African checkout modules | Confirms settings save and renders Yoco payment tab for ZAR transactions |
| Checkout Session Creation | Customer clicks Pay with Yoco on a Plan, Booking, Beauty Spa Gift Card, or LMS invoice | Converts ZAR total to integer cents, attaches success/cancel URLs and metadata, and calls Yoco Checkout API with Bearer Secret Key | Opens Yoco hosted checkout / card & Apple Pay payment interface |
| Payment Authorization & Ledger Sync | Customer completes 3D Secure card or Apple Pay authentication | Validates payment completion via server-side Secret Key verification and reconciles checkout ID | Updates Dash SaaS payment status to Paid in real time and confirms booking, course, or plan upgrade |
| Minimum Amount or 3DS Failure | Transaction amount falls below Yoco R2.00 (200 cents) minimum or 3DS authentication fails | Catches Yoco API 400/declined response and leaves order unpaid | Displays actionable checkout error prompting customer to retry with another card |


---

## 5. Changelog & Version History

- **Published:** 11 July 2025 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v7.3` | April 3rd 2026 | Updated | Add-on : Yoco Updated |
| `v6.5` | July 14th 2025 | Added | Add-on : Yoco Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Auto-Register Yoco Checkout Webhooks & Verify Svix HMAC Signatures**
   Modern Yoco Checkout API (`payments.yoco.com/api/checkouts`) delivers asynchronous `payment.succeeded` webhooks signed via `webhook-id`, `webhook-timestamp`, and `webhook-signature` headers. Auto-register the tenant webhook via `/api/webhooks`, store the returned signing secret encrypted, and verify HMAC signatures on every event.

2. **[UX & UI] Auto-Detect sk_test_ vs sk_live_ Key Mode & Fix Razorpay Copy-Paste Heading**
   Inspect key prefixes (`pk_test_`/`sk_test_` vs `pk_live_`/`sk_live_`) on input to render an unmistakable Sandbox vs Live status badge, prevent mixing test public keys with live secret keys, and correct the 'Configure Razorpay Gateway' heading.

3. **[Workflow & Automation] Integrate Yoco Refunds API with Idempotency Keys & R2 Minimum Guard**
   Expose one-click full/partial refunds (`POST /api/checkouts/{id}/refund`) with UUID `Idempotency-Key` headers for Beauty Spa and Booking cancellations, and validate `amount >= 200` cents (R2.00 ZAR) before calling Yoco.

4. **[Architecture & API] Align Adapter Fully with Yoco Checkout API v1 (Deprecating Legacy Inline SDK)**
   Yoco deprecated its legacy client-side Public Key Inline SDK in favor of server-initiated Checkout API v1 using Bearer Secret Keys. Make Public Key optional for legacy fallback while defaulting new tenants to Checkout API v1 with Apple Pay and Instant EFT support.

5. **[Master HRMS Integration] South African SME HRIS Subscription Checkout & Employee Perk Store Billing**
   Integrate Yoco Checkout into Master HRMS for South African SMEs to pay monthly HRIS workspace subscriptions in ZAR, collect employee merchandise/training fees via Apple Pay or card, and match 1-2 day bank settlements to accounting journals.
