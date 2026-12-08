# Instamojo — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Instamojo |
| **Full Marketplace Title** | Instamojo – Dash SaaS Add-On |
| **SEO Positioning Headline** | Instamojo Payment Gateway Integration for Small Sellers |
| **Slug / Product ID** | `instamojo-dash-saas-add-on` (WP ID: `15261`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #296 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 4 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 05 July 2024 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/instamojo-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/instamojo-payment-gateway-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Instamojo |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 23 Sections · 678 Words |

---

## 2. Core Add-On Function

Instamojo integrates an Indian small-seller and SMB-focused payment gateway into WorkDo Dash SaaS, enabling businesses operating in INR to accept UPI, credit/debit cards, net banking, and digital wallets with rapid low-friction onboarding. Super Admins deploy Instamojo for one-time SaaS plan purchases and upgrades, while Companies collect INR payments across Bookings, Beauty Spa Management (including v8.2 Gift Cards), LMS Course Purchases, Laundry, and Events Management. Its centralized Dash SaaS tracking and simple OAuth2 Client ID/Secret credential model make it ideal for solo entrepreneurs, coaches, and Indian service micro-businesses.

### Primary Roles & Actors
- **Super Admin (Indian SMB SaaS Operator)**
- **Small Business / Solo Company Admin (India)**
- **Indian Customer Paying via UPI, Cards, or Net Banking**
- **Course Creator / Service Booking Manager**

### Key Functional Capabilities
- OAuth2 Client ID and Client Secret credential configuration under Super Admin and Company Settings
- Full Indian payment rail support including UPI, credit/debit cards, net banking, and digital wallets in INR
- One-time Super Admin subscription plan checkout with real-time upgrade activation
- Company-side payment collection across Bookings, Beauty Spa Management (plus v8.2 Gift Cards), LMS, Laundry, and Events
- Centralized transaction visibility recording all Instamojo receipts directly inside Dash SaaS financial logs

### Cross-Module Ecosystem Touchpoints
`Account` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

Administrators activate the Instamojo Add-On, sign up at instamojo.com to obtain their OAuth2 Client ID and Client Secret, and save both fields under Super Admin Settings -> Instamojo Settings or Company Login -> Settings -> Instamojo Settings. When a customer initiates payment for a plan, booking, spa gift card, or LMS course, Dash SaaS exchanges the Client ID and Client Secret for an Instamojo OAuth2 Bearer token, creates an INR payment request link, and directs the payer to Instamojo's UPI/card checkout screen. After payment completion, Instamojo redirects back and notifies Dash SaaS, which verifies the payment ID and marks the plan or service Paid.

```mermaid
flowchart TD
  A["Activate Instamojo and Save Client ID and Client Secret"] --> B["Request OAuth2 Bearer Token from Instamojo"]
  B --> C["Create INR Payment Request via /v2/payment_requests/"]
  C --> D["Customer Pays via UPI, Card, NetBanking, or Wallet"]
  D --> E["Verify payment_id via Instamojo Payments API"]
  E --> F{"Payment Status Credit?"}
  F -->|"Yes"| G["Mark Plan, Booking, LMS, or Spa Gift Card Paid"]
  F -->|"No"| H["Display Decline Notice and Preserve Unpaid Order"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Instamojo OAuth Credential Setup | Admin enters Instamojo Client ID and Client Secret and clicks Save | Persists OAuth2 client credentials in tenant settings and activates Instamojo checkout option | Displays saved toast and exposes Instamojo tab across enabled INR modules |
| Payment Request Link Generation | Customer clicks Pay with Instamojo on a Plan, Booking, Beauty Spa Gift Card, or LMS course | Authenticates via `POST /oauth2/token/` (client_credentials) and creates INR payment request with buyer name, email, phone, and redirect_url | Redirects customer to Instamojo hosted UPI/card/net-banking checkout link |
| Payment Verification & Fulfillment | Customer completes UPI/card payment and returns with `payment_id` and `payment_status=Credit` | Queries Instamojo `/v2/payments/{payment_id}/` server-side to verify `status === true` and exact INR amount | Logs payment transaction in Dash SaaS, marks order Paid, and activates subscription or booking |
| Minimum Amount or OAuth Error | Order is below Instamojo's INR 9 minimum or Client Secret fails OAuth token issuance | Catches HTTP 400/401 from Instamojo API without altering order status | Displays clear payment error alert to user and logs diagnostic detail for admin |


---

## 5. Changelog & Version History

- **Published:** 05 July 2024 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v7.4` | April 21st 2026 | Updated | Add-on : Instamojo Updated |
| `v4.4` | July 19th 2024 | Added | Add-on : Instamojo Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Add Sandbox/Live Toggle and Private Salt Webhook MAC Verification**
   Introduce an explicit Sandbox (`test.instamojo.com`) vs Production (`api.instamojo.com`) mode switch and a Private Salt input so inbound Instamojo webhooks can be verified via HMAC-SHA1 `mac` signature before crediting any order.

2. **[Architecture & API] Cache OAuth2 Access Tokens with Proactive Expiry Refresh**
   Instead of requesting a fresh OAuth2 token on every single checkout click (adding latency and risking rate limits), cache the Instamojo Bearer token per tenant in Redis/database cache until 60 seconds prior to `expires_in`.

3. **[Workflow & Automation] Expose In-App Instamojo Refund API & Repeated-Payment Prevention Flags**
   Always pass `allow_repeated_payments: false` when generating payment requests to stop customers from accidentally paying an invoice twice, and integrate `POST /v2/payments/{id}/refund/` directly into Dash SaaS booking/event cancellation flows.

4. **[UX & UI] Enforce INR Minimum Validation (INR 9+) and Mobile Phone Formatting**
   Validate that checkout totals meet Instamojo's INR 9 minimum and sanitize Indian 10-digit mobile numbers (`+91`) before API submission so SMS/UPI payment requests never fail with schema validation errors.

5. **[Master HRMS Integration] Indian SMB HRIS Subscription Links & Candidate/Training Fee Collection**
   Connect Instamojo into Master HRMS for Indian startups and SMBs to send shareable INR payment links for HRIS workspace plans, external academy courses, or assessment fees with automatic GST receipt logging.
