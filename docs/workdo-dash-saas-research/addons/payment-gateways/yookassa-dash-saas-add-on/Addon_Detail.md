# YooKassa — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/yookassa-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** YooKassa – Dash SaaS Add-On
- **Headline (H1):** YooKassa Payment Gateway Integration for Russian Business
- **Category:** Payment Gateways | **Price:** $19 | **Sales:** 15 | **Rating:** 5/5 (4 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=YooKassa
- **Add-On Documentation Link:** https://workdo.io/documents/payment-gateway-yookassa/

### Product Summary
Supported Countries : Russia

Supported Currencies : Russian Ruble (RUB)

Easily connect your platform to YooKassa for secure invoice handling and subscription payments. This integration supports both Superadmin and Company roles with a single setup, enabling smooth processing of one-time and recurring transactions through a trusted payment gateway.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 API Key Settings Page for YooKassa Integration

The API Key Settings Page allows you to securely connect your platform with the YooKassa payment gateway. By entering your merchant credentials, your system can communicate directly with YooKassa to process payments, verify transactions, and manage payment operations in a safe and reliable way. This single integration setup is used across the platform to ensure secure, consistent, and seamless payment handling.

**Section Visuals:** `yookassa-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/yookassa-dash/yookassa-dash2.webp))

### 2.2 Seamless Plan Payments

This payment method is used on the Superadmin side for plan purchases. It allows customers to make a one-time payment to buy a platform plan. All transactions are securely processed through YooKassa and are tracked in real time.

**Section Visuals:** `yookassa-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/yookassa-dash/yookassa-dash3.webp))

### 2.3 Payment Management

This payment method is used on the Company side to collect payments for business services and customer transactions such as bookings, appointments, beauty spa services, course purchases (LMS), hotel and room reservations, and other similar services. Companies can securely accept one-time payments from their customers through YooKassa using multiple payment modes, including cards, UPI, wallets, and net banking. All transactions are tracked in real time.

- Bookings
- Beauty Spa Management
- LMS
- Parking Management
- Laundry Management
- Events Management
- Hotel & Room Management
- More +

**Section Visuals:** `yookassa-dash4.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/yookassa-dash/yookassa-dash4.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
Backed by 5 product screenshots and 2 documentation images, YooKassa Settings exposes only Shop ID and Secret Key inputs. There is no Sandbox/Test Shop toggle, no 54-FZ fiscal receipt configuration (VAT rate codes / tax system code), and the Benefits copy still cites discontinued/restricted rails ('QIWI, WebMoney') instead of current Russian rails like SBP (Faster Payments System) and MIR cards.

### Complete Product Image & Screenshot Inventory (5 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `yookassa-dash-banner.webp` | YooKassa | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/yookassa-dash/yookassa-dash-banner.webp) |
| 2 | `feature` | `yookassa-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/yookassa-dash/yookassa-dash1.webp) |
| 3 | `feature` | `yookassa-dash2.webp` | API Key Settings Page for YooKassa Integration | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/yookassa-dash/yookassa-dash2.webp) |
| 4 | `feature` | `yookassa-dash3.webp` | Seamless Plan Payments | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/yookassa-dash/yookassa-dash3.webp) |
| 5 | `feature` | `yookassa-dash4.webp` | Payment Management | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/yookassa-dash/yookassa-dash4.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| YooKassa Credential Setup | Admin enters Shop ID and Secret Key in Payment Settings -> YooKassa Gateway and clicks Save | Stores Basic Auth credentials (shopId:secretKey) for Super Admin or Company scope and activates YooKassa | Displays saved confirmation and adds YooKassa to RUB checkout options across enabled modules |
| Payment Creation & Redirect | Customer chooses YooKassa on a Plan, Retainer, Booking, LMS course, or Beauty Spa Gift Card | Sends POST /v3/payments with RUB amount, capture flag, and return_url using Shop ID/Secret Key | Redirects buyer to confirmation_url displaying MIR/bank cards, SberPay, Tinkoff Pay, and local wallet choices |
| Payment Verification & Capture | Customer authorizes SberPay/card payment and returns to Dash SaaS | Queries GET /v3/payments/{payment_id} to verify status === 'succeeded' and paid === true | Marks order/retainer Paid, unlocks tenant plan or confirms booking/Gift Card, and logs YooKassa payment ID |
| Canceled or Waiting for Capture State | User cancels on YooKassa page or payment enters waiting_for_capture / canceled status | Prevents entitlement unlock and logs cancellation_details reason code | Returns buyer to checkout with clear failure/cancellation banner |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (8 extracted of 4)
- **sergiob61** (2024-04-14) : every problem or issue fixed with great customer service !!!
- **sergiob61** (2024-04-14) : every problem or issue fixed with great customer service !!!
- **BuxRecord** (2024-04-01) : Great thanks for this excellent script and support. I am happy to launch my site. Thanks
- **BuxRecord** (2024-04-01) : Great thanks for this excellent script and support. I am happy to launch my site. Thanks
- **Dac style4** (2024-01-06) : the Team deserve 5 Star for following reason; 1- Customer Support2- Feature Availability3- Design Quality 4- Documentation Quality
- **Dac style4** (2024-01-06) : the Team deserve 5 Star for following reason; 1- Customer Support2- Feature Availability3- Design Quality 4- Documentation Quality
- **Bonani Phaweni** (2023-12-13) : _Rating only_
- **Bonani Phaweni** (2023-12-13) : _Rating only_


---

## 6. Related Add-Ons Featured on Page

- **Financial Goal** (`financial-goal-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/financial-goal-dash-saas-add-on/)
- **Telegram** (`telegram-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/telegram-dash-saas-add-on/)
- **MyFatoorah** (`myfatoorah-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/myfatoorah-dash-saas-add-on/)
- **AI Assistant** (`ai-assistant-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/ai-assistant-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Add Mandatory Russian 54-FZ Fiscal Receipt (Online Cash Register) Payload Support (`Security & Compliance`)
Russian law (54-FZ) mandates sending itemized fiscal receipt objects (customer email/phone, line-item description, quantity, amount, vat_code, tax_system_code) with YooKassa payments for online KKT transmission; add 54-FZ tax mapping fields in Company Settings.

### 2. Enforce UUID Idempotence-Key Headers & Verify YooKassa Webhook Source IPs (`Architecture & API`)
YooKassa requires an Idempotence-Key header on POST /v3/payments and POST /v3/refunds and does not sign webhooks with HMAC—instead requiring IP allowlist verification against YooKassa's official CIDR blocks plus server-side GET /v3/payments/{id} confirmation.

### 3. Update Payment Rails for SBP (Faster Payments System) & MIR, Plus Test/Live Shop Toggle (`UX & UI`)
Replace outdated QIWI/WebMoney references with SBP QR, SberPay, T-Pay (Tinkoff), and MIR cards, and add separate Test Shop ID / Live Shop ID slots so admins can test safely without replacing production credentials.

### 4. Enable save_payment_method Auto-Payments for Recurring RUB Subscriptions (`Workflow & Automation`)
Pass save_payment_method=true during initial Super Admin plan purchase and charge stored payment_method_id tokens on renewal cycles with automated YooKassa Refund API support for cancellations.

### 5. Reconcile YooKassa RUB Settlements with 1C Accounting & Russian Payroll Ledgers (`Master HRMS Integration`)
In Master HRMS for Russian entities, export YooKassa settlement registries and 54-FZ fiscal receipt IDs in formats compatible with 1C:Enterprise accounting and Russian RUB treasury reporting.
