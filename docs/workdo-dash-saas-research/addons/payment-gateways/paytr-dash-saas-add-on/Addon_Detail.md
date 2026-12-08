# PayTR — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/paytr-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** PayTR – Dash SaaS Add-On
- **Headline (H1):** PayTR Payment Gateway Integration for Turkish Merchants
- **Category:** Payment Gateways | **Price:** $19 | **Sales:** 17 | **Rating:** 5/5 (4 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=PayTR
- **Add-On Documentation Link:** https://workdo.io/documents/payment-gateway-paytr/

### Product Summary
Supported Countries : Turkey

Supported Currencies : Turkish Lira (TRY)

Accept secure online payments with PayTR integration, built for businesses operating in Turkey. Transactions are processed primarily in Turkish Lira (TRY/TL), ensuring smooth and reliable payment handling. With support for popular cards and local payment methods, PayTR provides a trusted solution for merchants to manage collections efficiently. It is an ideal choice for businesses focused on the Turkish market, offering both stability and convenience.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 API Key Settings Page for PayTR Integration

The API Key Settings Page allows you to securely connect your platform with the PayTR payment gateway. By entering your merchant credentials, your system can communicate directly with PayTR to process payments, verify transactions, and manage payment operations in a safe and reliable way. This single integration setup is used across the platform to ensure secure, consistent, and seamless payment handling.

**Section Visuals:** `paytr-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/paytr-dash/paytr-dash2.webp))

### 2.2 Seamless Plan Payments

This payment method is used on the Superadmin side for plan purchases. It allows customers to make a one-time payment to buy a platform plan. All transactions are securely processed through PayTR and are tracked in real time.

**Section Visuals:** `paytr-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/paytr-dash/paytr-dash3.webp))

### 2.3 Payment Management

This payment method is used on the Company side to collect payments for business services and customer transactions such as bookings, appointments, beauty spa services, course purchases (LMS), hotel and room reservations, and other similar services. Companies can securely accept one-time payments from their customers through PayTR using multiple payment modes, including cards, UPI, wallets, and net banking. All transactions are tracked in real time.

- Bookings
- Beauty Spa Management
- LMS
- Parking Management
- Laundry Management
- Events Management
- Hotel & Room Management
- More +

**Section Visuals:** `paytr-dash4.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/paytr-dash/paytr-dash4.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
Backed by 5 product images and 2 documentation screenshots, PayTR's Settings form is notably thorough on security parameters, capturing PayTR Mode (Sandbox/Live), Merchant ID, Merchant Key, and Merchant Salt. However, the documentation leaves the 'How Does PayTR Work?' section blank and does not document Turkish installment count (`max_installment`), callback URL registration inside PayTR Mağaza Paneli, or `user_ip` proxy forwarding.

### Complete Product Image & Screenshot Inventory (5 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `paytr-dash-banner.webp` | PayTR | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/paytr-dash/paytr-dash-banner.webp) |
| 2 | `feature` | `paytr-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/paytr-dash/paytr-dash1.webp) |
| 3 | `feature` | `paytr-dash2.webp` | API Key Settings Page for PayTR Integration | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/paytr-dash/paytr-dash2.webp) |
| 4 | `feature` | `paytr-dash3.webp` | Seamless Plan Payments | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/paytr-dash/paytr-dash3.webp) |
| 5 | `feature` | `paytr-dash4.webp` | Payment Management | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/paytr-dash/paytr-dash4.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| PayTR Cryptographic Setup | Admin selects Sandbox or Live mode, enters Merchant ID, Merchant Key, and Merchant Salt, and clicks Save | Stores credentials and HMAC salt securely for Super Admin or Company scope and enables PayTR | Displays saved confirmation and surfaces PayTR on Turkish Lira checkout screens |
| Tokenized Session Initialization | Customer chooses PayTR on a Plan, Invoice, Retainer, Booking, LMS course, or Gift Card | Encodes user_basket, converts TRY amount to kurus (x100), signs paytr_token with Merchant Salt + Key, and calls PayTR get-token API | Opens PayTR 3D Secure card/bank checkout frame with localized Turkish payment options |
| Signed Callback Verification | PayTR posts payment result (merchant_oid, status, total_amount, hash) to Dash SaaS notification URL | Recomputes base64 HMAC-SHA256 using merchant_oid + merchant_salt + status + total_amount and verifies constant-time equality | Returns plain-text 'OK' to PayTR, marks invoice/plan/booking Paid, and triggers receipt generation |
| 3DS Failure or Invalid Hash | Cardholder fails Turkish bank 3DS SMS verification or callback fails HMAC check | Logs failed_reason_code/failed_reason_msg and rejects entitlement activation | Displays Turkish/localized decline reason to buyer while preserving unpaid order |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (8 extracted of 4)
- **amd8nd3** (2024-04-14) : This is the best and most customisable code they have released to date. awesome quality as always
- **amd8nd3** (2024-04-14) : This is the best and most customisable code they have released to date. awesome quality as always
- **Dac style4** (2024-01-06) : the Team deserve 5 Star for following reason; 1- Customer Support2- Feature Availability3- Design Quality 4- Documentation Quality
- **Dac style4** (2024-01-06) : the Team deserve 5 Star for following reason; 1- Customer Support2- Feature Availability3- Design Quality 4- Documentation Quality
- **Bonani Phaweni** (2023-12-13) : _Rating only_
- **Bonani Phaweni** (2023-12-13) : _Rating only_
- **yasineytemis** (2023-10-13) : _Rating only_
- **yasineytemis** (2023-10-13) : _Rating only_


---

## 6. Related Add-Ons Featured on Page

- **Social Media Analytics** (`social-media-analytics-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/social-media-analytics-dash-saas-add-on/)
- **Petty Cash Management** (`petty-cash-management-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/petty-cash-management-dash-saas-add-on/)
- **Training** (`training-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/training-dash-saas-add-on/)
- **Video Hub** (`video-hub-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/video-hub-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Expose Turkish Credit Card Installment (Taksit) Controls & Callback URL Copy Widget (`UX & UI`)
Add configurable no_installment and max_installment (1–12 months) selectors in Company Settings for Turkish Bonus/World/Axess/Maximum cards, plus a read-only copyable Callback URL box admins must paste into PayTR's Merchant Panel.

### 2. Enforce Accurate Client IP Resolution & Idempotent merchant_oid Handling (`Architecture & API`)
PayTR strictly validates user_ip and rejects non-alphanumeric merchant_oid strings; ensure reverse-proxy X-Forwarded-For sanitization, alphanumeric-only merchant_oid generation, and idempotent 'OK' responses when PayTR retries callbacks.

### 3. Restrict PayTR Callback Endpoint & Add PayTR Return/Refund API (`Security & Compliance`)
Log and alert on HMAC hash mismatches, enforce TLS 1.2+, and wire PayTR's /odeme/iade refund API so Turkish admins can execute partial/full TRY refunds directly from Dash SaaS bookings and invoices.

### 4. Support PayTR Link API & Card Storage (CAPI) for Recurring SaaS Plans (`Workflow & Automation`)
Integrate PayTR's stored-card tokenization (utoken/ctoken) so Turkish companies on Dash SaaS can auto-renew monthly TRY plans and recurring retainers seamlessly.

### 5. Connect PayTR TRY Collections with Turkish e-Fatura & KDV Tax Reporting (`Master HRMS Integration`)
In Master HRMS for Turkish employers, export PayTR installment commission differentials and verified payment references into Turkish KDV (VAT) ledgers and GIB e-Fatura / e-Arşiv reconciliation feeds.
