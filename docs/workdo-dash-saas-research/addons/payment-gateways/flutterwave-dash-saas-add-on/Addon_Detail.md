# Flutterwave — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/flutterwave-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** Flutterwave – Dash SaaS Add-On
- **Headline (H1):** Flutterwave Payment Gateway Integration Across Africa
- **Category:** Payment Gateways | **Price:** $19 | **Sales:** 31 | **Rating:** 5/5 (3 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=Flutterwave
- **Add-On Documentation Link:** https://workdo.io/documents/payment-gateway-flutterwave/

### Product Summary
Supported Countries: Nigeria, Kenya, Ghana, South Africa, Uganda, More+

Supported Currencies: USD, EUR, GBP, NGN, GHS, More+

Connect your platform with Flutterwave to manage both one-time and recurring payments effortlessly. From handling invoices to processing subscription plans, this integration supports secure transactions for Superadmin and Company roles with a unified API key setup.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 API Key Settings Page for Flutterwave Integration

The API Key Settings Page allows you to securely connect your platform with the Flutterwave payment gateway. By entering your merchant credentials, your system can communicate directly with Flutterwave to process payments, verify transactions, and manage payment operations in a safe and reliable way. This single integration setup is used across the platform to ensure secure, consistent, and seamless payment handling.

**Section Visuals:** `flutterwave-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/flutterwave-dash/flutterwave-dash2.webp))

### 2.2 Seamless Plan Payments

Flutterwave Payment allows you to manage recurring payments for subscription-based plans effortlessly. Enable customers to initiate and authorize plan payments securely, ensuring a smooth and consistent payment process for ongoing services.

**Section Visuals:** `flutterwave-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/flutterwave-dash/flutterwave-dash3.webp))

### 2.3 Payment Management

This payment method is used on the Company side to collect payments for business services and customer transactions such as bookings, appointments, beauty spa services, course purchases (LMS), hotel and room reservations, and other similar services. Companies can securely accept one-time payments from their customers through Flutterwave using multiple payment modes, including cards, UPI, wallets, and net banking. All transactions are tracked in real time.

- Bookings
- Beauty Spa Management
- LMS
- Parking Management
- Laundry Management
- Events Management
- Hotel & Room Management
- More+

**Section Visuals:** `flutterwave-dash4.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/flutterwave-dash/flutterwave-dash4.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
Supported by 5 product images and 2 doc screenshots, the configuration page resides inside Payment/Flutterwave Settings with Public Key and Secret Key fields and an activation toggle. Documentation includes a minor copy-paste heading artifact ('How to Access PayTabs Add-On?' inside the Flutterwave guide) and lacks an explicit Webhook Secret Hash or Encryption Key input field in the settings UI.

### Complete Product Image & Screenshot Inventory (5 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `flutterwave-dash-banner.webp` | Flutterwave | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/flutterwave-dash/flutterwave-dash-banner.webp) |
| 2 | `feature` | `flutterwave-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/flutterwave-dash/flutterwave-dash1.webp) |
| 3 | `feature` | `flutterwave-dash2.webp` | API Key Settings Page for Flutterwave Integration | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/flutterwave-dash/flutterwave-dash2.webp) |
| 4 | `feature` | `flutterwave-dash3.webp` | Seamless Plan Payments | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/flutterwave-dash/flutterwave-dash3.webp) |
| 5 | `feature` | `flutterwave-dash4.webp` | Payment Management | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/flutterwave-dash/flutterwave-dash4.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| API Key Configuration | Admin inputs Flutterwave Public Key and Secret Key in Flutterwave Settings and clicks Save | Stores credentials for the active tenant or Super Admin scope and registers Flutterwave as an eligible payment method | Displays settings updated notification and exposes Flutterwave across configured checkout views |
| Hosted Checkout Redirect | Customer clicks Pay with Flutterwave on a Plan, Booking, Beauty Spa Gift Card, or Parking Slot Booking | Generates unique tx_ref, attaches local currency/customer metadata, and initializes Flutterwave hosted payment link | Redirects browser to Flutterwave hosted page displaying region-appropriate Mobile Money, card, and bank options |
| Real-Time Transaction Verification | Flutterwave returns transaction_id and tx_ref to the Dash SaaS callback endpoint | Executes GET /v3/transactions/{id}/verify with Secret Key, validating status='successful', currency, and charged_amount >= expected | Marks transaction Paid, activates subscription or confirms booking/parking slot/Gift Card, and emits receipt |
| Mobile Money Timeout / Failure | Customer fails to approve STK Push / USSD prompt on M-Pesa or MTN MoMo | Verification returns failed/pending status; Dash SaaS withholds entitlement activation | Shows clear decline message with option to retry using another mobile money network or card |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (6 extracted of 3)
- **Marcelo Andrade** (2025-09-16) : Code quality is enterprise grade
- **Marcelo Andrade** (2025-09-16) : Code quality is enterprise grade
- **feyden** (2024-04-12) : _Rating only_
- **feyden** (2024-04-12) : _Rating only_
- **Dac style4** (2024-01-06) : the Team deserve 5 Star for following reason; 1- Customer Support2- Feature Availability3- Design Quality 4- Documentation Quality
- **Dac style4** (2024-01-06) : the Team deserve 5 Star for following reason; 1- Customer Support2- Feature Availability3- Design Quality 4- Documentation Quality


---

## 6. Related Add-Ons Featured on Page

- **Jira** (`jira-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/jira-dash-saas-add-on/)
- **Custom Field** (`custom-field-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/custom-field-dash-saas-add-on/)
- **Reminder** (`reminder-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/reminder-dash-saas-add-on/)
- **Document Template** (`document-template-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/document-template-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Add verif-hash Webhook Secret Validation for Async Mobile Money (`Security & Compliance`)
Add a Webhook Secret Hash field in Flutterwave Settings and verify the verif-hash HTTP header on charge.completed webhooks so asynchronous M-Pesa, MTN MoMo, and Nigerian bank transfers reconcile reliably even if the customer closes their browser.

### 2. Strictly Validate Currency & Charged Amount During Verification (`Architecture & API`)
Because Flutterwave supports dozens of African and global currencies, enforce server-side checks matching response.data.currency and response.data.amount against the internal Dash SaaS invoice record to defeat parameter-tampering currency downgrade attacks.

### 3. Map Super Admin Plans to Flutterwave Payment Plans & Recurring Tokens (`Workflow & Automation`)
Sync Dash SaaS recurring subscription tiers with Flutterwave Payment Plans API so monthly/annual tenant renewals run automatically and sync cancellation/failed-charge events back to tenant access state.

### 4. Separate Test/Live Keys & Expose Country-Specific Payment Channel Controls (`UX & UI`)
Add explicit Test vs. Live environment fields and allow Company Admins to toggle specific Flutterwave payment_options (card, mobilemoneykenya, mobilemoneyghana, ussd, banktransfer) per tenant country.

### 5. Enable Flutterwave Transfers for Pan-African Cross-Border Payroll (`Master HRMS Integration`)
In Master HRMS, extend Flutterwave integration to outbound Transfers API so multi-country African employers can disburse salaries and field-agent stipends directly to local bank accounts and Mobile Money wallets across NGN, KES, GHS, UGX, and ZAR.
