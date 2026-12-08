# Restaurant Menu — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Restaurant Menu |
| **Full Marketplace Title** | Restaurant Menu – Dash SaaS Add-On |
| **SEO Positioning Headline** | Restaurant Menu Management Software for Food Service |
| **Slug / Product ID** | `restaurant-menu-dash-saas-add-on` (WP ID: `12349`) |
| **Primary Category** | Sales (`sales`) |
| **All Categories** | Sales |
| **Catalog Popularity Rank** | #81 of 328 |
| **Price** | $49 |
| **Sales & Rating** | 61 sales · 5/5 (9 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 24 April 2024 |
| **Last Updated** | 06 October 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/restaurant-menu-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/restaurant-menu-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=RestaurantMenu |
| **Captured Media Assets** | 13 Product Images · 40 Documentation Screenshots |
| **Documentation Depth** | 41 Sections · 4114 Words |

---

## 2. Core Add-On Function

The Restaurant Menu Add-On transforms WorkDo Dash SaaS into an end-to-end hospitality storefront, contactless QR table-ordering system, online reservation manager, and restaurant CMS. It enables food-service operators to build branded websites, organize color-coded food categories and variant-priced menus, generate per-table QR codes, process live dine-in/web orders with real-time customer status updates, run targeted promotional offers, and publish culinary blog content.

### Primary Roles & Actors
- **Restaurant Owner / General Manager**
- **Kitchen & Order Fulfillment Staff**
- **Floor Host / Reservation Coordinator**
- **Dine-In & Online Restaurant Customer**
- **Hospitality Marketing Admin**

### Key Functional Capabilities
- Restaurant Menu Dashboard with one-click Copy Link storefront sharing, 4 live KPI cards (Total Tables, Total Orders, Total Customers, Menu Items), customizable Welcome Card, and a 7-day Order Chart
- Full 12-section System Setup CMS governing Restaurant Categories (colors/images), Brand Settings (logos/favicon/welcome card), multi-image rotating Banners, Reservation operating hours/holidays/occasions, Gallery, About Us, Testimonials, Social Links, Contact Us with Google Map iframe, Page Titles, Item Attributes, and footer Visit Us email captures
- Menu Item & Variant Builder supporting SKU inventory tracking, Tax rates, Sale/Purchase prices, Units, Stock Quantities, images, and multi-size/topping Variant pricing
- Physical Dining Table directory with seating capacities, Active/Inactive availability, and auto-generated contactless QR Codes per table
- Automated web/QR Table Orders fulfillment queue (Order ID, Customer, Total, Status) where backend status dropdown updates push real-time order progress to customers on the frontend
- Integrated Customer database (with dietary/delivery instructions), time-bound percentage Offers tied to specific menu items, structured culinary Blog articles (with pairings and trivia), Reservations intake, and Contact Us inquiry inbox

### Cross-Module Ecosystem Touchpoints
`Sales` · `Inventory` · `System Setup`

---

## 3. High-Level Add-On Flow

Restaurant admins first configure their storefront identity under System Setup across 12 panels—creating color-coded Categories, uploading Logos/Banners/Galleries/Testimonials, defining Reservation operating hours, holiday toggles, and special occasions, and setting Item Attributes. Next, they populate Manage Items with SKUs, taxes, prices, quantities, images, and variants; register physical Dining Tables to download/print unique table QR codes; and optionally configure time-bound percentage Offers and Blog articles. On the live storefront (shared via the Dashboard Copy Link or scanned at tables via QR code), customers browse menus, customize item variants/toppings, place orders with online checkout, submit table reservations (with date, time, party size, occasion, and dietary notes), or send Contact Us / footer Visit Us inquiries. Incoming orders, reservations, and inquiries flow automatically into read-only-creation backend queues where kitchen/floor staff view details and advance Table Order statuses, broadcasting real-time status updates back to customers while the Dashboard tracks 7-day order volume.

```mermaid
flowchart TD
  A["Configure 12-Section Restaurant CMS, Hours and Categories"] --> B["Build Menu Items, Variants, Offers and Culinary Blog"]
  B --> C["Register Dining Tables and Print Table QR Codes"]
  C --> D["Customers Scan Table QR or Visit Branded Storefront"]
  D --> E{"Customer Action"}
  E -->|"Order Food"| F["Auto-Create Table Order and Sync Live Status Updates"]
  E -->|"Book Table"| G["Auto-Log Reservation with Party Size and Occasion"]
  F --> H["Monitor 7-Day Order Chart and Customer Profiles"]
  G --> H
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Brand & Operating Hours Configuration | Admin updates Brand Settings, Welcome Card, or toggles open/closed weekday switches in Reservation Settings | Persists CMS assets and marks toggled-off weekdays as holidays for frontend reservation slot validation | Updates the Dashboard Welcome Card and live storefront header/footer/reservation availability immediately |
| Table QR Code Generation | Admin creates a Dining Table (Name, Size, Active status) and clicks QR Code action | Generates a table-bound storefront ordering URL and encodes it as a downloadable QR code | Outputs a printable QR code that automatically tags scanned dine-in orders to that physical table |
| Live Order Fulfillment & Frontend Sync | Customer submits an order on the website/QR menu, and staff updates its Status dropdown on Table Orders View | Auto-creates an order record with applied active Offer discounts and taxes, then persists staff status transitions | Reflects the updated fulfillment stage on the customer's live frontend tracker and updates the 7-day Dashboard Order Chart |
| Automated Reservation & Contact Intake | Guest submits the frontend reservation form, Contact Us form, or footer Visit Us email field | Validates open operating hours and creates inbound records in Reservations, Contact Us, or Visit Us queues (which intentionally omit backend Create buttons) | Dispatches confirmation email and lists the booking/inquiry for staff review and deletion management |
| Promotional Offer Discounting | Admin activates an Offer with Discount %, Start/End Dates, and selected menu Items | Checks active date bounds when customers browse or add mapped items to cart | Automatically calculates discounted item pricing at checkout during the active promotion window |


---

## 5. Changelog & Version History

- **Published:** 24 April 2024 | **Last Updated:** 06 October 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.4` | October 6th 2026 | Updated | Improved responsive UI & RTL in Restaurant Menu Add-on : Restaurant Menu Updated |
| `v8.1` | August 26th 2026 | Updated | UI Improvements in Restaurant Menu Add-on : Restaurant Menu Updated |
| `v6.4` | June 11th 2025 | Updated | Add-on : Restaurant Menu Updated |
| `v6.3` | May 14th 2025 | Updated | Add-on : Restaurant Menu Updated |
| `v4.0` | April 26th 2024 | Added | Add-on : Restaurant Menu Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Kitchen Display System (KDS), Thermal KOT Printing, and Reservation Confirmation States**
   Add a dedicated real-time Kitchen Display System (KDS) board with sound alerts and thermal Kitchen Order Ticket (KOT) printing, and upgrade Reservations beyond Delete-only management with Confirm, Seat, Complete, Waitlist, and Table-Assignment workflows.

2. **[Architecture & API] Real-Time WebSocket Order Push, Table Capacity Collision Checks, and POS/Accounting Sync**
   Stream incoming QR orders via WebSockets instead of page refreshes, enforce real-time table seating capacity checks to prevent reservation overbooking, and automatically post settled Table Orders into WorkDo POS/Accounting and Double Entry.

3. **[UX & UI] Per-Day Split Operating Hours, Modifier Groups, and Allergen Badges**
   Lift the limitation that applies identical opening/closing hours across all open days (supporting lunch/dinner split shifts and weekend hours), and add structured required/optional modifier groups (e.g., cooking temp, extra toppings) plus allergen icons.

4. **[Security & Compliance] QR Table Session Anti-Tampering and Tax-Compliant Split Billing**
   Sign table QR URLs with short-lived rotating/geofenced session tokens to prevent prank orders placed outside the restaurant, and support table check-splitting with itemized hospitality VAT/service-charge receipts.

5. **[Master HRMS Integration] Front-of-House / Kitchen Shift Scheduling and Tip-Pool Payroll Distribution**
   Link peak-hour order volume analytics and reservation cover forecasts to Master HRMS Shift Rostering for chefs and servers, and route digital order tips directly into Payroll tip-pooling disbursements.
