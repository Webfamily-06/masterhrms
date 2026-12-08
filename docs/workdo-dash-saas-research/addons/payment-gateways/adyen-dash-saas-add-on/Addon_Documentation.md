# Adyen — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/adyen-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Adyen – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Adyen payment integration in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/adyen-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Adyen |
| **Documented Sections** | 22 |
| **Documentation Word Count** | 785 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Super Admin, LMS |
| **Detected UI Actions** | Generate |

---

## 2. End-to-End Functional Flow Explanation

Administrators log into the Adyen Customer Area (adyen.com), select Sandbox or Live mode, obtain their Merchant Account and Live URL Prefix (required in Live mode), and configure Adyen Mode, Adyen Prefix, and Merchant Account under Super Admin Settings -> Adyen Settings or Company Login -> Settings -> System Settings -> Adyen Settings. At checkout for a plan, booking, spa gift card, or LMS course, Dash SaaS initializes an Adyen Checkout session scoped to the configured Merchant Account and environment, renders Adyen's payment interface for cards or local methods, processes authorization with 3DS2 where applicable, and updates Dash SaaS payment records upon confirmation.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate Adyen and Save Mode, Prefix, Merchant Account, and Keys"] --> B["Create Adyen Checkout Session (/v71/sessions)"]
  B --> C["Render Adyen Web Drop-in (Cards, Bank, Local Methods)"]
  C --> D["Complete 3DS2 or Local Bank Authorization"]
  D --> E["Adyen Sends HMAC-Signed AUTHORISATION Webhook"]
  E --> F{"HMAC Valid and Success True?"}
  F -->|"Accepted"| G["Return accepted Ack and Fulfill Plan, LMS, or Booking"]
  F -->|"Refused"| H["Log Refusal Reason and Display Checkout Error"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Adyen Account Binding | Admin selects Sandbox/Live Mode and enters Adyen Prefix (Live) and Merchant Account in Adyen Settings | Persists mode-scoped Adyen merchant parameters and switches between checkout-test.adyen.com and {prefix}-checkout-live.adyenpayments.com | Displays saved confirmation and surfaces Adyen across enabled checkout screens |
| Checkout Session Initialization | Customer chooses Adyen on a Plan, Booking, Beauty Spa Gift Card, or LMS invoice | Constructs Adyen Checkout request with `merchantAccount`, minor-unit currency value, and returnUrl | Mounts Adyen checkout flow presenting cards and regionally eligible alternative payment methods |
| Authorization & Ledger Settlement | Customer authorizes payment and Adyen returns `Authorised` result with unique `pspReference` | Verifies payment outcome, stores `pspReference` idempotently, and reconciles Dash SaaS order status | Marks order Paid, generates confirmation receipt, and activates booking, course, or subscription |
| Refusal or Missing Live Prefix Error | Adyen refuses card (`Refused` / `CVC Declined`) or Live mode lacks required regional Adyen URL Prefix | Logs Adyen refusalCode / endpoint error without unlocking service or plan | Shows clear checkout error banner and alerts admin if Live endpoint prefix is misconfigured |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Currencies: USD, EUR, GBP, JPY, AUD, CAD, INR, AED, and more

Supported Countries: United States, United Kingdom, Germany, Japan, Australia, Canada, India, United Arab Emirates, and more

### Benefits of Adyen Payment Gateway


#### Enterprise-Grade Transaction Security

Adyen protects every payment with advanced encryption and security protocols, ensuring that all customer data and financial transactions remain fully safe and secure within the WorkDo Dash platform.

#### Wide Range of Payment Methods

From credit and debit cards to bank transfers and alternative payment options, Adyen accommodates diverse customer preferences, making it easier for businesses to serve a broader audience without any payment barriers.

#### Truly Global Payment Reach

Adyen’s extensive international support allows businesses to accept payments from customers across the world, making it an ideal gateway for companies looking to scale beyond their local markets.

#### Frictionless Payment Experience

Adyen delivers a clean and intuitive checkout flow that minimizes disruptions, helping businesses reduce drop-offs and provide customers with a consistently smooth and satisfying payment experience.

#### Dependable Uptime & Support

With reliable infrastructure and responsive customer support, Adyen ensures that payment operations run without interruption, complementing the overall operational stability of the WorkDo Dash platform.

### How to Access Adyen Add-On?

1. Visit the WorkDo Dash Website Go to https://www.workdo.io to access the WorkDo Dash platform.
2. Navigate to Dash SaaS Add-Ons Explore the “Dash SaaS Add-Ons” section on the website to discover available Add-Ons.
3. Discover Adyen Add-On Browse the list of available Add-Ons and find the “Adyen Payment Gateway.”
4. Activate the Add-On Click the “Activate” button next to the Adyen Add-On to enable it for your WorkDo Dash account.

Once activated, Adyen becomes available across supported modules based on permissions and settings.

### How does Adyen Works?

Adyen integration in Dash SaaS enables businesses to accept online payments directly within their platform by connecting their Adyen account through the settings panel. Once integrated, users can offer customers a variety of payment options such as cards, bank transfers, and more, all processed securely via Adyen’s encrypted gateway. Transactions are automatically tracked and recorded within Dash SaaS, providing real-time visibility and simplifying financial management. The integration requires minimal setup and ensures a smooth, reliable, and secure payment experience for both businesses and their customers.

### Super Admin Settings

(Plan Purchase by the Company)

The Super Admin Settings are accessible only to the highest-level administrator. These settings allow the Super Admin to manage company-level subscriptions and payment configurations.

#### Key Capabilities:

- Purchase or upgrade company subscription plans
- Configure Adyen API credentials for plan payments
- Enable or disable Adyen as a payment gateway

#### Configuration Path:

Super Admin Login → Settings → Adyen Settings

### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

Company Settings allow organizations to configure Adyen for receiving payments from customers across multiple modules.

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

Company Login → Settings → System Settings → Adyen Settings

#### Company-Level Capabilities:

- Configure Adyen API credentials
- Enable Adyen for selected modules
- Accept online payments from customers
- Manage Bookings, Beauty Spa, and service
- Handle tax, coupon, and discount calculations

### How to Generate Adyen API Credentials?

To integrate Adyen with WorkDo Dash, obtain API credentials from your Adyen Portal:

#### 1. Generate Adyen Credentials

- To obtain your Adyen login credentials, follow these steps:
- Login Url: https://www.adyen.com/
- Select Mode: Sandbox: For testing. Live: For real transactions.
- You must first generate credentials in your Adyen account:
- Generate API Credentials: https://docs.adyen.com/development-resources/api-credentials/
- You will need: Merchant Account, API Key, Client Key, Prefix(Required only in Live mode)

#### 2. Configure Adyen Gateway In (Product Name)

- Log in to your Dash SaaS account with administrator credentials.
- Navigate to the settings page.

#### 3. Set Up Adyen Gateway

- Scroll down the page until you find the Adyen Gateway option.
- Click on the Adyen Gateway to access its configuration settings.

#### 4. Enter Required Adyen Details

- In the Adyen settings, provide the following essential details
- Adyen Mode: Choose either Sandbox or Live.
- Adyen Prefix: (Required only in Live mode) Enter your Adyen Prefix
- Merchant Account: Enter your unique Adyen Merchant Account.
- Api Key: Enter your Api Key.
- Client Key: Enter your Client Key.

- **UI Screenshot:** `adyen-dash1.webp` — Adyen ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/adyen-dash/adyen-dash1.webp))

- **UI Screenshot:** `adyen-dash2.webp` — Adyen ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/adyen-dash/adyen-dash2.webp))

#### 5. Save Your Settings

- After entering the necessary details, save the settings to activate the Adyen Payment Gateway within your (Product Name) platform.

This detailed documentation overviews Adyen Payment Integration, its benefits, and the integration process. By integrating Adyen, businesses and organizations can offer their customers a secure and flexible payment experience while streamlining their payment processes.

> [!NOTE]
> Note: The Adyen Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the Adyen Add-On into your WorkDo Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** The 5 product images and 2 documentation visuals show a three-field Adyen Settings panel (`Adyen Mode`, `Adyen Prefix`, `Merchant Account`) nested inside System Settings on the Company side. Architectural inspection flags a glaring credential omission in the documented form: Step 4 completely omits `Adyen API Key` (`X-API-Key`), `Client Key` (strictly required by Adyen Web Drop-in), and `Webhook HMAC Key` (required to cryptographically verify Adyen's asynchronous `AUTHORISATION` webhooks)—making production security hardening impossible without expanding the settings form.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 4. Enter Required Adyen Details | `adyen-dash1.webp` | Adyen | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/adyen-dash/adyen-dash1.webp) |
| 2 | 4. Enter Required Adyen Details | `adyen-dash2.webp` | Adyen | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/adyen-dash/adyen-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 15 July 2025 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v7.4** (April 21st 2026) [Updated]: Add-on : Adyen Updated
- **v6.5** (July 14th 2025) [Added]: Add-on : Adyen Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Add Missing API Key, Client Key & Webhook HMAC Key with [accepted] Processor

Expand Adyen Settings immediately to capture encrypted `API Key` (`X-API-Key`), `Client Key` (for Adyen Web Drop-in v5+/v6 PCI SAQ-A), and `Webhook HMAC Key`, verifying HMAC-SHA256 on asynchronous `AUTHORISATION` webhooks and responding with `[accepted]`.

### 6.2 [Architecture & API] Adopt Adyen Sessions API (/v71/sessions) & ISO Currency Minor-Unit Table

Standardize on Adyen Checkout Sessions API (`/v71/sessions`) with an authoritative minor-unit exponent map (`JPY`/`KRW`=0 decimals, `USD`/`EUR`/`GBP`/`AED`=2, `KWD`/`BHD`=3) so multi-currency checkouts never miscalculate amounts by 10x or 100x.

### 6.3 [Workflow & Automation] Enable Adyen Tokenization, Recurring ContAuth & Dispute/Fraud Webhooks

Enable `storePaymentMethodMode` + `shopperInteraction: ContAuth` with Adyen Real-Time Account Updater for uninterrupted SaaS plan renewals, and subscribe to `CHARGEBACK`, `REFUND`, and `NOTIFICATION_OF_FRAUD` webhooks.

### 6.4 [UX & UI] Dynamically Surface Local Methods (iDEAL, Klarna, Bancontact, SEPA, Apple Pay)

Pass customer `countryCode` and `shopperLocale` to Adyen Sessions so Drop-in automatically presents iDEAL (NL), Bancontact (BE), Klarna (EU/US), UPI (IN), and Apple/Google Pay without manual per-country checkout engineering.

### 6.5 [Master HRMS Integration] Global Enterprise Legal-Entity Merchant Account Isolation in Master HRMS

Map Adyen `Merchant Account` codes directly to Master HRMS legal entities so one enterprise Adyen company account handles global HRIS billing, academy fees, and entity-isolated settlement payouts across the US, EU, UK, Japan, India, and UAE.
