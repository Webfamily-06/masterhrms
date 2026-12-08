# Skrill — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Skrill |
| **Full Marketplace Title** | Skrill – Dash SaaS Add-On |
| **SEO Positioning Headline** | Skrill Digital Wallet Payment Integration for Merchants |
| **Slug / Product ID** | `skrill-dash-saas-add-on` (WP ID: `2939`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #159 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 23 sales · 4.8/5 (4 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 25 May 2023 |
| **Last Updated** | 29 May 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/skrill-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/payment-gateway-skrill/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Skrill |
| **Captured Media Assets** | 4 Product Images · 1 Documentation Screenshots |
| **Documentation Depth** | 20 Sections · 548 Words |

---

## 2. Core Add-On Function

Connects WorkDo Dash SaaS to Skrill's global digital wallet and payment network spanning 130+ countries and 40+ currencies (USD, EUR, GBP, AUD, CAD, JPY, INR, CNY, and more). Unlike wider company-service gateways, its documented scope centers on Super Admin subscription plan billing and Company Plan-module service collections with integrated tax, coupon, and discount calculations, plus v8.2 Beauty Spa Gift Card support.

### Primary Roles & Actors
- **Super Admin**
- **Company Admin**
- **Subscription Billing Administrator**
- **International Wallet / Card Customer**

### Key Functional Capabilities
- Global digital wallet, credit/debit card, bank transfer, and local payment acceptance across 130+ countries and 40+ currencies
- Minimalist merchant configuration requiring the merchant's Skrill Email ID across Super Admin and Company Settings
- Super Admin subscription plan purchase and upgrade workflows via Skrill Quick Checkout
- Company-side Plan module checkout handling automated tax, coupon, and discount computations alongside v8.2 Beauty Spa Gift Card compatibility
- Direct redirection to Skrill's hosted wallet/card checkout reducing PCI footprint for international merchants

### Cross-Module Ecosystem Touchpoints
`Account` · `Super Admin`

---

## 3. High-Level Add-On Flow

After activating the Skrill Add-On, administrators log into their Skrill merchant account (account.skrill.com) and review API guidelines at developer-psd2.skrill.com. In Dash SaaS, Super Admins navigate to Settings -> Skrill Settings and Companies navigate to Company Login -> Settings -> Skrill Settings, enter their Skrill Email ID, and save. When a tenant purchases a subscription plan or a customer pays for a company plan-linked service or Beauty Spa Gift Card, Dash SaaS calculates applicable taxes, coupons, and discounts, forwards the checkout payload to Skrill, processes the wallet/card/bank transaction, and confirms payment upon Skrill's response.

```mermaid
flowchart TD
  A["Activate Skrill Add-On in Dash SaaS"] --> B["Configure Skrill Merchant Email in Super Admin or Company Settings"]
  B --> C["User Initiates Plan Purchase or Tax/Coupon-Adjusted Service Checkout"]
  C --> D["Dash SaaS Calculates Tax, Coupons & Discounts and Builds Skrill Session"]
  D --> E["Redirect to Skrill Hosted Checkout for Wallet, Card, or Bank Payment"]
  E --> F{"Skrill Transaction Status Response"}
  F -->|"Processed / Paid"| G["Activate Plan or Confirm Service/Gift Card & Log Receipt"]
  F -->|"Failed / Cancelled"| H["Abort Activation & Return Customer to Checkout"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Merchant Email Configuration | Admin enters Skrill Email ID in Settings -> Skrill Settings and clicks Save | Stores pay_to_email merchant identifier for Super Admin or Company scope and toggles Skrill active | Displays saved confirmation and reveals Skrill as a selectable gateway on Plan checkout pages |
| Checkout Calculation & Redirect | Company purchases a plan or customer initiates payment with optional coupon code | Computes net subtotal after discounts and taxes, attaches transaction_id and return/status URLs, and initializes Skrill checkout | Redirects user to Skrill Quick Checkout showing Skrill Wallet login and card/local bank options |
| Payment Status Confirmation | Customer authorizes Skrill Wallet or card charge and Skrill returns processed status | Matches transaction_id with pending Dash SaaS order and records gross/net paid total | Transitions plan order to Paid, upgrades tenant entitlements, and displays receipt summary |
| Cancelled or Declined Wallet Transfer | Customer cancels on Skrill hosted page or lacks sufficient wallet balance | Receives cancel redirect or failed status and leaves Dash SaaS plan/order unactivated | Redirects back to Dash SaaS with payment cancelled warning so user can retry or choose another gateway |


---

## 5. Changelog & Version History

- **Published:** 25 May 2023 | **Last Updated:** 29 May 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v7.6` | May 29th 2026 | Updated | Add-on : Skrill Updated |
| `v1.4` | Jul 11th 2023 | Added | Payment Gateway Add-on : Skrill Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Require Skrill Secret Word & Validate md5sig/sha2sig Status Callbacks**
   Configuring only Skrill Email (pay_to_email) leaves status_url callbacks vulnerable to spoofing; add a Secret Word field in Skrill Settings and verify Skrill's SHA-2/MD5 signature (merchant_id + transaction_id + strtoupper(md5(secret_word)) + mb_amount + mb_currency + status) before granting plan access.

2. **[Architecture & API] Add MQI Password for Server-Side Status Polling & Automated Refunds**
   Integrate Skrill's Merchant Query Interface (MQI) using an encrypted MQI password so Dash SaaS can verify uncertain pending transactions and issue refunds programmatically from the admin panel.

3. **[Workflow & Automation] Align Module Parity Across Invoices, Bookings, LMS & Retainers**
   Expand Skrill checkout bindings beyond Plan/Gift Card modules to match peer gateways across Invoices, Retainers, LMS, Bookings, and Hotel Management, and enable Skrill On-Demand/Recurring billing for plan renewals.

4. **[UX & UI] Add Sandbox Test Environment & Clearer API Docs Link**
   Documentation links to developer-psd2.skrill.com (Open Banking PSD2 portal) instead of Skrill Quick Checkout merchant guides; update inline help text and add a dedicated Skrill Test/Live account switch.

5. **[Master HRMS Integration] Support Skrill Mass Payouts for Global Remote Contractors**
   In Master HRMS, pair Skrill inbound merchant collections with Skrill Automated Payments Interface (API) payouts to settle freelance/remote contractor stipends across 130+ countries directly into employee Skrill wallets.
