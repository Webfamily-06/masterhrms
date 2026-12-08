# Mollie — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Mollie |
| **Full Marketplace Title** | Mollie – Dash SaaS Add-On |
| **SEO Positioning Headline** | Mollie Payment Gateway Integration for European Business |
| **Slug / Product ID** | `mollie-dash-saas-add-on` (WP ID: `2940`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #182 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 17 sales · 4.7/5 (3 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 25 May 2023 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/mollie-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/payment-gateway-mollie/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Mollie |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 13 Sections · 671 Words |

---

## 2. Core Add-On Function

Connects WorkDo Dash SaaS to Mollie, a developer-friendly European payment service provider operating across the European Union, UK, Switzerland, Poland, Czech Republic, Sweden, US, Canada, Australia, and Singapore (EUR, USD, GBP, CAD, AUD, CHF, CZK, PLN, SEK, SGD). Configured with Mollie API Key, Profile ID, and Partner ID, it powers Super Admin subscription plan purchases and Company-level invoice, retainer, booking, Beauty Spa Gift Card, LMS, parking, and laundry collections.

### Primary Roles & Actors
- **Super Admin**
- **Company Admin**
- **European Accounts Receivable Manager**
- **EU / International Customer**

### Key Functional Capabilities
- Ten-currency European and international processing across EUR, USD, GBP, CAD, AUD, CHF, CZK, PLN, SEK, and SGD
- Structured Mollie credential support capturing Mollie API Key, Mollie Profile ID, and Mollie Partner ID
- Super Admin subscription plan checkout alongside Company invoice template, retainer deposit, and tax-compliant payment workflows
- Cross-module coverage spanning Plans, Invoices, Retainers, Bookings, Beauty Spa Management (with Gift Cards), LMS, Parking, and Laundry
- Hosted Mollie Checkout seamlessly presenting enabled European cards, bank transfers, and digital wallets

### Cross-Module Ecosystem Touchpoints
`Account` · `Invoice` · `Retainer` · `Super Admin`

---

## 3. High-Level Add-On Flow

Administrators purchase and activate the Mollie Add-On, log into my.mollie.com to retrieve their API Key, Website Profile ID, and Partner ID, and enter all three in Super Admin or Company Payment Settings -> Mollie Gateway. When a tenant purchases a subscription plan or a customer pays an invoice, retainer, booking, LMS course, or Beauty Spa Gift Card, Dash SaaS creates a Mollie payment via the Mollie Payments API, redirects the buyer to Mollie's hosted checkout to pay with cards, bank transfer, or European local rails, verifies the payment status via Mollie's API/webhook callback, and reconciles the Dash SaaS order or invoice automatically.

```mermaid
flowchart TD
  A["Activate Mollie Add-On"] --> B["Enter Mollie API Key, Profile ID & Partner ID in Settings"]
  B --> C["User Initiates Plan, Invoice, Retainer, Booking, or Spa Gift Card"]
  C --> D["Dash SaaS Calls Mollie Payments API with Profile ID & Redirect URL"]
  D --> E["Redirect Buyer to Mollie Hosted Checkout for EU/Global Methods"]
  E --> F["Mollie Posts Payment ID to Webhook & Dash Re-Fetches Status"]
  F -->|"paid"| G["Mark Invoice/Plan/Retainer Paid & Confirm Booking or Gift Card"]
  F -->|"failed / expired / canceled"| H["Preserve Unpaid State & Show Retry Option"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Mollie Credentials Setup | Admin inputs Mollie API Key, Profile ID, and Partner ID in Payment Settings -> Mollie Gateway and clicks Save | Stores Mollie credentials (test_ or live_ API key plus Profile/Partner identifiers) for the active scope | Displays saved confirmation and activates Mollie across eligible Dash SaaS checkout modules |
| Payment Creation & Hosted Redirect | Customer clicks Pay with Mollie on an Invoice, Retainer, Plan, Booking, LMS course, or Gift Card | Sends POST /v2/payments with decimal-formatted value/currency, description, redirectUrl, and webhookUrl | Redirects buyer to Mollie's hosted checkout URL showing active methods for that Profile ID |
| Webhook Status Fetch & Settlement | Buyer completes payment and Mollie triggers webhookUrl or returns browser to redirectUrl | Calls GET /v2/payments/{id} using Mollie API Key to verify authoritative status === 'paid' (preventing client spoof) | Updates invoice/retainer/plan status to Paid, activates service or Gift Card, and logs Mollie tr_ reference |
| Expired / Canceled Bank or Wallet Flow | Customer cancels on Mollie checkout or SEPA bank transfer expires unpaid | Detects status 'canceled' or 'expired' from Mollie API and leaves Dash SaaS entitlements unchanged | Displays cancellation banner and lets customer retry payment |


---

## 5. Changelog & Version History

- **Published:** 25 May 2023 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v1.3` | Jun 30th 2023 | Added | Payment Gateway Add-on : Mollie Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[UX & UI] Expose European Local Payment Rails (iDEAL, Bancontact, SEPA, Klarna, TWINT) & Fix Copy**
   Replace the erroneous 'Southeast Asia' copy in docs/UI and query Mollie's Methods API dynamically per checkout currency/locale so European buyers see native iDEAL (NL), Bancontact (BE), Giropay/SOFORT (DE), Przelewy24/BLIK (PL), and TWINT (CH) badges.

2. **[Workflow & Automation] Implement Mollie Mandates & Subscriptions for SEPA Direct Debit Plan Renewals**
   Use Mollie Customers + First-Payment Mandates (sequenceType: first -> recurring) so European SaaS tenants can authorize iDEAL/Bancontact/card once and renew monthly WorkDo plans automatically via SEPA Direct Debit.

3. **[Architecture & API] Support Mollie Connect OAuth & Split Settlements Using Partner ID**
   The UI already collects Mollie Partner ID; wire it into Mollie Connect OAuth onboarding and applicationFee routing so multi-tenant SaaS marketplaces can onboard sub-merchants cleanly and collect platform fees.

4. **[Security & Compliance] Handle Asynchronous 'pending' SEPA Transfers & Chargeback Webhooks**
   Handle Mollie's intermediate 'pending' and post-settlement 'charged_back'/'refunded' webhook states cleanly via server-to-server GET /v2/payments/{id} lookups so SEPA transfers never falsely appear failed and chargebacks auto-flag accounts.

5. **[Master HRMS Integration] Sync Mollie Settlements API with EU VAT & Multi-Entity GL Reconciliation**
   In Master HRMS for European entities, consume Mollie's Settlements API (/v2/settlements) to break out gross receipts, Mollie processing fees, refunds, and chargebacks into automated EUR/CHF/PLN bank-reconciliation journals.
