# WordPress (WooCommerce) — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | WordPress (WooCommerce) |
| **Full Marketplace Title** | WordPress (WooCommerce) – Dash SaaS Add-On |
| **SEO Positioning Headline** | WooCommerce Integration for WordPress Order Management |
| **Slug / Product ID** | `wordpress-woocommerce-dash-saas-add-on` (WP ID: `4545`) |
| **Primary Category** | e-Commerces (`e-commerces`) |
| **All Categories** | e-Commerces |
| **Catalog Popularity Rank** | #53 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 105 sales · 4.8/5 (7 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 13 October 2023 |
| **Last Updated** | 24 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/wordpress-woocommerce-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/woocommerce-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=WordpressWoocommerce |
| **Captured Media Assets** | 8 Product Images · 7 Documentation Screenshots |
| **Documentation Depth** | 9 Sections · 675 Words |

---

## 2. Core Add-On Function

The WordPress (WooCommerce) Add-On integrates external WooCommerce online storefronts directly into WorkDo Dash SaaS, providing unified backend oversight of store Customers, Products, Orders, Categories, Coupons, and Taxes without logging into WordPress. By importing WooCommerce catalog items, categories, and tax configurations directly into Dash SaaS's ProductService core, it bridges e-commerce merchandising with central ERP operations.

### Primary Roles & Actors
- **E-Commerce Store Manager**
- **Catalog & Merchandising Specialist**
- **Order Operations Clerk**
- **Finance & Tax Administrator**

### Key Functional Capabilities
- Company Settings WooCommerce configuration with an Enable/Disable sidebar visibility toggle, exact Store URL, Consumer Key, and Consumer Secret authentication
- Direct Customer management viewing WooCommerce customer profiles (avatar, name, email) and creating new store customers from inside Dash SaaS
- Bidirectional Product catalog management viewing SKU, stock level, price, category, and type, creating/editing/deleting WooCommerce products, and clicking Sync to import items into WorkDo ProductService (auto-creating missing categories and taxes)
- Read-only automated Order Management pulling live WooCommerce orders (Order ID, Customer, Date, Status, Total) with full order detail drill-down
- Full Category, Coupon (code, discount amount, type, usage limit, usage count, expiry), and regional Tax (name, rate, country, state, city) CRUD and Sync tools

### Cross-Module Ecosystem Touchpoints
_Standalone within WorkDo Dash SaaS workspace shell._

---

## 3. High-Level Add-On Flow

Administrators navigate to Settings -> Company Settings -> WooCommerce Settings, toggle the integration On (which reveals both connection inputs and the WooCommerce sidebar menu), and save the WordPress Store URL along with WooCommerce REST API Consumer Key and Consumer Secret. Once connected, store operators access six dedicated sidebar sections: Customers, Products, Orders, Categories, Coupons, and Taxes. Catalog teams can create, edit, or delete products, categories, coupons, and taxes directly from Dash SaaS, or click Sync next to Products, Categories, or Taxes to import them into WorkDo's internal ProductService system (product sync automatically provisions missing internal categories and tax rates). Customer orders automatically stream from WooCommerce into the read-only Orders queue where operations staff inspect complete line-item and fulfillment details via the View action.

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

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Visibility Toggle & Credential Binding | Admin flips Enable/Disable Toggle in WooCommerce Settings and saves Store URL, Consumer Key, and Consumer Secret | Controls sidebar menu registration and stores WooCommerce REST API OAuth/Basic credentials | Mounts Customers, Products, Orders, Categories, Coupons, and Taxes in the left menu when enabled (and hides them completely when disabled) |
| Cascading Product Sync into ProductService | Operator clicks Sync next to a WooCommerce product | Imports product SKU, price, stock, and image into WorkDo ProductService, auto-creating missing internal Category and Tax records if absent | Updates the product's sync status indicator and makes the SKU available across WorkDo quoting, invoicing, and inventory |
| Direct Storefront CRUD | Admin clicks Create, Edit, or Delete on Customers, Products, Categories, Coupons, or Taxes | Dispatches live WooCommerce REST API write requests back to the connected WordPress site | Reflects new coupons, tax rules, categories, or products on the live WooCommerce store immediately |
| Automated Order Retrieval | Customer completes checkout on WordPress WooCommerce and operator opens Orders -> View | Fetches order header, status, totals, and line items from WooCommerce API (blocking manual backend order creation) | Displays Order ID, customer name, date, status, total amount, and complete order details inside Dash SaaS |


---

## 5. Changelog & Version History

- **Published:** 13 October 2023 | **Last Updated:** 24 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.3` | September 23rd 2026 | Updated | Improved responsive UI & RTL in WordPress (WooCommerce) Add-on : WordPress (WooCommerce) Updated |
| `v2.9` | October 12th 2023 | Added | Add-on : Wordpress(Woocommerce) Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Real-Time WooCommerce Webhook Ingestion and Two-Way Stock Sync**
   Supplement manual per-product Sync clicks with HMAC-signed WooCommerce webhooks (`order.created`, `order.updated`, `product.updated`) and push WorkDo Inventory stock adjustments back to WooCommerce to prevent overselling across channels.

2. **[Workflow & Automation] Auto-Convert WooCommerce Orders into Accounting Invoices & Double Entry Journals**
   Allow completed/processing WooCommerce Orders to automatically generate linked WorkDo Sales Invoices, Accounting Customer records, Inventory COGS deductions, and Double Entry revenue/tax postings.

3. **[UX & UI] Bulk Sync, Variable Product/Variation Support, and Order Status Fulfill Controls**
   Add Bulk Sync All Products/Categories/Taxes actions (with progress bars), full handling for WooCommerce Variable Products (size/color variations), and the ability to update WooCommerce order statuses (e.g., Processing -> Completed) and add tracking numbers from Dash SaaS.

4. **[Security & Compliance] Encrypted API Secret Storage, SSL Enforcement, and Multi-Store Scoping**
   Enforce HTTPS-only Store URLs, encrypt Consumer Key/Secret at rest, validate API read/write permissions on save via a Test Connection ping, and support connecting multiple regional WooCommerce storefronts per company.

5. **[Master HRMS Integration] E-Commerce Fulfillment Staff Workload & Storefront Support Attribution**
   Correlate WooCommerce order volume spikes with Master HRMS warehouse/fulfillment shift planning and attribute coupon/affiliate promo codes to internal sales or influencer reps for incentive payouts.
