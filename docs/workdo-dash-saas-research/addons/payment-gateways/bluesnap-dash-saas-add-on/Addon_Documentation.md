# BlueSnap — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/bluesnap-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | BlueSnap – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage BlueSnap integration in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/bluesnap-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=BlueSnap |
| **Documented Sections** | 26 |
| **Documentation Word Count** | 855 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Super Admin, LMS |
| **Detected UI Actions** | Generate |

---

## 2. End-to-End Functional Flow Explanation

Administrators register a BlueSnap merchant account (bluesnap.com), generate API Username and API Password credentials under Settings -> API Settings, configure Notify URL (IPN) and Return URL in the BlueSnap dashboard, and enter Mode, Auth Key, and Password under Super Admin Settings -> BlueSnap Settings or Company Login -> Settings -> BlueSnap Settings. When a customer selects BlueSnap at checkout for a plan, booking, spa gift card, or LMS course, Dash SaaS initiates a BlueSnap checkout/redirect session using API credentials; BlueSnap routes authorization through its optimal local acquirer, fires an IPN notification, redirects to Return URL, and Dash SaaS verifies transaction status via BlueSnap's API before unlocking the order.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Save BlueSnap Mode, Auth Key (API User), and API Password"] --> B["Configure Notify URL (IPN) and Return URL in BlueSnap"]
  B --> C["Initiate Cross-Border Checkout via BlueSnap API"]
  C --> D["BlueSnap Routes Payment via Local Acquiring Bank"]
  D --> E["Receive IPN Webhook and Return URL Callback"]
  E --> F{"BlueSnap API Transaction Status Approved?"}
  F -->|"Approved"| G["Settle Order and Activate Plan, LMS, or Booking"]
  F -->|"Declined or Fraud Block"| H["Display Decline Error and Retain Unpaid State"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| BlueSnap API Credentials Setup | Admin selects Sandbox/Live Mode and saves Auth Key (API Username) and Password in BlueSnap Settings | Stores Basic Auth credentials targeting sandbox.bluesnap.com or ws.bluesnap.com endpoints | Displays saved confirmation and activates BlueSnap across international checkout flows |
| Cross-Border Checkout Redirection | Customer clicks Pay with BlueSnap on a Plan, Booking, Beauty Spa Gift Card, or LMS course | Authenticates with Basic Auth (`AuthKey:Password`) to initialize BlueSnap hosted checkout/payment session in customer's currency | Redirects payer securely to BlueSnap checkout supporting local cards and regional methods |
| IPN & Server-Side Verification | Local acquiring bank approves charge and BlueSnap posts IPN to Notify URL while redirecting user to Return URL | Backend queries BlueSnap Transactions API using API Username and Password to confirm captured status and amount | Updates Dash SaaS payment status to Paid, records BlueSnap transaction ID, and provisions service or plan |
| IP Whitelist Rejection or Acquirer Decline | Dash SaaS server IP is not allowlisted in BlueSnap API Settings or fraud rules block transaction | Catches HTTP 401/403 IP-authorization error or card decline code without modifying invoice status | Displays payment failure toast and logs BlueSnap error detail for admin IP-allowlist configuration |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Country: Albania, Algeria, Andorra, Angola, Antigua and Barbuda, Argentina, Armenia, Australia, Austria, Azerbaijan, Bahamas, Bahrain, Bangladesh, Barbados, and more.

Supported Currency: AUD, CAD, EUR, GBP, USD, INR, ILS, and more.

### Benefits of BlueSnap Payment Gateway


#### Truly Global Payment Acceptance

BlueSnap empowers businesses to accept payments from customers across more than 200 countries in over 100 currencies, removing geographical barriers and making it significantly easier to serve a diverse international customer base.

#### Unified Transaction Management

BlueSnap brings transactions, subscription billing, and fraud protection together within a single centralized platform, simplifying financial operations and giving businesses a comprehensive and well-organized view of all payment activity.

#### Higher Approval Rates Through Local Acquiring

By leveraging its extensive global acquiring network, BlueSnap helps businesses achieve better payment approval rates and lower processing fees, directly improving revenue potential and reducing unnecessary transaction losses.

#### Developer-Friendly Integration Tools

BlueSnap offers flexible APIs and SDKs that make it straightforward for development teams to customize and implement tailored payment solutions that align with their specific platform requirements and business workflows.

#### Robust Security & Regulatory Compliance

BlueSnap adheres to PCI-DSS and GDPR compliance standards, ensuring that all payment data is handled with the highest level of security and that businesses remain protected against legal and regulatory risks.

### How to Access BlueSnap Add-On?

Ready to enhance your online payment capabilities with BlueSnap? Follow these simple steps to get started:

1. Visit WorkDo Website: Head over to https://workdo.io/ and explore the extensive range of Dash SaaS Add-Ons.
2. Discover BlueSnap:Navigate to the “Dash SaaS Add-Ons” section and locate the “BlueSnap Add-On”.
3. Activate the Add-On: Click the “Activate” button next to the BlueSnap Add-On to enable it for your WorkDo Dash account.

### How Does BlueSnap Work?

BlueSnap integration enables users to accept cryptocurrency payments directly through a self-hosted, secure, and open-source payment gateway. This integration allows businesses to process Bitcoin and other supported cryptocurrencies without relying on third-party intermediaries, giving full control over transactions and funds. Users can manage wallet settings, monitor payment statuses in real-time, and customize payment options to suit their needs. The setup is designed to be straightforward, enabling quick deployment and seamless handling of crypto payments within the platform. Key features include enhanced privacy, zero transaction fees, and support for multiple cryptocurrencies.

### Super Admin Settings

(Plan Purchase by the Company)

The Super Admin Settings are accessible only to the highest-level administrator. These settings allow the Super Admin to manage company-level subscriptions and payment configurations.

#### Key Capabilities:

- Purchase or upgrade company subscription plans
- Configure BlueSnap API credentials for plan payments
- Enable or disable BlueSnap as a payment gateway

#### Configuration Path:

Super Admin Login → Settings → BlueSnap Settings

### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

Company Settings allow organizations to configure BlueSnap for receiving payments from customers across multiple modules.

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

Company Login → Settings → BlueSnap Settings

#### Company-Level Capabilities:

- Configure BlueSnap API credentials
- Enable BlueSnap for selected modules
- Accept online payments from customers
- Manage Bookings, Beauty Spa, and service
- Handle tax, coupon, and discount calculations

### How to Generate BlueSnap API Keys?


#### Generate API Key:

To integrate BlueSnap with WorkDo Dash, obtain API credentials from your BlueSnap Merchant Portal:

##### 1. Register a Developer Account

- Visit the official BlueSnap site: https://www.bluesnap.com
- Sign up for a merchant account.

##### 2. Access Your API Credentials

- After logging in, navigate to Settings → API Settings.
- Define your API password by entering it in the Password and Verify your password fields.
- Click Request API credentials. Your API Username will be displayed.
- Store your API credentials securely for later use.
- https://support.bluesnap.com/docs/setup#step-1-configure-bluesnap-account-settings

##### 3. Security and Verification

All BlueSnap payments are processed via secure redirection and API verification. It’s essential to:

- Notify URL: Ensure that the Notify URL is properly configured in your BlueSnap merchant dashboard to receive payment confirmations.
- Return URL: Set up the Return URL to redirect users after payment completion.
- Transaction Verification: The system will verify the transaction status by calling BlueSnap’s API using the API Username and Password.

> [!NOTE]
> Note: For detailed information on setting up notification URLs and signature validation, refer to the BlueSnap Developer Documentation:https://developers.bluesnap.com/

#### Configure BlueSnap Payment Gateway:

- Log in to your account with administrator credentials.
- Navigate to the settings page.

#### Access Payment Settings:

- Within the settings page, locate and select the “Payment Settings” option.

#### Set Up BlueSnap Payment Gateway:

- Scroll down the page until you find the BlueSnap Payment Gateway option.
- Click on the BlueSnap Payment Gateway to access its configuration settings.

#### Enter Required Details:

- In the settings, provide the following essential details:
- Mode, Auth Key, Password.

- **UI Screenshot:** `bluesnap-dash1.webp` — NMI ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/bluesnap-dash/bluesnap-dash1.webp))

- **UI Screenshot:** `bluesnap-dash2.webp` — NMI ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/bluesnap-dash/bluesnap-dash2.webp))

#### Save Your Settings:

- After entering the necessary details, save the settings to activate the BlueSnap Payment Gateway within your platform.

This process will enable you to seamlessly integrate BlueSnap as a Payment Gateway, allowing your users to make secure and efficient online payments in various cryptocurrencies.

> [!NOTE]
> Note: The BlueSnap Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the BlueSnap Add-On into your Dash SaaS account, you’ll provide a reliable and user-friendly payment Gateway that supports global transactions


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** The 5 product images and 2 documentation visuals show a three-field BlueSnap Settings form (`Mode`, `Auth Key`, `Password`) across Super Admin and Company Settings, paired with setup steps calling out Notify URL and Return URL configuration. Audit uncovers two clear UI/doc defects: the 'How Does BlueSnap Work?' paragraph was accidentally copied verbatim from BTCPay ('accept cryptocurrency payments directly through a self-hosted, secure, and open-source payment gateway... Bitcoin'), and the settings screen fails to surface the Dash SaaS server egress IP address (which BlueSnap strictly requires merchants to whitelist in API Settings) or a Data Protection Key for IPN verification.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Enter Required Details: | `bluesnap-dash1.webp` | NMI | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/bluesnap-dash/bluesnap-dash1.webp) |
| 2 | Enter Required Details: | `bluesnap-dash2.webp` | NMI | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/bluesnap-dash/bluesnap-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 24 February 2025 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v7.5** (May 13th 2026) [Updated]: Add-on : BlueSnap Updated
- **v6.0** (March 3rd 2025) [Added]: Add-on : BlueSnap Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Add BlueSnap IPN Data Protection Key Verification & Display Egress Server IP

BlueSnap enforces strict server IP whitelisting for API access and supports HMAC-SHA256 IPN validation via a Data Protection Key. Display the Dash SaaS outbound IP cleanly in BlueSnap Settings, rename 'Auth Key' to 'API Username', and add IPN signature verification.

### 6.2 [Architecture & API] Adopt BlueSnap Hosted Payment Fields (PF Token) for In-Page PCI SAQ-A Checkout

Use BlueSnap's Hosted Payment Fields (`POST /services/2/payment-fields-tokens`) to embed PCI SAQ-A card, Apple Pay, and Google Pay inputs directly inside Dash SaaS checkout modals with built-in 3DS2 support rather than full-page redirects.

### 6.3 [Workflow & Automation] Wire BlueSnap Subscription Engine & Smart Dunning for Cross-Border SaaS Plans

Leverage BlueSnap's native Recurring Subscriptions API (`/services/2/recurring/subscriptions`) and `CHARGE`/`RECURRING_FAILURE` IPNs so Super Admin international plans renew automatically across 100+ currencies with smart retry logic.

### 6.4 [UX & UI] Replace Copy-Pasted BTCPay Crypto Guide & Surface Local Acquiring FX Diagnostics

Replace the erroneous BTCPay/Bitcoin text in 'How Does BlueSnap Work?' with accurate local-acquiring documentation and display BlueSnap `processingInfo` approval rates and currency settlement details in transaction logs.

### 6.5 [Master HRMS Integration] GDPR-Compliant Cross-Border HRIS Billing & Multi-Currency Local Acquiring

Integrate BlueSnap into Master HRMS for multinational enterprises invoicing subsidiaries and external learners across 200+ countries, optimizing local card approval rates while maintaining GDPR-compliant invoice and tax records.
