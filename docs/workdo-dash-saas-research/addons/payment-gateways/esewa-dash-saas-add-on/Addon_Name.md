# Esewa — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Esewa |
| **Full Marketplace Title** | Esewa – Dash SaaS Add-On |
| **SEO Positioning Headline** | eSewa Payment Gateway Integration for Nepali Merchants |
| **Slug / Product ID** | `esewa-dash-saas-add-on` (WP ID: `15258`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #295 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 4 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 05 July 2024 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/esewa-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/esewa-payment-gateway-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Esewa |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 19 Sections · 554 Words |

---

## 2. Core Add-On Function

eSewa integrates Nepal's most ubiquitous digital wallet and online payment platform into WorkDo Dash SaaS, enabling Nepali merchants to accept Nepalese Rupee (NPR) payments from millions of local eSewa users. Super Admins use eSewa to process one-time platform plan purchases and upgrades, while Companies deploy it across Bookings, Beauty Spa Management (including v8.2 Gift Cards), LMS Course Purchases, Laundry, and Events Management. With strong domestic brand trust and multi-layered wallet authentication, eSewa removes card-access barriers for everyday Nepali online commerce.

### Primary Roles & Actors
- **Super Admin (Nepali SaaS Platform Operator)**
- **Company Merchant Administrator (Nepal)**
- **Nepali eSewa Digital Wallet Customer**
- **Tenant Finance & Order Clerk**

### Key Functional Capabilities
- Streamlined two-credential configuration storing eSewa Merchant ID and Secret Key under Super Admin and Company Settings
- Direct Nepalese Rupee (NPR) wallet checkout serving Nepal's largest consumer digital payment base
- Super Admin one-time subscription plan activation and tier upgrade checkout
- Company-side payment collection across Bookings, Beauty Spa Management (plus v8.2 Gift Cards), LMS, Laundry, and Events
- Multi-layered eSewa wallet encryption and transaction verification back into Dash SaaS modules

### Cross-Module Ecosystem Touchpoints
`Account` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

Administrators activate the eSewa Add-On, obtain their Merchant ID (Product Code) and Secret Key from eSewa's developer documentation (esewa.com.np), and enter them under Super Admin Settings -> eSewa Settings or Company Login -> Settings -> System Settings -> eSewa Settings. When a customer selects eSewa on a plan purchase, booking, spa gift card, or LMS course, Dash SaaS prepares a signed NPR payment form and redirects the payer to eSewa's wallet authentication page. After the user approves via eSewa MPIN/OTP, eSewa redirects back to Dash SaaS with a signed response payload; Dash SaaS verifies transaction authenticity against the Secret Key, updates payment status to Paid, and confirms the booking or plan.

```mermaid
flowchart TD
  A["Activate eSewa and Save Merchant ID and Secret Key"] --> B["Customer Selects eSewa at NPR Checkout"]
  B --> C["Sign ePay v2 Payload with HMAC-SHA256"]
  C --> D["Redirect Payer to eSewa Wallet MPIN Login"]
  D --> E["eSewa Returns Base64 Response to Callback URL"]
  E --> F{"Verify HMAC Signature and Status API?"}
  F -->|"COMPLETE"| G["Confirm Plan, Booking, LMS, or Spa Gift Card"]
  F -->|"Failed or Ambiguous"| H["Leave Order Unpaid and Prompt Retry"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| eSewa Gateway Configuration | Admin inputs eSewa Merchant ID and Secret Key and saves settings | Stores tenant-isolated eSewa credentials and enables eSewa gateway for NPR checkouts | Displays saved confirmation and renders eSewa option across enabled checkout pages |
| Signed Payment Form Dispatch | Customer clicks Pay via eSewa on a Plan, Booking, Beauty Spa Gift Card, or LMS course | Generates unique transaction_uuid and computes HMAC-SHA256 signature over total_amount, transaction_uuid, and product_code using Secret Key | Submits signed form and redirects customer cleanly to eSewa wallet login portal |
| Wallet Confirmation & Verification | Payer completes eSewa wallet OTP and returns to Dash SaaS success callback | Decodes base64 response, validates HMAC signature with Secret Key, and confirms COMPLETE status with eSewa Transaction Status API | Records eSewa ref_id, marks order Paid, and immediately provisions plan or booking |
| Cancelled Wallet Login or Signature Failure | User clicks Cancel on eSewa portal or callback signature fails cryptographic check | Aborts order fulfillment and logs failed/tampered callback attempt | Redirects customer to Dash SaaS checkout with clear error banner and retry button |


---

## 5. Changelog & Version History

- **Published:** 05 July 2024 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v7.4` | April 21st 2026 | Updated | Add-on : Esewa Updated |
| `v4.4` | July 19th 2024 | Added | Add-on : Esewa Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Add Explicit Sandbox vs Production Mode Toggle for eSewa ePay v2**
   Add a Sandbox/Live selector switching automatically between `rc-epay.esewa.com.np` and `epay.esewa.com.np`, and align labels clearly (`Product Code / Merchant ID` and `HMAC Secret Key`) to match eSewa ePay v2 specifications.

2. **[Security & Compliance] Mandate Server-Side eSewa Transaction Status Check Beyond Base64 Callback**
   Never trust browser redirect parameters alone. After verifying the HMAC-SHA256 signature on the decoded base64 response, invoke eSewa's server-side `/api/epay/transaction/status/` endpoint checking `product_code`, `total_amount`, and `status === 'COMPLETE'`.

3. **[Workflow & Automation] Enforce Strict UUID Uniqueness & Reconcile Dropped Mobile Wallet Returns**
   Guarantee globally unique `transaction_uuid` values per retry attempt (eSewa rejects duplicate UUIDs) and run a scheduled status-check job for `AMBIGUOUS` or browser-dropped wallet payments so completed NPR debits never go uncredited.

4. **[UX & UI] Enforce NPR Currency Guard & Itemized Tax/Service Charge Math**
   Restrict eSewa checkout visibility to NPR workspaces and ensure `amount + tax_amount + product_service_charge + product_delivery_charge === total_amount` strictly to prevent eSewa signature rejections on discounted or taxed bookings.

5. **[Master HRMS Integration] Nepali Employee Welfare, Training & Canteen Wallet Collections**
   Integrate eSewa ePay v2 into Master HRMS for Nepali employers to collect employee certification/LMS fees, corporate event registrations, and optional cafeteria/welfare settlements directly into NPR accounting ledgers.
