# toyyibPay — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/toyyib-pay-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** toyyibPay – Dash SaaS Add-On
- **Headline (H1):** toyyibPay FPX Payment Integration for Malaysian SMEs
- **Category:** Payment Gateways | **Price:** $19 | **Sales:** 18 | **Rating:** 5/5 (3 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=Toyyibpay
- **Add-On Documentation Link:** https://workdo.io/documents/payment-gateway-toyyibpay/

### Product Summary
Supported Countries : Malaysia

Supported Currencies : Malaysian Ringgit (MYR)

Accept payments effortlessly with ToyyibPay integration, designed to simplify transactions for businesses in Malaysia. Handle payments securely in Malaysian Ringgit (MYR) and even USD, making it easier to manage local and international customers. With quick setup and user-friendly features, this integration helps you streamline collections, improve cash flow, and focus more on growing your business.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 API Key Settings Page for toyyibPay Integration

The API Key Settings Page allows you to securely connect your platform with the ToyyibPay payment gateway. By entering your merchant credentials, your system can communicate directly with ToyyibPay to process payments, verify transactions, and manage payment operations in a safe and reliable way. This single integration setup is used across the platform to ensure secure, consistent, and seamless payment handling.

**Section Visuals:** `toyyibpay-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/toyyibpay-dash/toyyibpay-dash2.webp))

### 2.2 Seamless Plan Payments

This payment method is used on the Superadmin side for plan purchases. It allows customers to make a one-time payment to buy a platform plan. All transactions are securely processed through ToyyibPay and are tracked in real time.

**Section Visuals:** `toyyibpay-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/toyyibpay-dash/toyyibpay-dash3.webp))

### 2.3 Payment Management

This payment method is used on the Company side to collect payments for business services and customer transactions such as bookings, appointments, beauty spa services, course purchases (LMS), hotel and room reservations, and other similar services. Companies can securely accept one-time payments from their customers through ToyyibPay using multiple payment modes, including cards, UPI, wallets, and net banking. All transactions are tracked in real time.

- Bookings
- Beauty Spa Management
- LMS
- Parking Management
- Laundry Management
- Events Management
- Hotel & Room Management
- More +

**Section Visuals:** `toyyibpay-dash4.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/toyyibpay-dash/toyyibpay-dash4.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
Shown in 5 product images and 2 documentation screenshots, toyyibPay Settings presents a lightweight form with Secret Key and Category Code inputs plus an activation toggle. Notably, there is no Sandbox/Production mode switch (toyyibPay uses a separate dev.toyyibpay.com domain with distinct credentials) and no selectable FPX vs. Credit Card payment channel control.

### Complete Product Image & Screenshot Inventory (5 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `toyyibpay-dash-banner.webp` | toyyibPay | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/toyyibpay-dash/toyyibpay-dash-banner.webp) |
| 2 | `feature` | `toyyibpay-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/toyyibpay-dash/toyyibpay-dash1.webp) |
| 3 | `feature` | `toyyibpay-dash2.webp` | API Key Settings Page for toyyibPay Integration | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/toyyibpay-dash/toyyibpay-dash2.webp) |
| 4 | `feature` | `toyyibpay-dash3.webp` | Seamless Plan Payments | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/toyyibpay-dash/toyyibpay-dash3.webp) |
| 5 | `feature` | `toyyibpay-dash4.webp` | Payment Management | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/toyyibpay-dash/toyyibpay-dash4.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| toyyibPay Configuration | Admin enters toyyibPay Secret Key and Category Code in Settings -> toyyibPay Gateway and clicks Save | Stores userSecretKey and categoryCode for Super Admin or Company tenant and enables toyyibPay | Displays saved confirmation and adds toyyibPay as an FPX checkout option across enabled modules |
| FPX Bill Creation | Customer clicks Pay via toyyibPay on a Plan, Invoice, Retainer, Booking, LMS course, or Gift Card | Converts MYR total to sen (amount * 100) and invokes toyyibPay createBill API returning a BillCode | Redirects customer browser to https://toyyibpay.com/{BillCode} displaying Malaysian FPX bank options (Maybank2u, CIMB Clicks, Public Bank, etc.) |
| Payment Status Processing | Customer authorizes FPX bank transfer and toyyibPay redirects/posts status_id=1 with transaction_id | Verifies BillCode and paid status against stored Dash SaaS bill reference and updates Account records | Transitions invoice/retainer/plan to Paid, activates booking or Gift Card, and shows payment receipt |
| Pending or Failed FPX Transfer | Malaysian bank times out or returns status_id=2 (Pending) or status_id=3 (Fail) | Prevents entitlement provisioning and records FPX status code for reconciliation | Displays pending/failed FPX notice instructing customer not to double-pay until bank status clears |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (6 extracted of 3)
- **jenilsonsantos** (2024-03-27) : _Rating only_
- **jenilsonsantos** (2024-03-27) : _Rating only_
- **Dac style4** (2024-01-06) : the Team deserve 5 Star for following reason; 1- Customer Support2- Feature Availability3- Design Quality 4- Documentation Quality
- **Dac style4** (2024-01-06) : the Team deserve 5 Star for following reason; 1- Customer Support2- Feature Availability3- Design Quality 4- Documentation Quality
- **Bonani Phaweni** (2023-12-13) : _Rating only_
- **Bonani Phaweni** (2023-12-13) : _Rating only_


---

## 6. Related Add-Ons Featured on Page

- **Backup & Restore** (`backup-restore-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/backup-restore-dash-saas-add-on/)
- **Budget Planner** (`budget-planner-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/budget-planner-dash-saas-add-on/)
- **Flutterwave** (`flutterwave-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/flutterwave-dash-saas-add-on/)
- **Livestorm Meeting** (`livestorm-meeting-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/livestorm-meeting-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Add Dev Sandbox Toggle (dev.toyyibpay.com) & Server-Side getBillTransactions Check (`Architecture & API`)
Add an explicit Sandbox/Live switch routing to dev.toyyibpay.com vs. toyyibpay.com, and call getBillTransactions server-side using the BillCode before activating plans rather than trusting client-side return URL query parameters.

### 2. Validate toyyibPay MD5 Callback Hash & Prevent Duplicate Bill Callbacks (`Security & Compliance`)
Verify toyyibPay's callback hash (`md5(userSecretKey + status + order_id + refno + 'ok')`) on the server-to-server callback_url and enforce idempotency on refno so delayed FPX status retries never double-credit invoices.

### 3. Resolve Currency Discrepancy & Enforce MYR Sen Conversion Rules (`UX & UI`)
The intro mentions USD while the Overview strictly scopes MYR; add a clear MYR-only guardrail (or explicit FX display) in checkout and expose configurable billPaymentChannel (FPX Only, Credit Card Only, or Both) plus FPX transaction fee pass-through toggle.

### 4. Auto-Reconcile Pending FPX Status 2 Bills via Scheduled Polling (`Workflow & Automation`)
Malaysian FPX B2B/B2C transfers occasionally remain in status_id=2 (Pending) during bank maintenance windows; run a scheduled job querying getBillTransactions to auto-settle delayed approvals into Dash SaaS.

### 5. Align MYR Fee Deductions with Malaysian LHDN e-Invoicing & SST Accounting (`Master HRMS Integration`)
In Master HRMS for Malaysian SMEs, post toyyibPay's flat MYR 1.00 FPX transaction charge separately from gross invoice revenue and link FPX refno directly to LHDN MyInvois e-Invoice payment proof fields.
