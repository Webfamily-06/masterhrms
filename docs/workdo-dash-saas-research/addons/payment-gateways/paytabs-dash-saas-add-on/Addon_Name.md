# PayTabs — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | PayTabs |
| **Full Marketplace Title** | PayTabs – Dash SaaS Add-On |
| **SEO Positioning Headline** | PayTabs Payment Gateway Integration for MENA Business |
| **Slug / Product ID** | `paytabs-dash-saas-add-on` (WP ID: `3395`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #131 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 33 sales · 5/5 (3 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 11 July 2023 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/paytabs-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/payment-gateway-paytabs/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=PayTab |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 19 Sections · 687 Words |

---

## 2. Core Add-On Function

Connects WorkDo Dash SaaS to PayTabs, a PCI-DSS compliant MENA payment gateway operating across the UAE, Saudi Arabia, Egypt, Oman, Jordan, Kuwait, and Iraq while supporting up to 168 currencies. It routes transactions through regional PayTabs API endpoints and hosted payment pages, using the PayTabs Query API to verify Super Admin plan subscriptions and Company customer bookings, LMS purchases, and Beauty Spa Gift Cards.

### Primary Roles & Actors
- **Super Admin**
- **Company Admin**
- **MENA Finance Manager**
- **Customer / Learner / Guest**

### Key Functional Capabilities
- Region-aware endpoint routing via configurable PayTab Region codes (ARE, SAU, OMN, EGY, and additional MENA territories)
- Multi-currency processing across up to 168 currencies including USD, EUR, GBP, AED, SAR, EGP, OMR, JOD, KWD, AUD, CAD, JPY, INR, and CNY
- PCI-DSS compliant Hosted Payment Page accepting Visa, Mastercard, regional MENA cards (mada/Meeza/OmanNet), and digital wallets
- Server-side transaction verification via PayTabs Query API ensuring automated payment reconciliation inside Dash SaaS modules
- Dual Super Admin and Company configuration supporting Plans, Bookings, Beauty Spa Management (with Gift Cards), LMS, Parking, and Laundry

### Cross-Module Ecosystem Touchpoints
`Account` · `Super Admin` · `Workflow` · `LMS`

---

## 3. High-Level Add-On Flow

After activating the paid PayTabs Add-On, merchants register on PayTabs, obtain their Profile ID and Server Key from the Developers portal, and select their business region code (ARE, SAU, OMN, EGY). Super Admins and Company Admins enter Profile ID, Server Key, and Region under Settings -> PayTabs Settings and save. When a tenant purchases a subscription plan or a customer checks out a booking, LMS course, or Beauty Spa Gift Card, Dash SaaS initiates a PayTabs Hosted Payment Page session routed to the regional endpoint, verifies the outcome via PayTabs Query API upon return, automatically updates module payment status, and confirms the booking or plan activation.

```mermaid
flowchart TD
  A["Activate PayTabs Add-On"] --> B["Enter Profile ID, Server Key & Region Code ARE/SAU/OMN/EGY"]
  B --> C["User Initiates Plan, Booking, LMS, or Spa Gift Card Payment"]
  C --> D["Dash SaaS Calls Regional PayTabs API to Create Hosted Payment Page"]
  D --> E["Customer Completes Visa, Mastercard, Regional Card, or Wallet Payment"]
  E --> F{"PayTabs Query API Verification Passed?"}
  F -->|"Authorized"| G["Sync Paid Status to Dash Module & Confirm Plan/Service"]
  F -->|"Declined or Mismatch"| H["Mark Transaction Failed & Prompt Retry"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Regional Credential Setup | Admin enters PayTab Profile ID, PayTab Server Key, selects PayTab Region (ARE/SAU/OMN/EGY), and saves | Maps selected region code to the corresponding regional PayTabs API base URL and stores encrypted credentials | Confirms configuration saved and enables PayTabs checkout option for the active scope |
| Hosted Payment Page Creation | Customer selects PayTabs on Plan Subscription, Booking, LMS, or Beauty Spa Gift Card checkout | Sends payment page creation request with cart_id, cart_currency, cart_amount, and callback/return URLs to regional PayTabs endpoint | Redirects customer browser to PayTabs' PCI-DSS compliant hosted checkout page |
| Query API Reconciliation | PayTabs redirects customer back with tranRef after card/wallet authorization | Calls PayTabs Transaction Query API using Server Key to validate response_status ('A' authorized) and amount integrity | Automatically reconciles order as Paid, activates tenant plan or confirms booking/Gift Card, and updates transaction log |
| Region Mismatch or Authorization Decline | Merchant configures wrong region code or issuing bank declines 3DS authentication | Receives API auth error or non-approved status from PayTabs Query API and halts fulfillment | Displays actionable payment failure banner without activating subscription or reservation |


---

## 5. Changelog & Version History

- **Published:** 11 July 2023 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v5.7` | January 10th 2025 | Updated | Add-on : PayTabs Updated |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Complete Region Map for All Documented MENA Countries (JOR, KWT, IRQ, GLOBAL)**
   Overview lists Jordan, Kuwait, and Iraq alongside UAE/Saudi/Oman/Egypt, yet setup step 3 only enumerates ARE, SAU, OMN, and EGY; add JOR, KWT, GLOBAL endpoint mappings and auto-validate Profile ID against the chosen regional cluster on save.

2. **[Security & Compliance] Verify HMAC-SHA256 Signatures on PayTabs Server-to-Server IPN Callbacks**
   Supplement synchronous Query API checks on browser redirect with an asynchronous IPN callback handler verifying the PayTabs HMAC signature header using the Server Key so dropped mobile redirects still reconcile accurately.

3. **[Workflow & Automation] Support PayTabs Tokenization & Recurring Agreements for Plan Renewals**
   Implement PayTabs Tokenization (tokenise parameter) and recurring agreement charges to automate monthly/annual tenant subscription renewals and retainer auto-debits in SAR/AED.

4. **[UX & UI] Expose Arabic/English RTL Checkout Switching & Fix Boilerplate Copy**
   Pass the active Dash SaaS locale (ar/en) to PayTabs Hosted Payment Page so Gulf customers see native Arabic RTL checkout forms with mada/Apple Pay badges, and remove erroneous 'cryptocurrency' copy from onboarding docs/tooltips.

5. **[Master HRMS Integration] Bind PayTabs Settlements to GCC VAT (ZATCA/FTA) Invoicing**
   In Master HRMS for Saudi Arabia and UAE tenants, link PayTabs verified transaction references and payment timestamps directly into ZATCA Phase 2 / UAE FTA compliant tax invoices and GL cash-clearing accounts.
