# PayFort — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/payfort-add-on-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Payfort – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Payfort integration in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/payfort-add-on-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=PayFort |
| **Documented Sections** | 23 |
| **Documentation Word Count** | 774 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Super Admin, LMS |
| **Detected UI Actions** | Generate |

---

## 2. End-to-End Functional Flow Explanation

Administrators activate the PayFort Add-On, log into the Amazon Payment Services Sandbox (`testfort.payfort.com`) or Live (`fort.payfort.com`) portal to obtain merchant security credentials, and configure PayFort Mode, Merchant Identifier, SHA Type, and SHA Request Phrase under Super Admin Settings -> PayFort Settings or Company Login -> Settings -> System Settings -> PayFort Settings. At checkout for a plan, booking, spa gift card, or LMS course, Dash SaaS signs the sorted request parameters with the configured SHA algorithm and Request Phrase and redirects/submits to APS checkout. After card/3DS authentication, APS posts back a signed response; Dash SaaS verifies transaction completion, updates the payment ledger, and fulfills the order.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate PayFort and Save Mode, Merchant ID, SHA Type, and Phrase"] --> B["Sort Payload Params and Compute SHA-256 Signature"]
  B --> C["Redirect Payer to Amazon Payment Services Checkout"]
  C --> D["Cardholder Completes Card and 3DS Verification"]
  D --> E["Receive Signed APS Response Callback"]
  E --> F{"Response Signature Valid and Status 14?"}
  F -->|"Purchase Success"| G["Mark Plan, Booking, LMS, or Gift Card Paid"]
  F -->|"Declined or Invalid Sig"| H["Reject Update and Display Payment Error"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| PayFort Security Setup | Admin selects Sandbox/Live mode, SHA Type (SHA-256), and enters Merchant Identifier and SHA Request Phrase | Stores mode-scoped APS credentials and selects testfort.payfort.com or fort.payfort.com endpoint | Confirms settings save and activates PayFort gateway in checkout selectors |
| SHA-Signed Request Generation | Customer clicks Pay via PayFort on a Plan, Booking, Beauty Spa Gift Card, or LMS course | Sorts APS parameters alphabetically, wraps with SHA Request Phrase, computes SHA-256 digest, and converts amount to ISO minor units | Submits signed form to Amazon Payment Services checkout interface |
| APS Response Validation | APS returns authorization result after customer completes card and 3DS authentication | Checks APS status code (`14` = Purchase Success), reconciles `fort_id` and `merchant_reference`, and records settlement | Marks transaction Paid in real time, confirms booking/course, or upgrades tenant plan |
| Signature Mismatch or Card Decline | SHA phrase mismatches APS console settings or issuing bank declines 3DS transaction | Receives APS error code (`00008` Signature Mismatch or bank decline) without mutating order status | Displays failure banner prompting customer retry or admin SHA configuration audit |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Countries: UAE, Saudi Arabia, Egypt, Jordan, Lebanon, Qatar, and more

Supported Currencies: USD, EUR, GBP, AUD, CAD, BRL, HKD, and more

### Benefits of PayFort Payment Gateway


#### Advanced Security & Data Protection

PayFort employs industry-leading encryption and tokenization technology to safeguard every transaction, ensuring that sensitive customer information remains fully protected throughout the payment process.

#### Versatile Integration Capabilities

Whether your business requires a straightforward or complex payment setup, PayFort offers multiple integration options that adapt flexibly to different operational needs and technical environments.

#### Insightful Payment Dashboard

PayFort provides businesses with a clean and intuitive dashboard offering real-time transaction monitoring and detailed reporting, helping teams make well-informed financial decisions with ease.

#### Regulatory & Compliance Ready

PayFort strictly adheres to established security standards and regional compliance regulations, giving businesses the confidence that their payment operations meet all necessary legal requirements.

#### Dedicated Round-the-Clock Support

PayFort offers continuous customer support to help businesses resolve any payment-related concerns quickly, ensuring smooth and uninterrupted operations at all times.

### How to Access PayFort Add-On?

1. Visit WorkDo Website Head over to WorkDo.io and explore the extensive range of Dash SaaS Add-Ons.
2. Discover PayFort Navigate to the “Dash SaaS Add-Ons” section and locate the “PayFort Add-On.”
3. Activate the Add-On Click the “Activate” button next to the PayFort Add-On to enable it for your WorkDo Dash account.

Once activated, PayFort becomes available across supported modules based on permissions and settings.

### How does PayFort work?

PayFort facilitates secure online payments by allowing businesses to accept credit and debit card transactions across various channels. Once configured, it supports real-time payment processing and automated status updates. Customers can complete transactions smoothly with a trusted and secure interface. The integration helps streamline billing and enhances the overall payment experience.

### Super Admin Settings

(Plan Purchase by the Company)

The Super Admin Settings are accessible only to the highest-level administrator. These settings allow the Super Admin to manage company-level subscriptions and payment configurations.

#### Key Capabilities:

- Purchase or upgrade company subscription plans
- Configure PayFort API credentials for plan payments
- Enable or disable PayFort as a payment gateway

#### Configuration Path:

Super Admin Login → Settings → PayFort Settings

### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

Company Settings allow organizations to configure PayFort for receiving payments from customers across multiple modules.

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

Company Login → Settings → System Settings → PayFort Settings

#### Company-Level Capabilities:

- Configure PayFort API credentials
- Enable PayFort for selected modules
- Accept online payments from customers
- Manage Bookings, Beauty Spa, and service
- Handle tax, coupon, and discount calculations

### How to Generate PayFort API Keys?

To seamlessly integrate the PayFort Payment Gateway into your (Product Name), follow these simple steps

#### 1. Generate API Key

- To obtain your PayFort login credentials, follow these steps:
- Live Mode Login: https://fort.payfort.com/
- Sandbox Mode Login: https://testfort.payfort.com/
- Log in to the appropriate PayFort portal based on your selected mode (Live or Sandbox).
- From the side menu, click on Merchant Management.
- Click on your registered email to open the merchant details.
- Navigate to the Security Settings tab.
- In this section, you will find the following required credentials: Merchant Identifier, Access Code, SHA Type, SHA Request Phrase, and SHA Response Phrase

> [!NOTE]
> Note: Go to the ‘General Information’ tab to select the appropriate currency supported by your payment gateway.

#### 2. Configure PayFort Gateway In (Product Name)

- Log in to your Dash SaaS account with administrator credentials.
- Navigate to the settings page.

#### 3. Access Payment Settings

- Within the settings page, locate and select the “Payment Settings” option.

#### 4. Set Up PayFort Gateway

- Scroll down the page until you find the PayFort Gateway option.
- Click on the PayFort Gateway to access its configuration settings.

#### 5. Enter Required Details

In the PayFort settings, provide the following essential details

- PayFort Mode: Choose either Sandbox or Live.
- Merchant Identifier: Enter your unique PayFort Merchant Identifier.
- SHA Type: Select the SHA algorithm type (e.g., SHA-256).
- SHA Request Phrase: Enter your SHA request secret key.
- SHA Response Phrase: Enter your SHA response secret key.

- **UI Screenshot:** `payfort-dash1.webp` — payfort ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/payfort-dash/payfort-dash1.webp))

- **UI Screenshot:** `payfort-dash2.webp` — payfort ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/payfort-dash/payfort-dash2.webp))

#### 6. Save Your Settings

- After entering the necessary details, save the settings to activate the PayFort Payment Gateway within your Dash SaaS platform.

This detailed documentation overviews PayFort Payment Integration, its benefits, and the integration process. By integrating PayFort, businesses, and organizations can offer their customers a secure and flexible payment experience while streamlining their payment processes.

> [!NOTE]
> Note: The PayFort Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the PayFort Add-On into your WorkDo Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** The 5 product screenshots and 2 documentation visuals show a four-field PayFort Settings card (PayFort Mode, Merchant Identifier, SHA Type, SHA Request Phrase) placed under System Settings on the Company side. Architectural inspection uncovers two critical omissions: the settings form omits `Access Code` and `SHA Response Phrase` (both mandatory in Amazon Payment Services to authenticate outbound calls and cryptographically verify inbound webhooks), and the Overview currency list (USD, EUR, GBP, AUD, CAD, BRL, HKD) omits core MENA currencies like AED, SAR, EGP, QAR, and JOD despite the SEO focus on UAE and Egypt.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 5. Enter Required Details | `payfort-dash1.webp` | payfort | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/payfort-dash/payfort-dash1.webp) |
| 2 | 5. Enter Required Details | `payfort-dash2.webp` | payfort | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/payfort-dash/payfort-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 19 February 2025 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v7.4** (April 21st 2026) [Updated]: Add-on : PayFort Updated
- **v6.0** (March 3rd 2025) [Added]: Add-on : PayFort Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Add Mandatory Access Code and Separate SHA Response Phrase Verification

Amazon Payment Services requires an `Access Code` on every request and uses an independent `SHA Response Phrase` to sign inbound feedback webhooks. Add both fields to PayFort Settings and reject any callback whose recomputed SHA-256/SHA-512 response signature does not match.

### 6.2 [Architecture & API] Add MENA Currencies with 3-Decimal Minor-Unit Precision (JOD/KWD/BHD/OMR)

Expand the supported currency registry with `AED`, `SAR`, `EGP`, `QAR`, `JOD`, `KWD`, `BHD`, and `OMR`. Crucially, multiply 3-decimal Gulf/Levant currencies (`JOD`, `KWD`, `BHD`, `OMR`) by 1000 instead of 100 per APS specs to prevent 10x undercharging.

### 6.3 [UX & UI] Enable MADA (KSA), Meeza (Egypt), Apple Pay & Arabic RTL Checkout Locale

Pass `language=ar` dynamically when a Dash SaaS user's locale is Arabic, and enable regional APS payment options including Saudi MADA debit, Egyptian Meeza, and Apple Pay to dramatically lift MENA conversion rates.

### 6.4 [Workflow & Automation] Implement APS CHECK_STATUS Polling and In-App REFUND/VOID Commands

Add server-side `CHECK_STATUS` reconciliation for dropped 3DS redirects and expose APS `REFUND` and `VOID_AUTHORIZATION` commands directly inside Dash SaaS booking and spa order management.

### 6.5 [Master HRMS Integration] GCC/MENA Regional HRIS Billing & Bilingual Arabic/English ZATCA-Ready Receipts

Integrate Amazon Payment Services into Master HRMS for UAE, Saudi, and Egyptian legal entities to bill SaaS plans and training fees in AED/SAR/EGP while issuing bilingual Arabic/English receipts aligned with ZATCA/FTA e-invoicing standards.
