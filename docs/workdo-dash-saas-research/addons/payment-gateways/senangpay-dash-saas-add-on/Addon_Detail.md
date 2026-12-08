# senangPay — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/senangpay-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** senangPay – Dash SaaS Add-On
- **Headline (H1):** senangPay Payment Gateway Integration for Malaysia
- **Category:** Payment Gateways | **Price:** $19 | **Sales:** 9 | **Rating:** 5/5 (1 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=SenangPay
- **Add-On Documentation Link:** https://workdo.io/documents/senangpay-payment-gateway-integration/

### Product Summary
Supported Countries: Malaysia

Supported Currencies: MYR (Malaysian Ringgit)

senangPay is a trusted and locally focused payment gateway built specifically for businesses operating in Malaysia. It enables merchants to accept payments through a variety of methods, including credit and debit cards, online banking, and e-wallets, all within a secure and compliant payment environment. With its developer-friendly API, recurring billing support, and seamless platform integration, senangPay gives Malaysian businesses a reliable and efficient way to manage their payment operations and deliver a smooth checkout experience to every customer.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 API Key Settings Page for senangPay Integration

The API Key Settings Page allows you to establish a secure and reliable connection between your platform and the senangPay payment gateway. By entering your credentials here, your system can interact directly with senangPay services to process payments, manage transactions, and maintain consistent financial operations. Superadmin and Company accounts use separate integration setups, but both are built on a unified structure to maintain consistency. The Superadmin and Company accounts use separate integration setups but follow a unified integration structure for consistency, with the Superadmin handling subscription-based plan payments and the Company managing customer-facing transactions and service payments.

**Section Visuals:** `senangpay-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/senangpay-dash/senangpay-dash2.webp))

### 2.2 Seamless Plan Payments

This payment method operates on the Superadmin side, allowing customers to purchase platform plans through a secure and hassle-free one-time payment process. All transactions are processed reliably through senangPay and updated in real time, ensuring complete accuracy and full financial visibility at every stage.

**Section Visuals:** `senangpay-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/senangpay-dash/senangpay-dash3.webp))

### 2.3 Payment Management

This payment method is used on the Company side to collect payments across a range of business services and customer transactions, including bookings, appointments, beauty spa services, course purchases (LMS), hotel and room reservations, and other similar services. Companies can accept payments from their customers through senangPay using cards, online banking, and e-wallets, all processed securely with real-time tracking and transparent transaction management.

- Bookings
- Beauty Spa Management
- LMS Course Purchases
- Laundry Management
- Events Management
- Parking Management
- Hotel & Room Management
- More+

**Section Visuals:** `senangpay-dash4.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/senangpay-dash/senangpay-dash4.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
Illustrated across 5 product screenshots and 2 documentation images, senangPay Settings exposes only Merchant ID and Secret Key fields—notably omitting a Sandbox vs. Production toggle (`sandbox.senangpay.my` vs `app.senangpay.my`) and a Hash Type selector (senangPay supports both legacy MD5 and modern HMAC-SHA256). The closing doc paragraph also suffers from the 'payments in various cryptocurrencies' boilerplate leak.

### Complete Product Image & Screenshot Inventory (5 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `senangpay-dash-banner.webp` | senangPay | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/senangpay-dash/senangpay-dash-banner.webp) |
| 2 | `feature` | `senangpay-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/senangpay-dash/senangpay-dash1.webp) |
| 3 | `feature` | `senangpay-dash2.webp` | API Key Settings Page for senangPay Integration | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/senangpay-dash/senangpay-dash2.webp) |
| 4 | `feature` | `senangpay-dash3.webp` | Seamless Plan Payments | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/senangpay-dash/senangpay-dash3.webp) |
| 5 | `feature` | `senangpay-dash4.webp` | Payment Management | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/senangpay-dash/senangpay-dash4.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| senangPay Credential Configuration | Admin enters Merchant ID and Secret Key in Settings -> senangPay Settings and clicks Save | Stores merchant_id and secretkey scoped to Super Admin or Company tenant and activates senangPay | Displays saved confirmation and reveals senangPay on MYR checkout screens |
| Hashed Payment Redirect | Customer chooses senangPay on a Plan, Booking, LMS course, Event, or Beauty Spa Gift Card | Computes request hash from secretkey + detail + amount + order_id and redirects customer to senangPay payment URL | Opens senangPay hosted checkout offering Malaysian FPX banks, Touch 'n Go/Boost/GrabPay e-wallets, and cards |
| Callback & Hash Verification | senangPay posts or redirects status_id, order_id, transaction_id, msg, and hash back to Dash SaaS | Recomputes verification hash with Secret Key, checks constant-time match, and confirms status_id === '1' | Responds 'OK' to callback, marks order Paid, unlocks subscription/booking/Gift Card, and logs transaction_id |
| Hash Mismatch or Payment Failure | FPX/e-wallet payment fails (status_id === '0') or returned hash fails verification | Rejects entitlement activation and logs msg error description | Displays payment unsuccessful message and returns buyer to checkout |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (2 extracted of 1)
- **Rami Al-Farouq** (2025-10-05) : Worked better than we expected
- **Rami Al-Farouq** (2025-10-05) : Worked better than we expected


---

## 6. Related Add-Ons Featured on Page

- **Business Model** (`business-model-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/business-model-dash-saas-add-on/)
- **vCard** (`vcard-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/vcard-dash-saas-add-on/)
- **GoogleDrive** (`googledrive-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/googledrive-dash-saas-add-on/)
- **Africa's Talking** (`africas-talking-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/africas-talking-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Enforce HMAC-SHA256 Hash Signing & Add Sandbox Environment Toggle (`Security & Compliance`)
Add an explicit Sandbox (`sandbox.senangpay.my`) vs. Production (`app.senangpay.my`) mode selector and default to HMAC-SHA256 (deprecating MD5) for both outbound request signing and inbound return/callback URL verification.

### 2. Implement Dedicated Server-to-Server Callback Endpoint Returning Plain-Text OK (`Architecture & API`)
senangPay requires the server-to-server Callback URL to return plain-text 'OK' after idempotently updating order state (separate from browser Return URL); add a read-only copyable Callback URL widget in Settings and query senangPay's Transaction Query API for recovery.

### 3. Integrate senangPay Recurring API for Automated MYR SaaS Plan Subscriptions (`Workflow & Automation`)
The gateway overview highlights recurring billing support; wire senangPay's Recurring API (`recurring/payment`) so Malaysian SaaS tenants can automate monthly/annual MYR plan renewals seamlessly.

### 4. Validate Mandatory Malaysian Phone Format, Display E-Wallet Logos & Fix Copy (`UX & UI`)
Pre-validate buyer name/email/phone required by senangPay, display DuitNow/FPX/Touch 'n Go/GrabPay/Boost badges at checkout, and remove the erroneous 'cryptocurrencies' line from setup documentation.

### 5. Align MYR senangPay Settlements with Malaysian LHDN MyInvois & Payroll Cashflow (`Master HRMS Integration`)
In Master HRMS for Malaysian businesses, match senangPay transaction_id payouts with LHDN MyInvois e-Invoice payment settlement proofs and reconcile MYR gateway fees into automated P&L expense accounts.
