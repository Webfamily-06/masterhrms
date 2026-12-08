# Shopify Sync — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/shopify-sync-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Shopify Sync – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to sync products, orders, and customers with Shopify in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/shopify-sync-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=ShopifySync |
| **Documented Sections** | 8 |
| **Documentation Word Count** | 479 words |
| **Embedded Workflow Screenshots** | 8 images |
| **Cross-Module References** | Account, System Setup, Workflow |
| **Detected UI Actions** | Sync, Create, View |

---

## 2. End-to-End Functional Flow Explanation

Administrators configure Shopify Sync inside Settings -> System Settings -> Shopify Settings by pasting the exact Shopify Store URL and Admin API Access Token from their Shopify private/custom app settings and clicking Save. Once authorized, five Shopify sections become active in the sidebar: Customer, Product, Order, Categories, and Coupon. Customers, Orders, and Coupons stream automatically from Shopify for centralized inspection (Orders are read-only and cannot be created manually). On the Product and Categories screens, operators can review Shopify items, click Create to register items with internal category and tax mappings, click Sync Again whenever remote Shopify product details change, and manage synced item edits or deletions centrally under WorkDo's Product & Service -> Items and System Setup modules.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Generate Shopify Admin API Access Token"] --> B["Save Exact Store URL and Token in System Settings"]
  B --> C["Authenticate Shopify Store Connection"]
  C --> D["Auto-Pull Shopify Customers, Orders and Coupons"]
  C --> E["View Shopify Products and Categories"]
  E --> F["Create with Category/Tax or Click Sync Again"]
  F --> G["Manage Synced Items in Product & Service Core"]
  D --> H["Inspect Order Details via View Screen"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Shopify Store Authentication | Admin enters Store URL and Admin API Access Token in Shopify Settings and clicks Save | Validates token authorization against the Shopify Admin API endpoint and persists encrypted store connection | Unlocks Customer, Product, Order, Categories, and Coupon pages in the sidebar |
| Product Import & Re-Sync | Operator clicks Create (assigning Category and Tax) or clicks Sync Again after editing a product in Shopify | Fetches latest Shopify product attributes (image, name, status, category) and updates the linked record in Product & Service -> Items | Refreshes product details and tax/category mappings inside Dash SaaS |
| Automated Order & Coupon Sync | Shoppers place orders or store admins configure discount codes in Shopify | Pulls live order summaries (Order ID, Customer, Date, Status, Total) and coupon rules (code, discount, limit, expiry) via Shopify API | Displays up-to-date read-only Orders (with View detail page) and Coupons inside Dash SaaS |
| Cross-Module Catalog Maintenance | User edits or deletes a synced product or category | Routes lifecycle edits/deletions through Product & Service -> Items and Product & Service -> System Setup | Maintains canonical SKU and category governance inside the core WorkDo product catalog |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

This Add-On connects your Shopify online store with your platform, allowing seamless integration between your e-commerce platform and business management system. It helps you efficiently manage customers, products, orders, categories, and coupons by automatically syncing data from Shopify to your platform. With real-time synchronization, you no longer need to update details manually on both platforms. This makes it easier to keep your store information accurate, organized, and accessible from one central location, saving you time and improving your workflow.

### How To Install the Add-On?

To Set Up the Shopify Sync Add-On, you can follow this link: Setup Add-On.

### Settings Configuration

- First, go to Settings, find System Settings, and click on Shopify Settings.
- You’ll need to enter your Store URL and Access Token.
- The Store URL must be entered exactly as it appears for your Shopify store to ensure accurate data retrieval.
- The Access Token must be pasted from your Shopify account’s private app or admin settings; this token authorizes your platform to fetch and sync data from Shopify securely.
- Click Save to finish the setup.

- **UI Screenshot:** `shopify-sync-dash1.webp` — shopify ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/shopify-sync-dash/shopify-sync-dash1.webp))

#### Customer Management

- When you click on Customer in the side menu, you’ll see a list of all your store customers.
- For each customer, you can view their first name, last name, email address, and contact phone number.
- All this information comes directly from your Shopify store.
- You can view customer details without logging into Shopify.

- **UI Screenshot:** `shopify-sync-dash2.webp` — shopify ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/shopify-sync-dash/shopify-sync-dash2.webp))

#### Product Management

- In the Product section, you can view a complete list of products currently available in your Shopify store, with details such as product image,product name, status, category, and a set of available actions.
- To add a new product, click on the “Create” button, which opens a pop-up where you can assign a product category and applicable tax settings before saving.
- If you change products in Shopify, click the “Sync Again” button to update.
- You can edit or delete existing items directly from the Items section under “Product & Service” using the provided management tools.

- **UI Screenshot:** `shopify-sync-dash3.webp` — shopify ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/shopify-sync-dash/shopify-sync-dash3.webp))

- **UI Screenshot:** `shopify-sync-dash4.webp` — shopify ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/shopify-sync-dash/shopify-sync-dash4.webp))

#### Order Management

- Click on Order in the side menu to see all orders from your store.
- Each order shows the Order ID, Customer name, Date, Status, and Total amount.
- To see all details for an order, click the “View” button.
- Orders automatically come from your Shopify store, you can’t add them manually here.

- **UI Screenshot:** `shopify-sync-dash5.webp` — shopify ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/shopify-sync-dash/shopify-sync-dash5.webp))

- **UI Screenshot:** `shopify-sync-dash6.webp` — shopify ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/shopify-sync-dash/shopify-sync-dash6.webp))

#### Category Management

- Click on Categories in the side menu to manage your product categories.
- You’ll see each category’s image and name.
- To create a new category, click the “Create” button, fill in the category details.
- To edit or delete categories, navigate to “System Setup” under “Product & Service”.
- After making changes in Shopify, click “Sync Again” to update your categories.

- **UI Screenshot:** `shopify-sync-dash7.webp` — shopify ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/shopify-sync-dash/shopify-sync-dash7.webp))

#### Coupon Management

- Click on the Coupon given in the side menu to see all your store coupons.
- Each coupon shows its code, discount amount, type, usage limit, and when it expires.
- This information comes directly from your Shopify store.

- **UI Screenshot:** `shopify-sync-dash8.webp` — shopify ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/shopify-sync-dash/shopify-sync-dash8.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (8 screenshots)

> [!TIP]
> **Visual UX Review:** Showcased in 8 product screenshots and 8 documentation screenshots, Shopify Sync mirrors the clean five-section e-commerce admin pattern (Customers, Products, Orders, Categories, Coupons) with product thumbnail tables, Create modal pop-ups for tax/category assignment, inline Sync Again triggers, and full Order View screens—updated in v8.4 for responsive and RTL interfaces.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Settings Configuration | `shopify-sync-dash1.webp` | shopify | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/shopify-sync-dash/shopify-sync-dash1.webp) |
| 2 | Customer Management | `shopify-sync-dash2.webp` | shopify | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/shopify-sync-dash/shopify-sync-dash2.webp) |
| 3 | Product Management | `shopify-sync-dash3.webp` | shopify | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/shopify-sync-dash/shopify-sync-dash3.webp) |
| 4 | Product Management | `shopify-sync-dash4.webp` | shopify | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/shopify-sync-dash/shopify-sync-dash4.webp) |
| 5 | Order Management | `shopify-sync-dash5.webp` | shopify | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/shopify-sync-dash/shopify-sync-dash5.webp) |
| 6 | Order Management | `shopify-sync-dash6.webp` | shopify | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/shopify-sync-dash/shopify-sync-dash6.webp) |
| 7 | Category Management | `shopify-sync-dash7.webp` | shopify | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/shopify-sync-dash/shopify-sync-dash7.webp) |
| 8 | Coupon Management | `shopify-sync-dash8.webp` | shopify | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/shopify-sync-dash/shopify-sync-dash8.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 18 October 2023 | **Last Update:** 06 October 2026
- **Tracked Releases in Master Changelog:** 2
- **v8.4** (October 6th 2026) [Updated]: Improved responsive UI & RTL in Shopify Sync Add-on : Shopify Sync Updated
- **v3.0** (November 20th 2023) [Added]: Add-on : Shopify Sync Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Migrate to Shopify GraphQL Admin API, HMAC Webhooks, and Two-Way Inventory Levels

Shopify deprecated legacy REST product endpoints in favor of GraphQL Admin API: migrate product/variant/inventory queries to GraphQL, register HMAC-verified Shopify webhooks for real-time order/product updates (eliminating manual Sync Again), and push multi-warehouse WorkDo Inventory stock counts back to Shopify Locations.

### 6.2 [Workflow & Automation] Automated Order-to-Invoice, Refund, and Payout Accounting Reconciliation

Automatically convert paid Shopify Orders into WorkDo Sales Invoices, sync Shopify Refunds as Credit Notes, and reconcile Shopify Payout settlement fees into Accounting and Double Entry ledgers.

### 6.3 [UX & UI] In-Place Edit/Delete Controls, Variant Matrix, and Fulfillment Tracking Push

Allow editing synced products/categories and triggering Shopify order fulfillments (with carrier tracking numbers) directly from the Shopify Sync screens instead of forcing users to bounce over to Product & Service -> System Setup.

### 6.4 [Security & Compliance] API Version Pinning, Token Rotation Alerts, and Least-Privilege Scope Validation

Pin and update supported quarterly Shopify API versions centrally, validate exact required Admin API scopes (`read_orders`, `write_products`, `read_customers`, `read_discounts`) on save, and mask/encrypt stored Access Tokens.

### 6.5 [Master HRMS Integration] Peak-Season Warehouse Staffing Forecasts and Customer Support SLA Tracking

Feed daily/seasonal Shopify order surges into Master HRMS Shift Rostering and overtime planning for warehouse pick-pack teams and customer support agents.
