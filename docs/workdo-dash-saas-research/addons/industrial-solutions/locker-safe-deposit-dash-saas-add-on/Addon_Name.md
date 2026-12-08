# Locker & Safe Deposit — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Locker & Safe Deposit |
| **Full Marketplace Title** | Locker & Safe Deposit – Dash SaaS Add-On |
| **SEO Positioning Headline** | Safe Deposit Locker Management System for Vault Access |
| **Slug / Product ID** | `locker-safe-deposit-dash-saas-add-on` (WP ID: `21436`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #255 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 8 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 01 April 2025 |
| **Last Updated** | 02 July 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/locker-safe-deposit-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/locker-safe-deposit-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=LockerAndSafeDeposit |
| **Captured Media Assets** | 12 Product Images · 10 Documentation Screenshots |
| **Documentation Depth** | 14 Sections · 2463 Words |

---

## 2. Core Add-On Function

Manages physical vault, bank, club, or storage facility safe-deposit locker operations covering serialized locker inventory, KYC customer enrollment, monthly/yearly memberships and short-term bookings, automated payment generation, physical key custody tracking, lease renewals, and technician repair logs. It centralizes occupancy, revenue, expiry risk, and asset security in one dashboard.

### Primary Roles & Actors
- **Vault / Facility Administrator**
- **Locker Customer / Lessee (Client User)**
- **Key & Vault Access Custodian**
- **Maintenance Technician**
- **Accounts & Renewals Officer**

### Key Functional Capabilities
- Locker Dashboard highlighting five KPI cards (Total Lockers, Total Memberships, Total Customers, Total Revenue, Expiring Soon count), Membership & Booking Trends chart, and Recent Payments feed
- Auto-numbered Locker Inventory (#LOC00031) configured by System Setup Locker Type, Size (Small/Medium/Large/XL), Max Capacity, Monthly Price, Yearly Price, and Availability Status
- Client-role Customer registry linking Core Users with full mailing address and optional ID Proof document storage
- Date-aware Membership and Booking allocation generating auto-IDs (#Membership/#Booking) that unlock only available lockers for the chosen Start Date and auto-calculate Monthly or Yearly fees
- Zero-manual-entry Manage Payments ledger automatically spawned from every Membership and Booking with Mark as Cleared and Cancel Payment workflow actions
- Granular Locker Keys Access tracking (cascading Locker -> Customer lookup, Key Type, Issue/Return Dates, Active/Lost/Returned/Damaged status), Renewals management, and Locker Maintenance repair tracking

### Cross-Module Ecosystem Touchpoints
`Account` · `System Setup`

---

## 3. High-Level Add-On Flow

Administrators define Locker Types in System Setup, register physical vault units in Manage Lockers (auto-generating #LOC numbers with size, capacity, and monthly/yearly rates), and onboard Client-role users with addresses and ID proofs in Manage Customers. Staff create either ongoing Memberships or fixed Bookings by selecting a Start Date—which filters available lockers—assigning a customer and Monthly/Yearly billing cycle. The system automatically spawns Pending entries in Manage Payments for verification (Mark as Cleared or Cancel). Vault custodians issue physical keys under Locker Keys Access (tracking Active, Returned, Lost, or Damaged keys), process expiring leases in Manage Renewals (auto-populating locker and customer), and log lock/hardware repairs in Manage Maintenance.

```mermaid
flowchart TD
  A["System Setup: Locker Types & Auto-Numbered Lockers"] --> B["Enroll Client-Role Customers with ID Proof"]
  B --> C["Create Membership or Booking (Date-Filtered Available Locker)"]
  C --> D["System Auto-Generates Pending Payment Entry"]
  D --> E["Finance Marks Payment Cleared or Cancelled"]
  E --> F["Issue Physical Keys & Track Active/Lost/Damaged Status"]
  F --> G["Process Lease Renewals Before Expiry Alert"]
  A --> H["Log & Complete Locker Maintenance Repairs"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Locker Provisioning | Admin opens Create Locker, selects Locker Type and Size, enters Monthly/Yearly prices, and saves | Auto-generates sequential Locker Number (#LOC00031) and registers unit availability and tariff schedule | Locker displays in Manage Lockers table and increments Total Lockers on the Locker Dashboard |
| Date-Gated Allocation & Auto-Billing | Staff selects Start Date, available Locker, Customer, and Monthly/Yearly radio option in Memberships or Bookings | Filters out occupied units for the date, computes rental fee and End Date, generates auto-ID, and automatically creates a linked Pending payment | New Membership/Booking appears in list view and a corresponding Pending payment row immediately spawns in Manage Payments |
| Payment Clearing | Accounts officer clicks Mark as Cleared or Cancel Payment on a Pending entry in Manage Payments | Updates payment settlement state and synchronizes revenue totals and linked rental status | Recent Payments widget and Total Revenue KPI update on the dashboard; cancelled payments release/flag the booking |
| Key Custody Cascading Lookup | Custodian selects a Locker in Manage Locker Keys Access and sets Key Status (Active/Lost/Returned/Damaged) | Dynamically resolves and unlocks the Customer dropdown bound to that specific locker and records issue/return timestamps | Key custody record logs holder accountability and flags Lost/Damaged states for operational follow-up |
| Renewal Auto-Population & Maintenance | Admin selects Renewal Type and Membership/Booking ID in Manage Renewals, or logs a repair in Manage Maintenance | Auto-populates associated Locker and Customer fields for renewal or tracks repair progression (Pending -> In Progress -> Completed) | Expiring Soon counts and locker operational readiness stay synchronized across renewals and technician repairs |


---

## 5. Changelog & Version History

- **Published:** 01 April 2025 | **Last Updated:** 02 July 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.1` | March 3rd 2026 | Updated | Add-on : Locker & Safe Deposit Updated |
| `v6.2` | April 16th 2025 | Added | Add-on : Locker & Safe Deposit Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Dual-Custody Vault Access Log, Mandatory KYC & Nominee Registry**
   Make ID Proof mandatory with KYC verification approval before locker allocation, record nominee/joint-holder legal contacts, and add a physical Vault Visit Access Log capturing customer entry/exit timestamps, biometric/OTP verification, and accompanying custodian sign-off.

2. **[Workflow & Automation] Auto-Trigger Lock Re-Key Maintenance & Penalty on Lost/Damaged Keys**
   Automatically create a high-priority Manage Maintenance lock-replacement ticket, freeze locker reassignment, and generate a re-keying penalty invoice whenever a key is marked Lost or Damaged in Locker Keys Access.

3. **[Architecture & API] Automated Expiry Notices, Auto-Renewal Billing & Core Accounting Sync**
   Schedule automated email/SMS reminders 30/15/7 days before End Date for items flagged in Expiring Soon, support online customer renewal payment links, and post Cleared Membership/Booking revenue into Core Account deferred-revenue ledgers.

4. **[UX & UI] Interactive Visual Vault Floor-Map Grid**
   Complement the tabular Manage Lockers list with a color-coded visual vault wall map (Available, Occupied, Expiring Soon, Under Maintenance, Lost Key Hold) allowing single-click allocation and inspection.

5. **[Master HRMS Integration] Bind Vault Custodians & Maintenance Technicians to HRMS Personnel**
   Replace the free-text Technician Name field in Manage Maintenance and add a Vault Custodian selector tied directly to Master HRMS Employee profiles with background-clearance verification and shift audit accountability.
