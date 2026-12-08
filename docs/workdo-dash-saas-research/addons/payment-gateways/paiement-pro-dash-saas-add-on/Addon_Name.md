# Paiement Pro — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Paiement Pro |
| **Full Marketplace Title** | Paiement Pro – Dash SaaS Add-On |
| **SEO Positioning Headline** | Paiement Pro Payment Gateway Integration for West Africa |
| **Slug / Product ID** | `paiement-pro-dash-saas-add-on` (WP ID: `10562`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #273 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 6 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 12 March 2024 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/paiement-pro-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/paiement-pro-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=PaiementPro |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 22 Sections · 697 Words |

---

## 2. Core Add-On Function

Paiement Pro connects WorkDo Dash SaaS with a West African payment aggregator widely deployed across Ivory Coast and the broader UEMOA/WAEMU region for Mobile Money (Orange Money, MTN Mobile Money, Moov, Wave) and bank card collections, even though WorkDo's storefront overview copy erroneously lists Western countries and currencies. It supports Super Admin SaaS subscription plan purchases alongside Company-side customer billing for Bookings, Beauty Spa Management (including v8.2 Gift Cards), LMS, Parking, and Laundry. Its ultra-simple Merchant ID onboarding lowers setup barriers for merchants looking to activate regional online collections rapidly.

### Primary Roles & Actors
- **Super Admin (Regional SaaS Plan Administrator)**
- **Company Merchant Administrator (West Africa / Francophone Markets)**
- **Mobile Money & Card Customer**
- **Tenant Finance Coordinator**

### Key Functional Capabilities
- Single-credential Merchant ID setup under both Super Admin and Company Settings for fast gateway activation
- Support for multiple payment channels including regional West African Mobile Money wallets and card networks
- Super Admin subscription plan payment management for activating or upgrading tenant plans
- Company-side payment collection across Bookings, Beauty Spa Management (including v8.2 Gift Cards), LMS, Parking, and Laundry
- Independent Super Admin and Company configuration isolation via Settings -> Paiement PRO Settings

### Cross-Module Ecosystem Touchpoints
`Account` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

Administrators activate the Paiement Pro Add-On, retrieve their Merchant ID from their Paiement Pro account dashboard, and save it under Super Admin Settings -> Paiement PRO Settings or Company Login -> Settings -> Paiement PRO Settings. At checkout for a plan, booking, spa gift card, or LMS course, Dash SaaS initializes a Paiement Pro payment session using the Merchant ID and redirects the customer to select their preferred payment channel (such as Mobile Money or Visa/Mastercard). After the customer completes authorization, Paiement Pro dispatches a notification callback and returns the user to Dash SaaS, which records the payment and confirms the underlying order.

```mermaid
flowchart TD
  A["Activate Paiement Pro Add-On"] --> B["Enter Merchant ID in Paiement PRO Settings"]
  B --> C["Customer Selects Paiement Pro at Checkout"]
  C --> D["Initialize Session via Paiement Pro initTransact"]
  D --> E["Redirect Payer to Mobile Money or Card Processing Page"]
  E --> F{"Paiement Pro Notification Callback Success?"}
  F -->|"ResponseCode 0"| G["Mark Plan, Booking, LMS, or Gift Card Paid"]
  F -->|"Non-Zero Error"| H["Keep Order Pending and Display Failure Notice"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Merchant ID Configuration | Admin inputs Paiement Pro Merchant ID and clicks Save in Payment Settings | Persists Merchant ID for the active Super Admin or Company tenant and activates gateway visibility | Displays confirmation alert and adds Paiement Pro tab to checkout modals |
| Session Initialization | Customer clicks Pay via Paiement Pro on a Plan, Booking, Beauty Spa Gift Card, or LMS course | Calls Paiement Pro initTransact service with merchantId, amount, referenceNumber, returnURL, and notificationURL | Receives sessionid and redirects customer to Paiement Pro hosted payment page |
| Payment Channel Completion | Customer completes Mobile Money OTP or card payment and Paiement Pro calls notificationURL | Parses responsecode and referenceNumber, reconciles order amount, and updates payment status | Marks order Paid, unlocks subscription or booking, and displays confirmation on returnURL |
| Failed Session or Declined Transfer | Paiement Pro returns non-zero responsecode or session initialization fails due to invalid Merchant ID | Logs error response without activating plan or booking reservation | Redirects user back to Dash SaaS with retry prompt and failure toast |


---

## 5. Changelog & Version History

- **Published:** 12 March 2024 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v7.5` | May 13th 2026 | Updated | Add-on : Paiement Pro Updated |
| `v3.7` | March 15th 2024 | Added | Add-on : Paiement Pro Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Add Cryptographic Hashcode Verification and Server-Side Status Inquiry**
   Relying solely on a public Merchant ID leaves `notificationURL` callbacks vulnerable to forged payment confirmations. Require Paiement Pro's `hashcode` / signature verification and perform a server-side transaction verification query before marking any order Paid.

2. **[Architecture & API] Correct XOF Currency Matrix and Expose Channel Selector (OMCI/MOMO/FLOOZ/CARD)**
   Align the gateway metadata with Paiement Pro's actual West African footprint by natively supporting XOF (CFA Franc, zero decimals) and allowing admins or payers to pre-select Paiement Pro channels (`OMCIV2`, `MOMOCI`, `FLOOZ`, `WAVECI`, `CARD`).

3. **[Workflow & Automation] Add Sandbox vs Production Endpoint Toggle and Timeout Reconciliation**
   Add an explicit Sandbox/Production mode switch (preventing test transactions from hitting live merchant accounts) and run a scheduled reconciliation sweep for abandoned Mobile Money sessions where the user closed the browser before returning.

4. **[UX & UI] Display Explicit Francophone/English Mobile Money Instructions at Checkout**
   Present clear localized instructions (French/English) with USSD dial codes and telecom provider logos before redirecting to Paiement Pro so West African payers experience fewer OTP timeouts.

5. **[Master HRMS Integration] Ivory Coast & UEMOA Subsidiary Billing and Employee Service Collections**
   Integrate Paiement Pro into Master HRMS for Ivory Coast and West African HR entities to handle tenant HRIS billing, employee training/certification payments via Orange/MTN/Wave Mobile Money, and automatic XOF accounting journal posting.
