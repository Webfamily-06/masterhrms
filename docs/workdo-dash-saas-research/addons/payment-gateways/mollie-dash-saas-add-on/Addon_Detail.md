# Mollie — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/mollie-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** Mollie – Dash SaaS Add-On
- **Headline (H1):** Mollie Payment Gateway Integration for European Business
- **Category:** Payment Gateways | **Price:** $19 | **Sales:** 17 | **Rating:** 4.7/5 (3 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=Mollie
- **Add-On Documentation Link:** https://workdo.io/documents/payment-gateway-mollie/

### Product Summary
Supported Country : European Union, United States, United Kingdom, Canada, Australia, Switzerland, Czech Republic, Poland, Sweden, Singapore

Supported Currency : EUR, USD, GBP, CAD, AUD, CHF, CZK, PLN, SEK, SGD

Mollie is a flexible and developer-friendly payment gateway designed to simplify online payments for businesses. It supports a wide range of payment methods with fast, secure processing and easy integration. With powerful dashboards, automated workflows, and scalable features, it helps businesses manage transactions efficiently.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 API Key Settings Page for Mollie Integration

The API Key Settings Page allows you to securely connect your platform with the Mollie payment gateway. By entering your merchant credentials, your system can communicate directly with Mollie to process payments, verify transactions, and manage payment operations in a safe and reliable way. This single integration setup is used across the platform to ensure secure, consistent, and seamless payment handling.

**Section Visuals:** `mollie-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/mollie-dash/mollie-dash2.webp))

### 2.2 Seamless Plan Payments

This payment method is used on the Superadmin side for plan purchases. It allows customers to make a one-time payment to buy a platform plan. All transactions are securely processed through Mollie and are tracked in real time.

**Section Visuals:** `mollie-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/mollie-dash/mollie-dash3.webp))

### 2.3 Payment Management

This payment method is used on the Company side to collect payments for business services and customer transactions such as bookings, appointments, beauty spa services, course purchases (LMS), hotel and room reservations, and other similar services. Companies can securely accept one-time payments from their customers through Mollie using multiple payment modes, including cards, UPI, wallets, and net banking. All transactions are tracked in real time.

- Bookings
- Beauty Spa Management
- LMS
- Parking Management
- Laundry Management
- Events Management
- Hotel & Room Management
- More +

**Section Visuals:** `mollie-dash4.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/mollie-dash/mollie-dash4.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
Illustrated across 5 product screenshots and 2 doc images, Mollie's settings UI uniquely includes three fields—Mollie API Key, Mollie Profile ID, and Mollie Partner ID—without a dedicated Test/Live toggle (relying on test_ vs. live_ key prefix). Notably, the vendor documentation contains a copy-paste geographic defect stating 'Mollie offers support for popular local payment methods in Southeast Asia' instead of Europe (iDEAL, Bancontact, SEPA, Klarna).

### Complete Product Image & Screenshot Inventory (5 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `mollie-dash-banner.webp` | Mollie | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/mollie-dash/mollie-dash-banner.webp) |
| 2 | `feature` | `mollie-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/mollie-dash/mollie-dash1.webp) |
| 3 | `feature` | `mollie-dash2.webp` | API Key Settings Page for Mollie Integration | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/mollie-dash/mollie-dash2.webp) |
| 4 | `feature` | `mollie-dash3.webp` | Seamless Plan Payments | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/mollie-dash/mollie-dash3.webp) |
| 5 | `feature` | `mollie-dash4.webp` | Payment Management | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/mollie-dash/mollie-dash4.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| Mollie Credentials Setup | Admin inputs Mollie API Key, Profile ID, and Partner ID in Payment Settings -> Mollie Gateway and clicks Save | Stores Mollie credentials (test_ or live_ API key plus Profile/Partner identifiers) for the active scope | Displays saved confirmation and activates Mollie across eligible Dash SaaS checkout modules |
| Payment Creation & Hosted Redirect | Customer clicks Pay with Mollie on an Invoice, Retainer, Plan, Booking, LMS course, or Gift Card | Sends POST /v2/payments with decimal-formatted value/currency, description, redirectUrl, and webhookUrl | Redirects buyer to Mollie's hosted checkout URL showing active methods for that Profile ID |
| Webhook Status Fetch & Settlement | Buyer completes payment and Mollie triggers webhookUrl or returns browser to redirectUrl | Calls GET /v2/payments/{id} using Mollie API Key to verify authoritative status === 'paid' (preventing client spoof) | Updates invoice/retainer/plan status to Paid, activates service or Gift Card, and logs Mollie tr_ reference |
| Expired / Canceled Bank or Wallet Flow | Customer cancels on Mollie checkout or SEPA bank transfer expires unpaid | Detects status 'canceled' or 'expired' from Mollie API and leaves Dash SaaS entitlements unchanged | Displays cancellation banner and lets customer retry payment |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (6 extracted of 3)
- **eden18** (2024-03-27) : This script is super clean and neat. The support team is fantastic – they quickly fix any issues you have.
- **eden18** (2024-03-27) : This script is super clean and neat. The support team is fantastic – they quickly fix any issues you have.
- **Dac style4** (2024-01-06) : the Team deserve 5 Star for following reason; 1- Customer Support2- Feature Availability3- Design Quality 4- Documentation Quality
- **Dac style4** (2024-01-06) : the Team deserve 5 Star for following reason; 1- Customer Support2- Feature Availability3- Design Quality 4- Documentation Quality
- **Bonani Phaweni** (2023-12-13) : _Rating only_
- **Bonani Phaweni** (2023-12-13) : _Rating only_


---

## 6. Related Add-Ons Featured on Page

- **CMMS** (`cmms-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/cmms-dash-saas-add-on/)
- **Tap** (`tap-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/tap-dash-saas-add-on/)
- **Sales Agent** (`sales-agent-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/sales-agent-dash-saas-add-on/)
- **microsoft-to-do** (`microsoft-to-do-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/microsoft-to-do-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Expose European Local Payment Rails (iDEAL, Bancontact, SEPA, Klarna, TWINT) & Fix Copy (`UX & UI`)
Replace the erroneous 'Southeast Asia' copy in docs/UI and query Mollie's Methods API dynamically per checkout currency/locale so European buyers see native iDEAL (NL), Bancontact (BE), Giropay/SOFORT (DE), Przelewy24/BLIK (PL), and TWINT (CH) badges.

### 2. Implement Mollie Mandates & Subscriptions for SEPA Direct Debit Plan Renewals (`Workflow & Automation`)
Use Mollie Customers + First-Payment Mandates (sequenceType: first -> recurring) so European SaaS tenants can authorize iDEAL/Bancontact/card once and renew monthly WorkDo plans automatically via SEPA Direct Debit.

### 3. Support Mollie Connect OAuth & Split Settlements Using Partner ID (`Architecture & API`)
The UI already collects Mollie Partner ID; wire it into Mollie Connect OAuth onboarding and applicationFee routing so multi-tenant SaaS marketplaces can onboard sub-merchants cleanly and collect platform fees.

### 4. Handle Asynchronous 'pending' SEPA Transfers & Chargeback Webhooks (`Security & Compliance`)
Handle Mollie's intermediate 'pending' and post-settlement 'charged_back'/'refunded' webhook states cleanly via server-to-server GET /v2/payments/{id} lookups so SEPA transfers never falsely appear failed and chargebacks auto-flag accounts.

### 5. Sync Mollie Settlements API with EU VAT & Multi-Entity GL Reconciliation (`Master HRMS Integration`)
In Master HRMS for European entities, consume Mollie's Settlements API (/v2/settlements) to break out gross receipts, Mollie processing fees, refunds, and chargebacks into automated EUR/CHF/PLN bank-reconciliation journals.
