# Fedapay — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/payment-gateway-fedapay/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | FedaPay – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage FedaPay payment integration in Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/payment-gateway-fedapay/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Fedapay |
| **Documented Sections** | 22 |
| **Documentation Word Count** | 655 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Super Admin, LMS |
| **Detected UI Actions** | Generate |

---

## 2. End-to-End Functional Flow Explanation

After activating the FedaPay Add-On, administrators log into the FedaPay dashboard to generate their Public Key and Secret Key and enter them under Super Admin Settings -> FedaPay Settings or Company Login -> Settings -> FedaPay Settings. When a customer initiates payment for a SaaS plan, hotel room, event ticket, spa gift card, or LMS course, Dash SaaS uses the Secret Key to create a FedaPay transaction and launches FedaPay's mobile-friendly checkout interface. The payer approves the XOF Mobile Money USSD prompt or bank card payment, FedaPay confirms authorization in real time, and Dash SaaS records the settlement and confirms the underlying service order.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate FedaPay Add-On"] --> B["Configure Public Key and Secret Key"]
  B --> C["Create FedaPay Transaction for Plan or Service"]
  C --> D["Launch FedaPay Mobile Money or Card Checkout"]
  D --> E["Customer Approves USSD OTP or Card Auth in XOF"]
  E --> F{"FedaPay Transaction Approved?"}
  F -->|"Approved"| G["Confirm Booking, Hotel, Event, LMS, or Plan"]
  F -->|"Declined or Timed Out"| H["Keep Order Unpaid and Offer Payment Retry"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| FedaPay API Key Setup | Admin inputs Public Key and Secret Key in FedaPay Settings and saves | Persists tenant-specific FedaPay credentials and activates FedaPay in module checkout pipelines | Displays success message and surfaces FedaPay option on Plans and enabled Company modules |
| Transaction Token Creation | Customer clicks Pay with FedaPay on Bookings, Hotel, Events, LMS, or Beauty Spa Gift Card | Backend calls FedaPay Transactions API with XOF amount, customer phone/email, and callback URL using Secret Key | Returns FedaPay checkout token and renders FedaPay Mobile Money/Card modal or redirect |
| Mobile Money Authorization | Customer enters MTN MoMo, Moov Money, or Wave number and confirms USSD PIN prompt | FedaPay verifies telecom operator debit confirmation and updates transaction status to approved | Notifies Dash SaaS, updates booking/plan status to Paid, and displays transaction confirmation |
| Mobile Money Expiry or Rejection | Customer fails to confirm USSD prompt within timeout or has insufficient wallet balance | FedaPay marks transaction declined/canceled and sends failure callback | Displays localized decline notice without confirming room, event, or plan upgrade |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Overview

Supported Countries: Benin, Senegal, Ivory Coast, Togo, Mali, Burkina Faso, Niger

Supported Currencies: XOF (West African CFA Franc)

### Benefits of FedaPay Payment Gateway


#### Fast & Encrypted Payment Processing

FedaPay ensures every transaction is handled swiftly and securely, minimizing processing delays while keeping sensitive customer data protected through robust encryption standards.

#### International Payment Flexibility

With support for globally recognized currencies including USD, EUR, and GBP, FedaPay makes it straightforward for businesses to receive payments from international clients without any additional complexity.

#### Independent Admin & Company Configuration

Both Super Admins and Companies have the freedom to configure their gateway settings separately, giving each level full control over their respective billing processes and payment flows.

#### All-Round Billing Compatibility

FedaPay integrates seamlessly across Plans, Bookings, Beauty Spa Management, LMS, Parking Management, Laundry Management, Events Management, and Hotel & Room Management, enabling businesses to process all standard payment scenarios through a single, unified gateway.

#### Straightforward Setup & Activation

With a simple API key generation process and an easy-to-navigate configuration panel, businesses can get FedaPay up and running quickly without requiring advanced technical expertise.

### How To Access FedaPay Add-On?

1. Visit the WorkDo Dash website: Go to https://www.workdo.io/ to access the WorkDo Dash platform.
2. Navigate to Dash SaaS Add-Ons: Explore the “Dash SaaS Add-Ons” section on the website to discover available Add-Ons.
3. Discover FedaPay Add-On: Browse the list of available Add-Ons and find the “FedaPay Payment Gateway.”
4. Activate the Add-On: Click the “Activate” button next to the FedaPay Add-On to enable it for your WorkDo Dash account.

Once activated, FedaPay becomes available across supported modules based on permissions and settings.

### Super Admin Settings

(Plan Purchase by the Company)

The Super Admin Settings are accessible only to the highest-level administrator. These settings allow the Super Admin to manage company-level subscriptions and payment configurations.

#### Key Capabilities:

- Purchase or upgrade company subscription plans
- Configure FedaPay API keys for plan payments
- Enable or disable FedaPay as a payment gateway

#### Configuration Path:

Super Admin Login → Settings → FedaPay Settings

### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

Company Settings allow organizations to configure FedaPay for receiving payments from customers across multiple modules.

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

#### Configuration Path:

Company Login → Settings → FedaPay Settings

#### Company-Level Capabilities:

- Configure FedaPay API keys
- Enable FedaPay for selected modules
- Accept online payments from customers
- Manage Bookings, Beauty Spa, and service
- Handle tax, coupon, and discount calculations

### How to Generate FedaPay API Keys?

To integrate FedaPay into your (Product Name), follow the steps below:

#### 1. Generate API Key:

- Log in to your FedaPay account or create one if you don’t have an account yet.
- Obtain comprehensive information about FedaPay.
- Proceed to generate your API key by visiting: https://docs.fedapay.com/en/dashboard/api#api-–-integration-key-management

#### 2. Configure FedaPay Gateway in (Product Name):

- Log in to your (Product Name) account with administrator credentials.
- Navigate to the settings page.

#### 3. Access Payment Settings:

- Within the settings page, locate and select the “Payment Settings” option.

#### 4. Set Up FedaPay Gateway:

- Scroll down the page until you find the FedaPay Gateway option.
- Click on the FedaPay Gateway to access its configuration settings.

#### 5. Enter Required Details:

In the settings, provide the following essential details:

- Public Key: Input your FedaPay Public Key.
- Secret Key: Enter your FedaPay Secret Key.

- **UI Screenshot:** `fedapay-dash1.webp` — FedaPay Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fedapay-dash/fedapay-dash1.webp))

- **UI Screenshot:** `fedapay-dash2.webp` — FedaPay Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fedapay-dash/fedapay-dash2.webp))

#### 6. Save Your Settings:

- After entering the necessary details, save the settings to activate the FedaPay Payment Gateway within your (Product Name) platform.

This detailed documentation provides an overview of FedaPay Payment Integration, its benefits, and the integration process. By integrating FedaPay, businesses and organizations can offer their customers a secure and flexible payment experience while streamlining their payment processes.

> [!NOTE]
> Note: The FedaPay Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the FedaPay Add-On into your WorkDo Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** Across the 5 product images and 2 documentation visuals, FedaPay presents one of the cleanest setup forms in the payment suite—requiring only a Public Key, Secret Key, and activation toggle under both Super Admin and Company Settings. The checkout experience focuses on mobile-responsive Mobile Money number entry and card fallback suitable for West African smartphone users. However, the settings panel omits an explicit Sandbox/Live environment toggle and Webhook Secret field, and the documentation exhibits an inconsistency between the Overview (XOF only) and Benefits (claiming USD/EUR/GBP support).

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 5. Enter Required Details: | `fedapay-dash1.webp` | FedaPay Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fedapay-dash/fedapay-dash1.webp) |
| 2 | 5. Enter Required Details: | `fedapay-dash2.webp` | FedaPay Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fedapay-dash/fedapay-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 18 March 2024 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v7.4** (April 21st 2026) [Updated]: Add-on : Fedapay Updated
- **v3.8** (April 3rd 2024) [Added]: Add-on : Fedapay Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Add Sandbox/Live Environment Toggle and X-FEDAPAY-SIGNATURE Webhook Verification

Explicitly separate FedaPay Sandbox (`sandbox-api.fedapay.com`) from Live (`api.fedapay.com`) in settings and add a Webhook Signing Secret field to cryptographically verify `X-FEDAPAY-SIGNATURE` payloads on asynchronous `transaction.approved` webhooks.

### 6.2 [Architecture & API] Enforce XOF Zero-Decimal Integer Precision and Currency Consistency

XOF (CFA Franc) has zero minor decimal units. Enforce strict integer rounding and explicit currency-compatibility validation (reconciling XOF vs international FX card rules) so transactions never fail or overcharge by 100x due to decimal formatting bugs.

### 6.3 [Workflow & Automation] Implement Asynchronous USSD Pending State Machine for Mobile Money

West African USSD/STK pushes (MTN MoMo, Moov, Orange) frequently settle 30-120 seconds after browser navigation. Introduce an explicit 'Awaiting Mobile Money Confirmation' state with background polling (`GET /v1/transactions/{id}`) before releasing hotel rooms or event seats.

### 6.4 [UX & UI] Pre-fill Customer Country Code & Operator Selector in Checkout

Auto-populate WAEMU phone prefixes (+229 Benin, +221 Senegal, +225 Ivory Coast, +228 Togo, etc.) from the customer profile and display operator badges (MTN, Moov, Wave) directly inside the Dash SaaS checkout tab.

### 6.5 [Master HRMS Integration] WAEMU Regional HRIS Billing & OHADA-Compliant Financial Exports

Integrate FedaPay into Master HRMS for Francophone West African subsidiaries to collect HRIS tenant plans, training fees, and cooperative dues in XOF, while tagging every transaction with OHADA chart-of-accounts codes.
