# Moneris — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Moneris |
| **Full Marketplace Title** | Moneris – Dash SaaS Add-On |
| **SEO Positioning Headline** | Moneris Payment Gateway Integration for Canadian Business |
| **Slug / Product ID** | `moneris-dash-saas-add-on` (WP ID: `20354`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #283 of 328 |
| **Price** | $29 |
| **Sales & Rating** | 5 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 12 February 2025 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/moneris-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/moneris-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Moneris |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 24 Sections · 691 Words |

---

## 2. Core Add-On Function

Moneris integrates Canada's leading card acquirer and payment processor into WorkDo Dash SaaS, supporting Canadian Dollar (CAD) and international multi-currency transactions (USD, EUR, GBP, AUD, JPY, INR, CNY) across Visa, Mastercard, and debit rails. Configured independently under Super Admin Settings (for SaaS plan purchases) and Company Settings (for Bookings, Beauty Spa Management including v8.2 Gift Cards, LMS, Parking, and Laundry), it provides real-time encrypted authorization with automated Dash SaaS payment reconciliation. Priced in the $29 enterprise tier, it targets Canadian SMBs and multi-location service providers requiring direct domestic acquiring.

### Primary Roles & Actors
- **Super Admin (Canadian SaaS Platform Billing)**
- **Company Merchant Administrator (Canadian / North American Business)**
- **Cardholder Paying via Credit or Debit Card**
- **Finance & Reconciliation Controller**

### Key Functional Capabilities
- Moneris Developer Portal OAuth credential configuration capturing Key, Client Key, and Client Secret Key per tenant
- Real-time credit and debit card authorization (Visa, Mastercard, Canadian debit) with built-in fraud protection
- Automated payment status synchronization updating Dash SaaS financial records without manual reconciliation
- Dual-tenant configuration isolating Super Admin subscription plan checkout from Company customer billing
- Cross-module payment collection across Plans, Bookings, Beauty Spa Management (plus v8.2 Gift Cards), LMS, Parking, and Laundry

### Cross-Module Ecosystem Touchpoints
`Account` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

Administrators activate the Moneris Add-On, register an application at the Moneris Developer Portal (api-developer.moneris.com) under Access & Credentials to generate an API Key, Client ID, and Client Secret for OAuth communication, and enter Key, Client Key, and Client Secret Key under Super Admin Settings -> Moneris Settings or Company Login -> Settings -> Moneris Settings. When a tenant upgrades a plan or a customer checks out for a booking, spa gift card, or LMS course, Dash SaaS authenticates with Moneris, renders the card payment flow, authorizes the charge in real time, and syncs the confirmed receipt into Dash SaaS billing ledgers.

```mermaid
flowchart TD
  A["Activate Moneris Add-On"] --> B["Configure Key, Client Key, and Client Secret Key"]
  B --> C["Request OAuth Token and Preload Moneris Session"]
  C --> D["Customer Enters Visa, Mastercard, or Debit Details"]
  D --> E["Moneris Runs Fraud Checks and Real-Time Auth"]
  E --> F{"Moneris Receipt Approved?"}
  F -->|"Approved"| G["Auto-Sync Ledger and Unlock Plan or Booking"]
  F -->|"Declined"| H["Display Card Decline Error and Retain Unpaid State"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Moneris OAuth Credential Save | Admin enters Key, Client Key, and Client Secret Key in Moneris Settings and clicks Save | Saves OAuth application credentials under the active tenant scope and enables Moneris gateway routing | Displays saved toast notification and unlocks Moneris payment selection at checkout |
| Checkout Session Preload | Customer selects Moneris on a Plan, Booking, Beauty Spa Gift Card, or LMS Course checkout | Authenticates via OAuth credentials and initializes Moneris payment session with order amount and CAD/USD currency | Presents Moneris encrypted payment form to capture card or debit details |
| Real-Time Authorization & Receipt Sync | Customer submits payment and Moneris returns an approved authorization receipt | Verifies receipt status server-side, records Moneris reference number, and reconciles Dash SaaS invoice/booking | Marks order Paid immediately and provisions booking confirmation or subscription plan upgrade |
| Decline or OAuth Token Expiry | Card is declined by Canadian issuer or OAuth token fails validation | Logs Moneris response code without activating service or plan quota | Renders inline payment error alert prompting retry or admin credential inspection |


---

## 5. Changelog & Version History

- **Published:** 12 February 2025 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v7.5` | May 13th 2026 | Updated | Add-on : Moneris Updated |
| `v5.9` | February 19th 2025 | Added | Add-on : Moneris Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Align Credential Model with Moneris Checkout (Store ID, API Token, Checkout ID) & QA/Prod Toggle**
   Production Canadian merchants typically operate Moneris Checkout (`store_id`, `api_token`, `checkout_id`, `environment: qa|prod`) or Moneris Gateway OAuth with cached access tokens. Add an explicit QA/Production selector, align field labels with Moneris portal terminology, and cache OAuth tokens safely until expiry.

2. **[Workflow & Automation] Add Moneris Vault Tokenization for Recurring SaaS Plans & Interac Debit Support**
   Enable Moneris Vault data keys so Canadian SaaS tenants can set up automated monthly subscription billing without re-entering cards, and explicitly handle Interac Debit/Online redirect confirmation flows for domestic Canadian payers.

3. **[Security & Compliance] Enforce Moneris Checkout Hosted Tokenization & Receipt Inquiry Verification**
   Keep Dash SaaS within PCI SAQ-A by preloading Moneris Checkout hosted iframes and executing a mandatory server-side `receipt` API call using the returned ticket before fulfilling orders.

4. **[UX & UI] Support Canadian Provincial Tax Breakdown (GST/HST/PST/QST) and Fix Misleading Copy**
   Pass itemized Canadian provincial tax fields into Moneris receipts for compliant customer billing, add a 'Test Moneris Auth' button, and remove the erroneous cryptocurrency claim from setup documentation.

5. **[Master HRMS Integration] Canadian Multi-Province HRIS Billing & Bilingual EN/FR Receipt Sync**
   Integrate Moneris into Master HRMS for Canadian enterprises to collect CAD/USD HRIS tenant subscriptions, corporate training enrollments, and bilingual English/French (Quebec) tax-compliant payment receipts.
