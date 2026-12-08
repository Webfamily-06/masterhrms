# SSLCommerz — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/sslcommerz-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | SSLCommerz – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage SSLCommerz integration in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/sslcommerz-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=SSLCommerz |
| **Documented Sections** | 24 |
| **Documentation Word Count** | 674 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Super Admin, LMS |
| **Detected UI Actions** | Generate, Create |

---

## 2. End-to-End Functional Flow Explanation

Administrators register a Live or Sandbox merchant account with SSLCommerz to obtain their Store ID and Secret Key (`store_passwd`), then enter Store ID and Secret Key under Super Admin Settings -> SSLCommerz Settings or Company Login -> Settings -> System Settings -> SSLCommerz Settings. At checkout for a plan, booking, spa gift card, or LMS course, Dash SaaS initiates an SSLCommerz session (`gwprocess/v4/api.php`) and redirects the payer to SSLCommerz's hosted multi-channel page to pay via bKash, Nagad, cards, or Bangladeshi internet banking. Following real-time authorization, SSLCommerz posts validation data (`val_id`) to Dash SaaS's IPN and success URLs; Dash SaaS validates the transaction with SSLCommerz's Order Validation API and confirms the order.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate SSLCommerz and Save Store ID and Secret Key"] --> B["Initiate Session via SSLCommerz /gwprocess/v4/api.php"]
  B --> C["Redirect Payer to GatewayPageURL (bKash, Nagad, Cards, Bank)"]
  C --> D["Customer Completes MFS OTP, Card 3DS, or Bank Auth"]
  D --> E["SSLCommerz Posts val_id to IPN and Success URL"]
  E --> F{"Order Validation API Status VALID and Risk Level 0?"}
  F -->|"VALID"| G["Mark Plan, Booking, LMS, or Spa Gift Card Paid"]
  F -->|"FAILED or RISK"| H["Hold Order, Log Fraud Flag, and Notify Admin"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| SSLCommerz Store Configuration | Admin inputs Store ID and Secret Key in SSLCommerz Settings and clicks Save | Persists store credentials under the active Super Admin or Company tenant and activates SSLCommerz gateway | Displays saved confirmation and surfaces SSLCommerz tab across enabled module checkouts |
| Hosted Gateway Session Creation | Customer clicks Pay via SSLCommerz on a Plan, Booking, Beauty Spa Gift Card, or LMS invoice | Sends `store_id`, `store_passwd`, unique `tran_id`, `total_amount`, `currency`, and callback URLs to `/gwprocess/v4/api.php` | Receives `GatewayPageURL` and redirects customer to SSLCommerz multi-channel bank/MFS/card checkout |
| IPN & Order Validation API Check | Customer completes bKash, Nagad, or card payment and SSLCommerz sends `val_id` to `ipn_url`/`success_url` | Calls `/validator/api/validationserverAPI.php` verifying `status === 'VALID'`, matching `tran_id`, exact `amount`/`currency`, and `risk_level === '0'` | Records `bank_tran_id` and `card_type`, updates Dash SaaS status to Paid, and fulfills booking or plan |
| Risk Flag, Cancellation, or Failed Auth | SSLCommerz returns `risk_level === '1'` (suspected fraud), `FAILED`, or `CANCELLED` callback | Blocks automatic plan/booking activation and logs SSLCommerz `error` and `risk_title` for compliance review | Redirects payer back to Dash SaaS with clear decline banner and retry option |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

- Supported Countries: Bangladesh, United States, Europe, and India
- Supported Currencies: BDT, USD, EUR, INR

### Benefits of SSLCommerz Payment Gateway


#### Diverse Payment Methods

SSLCommerz accepts payments through a wide variety of channels, including Visa, MasterCard, AMEX, mobile banking platforms like bKash and Nagad, internet banking, and digital wallets, giving every customer a convenient way to pay.

#### Extensive Bank Network

With support for most major Bangladeshi banks and financial institutions, SSLCommerz ensures broad accessibility and a reliable payment experience for businesses operating in the region.

#### Real-Time Transaction Confirmation

Every payment made through SSLCommerz is instantly confirmed and updated within the platform, enabling businesses to process orders faster and maintain accurate financial records without delay.

#### Robust Security Standards

SSLCommerz protects every transaction with strong encryption and built-in fraud prevention mechanisms, ensuring that customer data and business finances remain fully secure at all times.

#### Effortless Checkout Experience

SSLCommerz offers a clean and intuitive payment interface that reduces friction during checkout, helping businesses achieve higher conversion rates and improved customer satisfaction.

### How to Access SSLCommerz Add-On?

1. Visit the WorkDo Dash Website Go to https://www.workdo.io to access the WorkDo Dash platform.
2. Navigate to Dash SaaS Add-Ons Explore the “Dash SaaS Add-Ons” section to view all available integrations.
3. Discover SSLCommerz Add-On Browse the Add-Ons list and locate “SSLCommerz Payment Gateway.”
4. Activate the Add-On Click on the Activate button to enable SSLCommerz for your WorkDo Dash account.

Once activated, SSLCommerz becomes available across supported modules based on permissions and settings.

### How does SSLCommerz Work?

SSLCommerz serves as a versatile payment gateway by seamlessly integrating with your online platform. Customers are empowered to select their preferred payment method, and SSLCommerz handles the payment transaction with a strong emphasis on security and reliability. The platform features a user-friendly interface and is supported by a responsive customer service team, delivering a dependable and hassle-free payment experience, which makes it a trusted choice for merchants and customers alike.

### Super Admin Settings

(Plan Purchase by the Company)

The Super Admin Settings are accessible only to the highest-level administrator. These settings allow the Super Admin to manage company-level subscriptions and payment configurations.

#### Key Capabilities:

- Purchase or upgrade company subscription plans
- Configure SSLCommerz API credentials for plan payments
- Enable or disable SSLCommerz as a payment gateway

#### Configuration Path:

Super Admin Login → Settings → SSLCommerz Settings

### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

Company Settings allow organizations to configure SSLCommerz for receiving payments from customers across multiple modules.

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

Company Login → Settings → System Settings → SSLCommerz Settings

#### Company-Level Capabilities:

- Configure SSLCommerz API credentials
- Enable SSLCommerz for selected modules
- Accept online payments from customers
- Manage Bookings, Beauty Spa, and service
- Handle tax, coupon, and discount calculations

### How to Generate SSLCommerz API Keys?


#### 1. Generate API Key


##### SSLCommerz payment in Live mode

- Register a Merchant Account (Live Mode)
- Access Your Store Credentials (Store ID & Secret Key)

##### SSLCommerz payment in Sandbox mode

- Create a Sandbox (Test) Account
- Get Store ID and Secret Key

#### 2. Configure SSLCommerz Gateway in (Product Name):

- Log in to your (Product Name) account with administrator credentials.
- Navigate to the settings page.

#### 3. Set Up SSLCommerz Gateway:

- Scroll down the page until you find the SSLCommerz Gateway option.
- Click on the SSLCommerz Gateway to access its configuration settings.

#### 4. Enter Required Details:

In the settings, provide the following essential details:

- Store ID
- Secret Key

- **UI Screenshot:** `sslcommerz-dash1.webp` — sslcommerz ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sslcommerz-dash/sslcommerz-dash1.webp))

- **UI Screenshot:** `sslcommerz-dash2.webp` — sslcommerz ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sslcommerz-dash/sslcommerz-dash2.webp))

#### 5. Save Your Settings:

- After entering the necessary details, save the settings to activate the SSLCommerz Payment Gateway within your platform.
- This detailed documentation overviews SSLCommerz Payment Integration, its benefits, and the integration process. By integrating SSLCommerz, businesses and organizations can offer their customers a secure and flexible payment experience while streamlining their payment processes.

> [!NOTE]
> Note: The SSLCommerz Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the SSLCommerz Add-On into your WorkDo Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** The 5 product screenshots and 2 documentation visuals show a clean two-input configuration form (`Store ID` and `Secret Key`) located under Settings -> System Settings -> SSLCommerz Settings on the Company side, paired with SSLCommerz's familiar tabbed card/mobile-banking/net-banking hosted checkout. A key UI oversight stands out: while Step 1 explicitly documents creating both Live and Sandbox accounts, Step 4 (`Enter Required Details`) omits an explicit `Sandbox / Live Mode` dropdown needed to switch between `sandbox.sslcommerz.com` and `securepay.sslcommerz.com`.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 4. Enter Required Details: | `sslcommerz-dash1.webp` | sslcommerz | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sslcommerz-dash/sslcommerz-dash1.webp) |
| 2 | 4. Enter Required Details: | `sslcommerz-dash2.webp` | sslcommerz | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sslcommerz-dash/sslcommerz-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 15 May 2025 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v7.4** (April 21st 2026) [Updated]: Add-on : SSLCommerz Updated
- **v6.4** (June 11th 2025) [Added]: Add-on : SSLCommerz Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Add Missing Sandbox vs Live Mode Toggle & EMI Option Controls

Step 1 instructs admins to obtain Sandbox and Live Store IDs, yet Step 4 omits a Mode toggle. Add an explicit `Sandbox (sandbox.sslcommerz.com)` vs `Live (securepay.sslcommerz.com)` selector plus optional Bangladeshi bank EMI (`emi_option=1`) controls for high-value LMS courses and annual plans.

### 6.2 [Security & Compliance] Enforce Mandatory Server-Side Validation API, verify_sign & risk_level Guard

Never mark an order Paid solely on browser `success_url` POSTs. Verify SSLCommerz `verify_sign` MD5 checksum on asynchronous `ipn_url`, invoke `validationserverAPI.php` with `val_id`, assert `amount`/`currency`/`tran_id` equality, and quarantine any `risk_level == 1` payment for manual approval.

### 6.3 [Workflow & Automation] Integrate SSLCommerz Refund API (bank_tran_id) & Stuck MFS Status Query

Store `bank_tran_id` on every paid order so Dash SaaS can trigger automated full/partial refunds via SSLCommerz's `merchantTransIDvalidationAPI.php?refund_amount=...` when bookings or spa gift cards are cancelled, and poll stuck bKash/Nagad sessions automatically.

### 6.4 [UX & UI] Surface Local Card/MFS Channel Pre-Selection & BDT Conversion Clarity

Allow passing `multi_card_name` hints (bKash, Nagad, Visa, MasterCard, AMEX) directly from checkout tabs and show clear BDT/USD currency badges along with a 'Test SSLCommerz Store Credentials' button in settings.

### 6.5 [Master HRMS Integration] Regulated Bangladeshi Enterprise HRIS Billing & VAT/Mushak Ledger Compliance

Integrate SSLCommerz into Master HRMS for licensed Bangladeshi enterprises to collect BDT/USD HRIS subscriptions and corporate training fees across all major local banks and MFS wallets while posting audit-ready VAT/Mushak journal entries.
