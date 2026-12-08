# Boutique & Designer Studio — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Boutique & Designer Studio |
| **Full Marketplace Title** | Boutique & Designer Studio – Dash SaaS Add-On |
| **SEO Positioning Headline** | Boutique Store Management Software for Fashion Retail |
| **Slug / Product ID** | `boutique-and-designer-studio-dash-saas-add-on` (WP ID: `22096`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #257 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 8 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 29 April 2025 |
| **Last Updated** | 02 July 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/boutique-and-designer-studio-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/boutique-and-design-add-on-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=BoutiqueAndDesignerStudio |
| **Captured Media Assets** | 13 Product Images · 45 Documentation Screenshots |
| **Documentation Depth** | 28 Sections · 4947 Words |

---

## 2. Core Add-On Function

Powers fashion boutiques and designer couture studios with a hybrid e-commerce and rental ERP covering outfit catalog curation (Sale and Rent pricing models), online bookings and add-on services, outfit-specific client inquiries, payment clearing, post-rental wash/dry-clean maintenance, and customer damage penalty tracking. It unifies storefront branding, fashion blogging, and garment lifecycle control in one platform.

### Primary Roles & Actors
- **Boutique Owner / Fashion Designer**
- **Store Manager / Styling Consultant**
- **Client / Rental or Retail Shopper**
- **Garment Care & Dry-Clean Coordinator**
- **Accounts & Penalty Cashier**

### Key Functional Capabilities
- Boutique Dashboard with Share Portal QR card, four KPI metrics (Total Bookings, Total Inquiries, Total Outfits, Total Services), and Weekly/Monthly toggleable Booking Overview & revenue chart
- 12-section System Setup CMS (Brand/Welcome Card, Banner, FAQ, Social/Quick Links, About with dual story images/Values/Team, Contact with Studio Hours/Map, Testimonials, Custom Pages) plus fashion taxonomies for Outfit Categories (with images), Sizes, and Cleaning Types
- Dual-mode Manage Outfits inventory storing Design No, Gender, Color, Sizes, Cleaning Types, Worked Type (e.g., Hand Embroidered), Fabric Type (e.g., Silk/Chiffon), Condition, and dynamic Pricing Type switching between Sale (Price + Discount %) and Rent fields
- Adaptive Collection Booking flow rendering single Booking Date for Sale items versus Rental Date Ranges for Rent items, optional paid add-on Services, auto-calculated Order Summary, and Stripe/PayPal checkout
- Contextual Manage Inquiries workflow launched from outfit detail pages (with Inquiring About visual preview) supporting inline status progression directly from the table badge
- Post-rental garment governance via Outfit Wash & Dry Clean (one record per eligible rental booking with cleaning type, cost, next due date) and Damage & Penalty (booking-linked damage type, penalty fee, bank account)

### Cross-Module Ecosystem Touchpoints
`Account` · `Inventory` · `System Setup` · `Workflow` · `Stripe` · `PayPal`

---

## 3. High-Level Add-On Flow

Boutique admins configure storefront branding, studio hours, Outfit Categories, Sizes, and Cleaning Types in System Setup, add optional alteration/styling add-ons in Manage Services, and catalog garments in Manage Outfits as either Sale or Rent with fabric, embroidery/worked type, sizes, and condition. Shoppers browse collections via QR code or category filters, either submitting an outfit-specific question (captured in Manage Inquiries with inline status tracking) or completing an online booking (Sale date or Rent date range + optional services + Stripe/PayPal). Pending transactions are cleared in Manage Payments (locking cleared rows to View-only). After rented outfits return, staff schedule dry cleaning under Outfit Wash & Dry Clean and log any garment damage fees under Damage & Penalty tied directly to the confirmed booking and bank account.

```mermaid
flowchart TD
  A["System Setup: CMS, Categories, Sizes & Cleaning Types"] --> B["Catalog Outfits (Sale vs. Rent, Fabric, Worked Type, Sizes)"]
  B --> C["Configure Optional Styling/Alteration Services"]
  C --> D{"Client Action on Storefront"}
  D -->|"Question"| E["Submit Outfit Inquiry to Inline Status Follow-Up"]
  D -->|"Purchase / Rent"| F["Book Outfit (Sale Date or Rent Range) + Stripe/PayPal"]
  F --> G["Approve Pending Payment to Locks Cleared Record"]
  G --> H["Post-Rental: Log Wash/Dry Clean & Any Damage Penalty"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Dynamic Outfit Pricing Configuration | Admin toggles Pricing Type radio button between Sale and Rent in Manage Outfits | Dynamically switches form schema validation between Sale Price/Discount (%) and Rental pricing attributes | Form reveals mode-specific pricing inputs and configures storefront Collection Detail booking widget accordingly |
| Adaptive Storefront Checkout | Shopper clicks Book on a Sale outfit versus a Rent outfit and adds optional Services | Renders single Booking Date for Sale or start/end Rental Dates for Rent and computes total Order Summary | Captures booking record and Stripe/PayPal payment reference, updating Boutique Dashboard Total Bookings and Booking Overview chart |
| Payment Clearing Lock | Admin clicks Approve on a Pending entry in Manage Payments | Transitions payment status from Pending to Cleared and disables mutating actions | Approve and Delete buttons disappear for the Cleared record, leaving View-only audit access |
| Outfit Inquiry Triage | Visitor clicks Inquiry Now on an outfit page; Staff clicks the Status badge in Manage Inquiries | Binds inquiry to outfit ID and updates inline stage transition (Pending -> Reviewed/etc.) | Inquiry row reflects updated status badge immediately without requiring a full edit modal |
| Post-Rental Care & Damage Accounting | Coordinator logs a Wash & Dry Clean record or Damage & Penalty fee selecting a confirmed rental booking | Enforces one-cleaning-record-per-rental-booking dropdown filter and links penalty fee to target Bank Account | Cleaning cost/Next Due Date and Damage Penalty fee record against the booking ID for garment readiness and recovery tracking |


---

## 5. Changelog & Version History

- **Published:** 29 April 2025 | **Last Updated:** 02 July 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.4` | April 21st 2026 | Updated | Add-on : Boutique & Designer Studio Updated |
| `v6.3` | May 14th 2025 | Added | Add-on : Boutique & Designer Studio Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Rental Availability Calendar with Dry-Clean Turnaround Buffer Days**
   Implement date-range inventory locking per Outfit Design No and Size that automatically blocks checkout dates overlapping an active Rent booking plus configurable post-return Wash & Dry Clean turnaround buffer days.

2. **[UX & UI] Bespoke Client Measurement Profiles, Fitting Milestones & Multi-Outfit Cart**
   Add client body-measurement sheets, bridal/custom fitting appointment checklists, and a multi-outfit shopping cart so customers can rent or purchase matching family/event ensembles in one transaction.

3. **[Architecture & API] Refundable Security Deposit Hold & Automated Damage Penalty Deduction**
   Support Stripe/PayPal pre-authorized refundable security deposits on Rent bookings so any logged Damage & Penalty fee can be automatically captured from the deposit with the remainder refunded and posted to Core Account.

4. **[Security & Compliance] Signed Rental Terms, Garment Condition Photo Check-Out/Check-In Proof**
   Attach timestamped pre-dispatch and post-return garment condition photographs alongside e-signed rental damage waiver terms to eliminate disputes over Damage & Penalty charges.

5. **[Master HRMS Integration] Tailor, Designer & Alteration Staff Job Assignment & Piece-Rate Payroll**
   Connect boutique designers, embroiders, tailors, and styling consultants to Master HRMS Employee profiles so alteration Services and custom orders track craftsman labor hours, delivery SLAs, and piece-rate commission payouts.
