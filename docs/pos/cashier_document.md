# DreamsPOS (Brightway Market) — Cashier Complete Documentation

> **Application URL:** `https://dreamspos.dreamsmarketplace.com/signin`  
> **Demo Account:** `cashier@yopmail.com` / `cashier@123` (**Kevin Nguyen**, Role: `Cashier`)  
> **Verification Method:** Live full-route crawl via Playwright MCP HTTP (`55` routes including RBAC restriction probes + live interactive POS v2 catalog/cart/dialog/checkout/shortcuts/shift/diagnostics inspection) combined with REA MCP static bundle & CSS animation analysis.

---

## 1. Role Overview, Scope & Authentication Flow

### 1.1 Cashier Identity, Store Scope & Permission Boundaries
The **Cashier** role (`00484e46-fd19-4b3c-a3a7-e9cce9302ab0`) is designed for high-speed front-counter POS operation, order lookup, quotations, returns/refunds, customer payments, and read-only catalog/stock lookups inside a **single assigned store** (`storeIds: ["731fdecf-30a0-4be8-a2a4-c85ce6addee1"]` — **Brightway Market - Court Street**).

Because `xC("cashier")` resolves to `/dashboard/sales`, Cashier lands directly on the **Sales Dashboard** rather than the executive dashboard, with a streamlined sidebar focused on Sales, POS, Promotions, and read-only Inventory/People lookup.

### 1.2 Cashier Module Permission Matrix

| Module Key | Read | Write | Create | Delete | Import | Export | Exact Behavioral Effect |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| `dashboard` | Yes | No | No | No | No | No | Lands on **Sales Dashboard** (`/dashboard/sales`); `/dashboard` shows `$0` for restricted purchase/expense figures |
| `sales` | **Yes** | **Yes** | **Yes** | **No** | **No** | **No** | Full POS checkout, Hold/Resume, Quotations, Sales Returns, Customer Payments, Promotions (`Add`/`Edit`, **no `Delete` / `Cancel Sale` / `Import`**) |
| `inventory` | **Yes** | **No** | **No** | **No** | **No** | **No** | **Read-only** browsing of Products, Stock, Batches, Low Stock, Expired, Catalogue, Transfers, Warehouse Stock, Stock History & Label Printing *(no `Add`/`Edit`/`Delete`/`Import`)* |
| `peoples` | **Yes** | **No** | **No** | **No** | **No** | **No** | **Read-only** lookup of Customers, Suppliers, Stores, and Warehouses *(no `Add`/`Edit`/`Delete`)* |
| `purchases` | **No** | No | No | No | No | No | Blocked (`Access Denied`) on `/purchases`, `/purchase-orders`, `/purchase-returns`, `/supplier-payments` |
| `finance` | **No** | No | No | No | No | No | Blocked (`Access Denied`) on `/expenses`, `/incomes`, `/accounts`, `/accounting/*`; POS `Today's income & expenditure` shows permission denial |
| `hrm` | **No** | No | No | No | No | No | Blocked (`Access Denied`) on `/employees`, `/billers`, `/attendance`, `/leaves`, `/payroll`, etc. |
| `reports` | **No** | No | No | No | No | No | Blocked (`Access Denied`) on 21 reports; **only 2 `sales`-gated reports allowed**: `/reports/sales-returns` & `/reports/receivables-aging` |
| `usermanagement` | **No** | No | No | No | No | No | Blocked (`Access Denied`) on `/users`, `/roles`, `/permissions` |
| `settings` | **No** | No | No | No | No | No | Blocked (`Access Denied`) on business/POS/system settings; personal `everyone` pages allowed (`/profile`, `/settings/security`, `/settings/device`, `/settings/notifications`) |

### 1.3 Sign-In & Cashier Session Bootstrap Flow

```mermaid
sequenceDiagram
    participant C as Cashier (Kevin Nguyen)
    participant UI as React SPA (/signin)
    participant API as Backend REST API
    participant LS as localStorage

    C->>UI: Click "Use" (Cashier) -> Submit Sign In
    UI->>API: POST /api/auth/login (cashier@yopmail.com)
    API-->>UI: 200 OK (JWT tokens, role="Cashier", permissions, storeIds=[Court Street])
    UI->>LS: Save tokens, current_user, retailpos_pos_terminal (Court Street)
    UI->>API: GET /api/auth/me, /api/auth/me/stores, /api/stores, /api/settings, /api/languages, /api/register-sessions/current, /api/held-sales
    UI->>UI: Evaluate roleDashboard xC("cashier") -> /dashboard/sales
    UI->>API: Load Weekly Sales KPIs, Analytics Chart, Best Sellers & Bell Alerts
    UI-->>C: Render /dashboard/sales (Sales Dashboard) with 1-click "POS" button
```

---

## 2. Global UI Shell, POS v2 UI System & Animations

### 2.1 Top Header Controls (Cashier View)
- **Brand Logo & Sidebar Collapse Toggle**
- **Global Search (`Ctrl+K` / `/`):** Command palette (`dp-gs-fade` + `dp-gs-rise`) to quickly jump to permitted pages, products, sales, or customers.
- **Quick-Create (`Add New`) Menu:** Shortcuts to permitted sales/lookup routes (`Sale` → `/pos`, `Quotation` → `/quotations`, `Return` → `/sales-returns`, `Customer`, `Category`, `Product`, `Biller`, `Supplier`, `Transfer`).
- **Prominent `POS` Button (`.dp-pos-btn`):** One-click entry into the full-screen POS v2 register (`/pos`).
- **Language Switcher (`EN`, `AR` RTL, `FR`, `ES`), Theme Switcher (`Light`, `Dark`, `System`), Fullscreen Toggle.**
- **Notifications Bell (with live unread count):** Shows alerts permitted by Cashier's `inventory`/`sales`/`peoples` read scopes (`New online orders`, `Pending payments`, `Low stock`, `Out of stock`, `Expired batches`, `Customers with a balance due`) with `Mark as read`, `Remove`, `Refresh`, and `View All` (`/activities`).
- **Account Menu:** `My Profile`, `Account Settings`, `Change Password`, `This Device`, `Sign Out`.

### 2.2 Dedicated POS v2 Animations & Motion Feedback
The POS v2 terminal (`/pos`) uses a purpose-built motion system (`pos-v2-*` keyframes in `index.css`) engineered for rapid tactile feedback at the checkout counter:

| Animation Keyframe | Trigger / Selector | Timing & Visual Effect | Functional Cue for Cashier |
| :--- | :--- | :--- | :--- |
| `pos-v2-flash` | `.pos-v2-line.is-flash` | `0.6s ease-out` primary-color background flash (`rgba(primary, 0.14) → transparent`) | Immediately confirms which cart line was just scanned, added, or incremented |
| `pos-v2-pulse` | `.pos-v2-conn-pill.is-syncing .pos-v2-conn-dot` | `1s infinite` opacity pulse (`1 → 0.3`) | Shows active live sync with server / pricing & stock check |
| `pos-v2-shimmer` | `.pos-v2-skeleton` | Background sweep (`200% → -200%`) | Smooth product grid skeleton while catalog or category loads |
| `pos-v2-rotate` | `.pos-v2-spin` | `1s linear infinite` (`0 → 360deg`) | Spinning indicator during `Refresh POS data` or checkout validation |
| `dp-gs-fade` / `dp-gs-rise` | Global Search (`Ctrl+K`) | Backdrop fade + `-6px → 0` slide-up | Fast keyboard-driven modal entrance |
| `app-loader-bar` / `whirly-loader` | Route transitions & async panels | Horizontal progress sweep / `1.25s` ring | Indicates background page/table data loading |
| `dp-cat-shimmer` / `dp-inv-shimmer` / `dp-rp-shimmer` | Catalogue, Invoices & Report skeletons | Linear gradient shimmer | Prevents layout shift during read-only lookups |

---

## 3. Cashier Navigation & Sidebar Hierarchy (Exact Order)

### 3.1 Accessible Sidebar Sections (`46` Permitted Routes)
1. **Main:** Dashboard (`/dashboard/sales`)
2. **Inventory *(Read-Only)*:**
   - *Products:* Products (`/products`), Create Product (`/products/new`), Low Stock (`/low-stock`), Expired Products (`/expired-products`)
   - *Catalogue:* Categories (`/categories`), Subcategories (`/subcategories`), Brands (`/brands`), Units (`/units`), Variant Attributes (`/variant-attributes`), Warranties (`/warranties`)
   - *Batch & Inventory:* Manage Stock (`/stock`), Batches & Expiry (`/batches`), Stock Reconciliation (`/stock-takes`), Stock Adjustments (`/stock-adjustments`), Stock Transfers (`/stock-transfers`), Warehouse Stock (`/warehouse-stock`), Stock in Transit (`/in-transit`), Stock History (`/stock-history`)
   - *Barcode & Labels:* Print Barcode (`/print-barcodes`), Print QR Code (`/print-qr-codes`)
3. **Sales *(Create & Write — No Delete)*:**
   - *Sales & Orders:* POS (`/pos`), POS Orders (`/pos-orders`), Shift History (`/shift-history`) *(plus `/sales`, `/online-orders`)*
   - *Sales Documents:* Invoices (`/invoice`), Quotations (`/quotations`), Sales Returns (`/sales-returns`)
   - *Customer Transactions:* Customer Payments (`/customer-payments`), Customer Statements (`/customer-statements`)
4. **Promotions *(Create & Edit — No Delete)*:**
   - *Discounts:* Discount Plans (`/discount-plans`), Discounts (`/discounts`)
   - *Offers & Rewards:* Coupons (`/coupons`), Gift Cards (`/gift-cards`)
5. **Purchases *(Supplier Lookup Only)*:** Suppliers (`/suppliers`) *(read-only via `peoples.read`)*
6. **People & Locations *(Read-Only)*:** Customers (`/customers`), Stores (`/stores`), Warehouses (`/warehouses`)
7. **Reports *(2 Sales-Gated Reports Only)*:**
   - *Sales & POS:* Sales Returns (`/reports/sales-returns`)
   - *Customer Reports:* Receivables Aging (`/reports/receivables-aging`)
8. **Settings *(Personal Only)*:** Profile (`/profile`), Password & Security (`/settings/security`), This Device (`/settings/device`) *(plus `/settings/notifications`, `/activities`)*

### 3.2 Blocked Routes (Live-Verified `Access Denied`)
Direct navigation to any of the following routes renders **`Access Denied`**:
- **Purchases:** `/purchases`, `/purchase-orders`, `/purchase-returns`, `/supplier-payments`
- **Finance & Accounting:** `/incomes`, `/expenses`, `/accounts`, `/money-transfers`, `/account-statement`, `/financial-posting`, `/balance-sheet`, `/trial-balance`, `/cash-flow`, `/accounting/*`
- **HRM:** `/employees`, `/billers`, `/departments`, `/designations`, `/shifts`, `/attendance`, `/leaves`, `/leave-types`, `/holidays`, `/payroll`, `/payslips`
- **User Management & System Settings:** `/users`, `/roles`, `/permissions`, `/settings`, `/settings/company`, `/settings/pos`, `/settings/approvals`, `/settings/tax-rates`, etc.
- **Reports:** All 21 non-sales reports (`/reports/sales`, `/reports/inventory`, `/reports/profit-and-loss`, `/reports/sales-by-cashier`, etc.)

---

## 4. Deep-Dive: POS v2 Terminal (`/pos`) — Complete UI, Elements, Modals & Functions

`/pos` is the primary workspace for a Cashier. It renders a **full-viewport, zero-sidebar, two-pane touchscreen & keyboard-optimized till**.

### 4.1 POS Top Navigation Bar (14 Interactive Controls)
1. **Live Clock & Date:** Real-time timestamp (`11:13:34 Mon, Dec 21, 2026`).
2. **Store & Shift Status Pill (`Open a shift`):** Shows active store (`Brightway Market - Court Street`) and register status (`No shift · Open shift` or active shift info). Clicking opens the **Shift / Cash In & Out** dialog.
3. **`Dashboard` Link:** Returns to `/dashboard/sales`.
4. **`Held sales` Icon:** Opens the Held Sales recall drawer.
5. **`Recent sales` Icon:** Opens store-scoped Recent Sales lookup dialog (search by sale/receipt #, customer name, or phone).
6. **`Refresh POS data (the sale is kept)`:** Re-syncs products, inventory, categories, and pricing without clearing the active cart.
7. **`Notifications` Bell (with badge count):** Quick alert inspection without leaving the till.
8. **`Language` (`EN`) & `Theme` Toggles:** Instant localization/dark-mode switch.
9. **`Full screen` Toggle:** Maximizes till workspace on kiosk/touch monitors.
10. **`Calculator` Button:** Opens a dual-tab modal:
    - **`Calculator` tab:** Standard keypad (`C`, `⌫`, `%`, `÷`, `×`, `−`, `+`, `0–9`, `00`, `.`, `=`) with full keyboard support (`Digits`, `+ − * /`, `Enter`, `Backspace`, `C`).
    - **`Change` tab:** Rapid change-due calculation.
11. **`More` Till Actions Dropdown (15 Utilities):**
    - `Cash In / Out` — Opens shift drawer (`Store`, `Terminal: Court Street Register 1 · CS-01 / Register 2 · CS-02 / Not registered`, `Opening cash`, `Open shift`) or records mid-shift cash drops/payouts.
    - `Close Shift` — End-of-shift counted cash entry and expected-vs-counted variance check (triggers manager approval if variance exceeds `/settings/approvals` limit).
    - `Refund / Return` — In-till quick return search (*"Only sales at Brightway Market - Court Street"*).
    - `Keyboard Shortcuts` — Displays the full shortcut cheatsheet (`?`).
    - `Recent Sales` — Same-store receipt lookup.
    - `Reprint last receipt` — Re-triggers receipt print for the most recent completed sale.
    - `Price Check` — *"Type or scan to check a price. Nothing is added to the sale."*
    - `Refresh POS data` — Reloads catalog & stock.
    - `POS Diagnostics` — Telemetry modal showing: `Connection (Online)`, `Browser network (Connected)`, `Server last checked`, `Data last refreshed`, `Failed refreshes`, `Store`, `Terminal`, `Shift`, `Held sales`, `Products loaded on screen (48)`, `Offline cash sales` policy, `Offline sales waiting`, `Offline sales to review`, plus **`Check and refresh`** button.
    - `Held sales` — Resume parked carts.
    - `Lock till` — Activates full-screen PIN/password till lock overlay (`[data-testid="till-lock"]`; also triggered automatically after `/settings/pos` auto-lock minutes).
    - `Today's register` — Cash Register modal showing 5 KPIs (`Total Sales`, `Collected`, `Outstanding Due`, `Cash Collected`, `Card / Online Collected`, formula: `Collected = Cash + Card / Online`), Tabs (`All | Paid | Unpaid`), and `Refresh`.
    - `Today's sales` — Daily summary modal (`Total Sales`, `Paid`, `Unpaid`, `Orders` + order list).
    - `Today's income & expenditure` — **RBAC-gated:** displays *"Your role does not have 'read' permission for finance or reports"* for Cashier.
    - `Calculator` — Opens calculator modal.
12. **Account Chip (`Kevin Nguyen · Cashier`)**
13. **Connection Pill (`ONLINE`):** Displays live online/syncing/offline status (`pos-v2-pulse` animation when syncing).

### 4.2 Left Pane — Product Catalog & Scanning
- **Search & Scan Inputs:**
  - `Search name, SKU, item code or barcode…` (hotkey **`/`**) — pressing `Enter` adds an exact match or sole search result.
  - `Scan barcode…` (hotkey **`F8`**) — dedicated barcode field; additionally, **a USB HID barcode scanner works anywhere on the till** without focusing an input.
- **Filters & View Toggles:**
  - `Filter by brand` select (`All brands`, `Brightway Select (10)`, `ClearPath (6)`, `Cloudsoft (3)`, etc.)
  - `Sort products` select
  - `In stock only` toggle checkboxes
  - **`Grid view` | `List view`** toggle buttons
- **Category Filter Bar (Horizontal Scrollable Pills with Live Counts):**
  - `All (98)`, `Grocery (15)`, `Beverages (11)`, `Snacks (10)`, `Dairy & Frozen (15)`, `Personal Care (9)`, `Household Supplies (10)`, `Office Supplies (8)`, `Electronics Accessories (8)`, `Pet Supplies (6)`, `General Merchandise (6)` + `Scroll categories right` arrow.
- **Product Tile (`.pos-v2-card`):** Displays product image, status badge (`Low stock` amber / `Out of stock` red), product name, category & brand subtitle, SKU, unit price, and live stock count. Keyboard navigation (`↑ ↓ ← →` + `Enter`) adds focused cards directly.

### 4.3 Right Pane — Active Cart, Modals & Checkout Flow
- **Cart Header:** `Current sale · N items · M units` + **`Clear`** danger-text button.
- **Customer Attachment:**
  - **`Walk-in customer` Selector (`F2`):** Opens `Select customer` modal with search (`Search name, mobile number or email…`), `Walk-in customer`, and **`Add new customer`** button.
  - **`Add delivery address`** inline toggle for delivery orders.
- **Cart Line Items (`.pos-v2-line`):**
  - Triggers `pos-v2-flash` highlight when added/incremented.
  - Displays product name, SKU, unit price, extended line total, and remaining stock count.
  - Inline controls: **`−`** (`One less`), direct **Quantity input**, **`+`** (`One more`), and **Remove** (`.pos-v2-remove`).
- **5 Order Modifier Pills:**
  1. **`Coupon`:** Enter/select coupon code (`Coupon Code *`, `Cancel`, `Submit`).
  2. **`Discount` (`F3`):** Select/apply manual or plan discount (`Discount *`, subject to Admin's `/settings/approvals` manager override threshold).
  3. **`Gift card`:** Two-tab dialog — **`Select Gift Card (8)`** dropdown OR **`Enter Code`** manual input.
  4. **`Order tax`:** Apply order-level `Order Tax (%) *`.
  5. **`Shipping`:** Add `Shipping Cost *`.
- **Live Totals & Automatic Promotion Engine:**
  - Automatically runs server-side validation (`Checking prices and stock…`) and auto-applies active promotions (e.g., `Fresh Dairy Mondays 5%` automatically deducting `-$0.14` from `$2.79` → `$2.65`!).
  - Displays: `Subtotal`, `Discounts`, `Tax`, `Round off`, and bold **`AMOUNT DUE`**.
- **Primary Action Bar:** **`Hold (F4)`** (parks sale with optional note for any till to resume; stock is not reserved), **`Discount (F3)`**, and **`Checkout (F9)`**.
- **Footer Quick Links:** `Held sales`, `Recent orders`, `Print slip`.

### 4.4 Checkout Payment Modal (`F9`)
Displays summary (`AMOUNT DUE`, item/unit count, customer, Subtotal, applied Promotion/Discounts, Tax, Order total) and **3 Payment Tabs**:
1. **`Cash` Tab:**
   - Quick-tender chips: **`Exact`**, **`$10.00`**, **`$50.00`**, **`$100.00`**, **`$500.00`**
   - `Cash received` numeric input (computes live Change Due)
2. **`Card` Tab:**
   - Prompts: *"Take `$X` on the card terminal, then complete the sale once it is approved."* (integrates Stripe / Razorpay if configured)
   - Optional `Approval code / reference` input
3. **`Split` Tab:**
   - Multi-leg payment lines (default 2 legs: `Cash` + `Card`)
   - **`Add payment`** (adds extra legs), **`Remove payment N`**, **`Fill remaining`** (auto-fills balance), live `Paid $X of $Y` tracker.
- **Footer Actions:** **`Back to sale`** | **`Complete sale`** (creates order via `POST /api/orders`, deducts store inventory, posts to active register shift, and auto-prints receipt if enabled in `/settings/pos`).

### 4.5 Complete POS Keyboard Shortcuts (`?`)
| Key | Action |
| :--- | :--- |
| `/` | Focus product search (when not typing in a field) |
| `F2` | Open Select Customer dialog |
| `F3` | Open Discount dialog |
| `F4` | Hold current sale |
| `F8` | Focus Barcode Scanner input |
| `F9` | Open Checkout payment modal |
| `?` | Open Keyboard Shortcuts overlay |
| `↑ ↓ ← →` | Navigate product cards in grid |
| `Enter` | Add focused card / exact search match / scanned barcode |
| `Esc` | Close active dialog |

---

## 5. Complete Page-by-Page Breakdown of All Other Cashier Screens (In Sidebar Order)

### 5.1 Main — Sales Dashboard (`/dashboard/sales`)
- **Greeting:** `Hi Cashier, here's what's happening with your store today.`
- **KPI Widgets (5 Cards):**
  1. `Weekly Earning` (`$0.00` + `% increase compare to last week`)
  2. `No of Total Sales`
  3. `No of Total Purchases`
  4. `Sales Analytics` (`2026` yearly selector + ApexCharts monthly revenue bar chart)
  5. `Sales For The Period` (`This Week` dropdown + period total + `% vs prev`)
- **Tables:**
  - `Best Seller` (`View All`)
  - `Recent Transactions` (`View All`) — Columns: `#`, `Order Details`, `Payment`, `Status`, `Amount`

### 5.2 Sales, Orders & Customer Transactions (`Create` & `Write` — No `Delete` / `Cancel`)
| Page & Route | KPIs & Tabs | Exact Table Columns | Cashier Row Actions | Toolbar Buttons & Notes |
| :--- | :--- | :--- | :--- | :--- |
| **POS Orders** (`/pos-orders`) | `POS sales (65 — Court Street)`, `Paid (62)`, `Partly paid (2)`, `Unpaid (1)` · Tabs: `All`, `Paid`, `Partly paid`, `Unpaid` | `Sale`, `Customer`, `Store · Cashier`, `Total`, `Paid`, `Due`, `Payment`, `Status` | `Sale detail`, `Edit Sale`, `Show Payments`, `Download PDF` *(NO `Cancel Sale`)* | `Open POS`, `Export`, Search/Filter *(store-scoped to Court Street)* |
| **All Sales** (`/sales`) | Store sales ledger | `Customer`, `Delivery Address`, `Reference`, `Date`, `Status`, `GrandTotal`, `Paid`, `Due`, `PaymentStatus`, `Biller`, `Actions` | `Sale Detail`, `Edit Sale`, `Show Payments`, `Create Payment`, `Download PDF` *(NO `Cancel Sale`)* | `Add New Sales`, Sort (`Newest`) |
| **Online Orders** (`/online-orders`) | Online pickup/delivery queue | `Customer Name`, `Delivery Address`, `Reference`, `Date`, `Status`, `Grand Total`, `Paid`, `Due`, `Payment Status`, `Biller`, `Action` | `Sale Detail`, `Edit Sale`, `Show Payments`, `Create Payment`, `Download PDF` *(NO `Cancel Sale`)* | `Add Sales`, Dropdowns: `Customer`, `Status`, `Payment Status`, `Sort` |
| **Shift History** (`/shift-history`) | `Total shifts`, `Open`, `With variance` | Cashier's register shift log & variance summary | View shift detail | `View Active Shift`, `Open the POS`, Status filter (`Open \| Closed \| Closed with variance`) |
| **Invoices** (`/invoice`) | `Invoiced ($2,394.81 — Court St)`, `Collected ($2,294.74 / 96%)`, `Outstanding ($100.07)` · Tabs: `All`, `Paid`, `Partly paid`, `Unpaid` | `Invoice`, `Customer`, `Channel`, `Amount`, `Paid`, `Due`, `Status` | `Open the invoice`, `Download PDF` *(NO `Cancel the invoice`)* | `Export`, Search/Channel/Date filters |
| **Quotations** (`/quotations`) | `Open quotes ($2,130.78)`, `Drafts (3)`, `Awaiting reply (6)`, `Converted (2)`, `Cancelled (2)` · Tabs: `All`, `Draft`, `Sent`, `Converted`, `Cancelled` | `Quotation`, `Customer`, `Items`, `Total`, `Status` | `Resend by email`, `Convert to invoice`, `Edit`, `Cancel` *(NO `Delete`)* | `New Quotation`, `Export` |
| **Sales Returns** (`/sales-returns`) | `Returned value ($122.34)`, `Refunded ($101.69 / 83%)`, `Part refunded (0)`, `Awaiting refund (2 / $20.65)` · Tabs: `All`, `Refunded`, `Part`, `Awaiting` | `Return`, `Customer`, `Returned`, `Value`, `Refunded`, `Still to refund`, `Refund` | `View original sale`, `Record the refund or edit` *(NO `Delete`)* | `Record Return`, `Export` |
| **Customer Payments** (`/customer-payments`) | Payment collection log | `Date`, `Customer`, `Sale`, `Method`, `Reference`, `Amount`, `Sale status` | `View sale` | `Record Payment`, `Statements` link, Customer/Method/Date filters |
| **Customer Statements** (`/customer-statements`) | `Customers with a balance (4)`, `Open invoices (4)`, `Total outstanding ($159.34)` | `Customer`, `Open invoices`, `Outstanding`, `Last sale` | `Statement` | `Customer Payments` link, Search & `SHOW` filter |

### 5.3 Promotions Domain (`sales` Module — Create & Edit Only, No Delete/Import)
| Page & Route | KPIs & Tabs | Exact Table Columns | Cashier Row Actions | Toolbar Buttons |
| :--- | :--- | :--- | :--- | :--- |
| **Discount Plans** (`/discount-plans`) | `Active plans (6/7)`, `Without a discount (1)` | `Plan`, `Members`, `What members get`, `Status` | `add one`, `Edit` *(NO `Delete`)* | `Add Plan`, `Manage discounts`, `Export` |
| **Discounts** (`/discounts`) | `Running now (7)`, `Upcoming (0)`, `Ended or off (7)` · Tabs: `All`, `Automatic`, `Plan members` | `Discount`, `Applies to`, `Given`, `Runs`, `Status` | `Edit` *(NO `Delete`)* | `Add Discount`, `Export` |
| **Coupons** (`/coupons`) | `Active codes (3)`, `Used up (0)`, `Expired or off (8)` · Tabs: `All`, `Percentage`, `Fixed amount` | `Coupon`, `Code`, `Redeemed`, `Valid until`, `Status` | `Edit` *(NO `Delete`)* | `Add Coupon`, `Export` |
| **Gift Cards** (`/gift-cards`) | `Outstanding balance ($746.55)`, `Expiring in 30d (0)`, `Redeemed/expired (5)` · Tabs: `All`, `Customer cards`, `Anyone` | `Gift card` *(masked `••••E5F6` for Cashier!)*, `Customer`, `Balance`, `Expires`, `Status` | `View`, `Edit` *(NO `Delete`)* | `Export` *(Note: `Add Gift Card` omitted for Cashier)* |

> [!TIP]
> Notice an extra security detail observed live: on **`/gift-cards`**, full gift card codes (`GC-2026-D4E5F6`) are **masked to the last 4 characters (`••••E5F6`)** for Cashier, whereas Admin sees the full code!

### 5.4 Inventory & Label Lookup Pages (Strictly Read-Only for Cashier)
Cashier can inspect stock availability, batch expiries, and print replacement shelf barcodes/QR codes, **without** `Add`, `Edit`, `Delete`, or `Import` buttons:
- **Products (`/products`):** Browse 102 products (`Table | Grid`), filter by Category/Brand/Stock/Status, check `Low stock (8)` & `Out of stock (5)`. *(Note: `Stock value at cost` KPI and `Add Product`/`Import`/`Export` are hidden from Cashier!)*
- **Low Stock (`/low-stock`) & Expired Products (`/expired-products`):** View columns (`Product`, `Location`, `Stock level`, `Status`, `Reorder qty` and `Product`, `Manufactured`, `Expiry`, `On hand`, `Sale status`) — row edit/order/delete buttons hidden.
- **Catalogue (`/categories`, `/subcategories`, `/brands`, `/units`, `/variant-attributes`, `/warranties`):** Read-only lookup of all 6 tables (`Table | Grid`, search/sort).
- **Stock & Batches (`/stock`, `/batches`, `/stock-takes`, `/stock-adjustments`, `/stock-transfers`, `/warehouse-stock`, `/in-transit`, `/stock-history`):** Read-only lookup of on-hand quantities, batch expiry dates *(notice **`Purchase cost` column is hidden** from Cashier on `/batches`!)*, transfer status, and product movement ledger.
- **Barcode & QR Printing (`/print-barcodes`, `/print-qr-codes`):** Full access to Label Studio to search products, choose label sheet/roll size, preview, and click **`Print labels`**.

### 5.5 People, Locations, Sales Reports & Personal Settings
- **Customers (`/customers`), Suppliers (`/suppliers`), Stores (`/stores`), Warehouses (`/warehouses`):** Read-only `Grid | Table` directories (search, filter, sort; `Add`/`Import`/`Export`/`Edit`/`Delete` hidden).
- **Permitted Reports (2 Sales-Gated Reports):**
  - **Sales Returns Report (`/reports/sales-returns`):** `Most returned products`, `Refund progress` (`Refunded`, `Part refunded`, `Not refunded`), `Pending` pill, Customer/Date filters, `Export`.
  - **Receivables Aging (`/reports/receivables-aging`):** `Outstanding by age` chart, `Largest balances`, Age buckets (`0–30d`, `31–60d`, `61–90d`, `Over 90d`), Tabs (`By customer | Open sales`), Columns: `Customer`, `Open sales`, `0–30 days`, `31–60 days`, `61–90 days`, `Over 90 days`, `Outstanding`, `Oldest` (store-scoped to Court Street: `$100.07`).
- **Notifications & Personal Preferences:**
  - **`/activities`:** Actionable store alerts queue (`New online orders`, `Pending payments`, `Low stock`, `Out of stock`, `Expired batches`).
  - **`/profile`:** Update photo, name, phone, address.
  - **`/settings/security`:** Change password, inspect active device sessions (`Signed in`, `Device`, `Last active`, `Status`), `Sign out all other devices`.
  - **`/settings/device`:** Verify/select this till's store (`Brightway Market - Court Street`), language, theme, and `Clear cached data`.
  - **`/settings/notifications`:** Toggle personal bell alerts.

---

## 6. Cashier Data Flow & End-to-End Front-Counter Workflows

### 6.1 POS Checkout & Shift Data Flow

```mermaid
flowchart TD
    LOGIN["Sign In (cashier@yopmail.com)"] --> SDASH["Sales Dashboard (/dashboard/sales)"]
    SDASH -->|"Click POS"| POS["POS v2 Terminal (/pos)"]
    POS --> SHIFT_CHK{"Shift Open? (/api/register-sessions/current)"}
    SHIFT_CHK -->|"No"| OPEN_SH["Open Shift Dialog: Select Terminal (CS-01/CS-02) + Opening Cash"]
    SHIFT_CHK -->|"Yes"| SCAN["Scan Barcode (F8) / Search (/) / Tap Product Card"]
    OPEN_SH --> SCAN

    SCAN --> CART["Active Cart (.pos-v2-line.is-flash 0.6s)"]
    CART --> CUST["Attach Customer (F2) or Walk-in"]
    CART --> MODS["Modifiers: Auto-Promotions + Coupon / Discount (F3) / Gift Card / Tax / Shipping"]
    MODS --> ACTION{"Next Action"}

    ACTION -->|"Park Customer"| HOLD["Hold Sale (F4) -> /api/held-sales (Stock NOT reserved)"]
    HOLD -.->|"Later Resume"| CART
    ACTION -->|"Checkout (F9)"| SYNC["Live Server Check: Prices, Promos & Stock"]
    SYNC --> PAY{"Payment Method"}

    PAY -->|"Cash"| CASH["Quick Tender (Exact/$10/$50/$100/$500) -> Calc Change"]
    PAY -->|"Card"| CARD["Card Terminal / Stripe / Razorpay + Approval Ref"]
    PAY -->|"Split"| SPLIT["Multi-Leg Cash + Card + Fill Remaining"]

    CASH & CARD & SPLIT --> COMPLETE["Complete Sale -> POST /api/orders"]
    COMPLETE --> EFFECTS["1. Deduct Court Street Stock\n2. Credit Active Register Shift\n3. Update /pos-orders & /invoice\n4. Auto-Print Thermal/A4 Receipt"]
    EFFECTS --> EOD["End of Shift: More -> Cash In/Out -> Close Shift -> Variance Check -> /shift-history"]
```

### 6.2 Step-by-Step Cashier Operational Flows

#### Flow A: Opening the Register Shift
1. Sign in as `cashier@yopmail.com` → land on **`/dashboard/sales`** → click **`POS`** in the top header.
2. Click **`No shift · Open shift`** in the POS topbar (or `More → Cash In / Out`).
3. Confirm Store (`Brightway Market - Court Street`), select Terminal (`Court Street Register 1 · CS-01` or `CS-02`), enter `Opening cash` float, and click **`Open shift`**.

#### Flow B: Standard & Promotional Customer Checkout
1. Scan item barcodes directly with a USB scanner (or press **`F8`** / **`/`** / tap product tiles). Each added item flashes via `pos-v2-flash` (`0.6s`) and updates live subtotal.
2. Adjust line quantities with `−` / `+` / numeric input; press **`F2`** to attach a registered customer (unlocking member Discount Plan perks or account credit) or keep `Walk-in customer`.
3. Optionally apply **`Coupon`**, **`Discount (F3)`** *(requires manager override if above Admin threshold)*, **`Gift card`**, **`Order tax`**, or **`Shipping`**. Automatic store promotions (such as `Fresh Dairy Mondays 5%`) calculate automatically.
4. Press **`F9` (`Checkout`)** → verify server-validated total → choose **`Cash`** (tap `Exact` or quick denomination), **`Card`** (enter approval ref), or **`Split`** (multi-tender with `Fill remaining`) → click **`Complete sale`** → print receipt.

#### Flow C: Holding & Resuming a Sale (Queue Busting)
1. If a customer steps away mid-checkout, press **`F4` (`Hold`)**, type an optional note (e.g., *"Customer went to fetch their wallet"*), and click **`Hold sale`**. *(Cart clears immediately; stock is not reserved.)*
2. Serve the next customer; then open **`Held sales`** from the topbar or footer and click resume to restore the parked cart.

#### Flow D: Customer Returns, Partial Payment Collection & Closing Shift
1. **Return / Refund:** Either use **`More → Refund / Return`** inside POS or open **`/sales-returns`** → click **`Record Return`** → select original sale & returned items → click **`Record the refund or edit`** to log refund payout.
2. **Collect Balance Due:** Open **`/customer-payments`** (or **`/reports/receivables-aging`**) → click **`Record Payment`** against an open invoice → balance updates automatically on **`/invoice`** and **`/customer-statements`**.
3. **Mid-Shift Safety & Shift Close:** Use **`More → Lock till`** when stepping away, **`More → Cash In / Out`** for drawer drops/payouts, **`More → Today's register`** to review collected cash vs card, and **`More → Close Shift`** at shift end to enter counted cash and finalize the session into **`/shift-history`**.
