# Midtrans — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/midtrans-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** Midtrans – Dash SaaS Add-On
- **Headline (H1):** Midtrans Payment Gateway Integration for Indonesia
- **Category:** Payment Gateways | **Price:** $19 | **Sales:** 17 | **Rating:** 5/5 (2 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=Midtrans
- **Add-On Documentation Link:** https://workdo.io/documents/midtrans-integration-in-dash-saas/

### Product Summary
Supported Countries : Indonesia

Supported Currencies : Indonesian Rupiah (IDR)

In today's fast-paced digital world, the ability to securely and efficiently process payments is paramount, and Midtrans has emerged as a trusted partner in this endeavor. With its user-friendly interface, robust security features, and seamless integration options, Midtrans has become a go-to choice for businesses of all sizes, from startups to established enterprises.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 API Key Settings Page For Midtrans Integration

The API Key Settings Page allows you to securely connect your platform with the Midtrans payment gateway. By entering your merchant credentials, your system can communicate directly with Razorpay to process payments, verify transactions, and manage payment operations in a safe and reliable way. This single integration setup is used across the platform to ensure secure, consistent, and seamless payment handling.

**Section Visuals:** `midtrans-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/midtrans-dash/midtrans-dash2.webp))

### 2.2 Seamless Plan Payments

This payment method is used on the Superadmin side for plan purchases. It allows customers to make a one-time payment to buy a platform plan. All transactions are securely processed through Midtrans and are tracked in real time.

**Section Visuals:** `midtrans-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/midtrans-dash/midtrans-dash3.webp))

### 2.3 Payment Management

This payment method is used on the Company side to collect payments for business services and customer transactions such as bookings, appointments, beauty spa services, course purchases (LMS), hotel and room reservations, and other similar services. Companies can securely accept one-time payments from their customers through Midtrans using multiple payment modes including cards, UPI, wallets, and net banking. All transactions are tracked in real time.

- Bookings
- Beauty Spa Management
- LMS
- Parking Management
- Laundry Management
- Events Management
- Hotel & Room Management
- More +

**Section Visuals:** `midtrans-dash4.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/midtrans-dash/midtrans-dash4.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
With 5 product screenshots and 2 documentation images, the Midtrans configuration panel includes Environment (Sandbox/Live) and Midtrans Secret Key inputs. Notably, Feature 1's description contains a copy-paste error referencing 'Razorpay' instead of 'Midtrans', and the form omits the Midtrans Client Key (needed for inline Snap.js popups) as well as explicit webhook Notification URL documentation.

### Complete Product Image & Screenshot Inventory (5 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `midtrans-dash-banner.webp` | Midtrans | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/midtrans-dash/midtrans-dash-banner.webp) |
| 2 | `feature` | `midtrans-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/midtrans-dash/midtrans-dash1.webp) |
| 3 | `feature` | `midtrans-dash2.webp` | API Key Settings Page For Midtrans Integration | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/midtrans-dash/midtrans-dash2.webp) |
| 4 | `feature` | `midtrans-dash3.webp` | Seamless Plan Payments | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/midtrans-dash/midtrans-dash3.webp) |
| 5 | `feature` | `midtrans-dash4.webp` | Payment Management | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/midtrans-dash/midtrans-dash4.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| Midtrans Environment Setup | Admin selects Sandbox or Live environment, enters Midtrans Secret Key, and clicks Save | Routes requests to app.sandbox.midtrans.com or app.midtrans.com and stores Basic-Auth Server Key | Displays saved confirmation and surfaces Midtrans across active IDR checkout modules |
| Snap Token / Redirect Generation | Customer clicks Pay with Midtrans on a Plan, Retainer, Booking, LMS course, or Beauty Spa Gift Card | Formats integer IDR gross_amount (zero-decimal) and posts transaction_details to Midtrans Snap API | Opens Midtrans Snap payment interface displaying GoPay, QRIS, BCA/BNI/BRI/Mandiri Virtual Accounts, and cards |
| Payment Settlement Confirmation | Customer completes QRIS/GoPay scan or Virtual Account transfer and Midtrans emits settlement notification | Verifies transaction_status ('settlement' or 'capture' with fraud_status === 'accept') against order_id | Marks order/retainer Paid, unlocks plan or confirms booking/Gift Card, and generates receipt |
| Pending Virtual Account / Challenge Review | Customer chooses Bank Virtual Account/Alfamart (pending) or Midtrans FDS flags card as challenge | Retains Pending status without premature entitlement activation until settlement webhook arrives | Shows VA number/payment instructions or review notice with automatic status refresh once settled |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (4 extracted of 2)
- **Dac style4** (2024-01-06) : the Team deserve 5 Star for following reason; 1- Customer Support2- Feature Availability3- Design Quality 4- Documentation Quality
- **Dac style4** (2024-01-06) : the Team deserve 5 Star for following reason; 1- Customer Support2- Feature Availability3- Design Quality 4- Documentation Quality
- **Bonani Phaweni** (2023-12-13) : _Rating only_
- **Bonani Phaweni** (2023-12-13) : _Rating only_


---

## 6. Related Add-Ons Featured on Page

- **senangPay** (`senangpay-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/senangpay-dash-saas-add-on/)
- **Security Guard Management** (`security-guard-management-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/security-guard-management-dash-saas-add-on/)
- **Quotation** (`quotation-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/quotation-dash-saas-add-on/)
- **Dropbox** (`dropbox-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/dropbox-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Verify SHA-512 signature_key on Midtrans HTTP Notification Webhooks (`Security & Compliance`)
Implement a dedicated Midtrans HTTP notification webhook verifying `SHA512(order_id + status_code + gross_amount + ServerKey)` and explicitly evaluating both `transaction_status` and `fraud_status` ('accept' vs 'challenge') before granting entitlements.

### 2. Add Midtrans Client Key for Inline Snap.js Modal & Fix Razorpay Copy Typo (`UX & UI`)
Add a Midtrans Client Key field so Dash SaaS can launch Midtrans Snap.js in-page (avoiding mobile redirect drop-offs for GoPay/QRIS deep links) and correct the erroneous 'Razorpay' reference in Feature 1.

### 3. Support Asynchronous Pending States for Indonesian Virtual Accounts & Indomaret/Alfamart (`Workflow & Automation`)
Persist generated BCA/Mandiri/BRI/BNI VA numbers and Alfamart/Indomaret payment codes inside the customer's Dash SaaS invoice detail view with countdown timers and automatic webhook-driven activation upon payment.

### 4. Enforce Zero-Decimal IDR Formatting & Expose Midtrans Core/Refunds API (`Architecture & API`)
Guarantee integer IDR rounding (Midtrans rejects fractional decimals in IDR), enforce unique order_id retries on abandoned Snap sessions, and integrate Midtrans Direct Refund API for booking/spa cancellations.

### 5. Connect Midtrans Settlements with Indonesian PPN (VAT) & GoTo Iris Disbursements (`Master HRMS Integration`)
In Master HRMS for Indonesian entities, reconcile Midtrans IDR payouts with Indonesian 11%/12% PPN tax invoices and optionally pair with Midtrans Iris Payouts for domestic employee payroll and reimbursement transfers.
