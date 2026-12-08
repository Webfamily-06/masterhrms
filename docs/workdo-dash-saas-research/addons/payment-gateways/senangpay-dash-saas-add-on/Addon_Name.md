# senangPay — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | senangPay |
| **Full Marketplace Title** | senangPay – Dash SaaS Add-On |
| **SEO Positioning Headline** | senangPay Payment Gateway Integration for Malaysia |
| **Slug / Product ID** | `senangpay-dash-saas-add-on` (WP ID: `12884`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #242 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 9 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 10 May 2024 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/senangpay-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/senangpay-payment-gateway-integration/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=SenangPay |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 21 Sections · 685 Words |

---

## 2. Core Add-On Function

Connects WorkDo Dash SaaS to senangPay, a purpose-built Malaysian payment gateway enabling merchants to accept Malaysian Ringgit (MYR) transactions across FPX online banking, credit/debit cards, and Malaysian e-wallets. Configured with Merchant ID and Secret Key, it supports Super Admin one-time plan purchases and Company collections across Bookings, Beauty Spa Management (including Gift Cards), LMS Course Purchases, Laundry, and Events Management.

### Primary Roles & Actors
- **Super Admin**
- **Company Admin**
- **Malaysian SME Finance Manager**
- **Malaysian Online Customer**

### Key Functional Capabilities
- Purpose-built Malaysian Ringgit (MYR) processing delivering a familiar local checkout experience for Malaysian consumers
- Broad Malaysian payment coverage including credit/debit cards, FPX online banking, and local e-wallets with SSL encryption and fraud detection
- Minimalist Merchant ID and Secret Key setup across Super Admin (Settings -> senangPay Settings) and Company Settings
- Recurring billing readiness highlighted in gateway overview alongside real-time one-time checkout tracking
- Module support across Plans, Bookings, Beauty Spa Gift Cards, LMS Course Purchases, Laundry, and Events Management

### Cross-Module Ecosystem Touchpoints
`Account` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

Administrators purchase and activate the senangPay Add-On (introduced v4.1, updated v7.4 and v8.2), sign in at senangpay.my (and reference developer.senangpay.my) to obtain their Merchant ID and Secret Key, and enter both under Settings -> senangPay Settings in Super Admin or Company scope. When a tenant buys a plan or a customer checks out a booking, LMS course, event, laundry order, or Beauty Spa Gift Card in MYR, Dash SaaS hashes the order detail, amount, and order_id with the Secret Key, redirects the buyer to senangPay's hosted checkout (cards, FPX, e-wallets), verifies the returned callback hash and status_id, and confirms the Dash SaaS order automatically.

```mermaid
flowchart TD
  A["Activate senangPay Add-On"] --> B["Enter Merchant ID & Secret Key in Super Admin or Company Settings"]
  B --> C["User Initiates MYR Plan, Booking, LMS, Event, or Spa Gift Card"]
  C --> D["Dash SaaS Computes HMAC-SHA256 / MD5 Hash & Redirects to senangPay"]
  D --> E["Customer Pays via Malaysian FPX, E-Wallet, or Credit/Debit Card"]
  E --> F{"Verify senangPay Return/Callback Hash & status_id == 1?"}
  F -->|"Valid & Paid"| G["Update MYR Payment Ledger & Confirm Plan, Booking, or Gift Card"]
  F -->|"Invalid Hash or Failed"| H["Reject Order Activation & Show Payment Error"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| senangPay Credential Configuration | Admin enters Merchant ID and Secret Key in Settings -> senangPay Settings and clicks Save | Stores merchant_id and secretkey scoped to Super Admin or Company tenant and activates senangPay | Displays saved confirmation and reveals senangPay on MYR checkout screens |
| Hashed Payment Redirect | Customer chooses senangPay on a Plan, Booking, LMS course, Event, or Beauty Spa Gift Card | Computes request hash from secretkey + detail + amount + order_id and redirects customer to senangPay payment URL | Opens senangPay hosted checkout offering Malaysian FPX banks, Touch 'n Go/Boost/GrabPay e-wallets, and cards |
| Callback & Hash Verification | senangPay posts or redirects status_id, order_id, transaction_id, msg, and hash back to Dash SaaS | Recomputes verification hash with Secret Key, checks constant-time match, and confirms status_id === '1' | Responds 'OK' to callback, marks order Paid, unlocks subscription/booking/Gift Card, and logs transaction_id |
| Hash Mismatch or Payment Failure | FPX/e-wallet payment fails (status_id === '0') or returned hash fails verification | Rejects entitlement activation and logs msg error description | Displays payment unsuccessful message and returns buyer to checkout |


---

## 5. Changelog & Version History

- **Published:** 10 May 2024 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v7.4` | April 21st 2026 | Updated | Add-on : Senang Pay Updated |
| `v4.1` | May 17th 2024 | Added | Add-on : senangPay Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Enforce HMAC-SHA256 Hash Signing & Add Sandbox Environment Toggle**
   Add an explicit Sandbox (`sandbox.senangpay.my`) vs. Production (`app.senangpay.my`) mode selector and default to HMAC-SHA256 (deprecating MD5) for both outbound request signing and inbound return/callback URL verification.

2. **[Architecture & API] Implement Dedicated Server-to-Server Callback Endpoint Returning Plain-Text OK**
   senangPay requires the server-to-server Callback URL to return plain-text 'OK' after idempotently updating order state (separate from browser Return URL); add a read-only copyable Callback URL widget in Settings and query senangPay's Transaction Query API for recovery.

3. **[Workflow & Automation] Integrate senangPay Recurring API for Automated MYR SaaS Plan Subscriptions**
   The gateway overview highlights recurring billing support; wire senangPay's Recurring API (`recurring/payment`) so Malaysian SaaS tenants can automate monthly/annual MYR plan renewals seamlessly.

4. **[UX & UI] Validate Mandatory Malaysian Phone Format, Display E-Wallet Logos & Fix Copy**
   Pre-validate buyer name/email/phone required by senangPay, display DuitNow/FPX/Touch 'n Go/GrabPay/Boost badges at checkout, and remove the erroneous 'cryptocurrencies' line from setup documentation.

5. **[Master HRMS Integration] Align MYR senangPay Settlements with Malaysian LHDN MyInvois & Payroll Cashflow**
   In Master HRMS for Malaysian businesses, match senangPay transaction_id payouts with LHDN MyInvois e-Invoice payment settlement proofs and reconcile MYR gateway fees into automated P&L expense accounts.
