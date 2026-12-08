# WordPress (WooCommerce) — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/woocommerce-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | WooCommerce – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to sync products, orders, and customers with WooCommerce in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/woocommerce-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=WordpressWoocommerce |
| **Documented Sections** | 9 |
| **Documentation Word Count** | 675 words |
| **Embedded Workflow Screenshots** | 7 images |
| **Cross-Module References** | Core Dash SaaS Workspace |
| **Detected UI Actions** | Create, Sync, View |

---

## 2. End-to-End Functional Flow Explanation

Administrators navigate to Settings -> Company Settings -> WooCommerce Settings, toggle the integration On (which reveals both connection inputs and the WooCommerce sidebar menu), and save the WordPress Store URL along with WooCommerce REST API Consumer Key and Consumer Secret. Once connected, store operators access six dedicated sidebar sections: Customers, Products, Orders, Categories, Coupons, and Taxes. Catalog teams can create, edit, or delete products, categories, coupons, and taxes directly from Dash SaaS, or click Sync next to Products, Categories, or Taxes to import them into WorkDo's internal ProductService system (product sync automatically provisions missing internal categories and tax rates). Customer orders automatically stream from WooCommerce into the read-only Orders queue where operations staff inspect complete line-item and fulfillment details via the View action.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Toggle On WooCommerce in Company Settings"] --> B["Save Store URL, Consumer Key and Consumer Secret"]
  B --> C["Mount 6 WooCommerce Sidebar Modules"]
  C --> D["Create/Edit Products, Categories, Coupons and Taxes"]
  D --> E["Click Sync to Import Products, Categories and Taxes to ProductService"]
  C --> F["View or Create Store Customers"]
  C --> G["Pull Live WooCommerce Orders Read-Only Queue"]
  G --> H["Inspect Order Details via View Screen"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Visibility Toggle & Credential Binding | Admin flips Enable/Disable Toggle in WooCommerce Settings and saves Store URL, Consumer Key, and Consumer Secret | Controls sidebar menu registration and stores WooCommerce REST API OAuth/Basic credentials | Mounts Customers, Products, Orders, Categories, Coupons, and Taxes in the left menu when enabled (and hides them completely when disabled) |
| Cascading Product Sync into ProductService | Operator clicks Sync next to a WooCommerce product | Imports product SKU, price, stock, and image into WorkDo ProductService, auto-creating missing internal Category and Tax records if absent | Updates the product's sync status indicator and makes the SKU available across WorkDo quoting, invoicing, and inventory |
| Direct Storefront CRUD | Admin clicks Create, Edit, or Delete on Customers, Products, Categories, Coupons, or Taxes | Dispatches live WooCommerce REST API write requests back to the connected WordPress site | Reflects new coupons, tax rules, categories, or products on the live WooCommerce store immediately |
| Automated Order Retrieval | Customer completes checkout on WordPress WooCommerce and operator opens Orders -> View | Fetches order header, status, totals, and line items from WooCommerce API (blocking manual backend order creation) | Displays Order ID, customer name, date, status, total amount, and complete order details inside Dash SaaS |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The WooCommerce Add-On connects your WooCommerce store directly with your platform, allowing you to manage all your eCommerce data in one place. With this integration, you can easily access and update your customers, products, orders, categories, coupons, and tax settings without switching between different systems.

### How To Install the Add-On?

To Set Up the WordPress WooCommerce Add-On, you can follow this link: Setup Add-On.

### WooCommerce Settings Configuration

- First, go to Settings, find Company Settings, and click on WooCommerce Settings.
- The Enable/Disable Toggle controls whether WooCommerce appears in the side menu. When off, WooCommerce is hidden, and you can’t enter connection details. When on, you can enter your store information and see WooCommerce in your side menu.
- You’ll need to enter your store URL, Consumer Key, and consumer secret. In the Store URL, type the exact store URL of your WordPress store.
- Enter the Consumer Key generated from your WordPress store. This key allows you to integrate WordPress data with the WorkDo Dash.
- Enter the Consumer Secret generated from your WordPress store. This key, along with the Consumer Key, enables seamless integration of WordPress data with WorkDo Dash. Click Save to finish the setup.

- **UI Screenshot:** `wordpress-woocommerce-dash1.webp` — woocommerce ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/wordpress-woocommerce-dash/wordpress-woocommerce-dash1.webp))

### Customer Management

- When you click on Customers in the side menu, you’ll see a list of all your store customers. For each customer, you can see their profile picture, first name, last name, email address, and phone number.
- All this information comes directly from your WooCommerce store. You can view customer details without logging into WordPress. Click the “Create” button to add new customers directly from the platform.

- **UI Screenshot:** `wordpress-woocommerce-dash2.webp` — woocommerce ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/wordpress-woocommerce-dash/wordpress-woocommerce-dash2.webp))

### Product Management

- Go to Products in the side menu to see all your store products. Each product shows its image, name, SKU, stock level, price, category, and type.
- Click the “Sync” button next to any product to import it into your ProductService system for enhanced management.
- When you sync products, categories and taxes are automatically created if they don’t exist in your system. Click on the “Create” button to create a product directly in WooCommerce.
- You can edit or delete products from the items page easily. Click the “View” button to see detailed product information and sync status. Use the filter options to sort products by category, type, or status for better organization.
- If you change products in WordPress, click the “Sync” button to update and maintain synchronization between systems.

- **UI Screenshot:** `wordpress-woocommerce-dash3.webp` — woocommerce ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/wordpress-woocommerce-dash/wordpress-woocommerce-dash3.webp))

### Order Management

- Navigate to Orders in the side menu to see all orders from your store. Each order shows the Order ID, customer name, date, status, and total amount.
- To see all details for an order, click the “View” button. Orders automatically come from your WordPress store; you can’t add them manually here.

- **UI Screenshot:** `wordpress-woocommerce-dash4.webp` — woocommerce ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/wordpress-woocommerce-dash/wordpress-woocommerce-dash4.webp))

### Category Management

- Click on Categories in the side menu to manage your product categories. You’ll see each category’s image, name, display type, and description. To create a new category, click the “Create” button and fill in the category details.
- Click the “Sync” button to import categories from WooCommerce into your system for better management. To edit or delete categories, use the management tools provided on the page. After making changes in WordPress, click “Sync” to update your categories and maintain consistency.

- **UI Screenshot:** `wordpress-woocommerce-dash5.webp` — woocommerce ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/wordpress-woocommerce-dash/wordpress-woocommerce-dash5.webp))

### Coupon Management

- Navigate to Coupons in the side menu to see all your store coupons. Each coupon shows its code, discount amount, type, usage limit, how many times it’s been used, and when it expires.
- This information comes directly from your WooCommerce store. Click the “Create” button to add new coupons directly from the platform. You can edit or delete existing coupons using the management options available.

- **UI Screenshot:** `wordpress-woocommerce-dash6.webp` — woocommerce ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/wordpress-woocommerce-dash/wordpress-woocommerce-dash6.webp))

### Tax Management

- Click on Taxes in the side menu to manage your store’s tax settings. You’ll see tax names, rates, country, state, and city. To add a new tax, click the “Create” button, enter the tax details, and save.
- Click the “Sync” button to import tax settings from WooCommerce into your system. To edit or delete taxes, use the management tools provided on the page. After changing taxes in WordPress, click “Sync” to update the information and ensure both systems stay synchronized.

- **UI Screenshot:** `wordpress-woocommerce-dash7.webp` — woocommerce ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/wordpress-woocommerce-dash/wordpress-woocommerce-dash7.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (7 screenshots)

> [!TIP]
> **Visual UX Review:** Represented by 8 product images and 7 documentation screenshots, WooCommerce mirrors a clean six-tab/six-page e-commerce back-office (Customers, Products, Orders, Categories, Coupons, Taxes) featuring product thumbnails, stock/SKU columns, inline Sync buttons, sync-status views, and coupon usage-limit counters—upgraded for responsive and RTL rendering in v8.3.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | WooCommerce Settings Configuration | `wordpress-woocommerce-dash1.webp` | woocommerce | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/wordpress-woocommerce-dash/wordpress-woocommerce-dash1.webp) |
| 2 | Customer Management | `wordpress-woocommerce-dash2.webp` | woocommerce | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/wordpress-woocommerce-dash/wordpress-woocommerce-dash2.webp) |
| 3 | Product Management | `wordpress-woocommerce-dash3.webp` | woocommerce | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/wordpress-woocommerce-dash/wordpress-woocommerce-dash3.webp) |
| 4 | Order Management | `wordpress-woocommerce-dash4.webp` | woocommerce | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/wordpress-woocommerce-dash/wordpress-woocommerce-dash4.webp) |
| 5 | Category Management | `wordpress-woocommerce-dash5.webp` | woocommerce | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/wordpress-woocommerce-dash/wordpress-woocommerce-dash5.webp) |
| 6 | Coupon Management | `wordpress-woocommerce-dash6.webp` | woocommerce | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/wordpress-woocommerce-dash/wordpress-woocommerce-dash6.webp) |
| 7 | Tax Management | `wordpress-woocommerce-dash7.webp` | woocommerce | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/wordpress-woocommerce-dash/wordpress-woocommerce-dash7.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 13 October 2023 | **Last Update:** 24 September 2026
- **Tracked Releases in Master Changelog:** 2
- **v8.3** (September 23rd 2026) [Updated]: Improved responsive UI & RTL in WordPress (WooCommerce) Add-on : WordPress (WooCommerce) Updated
- **v2.9** (October 12th 2023) [Added]: Add-on : Wordpress(Woocommerce) Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Real-Time WooCommerce Webhook Ingestion and Two-Way Stock Sync

Supplement manual per-product Sync clicks with HMAC-signed WooCommerce webhooks (`order.created`, `order.updated`, `product.updated`) and push WorkDo Inventory stock adjustments back to WooCommerce to prevent overselling across channels.

### 6.2 [Workflow & Automation] Auto-Convert WooCommerce Orders into Accounting Invoices & Double Entry Journals

Allow completed/processing WooCommerce Orders to automatically generate linked WorkDo Sales Invoices, Accounting Customer records, Inventory COGS deductions, and Double Entry revenue/tax postings.

### 6.3 [UX & UI] Bulk Sync, Variable Product/Variation Support, and Order Status Fulfill Controls

Add Bulk Sync All Products/Categories/Taxes actions (with progress bars), full handling for WooCommerce Variable Products (size/color variations), and the ability to update WooCommerce order statuses (e.g., Processing -> Completed) and add tracking numbers from Dash SaaS.

### 6.4 [Security & Compliance] Encrypted API Secret Storage, SSL Enforcement, and Multi-Store Scoping

Enforce HTTPS-only Store URLs, encrypt Consumer Key/Secret at rest, validate API read/write permissions on save via a Test Connection ping, and support connecting multiple regional WooCommerce storefronts per company.

### 6.5 [Master HRMS Integration] E-Commerce Fulfillment Staff Workload & Storefront Support Attribution

Correlate WooCommerce order volume spikes with Master HRMS warehouse/fulfillment shift planning and attribute coupon/affiliate promo codes to internal sales or influencer reps for incentive payouts.
