# Fatora — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/fatora-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Fatora – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Fatora integration in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/fatora-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Fatora |
| **Documented Sections** | 14 |
| **Documentation Word Count** | 700 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Retainer, Super Admin, LMS |
| **Detected UI Actions** | Generate |

---

## 2. End-to-End Functional Flow Explanation

Administrators purchase and activate the Fatora Add-On (introduced v4.4, updated v5.7 and v8.2), register a developer/merchant account at fatora.io/en to generate their API Key, and paste the Fatora API Key under Settings -> Payment Settings -> Fatora Gateway in Super Admin or Company Settings. When a tenant purchases a subscription plan or a customer checks out a retainer, booking, LMS course, or Beauty Spa Gift Card, Dash SaaS calls Fatora's Checkout API with the API Key, redirects the customer to Fatora's hosted payment page, verifies transaction confirmation via Fatora's verify endpoint upon return, and updates Dash SaaS payment and booking records automatically.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate Fatora Add-On"] --> B["Enter Fatora API Key in Super Admin or Company Payment Settings"]
  B --> C["User Initiates Plan, Retainer, Booking, LMS, or Spa Gift Card"]
  C --> D["Dash SaaS Calls Fatora Checkout API with API Key & Order Ref"]
  D --> E["Redirect Customer to Fatora Hosted Payment Page"]
  E --> F["Backend Verifies Payment via Fatora Verify API on Callback"]
  F -->|"SUCCESS"| G["Reconcile Dash Order/Retainer & Activate Plan or Booking"]
  F -->|"FAILED / CANCELLED"| H["Keep Order Unpaid & Display Fatora Checkout Error"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Fatora API Key Configuration | Admin enters Fatora API Key in Payment Settings and clicks Save | Stores api_key header credential scoped to Super Admin or Company tenant and activates Fatora | Displays saved confirmation and reveals Fatora as a checkout option across enabled modules |
| Hosted Checkout Generation | Customer chooses Fatora on a Plan, Retainer, Booking, LMS course, or Beauty Spa Gift Card | Sends POST /v1/payments/checkout with amount, currency, order_id, client details, success_url, and failure_url | Redirects buyer to Fatora hosted payment URL supporting cards and regional Qatari/GCC methods |
| Verify API Reconciliation | Fatora completes charge and redirects customer to success_url with transaction_id and order_id | Calls Fatora POST /v1/payments/verify with api_key to confirm status === 'SUCCESS' and verify settled amount | Marks Dash SaaS order/retainer Paid, unlocks subscription or booking/Gift Card, and logs Fatora transaction ID |
| Failure Redirect | Customer cancels or card fails 3DS and Fatora routes to failure_url | Logs failed response code without modifying subscription or booking status | Displays clear payment failure message with option to retry |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Country: United States of America (USA), Germany, France, Netherlands, United Kingdom, Australia, Malaysia, Turkey, United Arab Emirates (UAE), Qatar, Saudi Arabia, Kuwait, Bahrain, Oman

Supported Currency: USD, EUR, AUD, MYR, and TRY

### Benefits of Fatora Payment Gateway

Secure Transactions: Fatora uses encrypted technology and fraud prevention systems to ensure safe and secure transactions, giving both merchants and customers peace of mind.

Multiple Payment Methods: Customers can pay using mobile money (EcoCash, OneMoney), Visa/Mastercard, Zimswitch, PayGo, InnBucks, and more, offering flexibility and convenience for various user preferences.

Automatic Payment Reconciliation: Payment statuses are automatically updated in systems like Dash SaaS, minimizing manual intervention and reducing administrative overhead.

Real-Time Payment Processing: Transactions are processed instantly, enabling fast payment confirmation and reducing delays in order fulfillment or service delivery.

### How to Access Fatora Add-On?

Ready to enhance your online payment capabilities with Fatora? Follow these simple steps to get started:

Visit WorkDo Website: Head over to https://workdo.io/ and explore the extensive range of Dash SaaS Add-Ons.

Discover Fatora: Navigate to the “Dash SaaS Add-Ons” section and locate the “Fatora Add-On”.

Activate the Add-On: Click the “Activate” button next to the Fatora Add-On to enable it for your WorkDo Dash account.

### How Does Fatora Work?

Fatora integrates with Dash SaaS to streamline online payment processing for businesses, particularly in the Middle East. By activating the Fatora Add-On and configuring API credentials, administrators can accept various payment methods, including credit/debit cards and mobile money. This integration supports both recurring subscription payments and one-time transactions, such as invoices and retainers, ensuring a seamless payment experience for users. Fatora’s robust security features, including PCI DSS compliance and advanced fraud protection, safeguard all transactions, while its intuitive interface simplifies payment management for businesses and customers alike.

### Super Admin Settings

(Plan Purchase by the Company)

The “Super Admin Settings” are typically accessible to the highest-level administrator or super administrator within a software platform or system. These settings allow the super admin to manage various aspects of the company’s usage and subscription plans. This may include:

- Purchasing or upgrading subscription plans for the entire company.

### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

Company Settings allow organizations to configure Fatora for receiving payments from customers across multiple modules.

- Setting up payment gateways for accepting payments from clients or customers.
- Defining retainer or deposit policies for services or products.
- Managing tax settings and compliance.
- Setting payment terms and conditions
- This Payment Gateway Supports

#### Supported Modules Include:

- Plans
- Bookings
- Beauty Spa Management
- LMS Course Purchases
- Laundry Management
- Event Management
- Parking Slot Bookings
- Hotel & Room Management (Holidayz)
- More+

### How to Generate a Key


#### 1. Generate API Key

To integrate Fatora with WorkDo Dash, you need to obtain API credentials from Fatora’s developer portal. Follow these steps:

1. Register a Developer Account

- Visit the official Fatora Portal: https://Fatora.io/en

2. Access Your Sandbox Credentials

- After logging in, you will be redirected to the Developer Portal Dashboard.
- From the sidebar, click on “Integration” — this will display your Fatora API key.
- No additional setup is required, as the dashboard automatically provides your sandbox credentials.

> [!NOTE]
> Note: Fatora’s sandbox environment provides API credentials for basic integration testing, but it may not fully simulate real payment behavior (e.g., QR code scanning or real transaction confirmation).

#### 2. Configure Fatora Gateway:

- Log in to your account with administrator credentials.
- Navigate to the settings page.

#### 3. Access Payment Settings:

- Within the settings page, locate and select the “Payment Settings” option.

#### 4. Set Up Fatora Gateway:

- Scroll down the page until you find the Fatora Gateway option.
- Click on the Patnow Gateway to access its configuration settings.

#### 5. Enter Required Details:

- In the settings, provide the following essential details:
- Fatora API Key:

- **UI Screenshot:** `fatora-dash1.webp` — fatora ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fatora-dash/fatora-dash1.webp))

- **UI Screenshot:** `fatora-dash2.webp` — fatora ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fatora-dash/fatora-dash2.webp))

#### 6. Save Your Settings:

- After entering the necessary details, save the settings to activate the Fatora Payment Gateway within your platform.

This process will enable you to seamlessly integrate Fatora as a payment gateway, allowing your users to make secure and efficient online payments in various cryptocurrencies.

> [!NOTE]
> Note: The Fatora Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the Fatora Add-On into your Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** Illustrated across 5 product screenshots and 2 documentation images, Fatora Settings contains only a single Fatora API Key field without a Sandbox/Live mode toggle. Notably, Fatora's vendor documentation suffers from severe copy-paste contamination—omitting QAR (Qatari Riyal) from Supported Currencies despite the SEO headline 'for Qatari Business', erroneously listing Zimbabwean methods ('EcoCash, OneMoney, Zimswitch, PayGo, InnBucks'), naming the UI 'Patnow Gateway', and closing with 'payments in various cryptocurrencies'.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 5. Enter Required Details: | `fatora-dash1.webp` | fatora | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fatora-dash/fatora-dash1.webp) |
| 2 | 5. Enter Required Details: | `fatora-dash2.webp` | fatora | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fatora-dash/fatora-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 15 July 2024 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v5.7** (January 10th 2025) [Updated]: Add-on : Fatora Updated
- **v4.4** (July 19th 2024) [Added]: Add-on : Fatora Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [UX & UI] Add Native QAR (Qatari Riyal) & NAPS/QPay Support Plus Scrub Erroneous Copy

Explicitly add QAR (plus SAR/AED/KWD/BHD/OMR) to supported currency validators so Qatari merchants can bill in QAR via NAPS/QPay and Apple Pay, and remove copy-pasted Zimbabwean EcoCash/Zimswitch/Patnow/cryptocurrency text from docs and UI labels.

### 6.2 [Architecture & API] Introduce Explicit Test/Live Mode Switch & Server-Side Verify Guardrails

Fatora uses distinct test API keys vs. production keys; add separate Sandbox and Live API Key fields with an environment selector and enforce mandatory /v1/payments/verify server checks before activating plans.

### 6.3 [Security & Compliance] Add Fatora Webhook Listener & Secret Header Validation for Dropped Redirects

Register a server-to-server Fatora webhook callback to finalize transactions asynchronously whenever mobile browsers drop the success_url redirect after 3DS OTP.

### 6.4 [Workflow & Automation] Integrate Fatora Refund API & Recurring Payment Links

Wire Fatora's refund endpoint into Dash SaaS Bookings/Spa orders for one-click cancellations and leverage Fatora's recurring invoice links for Qatari SaaS plan renewals.

### 6.5 [Master HRMS Integration] Tie QAR Payment Proofs to Qatari WPS Treasury & Bilingual Arabic/English Receipts

In Master HRMS for Qatari firms, generate bilingual Arabic/English receipts stamped with Fatora payment IDs and feed QAR cash inflows into treasury dashboards aligned with QCB Wage Protection System (WPS) payroll liquidity.
