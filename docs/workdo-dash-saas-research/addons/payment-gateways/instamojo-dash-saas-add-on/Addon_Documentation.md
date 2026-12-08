# Instamojo — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/instamojo-payment-gateway-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Instamojo – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Instamojo integration in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/instamojo-payment-gateway-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Instamojo |
| **Documented Sections** | 23 |
| **Documentation Word Count** | 678 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Super Admin, LMS |
| **Detected UI Actions** | Generate |

---

## 2. End-to-End Functional Flow Explanation

Administrators activate the Instamojo Add-On, sign up at instamojo.com to obtain their OAuth2 Client ID and Client Secret, and save both fields under Super Admin Settings -> Instamojo Settings or Company Login -> Settings -> Instamojo Settings. When a customer initiates payment for a plan, booking, spa gift card, or LMS course, Dash SaaS exchanges the Client ID and Client Secret for an Instamojo OAuth2 Bearer token, creates an INR payment request link, and directs the payer to Instamojo's UPI/card checkout screen. After payment completion, Instamojo redirects back and notifies Dash SaaS, which verifies the payment ID and marks the plan or service Paid.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate Instamojo and Save Client ID and Client Secret"] --> B["Request OAuth2 Bearer Token from Instamojo"]
  B --> C["Create INR Payment Request via /v2/payment_requests/"]
  C --> D["Customer Pays via UPI, Card, NetBanking, or Wallet"]
  D --> E["Verify payment_id via Instamojo Payments API"]
  E --> F{"Payment Status Credit?"}
  F -->|"Yes"| G["Mark Plan, Booking, LMS, or Spa Gift Card Paid"]
  F -->|"No"| H["Display Decline Notice and Preserve Unpaid Order"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Instamojo OAuth Credential Setup | Admin enters Instamojo Client ID and Client Secret and clicks Save | Persists OAuth2 client credentials in tenant settings and activates Instamojo checkout option | Displays saved toast and exposes Instamojo tab across enabled INR modules |
| Payment Request Link Generation | Customer clicks Pay with Instamojo on a Plan, Booking, Beauty Spa Gift Card, or LMS course | Authenticates via `POST /oauth2/token/` (client_credentials) and creates INR payment request with buyer name, email, phone, and redirect_url | Redirects customer to Instamojo hosted UPI/card/net-banking checkout link |
| Payment Verification & Fulfillment | Customer completes UPI/card payment and returns with `payment_id` and `payment_status=Credit` | Queries Instamojo `/v2/payments/{payment_id}/` server-side to verify `status === true` and exact INR amount | Logs payment transaction in Dash SaaS, marks order Paid, and activates subscription or booking |
| Minimum Amount or OAuth Error | Order is below Instamojo's INR 9 minimum or Client Secret fails OAuth token issuance | Catches HTTP 400/401 from Instamojo API without altering order status | Displays clear payment error alert to user and logs diagnostic detail for admin |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Countries: India

Supported Currencies: INR

### Benefits of Instamojo Payment Gateway


#### Secure & Encrypted Transactions

Instamojo ensures every transaction is protected with advanced encryption and security protocols, giving businesses and their customers complete peace of mind during every payment.

#### Multiple Payment Methods

Customers can choose from a wide range of payment options, including debit/credit cards, net banking, UPI, and wallets, making it convenient for every type of user.

#### Quick & Easy Onboarding

Instamojo requires minimal setup to get started. Businesses can activate the gateway and begin accepting payments within minutes without any complex technical knowledge.

#### Centralized Payment Management

All transactions processed through Instamojo are automatically recorded and tracked within WorkDo Dash, giving businesses real-time visibility into their financial activity across modules.

#### Reliable Performance & Support

Instamojo offers consistent uptime and dependable customer support, ensuring uninterrupted payment operations for businesses running on the WorkDo Dash platform.

### How to Access Instamojo Add-On?

1. Visit the WorkDo Dash WebsiteGo to https://workdo.io/ to access the WorkDo Dash platform.
2. Navigate to Dash SaaS Add-OnsExplore the “Dash SaaS Add-Ons” section on the website to discover available Add-Ons.
3. Discover Instamojo Add-OnBrowse the list of available Add-Ons and find the “Instamojo Payment Gateway.”
4. Activate the Add-OnClick the “Activate” button next to the Instamojo Add-On to enable it for your WorkDo Dash account.

Once activated, Instamojo becomes available across supported modules based on permissions and settings.

### How does Instamojo Works?

Instamojo integration in Dash SaaS enables businesses to accept online payments directly within their platform by connecting their Instamojo account through the settings panel. Once integrated, users can offer customers a variety of payment options such as cards, bank transfers, and more, all processed securely via Instamojo’s encrypted gateway. Transactions are automatically tracked and recorded within Dash SaaS, providing real-time visibility and simplifying financial management. The integration requires minimal setup and ensures a smooth, reliable, and secure payment experience for both businesses and their customers.

### Super Admin Settings

(Plan Purchase by the Company)

The Super Admin Settings are accessible only to the highest-level administrator. These settings allow the Super Admin to manage company-level subscriptions and payment configurations.

#### Key Capabilities:

- Purchase or upgrade company subscription plans
- Configure Instamojo API credentials for plan payments
- Enable or disable Instamojo as a payment gateway

#### Configuration Path:

Super Admin Login → Settings → Instamojo Settings

### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

Company Settings allow organizations to configure Instamojo for receiving payments from customers across multiple modules.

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

Company Login → Settings → Instamojo Settings

#### Company-Level Capabilities:

- Configure Instamojo API credentials
- Enable Instamojo for selected modules
- Accept online payments from customers
- Manage Bookings, Beauty Spa, and service payments
- Handle tax, coupon, and discount calculations

### How to Generate Instamojo API Credentials?

To integrate Instamojo with WorkDo Dash, obtain API credentials from your Instamojo Portal:

#### 1. Register an Account

- Visit the official Instamojo Portal: https://www.instamojo.com/
- Sign up for an account.

#### 2. Access Your API Credentials

- Visit the official Instamojo document to obtain credentials: https://instamojo.zendesk.com/hc/en-us/articles/212214265-How-do-I-get-my-Client-ID-and-Client-Secret

#### 3. Configure Instamojo Gateway in (Product Name):

- Log in to your (Product Name) account with administrator credentials.
- Navigate to the settings page.

#### 4. Set Up Instamojo Gateway:

- Scroll down the page until you find the Instamojo Gateway option.
- Click on the Instamojo Gateway to access its configuration settings.

#### 5. Enter Required Details:

- In the Instamojo settings, provide the following essential details:
- Instamojo Client ID
- Instamojo Client Secret

- **UI Screenshot:** `instamojo-dash1.webp` — Instamojo Payment Gateway ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/instamojo-dash/instamojo-dash1.webp))

- **UI Screenshot:** `instamojo-dash2.webp` — Instamojo Payment Gateway ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/instamojo-dash/instamojo-dash2.webp))

#### 6. Save Your Settings

- After entering the necessary details, save the settings to activate the Instamojo Payment Gateway within your Dash SaaS platform.

This detailed documentation overviews Instamojo Payment Integration, its benefits, and the integration process. By integrating Instamojo, businesses and organizations can offer their customers a secure and flexible payment experience while streamlining their payment processes.

> [!NOTE]
> Note: The Instamojo Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the Instamojo Add-On into your WorkDo Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** With 5 product gallery screenshots and 2 documentation visuals, Instamojo's settings panel features a clean two-input OAuth form (`Instamojo Client ID` and `Instamojo Client Secret`) identical across Super Admin and Company Settings. However, the UI omits two essential production fields: an explicit Sandbox (`test.instamojo.com`) vs Live (`api.instamojo.com`) mode selector and Instamojo's Private Salt field needed to authenticate webhook `mac` HMAC-SHA1 signatures.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 5. Enter Required Details: | `instamojo-dash1.webp` | Instamojo Payment Gateway | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/instamojo-dash/instamojo-dash1.webp) |
| 2 | 5. Enter Required Details: | `instamojo-dash2.webp` | Instamojo Payment Gateway | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/instamojo-dash/instamojo-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 05 July 2024 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v7.4** (April 21st 2026) [Updated]: Add-on : Instamojo Updated
- **v4.4** (July 19th 2024) [Added]: Add-on : Instamojo Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Add Sandbox/Live Toggle and Private Salt Webhook MAC Verification

Introduce an explicit Sandbox (`test.instamojo.com`) vs Production (`api.instamojo.com`) mode switch and a Private Salt input so inbound Instamojo webhooks can be verified via HMAC-SHA1 `mac` signature before crediting any order.

### 6.2 [Architecture & API] Cache OAuth2 Access Tokens with Proactive Expiry Refresh

Instead of requesting a fresh OAuth2 token on every single checkout click (adding latency and risking rate limits), cache the Instamojo Bearer token per tenant in Redis/database cache until 60 seconds prior to `expires_in`.

### 6.3 [Workflow & Automation] Expose In-App Instamojo Refund API & Repeated-Payment Prevention Flags

Always pass `allow_repeated_payments: false` when generating payment requests to stop customers from accidentally paying an invoice twice, and integrate `POST /v2/payments/{id}/refund/` directly into Dash SaaS booking/event cancellation flows.

### 6.4 [UX & UI] Enforce INR Minimum Validation (INR 9+) and Mobile Phone Formatting

Validate that checkout totals meet Instamojo's INR 9 minimum and sanitize Indian 10-digit mobile numbers (`+91`) before API submission so SMS/UPI payment requests never fail with schema validation errors.

### 6.5 [Master HRMS Integration] Indian SMB HRIS Subscription Links & Candidate/Training Fee Collection

Connect Instamojo into Master HRMS for Indian startups and SMBs to send shareable INR payment links for HRIS workspace plans, external academy courses, or assessment fees with automatic GST receipt logging.
