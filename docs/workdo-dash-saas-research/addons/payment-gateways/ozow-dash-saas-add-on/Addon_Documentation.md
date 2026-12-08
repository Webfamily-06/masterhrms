# Ozow — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/ozow-payment-gateway-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Ozow – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Ozow payment integration in Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/ozow-payment-gateway-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Ozow |
| **Documented Sections** | 21 |
| **Documentation Word Count** | 662 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Super Admin, LMS |
| **Detected UI Actions** | Generate |

---

## 2. End-to-End Functional Flow Explanation

Administrators activate the Ozow Add-On, register a merchant profile on ozow.com to obtain their Site Key, Private Key, and API Key, and persist these credentials under Super Admin Settings -> Ozow Settings or Company Login -> Settings -> System Settings -> Ozow Settings. During checkout for a subscription plan, booking, LMS course, or Beauty Spa Gift Card, the customer selects Ozow and authenticates an Instant EFT transfer through their South African bank account. Ozow validates the transfer in real time and dispatches confirmation back to Dash SaaS, which reconciles the ZAR payment, records transaction fees, and immediately activates the purchased plan or service booking.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate Ozow Add-On"] --> B["Save Site Key, Private Key, and API Key"]
  B --> C["Customer Chooses Ozow Instant EFT in ZAR"]
  C --> D["Generate SHA-512 HashCheck and Launch Ozow Flow"]
  D --> E["Payer Authorizes Bank-to-Bank Instant EFT"]
  E --> F{"Ozow Notify Webhook Verified?"}
  F -->|"Complete"| G["Reconcile ZAR Ledger and Fulfill Plan or Service"]
  F -->|"Cancelled or Error"| H["Keep Order Pending and Prompt Retry"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Ozow Gateway Setup | Admin submits Site Key, Private Key, and API Key in Ozow Settings | Stores credentials under the active tenant scope and marks Ozow active in the payment gateway registry | Shows confirmation toast and renders the Ozow checkout option for ZAR-configured modules |
| Instant EFT Payload Signing | Customer clicks Pay with Ozow on a Plan, Booking, LMS, or Beauty Spa Gift Card checkout | Assembles TransactionReference, BankReference, ZAR Amount, SiteCode, and Private Key to compute Ozow SHA-512 HashCheck | Launches Ozow bank-selection payment flow without breaking the customer session |
| Bank Transfer Confirmation | Ozow receives instant clearing confirmation from the payer's South African bank | Verifies inbound NotifyUrl signature and queries Ozow transaction status API using API Key | Marks transaction Complete, updates Dash SaaS reconciliation reports, and unlocks the booking, course, or subscription |
| EFT Cancellation or Bank Timeout | Customer aborts bank OTP verification or bank session expires | Receives Cancelled/PendingInvestigation status and leaves invoice/booking unpaid | Redirects customer back with clear status banner and option to re-initiate Instant EFT |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Countries: South Africa

Supported Currencies: Zuid-Afrikaanse Rand (ZAR)

### Benefits of Ozow Payment Gateway


#### Seamless In-Platform Payments

Customers pay directly within your platform with no need to switch websites, making the checkout process smooth and convenient. Ozow’s built-in security ensures that every transaction is kept safe and protected throughout the entire payment process.

#### Wider Payment Options

Ozow enables businesses to accept a variety of payment methods, including credit cards, debit cards, e-wallets, and bank transfers. This broader range of accepted payment options helps businesses reach a wider audience and directly contributes to improved conversion rates.

#### Effortless Reconciliation

Businesses can easily track payments and fees and generate detailed reports, all directly within Dash SaaS. This saves valuable time and resources that would otherwise be spent managing finances across separate systems.

#### Happy Customers

A fast and secure checkout experience keeps customers satisfied and engaged with your platform. When customers can complete payments quickly and with confidence, they are far more likely to continue using your platform consistently.

### How to Access Ozow Add-On?

Ready to enhance your online payment capabilities with Ozow? Follow these simple steps to get started:

- Visit WorkDo Website: Head over to https://workdo.io/ and explore the extensive range of Dash SaaS Add-Ons.
- Discover Ozow: Navigate to the “Dash SaaS Add-Ons” section and locate the “Ozow Add-On”.
- Activate the Add-On: Click the “Activate” button next to the Ozow Add-On to enable it for your WorkDo Dash account.

### How does Ozow work?

Ozow Payment Gateway works by integrating with a business’s website or mobile application, enabling customers to make payments using debit cards. It securely processes these transactions, ensuring data protection and efficient payment processing. This seamless system enhances payment acceptance and contributes to a smoother payment experience for both businesses and customers.

### Super Admin Settings

Plan Purchase by the Company

The Super Admin Settings are accessible only to the highest-level administrator. These settings allow the Super Admin to manage company-level subscriptions and payment configurations.

#### Key Capabilities:

- Purchase or upgrade company subscription plans
- Configure Ozow API credentials for plan payments
- Enable or disable Ozow as a payment gateway

#### Configuration Path:

Super Admin Login → Settings → Ozow Settings

### Company Settings

Bookings, Beauty Spa, LMS & Other Payments

Company Settings allow organizations to configure Ozow for receiving payments from customers across multiple modules.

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

Company Login → Settings → System Settings → Ozow Settings

#### Company-Level Capabilities:

- Configure Ozow API credentials
- Enable Ozow for selected modules
- Accept online payments from customers
- Manage Bookings, Beauty Spa, and service
- Handle tax, coupon, and discount calculations

### How to Generate Ozow API Keys?

To integrate Ozow seamlessly into your (Product Name), follow the steps below:

#### Generate API Key:

- Log in to your Ozow account or create one if you don’t have an account yet.
- Obtain comprehensive information about Ozow.
- Proceed to generate your API key by visiting: https://ozow.com/

#### Configure Ozow Gateway in (Product Name):

- Log in to your (Product Name) account with administrator credentials.
- Navigate to the settings page.

#### Set Up Ozow Gateway:

- Scroll down the page until you find the Ozow Gateway option.
- Click on the Ozow Gateway to access its configuration settings.

#### Enter Required Details:

In the Ozow settings, provide the following essential details:

- Site Key
- Private Key
- API Key

- **UI Screenshot:** `ozow-dash1.webp` — ozow ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/ozow-dash/ozow-dash1.webp))

- **UI Screenshot:** `ozow-dash2.webp` — ozow ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/ozow-dash/ozow-dash2.webp))

#### Save Your Settings:

- After entering the necessary details, save the settings to activate the Ozow Payment Gateway within your (Product Name) platform.

This detailed documentation provides an overview of the Ozow Payment Gateway Add-On, its Ozows, and the Add-On process. By integrating Ozow Payment Gateway, businesses in Bahrain can offer their customers a secure and efficient payment experience while streamlining their payment processes.

> [!NOTE]
> Note: The Ozow Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the Ozow Add-On into your WorkDo Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** Across the 5 product screenshots and 2 documentation images, Ozow is configured via a compact form under Payment Settings (nested inside System Settings on the Company side) containing inputs for Site Key, Private Key, and API Key plus an activation toggle. Checkout screens present Ozow alongside other regional gateways as a clean ZAR payment selection tab leading into the bank-selection EFT flow. Notably, WorkDo's documentation text reflects template drift—mentioning 'debit cards' and erroneously citing 'businesses in Bahrain'—signaling a need for clearer South African Instant EFT visual cues and bank-logo trust badges in the UI.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Enter Required Details: | `ozow-dash1.webp` | ozow | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/ozow-dash/ozow-dash1.webp) |
| 2 | Enter Required Details: | `ozow-dash2.webp` | ozow | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/ozow-dash/ozow-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 24 May 2024 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v7.5** (May 13th 2026) [Updated]: Add-on : Ozow Updated
- **v4.2** (May 27th 2024) [Added]: Add-on : Ozow Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Enforce Cryptographic SHA-512 HashCheck Verification on NotifyUrl

Validate every inbound Ozow NotifyUrl webhook by recomputing the lowercase SHA-512 HashCheck using the stored Private Key and cross-checking TransactionId via Ozow's GetTransaction API (using the API Key) before marking any SaaS plan or booking Paid.

### 6.2 [Architecture & API] Add Explicit IsTest Sandbox Flag and BankReference Sanitizer

Ozow settings currently omit a Sandbox/IsTest toggle. Add an explicit IsTest boolean flag and enforce Ozow's strict 20-character alphanumeric BankReference sanitization rule so South African bank statements display clean, traceable invoice numbers.

### 6.3 [Workflow & Automation] Support Ozow Automated Refunds API and PendingInvestigation Polling

Instant EFT cannot be reversed like a card authorization; integrate Ozow's Refund API for cancelled Beauty Spa appointments or LMS drops, and run a scheduled poller for PendingInvestigation transactions caused by intermittent South African banking outages.

### 6.4 [UX & UI] Add ZAR-Only Currency Guard and South African Bank Trust Indicators

Hide or disable Ozow automatically when workspace currency is not ZAR (preventing gateway rejection at checkout), display major South African bank icons (FNB, Standard Bank, Absa, Nedbank, Capitec), and correct misleading Bahrain/debit-card help text.

### 6.5 [Master HRMS Integration] South African Benefit Copay, Training & SARS-Ready ZAR Reconciliation

Connect Ozow Instant EFT in Master HRMS to collect South African tenant HRIS subscriptions, employee training/upskilling copays, or company-store charges in ZAR with automated bank-reference matching into SARS-ready accounting journals.
