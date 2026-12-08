# Paypay — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/paypay-payment-gateway/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | PayPay – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage PayPay integration in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/paypay-payment-gateway/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Paypay |
| **Documented Sections** | 22 |
| **Documentation Word Count** | 712 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Super Admin, LMS |
| **Detected UI Actions** | Generate |

---

## 2. End-to-End Functional Flow Explanation

Administrators register at the PayPay Developer Portal (developer.paypay.ne.jp) to retrieve their API Key, Secret Key, and Merchant ID, then save PayPay Mode, API Key, Secret Key, and Merchant ID under Super Admin Settings -> PayPay Settings or Company Login -> Settings -> System Settings -> PayPay Settings. At checkout for a plan, booking, spa gift card, or LMS course, Dash SaaS signs an Open Payment API request creating a dynamic PayPay QR / Web Cashier code in JPY. The customer scans the QR code or jumps straight into the PayPay mobile app to authorize from their balance; PayPay confirms payment in real time and Dash SaaS updates order status automatically.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate PayPay and Save Mode, API Key, Secret, and Merchant ID"] --> B["Sign OPA HMAC-SHA256 Request to POST /v2/codes"]
  B --> C["Display Dynamic PayPay QR or Deep-Link to PayPay App"]
  C --> D["User Taps Pay from JPY Balance Inside PayPay App"]
  D --> E["Poll PayPay Payment Status API or Receive Webhook"]
  E --> F{"PayPay Payment Status COMPLETED?"}
  F -->|"COMPLETED"| G["Auto-Update Ledger and Unlock Plan, LMS, or Booking"]
  F -->|"EXPIRED or FAILED"| H["Expire QR Code and Prompt Fresh Payment"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| PayPay OPA Credential Setup | Admin selects Sandbox/Live mode and enters API Key, Secret Key, and Merchant ID in PayPay Settings | Stores credentials targeting `stg-api.sandbox.paypay.ne.jp` or `api.paypay.ne.jp` with `X-ASSUME-MERCHANT` header binding | Displays saved confirmation and enables PayPay checkout across JPY-configured modules |
| Dynamic QR / Web Cashier Creation | Customer clicks Pay via PayPay on a Plan, Booking, Beauty Spa Gift Card, or LMS invoice | Computes PayPay `hmac OPA-Auth` HMAC-SHA256 signature and calls `POST /v2/codes` with unique `merchantPaymentId` and integer JPY amount | Returns PayPay cashier URL / dynamic QR code so customer can authorize in PayPay app |
| Real-Time Wallet Confirmation | Customer approves payment inside PayPay mobile app | Receives PayPay webhook or polls `GET /v2/codes/payments/{merchantPaymentId}` confirming `status === 'COMPLETED'` | Records PayPay `paymentId`, updates Dash SaaS status to Paid automatically, and activates booking or plan |
| QR Expiry or Non-JPY Currency Rejection | Dynamic QR expiry timer elapses unpaid or workspace attempts checkout in non-JPY currency | Receives `EXPIRED` status or currency validation error without fulfilling order | Displays expired/unsupported notice allowing customer to regenerate a fresh PayPay QR code |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

- Supported Countries: Japan
- Supported Currencies: Japanese Yen (JPY)

### Benefits of PayPay Payment Gateway


#### Safe & Encrypted Transactions

PayPay processes every payment through a secure and encrypted environment, ensuring customer data remains protected, and the risk of fraudulent activity is kept to a minimum at all times.

#### Instant Payment Processing

Transactions through PayPay are completed in real time, allowing businesses to confirm and fulfill orders without any unnecessary delays, resulting in a faster and more efficient payment cycle.

#### Automatic Status Updates

PayPay automatically reflects payment statuses within the platform, removing the need for manual reconciliation and keeping financial records accurate and always up to date.

#### Quick Digital Wallet Payments

As one of Japan’s most widely used digital wallets, PayPay allows customers to pay directly from their balance in just a few taps, offering a fast and completely hassle-free checkout experience.

#### Smooth & Reliable User Experience

PayPay’s streamlined payment flow minimizes disruptions during checkout, creating a consistent and satisfying experience for customers that encourages repeat transactions and builds long-term trust.

### How to Access PayPay Add-On?

1. Visit WorkDo Website Go to https://www.workdo.io/ to access the WorkDo Dash platform.
2. Navigate to Dash SaaS Add-Ons Explore the “Dash SaaS Add-Ons” section to view all available integrations.
3. Discover PayPay Add-On Browse the Add-Ons list and locate “PayPay Payment Gateway.”
4. Activate the Add-On Click the “Activate” button next to the PayPay Add-On to enable it for your WorkDo Dash account.

Once activated, PayPay becomes available across supported modules based on permissions and settings.

### How Does PayPay Work?

PayPay seamlessly integrates into the Dash SaaS ecosystem, providing businesses with a secure and efficient digital wallet payment solution. Designed for ease of use, PayPay allows users to make quick transactions using their stored balance, eliminating the need for traditional banking methods. Whether processing payments for services, subscriptions, or one-time purchases, PayPay ensures a smooth and reliable payment experience. With instant payment processing and automatic status updates, businesses can efficiently manage transactions while offering customers a hassle-free checkout experience.

### Super Admin Settings

(Plan Purchase by the Company)

The Super Admin Settings are accessible only to the highest-level administrator. These settings allow the Super Admin to manage company-level subscriptions and payment configurations.

#### Key Capabilities:

- Purchase or upgrade company subscription plans
- Configure PayPay API credentials for plan payments
- Enable or disable PayPay as a payment gateway

#### Configuration Path:

Super Admin Login → Settings → PayPay Settings

### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

Company Settings allow organizations to configure PayPay for receiving payments from customers across multiple modules.

#### Supported Modules Include:

- Plans
- Bookings
- Beauty Spa Management
- LMS Course Purchases
- Laundry Management
- Events Management
- Parking Management
- Hotel & Room Management
- More+

#### Configuration Path:

Company Login → Settings → System Settings → PayPay Settings

#### Company-Level Capabilities:

- Configure PayPay API credentials
- Enable PayPay for selected modules
- Accept online payments from customers
- Manage Bookings, Beauty Spa, and service
- Handle tax, coupon, and discount calculations

### How to Generate PayPay API Keys?

To integrate PayPay seamlessly into your (Product Name), follow the steps below:

#### 1. Generate API Key:

- Log in to your PayPay account or create one if you don’t have an account yet.
- Obtain comprehensive information about PayPay.
- Follow this link and register for an account: https://developer.paypay.ne.jp. After logging in, you can view all your credentials directly in the dashboard.

#### 2. Configure PayPay Gateway in (Product Name):

- Log in to your (Product Name) account with administrator credentials.
- Navigate to the settings page.

#### 3. Set Up PayPay Gateway:

- Scroll down the page until you find the PayPay Gateway option.
- Click on the PayPay Gateway to access its configuration settings.

#### 4. Enter Required Details:

In the settings, provide the following essential details:

- PayPay Mode
- Api Key
- Secret Key
- Merchant ID

- **UI Screenshot:** `paypay-dash1.webp` — PayPay ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/paypay-dash/paypay-dash1.webp))

- **UI Screenshot:** `paypay-dash2.webp` — PayPay ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/paypay-dash/paypay-dash2.webp))

#### 5. Save Your Settings:

- After entering the necessary details, save the settings to activate the PayPay Payment Gateway within your (Product Name) platform.

This detailed documentation overviews PayPay Payment Integration, its benefits, and the integration process. By integrating PayPay, businesses and organizations can offer their customers a secure and flexible payment experience while streamlining their payment processes.

> [!NOTE]
> Note: The PayPay Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the PayPay Add-On into your WorkDo Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** With 5 product showcase screenshots and 2 guide visuals, PayPay presents one of the most complete credential screens in Batch 8—capturing all four core OPA parameters (`PayPay Mode`, `Api Key`, `Secret Key`, `Merchant ID`) across Super Admin and Company (`System Settings`) panels. Because Japanese desktop shoppers frequently scan the PayPay QR using a separate smartphone without returning to the original browser tab, the checkout UX depends heavily on live frontend polling coupled with server-side status verification.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 4. Enter Required Details: | `paypay-dash1.webp` | PayPay | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/paypay-dash/paypay-dash1.webp) |
| 2 | 4. Enter Required Details: | `paypay-dash2.webp` | PayPay | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/paypay-dash/paypay-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 17 February 2025 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v7.4** (April 21st 2026) [Updated]: Add-on : Paypay Updated
- **v5.9** (February 19th 2025) [Added]: Add-on : Paypay Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Add Cross-Device QR Polling Fallback & Idempotent merchantPaymentId Tracking

Desktop users scanning a PayPay QR on their phone often never trigger the desktop browser's `redirectUrl`. Implement a 3-second frontend status poller backed by `GET /v2/codes/payments/{merchantPaymentId}` plus PayPay webhook verification so desktop checkout screens update instantly upon mobile approval.

### 6.2 [Security & Compliance] Enforce Strict OPA HMAC-SHA256 Signing, JPY Integer Validation & QR Expiry Guard

Strictly enforce `currency === 'JPY'` integer amounts (zero decimals), set explicit QR `expiryDate` timestamps matching booking hold windows, and validate PayPay OPA HMAC-SHA256 epoch/nonce headers against clock skew.

### 6.3 [Architecture & API] Support PayPay PreAuth & Continuous Payments (userAuthorizationId) + Refund API

Integrate PayPay Continuous Payments (`/v1/subscription/payments`) for automated monthly Japanese SaaS plan renewals, Auth/Capture (`/v2/payments/preauthorize`) for hotel/spa booking holds, and `POST /v2/refunds` for instant JPY wallet refunds.

### 6.4 [UX & UI] Render Native Mobile App Deep-Link (WEB_LINK) vs Desktop QR Mode Automatically

Pass `redirectType: 'WEB_LINK'` with mobile deep-link detection so smartphone shoppers launch the PayPay app in one tap while desktop shoppers see an inline scannable QR code with live countdown.

### 6.5 [Master HRMS Integration] Japanese Enterprise HRIS Billing, Employee QR Welfare & Qualified Invoice (JCT) Sync

Connect PayPay into Master HRMS for Japanese organizations to collect JPY HRIS subscriptions and employee cafeteria/event QR payments while stamping Japan Qualified Invoice System (Tekikaku Seikyusho / 10% JCT) registration numbers onto receipts.
