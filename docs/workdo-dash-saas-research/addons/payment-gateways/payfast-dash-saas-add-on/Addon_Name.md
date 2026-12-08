# Payfast — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Payfast |
| **Full Marketplace Title** | Payfast – Dash SaaS Add-On |
| **SEO Positioning Headline** | PayFast Payment Gateway Integration for ZAR Transactions |
| **Slug / Product ID** | `payfast-dash-saas-add-on` (WP ID: `3180`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #160 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 23 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 26 June 2023 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/payfast-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/payment-gateway-payfast/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Payfast |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 13 Sections · 633 Words |

---

## 2. Core Add-On Function

Integrates South Africa's flagship payment processor, Payfast, into WorkDo Dash SaaS to process South African Rand (ZAR) transactions via Instant EFT, credit/debit cards, and Masterpass. Configured with Sandbox/Live mode, Merchant ID, and Merchant Key, it enables Super Admins to bill South African tenant plans and Companies to collect retainers, bookings, Beauty Spa services and Gift Cards, LMS courses, parking, and laundry fees.

### Primary Roles & Actors
- **Super Admin**
- **Company Admin**
- **South African Finance Officer**
- **End Customer / Client**

### Key Functional Capabilities
- Native South African Rand (ZAR) processing tailored specifically for South African businesses and consumers
- Support for locally dominant South African rails including Instant EFT, Visa/Mastercard credit and debit cards, and Masterpass
- Built-in Sandbox and Live mode switching alongside Merchant ID and Merchant Key configuration
- Automated payment reconciliation updating Dash SaaS payment status across Plans, Retainers, Bookings, Beauty Spa Gift Cards, LMS, Parking, and Laundry
- Separate Super Admin plan-purchase settings and Company retainer/deposit/tax financial settings

### Cross-Module Ecosystem Touchpoints
`Account` · `Retainer` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

Administrators purchase and activate the PayFast Add-On, obtain Sandbox or Live Merchant ID and Merchant Key from the Payfast developer portal, and configure them under Settings -> Payment Settings -> PayFast Gateway for either Super Admin or Company scope. When a South African company upgrades a subscription plan or a customer settles a retainer, booking, LMS course, or Beauty Spa Gift Card, Dash SaaS submits a signed ZAR checkout form to Payfast's hosted engine. The customer pays via Instant EFT, card, or Masterpass, Payfast transmits confirmation/ITN back to Dash SaaS, and the platform reconciles the payment record and activates the plan or customer booking immediately.

```mermaid
flowchart TD
  A["Activate PayFast Add-On"] --> B["Configure Sandbox/Live Mode, Merchant ID & Merchant Key"]
  B --> C["User Initiates ZAR Plan, Retainer, Booking, LMS, or Spa Gift Card"]
  C --> D["Dash SaaS Submits Checkout Form to PayFast Hosted Engine"]
  D --> E["Customer Completes Instant EFT, Card, or Masterpass Payment"]
  E --> F{"PayFast ITN / Confirmation Reconciliation"}
  F -->|"Complete"| G["Update Payment Record & Confirm Plan, Retainer, or Booking"]
  F -->|"Cancelled or Failed"| H["Keep Order Pending & Display Payment Retry Screen"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Payfast Credential Configuration | Admin selects Sandbox or Live mode, enters Merchant ID and Merchant Key, and clicks Save | Points gateway endpoints to sandbox.payfast.co.za or www.payfast.co.za and stores merchant credentials | Confirms PayFast activation and makes ZAR PayFast checkout available in enabled modules |
| Hosted ZAR Checkout Launch | Customer chooses PayFast at Plan, Retainer, Booking, LMS, or Beauty Spa Gift Card checkout | Formats ZAR amount, merchant_id, merchant_key, item_name, and return/cancel/notify URLs for PayFast redirect | Redirects customer to PayFast hosted checkout presenting Instant EFT, Card, and Masterpass payment tabs |
| Automatic Reconciliation | PayFast confirms successful Instant EFT or card settlement via notify/return flow | Validates payment completion against Dash SaaS order/retainer ID and posts ledger update | Marks order Paid, unlocks tenant plan or confirms service/Gift Card booking, and generates confirmation receipt |
| Checkout Cancellation / Bank Decline | Customer cancels Instant EFT banking flow or card 3DS check fails | Handles cancel_url return without altering subscription or retainer balances | Returns user to Dash SaaS checkout with clear cancellation message and retry option |


---

## 5. Changelog & Version History

- **Published:** 26 June 2023 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v5.7` | January 10th 2025 | Updated | Add-on : Payfast Updated |
| `v1.4` | Jul 11th 2023 | Added | Payment Gateway Add-on : Payfast Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Add Mandatory PayFast Passphrase, Signature Validation & IP Allowlist**
   PayFast production security requires a custom Passphrase for MD5 parameter signing plus ITN verification checks (validating PayFast source IPs, confirming server-to-server /eng/query/validate response, and verifying gross amount); add a Passphrase field and enforce full 4-step ITN validation.

2. **[Workflow & Automation] Enable PayFast Recurring Billing & Ad-Hoc Tokenization for SaaS Plans**
   Pass subscription_type=1/2 parameters and store PayFast billing tokens so South African SaaS tenants and retainer clients can automate recurring monthly ZAR renewals.

3. **[UX & UI] Enforce ZAR Currency Guardrails & Fix Misleading Copy**
   Display a pre-checkout warning or automatic FX notice if a tenant's workspace currency is not ZAR (since PayFast strictly settles ZAR), and replace erroneous EcoCash/Patnow/cryptocurrency copy with accurate Instant EFT, SnapScan, Zapper, and Masterpass descriptions.

4. **[Architecture & API] Support PayFast Onsite Payments Modal for Lower Checkout Drop-Off**
   Upgrade from full-page redirect forms to PayFast's Onsite Payments UUID modal so customers complete Instant EFT and card payments without leaving the Dash SaaS booking or LMS screen.

5. **[Master HRMS Integration] Link ZAR Collections to South African SARS VAT & Payroll Cashflow**
   In Master HRMS for South African organizations, map PayFast ITN fee deductions (amount_fee vs. amount_net) directly into accounting fee expense ledgers and SARS 15% VAT reporting.
