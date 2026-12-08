# Fedapay — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/fedapay-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** Fedapay – Dash SaaS Add-On
- **Headline (H1):** FedaPay Payment Gateway Integration for Benin and Togo
- **Category:** Payment Gateways | **Price:** $19 | **Sales:** 7 | **Rating:** 5/5 (1 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=Fedapay
- **Add-On Documentation Link:** https://workdo.io/documents/payment-gateway-fedapay/

### Product Summary
Supported Country : Benin, Senegal, Ivory Coast, Togo, Mali, Burkina Faso, Niger

Supported Currency : XOF (West African CFA Franc)

FedaPay is a trusted and mobile-first payment gateway purpose-built for businesses and individuals across West Africa. It supports a diverse range of payment methods, including mobile money and international bank cards, making it accessible to a wide customer base. With fast integration capabilities, real-time transaction processing, and a straightforward interface, FedaPay helps growing businesses handle both online and in-person payments with confidence and ease.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 API Key Settings Page for FedaPay Integration

The API Key Settings Page allows you to establish a secure and direct connection between your platform and the FedaPay payment gateway. By entering your merchant credentials here, your system gains the ability to communicate with FedaPay services, enabling reliable and streamlined payment processing. The Superadmin and Company accounts use separate integration setups but follow a unified integration structure for consistency, with the Superadmin handling subscription-based plan payments and the Company managing customer-facing transactions and service payments.

**Section Visuals:** `fedapay-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/fedapay-dash/fedapay-dash2.webp))

### 2.2 Seamless Plan Payments

This payment method operates on the Superadmin side, enabling customers to purchase platform plans through a secure and straightforward one-time payment process. Every transaction is reliably processed through FedaPay and updated in real time, ensuring complete accuracy and full visibility at every stage.

**Section Visuals:** `fedapay-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/fedapay-dash/fedapay-dash3.webp))

### 2.3 Payment Management

This payment method is used on the Company side to handle payments across a variety of business services and customer transactions, including bookings, appointments, beauty spa services, course purchases (LMS), hotel and room reservations, and other similar services. Companies can confidently accept payments from their customers through FedaPay using mobile money and international card options, all processed securely with real-time transaction tracking and full financial transparency.

- Bookings
- Beauty Spa Management
- LMS Course Purchases
- Laundry Management
- Events Management
- Parking Management
- Hotel & Room Management
- More+

**Section Visuals:** `fedapay-dash4.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/fedapay-dash/fedapay-dash4.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
Across the 5 product images and 2 documentation visuals, FedaPay presents one of the cleanest setup forms in the payment suite—requiring only a Public Key, Secret Key, and activation toggle under both Super Admin and Company Settings. The checkout experience focuses on mobile-responsive Mobile Money number entry and card fallback suitable for West African smartphone users. However, the settings panel omits an explicit Sandbox/Live environment toggle and Webhook Secret field, and the documentation exhibits an inconsistency between the Overview (XOF only) and Benefits (claiming USD/EUR/GBP support).

### Complete Product Image & Screenshot Inventory (5 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `fedapay-dash-banner.webp` | Fedapay | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/fedapay-dash/fedapay-dash-banner.webp) |
| 2 | `feature` | `fedapay-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/fedapay-dash/fedapay-dash1.webp) |
| 3 | `feature` | `fedapay-dash2.webp` | API Key Settings Page for FedaPay Integration | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/fedapay-dash/fedapay-dash2.webp) |
| 4 | `feature` | `fedapay-dash3.webp` | Seamless Plan Payments | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/fedapay-dash/fedapay-dash3.webp) |
| 5 | `feature` | `fedapay-dash4.webp` | Payment Management | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/fedapay-dash/fedapay-dash4.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| FedaPay API Key Setup | Admin inputs Public Key and Secret Key in FedaPay Settings and saves | Persists tenant-specific FedaPay credentials and activates FedaPay in module checkout pipelines | Displays success message and surfaces FedaPay option on Plans and enabled Company modules |
| Transaction Token Creation | Customer clicks Pay with FedaPay on Bookings, Hotel, Events, LMS, or Beauty Spa Gift Card | Backend calls FedaPay Transactions API with XOF amount, customer phone/email, and callback URL using Secret Key | Returns FedaPay checkout token and renders FedaPay Mobile Money/Card modal or redirect |
| Mobile Money Authorization | Customer enters MTN MoMo, Moov Money, or Wave number and confirms USSD PIN prompt | FedaPay verifies telecom operator debit confirmation and updates transaction status to approved | Notifies Dash SaaS, updates booking/plan status to Paid, and displays transaction confirmation |
| Mobile Money Expiry or Rejection | Customer fails to confirm USSD prompt within timeout or has insufficient wallet balance | FedaPay marks transaction declined/canceled and sends failure callback | Displays localized decline notice without confirming room, event, or plan upgrade |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (2 extracted of 1)
- **Marta Kowalska** (2025-09-12) : The system’s scalability makes it adaptable to growing needs
- **Marta Kowalska** (2025-09-12) : The system’s scalability makes it adaptable to growing needs


---

## 6. Related Add-Ons Featured on Page

- **Calendar** (`calendar-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/calendar-dash-saas-add-on/)
- **McKinsey 7-S Model** (`mckinsey-7-s-model-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/mckinsey-7-s-model-dash-saas-add-on/)
- **Cashfree** (`cashfree-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/cashfree-dash-saas-add-on/)
- **Outlook Mail** (`outlook-mail-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/outlook-mail-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Add Sandbox/Live Environment Toggle and X-FEDAPAY-SIGNATURE Webhook Verification (`Security & Compliance`)
Explicitly separate FedaPay Sandbox (`sandbox-api.fedapay.com`) from Live (`api.fedapay.com`) in settings and add a Webhook Signing Secret field to cryptographically verify `X-FEDAPAY-SIGNATURE` payloads on asynchronous `transaction.approved` webhooks.

### 2. Enforce XOF Zero-Decimal Integer Precision and Currency Consistency (`Architecture & API`)
XOF (CFA Franc) has zero minor decimal units. Enforce strict integer rounding and explicit currency-compatibility validation (reconciling XOF vs international FX card rules) so transactions never fail or overcharge by 100x due to decimal formatting bugs.

### 3. Implement Asynchronous USSD Pending State Machine for Mobile Money (`Workflow & Automation`)
West African USSD/STK pushes (MTN MoMo, Moov, Orange) frequently settle 30-120 seconds after browser navigation. Introduce an explicit 'Awaiting Mobile Money Confirmation' state with background polling (`GET /v1/transactions/{id}`) before releasing hotel rooms or event seats.

### 4. Pre-fill Customer Country Code & Operator Selector in Checkout (`UX & UI`)
Auto-populate WAEMU phone prefixes (+229 Benin, +221 Senegal, +225 Ivory Coast, +228 Togo, etc.) from the customer profile and display operator badges (MTN, Moov, Wave) directly inside the Dash SaaS checkout tab.

### 5. WAEMU Regional HRIS Billing & OHADA-Compliant Financial Exports (`Master HRMS Integration`)
Integrate FedaPay into Master HRMS for Francophone West African subsidiaries to collect HRIS tenant plans, training fees, and cooperative dues in XOF, while tagging every transaction with OHADA chart-of-accounts codes.
