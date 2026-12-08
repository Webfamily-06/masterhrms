# Easebuzz — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/easebuzz-payment-gateway-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Easebuzz – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Easebuzz integration in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/easebuzz-payment-gateway-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Easebuzz |
| **Documented Sections** | 22 |
| **Documentation Word Count** | 660 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Sales, Super Admin, LMS |
| **Detected UI Actions** | Generate, Create |

---

## 2. End-to-End Functional Flow Explanation

Administrators register a merchant account at easebuzz.in, copy their Merchant Key and Salt Key from Settings -> API Keys, and enter Merchant Key, Salt Key, and Easebuzz Environment Name under Super Admin Settings -> Easebuzz Settings or Company Login -> Settings -> Easebuzz Settings. When a customer checks out for a SaaS plan, sales invoice, booking, spa gift card, or LMS course, Dash SaaS hashes the transaction payload with the Salt Key, calls Easebuzz's `initiateLink` API to obtain an access key, and opens Easebuzz's PCI-hosted checkout for UPI, cards, or net banking. Following real-time fraud screening and bank authorization, Easebuzz returns a signed callback that updates Dash SaaS payment status and unlocks the order.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate Easebuzz Add-On"] --> B["Save Merchant Key, Salt Key, and Environment Name"]
  B --> C["Generate SHA-512 Hash and Call initiateLink API"]
  C --> D["Open PCI-Hosted Easebuzz Checkout (UPI, Card, NetBanking)"]
  D --> E["Decision Manager Fraud Check and Bank Authorization"]
  E --> F{"Reverse SHA-512 Hash Valid and Status Success?"}
  F -->|"Success"| G["Reconcile Sales, Plan, Booking, or Spa Gift Card"]
  F -->|"Failed or Dropped"| H["Keep Unpaid and Trigger Retry Prompt"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Easebuzz Credential Setup | Admin enters Merchant Key, Salt Key, and Easebuzz Environment Name and clicks Save | Persists tenant gateway config and maps environment string to Easebuzz testpay.easebuzz.in or pay.easebuzz.in host | Confirms gateway activation and exposes Easebuzz tab on checkout screens |
| Access Key & Hash Generation | Customer clicks Pay via Easebuzz on a Plan, Booking, Beauty Spa Gift Card, LMS, or Sales invoice | Computes SHA-512 forward hash using Merchant Key, txnid, amount, customer info, and Salt Key, then calls `payment/initiateLink` | Receives Easebuzz access key and launches EaseCheckout iframe or redirect page |
| Callback Signature & Status Confirmation | Customer completes UPI, net banking, or card payment and Easebuzz posts transaction response | Recomputes reverse SHA-512 hash using Salt Key, confirms `status === 'success'`, and logs `easepayid` | Marks order Paid in Dash SaaS, issues confirmation receipt, and activates booking or plan |
| Environment Typo or Fraud Block | Admin mistypes Environment Name or Easebuzz Decision Manager blocks high-risk transaction | Catches Easebuzz hash/endpoint failure or fraud decline status without modifying invoice balance | Displays checkout failure alert and logs diagnostic code for merchant review |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Country: India

Supported Currencies: INR, USD, EUR, GBP, CAD, AUD, More+

### Benefits of EaseBuzz Payment Gateway:


#### Enhanced Security and Fraud Prevention:

EaseBuzz boasts robust fraud management tools like Decision Manager, which analyzes transactions in real time to identify and block fraudulent activity. This protects you from chargebacks and financial losses.

#### Global Reach and Payment Flexibility:

EaseBuzz supports a wide range of payment methods across the globe. This allows you to accept payments from customers worldwide, catering to their preferred methods and increasing your sales potential.

#### Streamlined PCI Compliance:

EaseBuzz handles sensitive payment data on its secure servers, significantly reducing your PCI compliance burden. This saves you time, resources, and potential fines associated with non-compliance.

#### Improved Customer Experience:

A seamless checkout process is crucial. EaseBuzz offers features like tokenization for secure storage of customer payment information, leading to faster and more convenient checkouts for your customers. This translates to higher customer satisfaction and potentially, increased sales.

### How To Access EaseBuzz Add-On?

1. Visit the Dash website:Go to https://workdo.io/ to access the Dash platform.
2. Navigate to Dash Add-Ons:Explore the “Dash Add-Ons” section on the website to discover available Add-Ons.
3. Discover EaseBuzz:Browse the list of available Add-Ons and find the “EaseBuzz Add-On”.
4. Activate the Add-On:Click on the “Activate” button next to the EaseBuzz Add-On to enable it for your Dash account.

### How Does EaseBuzz Work?

EaseBuzz Payment Gateway works by integrating with a business’s website or mobile application, enabling customers to make payments using debit cards. It securely processes these transactions, ensuring data protection and efficient payment processing. This seamless system enhances payment acceptance and contributes to a smoother payment experience for both businesses and customers.

### Super Admin Settings

(Plan Purchase by the Company)

The Super Admin Settings are accessible only to the highest-level administrator. These settings allow the Super Admin to manage company-level subscriptions and payment configurations.

#### Key Capabilities:

- Purchase or upgrade company subscription plans
- Configure EaseBuzz API credentials for plan payments
- Enable or disable EaseBuzz as a payment gateway

#### Configuration Path:

Super Admin Login → Settings → EaseBuzz Settings

### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

Company Settings allow organizations to configure EaseBuzz for receiving payments from customers across multiple modules.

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

Company Login → Settings → EaseBuzz Settings

#### Company-Level Capabilities:

- Configure EaseBuzz API credentials
- Enable EaseBuzz for selected modules
- Accept online payments from customers
- Manage Bookings, Beauty Spa, and service
- Handle tax, coupon, and discount calculations

### How To Generate a Key?


#### 1. Generate API Key

- Create an EaseBuzz Merchant Account: Go to easebuzz.in and register for a business account.
- Access API Credentials: After logging into your dashboard, navigate to the Settings > API Keys section.
- Generate the Keys: Create and copy your Merchant Key and Salt Key.

#### 2. Configure EaseBuzz Gateway In (Product Name)

- Log in to your (Product Name) account with administrator credentials.
- Navigate to the settings page.

#### 3. Access Payment Settings

- Within the settings page, locate and select the “Payment Settings” option.

#### 4. Set Up EaseBuzz Gateway

- Scroll down the page until you find the EaseBuzz Gateway option.
- Click on the EaseBuzz Gateway to access its configuration settings.

#### 5. Enter Required Details

In the EaseBuzz settings, provide the following essential details

- Merchant Key
- Salt Key
- Easebuzz Environment Name

- **UI Screenshot:** `easebuzz-dash1.webp` — EaseBuzz Settings ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/easebuzz-dash/easebuzz-dash1.webp))

- **UI Screenshot:** `easebuzz-dash2.webp` — EaseBuzz Configuration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/easebuzz-dash/easebuzz-dash2.webp))

#### 6. Save Your Settings

- After entering the necessary details, save the settings to activate the EaseBuzz Payment Gateway within your (Product Name) platform.

This detailed documentation provides an overview of the EaseBuzz Payment Gateway Add-On, its EaseBuzzs, and the Add-On process. By integrating EaseBuzz Payment Gateway, businesses in Bahrain can offer their customers a secure and efficient payment experience while streamlining their payment processes

> [!NOTE]
> Note: The EaseBuzz Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the EaseBuzz Add-On into your Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** The 5 product images and 2 documentation visuals display a concise three-field Easebuzz Settings form (Merchant Key, Salt Key, Easebuzz Environment Name) across Super Admin and Company Settings panels, paired with Easebuzz's hosted UPI/card checkout screen. Documentation audit reveals two boilerplate slips: the overview text mentions 'debit cards' narrowly in 'How Does EaseBuzz Work?' and erroneously references 'businesses in Bahrain' in Step 6, while leaving `Easebuzz Environment Name` as a free-text input vulnerable to typos (`Test` vs `test` vs `production`).

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 5. Enter Required Details | `easebuzz-dash1.webp` | EaseBuzz Settings | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/easebuzz-dash/easebuzz-dash1.webp) |
| 2 | 5. Enter Required Details | `easebuzz-dash2.webp` | EaseBuzz Configuration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/easebuzz-dash/easebuzz-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 25 June 2024 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v7.5** (May 13th 2026) [Updated]: Add-on : Easebuzz Updated
- **v4.4** (July 19th 2024) [Added]: Add-on : Easebuzz Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [UX & UI] Replace Free-Text Environment Name with Strict Sandbox/Production Selector

Convert `Easebuzz Environment Name` from an error-prone text box into a strict dropdown (`test` Sandbox vs `prod` Production) with an inline 'Verify Easebuzz Keys' test action, and fix the stray Bahrain/debit-card doc copy.

### 6.2 [Security & Compliance] Mandate Reverse SHA-512 Verification Plus Transaction API V2 Server Re-Query

Always verify the reverse SHA-512 hash (`salt|status|...|key`) on both browser redirects and Easebuzz S2S webhooks, then confirm high-value transactions via Easebuzz Transaction API V2 (`/transaction/v2/retrieve`) to eliminate spoofed callbacks.

### 6.3 [Workflow & Automation] Enable Easebuzz Split Payments & eNACH/UPI AutoPay Mandates

Support Easebuzz `split_payments` (`sub_merchant_id`) for multi-branch Beauty Spa or franchise LMS revenue splits, and integrate Easebuzz AutoDebit (UPI AutoPay / eNACH) so Super Admin SaaS plans renew automatically.

### 6.4 [Architecture & API] Expose In-App Easebuzz Refund V2 API & Webhook Event Ledger

Wire Easebuzz Refund API V2 (`POST /transaction/v2/refund`) directly into Dash SaaS booking/order detail panels with an immutable webhook ledger tracking `easepayid`, bank reference (`bank_ref_num`), and settlement UTR.

### 6.5 [Master HRMS Integration] Indian Payroll-Linked Fee Collection, Training Billing & GST/TDS Automation

Integrate Easebuzz (including InstaCollect virtual accounts and UPI AutoPay) into Master HRMS to collect Indian corporate HRIS subscriptions, employee certification fees, and loan repayments with automated GST e-invoice and TDS reconciliation.
