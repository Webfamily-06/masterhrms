# Paiement Pro — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/paiement-pro-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Paiement Pro – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Paiement Pro payment integration in Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/paiement-pro-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=PaiementPro |
| **Documented Sections** | 22 |
| **Documentation Word Count** | 697 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Super Admin, LMS |
| **Detected UI Actions** | Generate |

---

## 2. End-to-End Functional Flow Explanation

Administrators activate the Paiement Pro Add-On, retrieve their Merchant ID from their Paiement Pro account dashboard, and save it under Super Admin Settings -> Paiement PRO Settings or Company Login -> Settings -> Paiement PRO Settings. At checkout for a plan, booking, spa gift card, or LMS course, Dash SaaS initializes a Paiement Pro payment session using the Merchant ID and redirects the customer to select their preferred payment channel (such as Mobile Money or Visa/Mastercard). After the customer completes authorization, Paiement Pro dispatches a notification callback and returns the user to Dash SaaS, which records the payment and confirms the underlying order.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate Paiement Pro Add-On"] --> B["Enter Merchant ID in Paiement PRO Settings"]
  B --> C["Customer Selects Paiement Pro at Checkout"]
  C --> D["Initialize Session via Paiement Pro initTransact"]
  D --> E["Redirect Payer to Mobile Money or Card Processing Page"]
  E --> F{"Paiement Pro Notification Callback Success?"}
  F -->|"ResponseCode 0"| G["Mark Plan, Booking, LMS, or Gift Card Paid"]
  F -->|"Non-Zero Error"| H["Keep Order Pending and Display Failure Notice"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Merchant ID Configuration | Admin inputs Paiement Pro Merchant ID and clicks Save in Payment Settings | Persists Merchant ID for the active Super Admin or Company tenant and activates gateway visibility | Displays confirmation alert and adds Paiement Pro tab to checkout modals |
| Session Initialization | Customer clicks Pay via Paiement Pro on a Plan, Booking, Beauty Spa Gift Card, or LMS course | Calls Paiement Pro initTransact service with merchantId, amount, referenceNumber, returnURL, and notificationURL | Receives sessionid and redirects customer to Paiement Pro hosted payment page |
| Payment Channel Completion | Customer completes Mobile Money OTP or card payment and Paiement Pro calls notificationURL | Parses responsecode and referenceNumber, reconciles order amount, and updates payment status | Marks order Paid, unlocks subscription or booking, and displays confirmation on returnURL |
| Failed Session or Declined Transfer | Paiement Pro returns non-zero responsecode or session initialization fails due to invalid Merchant ID | Logs error response without activating plan or booking reservation | Redirects user back to Dash SaaS with retry prompt and failure toast |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Countries: United States, United Kingdom, Canada, Australia, Germany, France, Spain, Italy, Netherlands, Switzerland.

Supported Currencies USD, EUR, GBP, CAD, AUD, CHF, JPY, NZD, SGD, HKD.

### Benefits of Paiement PRO Payment Gateway:


#### Strong Transaction Security

Paiement PRO places security at the forefront of every transaction, employing robust protective measures to ensure that all online payments are processed safely and reliably for both merchants and their customers.

#### Versatile Payment Method Support

Paiement PRO supports multiple payment methods, allowing customers to choose the most convenient way to pay.

#### Broad Global Reach

With support across multiple countries and currencies, Paiement PRO enables businesses to cater to a diverse and internationally distributed customer base, expanding their market presence without geographical limitations.

#### Seamless Integration & Reliable Experience

Paiement PRO offers a smooth and straightforward integration process backed by a user-friendly interface and dependable customer support, ensuring a consistently pleasant and efficient payment experience for all users.

### How Paiement PRO Works?

Paiement PRO seamlessly integrates into the WorkDo Dash SaaS ecosystem, serving businesses worldwide with its versatile payment solutions. Designed to meet the needs of diverse industries and regions, Paiement PRO ensures secure online transactions for businesses of all sizes. Whether accepting payments through websites, mobile apps, or other platforms, Paiement PRO offers a reliable payment gateway that supports various currencies and payment methods, facilitating smooth transactions for businesses globally.

### How to Access Paiement Pro Add-On?

1. Visit the WorkDo Dash Website:Go to https://workdo.io/ to access the WorkDo Dash platform.
2. Navigate to Dash SaaS Add-Ons:Explore the “Dash SaaS Add-Ons” section to view all available integrations.
3. Discover Paiement PRO Add-On:Browse the Add-Ons list and locate “Paiement PRO Payment Gateway.”
4. Activate the Add-On:Click on the Activate button to enable Paiement PRO for your WorkDo Dash account.

Once activated, Paiement PRO becomes available across supported modules based on permissions and settings.

### Super Admin Settings

(Plan Purchase by the Company)

The Super Admin Settings are accessible only to the highest-level administrator. These settings allow the Super Admin to manage company-level subscriptions and payment configurations.

#### Key Capabilities:

- Purchase or upgrade company subscription plans
- Configure Paiement PRO credentials for plan payments
- Enable or disable Paiement PRO as a payment gateway

#### Configuration Path:

Super Admin Login → Settings → Paiement PRO Settings

### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

Company Settings allow organizations to configure Paiement PRO for receiving payments from customers across multiple modules.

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

Company Login → Settings → Paiement PRO Settings

#### Company-Level Capabilities:

- Configure Paiement PRO credentials
- Enable Paiement PRO for selected modules
- Accept online payments from customers
- Manage Bookings, Beauty Spa, and service
- Handle tax, coupon, and discount calculations

### How to Generate the API Key?


#### 1. Generate API Key:

- Log in to your Paiement PRO space and navigate to Account Settings, Profile, or API/access keys. Many payment platforms display your Merchant ID right there

#### 2. Configure Paiement PRO Gateway in (Product Name):

- Log in to your (Product Name) account with administrator credentials.
- Navigate to the settings page.

#### 3. Access Payment Settings

- Within the settings page, locate and select the “Paiement PRO” option.

#### 4. Set Up Paiement PRO Gateway:

- Scroll down the page until you find the Paiement PRO Gateway option.
- Click on the Paiement PRO Gateway to access its configuration settings.

#### 5. Enter Required Details:

In the settings, provide the following essential details:

- Merchant ID

- **UI Screenshot:** `paiement-pro-dash1.webp` — paiement ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/paiement-pro-dash/paiement-pro-dash1.webp))

- **UI Screenshot:** `paiement-pro-dash2.webp` — paiement ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/paiement-pro-dash/paiement-pro-dash2.webp))

#### 6. Save Your Settings:

- After entering the necessary details, save the settings to activate the Paiement PRO Payment Gateway within your (Product Name) platform.

By following these steps, you can seamlessly integrate Paiement PRO into your Dash SaaS platform, providing a secure and reliable payment gateway for online transactions. The Paiement PRO Integration Add-On is a valuable feature, offering enhanced payment processing capabilities for Dash SaaS users. For further assistance, refer to the provided documentation or reach out to Paiement PRO’s support team.

> [!NOTE]
> Note: The Paiement PRO Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the Paiement PRO Add-On into your WorkDo Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** The 5 product images and 2 documentation visuals show an ultra-minimal configuration form containing only a Merchant ID field and enable toggle under Settings -> Paiement PRO Settings, paired with standard hosted checkout handoff screens. A major documentation discrepancy stands out: while the SEO heading correctly identifies Paiement Pro as a West African gateway, the Overview text mistakenly lists Western countries (US, UK, Germany, Switzerland) and currencies (USD, EUR, GBP, JPY, etc.) while omitting XOF—indicating the UI also lacks regional currency and channel-selection controls.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 5. Enter Required Details: | `paiement-pro-dash1.webp` | paiement | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/paiement-pro-dash/paiement-pro-dash1.webp) |
| 2 | 5. Enter Required Details: | `paiement-pro-dash2.webp` | paiement | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/paiement-pro-dash/paiement-pro-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 12 March 2024 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v7.5** (May 13th 2026) [Updated]: Add-on : Paiement Pro Updated
- **v3.7** (March 15th 2024) [Added]: Add-on : Paiement Pro Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Add Cryptographic Hashcode Verification and Server-Side Status Inquiry

Relying solely on a public Merchant ID leaves `notificationURL` callbacks vulnerable to forged payment confirmations. Require Paiement Pro's `hashcode` / signature verification and perform a server-side transaction verification query before marking any order Paid.

### 6.2 [Architecture & API] Correct XOF Currency Matrix and Expose Channel Selector (OMCI/MOMO/FLOOZ/CARD)

Align the gateway metadata with Paiement Pro's actual West African footprint by natively supporting XOF (CFA Franc, zero decimals) and allowing admins or payers to pre-select Paiement Pro channels (`OMCIV2`, `MOMOCI`, `FLOOZ`, `WAVECI`, `CARD`).

### 6.3 [Workflow & Automation] Add Sandbox vs Production Endpoint Toggle and Timeout Reconciliation

Add an explicit Sandbox/Production mode switch (preventing test transactions from hitting live merchant accounts) and run a scheduled reconciliation sweep for abandoned Mobile Money sessions where the user closed the browser before returning.

### 6.4 [UX & UI] Display Explicit Francophone/English Mobile Money Instructions at Checkout

Present clear localized instructions (French/English) with USSD dial codes and telecom provider logos before redirecting to Paiement Pro so West African payers experience fewer OTP timeouts.

### 6.5 [Master HRMS Integration] Ivory Coast & UEMOA Subsidiary Billing and Employee Service Collections

Integrate Paiement Pro into Master HRMS for Ivory Coast and West African HR entities to handle tenant HRIS billing, employee training/certification payments via Orange/MTN/Wave Mobile Money, and automatic XOF accounting journal posting.
