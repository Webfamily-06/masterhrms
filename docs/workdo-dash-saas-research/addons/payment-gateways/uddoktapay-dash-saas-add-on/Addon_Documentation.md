# UddoktaPay — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/uddoktapay-payement-gateway-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | UddoktaPay – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage UddoktaPay integration in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/uddoktapay-payement-gateway-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=UddoktaPay |
| **Documented Sections** | 21 |
| **Documentation Word Count** | 633 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Super Admin, Webhook, LMS |
| **Detected UI Actions** | Generate |

---

## 2. End-to-End Functional Flow Explanation

Administrators activate the UddoktaPay Add-On, log into their UddoktaPay portal (my.uddoktapay.com) to retrieve their merchant instance URL and API Key, and save UddoktaPay URL and UddoktaPay API Key under Super Admin Settings -> UddoktaPay Settings or Company Login -> Settings -> System Settings -> UddoktaPay Settings. At checkout for a plan, booking, spa gift card, or LMS course, Dash SaaS posts a checkout session to the tenant's UddoktaPay URL authenticated by the API Key and redirects the payer to complete bKash/MFS verification. Upon payment completion, UddoktaPay fires an automated webhook and returns the customer with an invoice ID, allowing Dash SaaS to verify payment and unlock the order.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate UddoktaPay and Save Custom URL and API Key"] --> B["POST Checkout Session to /api/checkout-v2"]
  B --> C["Redirect Customer to bKash or MFS Checkout Page"]
  C --> D["Payer Completes bKash/Nagad Payment and TrxID Match"]
  D --> E["UddoktaPay Fires Webhook and Redirects with invoice_id"]
  E --> F{"Verify Payment via /api/verify-payment?"}
  F -->|"COMPLETED"| G["Confirm Plan, Booking, LMS, or Spa Gift Card"]
  F -->|"PENDING or ERROR"| H["Hold Order Pending Verification and Notify User"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| UddoktaPay Endpoint & Key Save | Admin enters custom UddoktaPay URL and UddoktaPay API Key and saves settings | Stores tenant-specific base URL and API Key and enables UddoktaPay in checkout routing | Displays saved confirmation and adds UddoktaPay payment option to enabled modules |
| Checkout V2 Redirect Creation | Customer clicks Pay via UddoktaPay on a Plan, Booking, Beauty Spa Gift Card, or LMS course | Sends `POST {uddoktapay_url}/api/checkout-v2` with `RT-UDDOKTAPAY-API-KEY` header, metadata, webhook_url, and redirect_url | Receives `payment_url` and redirects payer cleanly to merchant's UddoktaPay bKash/MFS screen |
| Webhook & Verify-Payment Confirmation | Customer finishes bKash/Nagad payment and UddoktaPay sends webhook or redirects with `invoice_id` | Validates `RT-UDDOKTAPAY-API-KEY` header and calls `POST {uddoktapay_url}/api/verify-payment` to confirm `status === 'COMPLETED'` | Records sender number, payment method, and TrxID, transitions order to Paid, and fulfills booking or plan |
| Pending Manual MFS Queue or Unreachable Host | UddoktaPay returns `PENDING` for manual MFS review or merchant's custom UddoktaPay URL fails TLS/DNS | Retains order in Pending state without granting immediate plan or course access | Displays pending-verification message to customer and logs connectivity warning for admin |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Countries: United States, European Union Countries, United Kingdom, Australia, Canada, Bangladesh, India, and more

Supported Currencies: BDT, USD, INR, GBP, EUR, AUD, CAD, and more

### Benefits of UddoktaPay Payment Gateway


#### Flexible Payment Acceptance

UddoktaPay makes it simple for businesses to collect payments through a variety of channels, including mobile banking and online payment methods, ensuring every customer has a convenient way to complete their transaction.

#### Automated Payment Confirmations

With built-in webhook support and real-time transaction updates, UddoktaPay automatically handles payment confirmations, reducing manual intervention and minimizing the chances of errors in financial records.

#### Safe & Secure Transactions

UddoktaPay is built with strong encryption and fraud prevention mechanisms, ensuring that every payment made through the platform is protected and processed in a completely secure environment.

#### Multi-Currency Flexibility

UddoktaPay supports a wide range of currencies, making it an ideal choice for businesses serving international customers and enabling seamless cross-border transactions without added complexity.

### How to Access UddoktaPay Add-On?

1. Visit the WorkDo Dash Website Go to workdo.io to access the WorkDo Dash platform.
2. Navigate to Dash SaaS Add-Ons Explore the “Dash SaaS Add-Ons” section on the website to discover available Add-Ons.
3. Discover UddoktaPay Add-On Browse the list of available Add-Ons and find the “UddoktaPay Payment Gateway.”
4. Activate the Add-On Click the “Activate” button next to the UddoktaPay Add-On to enable it for your WorkDo Dash account.

Once activated, UddoktaPay becomes available across supported modules based on permissions and settings.

### Super Admin Settings

(Plan Purchase by the Company)

The Super Admin Settings are accessible only to the highest-level administrator. These settings allow the Super Admin to manage company-level subscriptions and payment configurations.

#### Key Capabilities:

- Purchase or upgrade company subscription plans
- Configure UddoktaPay API credentials for plan payments
- Enable or disable UddoktaPay as a payment gateway

#### Configuration Path:

Super Admin Login → Settings → UddoktaPay Settings

### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

Company Settings allow organizations to configure UddoktaPay for receiving payments from customers across multiple modules.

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

Company Login → Settings → System Settings → UddoktaPay Settings

#### Company-Level Capabilities:

- Configure UddoktaPay API credentials
- Enable UddoktaPay for selected modules
- Accept online payments from customers
- Manage Bookings, Beauty Spa, and service
- Handle tax, coupon, and discount calculations

### How to Generate UddoktaPay API Keys?

To integrate UddoktaPay seamlessly into your (Product Name), follow the steps below:

#### 1. Generate API Key

- Access the UddoktaPay admin portal by clicking this link: https://my.uddoktapay.com
- Log in to your UddoktaPay account or create one if you don’t have an account yet.
- Obtain comprehensive information about UddoktaPay.

#### 2. Configure UddoktaPay Gateway In (Product Name)

- Log in to your Dash SaaS account with administrator credentials.
- Navigate to the settings page.

#### 3. Access Payment Settings

- Within the settings page, locate and select the “Payment Settings” option.

#### 4. Set Up UddoktaPay Gateway

- Scroll down the page until you find the UddoktaPay Gateway option.
- Click on the UddoktaPay Gateway to access its configuration settings.

#### 5. Enter Required Details

In the UddoktaPay settings, provide the following essential details

- UddoktaPay URL
- UddoktaPay API Key

- **UI Screenshot:** `uddoktapay-dash1.webp` — uddoktapay ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/uddoktapay-dash/uddoktapay-dash1.webp))

- **UI Screenshot:** `uddoktapay-dash2.webp` — uddoktapay ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/uddoktapay-dash/uddoktapay-dash2.webp))

#### 6. Save Your Settings

- After entering the necessary details, save the settings to activate the UddoktaPay Payment Gateway within your Dash SaaS platform.

By following this detailed documentation, you’ll seamlessly integrate UddoktaPay’s powerful payment gateway into your WorkDo Dash SaaS platform. Unlock the benefits of efficient payment processing, automation of financial tasks, and enhanced user experience. Should you encounter any issues or require assistance, feel free to contact our dedicated support team for prompt assistance.

> [!NOTE]
> Note: The information provided in this documentation is intended for guidance purposes. It’s important to ensure that your UddoktaPay account and API keys are used correctly and securely to ensure proper integration and payment processing.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** The 5 product images and 2 documentation visuals show a compact two-input settings card (`UddoktaPay URL` and `UddoktaPay API Key`) housed under Settings -> System Settings -> UddoktaPay Settings on the Company side. Because UddoktaPay is deployed per merchant domain (e.g., `pay.merchant.com`), accepting a custom URL is necessary—but the UI currently lacks a Sandbox toggle (`sandbox.uddoktapay.com`), URL/SSRF validation, and an API connectivity test button.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 5. Enter Required Details | `uddoktapay-dash1.webp` | uddoktapay | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/uddoktapay-dash/uddoktapay-dash1.webp) |
| 2 | 5. Enter Required Details | `uddoktapay-dash2.webp` | uddoktapay | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/uddoktapay-dash/uddoktapay-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 26 December 2024 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v7.4** (April 21st 2026) [Updated]: Add-on : Uddokta Pay Updated
- **v5.8** (January 28th 2025) [Added]: Add-on : UddoktaPay Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Enforce HTTPS SSRF Guards on Custom UddoktaPay URL & Authenticate Webhook Header

Validate that tenant-entered `UddoktaPay URL` resolves only to public HTTPS endpoints (blocking localhost/169.254.169.254 internal metadata SSRF vectors), and strictly verify the inbound `RT-UDDOKTAPAY-API-KEY` header via constant-time comparison before processing webhooks.

### 6.2 [Architecture & API] Support Explicit Checkout V2 Pending vs Completed State & Sandbox Toggle

Add a Sandbox (`sandbox.uddoktapay.com`) vs Live mode toggle and distinguish UddoktaPay `PENDING` (manual MFS verification in queue) from `COMPLETED` so bookings/courses unlock automatically only when verified by `/api/verify-payment`.

### 6.3 [Workflow & Automation] Add Configurable BDT Exchange Rate Snapshot for USD-Priced Dash Workspaces

Many Bangladeshi SaaS businesses price plans in USD while collecting BDT through UddoktaPay bKash/Nagad. Provide an automatic or admin-configured USD-to-BDT conversion rate snapshot persisted on every payment record for accurate reconciliation.

### 6.4 [UX & UI] Add One-Click 'Test UddoktaPay Endpoint' & Display Sender MFS TrxID on Receipts

Add a connection validator button in UddoktaPay Settings that pings `/api/checkout-v2` syntax and store the verified bKash/Nagad `transaction_id` and masked `sender_number` directly on Dash SaaS customer receipts.

### 6.5 [Master HRMS Integration] Bangladeshi SaaS HRIS Plan Billing & bKash/Nagad Employee Training Collections

Integrate UddoktaPay into Master HRMS for Bangladeshi SMEs to automate HRIS subscription collections, employee assessment/training payments via bKash/Nagad, and BDT accounting reconciliation with full TrxID audit trails.
