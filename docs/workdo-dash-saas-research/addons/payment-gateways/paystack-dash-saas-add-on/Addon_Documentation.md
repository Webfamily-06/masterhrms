# Paystack — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/payment-gateway-paystack/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Paystack – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to accept secure online payments through Paystack in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/payment-gateway-paystack/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Paystack |
| **Documented Sections** | 24 |
| **Documentation Word Count** | 725 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Account, Super Admin, LMS |
| **Detected UI Actions** | Track, Generate |

---

## 2. End-to-End Functional Flow Explanation

After purchasing and activating the Paystack Add-On from WorkDo Dash, administrators log into the Paystack Dashboard to retrieve their Public Key and Secret Key. Super Admins configure global keys under Settings -> PayStack Settings for tenant subscription purchases, while Companies configure tenant keys under Settings -> System Settings -> PayStack Setting and enable Paystack for desired modules. When a user pays for a plan, LMS course, booking, or spa gift card, Paystack's encrypted checkout collects card, bank transfer, or USSD details, the Dash SaaS server verifies the transaction reference via Paystack's Verify Transaction endpoint, and the system immediately creates the payment record and activates the purchased service.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Enable Paystack Add-On in Dash SaaS"] --> B["Enter Paystack Public & Secret Keys in Super Admin or Company Settings"]
  B --> C["User Selects Paystack at Plan, LMS, Booking, or Spa Gift Card Checkout"]
  C --> D["Launch Paystack Checkout for Card, Bank Transfer, or USSD"]
  D --> E["Server Calls Paystack Transaction Verify API with Reference"]
  E --> F{"Status Equals Success & Amount Matches?"}
  F -->|"Yes"| G["Create Dash Payment Record & Activate Plan or Booking"]
  F -->|"No"| H["Reject Activation & Log Unverified Reference"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Paystack Credentials Setup | Super Admin or Company Admin enters Paystack Public Key, Secret Key, toggles Enable PayStack, and clicks Save | Stores gateway credentials in environment/company settings table and activates Paystack across selected billing modules | Displays saved confirmation and surfaces Paystack as an active checkout payment method |
| Checkout Session Launch | Customer clicks Pay with Paystack on a Plan subscription, LMS course, Booking, or Beauty Spa Gift Card | Generates unique transaction reference, converts total to kobo subunits for NGN, and initializes Paystack checkout | Opens Paystack checkout modal/page offering Card, Bank Transfer, and USSD channels |
| Server-Side Verification | Customer completes bank transfer, USSD prompt, or 3DS card charge and browser redirects back with trxref | Calls Paystack /transaction/verify/{reference} using Secret Key to confirm payment status and exact charged amount | Writes payment ledger entry in Dash SaaS, upgrades plan or confirms booking/course access, and displays success screen |
| Failed or Pending USSD/Bank Transfer | Customer cancels checkout or bank transfer confirmation lags past browser callback | Detects non-success status from verify response and prevents duplicate entitlement grant | Shows pending/failed payment message and keeps invoice or booking unpaid pending retry |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### PayStack

Supported Countries: Primarily Nigeria

Supported Currencies: Nigerian Naira (NGN)

### Benefits of PayStack Payment Gateway


#### Secure Payment Handling

Paystack ensures all transactions are protected using advanced security standards. Payments processed within WorkDo Dash SaaS are encrypted, verified, and securely handled through Paystack’s trusted infrastructure.

#### Multiple Payment Options

Customers can complete payments using debit/credit cards, bank transfers, and other Paystack-supported methods, offering flexibility and convenience for different user preferences.

#### International Accessibility

Although primarily focused on Nigeria, Paystack allows businesses on WorkDo Dash to accept payments from customers beyond local boundaries, enabling broader market reach.

#### Smooth User Experience

The Paystack integration provides a seamless and intuitive checkout experience within WorkDo Dash, reducing payment friction and improving overall customer satisfaction.

#### Reliable System Support

With strong uptime and responsive support from Paystack, combined with Dash SaaS’s stable architecture, businesses benefit from uninterrupted and reliable payment processing.

### How to Access Paystack Add-On?

1. Visit the WorkDo Dash WebsiteGo to https://workdo.io/ to access the WorkDo Dash platform.
2. Navigate to Dash SaaS Add-OnsExplore the “Dash SaaS Add-Ons” section to view available integrations.
3. Discover Paystack Add-OnLocate “Paystack Payment Gateway” from the list of Add-Ons.
4. Activate the Add-OnClick the Activate button to enable Paystack for your WorkDo Dash account.

> [!NOTE]
> Note: PayStack is a paid Add-On and must be purchased before activation.

### How Does Paystack Work?

The Paystack integration in WorkDo Dash SaaS allows businesses to accept online payments directly within the platform by securely connecting their Paystack account via the settings panel.

Once integrated:

- Customers can pay using cards, bank transfers, and other supported methods
- Payments are processed securely through Paystack’s encrypted gateway
- Each transaction is automatically verified using Paystack APIs
- Payment records are created instantly within relevant Dash SaaS modules
- Businesses get real-time payment visibility and simplified financial tracking

The setup process is minimal and ensures a reliable, secure, and smooth payment experience for both businesses and customers.

### Super Admin Settings

(Plan Purchase by the Company)

The Super Admin Settings are accessible only to the highest-level administrator. These settings allow management of company-level subscription plans and payment gateway configurations.

#### Key Capabilities:

- Purchase or upgrade subscription plans for the entire company
- Configure Paystack API keys for plan payments
- Enable or disable Paystack as a payment gateway for subscriptions

#### Configuration Path:

Super Admin Login → Settings → PayStack Settings

Paystack credentials entered here are used specifically for company plan purchases.

### Company Settings

(Bookings, Beauty Spa, LMS & Other Payments)

Company Settings allow organizations to configure Paystack for collecting payments from customers across multiple modules.

#### Configuration Path:

Company Login → Settings → System Settings → PayStack Setting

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

#### Company-Level Capabilities:

- Configure Paystack API credentials
- Enable Paystack per module
- Manage customer payments
- Define payment terms and policies
- Handle taxes, discounts, and coupon usage
- Track payment status automatically

### How to Generate PayStack Credentials


#### 1. Generate API Keys

- Visit the Paystack Dashboard: https://dashboard.paystack.com/#/login
- Log in or create a Paystack account
- Review Paystack features and API documentation
- Generate your API credentials by following: https://paystack.com/docs/api/

You will receive:

- Public Key – Used for frontend payment initialization
- Secret Key – Used for backend payment verification

### Configure PayStack Gateway in (Product Name)


#### 2. Login to Admin Panel

Log in to your (Product Name) account with administrator credentials.

#### 3. Access Payment Settings

Navigate to Settings → PayStack Settings.

#### 4. Set Up PayStack Settings

Scroll down to locate the PayStack Settings option and open its configuration panel.

#### 5. Enter Required Details

Provide the following information:

- Paystack Public Key – Enter your Paystack Public Key
- Paystack Secret Key – Enter your Paystack Secret Key
- Enable PayStack – Toggle to activate the gateway

> [!NOTE]
> Note: Use test credentials for sandbox testing and live credentials for real transactions.

- **UI Screenshot:** `paystack-dash1.webp` — paystack ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/paystack-dash/paystack-dash1.webp))

- **UI Screenshot:** `paystack-dash2.webp` — paystack ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/paystack-dash/paystack-dash2.webp))

#### 6. Save Your Settings

Click Save to activate the PayStack Payment Gateway within your WorkDo Dash SaaS platform.Paystack will now be available across all enabled modules.

This detailed documentation overviews PayStack Payment Integration, its benefits, and the integration process. By integrating PayStack, businesses and organizations can offer their customers a secure and flexible payment experience while streamlining their payment processes.

> [!NOTE]
> Note: The PayStack Add-On is a paid feature and can be accessed by users who have purchased it. By integrating the PayStack Add-On into your WorkDo Dash SaaS account, you’ll provide a reliable and user-friendly payment gateway that supports global transactions.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** Documented via 5 product screenshots and 2 documentation images, the Paystack configuration screen lives inside System Settings with a clean toggle switch and two credential fields (Paystack Public Key and Paystack Secret Key). Checkout pages display a Paystack radio option that invokes Paystack's branded inline/redirect payment screen tailored to Nigerian payment instruments.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 5. Enter Required Details | `paystack-dash1.webp` | paystack | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/paystack-dash/paystack-dash1.webp) |
| 2 | 5. Enter Required Details | `paystack-dash2.webp` | paystack | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/paystack-dash/paystack-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 25 May 2023 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 2
- **v8.2** (September 9th 2026) [Updated]: Updated all payment gateways to support the Beauty Spa Management Gift Card functionality : Payment Gateways Updated
- **v1.3** (Jun 30th 2023) [Added]: Payment Gateway Add-on : Paystack Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Implement X-Paystack-Signature HMAC-SHA512 Webhook Listener

USSD and Pay with Bank Transfer transactions frequently settle asynchronously after a user closes the browser; add a webhook endpoint validating x-paystack-signature against the Secret Key for charge.success events so bank transfers never stall in pending state.

### 6.2 [Architecture & API] Expand Multi-Market African Currency Support (GHS, ZAR, KES, USD)

Documentation restricts Paystack strictly to NGN/Nigeria despite Paystack supporting Ghana (GHS), South Africa (ZAR), Kenya (KES), and Ivory Coast (XOF); add currency-to-channel capability checks and proper subunit scaling (100x kobo/pesewas/cents) before initializing checkout.

### 6.3 [Workflow & Automation] Automate Paystack Subscription Lifecycle & Failed Renewal Dunning

Bind Super Admin Plans to Paystack Plans/Subscriptions objects and listen to invoice.payment_failed and subscription.disable webhooks to trigger automated grace periods and card-update links.

### 6.4 [UX & UI] Add Dedicated Test/Live Key Slot Separation & Subaccount Split UI

Provide distinct Test vs. Live key fields with an explicit mode toggle so admins do not overwrite live keys during testing, and expose Paystack Split/Subaccount codes for multi-branch beauty spas or franchises.

### 6.5 [Master HRMS Integration] Integrate Paystack Transfers API for Nigerian Payroll Disbursement

Leverage Paystack Transfer Recipients and Bulk Transfers inside Master HRMS Payroll to resolve Nigerian NUBAN bank accounts automatically and disburse monthly salaries and allowances in NGN.
