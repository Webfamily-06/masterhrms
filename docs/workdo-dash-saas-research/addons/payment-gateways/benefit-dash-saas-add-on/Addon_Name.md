# Benefit — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Benefit |
| **Full Marketplace Title** | Benefit – Dash SaaS Add-On |
| **SEO Positioning Headline** | Benefit Payment Gateway Integration for Bahraini Business |
| **Slug / Product ID** | `benefit-dash-saas-add-on` (WP ID: `3583`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #190 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 16 sales · 5/5 (3 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 17 August 2023 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/benefit-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/payment-gateway-benefit/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Benefit |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 12 Sections · 574 Words |

---

## 2. Core Add-On Function

Connects WorkDo Dash SaaS to Bahrain's national electronic payment network, BENEFIT (BenefitPay / Bahraini debit cards), enabling merchants in Bahrain to process Bahraini Dinar (BHD) payments with high local consumer trust. Configured via API Key, Secret Key, and Channel ID (routed through Checkout.com's acquiring portal per vendor documentation), it powers Super Admin subscription plan purchases and Company collections across Retainers, Bookings, Beauty Spa Gift Cards, LMS, Parking, and Laundry.

### Primary Roles & Actors
- **Super Admin**
- **Company Admin**
- **Bahraini Finance Officer**
- **Bahraini Debit Cardholder**

### Key Functional Capabilities
- Native Bahraini Dinar (BHD) debit card processing leveraging Bahrain's trusted national BENEFIT network
- Three-part credential configuration capturing Benefit API Key, Secret Key, and Channel ID
- Dual Super Admin plan billing and Company retainer, deposit, tax, and customer service payment support
- Module integration spanning Plans, Retainers, Bookings, Beauty Spa Management (plus Gift Cards), LMS, Parking, and Laundry
- Fast local settlement improving working capital and customer conversion for Bahrain-based businesses

### Cross-Module Ecosystem Touchpoints
`Account` · `Retainer` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

After purchasing and activating the Benefit Add-On, administrators obtain their API Key, Secret Key, and Channel ID via the documented acquiring portal (checkout.com). They navigate to Settings -> Benefit Gateway in Super Admin or Company Settings, input API Key, Secret Key, and Channel ID, and save. When a Bahraini company buys a subscription plan or a customer checks out a booking, retainer, LMS course, or Beauty Spa Gift Card in BHD, Dash SaaS submits the debit card payment request through the configured Benefit channel, redirects for Bahraini bank authentication, verifies payment confirmation, and activates the plan or customer service automatically.

```mermaid
flowchart TD
  A["Activate Benefit Add-On"] --> B["Enter API Key, Secret Key & Channel ID in Payment Settings"]
  B --> C["User Initiates BHD Plan, Retainer, Booking, LMS, or Spa Gift Card"]
  C --> D["Dash SaaS Creates BENEFIT Payment Session in 3-Decimal BHD"]
  D --> E["Redirect Customer to BENEFIT Debit / Bank Authentication Page"]
  E --> F{"Payment Approved & Verified via API?"}
  F -->|"Approved"| G["Record BHD Transaction & Confirm Plan, Retainer, or Booking"]
  F -->|"Declined / Cancelled"| H["Show Debit Authorization Error & Preserve Pending Order"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Benefit Credentials Configuration | Admin enters Benefit API Key, Secret Key, and Channel ID in Payment Settings and clicks Save | Stores acquiring credentials and processing_channel_id scoped to Super Admin or Company tenant | Displays saved confirmation and activates Benefit as a BHD checkout payment option |
| BHD Debit Payment Initialization | Customer chooses Benefit on a Plan, Retainer, Booking, LMS course, or Beauty Spa Gift Card | Converts BHD amount using 3-decimal fils precision (x1000) and invokes payment session creation with configured Channel ID | Redirects buyer to BENEFIT debit authentication flow for Bahraini bank OTP/PIN approval |
| Transaction Confirmation | BENEFIT network authorizes debit charge and returns approved payment status | Verifies payment response against Dash SaaS order reference and posts BHD ledger credit | Marks order/retainer Paid, unlocks plan or confirms booking/Gift Card, and displays Bahraini payment receipt |
| OTP Failure or Unsupported Currency | Cardholder fails bank OTP or checkout currency is not BHD | Receives gateway rejection and halts service activation | Shows clear decline message indicating BHD/BENEFIT authorization failure |


---

## 5. Changelog & Version History

- **Published:** 17 August 2023 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v2.2` | August 18th 2023 | Added | Payment Gateway Add-on : Benefit Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Support Dual Acquiring Modes (Checkout.com Channel vs. Direct BENEFIT PG Kit)**
   Many Bahraini merchants onboard directly with local banks (NBB, BBK, CrediMax) receiving a BENEFIT Tranportal ID, Password, and AES-256 Resource Key rather than Checkout.com credentials; support both direct BENEFIT PG and Checkout.com adapters plus an explicit Sandbox/Live toggle.

2. **[Security & Compliance] Enforce 3-Decimal BHD Fils Precision & Webhook HMAC Validation**
   Guarantee strict 1,000-fils (3-decimal) BHD conversion on all API requests and validate Checkout.com Cko-Signature / BENEFIT AES-encrypted trandata callbacks server-side before activating entitlements.

3. **[UX & UI] Add Native BenefitPay Mobile App Push/QR Flow & Arabic Checkout**
   Expose BenefitPay in-app push/QR payment UX alongside traditional BENEFIT debit card redirects and pass Arabic (ar) / English (en) locale parameters for Bahraini consumers.

4. **[Workflow & Automation] Add Mandatory BENEFIT Receipt Fields (Track ID, Payment ID, Auth Code, Ref)**
   Bahrain's BENEFIT certification explicitly requires displaying Track ID, Payment ID, Transaction Date, Amount in BHD, and Response Status on both success and failure screens; render a compliant receipt card automatically.

5. **[Master HRMS Integration] Tie BHD Collections to Bahraini VAT (NBR 10%) & GOSI/Payroll Treasury**
   In Master HRMS for Bahraini companies, post BENEFIT BHD settlements directly into National Bureau for Revenue (NBR) 10% VAT compliant journals and corporate BHD operating accounts.
