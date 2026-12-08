# Paystack — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Paystack |
| **Full Marketplace Title** | Paystack – Dash SaaS Add-On |
| **SEO Positioning Headline** | Paystack Payment Gateway Integration for African Markets |
| **Slug / Product ID** | `paystack-dash-saas-add-on` (WP ID: `2947`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #110 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 43 sales · 5/5 (4 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 25 May 2023 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/paystack-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/payment-gateway-paystack/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Paystack |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 24 Sections · 725 Words |

---

## 2. Core Add-On Function

Connects WorkDo Dash SaaS to Paystack to serve Nigerian and West African businesses transacting primarily in Nigerian Naira (NGN) while allowing international card acceptance. It supports recurring subscription plan billing on the Super Admin tier alongside customer payment collection via cards, bank transfers, and USSD across Bookings, Beauty Spa Management (including Gift Cards), LMS, Parking, and Laundry modules.

### Primary Roles & Actors
- **Super Admin**
- **Company Admin**
- **Finance Operations Officer**
- **Customer / Student / Client**

### Key Functional Capabilities
- Dedicated Super Admin (Settings -> PayStack Settings) and Company (Settings -> System Settings -> PayStack Setting) credential management using Public and Secret Keys
- Support for recurring SaaS subscription plan authorizations as well as one-time customer service checkouts
- Nigerian local payment rail acceptance including debit/credit cards, Pay with Bank Transfer, and USSD alongside international cards
- Automated transaction verification via Paystack APIs with instant payment record generation across Plans, Bookings, Beauty Spa Gift Cards, and LMS
- Company-level per-module gateway activation and payment terms configuration

### Cross-Module Ecosystem Touchpoints
`Account` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

After purchasing and activating the Paystack Add-On from WorkDo Dash, administrators log into the Paystack Dashboard to retrieve their Public Key and Secret Key. Super Admins configure global keys under Settings -> PayStack Settings for tenant subscription purchases, while Companies configure tenant keys under Settings -> System Settings -> PayStack Setting and enable Paystack for desired modules. When a user pays for a plan, LMS course, booking, or spa gift card, Paystack's encrypted checkout collects card, bank transfer, or USSD details, the Dash SaaS server verifies the transaction reference via Paystack's Verify Transaction endpoint, and the system immediately creates the payment record and activates the purchased service.

```mermaid
flowchart TD
  A["Enable Paystack Add-On in Dash SaaS"] --> B["Enter Paystack Public & Secret Keys in Super Admin or Company Settings"]
  B --> C["User Selects Paystack at Plan, LMS, Booking, or Spa Gift Card Checkout"]
  C --> D["Launch Paystack Checkout for Card, Bank Transfer, or USSD"]
  D --> E["Server Calls Paystack Transaction Verify API with Reference"]
  E --> F{"Status Equals Success & Amount Matches?"}
  F -->|"Yes"| G["Create Dash Payment Record & Activate Plan or Booking"]
  F -->|"No"| H["Reject Activation & Log Unverified Reference"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Paystack Credentials Setup | Super Admin or Company Admin enters Paystack Public Key, Secret Key, toggles Enable PayStack, and clicks Save | Stores gateway credentials in environment/company settings table and activates Paystack across selected billing modules | Displays saved confirmation and surfaces Paystack as an active checkout payment method |
| Checkout Session Launch | Customer clicks Pay with Paystack on a Plan subscription, LMS course, Booking, or Beauty Spa Gift Card | Generates unique transaction reference, converts total to kobo subunits for NGN, and initializes Paystack checkout | Opens Paystack checkout modal/page offering Card, Bank Transfer, and USSD channels |
| Server-Side Verification | Customer completes bank transfer, USSD prompt, or 3DS card charge and browser redirects back with trxref | Calls Paystack /transaction/verify/{reference} using Secret Key to confirm payment status and exact charged amount | Writes payment ledger entry in Dash SaaS, upgrades plan or confirms booking/course access, and displays success screen |
| Failed or Pending USSD/Bank Transfer | Customer cancels checkout or bank transfer confirmation lags past browser callback | Detects non-success status from verify response and prevents duplicate entitlement grant | Shows pending/failed payment message and keeps invoice or booking unpaid pending retry |


---

## 5. Changelog & Version History

- **Published:** 25 May 2023 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v1.3` | Jun 30th 2023 | Added | Payment Gateway Add-on : Paystack Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Implement X-Paystack-Signature HMAC-SHA512 Webhook Listener**
   USSD and Pay with Bank Transfer transactions frequently settle asynchronously after a user closes the browser; add a webhook endpoint validating x-paystack-signature against the Secret Key for charge.success events so bank transfers never stall in pending state.

2. **[Architecture & API] Expand Multi-Market African Currency Support (GHS, ZAR, KES, USD)**
   Documentation restricts Paystack strictly to NGN/Nigeria despite Paystack supporting Ghana (GHS), South Africa (ZAR), Kenya (KES), and Ivory Coast (XOF); add currency-to-channel capability checks and proper subunit scaling (100x kobo/pesewas/cents) before initializing checkout.

3. **[Workflow & Automation] Automate Paystack Subscription Lifecycle & Failed Renewal Dunning**
   Bind Super Admin Plans to Paystack Plans/Subscriptions objects and listen to invoice.payment_failed and subscription.disable webhooks to trigger automated grace periods and card-update links.

4. **[UX & UI] Add Dedicated Test/Live Key Slot Separation & Subaccount Split UI**
   Provide distinct Test vs. Live key fields with an explicit mode toggle so admins do not overwrite live keys during testing, and expose Paystack Split/Subaccount codes for multi-branch beauty spas or franchises.

5. **[Master HRMS Integration] Integrate Paystack Transfers API for Nigerian Payroll Disbursement**
   Leverage Paystack Transfer Recipients and Bulk Transfers inside Master HRMS Payroll to resolve Nigerian NUBAN bank accounts automatically and disburse monthly salaries and allowances in NGN.
