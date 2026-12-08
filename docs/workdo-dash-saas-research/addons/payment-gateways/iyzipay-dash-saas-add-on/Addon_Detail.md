# iyzipay — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/iyzipay-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** iyzipay – Dash SaaS Add-On
- **Headline (H1):** Iyzipay Payment Gateway Integration with Card Instalments
- **Category:** Payment Gateways | **Price:** $19 | **Sales:** 16 | **Rating:** 5/5 (4 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=Iyzipay
- **Add-On Documentation Link:** https://workdo.io/documents/payment-gateway-iyzipay/

### Product Summary
Supported Countries : Turkey, United States, Eurozone countries, United Kingdom, Russia, Switzerland, Norway

Supported Currencies : TRY, USD, EUR, GBP, RUB, CHF, NOK

The IyziPay Integration lets you securely connect your platform to the IyziPay payment gateway for managing both recurring and one-time payments. Superadmins use it for subscription-based payments, while companies handle invoice-related transactions. The shared API Key Settings Page ensures a simple and consistent setup.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 API Key Settings Page for IyziPay Integration

The API Key Settings Page allows you to securely connect your platform with the Iyzipay payment gateway. By entering your merchant credentials, your system can communicate directly with Iyzipay to process payments, verify transactions, and manage payment operations in a safe and reliable way. This single integration setup is used across the platform to ensure secure, consistent, and seamless payment handling.

**Section Visuals:** `iyzipay-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/iyzipay-dash/iyzipay-dash2.webp))

### 2.2 Seamless Plan Payments

This payment method is used on the Superadmin side for plan purchases. It allows customers to make a one-time payment to buy a platform plan. All transactions are securely processed through Iyzipay and are tracked in real time.

**Section Visuals:** `iyzipay-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/iyzipay-dash/iyzipay-dash3.webp))

### 2.3 Payment Management

This payment method is used on the Company side to collect payments for business services and customer transactions such as bookings, appointments, beauty spa services, course purchases (LMS), hotel and room reservations, and other similar services. Companies can securely accept one-time payments from their customers through Iyzipay using multiple payment modes, including cards, UPI, wallets, and net banking. All transactions are tracked in real time.

- Bookings
- Beauty Spa Management
- LMS
- Parking Management
- Laundry Management
- Events Management
- Hotel & Room Management
- More +

**Section Visuals:** `iyzipay-dash4.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/iyzipay-dash/iyzipay-dash4.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
Backed by 5 product screenshots and 2 documentation images, Iyzipay has some of the clearest documentation in Batch 7—explicitly separating Super Admin Settings, Company Side Plan Subscription flow, and Workspace-wise Company Settings with Mode (Sandbox/Live), Iyzipay API Key, and Iyzipay Secret Key inputs.

### Complete Product Image & Screenshot Inventory (5 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `iyzipay-dash-banner.webp` | iyzipay | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/iyzipay-dash/iyzipay-dash-banner.webp) |
| 2 | `feature` | `iyzipay-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/iyzipay-dash/iyzipay-dash1.webp) |
| 3 | `feature` | `iyzipay-dash2.webp` | API Key Settings Page for IyziPay Integration | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/iyzipay-dash/iyzipay-dash2.webp) |
| 4 | `feature` | `iyzipay-dash3.webp` | Seamless Plan Payments | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/iyzipay-dash/iyzipay-dash3.webp) |
| 5 | `feature` | `iyzipay-dash4.webp` | Payment Management | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/iyzipay-dash/iyzipay-dash4.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| Workspace-Wise Credential Setup | Super Admin or Company Admin sets Mode (Sandbox/Live), API Key, and Secret Key and clicks Save | Stores credentials scoped to global Super Admin or individual Company Workspace and binds sandbox/production iyzico base URL | Displays saved confirmation and activates Iyzipay across selected workspace modules |
| Checkout Form Initialization | Company Admin pays for Plan Subscription or customer checks out a Booking, LMS course, or Beauty Spa Gift Card | Submits buyer, billing/shipping address, basketItems, price, paidPrice, and currency (TRY/USD/EUR/etc.) to iyzico CheckoutFormInitialize | Renders or redirects to iyzico's hosted checkout form displaying card inputs and eligible Turkish installment options |
| Token Verification & Fulfillment | iyzico posts payment token to callbackUrl after 3DS verification | Executes server-side CheckoutFormRetrieve using API Key/Secret Key and confirms paymentStatus === 'SUCCESS' | Activates plan subscription or confirms booking/Gift Card, saves paymentTransactionId for future refunds, and issues receipt |
| Buyer Field Validation or Fraud Decline | Mandatory iyzico fields (e.g., identityNumber, buyer IP, billing city) are missing or iyzico fraud engine rejects card | Receives iyzico errorCode/errorMessage and aborts checkout initialization or capture | Displays failure banner to customer without activating entitlements |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (8 extracted of 4)
- **sergiob61** (2024-04-13) : _Rating only_
- **sergiob61** (2024-04-13) : _Rating only_
- **ijoudnet** (2024-01-13) : _Rating only_
- **ijoudnet** (2024-01-13) : _Rating only_
- **Dac style4** (2024-01-06) : the Team deserve 5 Star for following reason; 1- Customer Support2- Feature Availability3- Design Quality 4- Documentation Quality
- **Dac style4** (2024-01-06) : the Team deserve 5 Star for following reason; 1- Customer Support2- Feature Availability3- Design Quality 4- Documentation Quality
- **Bonani Phaweni** (2023-12-13) : _Rating only_
- **Bonani Phaweni** (2023-12-13) : _Rating only_


---

## 6. Related Add-Ons Featured on Page

- **Consignment Management System** (`consignment-management-system-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/consignment-management-system-dash-saas-add-on/)
- **hair-and-care-studio** (`hair-and-care-studio-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/hair-and-care-studio-dash-saas-add-on/)
- **Bulk SMS** (`bulk-sms-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/bulk-sms-dash-saas-add-on/)
- **Custom Field** (`custom-field-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/custom-field-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Persist paymentTransactionId & Expose Full/Partial iyzico Refund/Cancel UI (`Architecture & API`)
Iyzipay's Refund API requires per-item paymentTransactionId (distinct from paymentId) and distinguishes same-day Cancel vs. post-settlement Refund; store transaction line IDs and provide one-click Cancel/Refund actions in Dash SaaS Billing.

### 2. Verify iyzico IYZWSv2 Signature Headers & Support Webhook Reconciliation (`Security & Compliance`)
Ensure all API requests use iyzico's current IYZWSv2 HMAC-SHA256 authorization scheme (migrating off legacy PKI v1) and verify X-IYZ-SIGNATURE-V3 on iyzico webhook notifications for delayed 3DS callbacks.

### 3. Collect Mandatory Turkish Buyer Fields Cleanly & Display Installment Breakdown (`UX & UI`)
iyzico strictly requires buyer identityNumber (TCKN), GSM number, and billing address; capture these cleanly in Checkout forms instead of sending dummy placeholder values that trigger fraud rejections, and show paidPrice vs. installment interest on receipts.

### 4. Integrate iyzico Subscription API for Automated TRY/EUR Plan Renewals (`Workflow & Automation`)
Connect WorkDo SaaS Plans to iyzico's native Subscription Pricing Plans API so recurring tenant renewals, retries, and upgrade proration run automatically.

### 5. Map Multi-Workspace iyzico Sub-Merchant Payouts to HRMS Cost Centers (`Master HRMS Integration`)
In Master HRMS multi-branch Turkish deployments, leverage iyzico Marketplace Sub-Merchant settlement data to allocate revenue and gateway commissions cleanly across workspace cost centers.
