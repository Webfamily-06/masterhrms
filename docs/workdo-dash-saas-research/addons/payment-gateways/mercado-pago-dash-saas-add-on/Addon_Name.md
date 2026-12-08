# Mercado Pago — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Mercado Pago |
| **Full Marketplace Title** | Mercado Pago – Dash SaaS Add-On |
| **SEO Positioning Headline** | Mercado Pago Payment Gateway Integration for Latin America |
| **Slug / Product ID** | `mercado-pago-dash-saas-add-on` (WP ID: `2941`) |
| **Primary Category** | Payment Gateways (`payment-gateways`) |
| **All Categories** | Payment Gateways |
| **Catalog Popularity Rank** | #111 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 42 sales · 5/5 (3 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 25 May 2023 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/mercado-pago-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/payment-gateway-mercado-pago/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Mercado |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 22 Sections · 690 Words |

---

## 2. Core Add-On Function

Integrates Latin America's leading payment processor, Mercado Pago, into WorkDo Dash SaaS across seven countries (Argentina, Brazil, Chile, Colombia, Mexico, Peru, Uruguay) and seven local currencies (ARS, BRL, CLP, COP, MXN, PEN, UYU). It enables Super Admins to collect tenant subscription plan fees and empowers Companies to settle invoices, retainers, LMS courses, bookings, hotel reservations, laundry orders, and Beauty Spa Gift Cards with local cards, cash vouchers, wallets, and installments.

### Primary Roles & Actors
- **Super Admin**
- **Company Admin**
- **Accounts Receivable Clerk**
- **Latin American Customer / Buyer**

### Key Functional Capabilities
- Pan-LatAm multi-currency acceptance across ARS, BRL, CLP, COP, MXN, PEN, and UYU in 7 core Latin American markets
- Diverse local payment instruments including credit/debit cards, bank transfers, digital wallets, and offline retail cash payments
- Installment payment support allowing customers to split high-value invoices, retainers, or bookings into manageable monthly installments
- Cross-module integration covering Plans, Invoices, Retainers, Sales/Inventory order triggers, Bookings, Beauty Spa Gift Cards, LMS, and Laundry
- Built-in Mercado Pago fraud protection and instant payment status notifications driving order confirmation and inventory updates

### Cross-Module Ecosystem Touchpoints
`Account` · `Sales` · `Inventory` · `Invoice` · `Retainer` · `Super Admin` · `LMS`

---

## 3. High-Level Add-On Flow

Administrators purchase and activate the Mercado Pago Add-On, generate credentials from their regional Mercado Pago developer portal (e.g., mercadopago.com.ar), and enter them in Super Admin Settings (Settings -> Mercado Pago Settings) or Company Settings (Settings -> System Settings -> Mercado Pago Settings). When a tenant upgrades a plan or a customer pays an invoice, retainer, booking, LMS course, or Beauty Spa Gift Card, Dash SaaS routes the checkout to Mercado Pago where the buyer selects cards, installments, wallet balance, or cash payment. Upon Mercado Pago notification/callback, Dash SaaS updates payment records, triggers automated order confirmation, adjusts inventory or service entitlements, and marks invoices or retainers paid.

```mermaid
flowchart TD
  A["Activate Mercado Pago Add-On"] --> B["Configure Regional Credentials in Super Admin or Company Settings"]
  B --> C["Buyer Initiates Plan, Invoice, Retainer, LMS, or Spa Gift Card Checkout"]
  C --> D["Redirect to Mercado Pago Checkout with Currency & Amount"]
  D --> E["Buyer Pays via Card Installments, Wallet, Bank Transfer, or Cash Voucher"]
  E --> F{"Mercado Pago Fraud Check & Payment Notification"}
  F -->|"Approved"| G["Update Invoice/Retainer/Plan, Adjust Inventory & Confirm Service"]
  F -->|"Pending Cash / Rejected"| H["Hold Order as Pending Offline Voucher or Show Rejection"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Gateway Setup | Admin enters Mercado Pago credentials in Settings -> Mercado Pago Settings and clicks Save | Stores gateway configuration for Super Admin or Company scope and enables Mercado Pago in active billing modules | Displays confirmation notice and adds Mercado Pago to invoice, retainer, plan, and service checkout screens |
| Checkout & Installment Selection | Customer chooses Mercado Pago on an Invoice, Retainer, Booking, or LMS checkout page | Constructs Checkout Pro preference with local currency (ARS/BRL/MXN/etc.), item summary, and return URLs | Redirects buyer to Mercado Pago's localized interface showing cards, installment plans, wallet, and offline cash options |
| Real-Time Notification & Fulfillment | Mercado Pago approves card/wallet payment and emits payment status notification | Reconciles external reference against Dash SaaS invoice/retainer/order and updates Account & Inventory records | Marks invoice/retainer Paid, triggers automated order confirmation and inventory adjustment, and activates customer access |
| Offline Cash Voucher Handling | Customer selects offline cash payment (e.g., Boleto, OXXO, Rapipago, PagoEfectivo) | Records payment state as Pending/In-Process while awaiting physical store settlement notification | Displays pending voucher instructions without prematurely releasing plan upgrades or course entitlements |


---

## 5. Changelog & Version History

- **Published:** 25 May 2023 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated |
| `v7.4` | April 21st 2026 | Updated | Add-on : Mercado Pago Updated |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Expose Access Token, Sandbox Toggle & x-signature Webhook Verification**
   Documentation only lists Public Key; ensure the backend settings UI securely collects and encrypts the server-side Access Token, separates Sandbox vs. Live credentials, and validates Mercado Pago's x-signature HMAC header on IPN/Webhook notifications.

2. **[Workflow & Automation] First-Class Pending State Machine for PIX, Boleto & OXXO Cash Payments**
   Introduce explicit 'Awaiting Offline Settlement' status transitions with expiry timers and automated reminder emails so cash vouchers (OXXO/Rapipago/Boleto) and Brazilian PIX QR codes reconcile cleanly via webhooks days after checkout.

3. **[UX & UI] Country-Aware Installment & Tax ID (CPF/CUIT/RFC) Pre-Collection**
   Pass buyer fiscal identifiers (CPF/CNPJ in Brazil, CUIT in Argentina, RFC in Mexico) and configurable max-installment rules from Dash SaaS Company Settings to reduce Mercado Pago fraud declines and improve Checkout Pro conversion.

4. **[Architecture & API] Adopt Idempotency Keys (X-Idempotency-Key) & Mercado Pago Preapproval API**
   Attach deterministic X-Idempotency-Key headers to all payment and refund requests to prevent duplicate charges on retries, and integrate Preapproval subscriptions for recurring Super Admin SaaS plans.

5. **[Master HRMS Integration] Connect Mercado Pago Invoice Settlement with LatAm Payroll & E-Invoicing**
   In Master HRMS deployments across Brazil, Mexico, and Argentina, tie Mercado Pago payment settlement webhooks directly to Accounts Receivable journals and local fiscal receipt generators (NF-e/CFDI/AFIP).
