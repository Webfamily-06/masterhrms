# Retainer — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/retainer-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** Retainer – Dash SaaS Add-On
- **Headline (H1):** Retainer Billing Software for Agency Client Agreements
- **Category:** Finance | **Price:** $29 | **Sales:** 108 | **Rating:** 4.8/5 (7 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=Retainer
- **Add-On Documentation Link:** https://workdo.io/documents/retainer-integration-in-dash-saas/

### Product Summary
The Retainer Management System streamlines the creation, tracking, and payment of retainers for products or services. It allows businesses to manage the complete retainer lifecycle, including warehouse and product setup, retainer creation, status tracking, and payment collection, while integrating with invoices and accounting. The system ensures clear visibility of retainer status, payments, and allocations, helping maintain professional client relationships and efficient financial management.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 Retainer Management

The Retainer Management system allows businesses to efficiently handle agreements with their customers. Retainers can be created by selecting a customer, assigning dates, choosing a warehouse, and adding products or services along with prices, quantities, discounts, and taxes. Each retainer is automatically numbered and can include multiple items. Retainers begin in Draft status and can be updated or deleted before being sent to the customer, making it easy to track, manage, and process payments. The system also provides visibility into retainer status and payment progress, ensuring accurate financial tracking and streamlined client management.

**Section Visuals:** `retainer-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/retainer-dash/retainer-dash2.webp))

### 2.2 Retainer Overview & Controls

The Retainer Overview & Controls section provides complete insight into each retainer. It displays all key details including customer information, retainer dates, status, and the items included with their quantities, unit prices, discounts, and taxes. The section also shows the overall financial summary with subtotal, tax, total amount, and balance, as well as any payment allocations, giving you full visibility and control over retainer management. This section helps you monitor retainer progress, track outstanding amounts, and ensures accurate financial management for better decision-making.

**Section Visuals:** `retainer-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/retainer-dash/retainer-dash3.webp))

### 2.3 Retainer Payment

The Retainer Payment section allows you to manage payments made against retainers efficiently. You can record partial or full payments, select the customer and associated retainer, and allocate amounts to specific line items. The system tracks the payment status, updates the retainer status to Partial or Paid accordingly, and provides a clear summary of all payments and allocations. Once payments are completed, retainers can be converted into sales invoices for seamless billing and accounting. This ensures accurate financial tracking and helps maintain clear records of customer transactions.

**Section Visuals:** `retainer-dash4.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/retainer-dash/retainer-dash4.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
Backed by 7 product images and 5 documentation screenshots, Retainer presents two primary tabular workspaces—Retainer List (showing clickable RET numbers, customer, dates with Overdue tags, subtotal, tax, total, color-coded status, and status-specific buttons) and Retainer Payments (Payment Number, Customer, Date, Amount, Bank Account, Status, and Clear/Cancel/View/Delete controls)—plus a clean structured Retainer Detail view, refined for responsive and RTL usage in v8.3.

### Complete Product Image & Screenshot Inventory (7 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `retainer-dash-banner.webp` | retainer | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/retainer-dash/retainer-dash-banner.webp) |
| 2 | `feature` | `retainer-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/retainer-dash/retainer-dash1.webp) |
| 3 | `feature` | `retainer-dash2.webp` | Retainer Management | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/retainer-dash/retainer-dash2.webp) |
| 4 | `feature` | `retainer-dash3.webp` | Retainer Overview & Controls | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/retainer-dash/retainer-dash3.webp) |
| 5 | `feature` | `retainer-dash4.webp` | Retainer Payment | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/retainer-dash/retainer-dash4.webp) |
| 6 | `screenshot` | `retainer-dash5.webp` | retainer | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/retainer-dash/retainer-dash5.webp) |
| 7 | `screenshot` | `retainer-dash6.webp` | retainer | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/retainer-dash/retainer-dash6.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| Warehouse-Filtered Item Selection | User selects a Warehouse in Create Retainer form | Filters Product & Service catalog to items available in the chosen warehouse and locks auto-numbering pattern RET-YYYY-MM-XXX | Populates the item dropdown dynamically and calculates line totals, discounts, taxes, and grand total as items are added |
| Status-Driven Action Gating | Retainer transitions from Draft to Sent, Accepted, Partial/Paid, or Converted | Evaluates allowed state-machine operations for the retainer's current status and compares Due Date against current date | Renders color-coded status badges, Overdue flags on past-due records, and hides destructive actions (like Edit/Delete) once sent |
| Outstanding Retainer Lookup for Payment | Finance clerk opens Create Retainer Payment and picks a Customer | Queries only Accepted retainers with remaining unpaid balance belonging to that client | Displays the Outstanding Retainers panel with Add allocation buttons linked to the chosen Bank Account |
| Payment Clearing & Status Recalculation | Clerk clicks Mark as Cleared on a Retainer Payment row | Marks receipt cleared, recalculates cumulative paid amount vs retainer total, and posts Retainer Payment accounting journal | Transitions parent retainer status to Partial (if balance remains) or Paid (if settled in full) |
| Sales Invoice Conversion | User clicks Convert to Invoice on an accepted/paid retainer | Copies customer, items, tax, and advance payment allocations into a linked Sales Invoice and fires Double Entry Retainer-to-Invoice posting | Creates the new Sales Invoice and marks the retainer status as Converted |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (14 extracted of 7)
- **Matteo Ricci** (2025-01-09) : Adjusts perfectly to various needs
- **Matteo Ricci** (2025-01-09) : Adjusts perfectly to various needs
- **Hiba Al-Zayani** (2025-01-01) : Design is sleek and professional
- **Hiba Al-Zayani** (2025-01-01) : Design is sleek and professional
- **Andreia Gomes** (2024-09-23) : The system performance is excellent
- **Andreia Gomes** (2024-09-23) : The system performance is excellent
- **Isabella Ricci** (2024-08-26) : The system’s scalability makes it adaptable to growing needs
- **Isabella Ricci** (2024-08-26) : The system’s scalability makes it adaptable to growing needs
- **Bassam Khoury** (2024-05-22) : Bugs are minimal and handled quickly
- **Bassam Khoury** (2024-05-22) : Bugs are minimal and handled quickly
- **Butler** (2024-04-10) : _Rating only_
- **Butler** (2024-04-10) : _Rating only_
- **Dac style4** (2024-01-06) : the Team deserve 5 Star for following reason; 1- Customer Support2- Feature Availability3- Design Quality 4- Documentation Quality
- **Dac style4** (2024-01-06) : the Team deserve 5 Star for following reason; 1- Customer Support2- Feature Availability3- Design Quality 4- Documentation Quality


---

## 6. Related Add-Ons Featured on Page

- **Sign-In With Microsoft** (`sign-in-with-microsoft-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/sign-in-with-microsoft-dash-saas-add-on/)
- **Zapier** (`zapier-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/zapier-dash-saas-add-on/)
- **microsoft-to-do** (`microsoft-to-do-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/microsoft-to-do-dash-saas-add-on/)
- **AI Business Advisor** (`ai-business-advisor-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/ai-business-advisor-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Progressive Retainer Drawdown Across Multiple Invoices (`Workflow & Automation`)
Allow an upfront client retainer deposit to be drawn down incrementally across multiple monthly invoices or approved timesheet batches—tracking remaining unearned liability balance—rather than forcing a single one-time full conversion.

### 2. Decouple Service Retainers From Mandatory Warehouse Selection (`UX & UI`)
Make Warehouse selection optional for pure intangible/service retainers (such as legal, consulting, or staffing retainers) so agencies are not forced to configure dummy Purchase Warehouses before billing services.

### 3. Client Self-Service Portal Approval and Online Payment Links (`Architecture & API`)
Expose a tokenized client portal link on Sent retainers so customers can review line items, digitally Accept/Reject with comments, and pay the retainer deposit directly via Stripe/PayPal with automatic payment clearing.

### 4. Unearned Revenue Liability Tracking (ASC 606 / IFRS 15) (`Security & Compliance`)
Enforce booking cleared retainer payments into a Deferred/Unearned Revenue liability account until milestone delivery or invoice conversion recognizes revenue, preventing premature income overstatement.

### 5. Dedicated Team Retainer Allocation and Utilization Burn Tracking (`Master HRMS Integration`)
Connect client retainer agreements to Master HRMS employee project allocations and Timesheet hours so agencies see live retainer hours burned vs contracted monthly hours and get early overage alerts.
