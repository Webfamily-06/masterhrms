# PowerTranz — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/powertranz-payment-gateway-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | PowerTranz – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage PowerTranz payment integration in Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/powertranz-payment-gateway-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=PowerTranz |
| **Documented Sections** | 22 |
| **Documentation Word Count** | 692 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Super Admin, LMS |
| **Detected UI Actions** | Create, View, Edit, Delete |

---

## 2. End-to-End Functional Flow Explanation

Before configuration, merchants apply for a PowerTranz account via powertranz.com and receive Sandbox credentials (followed by Production credentials and an assigned Production URL after certification) from their PowerTranz account manager. Administrators enter Mode, PowerTranz Id, PowerTranz Password, and Production URL (when live) under Super Admin Settings -> PowerTranz Settings or Company Login -> Settings -> PowerTranz Settings. At checkout for a plan, booking, spa gift card, or LMS course, Dash SaaS submits the card/SPI payment request to PowerTranz's Sandbox or Production endpoint, completes 3DS2 cardholder verification if challenged, settles the transaction in real time, and updates the Dash SaaS order status.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Configure PowerTranz Mode, ID, Password, and Production URL"] --> B["Customer Chooses PowerTranz at Caribbean Checkout"]
  B --> C["Send SPI Auth Request with PowerTranz Headers"]
  C --> D["Cardholder Completes 3DS2 Challenge if Required"]
  D --> E["Execute SPI Payment Completion Using SpiToken"]
  E --> F{"IsoResponseCode Equals 00?"}
  F -->|"Approved"| G["Mark Plan, Booking, Spa Gift Card, or LMS Paid"]
  F -->|"Declined"| H["Log ISO Decline Code and Show Error"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Credential & Endpoint Configuration | Admin selects Sandbox or Production mode and saves PowerTranz ID, Password, and Production URL | Stores credentials, validates required Production URL when Production mode is selected, and activates PowerTranz | Displays saved confirmation and surfaces PowerTranz across eligible checkout screens |
| SPI Authentication & 3DS2 Initiation | Customer pays for a Plan, Booking, Beauty Spa Gift Card, or LMS course via PowerTranz | Sends authenticated request with PowerTranz-PowerTranzId/Password headers and ISO-4217 numeric currency code | Presents 3DS2 challenge frame or processes frictionless authorization seamlessly |
| Two-Step SPI Payment Completion | 3DS2 callback returns SpiToken to Dash SaaS after cardholder authentication | Server invokes PowerTranz `/api/spi/payment` endpoint with SpiToken and validates `IsoResponseCode === '00'` | Confirms settlement, stores TransactionIdentifier, and activates booking or SaaS plan |
| Caribbean Acquirer Decline or Timeout | Issuing bank fails 3DS2 challenge or returns non-00 ISO response code (e.g., 05 Do Not Honor) | Logs ISO response and ECI value without fulfilling booking or upgrading subscription | Displays user-friendly decline notification allowing card retry |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Country: Bermuda, Cayman Islands, Bahamas, Barbados, Jamaica, Trinidad and Tobago

Supported Currency: USD, BMD, XCD, JMD, TTD

### Benefits of PowerTranz Payment Gateway


#### Seamless Payment Processing:

PowerTranz provides a platform for businesses to accept a wide range of payment methods, including credit cards, debit cards making it easy for customers to make payments.

#### Multi-Currency Support:

PowerTranz supports various currencies, which is especially valuable for businesses operating in multiple countries, allowing them to transact in local currencies.

#### Local Payment Methods:

PowerTranz offers support for popular local payment methods in dedicated areas, catering to the preferences of customers in the region.

#### Quick and Easy Integration:

PowerTranz offers developer-friendly APIs and tools for easy integration into websites and mobile applications, reducing the technical complexity of payment processing.

### How to Access PowerTranz Add-On?

Ready to enhance your online payment capabilities with PowerTranz? Follow these simple steps to get started:

1. Visit WorkDo Website: Head over to https://workdo.io/ and explore the extensive range of Dash SaaS Add-Ons.
2. Discover PowerTranz:Navigate to the “Dash SaaS Add-Ons” section and locate the “PowerTranz Add-On”.
3. Activate the Add-On: Click the “Activate” button next to the PowerTranz Add-On to enable it for your WorkDo Dash account.

### How does PowerTranz work?

PowerTranz serves as a versatile payment gateway by seamlessly integrating with your online platform. Customers are empowered to select their preferred payment method, and PowerTranz handles the payment transaction with a strong emphasis on security and reliability. The platform features a user-friendly interface and is supported by a responsive customer service team, delivering a dependable and hassle-free payment experience, which makes it a trusted choice for merchants and customers alike.

### Super Admin Settings

(Plan Purchase by the Company)

The Super Admin Settings are accessible only to the highest-level administrator. These settings allow the Super Admin to manage company-level subscriptions and payment configurations.

#### Key Capabilities:

- Purchase or upgrade company subscription plans
- Configure PowerTranz API credentials for plan payments
- Enable or disable PowerTranz as a payment gateway

#### Configuration Path:

Super Admin Login → Settings → PowerTranz Settings

### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

Company Settings allow organizations to configure PowerTranz for receiving payments from customers across multiple modules.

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

Company Login → Settings → PowerTranz Settings

#### Company-Level Capabilities:

- Configure PowerTranz API credentialss
- Enable PowerTranz for selected moduless
- Accept online payments from customerss
- Manage Bookings, Beauty Spa, and services
- Handle tax, coupon, and discount calculationss

### How to Get the PowerTranz Credentials

You need a PowerTranz merchant account before you can configure the gateway in WorkDo Dash SaaS.

#### 1. Get your credentials:

- Visit the official PowerTranz website: https://powertranz.com/
- Log in to your PowerTranz merchant account, or contact PowerTranz to apply for one if you do not have an account yet.
- PowerTranz issues credentials through your account manager or support team. Ask for the following:
- Test (sandbox) credentials are issued first. Production credentials are issued after testing is complete.

#### 2. Configure PowerTranz Gateway in (Product Name):

- Log in to your (Product Name) account with administrator credentials.
- Navigate to the settings page.

#### 3. Access Payment Settings

- Within the settings page, locate and select the “Payment Settings” option.

#### 4. Set Up PowerTranz Gateway:

- Scroll down the page until you find the PowerTranz Gateway option.
- Click on the PowerTranz Gateway to access its configuration settings.

#### 5. Enter Required Details:

In the settings, provide the following essential details:

- Mode (Sandbox, Production)
- PowerTranz Id
- PowerTranz Password
- Production URL(if you are running on Production, otherwise not needed)

- **UI Screenshot:** `powertranz-dash1.webp` — PowerTranz ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/powertranz-dash/powertranz-dash1.webp))

- **UI Screenshot:** `powertranz-dash2.webp` — PowerTranz ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/powertranz-dash/powertranz-dash2.webp))

#### 6. Save Your Settings:

- After entering the necessary details, save the settings to activate the PowerTranz Payment Gateway within your (Product Name) platform.

This detailed documentation provides an overview of PowerTranz Payment Integration, its benefits, and the integration process. By integrating PowerTranz, businesses and organizations can offer their customers a secure and flexible payment experience while streamlining their payment processes.

> [!NOTE]
> Note: The PowerTranz Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the PowerTranz Add-On into your WorkDo Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** The 5 product images and 2 documentation views depict a clear four-field PowerTranz Settings card (Mode dropdown, PowerTranz ID, PowerTranz Password, and conditional Production URL input) across both Super Admin and Company settings panels. Because PowerTranz assigns merchant-specific production URLs, the conditional Production URL field is an essential detail; however, the settings UI currently lacks URL-pattern validation or a test-connection button, and the documentation contains minor pluralization typos ('credentialss', 'moduless').

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 5. Enter Required Details: | `powertranz-dash1.webp` | PowerTranz | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/powertranz-dash/powertranz-dash1.webp) |
| 2 | 5. Enter Required Details: | `powertranz-dash2.webp` | PowerTranz | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/powertranz-dash/powertranz-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 22 July 2024 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v7.5** (May 13th 2026) [Updated]: Add-on : PowerTranz Updated
- **v4.5** (August 7th 2024) [Added]: Add-on : PowerTranz Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Enforce Strict Production URL Allowlist to Prevent Tenant SSRF Attacks

Allowing Company Admins to enter an arbitrary `Production URL` creates a Server-Side Request Forgery (SSRF) risk if unvalidated. Restrict the Production URL field strictly to HTTPS domains matching PowerTranz/FAC hostnames (e.g., `*.ptranz.com` / `*.firstatlanticcommerce.com`) and encrypt stored PowerTranz Passwords at rest.

### 6.2 [Architecture & API] Implement Explicit ISO-4217 Numeric Currency Mapping & Two-Step SPI Completion

PowerTranz API requires ISO-4217 numeric currency codes (`840` USD, `060` BMD, `951` XCD, `388` JMD, `780` TTD). Maintain an authoritative alpha-to-numeric currency map and guarantee server-side `/api/spi/payment` completion with idempotent TransactionIdentifier checks.

### 6.3 [Workflow & Automation] Add Automated Void, Capture & Refund Workflows for Hospitality/Spa Deposits

Caribbean resort, spa, and parking operators frequently pre-authorize deposits. Expose PowerTranz Auth-Only, Capture, Void, and Refund API actions directly on Dash SaaS booking records.

### 6.4 [UX & UI] Provide Sandbox Certification Checklist & Live Credential Connectivity Test

Because PowerTranz issues Production credentials only after sandbox certification testing, embed an interactive 'Run Sandbox Test Transaction' button in PowerTranz Settings that outputs the TransactionIdentifier and 3DS2 payload needed for FAC onboarding approval.

### 6.5 [Master HRMS Integration] Multi-Island Caribbean HRIS Billing & Multi-Currency Treasury Reconciliation

Integrate PowerTranz into Master HRMS for regional Caribbean employers operating across Barbados, Jamaica, Trinidad, and Cayman Islands so tenant billing, employee training payments, and multi-currency (XCD/JMD/TTD/BMD/USD) ledger settlements synchronize cleanly.
