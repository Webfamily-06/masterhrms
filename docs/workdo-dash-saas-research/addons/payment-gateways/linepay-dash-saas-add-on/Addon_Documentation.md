# LinePay — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/linepay-payment-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | LinePay – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage LinePay integration in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/linepay-payment-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=LinePay |
| **Documented Sections** | 22 |
| **Documentation Word Count** | 664 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Super Admin, Workflow, LMS |
| **Detected UI Actions** | Generate |

---

## 2. End-to-End Functional Flow Explanation

Administrators register through LINE Pay's Sandbox portal (`developers-pay.line.me/sandbox`) or Merchant Center (`pay.line.me`) to obtain their Channel ID and Channel Secret Key, then configure LinePay Mode, Channel ID, and Channel Secret Key under Super Admin Settings -> LinePay Settings or Company Login -> Settings -> System Settings -> LinePay Settings. When a customer selects LINE Pay at checkout for a plan, booking, spa gift card, or LMS course, Dash SaaS signs a payment request with the Channel Secret and sends the user into their LINE wallet to approve the charge. Upon approval and redirect to the confirmation callback, Dash SaaS executes LINE Pay's final confirm API call, marks the order Paid, and provisions the service or plan.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate LINE Pay and Save Mode, Channel ID, and Secret Key"] --> B["Sign HMAC-SHA256 /v3/payments/request Call"]
  B --> C["Open LINE Pay Web or LINE Mobile App Wallet"]
  C --> D["User Approves Payment Inside LINE App"]
  D --> E["Callback Receives transactionId and Calls /confirm API"]
  E --> F{"LINE Pay ReturnCode Equals 0000?"}
  F -->|"0000 Confirmed"| G["Mark Plan, Booking, LMS, or Spa Gift Card Paid"]
  F -->|"Error or Unconfirmed"| H["Keep Order Unpaid and Log LINE Error Code"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| LINE Pay Channel Configuration | Admin selects Sandbox/Live mode and enters Channel ID and Channel Secret Key in LinePay Settings | Stores credentials targeting `sandbox-api-pay.line.me` or `api-pay.line.me` and enables LINE Pay checkout | Displays saved confirmation and reveals LINE Pay payment tab on eligible APAC checkouts |
| Online API v3 Payment Request | Customer clicks Pay with LINE Pay on a Plan, Booking, Beauty Spa Gift Card, or LMS course | Generates UUID nonce and HMAC-SHA256 `X-LINE-Authorization` header using Channel Secret Key, posting order to `/v3/payments/request` | Returns `paymentUrl.web` / `paymentUrl.app` and launches LINE Pay authorization flow |
| Two-Phase Confirm Capture | Customer authorizes payment in LINE app and redirects back to `confirmUrl` with `transactionId` | Server immediately invokes `POST /v3/payments/{transactionId}/confirm` with exact amount and currency, verifying `returnCode === '0000'` | Captures wallet funds, records LINE transactionId, and activates booking, course, or plan upgrade |
| Currency Precision Error or Cancelled Wallet Auth | Decimal amount sent for JPY/TWD (`returnCode 1104/1172`) or customer taps Cancel inside LINE app | Logs LINE Pay numeric returnCode and aborts capture without activating service | Displays clear payment failure toast prompting customer to retry |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Countries: Taiwan, Japan, Thailand, USA

Supported Currencies: TWD, JPY, THB, USD

### Benefits of LinePay Payment Gateway


#### Frictionless Payment Experience

LinePay enables customers to complete purchases directly through their LinePay wallet without any redirects or interruptions, making the checkout process fast and effortless.

#### Widely Recognized & Trusted

As a payment method deeply familiar to users across Japan, Taiwan, and Thailand, LinePay naturally builds customer confidence and encourages higher transaction completion rates.

#### Instant Transaction Notifications

LinePay delivers real-time payment updates, allowing businesses to process orders immediately and eliminate unnecessary delays in their workflow.

#### Strong Security Standards

Every transaction is safeguarded by LinePay’s robust security infrastructure, protecting both businesses and customers from potential fraud and unauthorized activity.

#### Better Business Conversions

A smooth and familiar payment flow reduces drop-offs at checkout, helping businesses turn more visitors into paying customers consistently.

### How to Access LinePay Add-On?

1. Visit WorkDo Website Head over to WorkDo.io and explore the extensive range of Dash SaaS Add-Ons.
2. Discover LinePay Navigate to the “Dash SaaS Add-Ons” section and locate the “LinePay Add-On.”
3. Activate the Add-On Click the “Activate” button next to the LinePay Add-On to enable it for your WorkDo Dash account.

Once activated, LinePay becomes available across supported modules based on permissions and settings.

### How does LinePay work?

LinePay allows businesses to accept digital payments through the popular Line messaging app, offering a convenient and secure method for transactions. Once integrated, customers can pay directly using their LinePay wallet, enhancing ease of use and speed. It supports real-time transaction updates and ensures a smooth checkout experience. The system improves payment efficiency while maintaining strong security standards.

### Super Admin Settings

(Plan Purchase by the Company)

The Super Admin Settings are accessible only to the highest-level administrator. These settings allow the Super Admin to manage company-level subscriptions and payment configurations.

#### Key Capabilities:

- Purchase or upgrade company subscription plans
- Configure LinePay API credentials for plan payments
- Enable or disable LinePay as a payment gateway

#### Configuration Path:

Super Admin Login → Settings → LinePay Settings

### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

Company Settings allow organizations to configure LinePay for receiving payments from customers across multiple modules.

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

Company Login → Settings → System Settings → LinePay Settings

#### Company-Level Capabilities:

- Configure LinePay API credentials
- Enable LinePay for selected modules
- Accept online payments from customers
- Manage Bookings, Beauty Spa, and service
- Handle tax, coupon, and discount calculations

### How to Generate LinePay API Keys?

To integrate LinePay seamlessly into your (Product Name), follow the steps below:

#### 1. Generate API Key

- To obtain your LinePay Login credentials, follow these steps:
- Sandbox and credentials guide: https://developers-pay.line.me/sandbox
- Merchant center login: https://pay.line.me/portal/th/auth/login
- Log in to the appropriate LinePay portal based on the mode (Live or Sandbox).
- After logging in, toggle to the desired environment at the top of the dashboard.
- Navigate to “Linked Key Management”.
- From this section, you will obtain:

#### 2. Configure LinePay Gateway in (Product Name):

- Log in to your (Product Name) account with administrator credentials.
- Navigate to the settings page.

#### 3. Set Up LinePay Gateway:

- Scroll down the page until you find the LinePay Gateway option.
- Click on the LinePay Gateway to access its configuration settings.

#### 4. Enter Required Details:

- In the settings, provide the following essential details:
- Select LinePay Mode
- Channel ID
- Channel Secret Key

- **UI Screenshot:** `line-pay-dash1.webp` — line-pay ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/line-pay-dash/line-pay-dash1.webp))

- **UI Screenshot:** `line-pay-dash2.webp` — line-pay ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/line-pay-dash/line-pay-dash2.webp))

#### 5. Save Your Settings:

- After entering the necessary details, save the settings to activate the LinePay Payment Gateway within your (Product Name) platform.

This detailed documentation overviews LinePay Payment Integration, its benefits, and the integration process. By integrating LinePay, businesses and organizations can offer their customers a secure and flexible payment experience while streamlining their payment processes.

> [!NOTE]
> Note: The LinePay Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the LinePay Add-On into your WorkDo Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** The 5 product showcase screenshots and 2 documentation images show a clean three-field settings form (`Select LinePay Mode`, `Channel ID`, `Channel Secret Key`) placed under Settings -> System Settings -> LinePay Settings on the Company side, alongside wallet checkout views. Because LINE Pay requires a mandatory two-phase `/request` -> `/confirm` lifecycle and strict zero-decimal formatting for JPY/TWD, the minimal settings screen currently hides important diagnostic details such as Sandbox IP whitelisting and regional market availability (noting LINE Pay's Japan sunset migration to PayPay while Taiwan and Thailand remain major markets).

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 4. Enter Required Details: | `line-pay-dash1.webp` | line-pay | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/line-pay-dash/line-pay-dash1.webp) |
| 2 | 4. Enter Required Details: | `line-pay-dash2.webp` | line-pay | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/line-pay-dash/line-pay-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 04 March 2025 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v7.4** (April 21st 2026) [Updated]: Add-on : LinePay Updated
- **v6.1** (March 21st 2025) [Added]: Add-on : LinePay Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Enforce LINE Pay Online API v3 HMAC-SHA256 Signing & Idempotent /confirm Recovery

Ensure full Online API v3 compliance (`X-LINE-ChannelId`, `X-LINE-Authorization-Nonce`, `X-LINE-Authorization`) and add a background `/v3/payments/requests/{transactionId}/check` reconciliation job so users who close the LINE app before returning to `confirmUrl` never leave authorized funds uncaptured.

### 6.2 [Security & Compliance] Enforce Zero-Decimal Currency Validation (TWD/JPY vs THB/USD) & Nonce Replay Guards

LINE Pay rejects fractional decimals on `TWD` and `JPY` while allowing decimals on `THB` and `USD`. Enforce strict currency precision rules before signing and bind each `orderId` to an idempotent state lock to prevent double-confirmation.

### 6.3 [Workflow & Automation] Integrate LINE Pay Refund API & Mobile App Deep-Link Routing

Detect mobile user agents to open `paymentUrl.app` directly inside the native LINE app instead of forcing desktop QR scans, and wire `POST /v3/payments/{transactionId}/refund` into Dash SaaS booking/spa cancellation buttons.

### 6.4 [UX & UI] Surface Regional Market Guidance (Taiwan/Thailand Active vs Japan Migration)

Add inline regional currency hints in LinePay Settings guiding Japanese merchants to pair or transition to the PayPay gateway following LINE Pay Japan's service consolidation, while highlighting Taiwan (`TWD`) and Thailand (`THB`) optimization.

### 6.5 [Master HRMS Integration] APAC Employee Welfare/Event Wallet Checkout & LINE Messaging Receipt Alerts

Pair LINE Pay with Master HRMS in Taiwan and Thailand so employees and external learners pay for corporate events, training modules, or HRIS plans via LINE Wallet and receive instant payment receipts via LINE Messaging API.
