# CyberSource — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/cybersource-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Cybersource – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Cybersource payment integration in Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/cybersource-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=CyberSource |
| **Documented Sections** | 12 |
| **Documentation Word Count** | 643 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Sales, Retainer, Super Admin, LMS |
| **Detected UI Actions** | Generate |

---

## 2. End-to-End Functional Flow Explanation

Administrators purchase and activate the CyberSource Add-On (introduced v4.1), log into the CyberSource Enterprise Business Center / Developer portal (developer.cybersource.com) to generate REST Shared Secret credentials (Merchant ID, API Key, and Secret Key), and configure them with Sandbox or Live mode under Settings -> CyberSource Gateway for Super Admin or Company scope. When a tenant upgrades a plan or a customer checks out a sale, retainer, booking, LMS course, or Beauty Spa Gift Card, Dash SaaS signs an HTTP Signature / REST payment request to CyberSource, executes Decision Manager fraud analysis and card authorization, verifies the AUTHORIZED/CAPTURED response, and reconciles the Dash SaaS order and receipt.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate CyberSource Add-On"] --> B["Configure Mode, Merchant ID, API Key & Secret Key"]
  B --> C["User Initiates Plan, Sales, Retainer, Booking, or Spa Gift Card"]
  C --> D["Dash SaaS Signs HTTP Signature REST Request to CyberSource"]
  D --> E["CyberSource Decision Manager Fraud Check & Card Authorization"]
  E --> F{"Status AUTHORIZED / PENDING_REVIEW?"}
  F -->|"AUTHORIZED"| G["Store Request ID, Mark Paid & Activate Plan or Service"]
  F -->|"DECLINED / REJECT / REVIEW"| H["Block Fulfillment & Log Decision Manager Reason Code"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Enterprise Credential Setup | Admin selects Sandbox or Live mode, inputs CyberSource Merchant ID, API Key, and Secret Key, and clicks Save | Stores HTTP Signature REST credentials (merchantId, keyId, sharedSecretKey) and binds apitest.cybersource.com or api.cybersource.com | Displays saved confirmation and enables CyberSource across global checkout modules |
| Signed REST Authorization & Fraud Scoring | Customer pays via CyberSource on a Plan, Retainer, Booking, LMS course, or Beauty Spa Gift Card | Generates RFC-compliant Digest + HTTP Signature headers using API Key/Secret Key and calls CyberSource /pts/v2/payments with Decision Manager fields | CyberSource returns real-time risk evaluation and authorization status (AUTHORIZED, PENDING_REVIEW, or DECLINED) |
| Capture & Ledger Update | CyberSource approves authorization and capture | Stores CyberSource reconciliationId and request id in Dash SaaS Account/order tables and unlocks module entitlements | Marks order/retainer Paid, confirms plan upgrade or booking/Gift Card, and emits receipt |
| Decision Manager Reject or Review Hold | CyberSource fraud rules trigger DECLINED (code 481) or AUTHORIZED_PENDING_REVIEW (code 480) | Halts automatic entitlement grant and preserves CyberSource request id for Case Management review | Displays payment declined/under-review message without activating plan or service |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Countries: United States, Canada, Germany, France, Australia, United Kingdom, and Many More

Supported Currencies: United States Dollar (USD), Canadian Dollar (CAD), Euro(EUR), Australian Dollar (AUD), and Many More

Here is the link from which you can see which currencies are supported by CyberSource – https://developer.cybersource.com/library/documentation/dev_guides/VCO_Getting_Started/html/Topics/countries.htm

### Benefits of CyberSource Payment Gateway

- Enhanced Security and Fraud Prevention: CyberSource boasts robust fraud management tools like Decision Manager, which analyzes transactions in real time to identify and block fraudulent activity. This protects you from chargebacks and financial losses.
- Global Reach and Payment Flexibility: CyberSource supports a wide range of payment methods across the globe. This allows you to accept payments from customers worldwide, catering to their preferred methods and increasing your sales potential.
- Streamlined PCI Compliance: CyberSource handles sensitive payment data on its secure servers, significantly reducing your PCI compliance burden. This saves you time, resources, and potential fines associated with non-compliance.
- Improved Customer Experience: A seamless checkout process is crucial. CyberSource offers features like tokenization for secure storage of customer payment information, leading to faster and more convenient checkouts for your customers. This translates to higher customer satisfaction and potentially, increased sales.

### How to Access the CyberSource Add-On?

Ready to enhance your online payment capabilities with CyberSource? Follow these simple steps to get started:

1. Visit WorkDo Website: Head over to https://workdo.io/ and explore the extensive range of Dash SaaS Add-Ons.
2. Discover CyberSource: Navigate to the “Dash SaaS Add-Ons” section and locate the “CyberSource Add-On”.
3. Activate the Add-On: Click the “Activate” button next to the CyberSource Add-On to enable it for your WorkDo Dash account.

### How does CyberSource work?

CyberSource Payment Gateway works by integrating with a business’s website or mobile application, enabling customers to make payments using debit cards. It securely processes these transactions, ensuring data protection and efficient payment processing. This seamless system enhances payment acceptance and contributes to a smoother payment experience for both businesses and customers.

#### Super Admin Settings

(Plan Purchase by the Company)

The “Super Admin Settings” are typically accessible to the highest-level administrator or super administrator within a software platform or system. These settings allow the super admin to manage various aspects of the company’s usage and subscription plans. This may include:

- Purchasing or upgrading subscription plans for the entire company.

#### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

Company Settings allow organizations to configure CyberSource for receiving payments from customers across multiple modules.

- Setting up payment gateways for accepting payments from clients or customers.
- Defining retainer or deposit policies for services or products.
- Managing tax settings and compliance.
- Setting payment terms and conditions
- This Payment Gateway Supports

### How to Generate a Key?


#### 1. Generate API Key:

- Log in to your CyberSource account or create one if you don’t have an account yet.
- Obtain comprehensive information about CyberSource.
- Proceed to generate your API key by visiting: https://developer.cybersource.com/

#### 2. Configure CyberSource Gateway in (Product Name):

- Log in to your (Product Name) account with administrator credentials.
- Navigate to the settings page.

#### 3. Set Up CyberSource Gateway:

- Scroll down the page until you find the CyberSource Gateway option.
- Click on the CyberSource Gateway to access its configuration settings.

#### 4. Enter Required Details:

- CyberSource Mode (Sandbox or Live)
- CyberSource Merchant ID
- CyberSource API Key
- CyberSource Secret Key

- **UI Screenshot:** `cybersource-dash1.webp` — cysbersource dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cybersource-dash/cybersource-dash1.webp))

- **UI Screenshot:** `cybersource-dash2.webp` — cysbersource dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cybersource-dash/cybersource-dash2.webp))

#### 5. Save Your Settings:

- After entering the necessary details, save the settings to activate the CyberSource Payment Gateway within your (Product Name) platform.

This detailed documentation provides an overview of the CyberSource Payment Gateway Add-On, its CyberSources, and the Add-On process. By integrating CyberSource Payment Gateway, businesses in Bahrain can offer their customers a secure and efficient payment experience while streamlining their payment processes.

> [!NOTE]
> Note: The CyberSource Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the CyberSource Add-On into your WorkDo Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** Featuring 6 product screenshots (one more than peer gateways) and 2 doc images, CyberSource Settings cleanly captures Mode (Sandbox/Live), Merchant ID, API Key, and Secret Key. However, the documentation contains a copy-paste closing line reading 'businesses in Bahrain' (from the Benefit guide) and lacks UI settings for CyberSource Flex Microform / Unified Checkout client capture context, Payer Authentication (3DS 2.x), and Case Management webhooks.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 4. Enter Required Details: | `cybersource-dash1.webp` | cysbersource dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cybersource-dash/cybersource-dash1.webp) |
| 2 | 4. Enter Required Details: | `cybersource-dash2.webp` | cysbersource dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cybersource-dash/cybersource-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 17 May 2024 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 2
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v4.1** (May 17th 2024) [Added]: Add-on : cybersource Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Adopt CyberSource Flex Microform / Unified Checkout & 3DS 2.x Payer Authentication

Generate transient capture contexts via CyberSource Unified Checkout / Flex Microform so card numbers are tokenized in isolated iframes (achieving PCI SAQ-A) and integrate CyberSource Cardinal/3DS 2.2 Payer Authentication for EU PSD2 SCA compliance.

### 6.2 [Workflow & Automation] Sync Decision Manager Case Management Webhooks for Code 480 Holds

Subscribe to CyberSource Case Management webhooks (`risk.profile.decision.accept`/`reject`) so orders held in AUTHORIZED_PENDING_REVIEW automatically release or void once enterprise risk analysts disposition the case.

### 6.3 [Architecture & API] Implement CyberSource TMS (Token Management Service) & Auth/Capture Split

Use CyberSource TMS customer/paymentInstrument tokens for recurring SaaS plans and support separate Authorize + Capture workflows for Hotel & Booking deposits plus CyberSource Reversal/Refund APIs.

### 6.4 [UX & UI] Support Level 2 / Level 3 B2B Corporate Card Data & Clean Up Boilerplate Copy

Pass invoice tax amounts, PO numbers, and line-item SKU summaries to qualify enterprise B2B Visa/Mastercard transactions for lower Level 2/3 interchange rates, and remove the erroneous 'businesses in Bahrain' text.

### 6.5 [Master HRMS Integration] Feed CyberSource Settlement & Reconciliation Reports into Multi-Entity ERP Treasury

In Master HRMS for multinational enterprises, ingest CyberSource Reporting API (`PaymentBatchDetailReport`) to automate daily multi-currency GL clearing across US, EU, UK, and APAC subsidiaries.
