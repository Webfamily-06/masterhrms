# PowerTranz — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/powertranz-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** PowerTranz – Dash SaaS Add-On
- **Headline (H1):** PowerTranz Payment Gateway Integration for the Caribbean
- **Category:** Payment Gateways | **Price:** $19 | **Sales:** 5 | **Rating:** 5/5 (1 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=PowerTranz
- **Add-On Documentation Link:** https://workdo.io/documents/powertranz-payment-gateway-in-dash-saas/

### Product Summary
Supported Country: Bermuda, Cayman Islands, Bahamas, Barbados, Jamaica, Trinidad and Tobago

Supported Currency: US Dollar (USD), Bermudian Dollar (BMD), Eastern Caribbean Dollar (XCD), Jamaican Dollar (JMD), Trinidad and Tobago Dollar (TTD)

PowerTranz is a secure and reliable payment gateway designed for Caribbean businesses. It enables seamless online transactions with real-time processing and easy website integration. A PCI-compliant infrastructure, it ensures top-tier payment security. PowerTranz is built for performance, scalability, and user convenience. Start accepting payments online quickly and confidently with PowerTranz.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 API Key Settings Page for PowerTranz Integration

The API Key Settings Page for PowerTranz Integration allows you to securely connect your application or platform with the PowerTranz payment gateway. By entering your merchant credentials on this page, you enable your system to communicate directly with PowerTranz services, supporting secure and streamlined payment processing. The Superadmin and Company accounts use separate integration setups but follow a unified integration structure for consistency, with the Superadmin handling subscription-based plan payments and the Company managing customer-facing transactions and service payments.

**Section Visuals:** `powertranz-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/powertranz-dash/powertranz-dash2.webp))

### 2.2 Seamless Plan Payments

PowerTranz Payment allows you to manage recurring payments for subscription-based plans effortlessly. Enable customers to initiate and authorise plan payments securely, ensuring a smooth and consistent payment process for ongoing services.

**Section Visuals:** `powertranz-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/powertranz-dash/powertranz-dash3.webp))

### 2.3 Payment Management

This payment method is used on the Company side to collect payments across a variety of business services and customer transactions, such as bookings, appointments, beauty spa services, course purchases (LMS), hotel and room reservations, and other similar services. Companies can accept payments from their customers through PowerTranz using globally supported methods, dedicated areas, catering to the preferences of customers in the region, all processed securely with real-time tracking and complete transaction transparency.

- Bookings
- Beauty Spa Management
- LMS
- Parking Management
- Laundry Management
- Events Management
- Hotel&Room Management
- More+

**Section Visuals:** `powertranz-dash4.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/powertranz-dash/powertranz-dash4.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
The 5 product images and 2 documentation views depict a clear four-field PowerTranz Settings card (Mode dropdown, PowerTranz ID, PowerTranz Password, and conditional Production URL input) across both Super Admin and Company settings panels. Because PowerTranz assigns merchant-specific production URLs, the conditional Production URL field is an essential detail; however, the settings UI currently lacks URL-pattern validation or a test-connection button, and the documentation contains minor pluralization typos ('credentialss', 'moduless').

### Complete Product Image & Screenshot Inventory (5 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `powertranz-dash-banner.webp` | PowerTranz | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/powertranz-dash/powertranz-dash-banner.webp) |
| 2 | `feature` | `powertranz-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/powertranz-dash/powertranz-dash1.webp) |
| 3 | `feature` | `powertranz-dash2.webp` | API Key Settings Page for PowerTranz Integration | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/powertranz-dash/powertranz-dash2.webp) |
| 4 | `feature` | `powertranz-dash3.webp` | Seamless Plan Payments | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/powertranz-dash/powertranz-dash3.webp) |
| 5 | `feature` | `powertranz-dash4.webp` | Payment Management | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/powertranz-dash/powertranz-dash4.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| Credential & Endpoint Configuration | Admin selects Sandbox or Production mode and saves PowerTranz ID, Password, and Production URL | Stores credentials, validates required Production URL when Production mode is selected, and activates PowerTranz | Displays saved confirmation and surfaces PowerTranz across eligible checkout screens |
| SPI Authentication & 3DS2 Initiation | Customer pays for a Plan, Booking, Beauty Spa Gift Card, or LMS course via PowerTranz | Sends authenticated request with PowerTranz-PowerTranzId/Password headers and ISO-4217 numeric currency code | Presents 3DS2 challenge frame or processes frictionless authorization seamlessly |
| Two-Step SPI Payment Completion | 3DS2 callback returns SpiToken to Dash SaaS after cardholder authentication | Server invokes PowerTranz `/api/spi/payment` endpoint with SpiToken and validates `IsoResponseCode === '00'` | Confirms settlement, stores TransactionIdentifier, and activates booking or SaaS plan |
| Caribbean Acquirer Decline or Timeout | Issuing bank fails 3DS2 challenge or returns non-00 ISO response code (e.g., 05 Do Not Honor) | Logs ISO response and ECI value without fulfilling booking or upgrading subscription | Displays user-friendly decline notification allowing card retry |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (2 extracted of 1)
- **Layla Al-Hassan** (2025-09-09) : The addons improved our efficiency a lot
- **Layla Al-Hassan** (2025-09-09) : The addons improved our efficiency a lot


---

## 6. Related Add-Ons Featured on Page

- **Financial Goal** (`financial-goal-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/financial-goal-dash-saas-add-on/)
- **Paystack** (`paystack-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/paystack-dash-saas-add-on/)
- **Queue Management** (`queue-management-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/queue-management-dash-saas-add-on/)
- **Fix Equipment** (`fix-equipment-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/fix-equipment-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Enforce Strict Production URL Allowlist to Prevent Tenant SSRF Attacks (`Security & Compliance`)
Allowing Company Admins to enter an arbitrary `Production URL` creates a Server-Side Request Forgery (SSRF) risk if unvalidated. Restrict the Production URL field strictly to HTTPS domains matching PowerTranz/FAC hostnames (e.g., `*.ptranz.com` / `*.firstatlanticcommerce.com`) and encrypt stored PowerTranz Passwords at rest.

### 2. Implement Explicit ISO-4217 Numeric Currency Mapping & Two-Step SPI Completion (`Architecture & API`)
PowerTranz API requires ISO-4217 numeric currency codes (`840` USD, `060` BMD, `951` XCD, `388` JMD, `780` TTD). Maintain an authoritative alpha-to-numeric currency map and guarantee server-side `/api/spi/payment` completion with idempotent TransactionIdentifier checks.

### 3. Add Automated Void, Capture & Refund Workflows for Hospitality/Spa Deposits (`Workflow & Automation`)
Caribbean resort, spa, and parking operators frequently pre-authorize deposits. Expose PowerTranz Auth-Only, Capture, Void, and Refund API actions directly on Dash SaaS booking records.

### 4. Provide Sandbox Certification Checklist & Live Credential Connectivity Test (`UX & UI`)
Because PowerTranz issues Production credentials only after sandbox certification testing, embed an interactive 'Run Sandbox Test Transaction' button in PowerTranz Settings that outputs the TransactionIdentifier and 3DS2 payload needed for FAC onboarding approval.

### 5. Multi-Island Caribbean HRIS Billing & Multi-Currency Treasury Reconciliation (`Master HRMS Integration`)
Integrate PowerTranz into Master HRMS for regional Caribbean employers operating across Barbados, Jamaica, Trinidad, and Cayman Islands so tenant billing, employee training payments, and multi-currency (XCD/JMD/TTD/BMD/USD) ledger settlements synchronize cleanly.
