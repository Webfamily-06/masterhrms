# Mercado Pago — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/payment-gateway-mercado-pago/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Mercado Pago – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to accept secure online payments through Mercado Pago in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/payment-gateway-mercado-pago/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Mercado |
| **Documented Sections** | 22 |
| **Documentation Word Count** | 690 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Sales, Inventory, Invoice, Retainer, Super Admin, LMS |
| **Detected UI Actions** | Generate |

---

## 2. End-to-End Functional Flow Explanation

Administrators purchase and activate the Mercado Pago Add-On, generate credentials from their regional Mercado Pago developer portal (e.g., mercadopago.com.ar), and enter them in Super Admin Settings (Settings -> Mercado Pago Settings) or Company Settings (Settings -> System Settings -> Mercado Pago Settings). When a tenant upgrades a plan or a customer pays an invoice, retainer, booking, LMS course, or Beauty Spa Gift Card, Dash SaaS routes the checkout to Mercado Pago where the buyer selects cards, installments, wallet balance, or cash payment. Upon Mercado Pago notification/callback, Dash SaaS updates payment records, triggers automated order confirmation, adjusts inventory or service entitlements, and marks invoices or retainers paid.

### Workflow Architecture Diagram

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

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Gateway Setup | Admin enters Mercado Pago credentials in Settings -> Mercado Pago Settings and clicks Save | Stores gateway configuration for Super Admin or Company scope and enables Mercado Pago in active billing modules | Displays confirmation notice and adds Mercado Pago to invoice, retainer, plan, and service checkout screens |
| Checkout & Installment Selection | Customer chooses Mercado Pago on an Invoice, Retainer, Booking, or LMS checkout page | Constructs Checkout Pro preference with local currency (ARS/BRL/MXN/etc.), item summary, and return URLs | Redirects buyer to Mercado Pago's localized interface showing cards, installment plans, wallet, and offline cash options |
| Real-Time Notification & Fulfillment | Mercado Pago approves card/wallet payment and emits payment status notification | Reconciles external reference against Dash SaaS invoice/retainer/order and updates Account & Inventory records | Marks invoice/retainer Paid, triggers automated order confirmation and inventory adjustment, and activates customer access |
| Offline Cash Voucher Handling | Customer selects offline cash payment (e.g., Boleto, OXXO, Rapipago, PagoEfectivo) | Records payment state as Pending/In-Process while awaiting physical store settlement notification | Displays pending voucher instructions without prematurely releasing plan upgrades or course entitlements |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Country: Argentina, Brazil, Chile, Colombia, Mexico, Peru, Uruguay

Supported Currencies: ARS, BRL, CLP, COP, MXN, PEN, UYU

### Benefits of Mercado Pago Payment Gateway


#### Variety of Payment Methods

Mercado Pago gives customers the freedom to pay using their preferred method, whether it’s credit or debit cards, bank transfers, cash payments at local stores, or digital wallets, making it accessible and convenient for every type of buyer.

#### Higher Conversions in Latin American Markets

As one of the most recognized and trusted payment platforms across Latin America, Mercado Pago naturally builds buyer confidence, encouraging more completed purchases and directly contributing to increased sales for businesses in the region.

#### Built-In Fraud Protection

Mercado Pago comes equipped with advanced fraud detection and robust security measures that protect both merchants and customers during every transaction, without requiring any additional security infrastructure on the business side.

#### Instant Payment Status Updates

With real-time payment notifications, businesses can immediately trigger automated workflows such as order confirmations, inventory adjustments, and service activations as soon as a payment is completed.

#### Flexible Installment Payments

Mercado Pago allows customers to split payments into installments, making higher-value purchases more manageable and increasing the likelihood of completing larger transactions.

### How to Access Mercado Pago Add-On?

1. Visit WorkDo Website Head over to https://workdo.io/ and explore the extensive range of Dash SaaS Add-Ons.
2. Discover Mercado Pago Navigate to the “Dash SaaS Add-Ons” section and locate the “Mercado Pago Add-On.”
3. Activate the Add-On Click the “Activate” button next to the Mercado Pago Add-On to enable it for your WorkDo Dash account. Once activated, Mercado Pago becomes available across supported modules based on permissions and settings.

### How does MercadoPago Work?

Mercado Pago serves as a versatile payment gateway by seamlessly integrating with your online platform. Customers are empowered to select their preferred payment method, and Mercado Pago handles the payment transaction with a strong emphasis on security and reliability. The platform features a user-friendly interface and is supported by a responsive customer service team, delivering a dependable and hassle-free payment experience, which makes it a trusted choice for merchants and customers alike.

### Super Admin Settings

(Plan Purchase by the Company)

The Super Admin Settings are accessible only to the highest-level administrator. These settings allow the Super Admin to manage company-level subscriptions and payment configurations.

#### Key Capabilities:

- Purchase or upgrade company subscription plans
- Configure Mercado Pago API credentials for plan payments
- Enable or disable Mercado Pago as a payment gateway

#### Configuration Path:

Super Admin Login → Settings → Mercado Pago Settings

### Company Settings

(Invoices, Retainer & Other Payments)

Company Settings allow organizations to configure Mercado Pago for receiving payments from customers across multiple modules.

#### Supported Modules Include:

- Plans
- Bookings
- Beauty Spa Management
- LMS Course Purchases
- Laundry Management
- Events Management
- Parking Management
- Hotel & Room Management
- More+

#### Configuration Path:

Company Login → Settings → System Settings → Mercado Pago Settings

#### Company-Level Capabilities:

- Configure Mercado Pago API credentials
- Enable Mercado Pago for selected modules
- Accept online payments from customers
- Manage invoice and retainer payments
- Handle tax, coupon, and discount calculations

### How to Generate Mercado Pago API Keys?

To integrate Mercado Pago seamlessly into your (Product Name), follow the steps below:

#### 1. Generate API Key

- Proceed to generate your API key by visiting: https://www.mercadopago.com.ar/

#### 2. Configure Mercado Pago Gateway:

- Log in to your account with administrator credentials.
- Navigate to the settings page.

#### 3. Set Up MercadoPago Gateway:

- Scroll down the page until you find the MercadoPago Gateway option.
- Click on the MercadoPago Gateway to access its configuration settings.

#### 4. Enter Required Details:

In the settings, provide the following essential details:

- Public Key

- **UI Screenshot:** `mercado-dash1.webp` — Mercado Pago ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mercado-dash/mercado-dash1.webp))

- **UI Screenshot:** `mercado-dash2.webp` — Mercado Pago ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mercado-dash/mercado-dash2.webp))

#### 5. Save Your Settings:

- After entering the necessary details, save the settings to activate the MercadoPago Payment Gateway within your platform.
- This detailed documentation overviews MercadoPago Payment Integration, its benefits, and the integration process. By integrating Mercado Pago, businesses and organizations can offer their customers a secure and flexible payment experience while streamlining their payment processes.

> [!NOTE]
> Note: The Mercado Pago Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the Mercado Pago Add-On into your WorkDo Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** With 5 product screenshots and 2 documentation images, the admin setup sits within the System Settings payment gateway list. Notably, the documentation step only lists a single 'Public Key' input field while omitting Access Token, Mode (Sandbox/Live), and Webhook Secret fields—indicating either an incomplete doc guide or an under-exposed settings form relative to Mercado Pago's Checkout Pro API requirements.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 4. Enter Required Details: | `mercado-dash1.webp` | Mercado Pago | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mercado-dash/mercado-dash1.webp) |
| 2 | 4. Enter Required Details: | `mercado-dash2.webp` | Mercado Pago | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mercado-dash/mercado-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 25 May 2023 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 2
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v7.4** (April 21st 2026) [Updated]: Add-on : Mercado Pago Updated

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Expose Access Token, Sandbox Toggle & x-signature Webhook Verification

Documentation only lists Public Key; ensure the backend settings UI securely collects and encrypts the server-side Access Token, separates Sandbox vs. Live credentials, and validates Mercado Pago's x-signature HMAC header on IPN/Webhook notifications.

### 6.2 [Workflow & Automation] First-Class Pending State Machine for PIX, Boleto & OXXO Cash Payments

Introduce explicit 'Awaiting Offline Settlement' status transitions with expiry timers and automated reminder emails so cash vouchers (OXXO/Rapipago/Boleto) and Brazilian PIX QR codes reconcile cleanly via webhooks days after checkout.

### 6.3 [UX & UI] Country-Aware Installment & Tax ID (CPF/CUIT/RFC) Pre-Collection

Pass buyer fiscal identifiers (CPF/CNPJ in Brazil, CUIT in Argentina, RFC in Mexico) and configurable max-installment rules from Dash SaaS Company Settings to reduce Mercado Pago fraud declines and improve Checkout Pro conversion.

### 6.4 [Architecture & API] Adopt Idempotency Keys (X-Idempotency-Key) & Mercado Pago Preapproval API

Attach deterministic X-Idempotency-Key headers to all payment and refund requests to prevent duplicate charges on retries, and integrate Preapproval subscriptions for recurring Super Admin SaaS plans.

### 6.5 [Master HRMS Integration] Connect Mercado Pago Invoice Settlement with LatAm Payroll & E-Invoicing

In Master HRMS deployments across Brazil, Mexico, and Argentina, tie Mercado Pago payment settlement webhooks directly to Accounts Receivable journals and local fiscal receipt generators (NF-e/CFDI/AFIP).
