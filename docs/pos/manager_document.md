# DreamsPOS (Brightway Market) — Store Manager Complete Documentation

> **Application URL:** `https://dreamspos.dreamsmarketplace.com/signin`  
> **Demo Account:** `manager@yopmail.com` / `manager@123` (**Maria Delgado**, Role: `Store Manager`)  
> **Verification Method:** Live full-route exploration via Playwright MCP HTTP (`112` routes crawled including RBAC restriction probes against Admin routes) combined with REA MCP static bundle & CSS analysis.

---

## 1. Role Overview, Scope & Authentication Flow

### 1.1 Store Manager Identity & Permission Boundaries
The **Store Manager** role (`5fd7ba71-3b0d-45dc-a3ec-d22e2f209e28`) is the operational commander for assigned retail locations (`storeIds: ["731fdecf-30a0-4be8-a2a4-c85ce6addee1", "fe0c83e2-5a4d-4b1b-ad01-18b180d3fb80"]` — **Brightway Market - Court Street** & **Brightway Market - Hoboken**).

Unlike **Admin**, Store Manager has **four strict governance boundaries** verified live across every page:
1. **User Management Blocked (`Access Denied`):** Zero permissions on `usermanagement` (`/users`, `/roles`, `/permissions`).
2. **Global System Settings Blocked (`Access Denied`):** Zero permissions on `settings` (`/settings`, `/settings/company`, `/settings/pos`, `/settings/approvals`, `/settings/tax-rates`, etc.); retains access ONLY to personal `everyone` preference pages (`/profile`, `/settings/security`, `/settings/device`, `/settings/notifications`).
3. **HRM Strictly Read-Only (`read` only):** Can browse Employees, Departments, Designations, Shifts, Attendance, Leave Requests, Leave Types, Holidays, Monthly Payroll, and Payslips, **without** `Add`, `Import`, `Export`, `Approve`, `Run payroll`, `Edit`, or `Mark paid` actions.
4. **Finance Without `delete` & No CoA Creation:** Can create, edit, approve, export, and import operational finance records, **cannot delete** finance transactions/records, cannot add accounts to `/accounting/chart-of-accounts`, and cannot save global multi-store configuration (`Save setup`) on `/stores`.

### 1.2 Store Manager Module Permission Matrix

| Module Key | Read | Write | Create | Delete | Import | Export | Key Behavioral Notes |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| `dashboard` | Yes | Yes | Yes | Yes | Yes | Yes | Lands on Executive Dashboard (`/dashboard`) via `dB()` gate |
| `inventory` | Yes | Yes | Yes | Yes | Yes | Yes | Full catalog, stock, batch, adjustment, transfer & stock-take CRUD |
| `sales` | Yes | Yes | Yes | Yes | Yes | Yes | Full POS, orders, invoices, quotations, returns, payments & promotions |
| `purchases` | Yes | Yes | Yes | Yes | Yes | Yes | Full PO creation/receiving, bills, supplier returns & supplier payments |
| `finance` | Yes | Yes | Yes | **No** | Yes | Yes | Operational finance + ledger viewing/posting; **no delete**; no CoA `Add an account` |
| `peoples` | Yes | Yes | Yes | Yes | Yes | Yes | Full Customer, Supplier, Warehouse & Store CRUD (except global `Save setup`) |
| `hrm` | Yes | **No** | **No** | **No** | **No** | **No** | **View-only** across all 10 HRM & Payroll screens (plus Billers) |
| `reports` | Yes | Yes | Yes | Yes | Yes | Yes | Full access & export across all 23 business/tax/inventory/staff reports |
| `usermanagement` | **No** | **No** | **No** | **No** | **No** | **No** | Renders **`Access Denied`** on `/users`, `/roles`, `/permissions` |
| `settings` | **No** | **No** | **No** | **No** | **No** | **No** | Renders **`Access Denied`** on business/POS/system settings; personal settings allowed |

### 1.3 Authentication & Store-Scoped Bootstrap Flow

```mermaid
sequenceDiagram
    participant M as Store Manager
    participant UI as React SPA (/signin)
    participant API as Backend REST API
    participant LS as localStorage

    M->>UI: Click "Use" (Manager) -> Sign In (manager@yopmail.com)
    UI->>API: POST /api/auth/login
    API-->>UI: 200 OK (JWT tokens, role="Store Manager", permissions, storeIds=[Court St, Hoboken])
    UI->>LS: Save tokens, current_user, appearance preferences
    UI->>API: GET /api/auth/me, /api/auth/me/stores, /api/stores, /api/settings, /api/languages
    UI->>UI: Evaluate roleDashboard xC("storemanager") -> /dashboard
    UI->>API: Load store-scoped KPIs, charts, stock alerts & pending PO/sales bell probes
    UI-->>M: Render /dashboard with 9 sidebar sections (Settings trimmed to Security & Preferences)
```

---

## 2. Global UI Shell, Design System & Animations

### 2.1 Header Bar & Quick Actions (Store Manager View)
- **Brand Logo & Sidebar Collapse Toggle**
- **Global Command Search (`Ctrl+K` / `/`):** Animated command modal (`dp-gs-fade` + `dp-gs-rise`) searching pages, products, sales, and customers within permitted modules.
- **Quick-Create (`Add New`) Dropdown:** `Category`, `Product`, `Sale` (`/pos`), `Quotation`, `Return`, `Customer`, `Supplier`, `Transfer` *(Biller/User creation omitted based on HRM/User Management restrictions)*.
- **Direct `POS` Launcher** (`/pos`) — allows Manager to operate tills, perform overrides (`Manager Approvals` thresholds for discounts, refunds, and shift cash variance), and view `Today's income & expenditure` directly inside POS!
- **Store Switcher:** Toggle between assigned stores (**Brightway Market - Court Street** and **Brightway Market - Hoboken**) or combined assigned view.
- **Language (`EN/AR/FR/ES` + RTL), Theme (`Light/Dark/System`), Fullscreen Toggle.**
- **Notifications Bell:** Live alerts covering Inventory (`out-of-stock`, `low-stock`, `batches-expired`, `batches-expiring`), Sales (`online-orders`, `pending-payments`, `refunds`), Customers (`balances-due`), and Purchases (`pending/ordered/unpaid POs`) — plus `Mark as read`, `Remove`, `Refresh`, and `View All` (`/activities`).
- **Profile Menu:** `My Profile` (`/profile`), `Account Settings` (`/settings/security`), `Change Password`, `This Device` (`/settings/device`), `Sign Out`.

### 2.2 Animations & Micro-Interactions Used Across Manager Screens
- **Loading States:** `app-loader-rotate` & `app-loader-sweep` (initial mount), `app-loader-bar` (route navigation progress bar), `whirly-loader` (`1.25s` spin overlay), and domain-specific shimmers (`dp-cat-shimmer`, `dp-sr-shimmer`, `dp-rp-shimmer`, `dp-inv-shimmer`, `dp-pd-pulse`).
- **Interactive Feedback:** `dp-gs-fade` / `dp-gs-rise` (Global Search entrance), `dp-hc-rotate` / `dp-cat-rotate` (button refresh spins), `pos-v2-flash` (`0.6s ease-out` cart line highlight on POS), `pos-v2-pulse` (sync dot), and **`dp-att-pulse`** (`1.6s infinite` pulsing blue ring on `/attendance` for currently clocked-in store staff).
- **Personal Appearance Override:** Store Manager cannot change global company appearance (`/settings/appearance` is blocked), but can personalize their own browser/till theme and language via the header controls or **`/settings/device`**.

---

## 3. Store Manager Navigation & Sidebar Hierarchy (Exact Order)

### 3.1 Accessible Sidebar Sections (`107` Active Routes)
1. **Main:** Dashboard (`/dashboard`) *(also `/dashboard/sales`)*
2. **Inventory:**
   - *Products:* Products (`/products`), Create Product (`/products/new`), Low Stock (`/low-stock`), Expired Products (`/expired-products`)
   - *Catalogue:* Categories (`/categories`), Subcategories (`/subcategories`), Brands (`/brands`), Units (`/units`), Variant Attributes (`/variant-attributes`), Warranties (`/warranties`)
   - *Batch & Inventory:* Manage Stock (`/stock`), Batches & Expiry (`/batches`), Stock Reconciliation (`/stock-takes`), Stock Adjustments (`/stock-adjustments`), Stock Transfers (`/stock-transfers`), Warehouse Stock (`/warehouse-stock`), Stock in Transit (`/in-transit`), Stock History (`/stock-history`)
   - *Barcode & Labels:* Print Barcode (`/print-barcodes`), Print QR Code (`/print-qr-codes`)
3. **Sales:**
   - *Sales & Orders:* POS (`/pos`), POS Orders (`/pos-orders`), Shift History (`/shift-history`) *(plus `/sales`, `/online-orders`)*
   - *Sales Documents:* Invoices (`/invoice`), Quotations (`/quotations`), Sales Returns (`/sales-returns`)
   - *Customer Transactions:* Customer Payments (`/customer-payments`), Customer Statements (`/customer-statements`)
4. **Promotions:** Discount Plans (`/discount-plans`), Discounts (`/discounts`), Coupons (`/coupons`), Gift Cards (`/gift-cards`)
5. **Purchases:** Purchases (`/purchases`), Purchase Orders (`/purchase-orders`), Purchase Returns (`/purchase-returns`), Suppliers (`/suppliers`), Supplier Payments (`/supplier-payments`)
6. **Finance & Accounts:** Income (`/incomes`), Income Categories (`/income-categories`), Expenses (`/expenses`), Expense Categories (`/expense-categories`), Bank Accounts (`/accounts`), Money Transfer (`/money-transfers`), Account Statement (`/account-statement`), Financial Posting (`/financial-posting`), Balance Sheet (`/balance-sheet`), Operational Trial Balance (`/trial-balance`), Cash Flow (`/cash-flow`), Chart of Accounts (`/accounting/chart-of-accounts`), Journal Entries (`/accounting/journals`), General Ledger (`/accounting/general-ledger`), Ledger Trial Balance (`/accounting/trial-balance`), Opening Balances (`/accounting/opening-balances`), Accounting Periods (`/accounting/periods`), Audit Log (`/accounting/audit-log`)
7. **People & Locations:** Customers (`/customers`), Billers (`/billers` — *read-only*), Stores (`/stores`), Warehouses (`/warehouses`) *(Users & Roles hidden)*
8. **HRM *(Read-Only)*:** Employees (`/employees`), Departments (`/departments`), Designations (`/designations`), Shifts (`/shifts`), Attendance (`/attendance`), Leaves (`Leave Requests` `/leaves`, `Leave Types` `/leave-types`), Holidays (`/holidays`), Payroll (`Monthly Payroll` `/payroll`, `Payslips` `/payslips`)
9. **Reports:** All 23 reports across `Sales & POS`, `Purchases & Suppliers`, `Inventory & Products`, `Customer Reports`, `Finance & Tax`, `Staff & Operations`, and `Business Analytics`
10. **Settings *(Personal Only)*:** Security & Preferences → Profile (`/profile`), Password & Security (`/settings/security`), This Device (`/settings/device`) *(plus `/settings/notifications`, `/activities`)*

### 3.2 Blocked Routes (Live-Verified `Access Denied`)
Direct navigation to any of the following routes renders **`Access Denied`**:
- `/users`, `/roles`, `/permissions`
- `/settings`, `/settings/company`, `/settings/localization`, `/settings/languages`, `/settings/appearance`, `/settings/prefixes`, `/settings/modules`, `/settings/pos`, `/settings/terminals`, `/settings/invoice`, `/settings/inventory`, `/settings/payment-gateways`, `/settings/tax-rates`, `/settings/currencies`, `/settings/bank-accounts`, `/settings/approvals`, `/settings/email`, `/settings/system-health`, `/settings/history`

---

## 4. Complete Page-by-Page Breakdown (In Exact Sidebar Order)

### 4.1 Main — Executive Dashboard (`/dashboard`) & Sales Dashboard (`/dashboard/sales`)
- **Executive Dashboard (`/dashboard`):**
  - **Alerts:** Out-of-Stock alert banner (`View all`, `Add stock`, `Dismiss stock alert`).
  - **8 KPI Cards:** `Total Sales`, `Total Sales Return`, `Total Purchase`, `Total Purchase Return`, `Income less spending` (`vs Last Month`), `Outstanding on sales`, `Total Expenses`, `Total Payment Returns`.
  - **4 Charts:** `Sales & Purchase` (`1D`, `1W`, `1M`, `3M`, `6M`, `1Y` toggles), `Customers Overview` (`New` vs `Returning`), `Sales Statistics` (`Revenue` vs `Expense` divergence), `Order Statistics` (7-day × 3-hour weekly heatmap).
  - **Widgets & Tables:** `Overall Information` (`Suppliers`, `Customer`, `Orders`), `Top Selling Products`, `Low Stock Products`, `Recent Sales`, `Recent Transactions` tabbed table (`Sale`, `Purchase`, `Quotation`, `Expenses`, `Invoices` — columns: `Date`, `Customer`, `Status`, `Total`), `Top Customers`, `Top Categories` & `Category Statistics`.
- **Sales Dashboard (`/dashboard/sales`):** `Weekly Earning`, `No of Total Sales`, `No of Total Purchases`, `Sales Analytics` chart, `Sales For The Period`, `Best Seller`, `Recent Transactions` (`#`, `Order Details`, `Payment`, `Status`, `Amount`).

### 4.2 Inventory Domain (Full Operational CRUD)
Manager holds full `read/write/create/delete/import/export` permissions across every Inventory screen:

| Page & Route | Widgets / KPIs / Tabs | Columns / Fields | Actions & Functions |
| :--- | :--- | :--- | :--- |
| **Products** (`/products`) | 6 KPIs (`Products`, `Units on hand`, `Low stock`, `Out of stock`, `Missing image`, `Stock value at cost`) | `Table \| Grid` · Thumbnail, Name, SKU, Category, Brand, Unit, Price, Cost, Stock, Status | `Import`, `Export`, `Add Product`, Bulk `Select`, `More filters`, `Views`, `Customise` |
| **Create / Edit Product** (`/products/new`) | 7 sections (`Product information`, `Pricing & stock`, `Variants`, `Images`, `Suppliers`, `Related products`, `Custom fields`) | Identity/SKU `Generate`, Category/Brand/Unit inline `Add new`, Price/Cost/MRP/Tax, Tracking (`None\|Batch\|Serial`), Variant matrix, 10 images | `Cancel`, `Save & Add Another`, `Save Product` |
| **Low Stock** (`/low-stock`) | KPIs: `Needs reorder`, `Out of stock` · Tabs: `Needs reorder \| Out of stock` | `Product`, `Location`, `Stock level`, `Status`, `Reorder qty` | `Order this product`, `Change the alert level`, `Export` |
| **Expired Products** (`/expired-products`) | KPIs: `Expired`, `Still on sale`, `With stock on hand`, `Expiring soon` · Tabs: `Expired \| Expiring soon` | `Product`, `Manufactured`, `Expiry`, `On hand`, `Sale status` | `Edit the dates`, `Delete the product`, `Export` |
| **Catalogue** (`/categories`, `/subcategories`, `/brands`, `/units`, `/variant-attributes`, `/warranties`) | Count/Active/Inactive/Unused KPI strips + status tabs | Categories: `Category`, `Slug`, `Parent category`, `Active products`, `Created`, `Status` · Brands: `Brand`, `Active products`, `Created`, `Status` · Units: `Unit`, `Short name`, `Products`, `Created`, `Status` · Variants: `Attribute`, `Values`, `Products`, `Created`, `Status` · Warranties: `Warranty`, `Cover`, `Products`, `Created`, `Status` | Full `Add`, `Edit`, `Deactivate`, `Delete`, `Import`, `Export`, `Table \| Grid` |
| **Manage Stock** (`/stock`) | `Products`, `Units on hand`, `Low stock`, `Out of stock` | `Product`, `Category`, `Store`, `Warehouse`, `On hand`, `Status` | `Add Stock`, `Set quantity`, `Import`, `Export`, quick links to Adjustments/Transfers/History |
| **Batches & Expiry** (`/batches`) | `Total batches`, `Expiring soon`, `Expired` · Tabs: `All`, `Live`, `Expiring soon`, `Expired`, `No expiry date`, `Archived` | `Product`, `Store`, `Location`, `Batch number`, `Manufactured`, `Expiry`, `On hand`, `Purchase cost`, `Selling price`, `MRP`, `Status` | `View and edit`, `Open product`, `Stock adjustments`, `Export` |
| **Stock Reconciliation** (`/stock-takes`) | `Stock takes`, `Counting`, `In review`, `Posted` | Count sheet list & variance review (`/stock-reconciliation/:id`) | `Start a Stock Take`, Count, Review variance, Post adjustments, `Export` |
| **Stock Adjustments** (`/stock-adjustments`) | `Adjustments`, `Stock added`, `Stock removed` · Tabs: `All \| Added \| Removed` | `Adjustment`, `Product`, `Change`, `Location`, `By`, `Reason` | `Add Adjustment`, `Import`, `Export`, `Read the notes`, `Edit`, `Delete (reverses stock change)` |
| **Stock Transfers** (`/stock-transfers`) | `Transfers`, `Not dispatched`, `In transit`, `Finished` | `Transfer`, `Route`, `Products`, `Requested`, `Dispatched`, `Received`, `In transit`, `Status`, `Dispatched on` | `New Transfer`, `Open` (approve/dispatch/receive), `Edit`, `Delete`, `In transit`, `Import`, `Export` |
| **Warehouse Stock** (`/warehouse-stock`), **In Transit** (`/in-transit`), **Stock History** (`/stock-history`) | Tabs: `By warehouse \| In transit \| Movements` + Stock Ledger | Warehouse: `Product`, `Warehouse`, `On hand`, `Batches / serials` · History: `Product`, `Opening`, `In`, `Sold`, `Adjusted out / returned`, `Closing` | `Export`, Date/Store/Category/Warehouse filters, `Movements` drill-down |
| **Print Barcode** (`/print-barcodes`) & **Print QR** (`/print-qr-codes`) | Label Studio (`Products` queue + live `Preview`) | Label sheet/roll size, `START AT LABEL`, field toggles, QR payload options | **`Print labels`** |

### 4.3 Sales, POS & Promotions Domain (Full Operational CRUD + Till Oversight)
- **POS v2 Terminal (`/pos`):** Full cashier till workflow **plus** Manager-level access to **`Today's income & expenditure`** (unlocked because Manager has `finance` & `reports` read rights) and authority to oversee cashier shift opens/closes, refunds, and discount overrides.
- **POS Orders (`/pos-orders`), All Sales (`/sales`), Online Orders (`/online-orders`):**
  - POS Orders columns: `Sale`, `Customer`, `Store · Cashier`, `Total`, `Paid`, `Due`, `Payment`, `Status` (`Sale detail`, `Edit Sale`, `Show Payments`, `Download PDF`, `Cancel Sale`).
  - Sales / Online Orders columns: `Customer Name`, `Delivery Address`, `Reference`, `Date`, `Status`, `Grand Total`, `Paid`, `Due`, `Payment Status`, `Biller`, `Actions` (`Add New Sales`, `Create Payment`, `Cancel Sale`, `Import`, `Export`).
- **Shift History (`/shift-history`):** KPIs (`Total shifts`, `Open`, `With variance`), `View Active Shift`, filter `Closed with variance` to audit cashier drawer discrepancies against Admin's `/settings/approvals` threshold.
- **Invoices (`/invoice`), Quotations (`/quotations`), Sales Returns (`/sales-returns`):**
  - Invoices: `Invoice`, `Customer`, `Channel`, `Amount`, `Paid`, `Due`, `Status` (`Open`, `Download PDF`, `Cancel the invoice`).
  - Quotations: `Quotation`, `Customer`, `Items`, `Total`, `Status` (`New Quotation`, `Resend by email`, `Convert to invoice`, `Edit`, `Cancel`, `Delete`).
  - Sales Returns: `Return`, `Customer`, `Returned`, `Value`, `Refunded`, `Still to refund`, `Refund` (`Record Return`, `Record the refund or edit`, `Delete`).
- **Customer Payments (`/customer-payments`) & Statements (`/customer-statements`):**
  - Payments columns: `Date`, `Customer`, `Sale`, `Method`, `Reference`, `Amount`, `Sale status` (`Record Payment`).
  - Statements columns: `Customer`, `Open invoices`, `Outstanding`, `Last sale` (`Statement`).
- **Promotions (`/discount-plans`, `/discounts`, `/coupons`, `/gift-cards`):** Full CRUD + `Import`/`Export` for member discount plans, automatic/plan discounts, coupon codes, and stored-value gift cards.

### 4.4 Purchases & Suppliers Domain (Full Operational CRUD)
- **Purchase Orders (`/purchase-orders`):** KPIs (`Open orders`, `Drafts`, `Awaiting delivery`), Tabs (`Open`, `Drafts`, `Ordered`, `Received`, `Cancelled`, `All`), Columns: `Order`, `Supplier`, `Ordered`, `Quantity`, `Order total`, `Status` · Actions: `Create Purchase Order`, `Place order`, `Receive` (books stock + generates Purchase bill), `Cancel`, `Edit`, `Delete`, `Export`.
- **Purchases (`/purchases`):** KPIs (`Purchased`, `Outstanding`, `Paid`), Tabs (`All`, `Unpaid`, `Partly paid`, `Paid`), Columns: `Purchase`, `Supplier`, `Purchase date`, `Amount`, `Payment` · Actions: `Add Purchase`, `Pay`, `View`, `Export`.
- **Purchase Returns (`/purchase-returns`):** KPIs (`Owed to you`, `Awaiting credit`), Columns: `Return`, `Supplier`, `Products sent back`, `Value`, `Refund` · Actions: `Add Purchase Return`, `Record refund`, `Edit`, `Delete`.
- **Suppliers (`/suppliers`) & Supplier Payments (`/supplier-payments`):**
  - Suppliers: `Suppliers`, `Outstanding payables`, `Grid | Table`, `Add Supplier`, `Import`, `Export`, Purchasing filter (`Owes money | Settled | No purchases`).
  - Supplier Payments: `Date`, `Supplier`, `Purchase`, `Method`, `Reference`, `Amount`, `Purchase status` + `Record Payment`.

### 4.5 Finance & Accounting Domain (Create/Edit/Export — No Delete, No CoA Add)
- **Income (`/incomes`) & Income Categories (`/income-categories`):** Record store ancillary income, click `Receive` to post into a bank account, view category breakdown chips. *(Delete action disabled by `finance.delete = false`.)*
- **Expenses (`/expenses`) & Expense Categories (`/expense-categories`):** Review `Awaiting approval` queue, `Approve` and `Pay` approved expenses, create/edit expense records and categories. *(Store-scoped totals; delete disabled.)*
- **Banking (`/accounts`, `/money-transfers`, `/account-statement`, `/financial-posting`):**
  - View balances across bank & till accounts, execute internal transfers (e.g., till cash banked, float top-ups), inspect account statements (`Date`, `Description`, `Money in`, `Money out`, `Balance`), and monitor `/financial-posting` (`Postings`, `Account mappings` gaps). *(Cannot delete/reverse-delete financial transfers.)*
- **Financial Reports (`/balance-sheet`, `/trial-balance`, `/cash-flow`):** Full access & `Export` for Balance Sheet (`Account`, `Money in`, `Money out`, `Balance`, `Change`), Operational Trial Balance (`Account`, `Opening`, `Movement`, `Debit`, `Credit`), and Cash Flow (`Date`, `Description`, `Account`, `Cash in`, `Cash out`, `Account balance`).
- **Ledger Management (`/accounting/*`):** Can view Chart of Accounts *(cannot click Admin-only `Add an account`)*, create/view Journal Entries (`/accounting/journals`, `/accounting/journals/new`), inspect General Ledger, Ledger Trial Balance, Opening Balances, Accounting Periods, and immutable Accounting Audit Log.

### 4.6 People & Locations Domain
- **Customers (`/customers`):** Full CRUD + `Import`/`Export` (`Customers`, `Have bought`, `With a balance due`, `Grid | Table`).
- **Billers (`/billers`):** **Read-only** *(controlled by `hrm` module)*.
- **Stores (`/stores`):** View/add/edit store cards (`Grid | Table`, `Import`, `Export`, `Add Store`). **Difference vs Admin:** The global `Store setup` button (**`Save setup`** for switching Single-store vs Multi-store mode) is hidden/restricted to Admin.
- **Warehouses (`/warehouses`):** Full CRUD + `Import`/`Export` (`Add Warehouse`, City/Status filters, `Grid | Table`).

### 4.7 HRM & Payroll Domain (Strictly Read-Only Visibility for Manager)
Store Manager can monitor team staffing, schedules, daily attendance, leave coverage, holidays, and payroll figures, **without any mutation or approval buttons**:

| Page & Route | What Manager Can View | Admin-Only Actions Hidden from Manager |
| :--- | :--- | :--- |
| **Employees** (`/employees`) | Team KPIs (`24` total, `21` active, `3` inactive), Dept/Designation/Shift filters, `Table \| Grid` | `Add Employee`, `Import`, `Export`, Edit/Delete |
| **Departments** (`/departments`) | 7 departments, heads, staffing metrics, `Table \| Grid` | `Add Department`, `Import`, `Export` |
| **Designations** (`/designations`) | 13 job titles across departments, vacancy KPIs, `Table \| Grid` | `Add Designation`, `Import`, `Export` |
| **Shifts** (`/shifts`) | 5 work shifts, `5:00 AM–10:00 PM` coverage, start-time filters | `Add Shift`, `Import`, `Export` |
| **Attendance** (`/attendance`) | Daily/Monthly/Table views, `On time`/`Late`/`Avg worked` KPIs, live pulsing `dp-att-pulse` working dots, `Clock in` (self) | `Export` |
| **Leave Requests** (`/leaves`) | `Waiting for approval` KPI, 14-day **"Who Is Away · Next Two Weeks"** calendar strip, `Apply leave` (self) | **`Approve`** / Reject, `Export` |
| **Leave Types** (`/leave-types`) | 6 leave policies, allowance & team usage progress bars | `Add leave type`, `Import`, `Export` |
| **Holidays** (`/holidays`) | 12-month pill strip, `Timeline \| Table` views | `Add holiday`, `Import`, `Export` |
| **Monthly Payroll** (`/payroll`) & **Payslips** (`/payslips`) | Monthly net/gross/deduction KPIs, 6-month trend bars, dept breakdown, printable payslips (`Print`, `PDF`) | `Run payroll`, `Add payslip`, `Edit`, `Mark paid`, `Export` |

### 4.8 Reports Domain (All 23 Reports Unlocked)
Store Manager has **complete read & export access** to all 23 reports (identical widgets, charts, columns, and CSV/XLSX/PDF export capabilities as Admin, scoped to Manager's assigned stores):
- **Sales & POS:** Sales Report, Best Seller, Sales by Payment Method, Invoice Report, Sales Returns
- **Purchases & Suppliers:** Purchase Report, Purchase Orders, Purchase Returns, Supplier Report, Supplier Due Report
- **Inventory & Products:** Inventory Report, Stock Valuation (including 90-day dead-stock alert), Stock History, Sold Stock, Product Report, Product Expiry Report, Low Stock Report
- **Customer Reports:** Customer Report, Customer Due Report, Receivables Aging (`0–30d`, `31–60d`, `61–90d`, `Over 90d`)
- **Finance & Tax:** Expense Report, Income Report, Purchase Tax, Sales Tax, Income & Expenditure (P&L)
- **Staff & Business Analytics:** Sales by Cashier, Sales by Store, Hourly Sales, Annual Report (`2023–2026` YoY)

### 4.9 Personal Settings & Notifications
- **Notifications & Email Log (`/activities`):** Actionable alerts queue (`Needs Attention`) + filterable read/unread/removed states.
- **Profile (`/profile`):** Crop/upload avatar, update name/email/phone/address.
- **Password & Security (`/settings/security`):** Change password, Security checkup, Active Sessions table (`Signed in`, `Device`, `Last active`, `Status`), `Sign out all other devices`.
- **This Device (`/settings/device`):** Choose default store/terminal for this browser, language, theme, and `Clear cached data`.
- **Notifications Preferences (`/settings/notifications`):** Toggle personal bell alerts (`Reset to defaults`).

---

## 5. Data Flow & API Surface (Store Manager)

```mermaid
flowchart TD
    M["Store Manager (Store-Scoped JWT: Court St + Hoboken)"]
    DASH["Executive Dashboard (/dashboard)"]
    INV["Inventory & Replenishment (/low-stock -> /purchase-orders -> /stock-takes -> /stock-transfers)"]
    SALES["Sales & Till Supervision (/pos, /pos-orders, /shift-history, /sales-returns, /online-orders)"]
    FIN["Store Cash & Expense Flow (/expenses, /incomes, /money-transfers, /accounts)"]
    HRM_RO["HRM Read-Only Monitoring (/attendance, /leaves, /shifts, /payroll)"]
    RPT["23 Operational & Financial Reports (/reports/*)"]
    DENY["Blocked by RBAC Guard -> Access Denied (/users, /roles, /settings/*)"]

    M --> DASH
    M --> INV
    M --> SALES
    M --> FIN
    M --> HRM_RO
    M --> RPT
    M -.->|"No permission"| DENY

    INV -->|"Receive PO / Post Stock Take"| API_INV["/api/purchase-orders, /api/stock-takes, /api/stock-transfers"]
    SALES -->|"Audit Shifts / Process Refunds"| API_SAL["/api/register-sessions/history, /api/orders, /api/sales-returns"]
    FIN -->|"Approve Expenses / Bank Till Cash"| API_FIN["/api/expenses, /api/money-transfers, /api/ledger/postings"]
    API_INV & API_SAL & API_FIN --> RPT
```

- **Primary API Endpoints Used:** All Inventory, Catalogue, Batch, Stock Take, Transfer, POS, Orders, Quotations, Returns, Promotions, Purchases, Supplier Payments, Customer Payments/Statements, Finance/Banking/Ledger, and all 23 Reports APIs (`GET`/`POST`/`PUT` — `DELETE` blocked on `finance`, writes blocked on `hrm`, all calls blocked on `usermanagement` & global `settings`).

---

## 6. End-to-End Store Manager Application Flows

### Flow A: Morning Store Opening & Replenishment Loop
1. Log in at `/signin` → land on **`/dashboard`** → inspect Out-of-Stock banner and Notifications Bell (`Low stock`, `Expired batches`, `New online orders`).
2. Check **`/attendance`** (`Day` view with live `dp-att-pulse` indicators) and **`/leaves`** (14-day away strip) to confirm store floor staffing coverage *(read-only)*.
3. Open **`/low-stock`** → click **`Order this product`** on critical SKUs → create & **`Place order`** in **`/purchase-orders`**.
4. When deliveries arrive, click **`Receive`** in **`/purchase-orders`** (increments warehouse/batch stock and creates bill in **`/purchases`**) and inspect **`/expired-products`** / **`/batches`** to deactivate or adjust out expired inventory.

### Flow B: Inter-Warehouse Stock Transfer & Physical Count
1. Create a transfer in **`/stock-transfers`** (`New Transfer`) from `Central Warehouse - Secaucus` to `Court Street Backroom` → dispatch (stock moves to **`/in-transit`**) → receive at destination warehouse (verified in **`/warehouse-stock`** & **`/stock-history`**).
2. Run a periodic shelf audit in **`/stock-takes`** (`Start a Stock Take`) → enter counted quantities → review variance → post as **`/stock-adjustments`**.

### Flow C: Mid-Day Sales, Online Fulfillment & Till Oversight
1. Process pending web orders in **`/online-orders`** (`Sale Detail` → fulfill / `Create Payment` / `Download PDF`).
2. Assist cashiers on **`/pos`** when discounts, refunds, or shift cash variances exceed Admin-configured approval limits, and review live **`Today's income & expenditure`** inside POS.
3. Follow up on unpaid receivables in **`/reports/receivables-aging`** & **`/customer-statements`** → log incoming settlements in **`/customer-payments`**.

### Flow D: End-of-Day Cash Reconciliation, Expenses & Reporting
1. Audit closed cashier registers in **`/shift-history`** (`Closed with variance` filter) and verify cash totals against **`/reports/sales-by-cashier`** & **`/reports/sales-by-payment-method`**.
2. Record till cash deposits to the bank in **`/money-transfers`**, approve/pay store operating costs in **`/expenses`**, and verify clean ledger sync in **`/financial-posting`**.
3. Export daily/weekly management reports (`Sales Report`, `Stock Valuation`, `Supplier Due Report`, `Income & Expenditure`) via CSV/XLSX/PDF.
