# Game Zone — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Game Zone |
| **Full Marketplace Title** | Game Zone – Dash SaaS Add-On |
| **SEO Positioning Headline** | Game Zone Management Software for Arcade Operations |
| **Slug / Product ID** | `game-zone-dash-saas-add-on` (WP ID: `21330`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #262 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 7 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 25 March 2025 |
| **Last Updated** | 19 March 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/game-zone-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/game-zone-add-on-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=GameZone |
| **Captured Media Assets** | 9 Product Images · 10 Documentation Screenshots |
| **Documentation Depth** | 14 Sections · 2477 Words |

---

## 2. Core Add-On Function

Centralizes physical arcade, VR arena, esports lounge, and indoor gaming center operations across zone capacity configuration, game libraries, player profiles, game rentals, recurring monthly/yearly memberships, automated membership payment clearing, and zone-linked food and beverage ordering. It unifies admission, equipment rental, membership perks, and cafe revenue in one back-office ERP.

### Primary Roles & Actors
- **Game Zone Facility Manager**
- **Floor Attendant / Rental Cashier**
- **Membership & Billing Clerk**
- **Snack Bar / Cafe Order Operator**
- **Registered Game Player / Member**

### Key Functional Capabilities
- System Setup for Game Zones (zone name, description, Active/Inactive status, Capacity Person limit) and reusable Game Benefits attached to membership tiers
- Game Library (Manage Games) organizing titles by Genre, Price, Status, Max Players, and assigned Zone for seamless linkage into rentals and memberships
- Player Profile Registry (Game Players) capturing contact details and Age, linking every player across game rentals, memberships, and cafe orders
- End-to-end Game Rentals tracking renter details, Rental Date, Rent Price, Bank Account, Game, Zone, return Status, Payment Status, and direct rental invoice generation
- Flexible Membership Plans (Monthly/Yearly pricing, bundled Benefits, accessible Games, Zone) driving Manage Memberships with auto-populated prices, auto-computed End Dates, and Active/Suspended/Expired/Cancelled states
- Audit-locked Membership Payments (Pending -> Mark as Cleared / Cancel; locked to View-only once finalized) plus Zone-assigned Manage Foods and multi-item Manage Food Orders with auto-calculated line totals and extra charges

### Cross-Module Ecosystem Touchpoints
`Account` · `Invoice` · `System Setup` · `Workflow`

---

## 3. High-Level Add-On Flow

Facility admins configure physical Game Zones (with person capacities) and Game Benefits in System Setup, populate Manage Games and Manage Foods mapped to each zone, and register Game Players. Counter staff issue ad-hoc Game Rentals (generating rental invoices and tracking return/payment states) or enroll recurring players into Membership Plans under Manage Memberships—where pricing and End Dates auto-calculate and spawn entries in Manage Payments. Cashiers verify payments via Mark as Cleared (locking them from further edits). Simultaneously, cafe attendants process multi-item Manage Food Orders tied to players, zones, bank accounts, and extra charges with automatic line-item totals.

```mermaid
flowchart TD
  A["System Setup: Game Zones (Capacity) & Game Benefits"] --> B["Configure Games, Food Menu & Membership Plans by Zone"]
  B --> C["Register Game Player Profiles"]
  C --> D{"Player Activity"}
  D -->|"Ad-Hoc Play"| E["Create Game Rental to Track Return & Rental Invoice"]
  D -->|"Subscription"| F["Enroll Membership to Auto-Calc Price & End Date"]
  D -->|"Cafe Order"| G["Create Multi-Item Food Order Linked to Player & Zone"]
  F --> H["Verify Membership Payment (Pending to Cleared/Locked)"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Zone & Benefit Provisioning | Admin creates an Active Game Zone with Capacity Person and saves Game Benefits | Stores facility capacity boundaries and perk catalog for downstream bindings | Active zones appear in Manage Games, Game Rentals, Membership Plans, Foods, and Food Orders dropdowns |
| Membership Enrollment Automation | Clerk selects a Membership Plan, Membership Type (Monthly/Yearly), and Start Date in Manage Memberships | Auto-populates plan Price, computes End Date from Start Date + cycle duration, and creates a linked Pending record in Manage Payments | Membership activates with calculated expiry while billing queues automatically for cashier clearance |
| Payment Finalization Lock | Cashier clicks Mark as Cleared or Cancel on a Pending row in Manage Payments | Transitions payment status and disables edit/delete permissions to protect membership accounting integrity | Cleared or Cancelled payment restricts Actions column to View-only and updates player membership payment status |
| Multi-Item Cafe Ordering | Operator selects Food Items, Qty, Price, and optional Extra Charge in Manage Food Orders | Computes per-line totals dynamically as rows are added via + Add Item and binds order to Zone and Bank Account | Consolidated food order posts against Player and Zone for fulfillment and bank reconciliation |
| Game Rental & Invoicing | Attendant creates a Game Rental assigning Game, Zone, Player, Bank Account, and Rental Date | Tracks rental custody, return status, and payment status while linking to core Invoice generation | Rental displays in filterable queue by Game, Player, Status, and Payment Status with downloadable invoice |


---

## 5. Changelog & Version History

- **Published:** 25 March 2025 | **Last Updated:** 19 March 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.2` | March 19th 2026 | Updated | Add-on : Game Zone Center Updated |
| `v6.2` | April 16th 2025 | Added | Add-on : Game Zone Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Real-Time Zone Capacity Enforcement & Live Booth Countdown Timers**
   Actively enforce Game Zone `Capacity Person` and Game `Max Players` limits during active Game Rentals, and add live per-station countdown timers (PC/VR/console bays) with automatic overtime fee calculation.

2. **[Architecture & API] Dynamic Workspace Currency Localization & Prepaid RFID Game-Card Wallet**
   Remove hardcoded Euro currency assumptions in favor of WorkDo workspace multi-currency settings, and add RFID/NFC tap-card prepaid credit wallets usable seamlessly across Game Rentals and Food Orders.

3. **[UX & UI] Live Arcade Floor Operations Dashboard & Kitchen Display Queue**
   Introduce a central Game Zone Dashboard visualizing real-time zone occupancy meters, expiring memberships, daily rental vs. cafe revenue split, and a live Kitchen Display queue for pending Manage Food Orders.

4. **[Security & Compliance] Minor Age-Gate Verification & Parental Liability Waiver Capture**
   Leverage the Player `Age` field to enforce PEGI/ESRB mature-game genre restrictions and automatically require signed guardian liability waivers for VR/physical-arena zones when a player is under 18.

5. **[Master HRMS Integration] Floor Marshal, Technician & Cafe Staff Shift Scheduling and Cash-Drawer Reconciliation**
   Bind cashiers, VR floor marshals, and cafe operators to Master HRMS Employee profiles so weekend peak shifts, shift-end register cash-count variance, and tournament overtime sync directly into HR & Payroll.
