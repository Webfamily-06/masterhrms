# CyberSource — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | CyberSource |
| **Full Marketplace Title** | CyberSource – Dash SaaS Add-On |
| **SEO Positioning Headline** | CyberSource Payment Gateway Integration for Enterprises |
| **Slug / Product ID** | `cybersource-dash-saas-add-on` (WP ID: `13145`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #226 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 11 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 17 May 2024 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/cybersource-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/cybersource-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=CyberSource |
| **Captured Media Assets** | 6 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 12 Sections · 643 Words |

---

## 2. Core Add-On Function

Integrates Visa's enterprise-grade CyberSource payment management platform into WorkDo Dash SaaS, supporting global markets including the US, Canada, Germany, France, Australia, the UK, and many more across USD, CAD, EUR, AUD, and global settlement currencies. Configured with Sandbox/Live Mode, Merchant ID, API Key, and Secret Key, it delivers Decision Manager fraud screening, tokenization, and reduced PCI compliance scope across Super Admin Plans and Company Sales, Retainers, Bookings, Beauty Spa Gift Cards, LMS, Parking, and Laundry.

### Primary Roles & Actors
- **Super Admin**
- **Company Admin**
- **Enterprise Risk & Fraud Analyst**
- **Global Enterprise Customer**

### Key Functional Capabilities
- Global multi-currency enterprise acquiring backed by Visa's CyberSource network across USD, CAD, EUR, AUD, and dozens of international currencies
- Full four-field enterprise credential configuration: CyberSource Mode (Sandbox/Live), Merchant ID, API Key, and Secret Key
- Built-in CyberSource Decision Manager real-time fraud scoring and server-side tokenization minimizing merchant PCI-DSS scope
- Dual-tier billing covering Super Admin plan subscriptions and Company Sales, Retainers, Bookings, Beauty Spa Gift Cards, LMS, Parking, and Laundry
- Expanded product UI showcase (6 product screenshots) highlighting enterprise payment configuration and transaction processing

### Cross-Module Ecosystem Touchpoints
`Account` · `Sales` · `Retainer` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

Administrators purchase and activate the CyberSource Add-On (introduced v4.1), log into the CyberSource Enterprise Business Center / Developer portal (developer.cybersource.com) to generate REST Shared Secret credentials (Merchant ID, API Key, and Secret Key), and configure them with Sandbox or Live mode under Settings -> CyberSource Gateway for Super Admin or Company scope. When a tenant upgrades a plan or a customer checks out a sale, retainer, booking, LMS course, or Beauty Spa Gift Card, Dash SaaS signs an HTTP Signature / REST payment request to CyberSource, executes Decision Manager fraud analysis and card authorization, verifies the AUTHORIZED/CAPTURED response, and reconciles the Dash SaaS order and receipt.

```mermaid
flowchart TD
  A["Activate CyberSource Add-On"] --> B["Configure Mode, Merchant ID, API Key & Secret Key"]
  B --> C["User Initiates Plan, Sales, Retainer, Booking, or Spa Gift Card"]
  C --> D["Dash SaaS Signs HTTP Signature REST Request to CyberSource"]
  D --> E["CyberSource Decision Manager Fraud Check & Card Authorization"]
  E --> F{"Status AUTHORIZED / PENDING_REVIEW?"}
  F -->|"AUTHORIZED"| G["Store Request ID, Mark Paid & Activate Plan or Service"]
  F -->|"DECLINED / REJECT / REVIEW"| H["Block Fulfillment & Log Decision Manager Reason Code"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Enterprise Credential Setup | Admin selects Sandbox or Live mode, inputs CyberSource Merchant ID, API Key, and Secret Key, and clicks Save | Stores HTTP Signature REST credentials (merchantId, keyId, sharedSecretKey) and binds apitest.cybersource.com or api.cybersource.com | Displays saved confirmation and enables CyberSource across global checkout modules |
| Signed REST Authorization & Fraud Scoring | Customer pays via CyberSource on a Plan, Retainer, Booking, LMS course, or Beauty Spa Gift Card | Generates RFC-compliant Digest + HTTP Signature headers using API Key/Secret Key and calls CyberSource /pts/v2/payments with Decision Manager fields | CyberSource returns real-time risk evaluation and authorization status (AUTHORIZED, PENDING_REVIEW, or DECLINED) |
| Capture & Ledger Update | CyberSource approves authorization and capture | Stores CyberSource reconciliationId and request id in Dash SaaS Account/order tables and unlocks module entitlements | Marks order/retainer Paid, confirms plan upgrade or booking/Gift Card, and emits receipt |
| Decision Manager Reject or Review Hold | CyberSource fraud rules trigger DECLINED (code 481) or AUTHORIZED_PENDING_REVIEW (code 480) | Halts automatic entitlement grant and preserves CyberSource request id for Case Management review | Displays payment declined/under-review message without activating plan or service |


---

## 5. Changelog & Version History

- **Published:** 17 May 2024 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v4.1` | May 17th 2024 | Added | Add-on : cybersource Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Adopt CyberSource Flex Microform / Unified Checkout & 3DS 2.x Payer Authentication**
   Generate transient capture contexts via CyberSource Unified Checkout / Flex Microform so card numbers are tokenized in isolated iframes (achieving PCI SAQ-A) and integrate CyberSource Cardinal/3DS 2.2 Payer Authentication for EU PSD2 SCA compliance.

2. **[Workflow & Automation] Sync Decision Manager Case Management Webhooks for Code 480 Holds**
   Subscribe to CyberSource Case Management webhooks (`risk.profile.decision.accept`/`reject`) so orders held in AUTHORIZED_PENDING_REVIEW automatically release or void once enterprise risk analysts disposition the case.

3. **[Architecture & API] Implement CyberSource TMS (Token Management Service) & Auth/Capture Split**
   Use CyberSource TMS customer/paymentInstrument tokens for recurring SaaS plans and support separate Authorize + Capture workflows for Hotel & Booking deposits plus CyberSource Reversal/Refund APIs.

4. **[UX & UI] Support Level 2 / Level 3 B2B Corporate Card Data & Clean Up Boilerplate Copy**
   Pass invoice tax amounts, PO numbers, and line-item SKU summaries to qualify enterprise B2B Visa/Mastercard transactions for lower Level 2/3 interchange rates, and remove the erroneous 'businesses in Bahrain' text.

5. **[Master HRMS Integration] Feed CyberSource Settlement & Reconciliation Reports into Multi-Entity ERP Treasury**
   In Master HRMS for multinational enterprises, ingest CyberSource Reporting API (`PaymentBatchDetailReport`) to automate daily multi-currency GL clearing across US, EU, UK, and APAC subsidiaries.
