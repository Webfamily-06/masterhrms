# PhonePe — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/phonepe-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | PhonePe – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to accept and manage PhonePe payments in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/phonepe-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=PhonePe |
| **Documented Sections** | 13 |
| **Documentation Word Count** | 665 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Retainer, Super Admin, LMS |
| **Detected UI Actions** | Generate |

---

## 2. End-to-End Functional Flow Explanation

Administrators purchase and activate the PhonePe Add-On and onboard their business account at business.phonepe.com. In Dash SaaS Payment Settings -> PhonePe Gateway (Super Admin or Company scope), they select PhonePe Mode (Sandbox or Live), enter Client ID and Client Secret (reflecting PhonePe's v2 OAuth client-credentials flow, though Step 1 of the doc still references legacy MID and Salt Key), and save. At checkout for a plan, retainer, booking, LMS course, or Beauty Spa Gift Card, Dash SaaS acquires an auth token / initiates a PhonePe pay session, presents UPI/card/wallet checkout, verifies payment completion via PhonePe's Status API/callback, and confirms the order in real time.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate PhonePe Add-On"] --> B["Configure Sandbox/Live Mode, Client ID & Client Secret"]
  B --> C["User Initiates Plan, Retainer, Booking, LMS, or Spa Gift Card"]
  C --> D["Dash SaaS Authenticates with PhonePe OAuth & Creates Pay Request"]
  D --> E["Customer Completes UPI Intent/QR, PhonePe Wallet, Card, or Net Banking"]
  E --> F{"PhonePe Order Status API Verification"}
  F -->|"COMPLETED / PAYMENT_SUCCESS"| G["Update Dash Dashboard Ledger & Confirm Plan or Service"]
  F -->|"PENDING / FAILED"| H["Hold Entitlement & Trigger Status Recheck or Retry"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| PhonePe Credential Configuration | Admin selects Sandbox or Live mode, inputs Client ID and Client Secret, and clicks Save | Stores PhonePe OAuth credentials and binds Sandbox (api-preprod.phonepe.com) or Production endpoints | Displays saved confirmation and activates PhonePe on eligible checkout screens |
| UPI / Checkout Session Creation | Customer chooses PhonePe on a Plan, Retainer, Booking, LMS course, or Beauty Spa Gift Card | Converts amount to paise (x100), requests PhonePe OAuth bearer token (v2) or signed payload, and generates checkout redirect/iframe URL | Launches PhonePe Standard Checkout displaying UPI QR, UPI app intent, PhonePe Wallet, cards, and net banking |
| Status Reconciliation & Confirmation | Customer approves UPI PIN in PhonePe/GPay/Paytm and browser returns to callback URL | Calls PhonePe Order Status API with merchantOrderId to confirm COMPLETED status and verify exact paise amount | Marks transaction Paid, activates subscription plan or confirms booking/Gift Card, and populates payment history report |
| UPI Timeout / Pending Bank Response | NPCI UPI switch delays confirmation or customer rejects UPI collect request | Receives PENDING or FAILED state and withholds service activation until terminal status is verified | Displays pending/failed banner instructing buyer to check status or retry |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Country: India, United Arab Emirates, Singapore, Sri Lanka

Supported Currencies: INR, AED, SGD, LKR

### Benefits of PhonePe Payment Gateway

- Seamless Checkout Experience: By integrating PhonePe’s secure payment gateway, we offer users a seamless checkout experience, reducing friction in the payment process and improving overall user satisfaction.
- Reliability and Security: PhonePe’s robust security measures ensure that transactions are safe and secure, providing peace of mind to both businesses and customers. This reliability helps build trust and credibility in our platform.
- Convenience: With PhonePe integration, users can make payments directly on our website, eliminating the need for third-party platforms or redirects. This convenience enhances user experience and encourages repeat transactions.
- Multiple Payment Options: PhonePe supports a wide range of payment methods including UPI, credit/debit cards, wallets, and net banking. This flexibility allows users to choose their preferred payment mode, improving conversion rates and customer satisfaction.
- Real-Time Transaction Updates: PhonePe provides instant payment confirmations and real-time transaction status updates. This helps streamline backend processes like order fulfillment, reduces delays, and enhances operational efficiency.

### How to Access the PhonePe Add-On?

Visit the WorkDo Dash website: Go to https://workdo.io/ to access the WorkDo Dash platform.

Navigate to Dash SaaS Add-Ons: Explore the “Dash SaaS Add-Ons” section on the website to discover available Add-Ons.

Discover PhonePe Add-On: Browse the list of available Add-Ons and find the “PhonePe Payment Gateway”

Activate the Add-On: Click the “Activate” button next to the PhonePe Add-On to enable it for your WorkDo Dash account.

### How does PhonePe Work?

PhonePe serves as a versatile payment gateway by seamlessly integrating with your online platform. Customers are empowered to select their preferred payment method, and PhonePe handles the payment transaction with a strong emphasis on security and reliability. The platform features a user-friendly interface and is supported by a responsive customer service team, delivering a dependable and hassle-free payment experience, which makes it a trusted choice for merchants and customers alike.

### Super Admin Settings

(Plan Purchase by the Company)

The “Super Admin Settings” are typically accessible to the highest-level administrator or super administrator within a software platform or system. These settings allow the super admin to manage various aspects of the company’s usage and subscription plans. This may include:

- Purchasing or upgrading subscription plans for the entire company.

### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

“Company Settings” in the context of retainers, and payments refers to the configuration options available to a company or organization for managing financial transactions. These settings may include:

- Setting up payment gateways for accepting payments from clients or customers.
- Defining retainer or deposit policies for services or products.
- Managing tax settings and compliance.
- Setting payment terms and conditions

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

### How to Generate the API Key?


#### 1. Generate API Key

- To integrate PhonePe, follow these steps to get the credentials:
- Register on https://business.phonepe.com/login

After approval:

- Get your Merchant ID (MID).
- Get Salt Key.
- Get test/production API endpoint URLs.

#### 2. Configure PhonePe Gateway:

- Log in to your account with administrator credentials.
- Navigate to the settings page.

#### 3. Set Up PhonePe Gateway:

- Scroll down the page until you find the PhonePe Gateway option.
- Click on the PhonePe Gateway to access its configuration settings.

#### 4. Enter Required Details:

In the settings, provide the following essential details:

- PhonePe Mode (Sandbox or Live)
- Client ID
- Client Secret

- **UI Screenshot:** `phonepe-dash1.webp` — phonepe ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/phonepe-dash/phonepe-dash1.webp))

- **UI Screenshot:** `phonepe-dash2.webp` — phonepe ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/phonepe-dash/phonepe-dash2.webp))

#### 5. Save Your Settings:

- After entering the necessary details, save the settings to activate the PhonePe Payment Gateway within your platform.
- This detailed documentation overviews PhonePe Payment Integration, its benefits, and the integration process. By integrating PhonePe, businesses and organizations can offer their customers a secure and flexible payment experience while streamlining their payment processes.

> [!NOTE]
> Note: The PhonePe Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the PhonePe Add-On into your WorkDo Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** With 5 product screenshots and 2 doc images, PhonePe Settings presents Mode (Sandbox/Live), Client ID, and Client Secret fields. Notably, there is an internal documentation contradiction: Step 1 instructs merchants to collect Merchant ID (MID), Salt Key, and API endpoint URLs (PhonePe PG v1), whereas Step 4's form asks for Client ID and Client Secret (PhonePe PG v2 OAuth)—an artifact of PhonePe's 2024–2025 API v2 migration that omits Client Version and Webhook Username/Password.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 4. Enter Required Details: | `phonepe-dash1.webp` | phonepe | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/phonepe-dash/phonepe-dash1.webp) |
| 2 | 4. Enter Required Details: | `phonepe-dash2.webp` | phonepe | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/phonepe-dash/phonepe-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 01 January 2024 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 2
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v3.3** (January 11th 2024) [Added]: Add-on : PhonePe Payment Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Resolve PhonePe PG v1 vs. v2 Credential Mismatch & Add Client Version Field

PhonePe PG v2 OAuth strictly requires `client_id`, `client_secret`, AND `client_version` to mint bearer tokens; add the missing Client Version input, reconcile Step 1 documentation away from deprecated MID/Salt Key instructions, and cache OAuth tokens until expiry.

### 6.2 [Security & Compliance] Implement PhonePe v2 S2S Callback SHA-256 Authorization Verification

Add Webhook Username and Password fields in PhonePe Settings and validate the `Authorization: SHA256(username:password)` header on PhonePe server-to-server callbacks to reconcile delayed NPCI UPI transactions safely.

### 6.3 [Workflow & Automation] Add Scheduled Reconciliation Poller for UPI PENDING Transactions & Refund API

Follow PhonePe's mandated reconciliation schedule (polling Order Status API at 20s, 30s, 60s, and 5m intervals for PENDING UPI payments) and wire PhonePe's v2 Refund API for Beauty Spa/Booking cancellations.

### 6.4 [UX & UI] Embed PhonePe PayPage iFrame Modal & Clarify UPI International Corridors

Use PhonePe's PayPage JS iFrame (`window.PhonePeCheckout.transact`) to keep users inside Dash SaaS as promised by the 'Convenience' doc claim, and add clear UPI International eligibility notices for AED/SGD/LKR.

### 6.5 [Master HRMS Integration] Auto-Tag UPI Merchant UTRs & Support PhonePe UPI AutoPay for HRMS SaaS Billing

In Master HRMS, persist PhonePe transactionId and NPCI UTR numbers into GST accounting journals and enable PhonePe Recurring/AutoPay mandates for automated monthly HR SaaS plan renewals.
