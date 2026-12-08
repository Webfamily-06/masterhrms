# Fatora — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/fatora-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** Fatora – Dash SaaS Add-On
- **Headline (H1):** Fatora Payment Gateway Integration for Qatari Business
- **Category:** Payment Gateways | **Price:** $19 | **Sales:** 13 | **Rating:** 5/5 (2 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=Fatora
- **Add-On Documentation Link:** https://workdo.io/documents/fatora-integration-in-dash-saas/

### Product Summary
Supported Country: United States of America (USA), Germany, France, Netherlands, United Kingdom, Australia, Malaysia, Turkey, United Arab Emirates (UAE), Qatar, Saudi Arabia, Kuwait, Bahrain, Oman

Supported Currency: USD, EUR, AUD, MYR, and TRY

The Fatora payment gateway integration in Dash SAAS revolutionizes your payment processing, allowing you to handle transactions with ease and efficiency. Whether you're managing online sales, service payments, or subscriptions, Fatora's intuitive interface ensures that all payments are processed swiftly and securely. This seamless integration enables you to focus on core business activities, while Fatora takes care of your financial transactions, minimizing manual workload and reducing errors.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 API Key Settings Page for Fatora Integration

The API Key Settings Page allows you to securely connect your platform with the Fatora payment gateway. By entering your merchant credentials, your system can communicate directly with Fatora to process payments, verify transactions, and manage payment operations in a safe and reliable way. This single integration setup is used across the platform to ensure secure, consistent, and seamless payment handling.

**Section Visuals:** `fatora-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/fatora-dash/fatora-dash2.webp))

### 2.2 Seamless Plan Payments

This payment method is used on the Superadmin side for plan purchases. It allows customers to make a one-time payment to buy a platform plan. All transactions are securely processed through Fatora and are tracked in real time.

**Section Visuals:** `fatora-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/fatora-dash/fatora-dash3.webp))

### 2.3 Payment Management

This payment method is used on the Company side to collect payments for business services and customer transactions such as bookings, appointments, beauty spa services, course purchases (LMS), hotel and room reservations, and other similar services. Companies can securely accept one-time payments from their customers through Fatora using multiple payment modes including cards, UPI, wallets, and net banking. All transactions are tracked in real time.

- Bookings
- Beauty Spa Management
- LMS
- Parking Management
- Laundry Management
- Events Management
- Hotel & Room Management
- More+

**Section Visuals:** `fatora-dash4.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/fatora-dash/fatora-dash4.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
Illustrated across 5 product screenshots and 2 documentation images, Fatora Settings contains only a single Fatora API Key field without a Sandbox/Live mode toggle. Notably, Fatora's vendor documentation suffers from severe copy-paste contamination—omitting QAR (Qatari Riyal) from Supported Currencies despite the SEO headline 'for Qatari Business', erroneously listing Zimbabwean methods ('EcoCash, OneMoney, Zimswitch, PayGo, InnBucks'), naming the UI 'Patnow Gateway', and closing with 'payments in various cryptocurrencies'.

### Complete Product Image & Screenshot Inventory (5 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `fatora-dash-banner.webp` | Fatora | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/fatora-dash/fatora-dash-banner.webp) |
| 2 | `feature` | `fatora-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/fatora-dash/fatora-dash1.webp) |
| 3 | `feature` | `fatora-dash2.webp` | API Key Settings Page for Fatora Integration | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/fatora-dash/fatora-dash2.webp) |
| 4 | `feature` | `fatora-dash3.webp` | Seamless Plan Payments | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/fatora-dash/fatora-dash3.webp) |
| 5 | `feature` | `fatora-dash4.webp` | Payment Management | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/fatora-dash/fatora-dash4.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| Fatora API Key Configuration | Admin enters Fatora API Key in Payment Settings and clicks Save | Stores api_key header credential scoped to Super Admin or Company tenant and activates Fatora | Displays saved confirmation and reveals Fatora as a checkout option across enabled modules |
| Hosted Checkout Generation | Customer chooses Fatora on a Plan, Retainer, Booking, LMS course, or Beauty Spa Gift Card | Sends POST /v1/payments/checkout with amount, currency, order_id, client details, success_url, and failure_url | Redirects buyer to Fatora hosted payment URL supporting cards and regional Qatari/GCC methods |
| Verify API Reconciliation | Fatora completes charge and redirects customer to success_url with transaction_id and order_id | Calls Fatora POST /v1/payments/verify with api_key to confirm status === 'SUCCESS' and verify settled amount | Marks Dash SaaS order/retainer Paid, unlocks subscription or booking/Gift Card, and logs Fatora transaction ID |
| Failure Redirect | Customer cancels or card fails 3DS and Fatora routes to failure_url | Logs failed response code without modifying subscription or booking status | Displays clear payment failure message with option to retry |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (4 extracted of 2)
- **Sven Larsson** (2025-09-19) : Design is consistent and professional
- **Sven Larsson** (2025-09-19) : Design is consistent and professional
- **Roberto Moreira** (2025-08-06) : Customizable dashboards
- **Roberto Moreira** (2025-08-06) : Customizable dashboards


---

## 6. Related Add-Ons Featured on Page

- **Box** (`box-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/box-dash-saas-add-on/)
- **senangPay** (`senangpay-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/senangpay-dash-saas-add-on/)
- **PEST Analysis Model** (`pest-analysis-model-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/pest-analysis-model-dash-saas-add-on/)
- **School / Institute Management** (`school-institute-management-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/school-institute-management-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Add Native QAR (Qatari Riyal) & NAPS/QPay Support Plus Scrub Erroneous Copy (`UX & UI`)
Explicitly add QAR (plus SAR/AED/KWD/BHD/OMR) to supported currency validators so Qatari merchants can bill in QAR via NAPS/QPay and Apple Pay, and remove copy-pasted Zimbabwean EcoCash/Zimswitch/Patnow/cryptocurrency text from docs and UI labels.

### 2. Introduce Explicit Test/Live Mode Switch & Server-Side Verify Guardrails (`Architecture & API`)
Fatora uses distinct test API keys vs. production keys; add separate Sandbox and Live API Key fields with an environment selector and enforce mandatory /v1/payments/verify server checks before activating plans.

### 3. Add Fatora Webhook Listener & Secret Header Validation for Dropped Redirects (`Security & Compliance`)
Register a server-to-server Fatora webhook callback to finalize transactions asynchronously whenever mobile browsers drop the success_url redirect after 3DS OTP.

### 4. Integrate Fatora Refund API & Recurring Payment Links (`Workflow & Automation`)
Wire Fatora's refund endpoint into Dash SaaS Bookings/Spa orders for one-click cancellations and leverage Fatora's recurring invoice links for Qatari SaaS plan renewals.

### 5. Tie QAR Payment Proofs to Qatari WPS Treasury & Bilingual Arabic/English Receipts (`Master HRMS Integration`)
In Master HRMS for Qatari firms, generate bilingual Arabic/English receipts stamped with Fatora payment IDs and feed QAR cash inflows into treasury dashboards aligned with QCB Wage Protection System (WPS) payroll liquidity.
