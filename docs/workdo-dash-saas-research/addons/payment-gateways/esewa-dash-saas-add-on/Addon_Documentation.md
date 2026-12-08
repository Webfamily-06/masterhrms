# Esewa — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/esewa-payment-gateway-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | eSewa – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage eSewa payment integration in Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/esewa-payment-gateway-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Esewa |
| **Documented Sections** | 19 |
| **Documentation Word Count** | 554 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Super Admin, LMS |
| **Detected UI Actions** | Generate |

---

## 2. End-to-End Functional Flow Explanation

Administrators activate the eSewa Add-On, obtain their Merchant ID (Product Code) and Secret Key from eSewa's developer documentation (esewa.com.np), and enter them under Super Admin Settings -> eSewa Settings or Company Login -> Settings -> System Settings -> eSewa Settings. When a customer selects eSewa on a plan purchase, booking, spa gift card, or LMS course, Dash SaaS prepares a signed NPR payment form and redirects the payer to eSewa's wallet authentication page. After the user approves via eSewa MPIN/OTP, eSewa redirects back to Dash SaaS with a signed response payload; Dash SaaS verifies transaction authenticity against the Secret Key, updates payment status to Paid, and confirms the booking or plan.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate eSewa and Save Merchant ID and Secret Key"] --> B["Customer Selects eSewa at NPR Checkout"]
  B --> C["Sign ePay v2 Payload with HMAC-SHA256"]
  C --> D["Redirect Payer to eSewa Wallet MPIN Login"]
  D --> E["eSewa Returns Base64 Response to Callback URL"]
  E --> F{"Verify HMAC Signature and Status API?"}
  F -->|"COMPLETE"| G["Confirm Plan, Booking, LMS, or Spa Gift Card"]
  F -->|"Failed or Ambiguous"| H["Leave Order Unpaid and Prompt Retry"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| eSewa Gateway Configuration | Admin inputs eSewa Merchant ID and Secret Key and saves settings | Stores tenant-isolated eSewa credentials and enables eSewa gateway for NPR checkouts | Displays saved confirmation and renders eSewa option across enabled checkout pages |
| Signed Payment Form Dispatch | Customer clicks Pay via eSewa on a Plan, Booking, Beauty Spa Gift Card, or LMS course | Generates unique transaction_uuid and computes HMAC-SHA256 signature over total_amount, transaction_uuid, and product_code using Secret Key | Submits signed form and redirects customer cleanly to eSewa wallet login portal |
| Wallet Confirmation & Verification | Payer completes eSewa wallet OTP and returns to Dash SaaS success callback | Decodes base64 response, validates HMAC signature with Secret Key, and confirms COMPLETE status with eSewa Transaction Status API | Records eSewa ref_id, marks order Paid, and immediately provisions plan or booking |
| Cancelled Wallet Login or Signature Failure | User clicks Cancel on eSewa portal or callback signature fails cryptographic check | Aborts order fulfillment and logs failed/tampered callback attempt | Redirects customer to Dash SaaS checkout with clear error banner and retry button |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported County: Nepal

Supported Currency: Nepalese Rupee (NPR)

### Benefits of eSewa Payment Gateway


#### Greater Accessibility for Nepali Users

By integrating eSewa into WorkDo Dash, businesses can directly cater to users in Nepal who prefer transacting through their trusted local payment method. This not only improves the experience for existing customers but also helps businesses tap into new markets and expand their reach within the region.

#### Safe & Trustworthy Transactions

eSewa is built with strong encryption and multi-layered security protocols that protect sensitive financial data throughout every transaction. Customers can complete payments with full confidence, knowing their information is secure, which in turn builds long-term trust and loyalty toward the platform.

### How to Access eSewa Add-On?

1. Visit WorkDo Website Head over to https://workdo.io/ and explore the extensive range of Dash SaaS Add-Ons.
2. Discover eSewa Navigate to the “Dash SaaS Add-Ons” section and locate the “eSewa Add-On.”
3. Activate the Add-On Click the “Activate” button next to the eSewa Add-On to enable it for your WorkDo Dash account. Once activated, eSewa becomes available across supported modules based on permissions and settings.

### Super Admin Settings

(Plan Purchase by the Company)

The Super Admin Settings are accessible only to the highest-level administrator. These settings allow the Super Admin to manage company-level subscriptions and payment configurations.

#### Key Capabilities:

- Purchase or upgrade company subscription plans
- Configure eSewa API credentials for plan payments
- Enable or disable eSewa as a payment gateway

#### Configuration Path:

Super Admin Login → Settings → eSewa Settings

### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

Company Settings allow organizations to configure eSewa for receiving payments from customers across multiple modules.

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

Company Login → Settings → System Settings → eSewa Settings

#### Company-Level Capabilities:

- Configure eSewa API credentials
- Enable eSewa for selected modules
- Accept online payments from customers
- Manage Bookings, Beauty Spa, and service
- Handle tax, coupon, and discount calculations

### How to Generate eSewa API Keys?

To integrate eSewa seamlessly into your (Product Name), follow the steps below:

#### 1. Generate API Key:

- Generate your API key by visiting the eSewa API documentation: https://esewa.com.np/

#### 2. Configure eSewa Gateway in Dash SaaS :

- Log in to your Dash Saas account with administrator credentials.
- Navigate to the settings page.

#### 3. Access Payment Settings:

- Within the settings page, locate and select the “Payment Settings” option.

#### 4. Set Up eSewa Gateway:

- Scroll down the page until you find the eSewa Gateway option.
- Click on the eSewa Gateway to access its configuration settings.

#### 5. Enter Required Details:

In the settings, provide the following essential details:

- Merchant ID: Enter your eSewa Merchant ID.
- Secret Key: Enter your eSewa Secret key.

- **UI Screenshot:** `esewa-dash1.webp` — esewa ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/esewa-dash/esewa-dash1.webp))

- **UI Screenshot:** `esewa-dash2.webp` — esewa ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/esewa-dash/esewa-dash2.webp))

#### 6. Save Your Settings:

- After entering the necessary details, save the settings to activate the eSewa Payment Gateway within your Dash Saas platform.

This detailed documentation provides an overview of eSewa Payment Integration, its benefits, and the integration process. By integrating eSewa, businesses and organizations can offer their customers a secure and flexible payment experience while streamlining their payment processes.

> [!NOTE]
> Note: The eSewa Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the eSewa Add-On into your WorkDo Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** Based on the 5 product screenshots and 2 documentation visuals, eSewa presents a minimal two-input settings card (Merchant ID and Secret Key) located at Settings -> eSewa Settings (Super Admin) and Settings -> System Settings -> eSewa Settings (Company). Notably, the configuration UI omits an explicit Sandbox (`rc-epay.esewa.com.np`) vs Production (`epay.esewa.com.np`) mode toggle, making safe UAT testing against eSewa's `EPAYTEST` product code ambiguous without manual endpoint adjustments.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 5. Enter Required Details: | `esewa-dash1.webp` | esewa | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/esewa-dash/esewa-dash1.webp) |
| 2 | 5. Enter Required Details: | `esewa-dash2.webp` | esewa | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/esewa-dash/esewa-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 05 July 2024 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v7.4** (April 21st 2026) [Updated]: Add-on : Esewa Updated
- **v4.4** (July 19th 2024) [Added]: Add-on : Esewa Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Add Explicit Sandbox vs Production Mode Toggle for eSewa ePay v2

Add a Sandbox/Live selector switching automatically between `rc-epay.esewa.com.np` and `epay.esewa.com.np`, and align labels clearly (`Product Code / Merchant ID` and `HMAC Secret Key`) to match eSewa ePay v2 specifications.

### 6.2 [Security & Compliance] Mandate Server-Side eSewa Transaction Status Check Beyond Base64 Callback

Never trust browser redirect parameters alone. After verifying the HMAC-SHA256 signature on the decoded base64 response, invoke eSewa's server-side `/api/epay/transaction/status/` endpoint checking `product_code`, `total_amount`, and `status === 'COMPLETE'`.

### 6.3 [Workflow & Automation] Enforce Strict UUID Uniqueness & Reconcile Dropped Mobile Wallet Returns

Guarantee globally unique `transaction_uuid` values per retry attempt (eSewa rejects duplicate UUIDs) and run a scheduled status-check job for `AMBIGUOUS` or browser-dropped wallet payments so completed NPR debits never go uncredited.

### 6.4 [UX & UI] Enforce NPR Currency Guard & Itemized Tax/Service Charge Math

Restrict eSewa checkout visibility to NPR workspaces and ensure `amount + tax_amount + product_service_charge + product_delivery_charge === total_amount` strictly to prevent eSewa signature rejections on discounted or taxed bookings.

### 6.5 [Master HRMS Integration] Nepali Employee Welfare, Training & Canteen Wallet Collections

Integrate eSewa ePay v2 into Master HRMS for Nepali employers to collect employee certification/LMS fees, corporate event registrations, and optional cafeteria/welfare settlements directly into NPR accounting ledgers.
