# DreamsPOS (Brightway Market) — Admin & Super-Admin Complete Documentation

> **Application URL:** `https://dreamspos.dreamsmarketplace.com/signin`  
> **Demo Account:** `admin@yopmail.com` / `admin@123` (**Jordan Ellis**, Role: `Admin`)  
> **Verification Method:** Live full-route exploration via Playwright MCP HTTP (`139` Admin routes crawled, interactive POS/Dashboard/Settings/RBAC probes) combined with REA MCP static frontend bundle & CSS analysis.

---

## 1. Role Overview, Scope & Authentication Flow

### 1.1 Super-Admin, Admin & Client/Customer Architecture Note
Analysis of the live `/api/roles` registry and the application's RBAC guard (`new Set(["admin", "superadmin"])`) confirms the exact role architecture of this DreamsPOS deployment:

| Role in System | Login Demo Account | Privilege Tier | Store Scope | Landing Route |
| :--- | :--- | :--- | :--- | :--- |
| **Admin** *(equivalent to `superadmin`)* | `admin@yopmail.com` / `admin@123` | **Unrestricted Super-Privilege** — bypasses per-module denials (`isAdmin === true`) | **Global** (`storeIds: []`, all stores) | `/dashboard` |
| **Store Manager** | `manager@yopmail.com` / `manager@123` | Operational CRUD; read-only HRM; no finance delete; no Users/Roles/Settings | Assigned stores (`Court Street`, `Hoboken`) | `/dashboard` |
| **Cashier** | `cashier@yopmail.com` / `cashier@123` | POS & Sales create/write (no delete); read-only Inventory & People | Single store (`Court Street`) | `/dashboard/sales` |
| **Customer** *(Client)* | No demo login on `/signin` | Managed as shopper/client records under `/customers` & `/users` (role resolver maps `customer` → `/pos`) | N/A | `/pos` |

> [!NOTE]
> There is **no separate multi-tenant Super-Admin portal** or standalone Client portal login on `/signin`. Both `admin` and `superadmin` normalize to the same full-access `Admin` tier inside the RBAC engine, and Clients/Customers are managed inside **People & Locations** (`/customers`, `/customer-payments`, `/customer-statements`).

### 1.2 Admin Module Permission Matrix
The RBAC engine enforces **7 granular actions** (`read`, `write`, `create`, `delete`, `import`, `export`, `approve`) across **10 modules**. For `Admin` / `superadmin`, every action is granted across all 10 modules:

| Module Key | Granted Actions | Key Controlled Routes |
| :--- | :--- | :--- |
| `dashboard` | `read, write, create, delete, import, export` | `/dashboard`, `/dashboard/sales` |
| `inventory` | `read, write, create, delete, import, export` | `/products`, `/products/new`, `/low-stock`, `/expired-products`, `/categories`, `/subcategories`, `/brands`, `/units`, `/variant-attributes`, `/warranties`, `/stock`, `/batches`, `/stock-takes`, `/stock-adjustments`, `/stock-transfers`, `/warehouse-stock`, `/in-transit`, `/stock-history`, `/print-barcodes`, `/print-qr-codes` |
| `sales` | `read, write, create, delete, import, export` | `/pos`, `/pos-orders`, `/sales`, `/online-orders`, `/shift-history`, `/invoice`, `/quotations`, `/sales-returns`, `/customer-payments`, `/customer-statements`, `/discount-plans`, `/discounts`, `/coupons`, `/gift-cards`, `/reports/sales-returns`, `/reports/receivables-aging` |
| `purchases` | `read, write, create, delete, import, export` | `/purchases`, `/purchase-orders`, `/purchase-returns`, `/supplier-payments`, `/reports/purchase-returns` |
| `finance` | `read, write, create, delete, import, export` | `/incomes`, `/income-categories`, `/expenses`, `/expense-categories`, `/accounts`, `/money-transfers`, `/account-statement`, `/financial-posting`, `/balance-sheet`, `/trial-balance`, `/cash-flow`, `/accounting/*` |
| `peoples` | `read, write, create, delete, import, export` | `/customers`, `/suppliers`, `/stores`, `/warehouses` |
| `hrm` | `read, write, create, delete, import, export` | `/billers`, `/employees`, `/departments`, `/designations`, `/shifts`, `/attendance`, `/leaves`, `/leave-types`, `/holidays`, `/payroll`, `/payslips` |
| `reports` | `read, write, create, delete, import, export` | All 23 `/reports/*` analytics & tax pages |
| `usermanagement` | `read, write, create, delete, import, export` | `/users`, `/roles`, `/permissions`, `/delete-account` |
| `settings` | `read, write, create, delete, import, export` | `/settings` & all 25 `/settings/*` pages (plus personal `/profile`, `/settings/security`, `/settings/device`, `/settings/notifications`) |

### 1.3 Sign-In Screen (`/signin`) & Authentication Flow
- **UI Layout:** Split two-column screen — left column displays Brightway Market logo, Sign In form, and interactive **Demo Credentials** card; right column displays a full-height retail POS checkout hero image (`signin-hero-pos`).
- **Form Elements:**
  - `Email *` (`input[type="email"]`, name `email`)
  - `Password *` (`input[type="password"]`, name `password`, with visibility toggle icon)
  - `Remember me` (`input[type="checkbox"]`, name `rememberMe`)
  - `Sign In` (`button[type="submit"]`, `.btn-primary.w-100`)
- **Demo Credentials Widget:** Displays cards for **Admin**, **Manager**, and **Cashier**, each with a **`Use`** button (auto-fills form inputs) and **`Copy email`** / **`Copy password`** clipboard icons.
- **Demo Mode Guardrail:** In this public demo (`GET /api/auth/demo-mode`), system settings and role-permission mutation forms display a banner: *"Demo Mode: Some system settings and administrative actions are disabled to protect the demonstration environment."*

```mermaid
sequenceDiagram
    participant U as Admin User
    participant UI as React SPA (/signin)
    participant API as Backend REST API
    participant LS as localStorage

    U->>UI: Click "Use" (Admin) & Submit Sign In
    UI->>API: GET /api/license/status, /api/auth/setup/status, /api/settings/branding
    UI->>API: POST /api/auth/login (email, password)
    API-->>UI: 200 OK (access_token, refresh_token, user + permissions)
    UI->>LS: Persist retailpos_access_token, retailpos_refresh_token, current_user
    UI->>API: Parallel Bootstrap: /api/auth/me, /api/auth/me/stores, /api/stores, /api/settings, /api/languages, /api/users/:id/notification-preferences
    UI->>UI: Evaluate roleDashboard xC("admin") -> /dashboard
    UI->>API: Load Executive Dashboard KPIs, Charts & Bell Alert Probes
    UI-->>U: Render /dashboard (Executive Dashboard)
```

---

## 2. Global UI Shell, Design System & Animations

### 2.1 Persistent Application Shell
Every authenticated non-POS route mounts inside the unified layout shell:
1. **Top Header Bar (`.header`):**
   - **Brand Logo & Sidebar Collapse Toggle** (`Collapse sidebar` / mobile drawer `.mobile_btn`)
   - **Global Search Trigger (`dp-gs-trigger`):** `Search pages, products, sales and customers` with keyboard shortcuts **`Ctrl+K`** / **`Cmd+K`** or **`/`** (opens animated command palette modal searching pages, products, sales, and customers).
   - **Quick-Create Launcher (`Add New` dropdown):** Grid of 9 instant shortcuts — `Category` (`/categories`), `Product` (`/products/new`), `Sale` (`/pos`), `Quotation` (`/quotations`), `Return` (`/sales-returns`), `Customer` (`/customers`), `Biller` (`/billers`), `Supplier` (`/suppliers`), `Transfer` (`/stock-transfers`).
   - **Direct `POS` Button (`.dp-pos-btn`):** Launches full-screen POS v2 terminal (`/pos`).
   - **Store Selector:** Admin can switch context between `All stores`, `Brightway Market - Court Street`, and `Brightway Market - Hoboken`.
   - **Language Switcher:** `EN English`, `AR العربية (RTL)`, `FR Français`, `ES Español`.
   - **Theme Switcher:** `Light`, `Dark`, `System (Follows this device)`.
   - **Fullscreen Toggle:** Toggles browser fullscreen API.
   - **Notifications Bell (with live unread badge count):** Dropdown listing live derived alerts (New online orders, Pending payments, Low stock, Out of stock, Expired batches, Customer balances due, Pending POs) with per-item `Mark as read`, `Remove`, `Refresh`, and `View All` (`/activities`).
   - **User Profile Menu:** Links to `My Profile` (`/profile`), `Account Settings` (`/settings/security`), `Change Password` (`/settings/security?section=password`), `This Device` (`/settings/device`), and `Sign Out`.
2. **Collapsible Left Sidebar (`.sidebar`):** Grouped into 9 top-level sections (`Main`, `Inventory`, `Sales`, `Promotions`, `Purchases`, `Finance & Accounts`, `People & Locations`, `HRM`, `Reports`, `Settings`) with collapsible accordion submenus and `SimpleBar` custom scrollbars.
3. **Standard Page Toolbar Pattern:** Nearly every module page features a uniform header with title + explanatory subtitle, **`Refresh`** button, **`Collapse`** header toggle, **`Import`** / **`Export`** (CSV/XLSX/PDF via `xlsx` + `jsPDF`), primary **`Add / Create`** CTA button, clickable KPI filter strip, search + multi-select filter bar, **`Table | Grid`** view switcher (on catalog/people/HRM screens), and pagination footer.

### 2.2 Theme, Layout & Typography Tokens
Stored in `localStorage` (`appearanceDefaultsSnapshot`, `dataTheme`, `dataColor`, `dataLayout`, `dataWidth`, `dataSidebar`, `dataTopBar`, `fontFamily`, `rtl`):
- **Themes (`[data-theme]` / `[data-bs-theme]`):** `light`, `dark`, `classic`, `system`.
- **Accent Colors (`[data-color]`):** `primary`, `brightblue`, `lunargreen`, `lavendar`, `magenta`, `chromeyellow`, `orange`.
- **Layout Modes (`[data-layout]` / `[data-layout-style]`):** `default`, `mini`, `twocolumn`, `horizontal`, `detached`, `without-header`, `modern`, `collapsed`.
- **Container Width (`[data-width]`):** `fluid`, `box`.
- **Sidebar & Topbar Palettes:** 14 sidebar color presets (`sidebarcolorone`–`sidebarcolorfourteen` + `light`) and 14 topbar presets (`topbarcolorone`–`topbarcolorfourteen` + `white`).
- **Fonts:** `Nunito` (default), `Inter`, `Poppins`, `Roboto` + RTL mirroring (`[data-simplebar-direction="rtl"]`).

### 2.3 Complete Animation & Motion System
Extracted directly from the production stylesheet (`index.css`, 42 `@keyframes` total):

| Keyframe Name | Target Selector / Component | Duration & Curve | Visual Purpose |
| :--- | :--- | :--- | :--- |
| `app-loader-rotate` | `.app-loader` SVG ring | Linear infinite (`0→360deg`) | Initial SPA bootstrap spinner |
| `app-loader-sweep` | `.app-loader__arc` | Indeterminate stroke-dasharray sweep | Material-style expanding/contracting spinner arc |
| `app-loader-bar` | `.app-loader__bar span` | Indeterminate horizontal slide (`-100%→260%`) | Top route/data loading progress bar |
| `whirly-loader` | `.whirly-loader` | `1.25s linear infinite` | Full-page / section overlay spinner |
| `dp-gs-fade` | Global Search backdrop (`Ctrl+K`) | Opacity `0→1` | Smooth overlay dim on command palette open |
| `dp-gs-rise` | Global Search dialog (`Ctrl+K`) | Opacity `0→1`, `translateY(-6px→0)` | Crisp modal entrance transition |
| `dp-gs-rotate` / `dp-hc-rotate` | Search & header refresh buttons | `0→360deg` linear infinite | Spinning refresh/searching feedback icon |
| `pos-v2-flash` | `.pos-v2-line.is-flash` | `0.6s ease-out` primary-tint fade | Highlights cart row whenever an item is scanned/added |
| `pos-v2-pulse` | `.pos-v2-conn-pill.is-syncing .pos-v2-conn-dot` | `1s infinite` opacity pulse (`1→0.3`) | Live till server-sync indicator dot |
| `pos-v2-shimmer` | `.pos-v2-skeleton` | Background slide (`200%→-200%`) | POS product card loading skeleton |
| `pos-v2-rotate` | `.pos-v2-spin` | `1s linear infinite` | POS checkout/refresh spinner |
| `dp-att-pulse` | `.dp-att-dot.is-working` | `1.6s infinite` expanding `#2563eb` ring shadow | Live pulsing beacon for currently clocked-in staff |
| `dp-cat-shimmer` / `dp-cat-rotate` | `.dp-cat-card.is-skeleton`, `.dp-cu-avatar` | `200%` linear shimmer / `1s` spin | Catalogue & Customer grid card placeholders |
| `dp-sr-shimmer` / `dp-rp-shimmer` / `dp-inv-shimmer` | Reports, Sales Reports & Invoice skeletons | Horizontal gradient sweep (`100%→-100%`) | Chart & table loading placeholders |
| `dp-pd-pulse` / `dp-term-pulse` / `dp-set-pulse` | Product Details, Terminals & Settings skeletons | `1.4s ease-in-out infinite` (`opacity: 0.45`) | Subtle opacity pulse during async fetch |
| `dp-set-spin` | `.dp-spin` | `1s linear infinite` | Settings save & health-check spinner |
| `progress-animate` / `progress-bar-stripes` | Bootstrap progress bars | Width grow / striped slide | Quota, stock & payroll progress bars |
| `p-component-overlay-enter/leave-animation` | PrimeReact overlays & dropdowns | Enter/leave transition | Smooth select, datepicker & dialog transitions |

---

## 3. Complete Admin Navigation & Sidebar Hierarchy

Admin has visibility into **all 10 sidebar domains** (plus additional sub-routes reachable via **All Settings** `/settings`, topbar, and detail views — `139` live-verified routes total):

1. **Main:** Dashboard (`/dashboard`) *(also Sales Dashboard `/dashboard/sales`)*
2. **Inventory:**
   - *Products:* Products (`/products`), Create Product (`/products/new`), Low Stock (`/low-stock`), Expired Products (`/expired-products`)
   - *Catalogue:* Categories (`/categories`), Subcategories (`/subcategories`), Brands (`/brands`), Units (`/units`), Variant Attributes (`/variant-attributes`), Warranties (`/warranties`)
   - *Batch & Inventory:* Manage Stock (`/stock`), Batches & Expiry (`/batches`), Stock Reconciliation (`/stock-takes`), Stock Adjustments (`/stock-adjustments`), Stock Transfers (`/stock-transfers`), Warehouse Stock (`/warehouse-stock`), Stock in Transit (`/in-transit`), Stock History (`/stock-history`)
   - *Barcode & Labels:* Print Barcode (`/print-barcodes`), Print QR Code (`/print-qr-codes`)
3. **Sales:**
   - *Sales & Orders:* POS (`/pos`), POS Orders (`/pos-orders`), Shift History (`/shift-history`) *(plus All Sales `/sales`, Online Orders `/online-orders`)*
   - *Sales Documents:* Invoices (`/invoice`), Quotations (`/quotations`), Sales Returns (`/sales-returns`)
   - *Customer Transactions:* Customer Payments (`/customer-payments`), Customer Statements (`/customer-statements`)
4. **Promotions:**
   - *Discounts:* Discount Plans (`/discount-plans`), Discounts (`/discounts`)
   - *Offers & Rewards:* Coupons (`/coupons`), Gift Cards (`/gift-cards`)
5. **Purchases:**
   - *Purchase Management:* Purchases (`/purchases`), Purchase Orders (`/purchase-orders`), Purchase Returns (`/purchase-returns`)
   - *Supplier Transactions:* Suppliers (`/suppliers`), Supplier Payments (`/supplier-payments`)
6. **Finance & Accounts:**
   - *Income & Expenses:* Income (`/incomes`), Income Categories (`/income-categories`), Expenses (`/expenses`), Expense Categories (`/expense-categories`)
   - *Banking:* Bank Accounts (`/accounts`), Money Transfer (`/money-transfers`), Account Statement (`/account-statement`), Financial Posting (`/financial-posting`)
   - *Financial Reports:* Balance Sheet (`/balance-sheet`), Operational Trial Balance (`/trial-balance`), Cash Flow (`/cash-flow`)
   - *Ledger Management:* Chart of Accounts (`/accounting/chart-of-accounts`), Journal Entries (`/accounting/journals`, `/accounting/journals/new`), General Ledger (`/accounting/general-ledger`), Ledger Trial Balance (`/accounting/trial-balance`), Opening Balances (`/accounting/opening-balances`)
   - *Period Management:* Accounting Periods (`/accounting/periods`), Audit Log (`/accounting/audit-log`)
7. **People & Locations:**
   - *People:* Customers (`/customers`), Billers (`/billers`), Users (`/users`), Roles & Permissions (`/roles`, `/permissions`)
   - *Locations:* Stores (`/stores`), Warehouses (`/warehouses`)
8. **HRM:** Employees (`/employees`), Departments (`/departments`), Designations (`/designations`), Shifts (`/shifts`), Attendance (`/attendance`), Leaves (`Leave Requests` `/leaves`, `Leave Types` `/leave-types`), Holidays (`/holidays`), Payroll (`Monthly Payroll` `/payroll`, `Payslips` `/payslips`)
9. **Reports:**
   - *Sales & POS:* Sales Report, Best Seller, Sales by Payment Method, Invoice Report, Sales Returns
   - *Purchases & Suppliers:* Purchase Report, Purchase Orders, Purchase Returns, Supplier Report, Supplier Due Report
   - *Inventory & Products:* Inventory Report, Stock Valuation, Stock History, Sold Stock, Product Report, Product Expiry Report, Low Stock Report
   - *Customer Reports:* Customer Report, Customer Due Report, Receivables Aging
   - *Finance & Tax:* Expense Report, Income Report, Purchase Tax, Sales Tax, Income & Expenditure
   - *Staff & Operations:* Sales by Cashier
   - *Business Analytics:* Sales by Store, Hourly Sales, Annual Report
10. **Settings:**
    - *Business Settings:* Company, Localization, Languages, Appearance, Document Prefixes *(plus Modules & Features `/settings/modules`, Countries/States/Cities)*
    - *POS & Inventory:* POS Settings, Terminals, Invoice, Stock Rules *(plus Printers, Custom Fields)*
    - *Payments & Integrations:* Payment Gateways, Tax Rates, Currencies, Email *(plus Bank Accounts, Email Templates, SMS, SMS Templates, OTP, Notifications)*
    - *Security & Preferences:* Manager Approvals, System Health, Change History, Profile, Password & Security, This Device
    - *All Settings Hub:* `/settings` (30 categorized setting cards with scope & live/partial/unavailable badges)

---

## 4. Complete Page-by-Page Breakdown (In Exact Sidebar Order)

### 4.1 Main & Dashboards

#### Executive Dashboard (`/dashboard`)
- **UI & Alerts:** Greeting header (`Welcome, Admin — You have N Orders, Today`), date-range picker, and a dismissible red **Out of Stock Alert Banner** (*"OUT OF STOCK: Brightway Select Whole Wheat Bread 20 oz — 0 left · alert level 10 · 12 more products need restocking"*) with **`View all`**, **`Add stock`**, and **`Dismiss stock alert`** buttons.
- **KPI Widgets (2 Rows × 4 Cards = 8 Primary Stat Cards):**
  1. `Total Sales` (+ % delta)
  2. `Total Sales Return` (+ % delta)
  3. `Total Purchase` (+ % delta)
  4. `Total Purchase Return` (+ % delta)
  5. `Income less spending` (+ % vs Last Month + `View All`)
  6. `Outstanding on sales` (+ % vs Last Month + `View All`)
  7. `Total Expenses` (+ % vs Last Month + `View All`)
  8. `Total Payment Returns` (+ % vs Last Month + `View All`)
- **Charts & Analytical Widgets (4 ApexCharts + 7 Operational Panels):**
  1. **Sales & Purchase Bar Chart:** Period toggles (`1D`, `1W`, `1M`, `3M`, `6M`, `1Y`), summary totals (`Total Purchase`, `Total Sales`), Jan–Dec monthly bars.
  2. **Overall Information Card:** 3 counters (`Suppliers`, `Customer`, `Orders`) + **Customers Overview Donut Chart** (`Today` filter: `New` vs `Returning`).
  3. **Top Selling Products Card** (`Today` / period dropdown) & **Low Stock Products Card** (`View All`, showing top 5 out-of-stock SKUs with `In stock 0` pills).
  4. **Recent Sales Card** (`Weekly` dropdown).
  5. **Sales Statistics Divergence Chart (2026):** `Revenue` (+ positive bars) vs `Expense` (- negative bars) across Jan–Dec with YoY % badges.
  6. **Recent Transactions Tabbed Table:** 5 tabs (`Sale`, `Purchase`, `Quotation`, `Expenses`, `Invoices`) — Columns: `Date`, `Customer`, `Status`, `Total` + `View All`.
  7. **Top Customers Card** (`View All`), **Top Categories Donut + Category Statistics** (`Categories: 41`, `Products: 102`), and **Order Statistics Heatmap** (`Weekly` 7-day × 3-hour time-slot grid `12–3 AM` through `9 PM–12 AM`, `Less → More` intensity scale).
- **APIs:** `GET /api/orders`, `/api/sales-returns`, `/api/purchase-orders`, `/api/purchase-returns`, `/api/expenses`, `/api/quotations`, `/api/customers`, `/api/suppliers`, `/api/categories`, `/api/inventory/report`, `/api/notifications`.

#### Sales Dashboard (`/dashboard/sales`)
- **KPI Widgets:** `Weekly Earning` (% vs last week), `No of Total Sales`, `No of Total Purchases`, `Sales For The Period` (`This Week` dropdown).
- **Charts & Tables:** `Sales Analytics` (yearly bar chart `2026`), `Best Seller` table (`View All`), and `Recent Transactions` table (`#`, `Order Details`, `Payment`, `Status`, `Amount`).

---

### 4.2 Inventory Domain

#### Products (`/products`)
- **KPI Strip (6 Clickable Filter Metrics):** `Products (102, 97 in stock)`, `Units on hand (3,339, ≈34/product)`, `Low stock (8, 8%)`, `Out of stock (5, 5%)`, `Missing image (0)`, `Stock value at cost ($13,993.26 = Units on hand × current cost price)`.
- **Toolbar & View Controls:** `Import`, `Export`, `Add Product` (`/products/new`), `Select` (bulk selection enabling `/products/bulk-delete`, `/products/bulk-price`, `/products/bulk-status`, `/products/bulk-featured`), `More filters`, `Views` (saved filter presets), `Customise` (column visibility), `Refresh (keeps the filters)`, **`Table | Grid`** toggle.
- **Filters & Sort:** `SEARCH`, `CATEGORY`, `BRAND`, `STOCK` (`All | In stock | Low stock | Out of stock`), `STATUS` (`All | Active | Inactive`), `Sort` (`Recently added`, `Oldest added`, `Recently updated`, `Name A–Z`, `Name Z–A`).
- **Row / Card Elements & Actions:** Thumbnail, Product Name, SKU, Category, Brand, Unit, Selling Price, Cost Price, On-Hand Qty, Status badge, Actions menu (`View` `/products/:id`, `Edit` `/products/:id/edit`, `Delete`).
- **APIs:** `GET /api/products`, `/api/products/summary`, `/api/categories`, `/api/brands`, `/api/units`, `/api/selling-types`, `/api/warehouses`.

#### Create / Edit Product (`/products/new`, `/products/:id/edit`)
- **UI Layout:** 7-section left/top step-jump navigator (`Product information`, `Pricing & stock`, `Variants`, `Images`, `Suppliers`, `Related products`, `Custom fields`) + sticky footer (`Cancel`, `Save & Add Another`, `Save Product`).
- **Form Sections & Fields:**
  1. *Product information:* `Product Name *`, `Slug`, `SKU *` + **`Generate`** button, `Item Code`, `Barcode`, `Category *` + inline **`Add new`**, `Sub Category`, `Brand` + **`Add new`**, `Unit` + **`Add new`**, `Selling Type`, `Barcode Symbology`, `Store`, `Warehouse`, rich-text description editor (`Bold`, `Italic`, `Underline`, `Ordered List`, `Unordered List`, `Insert Link`, `Insert Image`), `Status: Active` & Featured toggles.
  2. *Pricing & stock:* `Price *`, `Cost Price`, `MRP`, `Tax Type`, `Discount Type/Value`, `Shipping Charge (per unit)`, Tracking Mode radios (`None — Count units only`, `Batch / Expiry`, `Serial`), `Quantity`, `Alert level`.
  3. *Variants:* Attribute selector (`Size`, `Colour`, etc.), **`Custom attribute`**, **`Generate variants`** matrix builder, **`Add variant`** (per-variant SKU, price, stock).
  4. *Images:* Multi-file upload (up to 10 pictures; primary image displayed in lists, till, and online).
  5. *Suppliers:* **`Add supplier`** rows mapping supplier code, purchase cost, and preferred supplier flag.
  6. *Related products:* Search/attach accessories and alternatives.
  7. *Custom fields:* Warranty toggle + warranty plan selector, manufacturer, manufactured & expiry date fields.
- **APIs:** `GET /api/categories`, `/api/brands`, `/api/units`, `/api/warehouses`, `/api/selling-types`, `/api/barcode-symbologies`, `/api/suppliers`, `/api/variant-attributes`, `/api/tax-types`, `/api/warranties`; `POST /api/products` / `PUT /api/products/:id`.

#### Low Stock (`/low-stock`) & Expired Products (`/expired-products`)
| Page | KPIs & Tabs | Table Columns | Row Actions | Toolbar Buttons & APIs |
| :--- | :--- | :--- | :--- | :--- |
| **Low Stock** (`/low-stock`) | KPIs: `Needs reorder (13)`, `Out of stock (5, 38%)` · Tabs: `Needs reorder`, `Out of stock` | `Product`, `Location`, `Stock level`, `Status`, `Reorder qty` | `Order this product` (jumps to PO), `Change the alert level` | `Refresh`, `Collapse`, `Export`; Filters: Search, Warehouse, Category, Store · API: `/api/products`, `/api/categories`, `/api/warehouses` |
| **Expired Products** (`/expired-products`) | KPIs: `Expired (14)`, `Still on sale (14)`, `With stock on hand (13)`, `Expiring soon (2 within 30d)` · Tabs: `Expired`, `Expiring soon` | `Product`, `Manufactured`, `Expiry`, `On hand`, `Sale status` | `Edit the dates`, `Delete the product` | `Refresh`, `Collapse`, `Export`; Filters: Search, Category, Store · API: `/api/products?isExpired=true` |

#### Catalogue Master Data Pages
| Page & Route | KPIs & Filter Tabs | Table Columns | Row Actions | Primary Buttons & APIs |
| :--- | :--- | :--- | :--- | :--- |
| **Categories** (`/categories`) & **Subcategories** (`/subcategories`) | KPIs: `Categories (10)`, `Subcategories (31)`, `Active (41)`, `Inactive (0)` · Tabs: `All categories`, `Subcategories`, `Active`, `Inactive`, Parent pills | `Category`, `Slug`, `Parent category`, `Active products`, `Created`, `Status` | `Add subcategory`, `Edit`, `Delete` | `Import`, `Export`, `Add Subcategory`, `Add Category`, `Table \| Grid` · API: `/api/categories`, `/api/products/sale-counts` |
| **Brands** (`/brands`) | KPIs: `Brands (21)`, `Active (21)`, `Inactive (0)`, `Branded products (98)` · Tabs: `All brands`, `Active`, `Inactive`, `No products` | `Brand`, `Active products`, `Created`, `Status` | `Deactivate`, `Edit`, `Delete` | `Import`, `Export`, `Add Brand`, `Table \| Grid` · API: `/api/brands`, `/api/products/sale-counts` |
| **Units** (`/units`) | KPIs: `Units (9)`, `Active (9)`, `Inactive (0)`, `In use (5 / 102 products)` · Tabs: `All units`, `Active`, `Inactive`, `Not used` | `Unit`, `Short name`, `Products`, `Created`, `Status` | `Deactivate`, `Edit`, `Delete` | `Import`, `Export`, `Add Unit` · API: `/api/units` |
| **Variant Attributes** (`/variant-attributes`) | KPIs: `Attributes (4 / 17 values)`, `Active (4)`, `Inactive (0)`, `In use (0)` · Tabs: `All`, `Active`, `Inactive`, `Not used` | `Attribute`, `Values`, `Products`, `Created`, `Status` | `Deactivate`, `Edit`, `Delete` | `Import`, `Export`, `Add Attribute` · API: `/api/variant-attributes` |
| **Warranties** (`/warranties`) | KPIs: `Warranties (3)`, `Active (3)`, `Inactive (0)`, `Products covered (8)` · Tabs: `All`, `Active`, `Inactive`, `Not used` | `Warranty`, `Cover`, `Products`, `Created`, `Status` | `Deactivate`, `Edit`, `Delete` | `Import`, `Export`, `Add Warranty` · API: `/api/warranties` |

#### Batch, Stock & Label Operations
| Page & Route | KPIs & Tabs | Table Columns | Row Actions | Buttons, Filters & APIs |
| :--- | :--- | :--- | :--- | :--- |
| **Manage Stock** (`/stock`) | `Products (102)`, `Units on hand (3,339)`, `Low stock (8)`, `Out of stock (5)` | `Product`, `Category`, `Store`, `Warehouse`, `On hand`, `Status` | `Add stock`, `Set quantity`, `Stock adjustments`, `Stock transfers`, `Stock history`, `Open product` | `Import`, `Export`, `Add Stock`; Filters: Search, Store, Warehouse, Category, Stock Status, Sort · API: `/api/products?withStock=true`, `/api/products/summary` |
| **Batches & Expiry** (`/batches`) | KPIs: `Total batches (14)`, `Expiring soon (0)`, `Expired (11 / 163 units)` · Tabs: `All`, `Live`, `Expiring soon`, `Expired`, `No expiry date`, `Archived` | `Product`, `Store`, `Location`, `Batch number`, `Manufactured`, `Expiry`, `On hand`, `Purchase cost`, `Selling price`, `MRP`, `Status` | `View and edit`, `Open product`, `Stock adjustments` | `Export`, `More filters`, `Refresh`; Filters: Search, Store, Stock, Sort · API: `/api/batches`, `/api/batches/counts` |
| **Stock Reconciliation** (`/stock-takes`) | `Stock takes`, `Counting`, `In review`, `Posted` | Reconciliation list (reference, store/warehouse, status, counted vs system variance, creator) | Open count sheet (`/stock-reconciliation/:id`), Review, Post as adjustments | `Export`, `Start a Stock Take`, `More filters`; Filters: Search, Store, Status, Sort · API: `/api/stock-takes`, `/api/stock-takes/status-counts` |
| **Stock Adjustments** (`/stock-adjustments`) | KPIs: `Adjustments (19)`, `Stock added (+38 / 6)`, `Stock removed (−46 / 13)` · Tabs: `All`, `Added`, `Removed` | `Adjustment`, `Product`, `Change`, `Location`, `By`, `Reason` | `Read the notes`, `Edit`, `Delete (reverses its stock change)` | `Import`, `Export`, `Add Adjustment`; Filters: Search, Store, Warehouse, Reason, User · API: `/api/stock-adjustments` |
| **Stock Transfers** (`/stock-transfers`) | `Transfers (10)`, `Not dispatched (4)`, `In transit (0)`, `Finished (6)` | `Transfer`, `Route`, `Products`, `Requested`, `Dispatched`, `Received`, `In transit`, `Status`, `Dispatched on` | `Open` (detail dispatch/receive flow), `Edit`, `Delete` | `In transit` shortcut, `Import`, `Export`, `New Transfer` · API: `/api/stock-transfers` |
| **Warehouse Stock** (`/warehouse-stock`) | Tabs: `By warehouse*`, `In transit`, `Movements` | `Product`, `Warehouse`, `On hand`, `Batches / serials` | Product link | `Export`; Filters: Search Product/SKU/Variant, Warehouse · API: `/api/inventory/warehouse-stock` |
| **Stock in Transit** (`/in-transit`) | Tabs: `By warehouse`, `In transit*`, `Movements` | Active dispatched transfer lines (`In transit = Dispatched − Received`) | Open transfer | `Export`; Filters: Reference/Product/SKU, From/To Warehouse, Status, From/To Dates · API: `/api/inventory/in-transit` |
| **Stock History** (`/stock-history`) | View: `Stock ledger by product` + `Movements` tab | `Product`, `Opening`, `In`, `Sold`, `Adjusted out / returned`, `Closing` | `Movements` drill-down | `Export`, `All categories`, `All products`, Date range & Store filter · API: `/api/inventory/stock-history` |
| **Print Barcode** (`/print-barcodes`) & **Print QR Code** (`/print-qr-codes`) | Split-pane Label Studio: Left Product & Layout config, Right live `Preview` | Selected products queue (qty of labels per product) | Remove / adjust label count | Inputs: `ADD A PRODUCT`, Warehouse, `PAPER / LABEL SIZE` (`24 per sheet — 63.5 × 33.9 mm`, roll formats), `START AT LABEL`, field visibility checkboxes (Name, Price, Store, SKU, etc.), QR payload radios (on QR page), **`Print labels`** · API: `/api/barcode-symbologies`, `/api/products` |

---

### 4.3 Sales, POS & Promotions Domain

#### POS v2 Terminal (`/pos`)
Full-screen dedicated retail register interface (covered in complete depth in the **Cashier Document** as well; Admin has full access to every POS feature **plus** `Today's income & expenditure` which is RBAC-unlocked for Admin):
- **Topbar:** Live clock/date, Store & Shift status pill (`Open shift` / active shift), `Dashboard` exit link, `Held sales`, `Recent sales`, `Refresh POS data (the sale is kept)`, `Notifications` bell, `Language`, `Theme`, `Fullscreen`, `Calculator` (Standard + Change tabs), `More` drawer (15 actions: `Cash In / Out`, `Close Shift`, `Refund / Return`, `Keyboard Shortcuts`, `Recent Sales`, `Reprint last receipt`, `Price Check`, `Refresh POS data`, `POS Diagnostics`, `Held sales`, `Lock till`, `Today's register`, `Today's sales`, `Today's income & expenditure`, `Calculator`), Account chip, and `ONLINE` status pill (`pos-v2-conn-pill`).
- **Left Catalog Pane:** Search bar (`/`), Barcode scanner box (`F8`), Brand filter, Sort selector, In-stock toggle, Category filter pills with counts (`All 98`, `Grocery 15`, `Beverages 11`, etc.), `Grid | List` toggle, and `.pos-v2-card` product tiles (badges for `Low stock` / `Out of stock`).
- **Right Cart Pane:** Cart header (`Current sale`, item/unit count, `Clear`), Customer selector (`F2` — `Walk-in customer` or search/create customer), `Add delivery address`, cart line items (`−`, Qty input, `+`, Remove, animated with `pos-v2-flash`), Modifier pills (`Coupon`, `Discount F3`, `Gift card`, `Order tax`, `Shipping`), Live server pricing & automatic promotion evaluation (`Checking prices and stock…`, e.g., `Fresh Dairy Mondays 5%`), Summary (`Subtotal`, `Discounts`, `Tax`, `Round off`, `AMOUNT DUE`), Action bar (`Hold F4`, `Discount F3`, `Checkout F9`), Footer (`Held sales`, `Recent orders`, `Print slip`).
- **Checkout Modal (`F9`):** 3 Payment Tabs — **Cash** (quick tender chips: `Exact`, `$10`, `$50`, `$100`, `$500`, auto change), **Card** (terminal/Stripe/Razorpay + approval reference), **Split** (multi-leg Cash + Card + `Add payment` + `Fill remaining`) → `Complete sale`.

#### Sales & Order Management Pages
| Page & Route | KPIs & Tabs | Table Columns | Row Actions | Toolbar Buttons & APIs |
| :--- | :--- | :--- | :--- | :--- |
| **POS Orders** (`/pos-orders`) | KPIs: `POS sales (86)`, `Paid (82)`, `Partly paid (3)`, `Unpaid (2)` · Tabs: `All`, `Paid`, `Partly paid`, `Unpaid` | `Sale`, `Customer`, `Store · Cashier`, `Total`, `Paid`, `Due`, `Payment`, `Status` | `Sale detail`, `Edit Sale`, `Show Payments`, `Download PDF`, `Cancel Sale` | `Import`, `Export`, `Open POS`; Filters: Reference/Customer, Store, Cashier, Customer, Date · API: `/api/orders?channel=pos` |
| **All Sales** (`/sales`) | Unified omnichannel order ledger | `Customer`, `Delivery Address`, `Reference`, `Date`, `Status`, `GrandTotal`, `Paid`, `Due`, `PaymentStatus`, `Biller`, `Actions` | `Sale Detail`, `Edit Sale`, `Show Payments`, `Create Payment`, `Download PDF`, `Cancel Sale` | `Import`, `Export`, `Add New Sales`, Sort (`Newest`) · API: `/api/orders` |
| **Online Orders** (`/online-orders`) | Online channel fulfillment queue | `Customer Name`, `Delivery Address`, `Reference`, `Date`, `Status`, `Grand Total`, `Paid`, `Due`, `Payment Status`, `Biller`, `Action` | `Sale Detail`, `Edit Sale`, `Show Payments`, `Create Payment`, `Download PDF`, `Cancel Sale` | `Import`, `Export`, `Add Sales`; Dropdowns: Customer, Status, Payment Status, Sort · API: `/api/orders?channel=online` |
| **Shift History** (`/shift-history`) | `Total shifts`, `Open`, `With variance` | Cashier register shifts (Store, Terminal, Cashier, Opened/Closed, Expected vs Counted Cash, Variance, Status) | View shift summary / drawer movements | `View Active Shift`, `More filters`, `Open the POS` · API: `/api/register-sessions/history`, `/api/register-sessions/history/overview` |
| **Invoices** (`/invoice`) | KPIs: `Invoiced ($3,418.45)`, `Collected ($3,212.85 / 94%)`, `Outstanding ($205.60)` · Tabs: `All`, `Paid`, `Partly paid`, `Unpaid` | `Invoice`, `Customer`, `Channel`, `Amount`, `Paid`, `Due`, `Status` | `Open the invoice`, `Download PDF`, `Cancel the invoice` | `Export`; Filters: Invoice #/Customer, Store, Channel, Date · API: `/api/orders`, `/api/orders/sales-summary` |
| **Quotations** (`/quotations`) | KPIs: `Open quotes ($2,130.78)`, `Drafts (3)`, `Awaiting reply (6)`, `Converted (2 / 50% won)`, `Cancelled (2)` · Tabs: `All`, `Draft`, `Sent`, `Converted`, `Cancelled` | `Quotation`, `Customer`, `Items`, `Total`, `Status` | `Resend by email`, `Convert to invoice`, `Edit`, `Cancel`, `Delete` | `Export`, `New Quotation` · API: `/api/quotations` |
| **Sales Returns** (`/sales-returns`) | KPIs: `Returned value ($159.86)`, `Refunded ($135.41 / 85%)`, `Part refunded (1)`, `Awaiting refund (2 / $20.65)` · Tabs: `All`, `Refunded`, `Part`, `Awaiting` | `Return`, `Customer`, `Returned`, `Value`, `Refunded`, `Still to refund`, `Refund` | `View original sale`, `Record the refund or edit`, `Delete (its stock goes back off the shelf)` | `Export`, `Record Return` · API: `/api/sales-returns` |
| **Customer Payments** (`/customer-payments`) | Payment collection ledger | `Date`, `Customer`, `Sale`, `Method`, `Reference`, `Amount`, `Sale status` | `View sale` | `Statements` shortcut, `Record Payment`; Filters: Customer, Method, From/To Dates, Search, Sort · API: `/api/customer-payments`, `/api/customer-payments/summary` |
| **Customer Statements** (`/customer-statements`) | `Customers with a balance (5)`, `Open invoices (5)`, `Total outstanding ($205.60)` | `Customer`, `Open invoices`, `Outstanding`, `Last sale` | `Statement` (full running ledger PDF/view) | `Customer Payments` shortcut; Filters: Search, Show (`All | With balance`) · API: `/api/customer-statements/summary`, `/api/customer-statements/balances` |

#### Promotions Domain
| Page & Route | KPIs & Tabs | Table Columns | Row Actions | Toolbar Buttons & APIs |
| :--- | :--- | :--- | :--- | :--- |
| **Discount Plans** (`/discount-plans`) | `Active plans (6/7)`, `Without a discount (1)` | `Plan`, `Members`, `What members get`, `Status` | `add one` (link discount), `Edit`, `Delete` | `Import`, `Export`, `Add Plan`, `Manage discounts` · API: `/api/discount-plans` |
| **Discounts** (`/discounts`) | KPIs: `Running now (7: 2 automatic · 5 plan)`, `Upcoming (0)`, `Ended or off (7)` · Tabs: `All`, `Automatic`, `Plan members` | `Discount`, `Applies to`, `Given`, `Runs`, `Status` | `Edit`, `Delete` | `Import`, `Export`, `Add Discount` · API: `/api/discounts` |
| **Coupons** (`/coupons`) | KPIs: `Active codes (3)`, `Used up (0)`, `Expired or off (8)` · Tabs: `All`, `Percentage`, `Fixed amount` | `Coupon`, `Code`, `Redeemed`, `Valid until`, `Status` | `Edit`, `Delete` | `Import`, `Export`, `Add Coupon` · API: `/api/coupons` |
| **Gift Cards** (`/gift-cards`) | KPIs: `Outstanding balance ($746.55 on 8 active)`, `Expiring in 30d (0)`, `Redeemed/expired (5)` · Tabs: `All`, `Customer cards`, `Anyone` | `Gift card`, `Customer`, `Balance`, `Expires`, `Status` | `View`, `Edit`, `Delete` | `Import`, `Export`, `Add Gift Card` · API: `/api/gift-cards` |

---

### 4.4 Purchases & Suppliers Domain

| Page & Route | KPIs & Tabs | Table Columns / Card Fields | Row Actions | Toolbar Buttons & APIs |
| :--- | :--- | :--- | :--- | :--- |
| **Purchases** (`/purchases`) | KPIs: `Purchased ($15,419.80 / 16)`, `Outstanding ($4,183.28)`, `Paid ($11,236.52 / 73%)` · Tabs: `All`, `Unpaid`, `Partly paid`, `Paid` | `Purchase`, `Supplier`, `Purchase date`, `Amount`, `Payment` | `Pay`, `View` | `Export`, `Purchase Orders` link, `Add Purchase` · API: `/api/purchase-orders` |
| **Purchase Orders** (`/purchase-orders`) | KPIs: `Open orders ($2,563.44 / 9 orders / 572 units)`, `Drafts (4)`, `Awaiting delivery (5)` · Tabs: `Open`, `Drafts`, `Ordered`, `Received`, `Cancelled`, `All` | `Order`, `Supplier`, `Ordered`, `Quantity`, `Order total`, `Status` | `Place order`, `Receive` (books goods into stock & creates Purchase bill), `Cancel the order`, `View`, `Edit`, `Delete` | `Export`, `Create Purchase Order` · API: `/api/purchase-orders` |
| **Purchase Returns** (`/purchase-returns`) | KPIs: `Owed to you ($228.90 on 6 returns)`, `Awaiting credit (1 / $15.36)` · Tabs: `All time`, `Last 30 days`, `Last 7 days` | `Return`, `Supplier`, `Products sent back`, `Value`, `Refund` | `Record refund`, `Edit return`, `Delete return` | `Export`, `Add Purchase Return` · API: `/api/purchase-returns` |
| **Suppliers** (`/suppliers`) | `Suppliers (8)`, `Outstanding payables ($5,469.55)` · Views: `Grid \| Table` | Card/Row: Initial, Company Name, `#Code · Contact Person`, Phone, Email, Address, Purchase count, Outstanding amount, Since date | View profile, Edit, Delete, Purchases | `Import`, `Export`, `Add Supplier`; Filters: Search, Purchasing (`All \| Owes money \| Settled \| No purchases`), Sort · API: `/api/suppliers` |
| **Supplier Payments** (`/supplier-payments`) | Payment & supplier-credit ledger | `Date`, `Supplier`, `Purchase`, `Method`, `Reference`, `Amount`, `Purchase status` | `Details` | `Record Payment`; Filters: Supplier, Method, From/To Date, Search, Sort · API: `/api/supplier-payments`, `/api/supplier-payments/summary`, `/api/ledger/payable-accounts` |

---

### 4.5 Finance & Double-Entry Accounting Domain

#### Income, Expenses & Banking
| Page & Route | KPIs & Tabs | Table Columns | Row Actions | Toolbar Buttons & APIs |
| :--- | :--- | :--- | :--- | :--- |
| **Income** (`/incomes`) | KPIs: `Received ($0)`, `Not received yet ($2,820.70 / 17)`, `Biggest source (Space Rental 59%)` + clickable category chips · Tabs: `All`, `Not received`, `Received` | `Income`, `Store`, `Date`, `Amount`, `Received` | `Receive` (post into bank account), `View`, `Edit`, `Delete` | `Import`, `Export`, `Add Income` · API: `/api/incomes`, `/api/income-categories` |
| **Income Categories** (`/income-categories`) | `Categories (7: 6 in use, 1 unused)` · Tabs: `All`, `In use`, `Not used yet` | `Category`, `Records`, `Income`, `Received`, `Stores` | `View income`, `Edit` | `Import`, `Export`, `Add Category` · API: `/api/income-categories` |
| **Expenses** (`/expenses`) | KPIs: `Awaiting approval ($154.72 / 8)`, `Approved, to pay ($2,595.16 / 33)`, `Paid ($0)` + 12 category breakdown chips (`Payroll 53%`, `Rent 37%`, etc.) · Tabs: `All`, `Awaiting approval`, `To pay`, `Paid` | `Expense`, `Store`, `Date`, `Amount`, `Status` | `Approve`, `Pay`, `View`, `Edit`, `Delete` | `Import`, `Export`, `Add Expense` · API: `/api/expenses`, `/api/expense-categories`, `/api/bank-accounts` |
| **Expense Categories** (`/expense-categories`) | `Categories (14: 13 active, 1 inactive)`, `Not used yet (2)` · Tabs: `All`, `Active`, `Inactive` | `Category`, `Expenses`, `Spent`, `Open` | `View expenses`, `Make inactive`, `Edit` | `Import`, `Export`, `Add Category` · API: `/api/expense-categories` |
| **Bank Accounts** (`/accounts`) | KPIs: `Total balance ($274,682.01 across 5 active)`, `Money in 30d`, `Money out 30d`, `Cash in tills ($2,863.60 across 2 tills)` · Tabs: `Accounts`, `Account types` | Account cards/list + `Recent activity` ledger | `Make this the default account`, Edit, Close, Statement | `Import`, `Export`, `Transfer`, `Add Account` · API: `/api/bank-accounts`, `/api/account-types`, `/api/transactions` |
| **Money Transfer** (`/money-transfers`) | `Cash banked ($27,800)`, `Into savings net ($30,000)`, `Floats topped up ($300)` | `Transfer`, `From → To`, `Date`, `Amount` | `Edit`, `Reverse and delete` | `Import`, `Export`, `Accounts`, `New Transfer` · API: `/api/money-transfers` |
| **Account Statement** (`/account-statement`) | Account selector pills (with live balances), `Money in ($85,550)`, `Money out ($61,104.81)` · Tabs: `All`, `Money in`, `Money out` | `Date`, `Description`, `Money in`, `Money out`, `Balance` | — | `Export`, `Accounts`, Period & Search filters · API: `/api/finance-reports/account-statement/:id` |
| **Financial Posting** (`/financial-posting`) | KPIs: `Posted`, `Needs attention`, `Account mappings (12 method/store gaps)` · Tabs: `Postings`, `Account mappings` | Posting event ledger + Payment Method × Store → Account mapping matrix | Retry failed posting / Map account | `Accounts`, Status filter · API: `/api/ledger/postings`, `/api/account-mappings`, `/api/ledger/payable-accounts` |

#### Financial Reports & Double-Entry General Ledger
| Page & Route | KPIs & Controls | Table Columns | Actions & APIs |
| :--- | :--- | :--- | :--- |
| **Balance Sheet** (`/balance-sheet`) | `As of` date picker, Store scope, `Statement of financial position` | `Account`, `Money in`, `Money out`, `Balance`, `Change` | `Export`, `Accounts` · API: `/api/finance-reports/balance-sheet`, `/api/finance-reports/trial-balance` |
| **Operational Trial Balance** (`/trial-balance`) | Period selector, Debits vs Credits check | `Account`, `Opening`, `Movement`, `Debit`, `Credit` | `Export`, `Balance Sheet` · API: `/api/finance-reports/trial-balance` |
| **Cash Flow** (`/cash-flow`) | `Cash in ($66,250)`, `Cash out ($45,891.21)`, Weekly bar chart (`Transfers between own accounts left out`), category chips (`Sales`, `Float`, `Payroll`, `Rent`, `Fees`, `Purchases`, `Expenses`), Tabs: `All \| Cash in \| Cash out` | `Date`, `Description`, `Account`, `Cash in`, `Cash out`, `Account balance` | `Export`, `Statements` · API: `/api/finance-reports/cash-flow` |
| **Chart of Accounts** (`/accounting/chart-of-accounts`) | Grouped by Account Type (`Asset`, `Liability`, `Equity`, `Revenue`, `Expense`) | Account Code, Name, Type, Subtype, Normal Balance, Status | **`Install the retail chart`** (1-click retail CoA bootstrap), **`Add account`** / **`Add an account`** *(Admin-only)*, `Export` · API: `/api/accounting/accounts` |
| **Journal Entries** (`/accounting/journals`) & **New Journal Entry** (`/accounting/journals/new`) | KPIs: `Entries`, `Posted`, `Drafts`, `Reversed` · Tabs: `All`, `Drafts`, `Posted`, `Reversed` · Form: `Date`, `Reference`, `Store`, `Description` | Entry list + Entry form lines table: `Account`, `Line description`, `Debit`, `Credit` (`Remove line`) | `New entry`, `Add line`, `Save draft`, `Save and post` (enforces `Total Debits === Total Credits`; posted entries immutable — corrected only by reversal) · API: `/api/accounting/journals` |
| **General Ledger** (`/accounting/general-ledger`) | Account picker + date range | Date, Entry #, Description, Debit, Credit, Running Balance | `Export` · API: `/api/accounting/accounts`, `/api/accounting/trial-balance` |
| **Ledger Trial Balance** (`/accounting/trial-balance`) | `As of` date, Movement mode (`Movement this month \| this year \| none`), `In balance` indicator, `Profit to date` | Account, Opening, Movement, Debit, Credit | `Export`, `Journals` · API: `/api/accounting/trial-balance` |
| **Opening Balances** (`/accounting/opening-balances`) | Balanced automatically against system `Opening Balance Equity` account | Account, Debit/Credit opening balance | `Chart of Accounts` · API: `/api/accounting/opening-balances` |
| **Accounting Periods** (`/accounting/periods`) | Fiscal year months (`Open` / `Closed` — closed months reject postings) | Period, Start/End, Status, Actions (Close/Reopen) | `Set up fiscal year` · API: `/api/accounting/periods` |
| **Accounting Audit Log** (`/accounting/audit-log`) | Immutable ledger audit (`Postings`, `Corrections: reversals, reopened periods, deletions`) | Timestamp, Actor, Action, Entity/Entry, Reason/Details | `Export`, Search & filter · API: `/api/accounting/audit` |

---

### 4.6 People, Locations & User Management Domain

| Page & Route | KPIs & Filters | Columns / Card Schema | Row Actions & Admin-Only Controls | APIs |
| :--- | :--- | :--- | :--- | :--- |
| **Customers** (`/customers`) | `Customers (30)`, `Have bought (25)`, `With a balance due (5)` · Filter: `Purchases (All \| Has bought \| Owes money)`, `Sort`, `Grid \| Table` | Initial, Name, `#Code`, Phone, Email, Full Address, Order count, Paid/Due badge, Customer Since | View profile/statement, Edit, Delete · Buttons: `Import`, `Export`, `Add Customer` | `/api/customers` |
| **Billers** (`/billers`) | `Billers (24)`, `Active (21)`, `Inactive (3)` · Filters: Status, City, `Grid \| Table` | Initial, Name, `EMP-Code · Company`, Phone, Email, City/State/Country, Status, Joined Date | Edit, Delete · Buttons: `Export`, `Add Biller` | `/api/employees`, `/api/countries`, `/api/states`, `/api/cities` |
| **Users** (`/users`) *(Admin-only)* | KPIs: `Total users (13: 5 staff · 8 shoppers)`, `Active (12)`, `Inactive (1)`, `Administrators (1)` + role pills (`Customer 8`, `Cashier 3`, `Admin 1`, `Store Manager 1`) | `User`, `Phone`, `Role`, `Stores`, `Status`, `Last sign-in`, `Created` | `View details`, `Edit` (assign Role & `storeIds`), `Deactivate`, `Delete` · Buttons: `Import`, `Export`, `Add User` | `/api/users`, `/api/roles`, `/api/roles/overview` |
| **Roles & Permissions** (`/roles`) & **Permission Matrix** (`/permissions`) *(Admin-only)* | Search, Type, Status, Sort | `Role`, `Users`, `Access`, `Status`, `Changed` · `/permissions`: Module × Action (`Read`, `Write`, `Create`, `Delete`, `Import`, `Export`, `Approve`) matrix per selected Role | `View permissions` (`/permissions?role=:id`), `View users`, `Add Role`, `Import` | `/api/roles`, `/api/roles/overview` |
| **Stores** (`/stores`) | `Stores (2)`, `Active (2)`, `Inactive (0)` + **Store Setup Panel** (`Store mode: Multiple stores \| Single store`, `Default store`, **`Save setup`** *[Admin-only]*) | Card/Row: Store name, username, email, phone, linked warehouse, status · `Grid \| Table` | `Import`, `Export`, `Add Store`, `Save setup` | `/api/stores`, `/api/warehouses` |
| **Warehouses** (`/warehouses`) | `Warehouses (3)`, `Active (3)`, `Inactive (0)` · Filters: Status, City (`Brooklyn`, `Hoboken`, `Secaucus`), `Grid \| Table` | Card/Row: Warehouse name, contact manager, full address, phone, email, status, products placed | `Import`, `Export`, `Add Warehouse` | `/api/warehouses`, `/api/products/summary` |

---

### 4.7 HRM & Payroll Domain (Full Write & Approval Authority for Admin)

| Page & Route | KPIs, Charts & Special Widgets | Columns / Card Schema & Views | Admin Write / Approval Actions | APIs |
| :--- | :--- | :--- | :--- | :--- |
| **Employees** (`/employees`) | `Employees (24)`, `Active (21 / 88%)`, `Inactive (3)`, `New joiners (0)`, `Departments (7 / 13 designations)` | `Table \| Grid` · Card/Row: Initial, Status, Name, `EMP-Code · Designation`, Dept, Shift, Contact · Filters: Dept, Designation, Shift, Status | `Import`, `Export`, `Add Employee` (`/employees/new`), Edit (`/employees/:id/edit`), `Select` bulk actions | `/api/employees`, `/api/departments`, `/api/designations`, `/api/shifts` |
| **Departments** (`/departments`) | `Departments (7)`, `Employees (24)`, `Largest team (6 — Front End & Checkout)`, `Without employees (0)`, `No head (0)` | `Table \| Grid` · Dept Name, Status, Head of Department, Member count · Filters: Status, Staffing | `Import`, `Export`, `Add Department`, Edit/Delete | `/api/departments` |
| **Designations** (`/designations`) | `Designations (13 across 7 depts)`, `Employees (24)`, `Most held (4 — Cashier)`, `Vacant (0)` | `Table \| Grid` · Title, Status, Department, Employees count · Filters: Dept, Status, Staffing | `Import`, `Export`, `Add Designation`, Bulk Select | `/api/designations` |
| **Shifts** (`/shifts`) | `Shifts (5)`, `On a shift (24)`, `Staffed hours (5:00 AM–10:00 PM / 17h)`, `Unstaffed (0)`, `Overnight (0)` | `Table \| Grid` · Shift name, start/end window, working days/week-offs, assigned staff · Filters: Starts (`Morning\|Afternoon\|Evening`), Status, Staffing | `Import`, `Export`, `Add Shift` | `/api/shifts` |
| **Attendance** (`/attendance`) | Date nav (`Prev \| Next \| Today \| Show today`), auto-latest-day fallback notice, KPIs (`21/21 scheduled 100%`, `On time 19 / 90%`, `Late 2`, `Avg worked 7h 08m`, `Overtime`, `Off today 0`), pulsing `.dp-att-dot.is-working` (`dp-att-pulse`) | Views: `Day \| Month \| Table` · Employee, Shift, Clock In, Clock Out, Worked Hours, Overtime, Status (`On time`, `Late`, `Absent`) | `Clock in`, `Export` *(Admin-only)* | `/api/attendance`, `/api/attendance/me` |
| **Leave Requests** (`/leaves`) | KPIs: `Waiting for approval (6 / 17.5d)`, `Away today (1)`, `Starting in 30d (0)`, `Approved in 2026 (37.5d)` + **14-day "Who Is Away · Next Two Weeks"** strip (`Mo 21`–`Sa 2`) | Request cards/rows: Employee, Leave Type, Dates, Days, Reason, Status | `Apply leave` / `Request`, **`Approve`** / Reject *(Admin-only)*, `Export` *(Admin-only)*, `Leave types` link | `/api/leave-requests`, `/api/leave-types` |
| **Leave Types** (`/leave-types`) | `Leave types (6 / 5 active)`, `Allowance/person (44d/yr)`, `Taken in 2026 (37.5d)`, `Waiting (6)`, `Most used (Annual Leave)` | `Grid \| Table` · Name, Status, Annual allowance, Team days taken vs total allowance bar | `Import`, `Export`, `Add leave type` *(Admin-only)* | `/api/leave-types` |
| **Holidays** (`/holidays`) | `12 holidays · 14 days off · 2 still to come · 1 touch a weekend` + **12-Month Pill Strip (`JAN`–`DEC`)** | `Timeline \| Table` · Holiday Name, Date, Day, Status · Filters: Year, When (`Upcoming\|Past`), Status | `Import`, `Export`, `Add holiday` *(Admin-only)* | `/api/holidays` |
| **Monthly Payroll** (`/payroll`) | Month switcher, KPIs (`Net pay $45,872.93 ▼1.6%`, `Gross $65,314`, `Deductions $19,441.07`, `Payslips 19`), **6-Month Net Pay Trend Bars**, **Gross Pay by Department Breakdown** | `Cards \| Table` · Employee, Dept, Basic/Allowances, Gross, Deductions, Net Pay, Paid Status | **`Run payroll`** *(Admin-only)*, **`Add payslip`** *(Admin-only)*, **`Pay 19 unpaid`** bulk pay, individual `Pay`, `Export` | `/api/payroll` |
| **Payslips** (`/payslips`) | Employee selector, `Earlier / Later payslip` navigator | Structured printable payslip with `EARNINGS` & `DEDUCTIONS` tables + Net Pay summary | **`Edit`** *(Admin-only)*, **`Mark paid`** *(Admin-only)*, `Email`, `Print`, `PDF`, `Payroll` link | `/api/payroll` |

---

### 4.8 Reports Domain (All 23 Analytics & Compliance Reports)

Every report includes a consistent header (`Refresh`, `Collapse`, **`Export`** CSV/XLSX/PDF), period selector (`Today`, `Yesterday`, `This week`, `Last 7 days`, `This month`, `Last month`, `Custom range`), and Store scope selector:

| Group | Report & Route | Widgets / Charts | Table Columns | API |
| :--- | :--- | :--- | :--- | :--- |
| **Sales & POS** | **Sales Report** (`/reports/sales`) | `Sales & orders by hour` chart, `Sales by payment method`, `Top products by sales`, Tabs: `Transactions \| Products` | Transaction/Product breakdowns + Status/Payment/Method filters | `/api/orders`, `/api/products` |
| **Sales & POS** | **Best Seller** (`/reports/best-sellers`) | Ranked units sold net of returns, Category filter | Product, SKU, Category, Brand, Qty Sold (net), Net Revenue | `/api/inventory`, `/api/categories` |
| **Sales & POS** | **Sales by Payment Method** (`/reports/sales-by-payment-method`) | Tender comparison (Sold vs Collected vs Due) | Method, Orders, Sold, Collected, Outstanding | `/api/orders/sales-breakdown` |
| **Sales & POS** | **Invoice Report** (`/reports/invoices`) | `Paid`, `Partly paid`, `Unpaid` filter pills | Invoice #, Customer, Date, Total, Paid, Due, Status | `/api/orders` |
| **Sales & POS** | **Sales Returns** (`/reports/sales-returns`) | `Most returned products` card, `Refund progress` (`Refunded`, `Part refunded`, `Not refunded`), `Pending` pill | Return Ref, Customer, Date, Items, Value, Refunded, Status | `/api/sales-returns` |
| **Purchases** | **Purchase Report** (`/reports/purchases`) | `Top products by purchased cost` chart | Product, Supplier, Qty Purchased, Total Cost | `/api/products`, `/api/suppliers` |
| **Purchases** | **Purchase Orders** (`/reports/purchase-orders`) | Status pills (`Draft`, `Ordered`, `Received`, `Cancelled`) | Reference, Supplier, Date, Status, Total, Paid, Owed | `/api/purchase-orders` |
| **Purchases** | **Purchase Returns** (`/reports/purchase-returns`) | `Returned to suppliers`, `Refunded by suppliers`, `Pending` pill | Return Ref, Supplier, Units, Value, Refund/Credit | `/api/purchase-returns` |
| **Purchases** | **Supplier Report** (`/reports/suppliers`) | `Top suppliers` chart (paid vs unpaid), `Purchases by status`, Tabs: `By supplier \| Purchases` | Supplier, Orders, Value, Paid, Unpaid | `/api/suppliers`, `/api/purchase-orders` |
| **Purchases** | **Supplier Due Report** (`/reports/supplier-dues`) | `Who is owed most` & `Outstanding by age` charts (2 charts), Tabs: `By supplier \| Open purchases`, `Supplier payments` link | `Supplier`, `Open purchases`, `Purchase value`, `Paid`, `Outstanding`, `Return credit`, `Net outstanding`, `Share`, `Oldest` | `/api/purchase-orders`, `/api/purchase-returns` |
| **Inventory** | **Inventory Report** (`/reports/inventory`) | `Products (102)`, `Low stock (8)`, `Out of stock (5)` | `Product`, `SKU`, `Unit`, `On hand`, `Alert level`, `Status` | `/api/inventory/report` |
| **Inventory** | **Stock Valuation** (`/reports/stock-valuation`) | `Not sold in 90 days ($5,435.83 / 40 products)` dead-stock KPI | `Product`, `On hand`, `Unit cost`, `Stock value (cost)`, `Share of value`, `Retail value`, `Sold (90 d)`, `Last sold` | `/api/inventory/valuation` |
| **Inventory** | **Stock History** (`/reports/stock-history`) | `Stock ledger by product` + `Movements` tab | `Product`, `Opening`, `In`, `Sold`, `Adjusted out / returned`, `Closing` | `/api/inventory/stock-history` |
| **Inventory** | **Sold Stock** (`/reports/sold-stock`) | `Top products by units` chart (top 8) | Product, Category, Units Sold (net of returns) | `/api/products` |
| **Inventory** | **Product Report** (`/reports/products`) | `Top products by net sales`, `Products (102)`, `Low stock (8)`, `Out of stock (5)` | `Product`, `SKU`, `Category · Brand`, `Store`, `Price`, `Cost`, `On hand`, `Sold (net)`, `Net sales` | `/api/products/summary` |
| **Inventory** | **Product Expiry Report** (`/reports/product-expiry`) | `Coming up (Expiring in 30d)` card, KPI pills: `Expired (14 / 534u)`, `Expiring soon (2 / 71u)`, `Valid (36)` | `Product`, `Manufactured`, `Expires`, `Status`, `On hand` | `/api/products` |
| **Inventory** | **Low Stock Report** (`/reports/product-quantity`) | `Out of stock (5)`, `Low stock (8)` | `Product`, `Category`, `Brand`, `On hand`, `Alert level`, `Against alert level`, `Status` | `/api/products` |
| **Customers** | **Customer Report** (`/reports/customers`) | `Top customers` by net spend, `Last payment method` chart | Customer, Orders, Net Spend, Paid, Unpaid | `/api/customers` |
| **Customers** | **Customer Due Report** (`/reports/customer-dues`) | `Largest balances`, `Collection on unpaid orders`, `Statements` & `Customer payments` links | Customer, Unpaid Orders, Paid So Far, Still Owed | `/api/customers` |
| **Customers** | **Receivables Aging** (`/reports/receivables-aging`) | `Outstanding by age` chart, `Largest balances`, Age pills (`0–30d`, `31–60d`, `61–90d`, `Over 90d`), Tabs: `By customer \| Open sales` | `Customer`, `Open sales`, `0–30 days`, `31–60 days`, `61–90 days`, `Over 90 days`, `Outstanding`, `Oldest` | `/api/orders`, `/api/customers` |
| **Finance & Tax** | **Expense Report** (`/reports/expenses`) | `Spending over time` chart, `By category` share chart | `Date`, `Expense`, `Category`, `Store`, `Status`, `Payment`, `Amount` | `/api/expenses` |
| **Finance & Tax** | **Income Report** (`/reports/income`) | `Income over time` chart, `By category` share chart | `Date`, `Income`, `Store`, `Category`, `Payment Method`, `Received into`, `Amount` | `/api/incomes` |
| **Finance & Tax** | **Purchase Tax** (`/reports/tax`) | `Tax by supplier`, `Tax by order status` | `Reference`, `Supplier`, `Date`, `Status`, `Payment Method`, `Lines value`, `Discount`, `Tax Amount`, `Order total` | `/api/purchase-orders` |
| **Finance & Tax** | **Sales Tax** (`/reports/sales-tax`) | `Tax over time` chart | Sale-by-sale tax charged | `/api/orders` |
| **Finance & Tax** | **Income & Expenditure** (`/reports/profit-and-loss`) | Monthly P&L statement | `Line`, Month columns (`Dec 2026`), `Total` (13 statement rows) | `/api/finance-reports/profit-loss` |
| **Staff & Analytics** | **Sales by Cashier** (`/reports/sales-by-cashier`), **Sales by Store** (`/reports/sales-by-store`), **Hourly Sales** (`/reports/hourly-sales`), **Annual Report** (`/reports/annual`) | Staff ranking, Store comparison, Hourly bar chart, Multi-year `Month by month` chart (`2023–2026`) | Annual table: `Month`, `2023`, `2024`, `2025`, `2026`, `Change` | `/api/orders/sales-breakdown`, `/api/orders/annual-report` |

---

### 4.9 Settings & System Administration Domain (Admin-Exclusive Hub)

#### Settings Center (`/settings`)
- **UI:** Unified directory of **30 settings** with instant keyword search (`Search settings — e.g. tax, receipt, password`) and 5 scope filter pills: `Everything`, `Whole Business`, `Per Store`, `This Device`, `Just You`. Every card explicitly displays its integration status (`Active`, `Partial`, or `Unavailable`).

#### Detailed Settings Pages Inventory
| Group | Page & Route | Status | Exact Fields / Tables / Controls |
| :--- | :--- | :--- | :--- |
| **Business** | **Company** (`/settings/company`) | Partial | `Business name*`, `Email*`, `Phone*`, `Website`, `Fax` (not printed), public URL (`Use https://...`), `Street address`, Country/State/City dropdowns, `Postal code`, 4 image uploaders (Logo, Dark Logo, Icon, Favicon), `Cancel`, `Save changes` |
| **Business** | **Localization** (`/settings/localization`) | Active | `Default language`, `Language switcher` toggle, `Timezone`, `Date format`, `Time format`, `Financial year`, `Starting month`, `Currency`, `Currency symbol`, `Symbol position` |
| **Business** | **Languages** (`/settings/languages`) | Active | Table: `LANGUAGE`, `DIRECTION` (LTR/RTL), `TRANSLATED`, `STATUS`, `ENABLED AND ACTIONS` (`Edit`, `Export template`, `Delete`), `Add language` |
| **Business** | **Appearance** (`/settings/appearance`) | Active | Default theme, accent color, layout, sidebar/topbar palette, font family, `Reset to Default`, `Save Changes` |
| **Business** | **Document Prefixes** (`/settings/prefixes`) | Active | `Product SKU`, `Purchase order`, `Purchase return` *(Sales/Returns/Quotations/Transfers use fixed `ORD-`, `SR-`, `QT-`, `ST-`)* |
| **Business** | **Modules & Features** (`/settings/modules`) | Active | Toggleable feature flags stored in `modules.disabled` (`quotations`, `coupons`, `giftCards`, `discounts`, `stockTransfers`, `stockTakes`, `hrm` + `hrm.shifts`, `hrm.attendance`, `hrm.leave`, `hrm.holidays`, `hrm.payroll`); core `pos` cannot be disabled |
| **POS** | **POS Settings** (`/settings/pos`) | Active | `Require an open shift`, `Allow offline cash sales`, `Lock the till after` (minutes), `Receipt paper`, `Receipt copies`, `Print the receipt automatically`, `Sound when an item is added`, **`Print a test receipt`** |
| **POS** | **Terminals** (`/settings/terminals`) | Active | Table: `TERMINAL`, `CODE` (`CS-01`, `CS-02`, Hoboken), `STORE`, `STATUS`, `LAST SHIFT`, `CREATED`, `ACTIONS` · Buttons: `Export`, `Add terminal`, Status filters (`All\|Active\|Inactive`) |
| **POS** | **Invoice Settings** (`/settings/invoice`) | Partial | `Show company details` toggle, `Header terms`, `Footer terms` (printed on till receipts & invoice PDFs) |
| **POS** | **Printers** (`/settings/printers`) | Unavailable | Table: `Printer Name`, `Connection Type`, `IP Address`, `Port` + `Add New Printer` *(note: browser print dialog selects printer at runtime)* |
| **Inventory** | **Stock Rules** (`/settings/inventory`) | Active | `Default low-stock alert level` (`10`), `Expiring-soon window` (`30` days) |
| **Inventory** | **Custom Fields** (`/settings/custom-fields`) | Unavailable | Table: `Module`, `Label`, `Type`, `Default Value`, `Required/Disable`, `Status` + `Add New Field` |
| **Financial** | **Payment Gateways** (`/settings/payment-gateways`) | Partial | Stripe (`js.stripe.com/v3`), Razorpay (`/api/razorpay/config`, INR), PayPal (`/api/paypal/config`, Sandbox/Live) + `View Integration` |
| **Financial** | **Tax Rates** (`/settings/tax-rates`) | Active | Table: `Name`, `Rate`, `Tax on $100.00`, `Products`, `Status`, `Added` + `Add tax rate` (protects deletion if products use rate) |
| **Financial** | **Currencies** (`/settings/currencies`) | Partial | Table: `Currency`, `Symbol`, `Rate`, `Status`, `Added` + `Make default`, `Edit`, `Delete`, `Add currency` |
| **Financial** | **Bank Accounts** (`/settings/bank-accounts`) | Active | Synced with Finance `/accounts`; filters (`All\|Active\|Closed`), `Add account`, `Make default`, safe-close protection when transactions exist |
| **Access** | **Manager Approvals** (`/settings/approvals`) | Active | Threshold rules at till: `Manual discount above`, `Refund above`, `Cash difference at close above` |
| **Integrations** | **Email Settings** (`/settings/email`) | Active | SMTP / SendGrid config (`Configure`, `Make active`) + `Send a test email` (`/api/notifications/email-config`) |
| **Integrations** | **Email Templates** (`/settings/email-templates`), **SMS** (`/settings/sms`), **SMS Templates** (`/settings/sms-templates`), **OTP** (`/settings/otp`) | Unavailable | Template editors with merge tags (`{Customer Name}`, `{Company Name}`, `{Order ID}`, `{Invoice ID}`, `{Receipt ID}`, `{Login Link}`) & Twilio/OTP config UIs (marked `not-connected` in live catalog) |
| **Integrations** | **Email Log / Notifications** (`/activities`) & **Notification Prefs** (`/settings/notifications`) | Active | Live bell alert queue + sent/failed email delivery history (`Accepted by mail server` / `Not delivered`); per-user bell alert toggles + Admin business-email toggles |
| **Geography** | **Countries** (`/settings/countries`), **States** (`/settings/states`), **Cities** (`/settings/cities`) | Active | Tables: `CountryName/CountryCode/Status`, `State Name/Country Name/Status`, `CityName/StateName/CountryName/Status` + `Add`/`Export` |
| **System** | **System Health** (`/settings/system-health`) | Active | Table: `Service`, `Status`, `Response` (`Check again` -> `/api/settings/system-health`) |
| **System** | **Change History** (`/settings/history`) | Active | Table: `When`, `Setting`, `Change`, `By` (`Newer changes` / `Older changes` -> `/api/settings/changes`, redacts secrets) |
| **Personal** | **Profile** (`/profile`), **Password & Security** (`/settings/security`), **This Device** (`/settings/device`) | Active *(Everyone)* | Avatar crop/upload + personal info; Password change, Security checkup, Active Sessions table (`Signed in`, `Device`, `Last active`, `Status`, `Sign out all other devices`, `Deactivate`); Per-device Store, Language, Theme radios & `Clear cached data` |

---

## 5. Data Flow & REST API Architecture

### 5.1 Core System Data Flow

```mermaid
flowchart LR
    subgraph Setup["1. Configuration & Master Data (Admin)"]
        ST["Stores, Warehouses & Terminals"]
        RBAC["Users, Roles & Module Flags"]
        CAT["Products, Variants, Batches & Tax/Promos"]
        COA["Chart of Accounts & Account Mappings"]
    end

    subgraph Procurement["2. Procure-to-Pay"]
        PO["Purchase Order (/purchase-orders)"]
        RCV["Receive PO -> Purchase Bill (/purchases)"]
        SPAY["Supplier Payments (/supplier-payments)"]
        PRET["Purchase Returns (/purchase-returns)"]
    end

    subgraph Stock["3. Inventory Engine"]
        INV["Store & Warehouse Stock (/stock, /warehouse-stock)"]
        TRN["Stock Transfers & In-Transit (/stock-transfers)"]
        ADJ["Stock Takes & Adjustments (/stock-takes, /stock-adjustments)"]
        LED_S["Stock History Ledger (/stock-history)"]
    end

    subgraph Commerce["4. Order-to-Cash & POS"]
        SHIFT["Register Shift (/register-sessions)"]
        POS["POS v2 Checkout & Online Orders (/pos, /online-orders)"]
        INV_DOC["Invoices, Quotations & Customer Payments"]
        SRET["Sales Returns & Refunds (/sales-returns)"]
    end

    subgraph Finance["5. Financial Posting & General Ledger"]
        POST["Financial Posting Bridge (/financial-posting)"]
        BANK["Bank & Till Accounts (/accounts, /money-transfers)"]
        GL["Journals, General Ledger & Periods (/accounting/*)"]
        RPT["23 Operational & Financial Reports (/reports/*)"]
    end

    Setup --> Procurement
    Setup --> Commerce
    PO --> RCV --> INV
    RCV --> SPAY --> BANK
    RCV --> PRET --> INV
    INV <--> TRN
    INV <--> ADJ
    INV --> LED_S
    SHIFT --> POS --> INV
    POS --> INV_DOC --> SRET --> INV
    POS --> POST
    SPAY --> POST
    POST --> BANK --> GL --> RPT
    INV --> RPT
    Commerce --> RPT
```

### 5.2 Complete Live API Domain Map (113 Verified Endpoints)
- **Auth & Sessions:** `POST /api/auth/login`, `GET /api/auth/me`, `/api/auth/me/stores`, `/api/auth/me/sessions`, `/api/auth/demo-mode`, `/api/auth/setup/status`, `/api/license/status`
- **Users & RBAC:** `/api/users`, `/api/users/:id`, `/api/users/:id/notification-preferences`, `/api/roles`, `/api/roles/overview`
- **Catalogue & Products:** `/api/products`, `/api/products/summary`, `/api/products/sale-counts`, `/api/categories`, `/api/brands`, `/api/units`, `/api/variant-attributes`, `/api/warranties`, `/api/selling-types`, `/api/barcode-symbologies`
- **Inventory & Batches:** `/api/inventory`, `/api/inventory/report`, `/api/inventory/warehouse-stock`, `/api/inventory/in-transit`, `/api/inventory/stock-history`, `/api/inventory/valuation`, `/api/batches`, `/api/batches/counts`, `/api/stock-takes`, `/api/stock-takes/status-counts`, `/api/stock-adjustments`, `/api/stock-transfers`
- **POS, Orders & Customers:** `/api/register-sessions/current`, `/api/register-sessions/history`, `/api/register-sessions/history/overview`, `/api/held-sales`, `/api/orders`, `/api/orders/sales-summary`, `/api/orders/sales-breakdown`, `/api/orders/annual-report`, `/api/orders/customer-report`, `/api/quotations`, `/api/sales-returns`, `/api/customers`, `/api/customers/:id`, `/api/customer-payments`, `/api/customer-payments/summary`, `/api/customer-statements/summary`, `/api/customer-statements/balances`
- **Promotions:** `/api/discount-plans`, `/api/discounts`, `/api/coupons`, `/api/gift-cards`
- **Purchases & Suppliers:** `/api/suppliers`, `/api/purchase-orders`, `/api/purchase-returns`, `/api/supplier-payments`, `/api/supplier-payments/summary`
- **Finance & Accounting:** `/api/incomes`, `/api/income-categories`, `/api/expenses`, `/api/expense-categories`, `/api/bank-accounts`, `/api/account-types`, `/api/money-transfers`, `/api/transactions`, `/api/account-mappings`, `/api/ledger/postings`, `/api/ledger/postings/summary`, `/api/ledger/payable-accounts`, `/api/finance-reports/account-statement/:id`, `/api/finance-reports/balance-sheet`, `/api/finance-reports/trial-balance`, `/api/finance-reports/cash-flow`, `/api/finance-reports/profit-loss`, `/api/accounting/accounts`, `/api/accounting/journals`, `/api/accounting/opening-balances`, `/api/accounting/periods`, `/api/accounting/trial-balance`, `/api/accounting/audit`
- **Locations & HRM:** `/api/stores`, `/api/warehouses`, `/api/countries`, `/api/states`, `/api/cities`, `/api/employees`, `/api/departments`, `/api/designations`, `/api/shifts`, `/api/attendance`, `/api/attendance/me`, `/api/leave-requests`, `/api/leave-types`, `/api/holidays`, `/api/payroll`
- **Settings & System:** `/api/settings`, `/api/settings/branding`, `/api/settings/modules`, `/api/settings/changes`, `/api/settings/system-health`, `/api/languages`, `/api/tax-types`, `/api/currencies`, `/api/printers`, `/api/custom-fields`, `/api/notifications`, `/api/notification-templates`, `/api/notifications/email-config`, `/api/razorpay/config`, `/api/paypal/config`

---

## 6. End-to-End Admin Application Flows

### Flow A: Store, RBAC & System Onboarding
1. Configure branding & address in **`/settings/company`**, currency/timezone in **`/settings/localization`**, and toggle optional modules in **`/settings/modules`**.
2. Set multi-store vs single-store mode in **`/stores`** (`Save setup`), link each store to a warehouse (**`/warehouses`**), and register checkout tills (**`/settings/terminals`**).
3. Configure payment gateways (**`/settings/payment-gateways`**), tax rates (**`/settings/tax-rates`**), till rules (**`/settings/pos`**), and manager override thresholds (**`/settings/approvals`**).
4. Create custom roles in **`/roles`** → configure module permissions in **`/permissions`** → create staff accounts and assign `storeIds` in **`/users`**.

### Flow B: Product Onboarding → Procurement → Multi-Warehouse Stock Control
1. Create Categories/Brands/Units/Tax Rates → add products & variants via **`/products/new`** (optional Batch/Expiry tracking) → print barcode/QR labels (**`/print-barcodes`**, **`/print-qr-codes`**).
2. Create draft PO in **`/purchase-orders`** → `Place order` → `Receive` (automatically books stock into target warehouse/batches and converts PO into a payable bill in **`/purchases`**).
3. Pay supplier via **`/supplier-payments`** (deducting from mapped bank account) or return defective stock via **`/purchase-returns`**.
4. Move stock between warehouses via **`/stock-transfers`** (`Draft` → `Approved` → `Dispatched` [tracked in **`/in-transit`**] → `Received`), reconcile shelf counts via **`/stock-takes`**, and audit all changes in **`/stock-history`**.

### Flow C: Financial Governance, Double-Entry Ledger & Payroll Close
1. Review incoming till/purchase postings and close account-mapping gaps in **`/financial-posting`**; approve pending staff expenses in **`/expenses`** (`Awaiting approval` → `Approve` → `Pay`) and deposit till cash to bank in **`/money-transfers`**.
2. Bootstrap the **`/accounting/chart-of-accounts`** (`Install the retail chart`), enter **`/accounting/opening-balances`**, open fiscal months in **`/accounting/periods`**, post balanced manual adjustments in **`/accounting/journals/new`**, and verify **`/accounting/trial-balance`** and **`/accounting/audit-log`** before closing the period.
3. Review attendance (**`/attendance`**), approve leave requests (**`/leaves`**), execute **`Run payroll`** in **`/payroll`**, disburse unpaid payslips (`Pay N unpaid`), and email/print PDFs from **`/payslips`**.
4. Audit system uptime in **`/settings/system-health`** and every configuration mutation in **`/settings/history`**.
