# senangPay — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/senangpay-payment-gateway-integration/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | SenangPay – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage SenangPay payment integration in Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/senangpay-payment-gateway-integration/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=SenangPay |
| **Documented Sections** | 21 |
| **Documentation Word Count** | 685 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Super Admin, LMS |
| **Detected UI Actions** | Generate |

---

## 2. End-to-End Functional Flow Explanation

Administrators purchase and activate the senangPay Add-On (introduced v4.1, updated v7.4 and v8.2), sign in at senangpay.my (and reference developer.senangpay.my) to obtain their Merchant ID and Secret Key, and enter both under Settings -> senangPay Settings in Super Admin or Company scope. When a tenant buys a plan or a customer checks out a booking, LMS course, event, laundry order, or Beauty Spa Gift Card in MYR, Dash SaaS hashes the order detail, amount, and order_id with the Secret Key, redirects the buyer to senangPay's hosted checkout (cards, FPX, e-wallets), verifies the returned callback hash and status_id, and confirms the Dash SaaS order automatically.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate senangPay Add-On"] --> B["Enter Merchant ID & Secret Key in Super Admin or Company Settings"]
  B --> C["User Initiates MYR Plan, Booking, LMS, Event, or Spa Gift Card"]
  C --> D["Dash SaaS Computes HMAC-SHA256 / MD5 Hash & Redirects to senangPay"]
  D --> E["Customer Pays via Malaysian FPX, E-Wallet, or Credit/Debit Card"]
  E --> F{"Verify senangPay Return/Callback Hash & status_id == 1?"}
  F -->|"Valid & Paid"| G["Update MYR Payment Ledger & Confirm Plan, Booking, or Gift Card"]
  F -->|"Invalid Hash or Failed"| H["Reject Order Activation & Show Payment Error"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| senangPay Credential Configuration | Admin enters Merchant ID and Secret Key in Settings -> senangPay Settings and clicks Save | Stores merchant_id and secretkey scoped to Super Admin or Company tenant and activates senangPay | Displays saved confirmation and reveals senangPay on MYR checkout screens |
| Hashed Payment Redirect | Customer chooses senangPay on a Plan, Booking, LMS course, Event, or Beauty Spa Gift Card | Computes request hash from secretkey + detail + amount + order_id and redirects customer to senangPay payment URL | Opens senangPay hosted checkout offering Malaysian FPX banks, Touch 'n Go/Boost/GrabPay e-wallets, and cards |
| Callback & Hash Verification | senangPay posts or redirects status_id, order_id, transaction_id, msg, and hash back to Dash SaaS | Recomputes verification hash with Secret Key, checks constant-time match, and confirms status_id === '1' | Responds 'OK' to callback, marks order Paid, unlocks subscription/booking/Gift Card, and logs transaction_id |
| Hash Mismatch or Payment Failure | FPX/e-wallet payment fails (status_id === '0') or returned hash fails verification | Rejects entitlement activation and logs msg error description | Displays payment unsuccessful message and returns buyer to checkout |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

- Supported Countries: Malaysia
- Supported Currencies: MYR (Malaysian Ringgit)

### Benefits of senangPay Payment Gateway


#### Localized Payment Experience

senangPay is purpose-built for the Malaysian market, enabling businesses to process transactions smoothly in Malaysian Ringgit and deliver a payment experience that feels familiar and convenient to local customers.

#### Reliable Security Standards

senangPay incorporates SSL encryption and intelligent fraud detection mechanisms to protect every transaction, giving both merchants and customers a trustworthy and secure payment environment they can rely on.

#### Quick & Straightforward Setup

With a simple integration process and minimal technical requirements, senangPay allows businesses to get up and running quickly, reducing setup time and enabling them to start accepting payments without unnecessary complexity.

#### Comprehensive Payment Method Coverage

senangPay supports a wide variety of payment options, including credit and debit cards, online banking, and e-wallets, ensuring customers always have a convenient and preferred way to complete their purchases.

### How to Access senangPay Add-On?

Ready to enhance your online payment capabilities with senangPay? Follow these simple steps to get started:

- Visit WorkDo Website: Head over to https://workdo.io/ and explore the extensive range of Dash SaaS Add-Ons.
- Discover senangPay: Navigate to the “Dash SaaS Add-Ons” section and locate the “senangPay Add-On”.
- Activate the Add-On: Click on the “Activate” button next to the senangPay Add-On to enable it for your WorkDo Dash account.

### How does senangPay work?

SenangPay is a Malaysian online payment gateway that facilitates secure and seamless transactions for businesses and individuals. It allows merchants to accept payments through various methods such as credit and debit cards, internet banking, and e-wallets. Users integrate SenangPay with their websites or online stores using provided plugins and APIs. Once integrated, customers can make payments directly on the merchant’s platform, with SenangPay handling the transaction processing, security, and compliance. The service also offers features like recurring billing, transaction reports, and fraud detection, ensuring a smooth and safe payment experience for both merchants and customers.

### Super Admin Settings

(Plan Purchase by the Company)

The Super Admin Settings are accessible only to the highest-level administrator. These settings allow the Super Admin to manage company-level subscriptions and payment configurations.

#### Key Capabilities:

- Purchase or upgrade company subscription plans
- Configure senangPay API keys for plan payments
- Enable or disable senangPay as a payment gateway

#### Configuration Path:

Super Admin Login → Settings → senangPay Settings

### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

Company Settings allow organizations to configure senangPay for receiving payments from customers across multiple modules.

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

Company Login → Settings → senangPay Settings

#### Company-Level Capabilities:

- Configure senangPay API credentials
- Enable senangPay for selected modules
- Accept online payments from customers
- Manage Bookings, Beauty Spa, and service
- Handle tax, coupon, and discount calculations

### How to Generate SenangPay API Keys?

To integrate senangPay into your (Product Name), follow the steps below:

#### 1. Generate API Key:

- Log in to your senangPay account or create one if you don’t have an account yet.
- Access the senangPay admin portal by clicking this link: https://senangpay.my/
- Obtain comprehensive information about senangPay.
- Proceed to generate your API key by visiting the senangPay API documentation: https://developer.senangpay.my/

#### 2. Configure senangPay Gateway in (Product Name):

- Log in to your (Product Name) account with administrator credentials.
- Navigate to the settings page.

#### 3. Set Up senangPay Gateway:

- Scroll down the page until you find the senangPay Gateway option.
- Click on the senangPay Gateway to access its configuration settings.

#### 4. Enter Required Details:

In the senangPay settings, provide the following essential details:

- Merchant ID
- Secret Key

- **UI Screenshot:** `senangpay-dash1.webp` — senangpay ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/senangpay-dash/senangpay-dash1.webp))

- **UI Screenshot:** `senangpay-dash2.webp` — senangpay ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/senangpay-dash/senangpay-dash2.webp))

#### 5. Save Your Settings:

- After entering the necessary details, save the settings to activate the senangPay Payment Gateway within your (Product Name) platform.

This process will enable you to seamlessly integrate senangPay as a payment gateway, allowing your users to make secure and efficient online payments in various cryptocurrencies.

> [!NOTE]
> Note: The senangPay Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the senangPay Add-On into your WorkDo Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** Illustrated across 5 product screenshots and 2 documentation images, senangPay Settings exposes only Merchant ID and Secret Key fields—notably omitting a Sandbox vs. Production toggle (`sandbox.senangpay.my` vs `app.senangpay.my`) and a Hash Type selector (senangPay supports both legacy MD5 and modern HMAC-SHA256). The closing doc paragraph also suffers from the 'payments in various cryptocurrencies' boilerplate leak.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 4. Enter Required Details: | `senangpay-dash1.webp` | senangpay | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/senangpay-dash/senangpay-dash1.webp) |
| 2 | 4. Enter Required Details: | `senangpay-dash2.webp` | senangpay | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/senangpay-dash/senangpay-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 10 May 2024 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v7.4** (April 21st 2026) [Updated]: Add-on : Senang Pay Updated
- **v4.1** (May 17th 2024) [Added]: Add-on : senangPay Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Enforce HMAC-SHA256 Hash Signing & Add Sandbox Environment Toggle

Add an explicit Sandbox (`sandbox.senangpay.my`) vs. Production (`app.senangpay.my`) mode selector and default to HMAC-SHA256 (deprecating MD5) for both outbound request signing and inbound return/callback URL verification.

### 6.2 [Architecture & API] Implement Dedicated Server-to-Server Callback Endpoint Returning Plain-Text OK

senangPay requires the server-to-server Callback URL to return plain-text 'OK' after idempotently updating order state (separate from browser Return URL); add a read-only copyable Callback URL widget in Settings and query senangPay's Transaction Query API for recovery.

### 6.3 [Workflow & Automation] Integrate senangPay Recurring API for Automated MYR SaaS Plan Subscriptions

The gateway overview highlights recurring billing support; wire senangPay's Recurring API (`recurring/payment`) so Malaysian SaaS tenants can automate monthly/annual MYR plan renewals seamlessly.

### 6.4 [UX & UI] Validate Mandatory Malaysian Phone Format, Display E-Wallet Logos & Fix Copy

Pre-validate buyer name/email/phone required by senangPay, display DuitNow/FPX/Touch 'n Go/GrabPay/Boost badges at checkout, and remove the erroneous 'cryptocurrencies' line from setup documentation.

### 6.5 [Master HRMS Integration] Align MYR senangPay Settlements with Malaysian LHDN MyInvois & Payroll Cashflow

In Master HRMS for Malaysian businesses, match senangPay transaction_id payouts with LHDN MyInvois e-Invoice payment settlement proofs and reconcile MYR gateway fees into automated P&L expense accounts.
