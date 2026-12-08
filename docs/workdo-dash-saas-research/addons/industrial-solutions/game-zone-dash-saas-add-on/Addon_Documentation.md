# Game Zone — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/game-zone-add-on-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Game Zone – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage gaming sessions, bookings, and customer activities in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/game-zone-add-on-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=GameZone |
| **Documented Sections** | 14 |
| **Documentation Word Count** | 2477 words |
| **Embedded Workflow Screenshots** | 10 images |
| **Cross-Module References** | Account, Invoice, System Setup, Workflow |
| **Detected UI Actions** | Create, Edit, Delete, Search, View, Download |

---

## 2. End-to-End Functional Flow Explanation

Facility admins configure physical Game Zones (with person capacities) and Game Benefits in System Setup, populate Manage Games and Manage Foods mapped to each zone, and register Game Players. Counter staff issue ad-hoc Game Rentals (generating rental invoices and tracking return/payment states) or enroll recurring players into Membership Plans under Manage Memberships—where pricing and End Dates auto-calculate and spawn entries in Manage Payments. Cashiers verify payments via Mark as Cleared (locking them from further edits). Simultaneously, cafe attendants process multi-item Manage Food Orders tied to players, zones, bank accounts, and extra charges with automatic line-item totals.

### Workflow Architecture Diagram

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

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Zone & Benefit Provisioning | Admin creates an Active Game Zone with Capacity Person and saves Game Benefits | Stores facility capacity boundaries and perk catalog for downstream bindings | Active zones appear in Manage Games, Game Rentals, Membership Plans, Foods, and Food Orders dropdowns |
| Membership Enrollment Automation | Clerk selects a Membership Plan, Membership Type (Monthly/Yearly), and Start Date in Manage Memberships | Auto-populates plan Price, computes End Date from Start Date + cycle duration, and creates a linked Pending record in Manage Payments | Membership activates with calculated expiry while billing queues automatically for cashier clearance |
| Payment Finalization Lock | Cashier clicks Mark as Cleared or Cancel on a Pending row in Manage Payments | Transitions payment status and disables edit/delete permissions to protect membership accounting integrity | Cleared or Cancelled payment restricts Actions column to View-only and updates player membership payment status |
| Multi-Item Cafe Ordering | Operator selects Food Items, Qty, Price, and optional Extra Charge in Manage Food Orders | Computes per-line totals dynamically as rows are added via + Add Item and binds order to Zone and Bank Account | Consolidated food order posts against Player and Zone for fulfillment and bank reconciliation |
| Game Rental & Invoicing | Attendant creates a Game Rental assigning Game, Zone, Player, Bank Account, and Rental Date | Tracks rental custody, return status, and payment status while linking to core Invoice generation | Rental displays in filterable queue by Game, Player, Status, and Payment Status with downloadable invoice |


### Documented Data Table Schemas
- **Columns:** Zone Name, Description, Status, and Capacity Person
- **Columns:** easy reference
- **Columns:** Game Name, Genre, Price, Status, and Zone Name
- **Columns:** First Name, Last Name, Email, Mobile Number, and Age
- **Columns:** Name, Game Name, Player Name, Rental Date, Rent Price, Status, and Payment Status
- **Columns:** Name, Monthly Price, Yearly Price, Zone Name, and Status
- **Columns:** Name, Membership Type, Price, Start Date, End Date, Status, Membership Plan, Player Name, and Payment Status
- **Columns:** Reference Number, Membership, Player, Amount, Payment Date, and Status
- **Columns:** Food Name, Food Type, Price, Status, and Zone Name
- **Columns:** Order Number, Order Date, Total Price, Player Name, Zone Name, Status, and Payment Status


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Game Zone Add-On is a comprehensive management system designed to help administrators oversee all aspects of a gaming facility from a single platform. It covers the full operational workflow, from configuring game zones and managing the game library to handling player registrations, game rentals, membership plans, and food orders. The Add-On also includes a dedicated payments module to track and manage all financial transactions. Each section is built to work in connection with the others, ensuring that data such as zones, games, players, and benefits flows consistently across the platform.

### How To Install the Add-On?

To Set Up the Game Zone Add-On, you can follow this link: Setup Add-On.

### How To Use the Game Zone Add-On?


#### System Setup

- The System Setup section allows administrators to configure foundational data used across the system. It currently includes Game Zones and Game Benefits, which are referenced when managing gaming areas and membership perks throughout the platform.

##### Game Zones

- To add a new game zone, click the “Create” button on the Game Zones page. In the form that opens, enter the Zone Name in the provided field. Optionally, add a Description to explain the characteristics or purpose of the zone.
- Set the Status using the dropdown to mark the zone as Active or Inactive upon creation. Enter the Capacity Person value to define the maximum number of players the zone can accommodate at one time.
- The Game Zones list displays all configured zones in a table with columns for Zone Name, Description, Status, and Capacity Person. The Status column reflects whether a zone is currently active and available for use within the system.
- Available Actions: use Edit to update or modify an existing game zone’s details, and Delete to permanently remove the game zone from the system. Note that game zones actively in use should be managed carefully, as changes may affect existing records and bookings that reference them.

- **UI Screenshot:** `game-zone-dash1.webp` — Game Zone ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/game-zone-dash/game-zone-dash1.webp))

##### Game Benefits

- To add a new game benefit, click the “Create” button on the Game Benefits page. In the form that opens, enter the Name of the benefit in the provided field.
- The Game Benefits list displays all configured benefits in a table with a Name column for easy reference. These benefits are intended to be assigned to memberships or packages across the platform.
- Available Actions: use Edit to update or modify an existing benefit’s name, and Delete to permanently remove the benefit from the system. Note that benefits actively linked to membership plans or packages should be managed carefully, as removing them may affect member entitlements that reference them.

- **UI Screenshot:** `game-zone-dash2.webp` — Game Zone ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/game-zone-dash/game-zone-dash2.webp))

#### Manage Games

- To add a new game, click the “Create” button on the Manage Games page. Enter the Game Name in the provided field. Optionally, enter the Genre to categorize the game by its play style. Select a Release Date using the date picker.
- Add a Description to provide additional context about the game. Enter the Price in euros to define the cost associated with the game. Set the Status using the dropdown to mark the game as Active or Inactive.
- Enter the Max Players value to define the maximum number of players supported. Finally, select the Zone from the dropdown to assign the game to the appropriate area within the facility.
- The list page displays all games in a table with columns for Game Name, Genre, Price, Status, and Zone Name. Use the Search bar to quickly locate a specific game by name.
- Toggle between list view and grid view using the view buttons at the top right. Apply filters using the Game Zone dropdown and the Status dropdown to narrow down results. Click Apply to activate the filters or Clear to reset them.
- In the Actions column, use View to inspect the full details of a game record, Edit to update or modify an existing game’s information, and Delete to permanently remove the game from the system.

- **UI Screenshot:** `game-zone-dash3.webp` — Game Zone ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/game-zone-dash/game-zone-dash3.webp))

#### Game Players

- To add a new game player, click the “Create” button on the Manage Game Players page. Enter the player’s First Name and Last Name in the provided fields. Enter the Email address and Mobile Number. Enter the player’s Age and optionally, provide an Address.
- The list page displays all game players in a table with columns for First Name, Last Name, Email, Mobile Number, and Age. Use the Search bar to quickly locate a specific player by name. Toggle between list view and grid view using the view buttons at the top right.
- In the Actions column, use View to inspect the full details of a player’s record, Edit to update or modify an existing player’s information, and Delete to permanently remove the player from the system.

- **UI Screenshot:** `game-zone-dash4.webp` — Game Zone ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/game-zone-dash/game-zone-dash4.webp))

#### Game Rentals

- To create a new game rental, click the “Create” button on the Manage Game Rentals page. Enter the renter’s Name, Email, and Mobile Number. Select a Rental Date using the date picker, then set the Start Time and End Time for the rental session.
- Enter the Rent Price in euros. Select a Bank Account from the dropdown to associate the payment. Choose the Game from the dropdown (which comes from the game section) and choose Zone from the dropdown (which comes from the game zone > system setup), then select the Player from the dropdown, to assign the rental to the appropriate game player.
- The list page displays all game rentals in a table with columns for Name, Game Name, Player Name, Rental Date, Rent Price, Status, and Payment Status. The Status column reflects whether the rental is currently Rented or Returned. The Payment Status column indicates whether the rental is Paid or Draft.
- Use the Search bar to quickly locate a specific rental record. Apply filters using the Game, Player, Status, and Payment Status dropdowns to narrow down results. Click Apply to activate the filters or Clear to reset them. Toggle between list view and grid view using the view buttons at the top right.
- In the Actions column, available actions vary depending on the rental’s payment status. For Draft rentals, use Invoice to generate a rental invoice, Return to mark the game as returned, View to inspect the full rental details, Edit to update or modify the rental information, and Delete to permanently remove the rental record.
- For Paid rentals with a Rented status, use Post to confirm and post the rental record, and View to inspect its details. For fully Returned and Paid rentals, only View is available. Note that rental records actively tied to payments should be managed carefully, as changes may affect financial records that reference them.

- **UI Screenshot:** `game-zone-dash5.webp` — Game Zone ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/game-zone-dash/game-zone-dash5.webp))

#### Membership Plans

- To create a new membership plan, click the “Create” button on the Manage Membership Plans page. Enter the plan Name in the provided field. Set the Monthly Price and Yearly Price in euros to define the subscription rates for each billing cycle.
- Select the Benefits from the dropdown to include the perks associated with this plan. Select the Games from the dropdown to specify which games are accessible under the plan.
- Optionally, add a Description to provide additional context about the plan. Set the Status using the dropdown to mark the plan as Active or Inactive. Finally, select the Zone from the dropdown to assign the plan to the appropriate game zone within the facility.
- The list page displays all membership plans in a table with columns for Name, Monthly Price, Yearly Price, Zone Name, and Status. The Status column reflects whether a plan is currently active and available for member enrollment.
- Use the Search bar to quickly locate a specific membership plan by name. Apply filters using the Zone and Status dropdowns to narrow down results. Click Apply to activate the filters or Clear to reset them. Toggle between list view and grid view using the view buttons at the top right.
- In the Actions column, use View to inspect the full details of a membership plan, Edit to update or modify an existing plan’s information, and Delete to permanently remove the plan from the system.

- **UI Screenshot:** `game-zone-dash6.webp` — Game Zone ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/game-zone-dash/game-zone-dash6.webp))

#### Manage Memberships

- To create a new membership, click the “Create” button on the Manage Memberships page. Enter the membership Name in the provided field. Select a Membership Plan from the dropdown to assign the appropriate plan to this membership. Choose the Membership Type using the radio buttons; select Monthly for a one-month membership or Yearly for an annual membership.
- The Price field will auto-populate based on the selected plan and membership type. Select a Start Date using the date picker, and the End Date will be automatically calculated based on the membership type.
- Optionally, select a Player from the dropdown to assign the membership to a specific game player. Add a Description to provide any additional context or notes about the membership.
- The list page displays all memberships in a table with columns for Name, Membership Type, Price, Start Date, End Date, Status, Membership Plan, Player Name, and Payment Status.
- The Status column reflects whether a membership is currently Active, Suspended, Expired, or Cancelled. End dates highlighted in red indicate that the membership has already lapsed. Administrators can update the status of a membership directly from the list using the dropdown on each record.
- Use the Search bar to quickly locate a specific membership by name. Apply filters using the Membership Type and Status dropdowns to narrow down results. Click Apply to activate the filters or Clear to reset them. Toggle between list view and grid view using the view buttons at the top right.
- In the Actions column, available actions vary depending on the membership’s payment status. For memberships with a Pending payment status, use the Invoice option to generate a payment, View to inspect the full membership details, Edit to update or modify the membership information, and Delete to permanently remove the record.
- For memberships with a Cancelled payment status, the Invoice icon and View action are available. For fully Paid memberships, only View is available.
- When recording a payment, the payment form will auto-fill the Payment Amount, Membership, and Player Name fields. Select the Payment Date, choose a Bank Account from the dropdown, enter a Reference Number, and optionally add a Description before submitting. Note that once a payment is made, the membership record can no longer be edited or deleted.

- **UI Screenshot:** `game-zone-dash7.webp` — Game Zone ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/game-zone-dash/game-zone-dash7.webp))

#### Manage Payments

- The list page displays all membership payments in a table with columns for Reference Number, Membership, Player, Amount, Payment Date, and Status. The Status column reflects whether a payment is Pending, Cleared, or Cancelled.
- Use the Search bar to quickly locate a specific payment by Reference Number or Player Name. Apply filters using the Status dropdown and the Payment Date Range picker to narrow down results. Click Apply to activate the filters or Clear to reset them.
- In the Actions column, available actions vary depending on the payment’s status. For Pending payments, use Mark as Cleared to confirm that the payment has been successfully received, Cancel Payment to void the transaction, View to inspect the full payment details, and Delete to permanently remove the payment record.
- For Cleared and Cancelled payments, only View is available. Note that payments marked as Cleared or Cancelled can no longer be modified or deleted, as changes may affect membership records that reference them.

- **UI Screenshot:** `game-zone-dash8.webp` — Game Zone ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/game-zone-dash/game-zone-dash8.webp))

#### Manage Foods

- To add a new food item, click the “Create” button on the Manage Foods page. Enter the Food Name in the provided field. Select the Food Type from the dropdown to categorize the item as Snacks, Meals, Beverages, Desserts, or other available types. Enter the Price in euros. Set the Status using the dropdown to mark the item as Available or Unavailable.
- Optionally, upload a Food Image by clicking Browse to select an image file. Add a Description to provide additional context about the item. Finally, select the Zone from the dropdown to assign the food item to the appropriate game zone within the facility.
- The list page displays all food items in a table with columns for Food Name, Food Type, Price, Status, and Zone Name. The Status column reflects whether a food item is currently Available or Unavailable for ordering.
- Use the Search bar to quickly locate a specific food item by name. Apply filters using the Food Type and Status dropdowns to narrow down results. Click Apply to activate the filters or Clear to reset them. Toggle between list view and grid view using the view buttons at the top right.
- In the Actions column, use View to inspect the full details of a food item, Edit to update or modify an existing item’s information, and Delete to permanently remove the food item from the system.

- **UI Screenshot:** `game-zone-dash9.webp` — Game Zone ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/game-zone-dash/game-zone-dash9.webp))

#### Manage Food Orders

- To create a new food order, click the “Create” button on the Manage Food Orders page. The creation form is divided into two sections: Order Details and Order Items.
- In the Order Details section, select the Order Date using the date picker. Optionally, select a Player from the dropdown to assign the order to a specific game player. Select the Zone to associate the order with the appropriate game zone.
- Choose a Bank Account from the dropdown to link the payment. Enter the Payment Method and optionally add an Extra Charge in euros if applicable. Add any Special Notes to include specific instructions or requests for the order.
- In the Order Items section, select a Food Item from the dropdown, set the Qty, and enter the Price. The Total for each line item will calculate automatically. Click “+ Add Item” to include additional food items in the order. The Order Summary at the bottom displays the Subtotal and Total Amount, updating in real time as items are added.
- The list page displays all food orders in a table with columns for Order Number, Order Date, Total Price, Player Name, Zone Name, Status, and Payment Status. The Status column reflects the current stage of the order, which may be Pending, Confirmed, Preparing, Ready, Delivered, or Cancelled. The Payment Status column indicates whether the order is Draft or Paid. Administrators can update the status of an order directly from the list using the dropdown on each record.
- Use the Search bar to quickly locate a specific order by name or reference. Apply filters using the Payment Status and Status dropdowns to narrow down results. Click Apply to activate the filters or Clear to reset them. Toggle between list view and grid view using the view buttons at the top right.
- In the Actions column, available actions vary depending on the order’s payment status. For Draft orders, use the Download icon to export the order, Invoice to generate an order invoice, View to inspect the full order details, Edit to update or modify the order, and Delete to permanently remove it.
- For Paid orders with a Delivered or Ready status, use Download and View. For Paid orders still in progress, use Post to confirm and finalize the order record alongside Download and View.

- **UI Screenshot:** `game-zone-dash10.webp` — Game Zone ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/game-zone-dash/game-zone-dash10.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (10 screenshots)

> [!TIP]
> **Visual UX Review:** Across 9 product and 10 documentation screenshots, Game Zone is a purely back-office operational ERP featuring 10 tabular management screens (no executive KPI dashboard and no customer self-service portal), with notable currency-label hardcoding ('Price in euros' across games, rentals, and food extra charges) and strong relational dropdown filtering across zones, games, and players.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Game Zones | `game-zone-dash1.webp` | Game Zone | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/game-zone-dash/game-zone-dash1.webp) |
| 2 | Game Benefits | `game-zone-dash2.webp` | Game Zone | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/game-zone-dash/game-zone-dash2.webp) |
| 3 | Manage Games | `game-zone-dash3.webp` | Game Zone | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/game-zone-dash/game-zone-dash3.webp) |
| 4 | Game Players | `game-zone-dash4.webp` | Game Zone | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/game-zone-dash/game-zone-dash4.webp) |
| 5 | Game Rentals | `game-zone-dash5.webp` | Game Zone | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/game-zone-dash/game-zone-dash5.webp) |
| 6 | Membership Plans | `game-zone-dash6.webp` | Game Zone | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/game-zone-dash/game-zone-dash6.webp) |
| 7 | Manage Memberships | `game-zone-dash7.webp` | Game Zone | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/game-zone-dash/game-zone-dash7.webp) |
| 8 | Manage Payments | `game-zone-dash8.webp` | Game Zone | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/game-zone-dash/game-zone-dash8.webp) |
| 9 | Manage Foods | `game-zone-dash9.webp` | Game Zone | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/game-zone-dash/game-zone-dash9.webp) |
| 10 | Manage Food Orders | `game-zone-dash10.webp` | Game Zone | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/game-zone-dash/game-zone-dash10.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 25 March 2025 | **Last Update:** 19 March 2026
- **Tracked Releases in Master Changelog:** 2
- **v7.2** (March 19th 2026) [Updated]: Add-on : Game Zone Center Updated
- **v6.2** (April 16th 2025) [Added]: Add-on : Game Zone Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Real-Time Zone Capacity Enforcement & Live Booth Countdown Timers

Actively enforce Game Zone `Capacity Person` and Game `Max Players` limits during active Game Rentals, and add live per-station countdown timers (PC/VR/console bays) with automatic overtime fee calculation.

### 6.2 [Architecture & API] Dynamic Workspace Currency Localization & Prepaid RFID Game-Card Wallet

Remove hardcoded Euro currency assumptions in favor of WorkDo workspace multi-currency settings, and add RFID/NFC tap-card prepaid credit wallets usable seamlessly across Game Rentals and Food Orders.

### 6.3 [UX & UI] Live Arcade Floor Operations Dashboard & Kitchen Display Queue

Introduce a central Game Zone Dashboard visualizing real-time zone occupancy meters, expiring memberships, daily rental vs. cafe revenue split, and a live Kitchen Display queue for pending Manage Food Orders.

### 6.4 [Security & Compliance] Minor Age-Gate Verification & Parental Liability Waiver Capture

Leverage the Player `Age` field to enforce PEGI/ESRB mature-game genre restrictions and automatically require signed guardian liability waivers for VR/physical-arena zones when a player is under 18.

### 6.5 [Master HRMS Integration] Floor Marshal, Technician & Cafe Staff Shift Scheduling and Cash-Drawer Reconciliation

Bind cashiers, VR floor marshals, and cafe operators to Master HRMS Employee profiles so weekend peak shifts, shift-end register cash-count variance, and tournament overtime sync directly into HR & Payroll.
