# DPO Pay — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/dpo-payment-gateway-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | DPO – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage DPO payment integration in Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/dpo-payment-gateway-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=DPOPay |
| **Documented Sections** | 21 |
| **Documentation Word Count** | 680 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Super Admin, LMS |
| **Detected UI Actions** | Pay, Generate |

---

## 2. End-to-End Functional Flow Explanation

Setup begins by activating the DPO Pay Add-On in WorkDo Dash SaaS and retrieving a Company Token and Service Type from the DPO Group merchant portal, which are entered independently under Super Admin Settings -> DPO Pay Settings (for tenant plan upgrades) or Company Login -> Settings -> DPO Pay Settings (for customer modules). During core operations, when a tenant purchases a SaaS plan or an end customer checks out for a Booking, Beauty Spa Gift Card, or LMS course, selecting DPO Pay initializes an encrypted transaction token and collects payment details directly in the checkout flow. Upon DPO authorization and settlement verification, Dash SaaS records the payment against the originating module, activates the subscription or booking entitlement, and updates tenant financial records.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate DPO Pay Add-On"] --> B["Configure Company Token and Service Type"]
  B --> C["Select DPO Pay at Plan or Module Checkout"]
  C --> D["Encrypt Payload and Request DPO Transaction Token"]
  D --> E["Customer Completes Embedded African Card or Mobile Payment"]
  E --> F{"DPO VerifyToken Approved?"}
  F -->|"Yes"| G["Mark Plan, Booking, LMS, or Spa Gift Card Paid"]
  F -->|"No"| H["Display Failure Toast and Retain Unpaid State"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Gateway Credential Configuration | Super Admin or Company Admin saves Company Token and Service Type under DPO Pay Settings | Validates non-empty credential strings, persists tenant-scoped gateway configuration, and toggles module availability flag | Displays settings-saved confirmation and exposes DPO Pay as an active payment tab across enabled checkout modals |
| Checkout Initiation | Customer selects DPO Pay on a Booking, Beauty Spa Gift Card, LMS Course, or SaaS Plan invoice | Packages order amount, ISO currency (KES/ZAR/TZS), Service Type, and Company Token to generate a DPO payment session | Renders encrypted DPO Pay embedded payment interface inside the Dash SaaS checkout container |
| Authorization & Verification | Customer submits encrypted card or mobile-money authorization within DPO Pay | DPO processes regional acquiring authorization and returns transaction token callback for server-side verification | Transitions transaction state to Paid, generates payment receipt record, and confirms booking or course enrollment |
| SaaS Plan Provisioning | Company Admin completes plan upgrade checkout through Super Admin DPO Pay gateway | Reconciles verified DPO settlement against target plan tier and updates tenant subscription quota | Unlocks upgraded workspace modules immediately and appends paid plan order to Super Admin billing history |
| Failed or Declined Payment Handling | DPO returns insufficient funds, invalid Service Type, or authorization timeout | Logs declined response code without mutating booking confirmation or plan expiration date | Renders inline error alert allowing the customer to retry payment or switch to another enabled gateway |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Countries : Kenyan Shilling (KES), South African Rand (ZAR), Tanzanian Shilling (TZS) and Many More

Supported Currencies : Kenya, Tanzania, Uganda, South Africa, Rwanda, Ethiopia, Zambia and Many More

### Benefits of DPO Pay Payment Gateway


#### End-to-End Transaction Security

DPO Pay encrypts every transaction from start to finish, ensuring that sensitive customer data remains fully protected throughout the payment process and giving both businesses and their customers complete confidence in every interaction.

#### Smooth & Embedded Payment Experience

DPO Pay integrates directly within the platform, allowing customers to complete payments without being redirected to external sites, resulting in a cleaner, more professional, and uninterrupted checkout experience.

#### Multi-Currency Payment Support

DPO Pay enables businesses to accept payments in multiple currencies, making it easier to serve international customers and broaden their client base without limitations.

#### Fast & Reliable Fund Settlements

DPO Pay delivers quick and dependable settlements, helping businesses maintain healthy cash flow and ensuring that funds are received promptly following each completed transaction.

### How To Access DPO Pay Add-On?

Ready to enhance your online payment capabilities with DPO Pay? Follow these simple steps to get started:

1. Visit the WorkDo Dash Website Go to https://www.workdo.io/ to access the WorkDo Dash platform.
2. Navigate to Dash SaaS Add-OnsExplore the “Dash SaaS Add-Ons” section to view all available integrations.
3. Discover DPO Add-OnBrowse the Add-Ons list and locate “DPO Payment Gateway.”
4. Activate the Add-OnClick on the Activate button to enable DPO for your WorkDo Dash account.

Once activated, DPO becomes available across supported modules based on permissions and settings.

### How does DPO Pay work ?

DPO Pay works by securely processing payments when a customer books a service on Dash. After the customer selects DPO Pay at checkout, they enter their payment details, which are encrypted for security. DPO Pay then verifies and authorizes the transaction with the customer’s bank or payment provider. Once approved, both the customer and business receive a confirmation, and the funds are settled into the merchant’s account, ensuring a smooth and secure payment experience.

### Super Admin Settings

(Plan Purchase by the Company)

The Super Admin Settings are accessible only to the highest-level administrator. These settings allow the Super Admin to manage company-level subscriptions and payment configurations.

#### Key Capabilities:

- Purchase or upgrade company subscription plans
- Configure DPO Pay API credentials for plan payments
- Enable or disable DPO Pay as a payment gateway

#### Configuration Path:

Super Admin Login → Settings → DPO Pay Settings

### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

Company Settings allow organizations to configure DPO Pay for receiving payments from customers across multiple modules.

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

Company Login → Settings → DPO Pay Settings

#### Company-Level Capabilities:

- Configure DPO Pay API credentials
- Enable DPO Pay for selected modules
- Accept online payments from customers
- Manage Bookings, Beauty Spa, and service
- Handle tax, coupon, and discount calculations

### How To Generate a Key?


#### 1. Generate API Key:

- Log in to your account or create one if you don’t have an account yet.
- Obtain comprehensive information about DPO Pay.
- Proceed to generate your API key by visiting the DPO Pay API documentation: https://dpogroup.com/

#### 2. Configure DPO Pay Gateway in (Product Name):

- Log in to your (Product Name) account with administrator credentials.
- Navigate to the settings page.

#### 3. Access Payment Settings

- Within the settings page, locate and select the “Payment Settings” option.

#### 4. Enter Required Details

In the DPO Pay settings, provide the following essential details:

- Company Token
- Service Type

- **UI Screenshot:** `dpo-pay-dash1.webp` — NMI ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dpo-pay-dash/dpo-pay-dash1.webp))

- **UI Screenshot:** `dpo-pay-dash2.webp` — NMI ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dpo-pay-dash/dpo-pay-dash2.webp))

#### 5. Save Your Settings

- After entering the necessary details, save the settings to activate the DPO Pay Payment Gateway within your (Product Name) platform.

This process will enable you to seamlessly integrate DPO Pay as a payment gateway, allowing your users to make secure and efficient online payments in various cryptocurrencies.

> [!NOTE]
> Note : This Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the DPO Pay Add-On into your Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** Based on the 5 product gallery screens and 2 documentation visuals, the UI centers on a streamlined DPO Pay Settings card embedded inside Payment Settings featuring an enable/disable switch alongside two text inputs (Company Token and Service Type), mirrored across Super Admin and Company views. At checkout, DPO Pay appears as a branded payment option tab inside subscription, LMS, Beauty Spa, and booking modals with an embedded encrypted form designed to keep customers inside the Dash SaaS frame. Documentation quality shows minor metadata hygiene issues—such as inverted Countries/Currencies headers and a stray reference to cryptocurrencies in the footer—highlighting that the configuration screen currently lacks rich diagnostic labels.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 4. Enter Required Details | `dpo-pay-dash1.webp` | NMI | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dpo-pay-dash/dpo-pay-dash1.webp) |
| 2 | 4. Enter Required Details | `dpo-pay-dash2.webp` | NMI | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dpo-pay-dash/dpo-pay-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 23 July 2024 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v7.5** (May 13th 2026) [Updated]: Add-on : DPOPay Updated
- **v4.5** (August 7th 2024) [Added]: Add-on : DPO Pay Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Add Sandbox/Live Toggle and ServiceType Mapping per Vertical

DPO Pay configuration currently exposes only a single Company Token and Service Type with no Sandbox vs Production environment switch. Add an explicit environment toggle (secure.3gdirectpay.com vs sandbox) and allow mapping distinct DPO Service Types to Bookings, LMS, and Beauty Spa categories so settlement reports reconcile cleanly by business line.

### 6.2 [Security & Compliance] Implement Mandatory Server-Side verifyToken Polling and Push Webhooks

Prevent spoofed return URLs by enforcing server-side XML/REST verifyToken validation on every callback and registering DPO Push Notification (PTL/webhook) listeners to reconcile delayed East African mobile-money confirmations (M-Pesa/Airtel Money) automatically.

### 6.3 [Workflow & Automation] Enforce African Currency & PTL Expiration Guards

Pre-validate workspace currency (KES, ZAR, TZS, UGX, RWF, ZMW) against the DPO merchant account's enabled currencies before calling createToken, and configure Payment Time Limit (PTL) timeouts so abandoned booking or parking slots automatically release.

### 6.4 [UX & UI] Add Live Credential Ping and Fix Swapped Regional Metadata

Include a 'Test DPO Connection' button in DPO Pay Settings that verifies the Company Token and Service Type against DPO's test endpoint before saving, and correct inverted Countries/Currencies labels and stray cryptocurrency text in admin help copy.

### 6.5 [Master HRMS Integration] Multi-Currency African HR Training, Recruitment & Contractor Ledger Sync

Integrate DPO Pay into Master HRMS's regional treasury layer so African subsidiaries can collect external training/certification fees, recruitment assessment fees, or tenant HRIS subscriptions in KES/ZAR/TZS while automatically posting FX-normalized journal entries to the HRMS general ledger.
