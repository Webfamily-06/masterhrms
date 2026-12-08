# Fedapay — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Fedapay |
| **Full Marketplace Title** | Fedapay – Dash SaaS Add-On |
| **SEO Positioning Headline** | FedaPay Payment Gateway Integration for Benin and Togo |
| **Slug / Product ID** | `fedapay-dash-saas-add-on` (WP ID: `10720`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #259 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 7 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 18 March 2024 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/fedapay-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/payment-gateway-fedapay/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Fedapay |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 22 Sections · 655 Words |

---

## 2. Core Add-On Function

FedaPay brings mobile-first West African payment processing to WorkDo Dash SaaS, specifically targeting merchants across WAEMU nations including Benin, Senegal, Ivory Coast, Togo, Mali, Burkina Faso, and Niger transacting in West African CFA Franc (XOF). It enables Super Admins to collect one-time platform plan payments while allowing Company tenants to accept Mobile Money and international bank cards across Bookings, Beauty Spa Management (including v8.2 Gift Cards), LMS Course Purchases, Parking, Laundry, Events, and Hotel & Room Management. Its core business value is unlocking high-adoption regional Mobile Money rails where traditional card penetration remains low.

### Primary Roles & Actors
- **Super Admin (West African SaaS Operator)**
- **Company Merchant Administrator (WAEMU Region)**
- **Mobile Money & Bank Card Customer (XOF Payer)**
- **Hospitality / LMS / Booking Operations Coordinator**

### Key Functional Capabilities
- Lightweight two-field API configuration using FedaPay Public Key and Secret Key independently for Super Admin and Company roles
- Mobile-first West African payment support covering regional Mobile Money networks and international bank cards in XOF
- Broad module coverage explicitly spanning Plans, Bookings, Beauty Spa Management (plus v8.2 Gift Cards), LMS, Parking, Laundry, Events, and Hotel & Room Management
- Real-time Super Admin one-time plan purchase processing with automatic plan activation
- Encrypted checkout workflow designed for rapid activation without heavy developer configuration

### Cross-Module Ecosystem Touchpoints
`Account` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

After activating the FedaPay Add-On, administrators log into the FedaPay dashboard to generate their Public Key and Secret Key and enter them under Super Admin Settings -> FedaPay Settings or Company Login -> Settings -> FedaPay Settings. When a customer initiates payment for a SaaS plan, hotel room, event ticket, spa gift card, or LMS course, Dash SaaS uses the Secret Key to create a FedaPay transaction and launches FedaPay's mobile-friendly checkout interface. The payer approves the XOF Mobile Money USSD prompt or bank card payment, FedaPay confirms authorization in real time, and Dash SaaS records the settlement and confirms the underlying service order.

```mermaid
flowchart TD
  A["Activate FedaPay Add-On"] --> B["Configure Public Key and Secret Key"]
  B --> C["Create FedaPay Transaction for Plan or Service"]
  C --> D["Launch FedaPay Mobile Money or Card Checkout"]
  D --> E["Customer Approves USSD OTP or Card Auth in XOF"]
  E --> F{"FedaPay Transaction Approved?"}
  F -->|"Approved"| G["Confirm Booking, Hotel, Event, LMS, or Plan"]
  F -->|"Declined or Timed Out"| H["Keep Order Unpaid and Offer Payment Retry"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| FedaPay API Key Setup | Admin inputs Public Key and Secret Key in FedaPay Settings and saves | Persists tenant-specific FedaPay credentials and activates FedaPay in module checkout pipelines | Displays success message and surfaces FedaPay option on Plans and enabled Company modules |
| Transaction Token Creation | Customer clicks Pay with FedaPay on Bookings, Hotel, Events, LMS, or Beauty Spa Gift Card | Backend calls FedaPay Transactions API with XOF amount, customer phone/email, and callback URL using Secret Key | Returns FedaPay checkout token and renders FedaPay Mobile Money/Card modal or redirect |
| Mobile Money Authorization | Customer enters MTN MoMo, Moov Money, or Wave number and confirms USSD PIN prompt | FedaPay verifies telecom operator debit confirmation and updates transaction status to approved | Notifies Dash SaaS, updates booking/plan status to Paid, and displays transaction confirmation |
| Mobile Money Expiry or Rejection | Customer fails to confirm USSD prompt within timeout or has insufficient wallet balance | FedaPay marks transaction declined/canceled and sends failure callback | Displays localized decline notice without confirming room, event, or plan upgrade |


---

## 5. Changelog & Version History

- **Published:** 18 March 2024 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v7.4` | April 21st 2026 | Updated | Add-on : Fedapay Updated |
| `v3.8` | April 3rd 2024 | Added | Add-on : Fedapay Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Add Sandbox/Live Environment Toggle and X-FEDAPAY-SIGNATURE Webhook Verification**
   Explicitly separate FedaPay Sandbox (`sandbox-api.fedapay.com`) from Live (`api.fedapay.com`) in settings and add a Webhook Signing Secret field to cryptographically verify `X-FEDAPAY-SIGNATURE` payloads on asynchronous `transaction.approved` webhooks.

2. **[Architecture & API] Enforce XOF Zero-Decimal Integer Precision and Currency Consistency**
   XOF (CFA Franc) has zero minor decimal units. Enforce strict integer rounding and explicit currency-compatibility validation (reconciling XOF vs international FX card rules) so transactions never fail or overcharge by 100x due to decimal formatting bugs.

3. **[Workflow & Automation] Implement Asynchronous USSD Pending State Machine for Mobile Money**
   West African USSD/STK pushes (MTN MoMo, Moov, Orange) frequently settle 30-120 seconds after browser navigation. Introduce an explicit 'Awaiting Mobile Money Confirmation' state with background polling (`GET /v1/transactions/{id}`) before releasing hotel rooms or event seats.

4. **[UX & UI] Pre-fill Customer Country Code & Operator Selector in Checkout**
   Auto-populate WAEMU phone prefixes (+229 Benin, +221 Senegal, +225 Ivory Coast, +228 Togo, etc.) from the customer profile and display operator badges (MTN, Moov, Wave) directly inside the Dash SaaS checkout tab.

5. **[Master HRMS Integration] WAEMU Regional HRIS Billing & OHADA-Compliant Financial Exports**
   Integrate FedaPay into Master HRMS for Francophone West African subsidiaries to collect HRIS tenant plans, training fees, and cooperative dues in XOF, while tagging every transaction with OHADA chart-of-accounts codes.
