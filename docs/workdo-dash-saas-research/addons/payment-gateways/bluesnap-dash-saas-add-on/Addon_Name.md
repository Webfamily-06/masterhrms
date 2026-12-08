# BlueSnap — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | BlueSnap |
| **Full Marketplace Title** | BlueSnap – Dash SaaS Add-On |
| **SEO Positioning Headline** | BlueSnap Payment Gateway Integration for Cross-Border Sales |
| **Slug / Product ID** | `bluesnap-dash-saas-add-on` (WP ID: `20575`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #314 of 328 |
| **Price** | $29 |
| **Sales & Rating** | 3 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 24 February 2025 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/bluesnap-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/bluesnap-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=BlueSnap |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 26 Sections · 855 Words |

---

## 2. Core Add-On Function

BlueSnap integrates an all-in-one global payment orchestration and local acquiring gateway into WorkDo Dash SaaS, spanning more than 200 countries and 100+ currencies (AUD, CAD, EUR, GBP, USD, INR, ILS, and more). Priced at $29, it equips Super Admins to manage SaaS subscription billing and Companies to accept cross-border payments across Bookings, Beauty Spa Management (including v8.2 Gift Cards), LMS, Parking, and Laundry while routing transactions through BlueSnap's local acquiring bank network to lift approval rates and lower FX fees. Built-in PCI-DSS and GDPR compliance plus fraud protection make it well suited for international B2B and cross-border SaaS merchants.

### Primary Roles & Actors
- **Super Admin (Cross-Border SaaS Billing Operator)**
- **Company International Commerce Administrator**
- **Global Customer Paying in 100+ Local Currencies**
- **Compliance & Global Acquiring Manager**

### Key Functional Capabilities
- Mode-aware HTTP Basic API configuration capturing Mode (Sandbox/Live), Auth Key (API Username), and Password alongside portal Notify/Return URLs
- Intelligent local-acquiring routing across 200+ countries and 100+ currencies boosting cross-border card authorization rates
- Unified transaction management combining one-time payments, subscription billing capabilities, and real-time fraud protection
- Explicit redirection plus server-side API verification workflow paired with BlueSnap IPN (Notify URL) confirmations
- Dual-tenant billing covering Super Admin Plans and Company Bookings, Beauty Spa Management (plus v8.2 Gift Cards), LMS, Parking, and Laundry

### Cross-Module Ecosystem Touchpoints
`Account` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

Administrators register a BlueSnap merchant account (bluesnap.com), generate API Username and API Password credentials under Settings -> API Settings, configure Notify URL (IPN) and Return URL in the BlueSnap dashboard, and enter Mode, Auth Key, and Password under Super Admin Settings -> BlueSnap Settings or Company Login -> Settings -> BlueSnap Settings. When a customer selects BlueSnap at checkout for a plan, booking, spa gift card, or LMS course, Dash SaaS initiates a BlueSnap checkout/redirect session using API credentials; BlueSnap routes authorization through its optimal local acquirer, fires an IPN notification, redirects to Return URL, and Dash SaaS verifies transaction status via BlueSnap's API before unlocking the order.

```mermaid
flowchart TD
  A["Save BlueSnap Mode, Auth Key (API User), and API Password"] --> B["Configure Notify URL (IPN) and Return URL in BlueSnap"]
  B --> C["Initiate Cross-Border Checkout via BlueSnap API"]
  C --> D["BlueSnap Routes Payment via Local Acquiring Bank"]
  D --> E["Receive IPN Webhook and Return URL Callback"]
  E --> F{"BlueSnap API Transaction Status Approved?"}
  F -->|"Approved"| G["Settle Order and Activate Plan, LMS, or Booking"]
  F -->|"Declined or Fraud Block"| H["Display Decline Error and Retain Unpaid State"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| BlueSnap API Credentials Setup | Admin selects Sandbox/Live Mode and saves Auth Key (API Username) and Password in BlueSnap Settings | Stores Basic Auth credentials targeting sandbox.bluesnap.com or ws.bluesnap.com endpoints | Displays saved confirmation and activates BlueSnap across international checkout flows |
| Cross-Border Checkout Redirection | Customer clicks Pay with BlueSnap on a Plan, Booking, Beauty Spa Gift Card, or LMS course | Authenticates with Basic Auth (`AuthKey:Password`) to initialize BlueSnap hosted checkout/payment session in customer's currency | Redirects payer securely to BlueSnap checkout supporting local cards and regional methods |
| IPN & Server-Side Verification | Local acquiring bank approves charge and BlueSnap posts IPN to Notify URL while redirecting user to Return URL | Backend queries BlueSnap Transactions API using API Username and Password to confirm captured status and amount | Updates Dash SaaS payment status to Paid, records BlueSnap transaction ID, and provisions service or plan |
| IP Whitelist Rejection or Acquirer Decline | Dash SaaS server IP is not allowlisted in BlueSnap API Settings or fraud rules block transaction | Catches HTTP 401/403 IP-authorization error or card decline code without modifying invoice status | Displays payment failure toast and logs BlueSnap error detail for admin IP-allowlist configuration |


---

## 5. Changelog & Version History

- **Published:** 24 February 2025 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v7.5` | May 13th 2026 | Updated | Add-on : BlueSnap Updated |
| `v6.0` | March 3rd 2025 | Added | Add-on : BlueSnap Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Add BlueSnap IPN Data Protection Key Verification & Display Egress Server IP**
   BlueSnap enforces strict server IP whitelisting for API access and supports HMAC-SHA256 IPN validation via a Data Protection Key. Display the Dash SaaS outbound IP cleanly in BlueSnap Settings, rename 'Auth Key' to 'API Username', and add IPN signature verification.

2. **[Architecture & API] Adopt BlueSnap Hosted Payment Fields (PF Token) for In-Page PCI SAQ-A Checkout**
   Use BlueSnap's Hosted Payment Fields (`POST /services/2/payment-fields-tokens`) to embed PCI SAQ-A card, Apple Pay, and Google Pay inputs directly inside Dash SaaS checkout modals with built-in 3DS2 support rather than full-page redirects.

3. **[Workflow & Automation] Wire BlueSnap Subscription Engine & Smart Dunning for Cross-Border SaaS Plans**
   Leverage BlueSnap's native Recurring Subscriptions API (`/services/2/recurring/subscriptions`) and `CHARGE`/`RECURRING_FAILURE` IPNs so Super Admin international plans renew automatically across 100+ currencies with smart retry logic.

4. **[UX & UI] Replace Copy-Pasted BTCPay Crypto Guide & Surface Local Acquiring FX Diagnostics**
   Replace the erroneous BTCPay/Bitcoin text in 'How Does BlueSnap Work?' with accurate local-acquiring documentation and display BlueSnap `processingInfo` approval rates and currency settlement details in transaction logs.

5. **[Master HRMS Integration] GDPR-Compliant Cross-Border HRIS Billing & Multi-Currency Local Acquiring**
   Integrate BlueSnap into Master HRMS for multinational enterprises invoicing subsidiaries and external learners across 200+ countries, optimizing local card approval rates while maintaining GDPR-compliant invoice and tax records.
