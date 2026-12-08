# PowerTranz — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | PowerTranz |
| **Full Marketplace Title** | PowerTranz – Dash SaaS Add-On |
| **SEO Positioning Headline** | PowerTranz Payment Gateway Integration for the Caribbean |
| **Slug / Product ID** | `powertranz-dash-saas-add-on` (WP ID: `15979`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #281 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 5 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 22 July 2024 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/powertranz-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/powertranz-payment-gateway-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=PowerTranz |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 22 Sections · 692 Words |

---

## 2. Core Add-On Function

PowerTranz (First Atlantic Commerce's modern 3DS2 gateway) brings specialized Caribbean multi-currency card acquiring into WorkDo Dash SaaS, serving Bermuda, the Cayman Islands, the Bahamas, Barbados, Jamaica, and Trinidad and Tobago across USD, BMD, XCD, JMD, and TTD. It allows Super Admins to process platform subscription plans and enables Company tenants to collect credit/debit card payments across Bookings, Beauty Spa Management (including v8.2 Gift Cards), LMS Course Purchases, Parking, and Laundry. Its PCI-compliant architecture and regional acquiring bank connectivity address a historically underserved Caribbean e-commerce market.

### Primary Roles & Actors
- **Super Admin (Caribbean SaaS Platform Operator)**
- **Company Merchant Administrator (Caribbean Hospitality / Services)**
- **Caribbean Cardholder (3DS2 Authenticated Payer)**
- **Acquiring Bank Onboarding & Finance Manager**

### Key Functional Capabilities
- Environment-aware credential panel capturing Mode (Sandbox/Production), PowerTranz ID, PowerTranz Password, and custom Production URL
- Caribbean regional currency support covering USD, BMD, XCD, JMD, and TTD across six island jurisdictions
- PCI-compliant real-time credit and debit card processing with 3D Secure 2 authentication support
- Dual-scope billing separating Super Admin subscription plan upgrades from Company customer checkouts
- Cross-module payment acceptance for Bookings, Beauty Spa Management (with v8.2 Gift Cards), LMS, Parking, and Laundry

### Cross-Module Ecosystem Touchpoints
`Account` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

Before configuration, merchants apply for a PowerTranz account via powertranz.com and receive Sandbox credentials (followed by Production credentials and an assigned Production URL after certification) from their PowerTranz account manager. Administrators enter Mode, PowerTranz Id, PowerTranz Password, and Production URL (when live) under Super Admin Settings -> PowerTranz Settings or Company Login -> Settings -> PowerTranz Settings. At checkout for a plan, booking, spa gift card, or LMS course, Dash SaaS submits the card/SPI payment request to PowerTranz's Sandbox or Production endpoint, completes 3DS2 cardholder verification if challenged, settles the transaction in real time, and updates the Dash SaaS order status.

```mermaid
flowchart TD
  A["Configure PowerTranz Mode, ID, Password, and Production URL"] --> B["Customer Chooses PowerTranz at Caribbean Checkout"]
  B --> C["Send SPI Auth Request with PowerTranz Headers"]
  C --> D["Cardholder Completes 3DS2 Challenge if Required"]
  D --> E["Execute SPI Payment Completion Using SpiToken"]
  E --> F{"IsoResponseCode Equals 00?"}
  F -->|"Approved"| G["Mark Plan, Booking, Spa Gift Card, or LMS Paid"]
  F -->|"Declined"| H["Log ISO Decline Code and Show Error"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Credential & Endpoint Configuration | Admin selects Sandbox or Production mode and saves PowerTranz ID, Password, and Production URL | Stores credentials, validates required Production URL when Production mode is selected, and activates PowerTranz | Displays saved confirmation and surfaces PowerTranz across eligible checkout screens |
| SPI Authentication & 3DS2 Initiation | Customer pays for a Plan, Booking, Beauty Spa Gift Card, or LMS course via PowerTranz | Sends authenticated request with PowerTranz-PowerTranzId/Password headers and ISO-4217 numeric currency code | Presents 3DS2 challenge frame or processes frictionless authorization seamlessly |
| Two-Step SPI Payment Completion | 3DS2 callback returns SpiToken to Dash SaaS after cardholder authentication | Server invokes PowerTranz `/api/spi/payment` endpoint with SpiToken and validates `IsoResponseCode === '00'` | Confirms settlement, stores TransactionIdentifier, and activates booking or SaaS plan |
| Caribbean Acquirer Decline or Timeout | Issuing bank fails 3DS2 challenge or returns non-00 ISO response code (e.g., 05 Do Not Honor) | Logs ISO response and ECI value without fulfilling booking or upgrading subscription | Displays user-friendly decline notification allowing card retry |


---

## 5. Changelog & Version History

- **Published:** 22 July 2024 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v7.5` | May 13th 2026 | Updated | Add-on : PowerTranz Updated |
| `v4.5` | August 7th 2024 | Added | Add-on : PowerTranz Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Enforce Strict Production URL Allowlist to Prevent Tenant SSRF Attacks**
   Allowing Company Admins to enter an arbitrary `Production URL` creates a Server-Side Request Forgery (SSRF) risk if unvalidated. Restrict the Production URL field strictly to HTTPS domains matching PowerTranz/FAC hostnames (e.g., `*.ptranz.com` / `*.firstatlanticcommerce.com`) and encrypt stored PowerTranz Passwords at rest.

2. **[Architecture & API] Implement Explicit ISO-4217 Numeric Currency Mapping & Two-Step SPI Completion**
   PowerTranz API requires ISO-4217 numeric currency codes (`840` USD, `060` BMD, `951` XCD, `388` JMD, `780` TTD). Maintain an authoritative alpha-to-numeric currency map and guarantee server-side `/api/spi/payment` completion with idempotent TransactionIdentifier checks.

3. **[Workflow & Automation] Add Automated Void, Capture & Refund Workflows for Hospitality/Spa Deposits**
   Caribbean resort, spa, and parking operators frequently pre-authorize deposits. Expose PowerTranz Auth-Only, Capture, Void, and Refund API actions directly on Dash SaaS booking records.

4. **[UX & UI] Provide Sandbox Certification Checklist & Live Credential Connectivity Test**
   Because PowerTranz issues Production credentials only after sandbox certification testing, embed an interactive 'Run Sandbox Test Transaction' button in PowerTranz Settings that outputs the TransactionIdentifier and 3DS2 payload needed for FAC onboarding approval.

5. **[Master HRMS Integration] Multi-Island Caribbean HRIS Billing & Multi-Currency Treasury Reconciliation**
   Integrate PowerTranz into Master HRMS for regional Caribbean employers operating across Barbados, Jamaica, Trinidad, and Cayman Islands so tenant billing, employee training payments, and multi-currency (XCD/JMD/TTD/BMD/USD) ledger settlements synchronize cleanly.
