# Benefit — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/payment-gateway-benefit/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Benefit – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to accept secure online payments through Benefit in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/payment-gateway-benefit/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Benefit |
| **Documented Sections** | 12 |
| **Documentation Word Count** | 574 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Retainer, Super Admin, LMS |
| **Detected UI Actions** | Generate |

---

## 2. End-to-End Functional Flow Explanation

After purchasing and activating the Benefit Add-On, administrators obtain their API Key, Secret Key, and Channel ID via the documented acquiring portal (checkout.com). They navigate to Settings -> Benefit Gateway in Super Admin or Company Settings, input API Key, Secret Key, and Channel ID, and save. When a Bahraini company buys a subscription plan or a customer checks out a booking, retainer, LMS course, or Beauty Spa Gift Card in BHD, Dash SaaS submits the debit card payment request through the configured Benefit channel, redirects for Bahraini bank authentication, verifies payment confirmation, and activates the plan or customer service automatically.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate Benefit Add-On"] --> B["Enter API Key, Secret Key & Channel ID in Payment Settings"]
  B --> C["User Initiates BHD Plan, Retainer, Booking, LMS, or Spa Gift Card"]
  C --> D["Dash SaaS Creates BENEFIT Payment Session in 3-Decimal BHD"]
  D --> E["Redirect Customer to BENEFIT Debit / Bank Authentication Page"]
  E --> F{"Payment Approved & Verified via API?"}
  F -->|"Approved"| G["Record BHD Transaction & Confirm Plan, Retainer, or Booking"]
  F -->|"Declined / Cancelled"| H["Show Debit Authorization Error & Preserve Pending Order"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Benefit Credentials Configuration | Admin enters Benefit API Key, Secret Key, and Channel ID in Payment Settings and clicks Save | Stores acquiring credentials and processing_channel_id scoped to Super Admin or Company tenant | Displays saved confirmation and activates Benefit as a BHD checkout payment option |
| BHD Debit Payment Initialization | Customer chooses Benefit on a Plan, Retainer, Booking, LMS course, or Beauty Spa Gift Card | Converts BHD amount using 3-decimal fils precision (x1000) and invokes payment session creation with configured Channel ID | Redirects buyer to BENEFIT debit authentication flow for Bahraini bank OTP/PIN approval |
| Transaction Confirmation | BENEFIT network authorizes debit charge and returns approved payment status | Verifies payment response against Dash SaaS order reference and posts BHD ledger credit | Marks order/retainer Paid, unlocks plan or confirms booking/Gift Card, and displays Bahraini payment receipt |
| OTP Failure or Unsupported Currency | Cardholder fails bank OTP or checkout currency is not BHD | Receives gateway rejection and halts service activation | Shows clear decline message indicating BHD/BENEFIT authorization failure |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Countries : Bahrain

Supported Currencies : Bahraini Dinar (BHD)

### Benefits Of Benefit Payment Gateway

- Secure Transactions : Benefit Payment Gateway ensures secure online transactions, safeguarding sensitive payment data.
- Convenient Payment Processing : Businesses can efficiently accept payments via websites and mobile apps, providing convenience to customers.
- Improved Cash Flow : The gateway allows for quick payment processing, enhancing cash flow for businesses.
- Enhanced Customer Experience : Accepting online payments enhances the overall customer experience, leading to higher satisfaction.

### How to Access the Benefit Add-On?

Ready to enhance your online payment capabilities with Benefit? Follow these simple steps to get started:

Visit WorkDo Website : Head over to https://workdo.io/ and explore the extensive range of Dash SaaS Add-Ons.

Discover Benefit : Navigate to the “Dash SaaS Add-Ons” section and locate the “Benefit Add-On”.

Activate the Add-On : Click the “Activate” button next to the Benefit Add-On to enable it for your WorkDo Dash account.

### How Does Benefit Work?

Benefit Payment Gateway works by integrating with a business’s website or mobile application, enabling customers to make payments using debit cards. It securely processes these transactions, ensuring data protection and efficient payment processing. This seamless system enhances payment acceptance and contributes to a smoother payment experience for both businesses and customers.

### Super Admin Settings

(Plan Purchase by the Company)

The “Super Admin Settings” are typically accessible to the highest-level administrator or super administrator within a software platform or system. These settings allow the super admin to manage various aspects of the company’s usage and subscription plans. This may include :

- Purchasing or upgrading subscription plans for the entire company.

### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

“Company Settings” in the context of retainers and payments refers to the configuration options available to a company or organization for managing financial transactions. These settings may include :

- Setting up payment gateways for accepting payments from clients or customers.
- Defining retainer or deposit policies for services or products.
- Managing tax settings and compliance.
- Setting payment terms and conditions
- This Payment Gateway Supports

### How To Generate A Key?


##### 1. API Key :

- Log in to your Benefit account or create one if you don’t have an account yet.
- Obtain comprehensive information about the Benefit.
- Access the Benefit admin portal by clicking this link: https://www.checkout.com/

##### 2. Configure Benefit Gateway In (Product Name) :

- Log in to your (Product Name) account with administrator credentials.
- Navigate to the settings page.

##### 3. Set Up Benefit Gateway :

- Scroll down the page until you find the Benefit Gateway option.
- Click on the Benefit Gateway to access its configuration settings.

##### 4. Enter Required Details :

In the Benefit settings, provide the following essential details.

- API Key: Input your Benefit API Key.
- Secret Key: Enter your Benefit Secret Key.
- Channel ID: Enter your Benefit Channel ID.

- **UI Screenshot:** `benefit-dash1.webp` — iyzipay ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/benefit-dash/benefit-dash1.webp))

- **UI Screenshot:** `benefit-dash2.webp` — iyzipay ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/benefit-dash/benefit-dash2.webp))

##### 5. Save Your Settings :

- After entering the necessary details, save the settings to activate the Benefit Payment Gateway within your (Product Name) platform.

This detailed documentation provides an overview of the Benefit Payment Gateway Add-On, its benefits, and the Add-On process. By integrating Benefit Payment Gateway, businesses in Bahrain can offer their customers a secure and efficient payment experience while streamlining their own payment processes.

> [!NOTE]
> Note : The Benefit Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the Benefit Add-On into your WorkDo Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** Supported by 5 product images and 2 doc screenshots, the Benefit settings panel asks for API Key, Secret Key, and Channel ID—a credential trio characteristic of Checkout.com's Processing Channel integration for BENEFIT rather than direct BENEFIT Bank Merchant Portal (which uses Tranportal ID, Password, and AES Resource Key). It lacks an explicit Sandbox/Live environment toggle and BenefitPay QR app flow documentation.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 4. Enter Required Details : | `benefit-dash1.webp` | iyzipay | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/benefit-dash/benefit-dash1.webp) |
| 2 | 4. Enter Required Details : | `benefit-dash2.webp` | iyzipay | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/benefit-dash/benefit-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 17 August 2023 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 2
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v2.2** (August 18th 2023) [Added]: Payment Gateway Add-on : Benefit Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Support Dual Acquiring Modes (Checkout.com Channel vs. Direct BENEFIT PG Kit)

Many Bahraini merchants onboard directly with local banks (NBB, BBK, CrediMax) receiving a BENEFIT Tranportal ID, Password, and AES-256 Resource Key rather than Checkout.com credentials; support both direct BENEFIT PG and Checkout.com adapters plus an explicit Sandbox/Live toggle.

### 6.2 [Security & Compliance] Enforce 3-Decimal BHD Fils Precision & Webhook HMAC Validation

Guarantee strict 1,000-fils (3-decimal) BHD conversion on all API requests and validate Checkout.com Cko-Signature / BENEFIT AES-encrypted trandata callbacks server-side before activating entitlements.

### 6.3 [UX & UI] Add Native BenefitPay Mobile App Push/QR Flow & Arabic Checkout

Expose BenefitPay in-app push/QR payment UX alongside traditional BENEFIT debit card redirects and pass Arabic (ar) / English (en) locale parameters for Bahraini consumers.

### 6.4 [Workflow & Automation] Add Mandatory BENEFIT Receipt Fields (Track ID, Payment ID, Auth Code, Ref)

Bahrain's BENEFIT certification explicitly requires displaying Track ID, Payment ID, Transaction Date, Amount in BHD, and Response Status on both success and failure screens; render a compliant receipt card automatically.

### 6.5 [Master HRMS Integration] Tie BHD Collections to Bahraini VAT (NBR 10%) & GOSI/Payroll Treasury

In Master HRMS for Bahraini companies, post BENEFIT BHD settlements directly into National Bureau for Revenue (NBR) 10% VAT compliant journals and corporate BHD operating accounts.
