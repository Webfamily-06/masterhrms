# Jewellery Store Management — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Jewellery Store Management |
| **Full Marketplace Title** | Jewellery Store Management – Dash SaaS Add-On |
| **SEO Positioning Headline** | Jewellery ERP Software for Retail Store Stock Control |
| **Slug / Product ID** | `jewellery-store-management-dash-saas-add-on` (WP ID: `22097`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #263 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 7 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 01 May 2025 |
| **Last Updated** | 29 May 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/jewellery-store-management-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/jewellery-store-management-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=JewelleryStoreManagement |
| **Captured Media Assets** | 8 Product Images · 39 Documentation Screenshots |
| **Documentation Depth** | 30 Sections · 4053 Words |

---

## 2. Core Add-On Function

Powers fine jewellery retailers with a luxury online showcase and store ERP unifying precious-metal SKU inventory (Gross Weight, Net Weight, Karat, Stone Details, Making Charges), high-intent buyer inquiries with budget ranges, online piece reservations and store-visit bookings, custom/repair order tracking, and content-driven brand marketing. It bridges showroom trust with structured stock and after-sales tracking.

### Primary Roles & Actors
- **Jewellery Store Owner / Merchandiser**
- **Showroom Sales Consultant**
- **Master Goldsmith / Repair Workshop Coordinator**
- **Jewellery Buyer / Online Reserver**
- **Storefront Content & Marketing Manager**

### Key Functional Capabilities
- Two-row Jewellery Dashboard with QR code storefront sharing and eight KPI cards covering Jewellery Items, Inquiries, Bookings, Repair & Custom Orders, Pending Bookings, Reviews, Subscribers, and Contact Messages
- Five-tab System Setup master taxonomies (Inquiry Type, Blog Category, Jewellery Category, Material Preferences, Stone Type) paired with an 11-tab Theme Setup CMS including toggleable Limited Time Offer promo banners and Business Hours
- Detailed Manage Jewellery Items inventory capturing SKU, Material, Category, Quantity, Regular vs. Latest Price, Making Charges, Gross Weight, Net Weight, Stone Details, Karat purity, and icon-tagged What's Included lists
- Website-captured Manage Inquiries storing Inquiry Type, Category, Material/Stone preferences, and Budget Range with inline list-view status transitions (New, Responded, In Progress, Closed)
- Auto-populating Jewellery Bookings where choosing an Item automatically loads Gross Weight, Net Weight, Stone Weight, Making Charges, and Metal details, supporting direct Pending-to-Paid updates from the booking list
- End-to-end Repair & Custom Orders tracking customer specs, category, material, delivery dates, and payment status alongside editorial Blogs, customer Reviews, Contacts, and Subscribers

### Cross-Module Ecosystem Touchpoints
`Account` · `Sales` · `Invoice` · `System Setup` · `Appointment`

---

## 3. High-Level Add-On Flow

Jewellery admins configure five core master tables under System Setup (Inquiry Types, Blog/Jewellery Categories, Material Preferences, Stone Types) and design the luxury storefront under Theme Setup (including gallery highlights, business hours, and Limited Time Offers). Merchandisers register SKU inventory in Manage Jewellery Items with weight specs, karat, stone details, and making charges. Shoppers browse collections via QR code or material/category filters, submitting detailed inquiries (with budget ranges) into Manage Inquiries or reserving items into Manage Jewellery Bookings (where item weights and making charges auto-populate). Sales staff manage inline inquiry stages, mark pending bookings Paid directly from the table, and track bespoke commissions or sizing/polishing jobs in Repair & Custom Orders through delivery.

```mermaid
flowchart TD
  A["System Setup: Categories, Materials, Stone Types & CMS"] --> B["Catalog Jewellery SKUs (Weights, Karat, Making Charges)"]
  B --> C{"Shopper Action on Storefront"}
  C -->|"Inquiry"| D["Submit Inquiry (Budget, Stone, Type) to Inline Stage Triage"]
  C -->|"Reserve / Buy"| E["Create Jewellery Booking (Auto-Fills Weights & Charges)"]
  C -->|"Bespoke / Fix"| F["Log Repair & Custom Order with Material & Delivery Date"]
  E --> G["Collect Payment & Update Booking Status to Paid"]
  F --> H["Complete Workshop Job, Deliver & Settle Payment"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Master Taxonomy Activation | Admin creates active Jewellery Categories, Material Preferences, Stone Types, and Inquiry Types | Enables active filter facets and form option lists across storefront and backend | Active categories and materials populate Collection Page filters while Inquiry Types and Stone Types populate the public Send Inquiry form |
| Jewellery SKU Weight & Pricing Setup | Merchandiser saves an item with SKU, Gross/Net Weight, Karat, Stone Details, Making Charges, and Show Latest Price toggle | Persists precious-metal attributes and promotional pricing visibility rules | Item publishes to Jewellery Collection catalog displaying net specs, inclusions, and optional discounted Latest Price |
| Booking Auto-Population & Payment Clearing | Staff selects an Item in Create Jewellery Booking and later toggles Payment Status on a pending booking row | Copies Gross Weight, Net Weight, Stone Weight, Making Charges, and Metal metadata onto the booking and transitions Payment Status to Paid | Booking records immutable metal/charge snapshot, updates Pending Bookings dashboard card, and reflects Paid directly in the list |
| Inline Inquiry Pipeline Triage | Sales consultant selects New, Responded, In Progress, or Closed from the inline Inquiry Status dropdown | Persists lead stage update without navigating away from Manage Inquiries | Status badge updates immediately and remains filterable by Inquiry Type, Category, Date, and Status |
| Limited-Time Campaign Publishing | Admin toggles Enable Section on or off in Theme Setup -> Limited Time Section and saves | Updates storefront feature flag for promotional banner rendering | Exclusive Limited Time Offer banner dynamically appears or hides on the live homepage without code deployment |


### Documented State Transitions
- Status updates to ‘Paid’, allowing you to manage pending orders directly from the list

---

## 5. Changelog & Version History

- **Published:** 01 May 2025 | **Last Updated:** 29 May 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.6` | May 29th 2026 | Updated | Add-on : Jewellery Store Management Updated |
| `v6.3` | May 14th 2025 | Added | Add-on : Jewellery Store Management Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Live Bullion/Gold Spot-Rate Pricing Engine & Purity Recalculation**
   Integrate live commodity metal rate feeds (24K/22K/18K gold, platinum, silver per gram) to automatically recompute item prices using `Net Weight x Spot Rate + Stone Value + Making Charges + GST/Tax` rather than manual static price edits.

2. **[Workflow & Automation] Bench-Jeweler Custom/Repair Workshop Milestones & Old-Gold Exchange Ledger**
   Expand Repair & Custom Orders into staged workshop milestones (Design Approval -> Wax/CAD -> Casting -> Stone Setting -> QC -> Ready for Pickup) and support customer old-gold trade-in weight/purity deduction against new bookings.

3. **[Security & Compliance] Hallmark/GIA Certificate Vault, Serialized RFID/Barcode Tags & Anti-Money Laundering KYC**
   Attach verifiable GIA/IGI/BIS hallmark certificate PDFs and unique RFID/barcode serials per jewellery piece, enforce mandatory buyer KYC ID capture on high-value cash transactions, and add vault stock-reconciliation audits.

4. **[UX & UI] Online Reservation Deposit Gateway & 360-Degree Visual Inspection**
   Add Stripe/PayPal token-deposit holds on online Jewellery Bookings (preventing duplicate reservations of 1-of-1 pieces) alongside high-resolution 360-degree spin galleries and ring-size guide modals.

5. **[Master HRMS Integration] Showroom Consultant Tiered Sales Commissions & Artisan Making-Charge Payroll**
   Link showroom sales consultants and in-house goldsmiths to Master HRMS Employees so Paid bookings trigger tiered sales commissions and completed Repair & Custom Orders calculate artisan making-charge incentives.
