# Razorpay — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/payment-gateway-razorpay/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Razorpay – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to accept secure online payments through Razorpay in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/payment-gateway-razorpay/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Razorpay |
| **Documented Sections** | 25 |
| **Documentation Word Count** | 666 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Super Admin, Workflow, LMS |
| **Detected UI Actions** | Generate |

---

## 2. End-to-End Functional Flow Explanation

A Super Admin first activates the paid Razorpay add-on from the WorkDo Dash Add-On marketplace, then obtains a Razorpay Key ID (Public Key) and Secret Key from the Razorpay Dashboard. Both Super Admins (Super Admin Login -> Settings -> Razorpay Settings) and tenant Companies (Company Login -> Settings -> Razorpay Settings) toggle Enable Razorpay, enter their respective credentials, and save. During checkout for a subscription plan, LMS course, booking, or Beauty Spa Gift Card, Dash SaaS calculates coupons/totals, launches Razorpay's trusted checkout experience (UPI/cards/net banking/wallets), verifies the resulting transaction via Razorpay APIs, records the payment in Account/order tables, and automatically confirms the plan upgrade or customer service booking with a generated receipt.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate Razorpay Add-On in Dash SaaS"] --> B["Configure Key ID & Secret Key in Super Admin or Company Settings"]
  B --> C["Customer Initiates Plan, Booking, LMS, or Spa Gift Card Checkout"]
  C --> D["Dash SaaS Applies Coupons & Initializes Razorpay Order"]
  D --> E["Customer Pays via UPI, Card, Wallet, or Net Banking in Razorpay Checkout"]
  E --> F{"Razorpay API Payment Verification"}
  F -->|"Verified"| G["Activate Plan or Confirm Booking/LMS/Gift Card & Issue Receipt"]
  F -->|"Failed or Cancelled"| H["Display Checkout Error & Retain Pending Order State"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Gateway Configuration | Admin toggles Enable Razorpay, inputs Razorpay Key ID and Secret Key, and clicks Save | Persists tenant-scoped or global Super Admin Razorpay credentials and marks the gateway active for enabled modules | Settings save confirmation toast appears and Razorpay becomes selectable in plan or customer-facing checkout screens |
| Checkout Initialization | Company purchases a subscription plan or customer checks out a Booking, LMS course, or Beauty Spa Gift Card | Evaluates coupon codes, computes payable total in INR or supported international currency, and prepares Razorpay checkout payload | Razorpay Checkout modal renders with available UPI, card, wallet, and net banking options prefilled with amount and reference |
| Payment Verification & Settlement Sync | Customer authorizes UPI PIN, 3DS OTP, or net banking transfer and Razorpay returns payment callback | Backend queries/verifies payment reference against Razorpay API using configured Secret Key and reconciles order amount | Order transitions to Paid, subscription plan activates or booking/LMS/Gift Card unlocks immediately, and receipt is generated |
| Payment Failure / Abandonment | UPI collect times out, card authentication fails, or user closes Razorpay checkout modal | Captures failure status without activating entitlements and preserves unpaid order record for retry | Error alert notifies the user of unsuccessful transaction and returns them to the module checkout screen |
| Super Admin Plan Audit | Super Admin reviews completed tenant plan purchases in Orders/Transactions | Aggregates Razorpay payment IDs, applied coupons, and plan metadata in real time | Displays updated plan order table with payment method tagged as Razorpay and downloadable receipt details |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### RazorPay


#### Supported Countries

India, United States, Eurozone, United Kingdom, Singapore, United Arab Emirates, Australia, Canada, China, Mexico

#### Supported Currencies

INR, USD, EUR, GBP, SGD, AED, AUD, CAD, CNY, MXN

### Benefits of RazorPay Payment Gateway


#### Seamless Online Payment Collection

Razorpay allows businesses to collect online payments quickly and securely. It provides a smooth, reliable, and trusted payment experience for end users across multiple modules.

#### Full Integration with Billing & Business Modules

Razorpay is seamlessly integrated with multiple WorkDo Dash modules such as Plan, Bookings, Beauty Spa Management, LMS, Parking Management, Laundry Management, Events Management, and Hotel & Room Management, allowing all payments to be processed through a single, centralized system. This ensures consistent, secure, and efficient transaction handling across the platform.

#### Enhanced User Experience

With Razorpay’s trusted checkout interface, users gain confidence while making payments. The fast and responsive payment flow ensures higher success rates and improved user satisfaction.

#### Easy Configuration for Super Admins & Companies

Both Super Admins and Companies can easily configure Razorpay by adding their API keys directly from their respective settings panels without any technical complexity.

#### Automated Financial Workflow

Razorpay streamlines payment tracking, order creation, coupon handling, booking confirmations, and receipt generation, significantly reducing manual work.

### How to Access Razorpay Add-On?

1. Visit the WorkDo Dash WebsiteGo to https://workdo.io/ to access the WorkDo Dash platform.
2. Navigate to Dash SaaS Add-OnsExplore the “Dash SaaS Add-Ons” section to view all available integrations.
3. Discover Razorpay Add-OnBrowse the Add-Ons list and locate “Razorpay Payment Gateway.”
4. Activate the Add-OnClick on the Activate button to enable Razorpay for your WorkDo Dash account.

Once activated, Razorpay becomes available across supported modules based on permissions and settings.

### Super Admin Settings

(Plan Purchase by the Company)

The Super Admin Settings are accessible only to the highest-level administrator. These settings allow the Super Admin to manage company-level subscriptions and payment configurations.

#### Key Capabilities:

- Purchase or upgrade company subscription plans
- Configure Razorpay API keys for plan payments
- Enable or disable Razorpay as a payment gateway

#### Configuration Path:

Super Admin Login → Settings → Razorpay Settings

### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

Company Settings allow organizations to configure Razorpay for receiving payments from customers across multiple modules.

#### Supported Modules Include:

- Plans
- Bookings
- Beauty Spa Management
- LMS
- Laundry Management
- Event Management
- Parking Management
- Hotel & Room Management
- More+

#### Configuration Path:

Company Login → Settings → Razorpay Settings

#### Company-Level Capabilities:

- Configure Razorpay API keys
- Enable Razorpay for selected modules
- Accept online payments from customers
- Manage Bookings, Beauty Spa, and service payments
- Handle tax, coupon, and discount calculations

### How to Generate Razorpay API Keys?

To integrate Razorpay seamlessly into your (Product Name), follow the steps below:

#### 1. Generate API Keys

- Visit the Razorpay Dashboard: https://dashboard.razorpay.com/?screen=sign_in
- Log in or create a Razorpay account.
- Learn more about Razorpay features and API usage.
- Generate your API keys by following the official documentation: https://razorpay.com/docs/api/

You will receive:

- Public Key (Key ID) – Used for client-side integration
- Secret Key – Used for server-side payment verification

### Configure Razorpay Gateway in (Product Name)


#### 2. Login to Admin Panel

Log in to your (Product Name) account using administrator credentials.

#### 3. Access Razorpay Settings

Navigate to the Settings section and select Razorpay Settings.

#### 4. Open Razorpay Gateway Settings

Scroll down to find the Razorpay Payment Gateway option and click to configure it.

#### 5. Enter Required Details

Provide the following details carefully:

- Enable Razorpay – Toggle to activate the gateway
- Public Key – Enter your Razorpay Key ID
- Secret Key – Enter your Razorpay Secret Key

- **UI Screenshot:** `razorpay-dash1.webp` — RazorPay Detailed ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/razorpay-dash/razorpay-dash1.webp))

- **UI Screenshot:** `razorpay-dash2.webp` — RazorPay Detailed ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/razorpay-dash/razorpay-dash2.webp))

#### 6. Save Settings

Click Save to apply the configuration. Razorpay will now be active across enabled modules.

This detailed documentation provides an overview of Razorpay Payment Integration, its benefits, and the integration process. By integrating Razorpay, businesses, and organizations can offer their customers a secure and flexible payment experience while streamlining their payment processes.

> [!NOTE]
> Note : The information provided in this documentation is intended for guidance purposes. It’s important to ensure that your Razorpay account and API keys are used correctly and securely to ensure proper integration and payment processing.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** Backed by 5 product showcase screenshots and 2 documentation images, the UI follows WorkDo Dash's standard tabbed System Settings accordion featuring an Enable Razorpay toggle and plain text/password inputs for Public Key (Key ID) and Secret Key, with separate views for Super Admin and Company Settings. Customer-facing screens embed Razorpay as a selectable radio/card gateway on Plan Checkout and service booking forms before invoking Razorpay's modal checkout widget.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 5. Enter Required Details | `razorpay-dash1.webp` | RazorPay Detailed | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/razorpay-dash/razorpay-dash1.webp) |
| 2 | 5. Enter Required Details | `razorpay-dash2.webp` | RazorPay Detailed | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/razorpay-dash/razorpay-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 25 May 2023 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v5.7** (January 10th 2025) [Updated]: Add-on : Razorpay Updated
- **v1.3** (Jun 30th 2023) [Added]: Payment Gateway Add-on : Razorpay Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Enforce HMAC-SHA256 Signature & Webhook Verification

Add a dedicated Webhook Secret field alongside Key ID/Secret Key and cryptographically verify both razorpay_signature on client callbacks and X-Razorpay-Signature on asynchronous payment.captured/order.paid webhooks to prevent spoofed success callbacks and recover dropped UPI redirects.

### 6.2 [Workflow & Automation] Support Razorpay Subscriptions & UPI AutoPay Mandates

Current Super Admin plan checkout is limited to one-time plan purchases; integrate Razorpay Subscriptions API with UPI AutoPay and e-Mandates so SaaS tenant plans auto-renew without manual monthly intervention.

### 6.3 [Architecture & API] Add Explicit Test/Live Mode Isolation & Connection Health Check

Unlike newer Dash gateways, Razorpay Settings lacks an explicit Sandbox/Live environment toggle and relies on key prefix inference (rzp_test_ vs rzp_live_); add separate Test/Live credential vaults plus a live Ping/Validate Keys action before saving.

### 6.4 [UX & UI] In-App Partial/Full Refund & Settlement Reconciliation Panel

Surface Razorpay Refunds API and Settlements API data inside Dash SaaS Billing so finance admins can issue Beauty Spa, Booking, or LMS refunds and match UTR settlement batches directly without switching to the Razorpay Dashboard.

### 6.5 [Master HRMS Integration] Extend to RazorpayX Payouts for Indian Payroll & Reimbursements

In Master HRMS, pair inbound Razorpay collections with RazorpayX Payouts API to disburse employee salaries, contractor payouts, and approved expense claims via IMPS/NEFT/UPI with automated TDS and bank-ledger reconciliation.
