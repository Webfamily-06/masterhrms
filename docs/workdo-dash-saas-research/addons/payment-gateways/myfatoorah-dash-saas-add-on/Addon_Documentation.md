# MyFatoorah — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/myfatoorah-payment-gateway-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | MyFatoorah – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage MyFatoorah payment integration in Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/myfatoorah-payment-gateway-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=MyFatoorah |
| **Documented Sections** | 14 |
| **Documentation Word Count** | 631 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Invoice, Retainer, Super Admin, LMS |
| **Detected UI Actions** | Generate |

---

## 2. End-to-End Functional Flow Explanation

After purchasing and activating the MyFatoorah Add-On (launched v4.5), administrators log into myfatoorah.com to generate their API Token. In Dash SaaS Payment Settings -> MyFatoorah Gateway (Super Admin or Company scope), they select Sandbox or Live mode, paste the MyFatoorah API Key, choose their MyFatoorah Country (routing to api-sa/api-qa/api-eg/api.myfatoorah.com), and save. When a tenant buys a plan or a customer checks out an invoice, retainer, booking, LMS course, or Beauty Spa Gift Card, Dash SaaS calls MyFatoorah's SendPayment/ExecutePayment API, redirects to MyFatoorah's multi-method checkout (KNET/STC Pay/Benefit/QPay/Apple Pay/Cards), verifies payment status via GetPaymentStatus, and activates the order immediately.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate MyFatoorah Add-On"] --> B["Configure Sandbox/Live Mode, API Key & Country Endpoint"]
  B --> C["User Initiates Plan, Invoice, Retainer, Booking, or Spa Gift Card"]
  C --> D["Dash SaaS Calls Country-Routed MyFatoorah SendPayment API"]
  D --> E["Buyer Pays via KNET, STC Pay, Benefit, QPay, Apple Pay, or Card"]
  E --> F["Backend Calls MyFatoorah GetPaymentStatus API with PaymentId"]
  F -->|"InvoiceStatus Paid"| G["Reconcile Dash Invoice/Plan & Activate Booking or Gift Card"]
  F -->|"Failed / Pending"| H["Keep Unpaid State & Surface MyFatoorah Error"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Country-Routed Gateway Setup | Admin selects Sandbox/Live mode, enters MyFatoorah API Key, chooses Country (KW/SA/AE/QA/EG/BH/OM/JO/IN), and clicks Save | Maps Country selection to regional MyFatoorah API v2 base URL (e.g., api-sa.myfatoorah.com for KSA, api-qa for Qatar) and stores Bearer token | Confirms settings saved and activates MyFatoorah across configured checkout modules |
| Multi-Method Checkout Creation | Customer chooses MyFatoorah on a Plan, Invoice, Retainer, Booking, LMS course, or Gift Card | Invokes MyFatoorah /v2/SendPayment or /v2/ExecutePayment with DisplayCurrencyIso, InvoiceValue, CallBackUrl, and ErrorUrl | Redirects buyer to MyFatoorah hosted checkout displaying country-appropriate KNET, STC Pay, Benefit, QPay, Apple Pay, Google Pay, and cards |
| Payment Status Reconciliation | MyFatoorah redirects buyer back with paymentId query parameter | Queries POST /v2/GetPaymentStatus with KeyType='PaymentId' to confirm InvoiceStatus === 'Paid' and verify amount | Updates Dash SaaS ledger, upgrades tenant plan or confirms booking/Gift Card, and records MyFatoorah InvoiceId |
| ErrorUrl Redirect / Gateway Decline | KNET/STC Pay/card authorization fails and MyFatoorah routes buyer to ErrorUrl | Queries GetPaymentStatus to log exact TransactionError reason without activating service | Displays localized decline banner and allows customer to switch to another Gulf payment method |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Countries: Kuwait, Saudi Arabia, Bahrain, the United Arab Emirates, Qatar, Egypt, Oman, Jordan, and India

Supported Currencies: KWD, SAR, BHD, AED, QAR, EGP, OMR, JOD, and INR.

### Benefits of MyFatoorah Payment Gateway

- Powerful Payment Solution: My Fatoorah offers a robust payment solution for online transactions, empowering businesses to accept payments seamlessly.
- Flexible and Efficient: It provides flexibility in payment processing and automates various financial processes, streamlining operations.
- Enhanced User Experience: Integrating My Fatoorah with Dash SaaS enhances the user experience by providing a convenient and trusted payment gateway.
- Real-Time Payment Updates: Instant transaction notifications help streamline order processing and reduce manual checks.
- Enhanced Security: Transactions are protected with MyFatoorah’s robust security measures, minimizing fraud risks.

### How to Access MyFatoorah Add-On?

Ready to enhance your online payment capabilities with MyFatoorah? Follow these simple steps to get started:

- Visit WorkDo Website: Head over to https://www.workdo.io/ and explore the extensive range of Dash SaaS Add-Ons.
- Discover MyFatoorah: Navigate to the “Dash SaaS Add-Ons” section and locate the “MyFatoorah Add-On”.
- Activate the Add-On: Click the “Activate” button next to the MyFatoorah Add-On to enable it for your WorkDo Dash account

### How Does MyFatoorah Works?

MyFatoorah allows businesses to accept online payments quickly and securely through various methods such as credit cards, wallets, and bank transfers. Once configured, it enables smooth invoice generation and real-time payment tracking. Customers can complete transactions easily, enhancing their overall experience. This integration simplifies financial operations and ensures secure, efficient payment processing.

### Super Admin Settings

(Plan Purchase by the Company)

The “Super Admin Settings” are typically accessible to the highest-level administrator or super administrator within a software platform or system. These settings allow the super admin to manage various aspects of the company’s usage and subscription plans. This may include

- Purchasing or upgrading subscription plans for the entire company.

### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

Company Settings allow organizations to configure MyFatoorah for receiving payments from customers across multiple modules.

- Setting up payment gateways for accepting payments from clients or customers.
- Defining retainer or deposit policies for services or products.
- Managing tax settings and compliance.
- Setting payment terms and conditions.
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

### How To Generate a Key?

To seamlessly integrate the MyFatoorah Payment Gateway into your (Product Name), follow these simple steps

#### 1. Generate API Key

- Log in to your MyFatoorah account or create one if you don’t have an account yet.
- Obtain comprehensive information about My Fatoorah.
- Access the MyFatoorah admin portal by clicking this link: https://www.myfatoorah.com/

#### 2. Configure My Fatoorah Gateway In (Product Name)

- Log in to your (Product Name) account with administrator credentials.
- Navigate to the settings page.

#### 3. Access Payment Settings

- Within the settings page, locate and select the “Payment Settings” option.

#### 4. Set Up My Fatoorah Gateway

- Scroll down the page until you find the MyFatoorah Gateway option.
- Click on the MyFatoorah Gateway to access its configuration settings.

#### 5. Enter Required Details

In the MyFatoorah settings, provide the following essential details

- MyFatoorah Mode (Sandbox or Live)
- MyFatoorah API Key: Enter your MyFatoorah API Key.
- Country: Select your MyFatoorah Country.

- **UI Screenshot:** `myfatoorah-dash1.webp` — myfatoorah ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/myfatoorah-dash/myfatoorah-dash1.webp))

- **UI Screenshot:** `myfatoorah-dash2.webp` — myfatoorah ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/myfatoorah-dash/myfatoorah-dash2.webp))

#### 6. Save Your Settings

- After entering the necessary details, save the settings to activate the MyFatoorah Payment Gateway within your platform.

This detailed documentation overviews MyFatoorah Payment Integration, its benefits, and the integration process. By integrating MyFatoorah, businesses and organizations can offer their customers a secure and flexible payment experience while streamlining their payment processes.

> [!NOTE]
> Note: The MyFatoorah Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the MyFatoorah Add-On into your WorkDo Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** Documented across 5 product screenshots and 2 doc images, MyFatoorah Settings properly includes Mode (Sandbox/Live), MyFatoorah API Key, and a Country selector—crucial because MyFatoorah enforces separate regional API endpoints per GCC/MENA country. Missing from the form are a Webhook Secret Key input and InitiatePayment method-picker preferences.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 5. Enter Required Details | `myfatoorah-dash1.webp` | myfatoorah | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/myfatoorah-dash/myfatoorah-dash1.webp) |
| 2 | 5. Enter Required Details | `myfatoorah-dash2.webp` | myfatoorah | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/myfatoorah-dash/myfatoorah-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 24 July 2024 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 2
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v4.5** (August 7th 2024) [Added]: Add-on : MyFatoorah Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Implement MyFatoorah Webhook V2 Signature Validation (MyFatoorah-Signature)

Add a Webhook Secret Key field in MyFatoorah Settings and verify the HMAC-SHA256 MyFatoorah-Signature header on TransactionsStatusChanged webhooks so mobile STC Pay, Apple Pay, and KNET payments reconcile reliably even on dropped redirects.

### 6.2 [UX & UI] Render Native Method Selector via InitiatePayment & Embedded Apple/Google Pay

Call /v2/InitiatePayment during Dash SaaS checkout rendering to display native KNET, mada, STC Pay, Benefit, QPay, and Apple Pay logos directly on the Dash invoice/booking screen instead of a single generic MyFatoorah radio button.

### 6.3 [Architecture & API] Add MyFatoorah MakeRefund API & Multi-Vendor SupplierCode Splitting

Integrate /v2/MakeRefund for instant Booking/Spa/LMS refunds (respecting KNET refund constraints) and expose SupplierCode mapping for multi-branch Gulf franchises using MyFatoorah Multi-Vendor settlements.

### 6.4 [Workflow & Automation] Support MyFatoorah Recurring Payments for GCC SaaS Plan Renewals

Enable MyFatoorah's RecurringModel (Monthly/Yearly) and card tokenization so Super Admins can automate recurring SAR/AED/KWD tenant plan billing.

### 6.5 [Master HRMS Integration] Reconcile Multi-Country GCC Receipts with Country-Specific VAT & Treasury

In Master HRMS multi-subsidiary Gulf organizations, route MyFatoorah settlement reports per Country cluster into entity-specific VAT ledgers (15% KSA ZATCA, 5% UAE/Oman, 10% Bahrain, 0% Kuwait).
