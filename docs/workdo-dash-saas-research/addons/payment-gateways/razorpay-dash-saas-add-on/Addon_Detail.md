# Razorpay — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/razorpay-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** Razorpay – Dash SaaS Add-On
- **Headline (H1):** Razorpay Payment Gateway Integration for UPI and Cards
- **Category:** Payment Gateways | **Price:** $19 | **Sales:** 44 | **Rating:** 5/5 (4 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=Razorpay
- **Add-On Documentation Link:** https://workdo.io/documents/payment-gateway-razorpay/

### Product Summary
Supported Country : India, United States, Eurozone, United Kingdom, Singapore, United Arab Emirates, Australia, Canada, China, Mexico

Supported Currency : INR, USD, EUR, GBP, SGD, AED, AUD, CAD, CNY, MXN

Razorpay is a powerful payment gateway that enables businesses to accept, process, and disburse payments seamlessly. It supports multiple payment modes, including cards, UPI, wallets, and net banking, with real-time tracking. Designed for flexibility, it offers easy integration, smart automation, and advanced security features.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 API Key Settings Page for Razorpay Integration

The API Key Settings Page allows you to securely connect your platform with the Razorpay payment gateway. By entering your merchant credentials, your system can communicate directly with Razorpay to process payments, verify transactions, and manage payment operations in a safe and reliable way. This single integration setup is used across the platform to ensure secure, consistent, and seamless payment handling.

**Section Visuals:** `razorpay-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/razorpay-dash/razorpay-dash2.webp))

### 2.2 Seamless Plan Payments

This payment method is used on the Superadmin side for plan purchases. It allows customers to make a one-time payment to buy a platform plan. All transactions are securely processed through Razorpay and are tracked in real time.

**Section Visuals:** `razorpay-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/razorpay-dash/razorpay-dash3.webp))

### 2.3 Payment Management

This payment method is used on the Company side to collect payments for business services and customer transactions such as bookings, appointments, beauty spa services, course purchases (LMS), hotel and room reservations, and other similar services. Companies can securely accept one-time payments from their customers through Razorpay using multiple payment modes, including cards, UPI, wallets, and net banking. All transactions are tracked in real time.

- Bookings
- Beauty Spa Management
- LMS
- Parking Management
- Laundry Management
- Events Management
- Hotel & Room Management
- More+

**Section Visuals:** `razorpay-dash4.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/razorpay-dash/razorpay-dash4.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
Backed by 5 product showcase screenshots and 2 documentation images, the UI follows WorkDo Dash's standard tabbed System Settings accordion featuring an Enable Razorpay toggle and plain text/password inputs for Public Key (Key ID) and Secret Key, with separate views for Super Admin and Company Settings. Customer-facing screens embed Razorpay as a selectable radio/card gateway on Plan Checkout and service booking forms before invoking Razorpay's modal checkout widget.

### Complete Product Image & Screenshot Inventory (5 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `razorpay-dash-banner.webp` | Razorpay | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/razorpay-dash/razorpay-dash-banner.webp) |
| 2 | `feature` | `razorpay-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/razorpay-dash/razorpay-dash1.webp) |
| 3 | `feature` | `razorpay-dash2.webp` | API Key Settings Page for Razorpay Integration | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/razorpay-dash/razorpay-dash2.webp) |
| 4 | `feature` | `razorpay-dash3.webp` | Seamless Plan Payments | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/razorpay-dash/razorpay-dash3.webp) |
| 5 | `feature` | `razorpay-dash4.webp` | Payment Management | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/razorpay-dash/razorpay-dash4.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| Gateway Configuration | Admin toggles Enable Razorpay, inputs Razorpay Key ID and Secret Key, and clicks Save | Persists tenant-scoped or global Super Admin Razorpay credentials and marks the gateway active for enabled modules | Settings save confirmation toast appears and Razorpay becomes selectable in plan or customer-facing checkout screens |
| Checkout Initialization | Company purchases a subscription plan or customer checks out a Booking, LMS course, or Beauty Spa Gift Card | Evaluates coupon codes, computes payable total in INR or supported international currency, and prepares Razorpay checkout payload | Razorpay Checkout modal renders with available UPI, card, wallet, and net banking options prefilled with amount and reference |
| Payment Verification & Settlement Sync | Customer authorizes UPI PIN, 3DS OTP, or net banking transfer and Razorpay returns payment callback | Backend queries/verifies payment reference against Razorpay API using configured Secret Key and reconciles order amount | Order transitions to Paid, subscription plan activates or booking/LMS/Gift Card unlocks immediately, and receipt is generated |
| Payment Failure / Abandonment | UPI collect times out, card authentication fails, or user closes Razorpay checkout modal | Captures failure status without activating entitlements and preserves unpaid order record for retry | Error alert notifies the user of unsuccessful transaction and returns them to the module checkout screen |
| Super Admin Plan Audit | Super Admin reviews completed tenant plan purchases in Orders/Transactions | Aggregates Razorpay payment IDs, applied coupons, and plan metadata in real time | Displays updated plan order table with payment method tagged as Razorpay and downloadable receipt details |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (8 extracted of 4)
- **yihedin293** (2026-02-17) : I purchased the Razorpay Dash SaaS Add-On from WorkDo and it works perfectly. Installation was easy and integration with Dash SaaS is smooth. Payment processing is fast and reliable. Highly recommended for anyone using Dash SaaS who needs Razorpay integration.
- **yihedin293** (2026-02-17) : I purchased the Razorpay Dash SaaS Add-On from WorkDo and it works perfectly. Installation was easy and integration with Dash SaaS is smooth. Payment processing is fast and reliable. Highly recommended for anyone using Dash SaaS who needs Razorpay integration.
- **arspublica** (2024-03-27) : Support is very helpful, thanks.
- **arspublica** (2024-03-27) : Support is very helpful, thanks.
- **Dac style4** (2024-01-06) : the Team deserve 5 Star for following reason; 1- Customer Support2- Feature Availability3- Design Quality 4- Documentation Quality
- **Dac style4** (2024-01-06) : the Team deserve 5 Star for following reason; 1- Customer Support2- Feature Availability3- Design Quality 4- Documentation Quality
- **Bonani Phaweni** (2023-12-13) : _Rating only_
- **Bonani Phaweni** (2023-12-13) : _Rating only_


---

## 6. Related Add-Ons Featured on Page

- **BTCPay** (`btcpay-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/btcpay-dash-saas-add-on/)
- **Newsletter** (`newsletter-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/newsletter-dash-saas-add-on/)
- **vCard** (`vcard-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/vcard-dash-saas-add-on/)
- **Feedback** (`feedback-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/feedback-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Enforce HMAC-SHA256 Signature & Webhook Verification (`Security & Compliance`)
Add a dedicated Webhook Secret field alongside Key ID/Secret Key and cryptographically verify both razorpay_signature on client callbacks and X-Razorpay-Signature on asynchronous payment.captured/order.paid webhooks to prevent spoofed success callbacks and recover dropped UPI redirects.

### 2. Support Razorpay Subscriptions & UPI AutoPay Mandates (`Workflow & Automation`)
Current Super Admin plan checkout is limited to one-time plan purchases; integrate Razorpay Subscriptions API with UPI AutoPay and e-Mandates so SaaS tenant plans auto-renew without manual monthly intervention.

### 3. Add Explicit Test/Live Mode Isolation & Connection Health Check (`Architecture & API`)
Unlike newer Dash gateways, Razorpay Settings lacks an explicit Sandbox/Live environment toggle and relies on key prefix inference (rzp_test_ vs rzp_live_); add separate Test/Live credential vaults plus a live Ping/Validate Keys action before saving.

### 4. In-App Partial/Full Refund & Settlement Reconciliation Panel (`UX & UI`)
Surface Razorpay Refunds API and Settlements API data inside Dash SaaS Billing so finance admins can issue Beauty Spa, Booking, or LMS refunds and match UTR settlement batches directly without switching to the Razorpay Dashboard.

### 5. Extend to RazorpayX Payouts for Indian Payroll & Reimbursements (`Master HRMS Integration`)
In Master HRMS, pair inbound Razorpay collections with RazorpayX Payouts API to disburse employee salaries, contractor payouts, and approved expense claims via IMPS/NEFT/UPI with automated TDS and bank-ledger reconciliation.
