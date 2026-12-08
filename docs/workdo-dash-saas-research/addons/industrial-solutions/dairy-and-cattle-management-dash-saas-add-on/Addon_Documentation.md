# Dairy and Cattle Management — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/dairy-cattle-management-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Dairy Cattle Management – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage dairy cattle, milk production, and farm records in Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/dairy-cattle-management-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=DairyCattleManagement |
| **Documented Sections** | 27 |
| **Documentation Word Count** | 3505 words |
| **Embedded Workflow Screenshots** | 22 images |
| **Cross-Module References** | Accounting, Account, Sales, Inventory, Invoice, System Setup |
| **Detected UI Actions** | Create, Search, Filter, View, Edit, Delete, Download, Schedule, Generate |

---

## 2. End-to-End Functional Flow Explanation

Setup begins in System Setup by configuring Species, active/inactive Breeds, licensed Veterinarians, Feed Types, and Expense Types, followed by registering milking and farm machinery in Equipment Management. Herd operations start in Animal Management where each animal profile tracks health, weight, veterinary checkups, vaccinations, breeding events (automatically deriving Expected Due Dates), and calving births. Daily milking teams record Morning and Evening milk volumes per animal and compile period Milk Production Sheets, which convert into Milk Products and Milk Inventory lots (auto-calculating sold quantities). Commercial operations issue multi-item Product Invoices with PDF export, allocate customer payments against Accounting Bank Accounts (`Mark as Cleared`), and log feed schedules and farm expenses, while farm managers evaluate herd output through General, Daily Trend, and Animal Performance reports.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Configure Species, Breeds, Vets & Feed Masters"] --> B["Register Animals & Log Health/Vaccination/Breeding"]
  B --> C["Auto-Compute Due Dates & Record Calving Births"]
  B --> D["Log Daily Morning/Evening Milk & Production Sheets"]
  D --> E["Convert Raw Milk to Dairy Products & Inventory"]
  E --> F["Issue Customer Product Invoices & PDF"]
  F --> G["Allocate Payments to Accounting Bank Accounts"]
  D --> H["Analyze Top Producers & Diurnal Yield Reports"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Gestation Due-Date Auto-Calculation | Veterinarian or Farm Manager submits a Breeding Management record with Animal, Breeding Date, and Gestation Period | Adds species/breed gestation interval to Breeding Date and records Pregnant, Not Pregnant, or Heat status | Automatically populates Expected Due Date in Breeding Records to prepare upcoming calving and veterinary care |
| Dairy Product Sold Quantity Computation | Dairy Clerk saves or updates Produced Quantity and Quantity on Hand in Milk Products Management | Executes real-time formula (Sold Quantity = Produced Quantity - Quantity on Hand) alongside unit production cost and sale price | Displays updated inventory availability, production cost, and derived sold volume in Milk Products list |
| Accounting-Linked Payment & Expense Clearance | Accountant records a Customer Payment or Farm Expense against a Dash SaaS Accounting Bank Account and clicks Mark as Cleared or Cancel | Links payment to outstanding invoice balance and selected Accounting bank account, updating clearance status and invoice remaining balance | Updates Payment/Expense status to Cleared or Cancelled and adjusts invoice Balance and profitability tracking |
| Milk Production Analytics Rendering | Farm Manager filters Cumulative Milk Report by Date Range and specific Animal | Aggregates morning, evening, and combined daily milk logs across filtered dates and ranks top 10 producing animals | Renders 5 summary KPI cards, interactive Top 10 Producer pie chart, 3-line diurnal trend chart (Total blue, Morning green dashed, Evening orange dashed), and 45-degree Animal Performance bar chart |
| Animal Health & Calving Lineage Logging | Herdsperson logs Health Checkup, Vaccination, Weight entry, or Newborn Calving Birth Record | Associates record with parent Animal ID, veterinarian, dates, costs, and newborn gender/weight/health state (Healthy/Sick/Under Observation) | Appends chronological clinical/growth rows to the animal's profile and assigns auto-generated birth record numbers |


### Documented Data Table Schemas
- **Columns:** Image, Name, Species, Breed, Date of Birth, Gender, Health Status, and Status
- **Columns:** Animal Name, Veterinarian Name, Checkup Date, Next Checkup Date, Cost, and Duration Type
- **Columns:** Animal Name, Veterinarian Name, Vaccine Name, Vaccination Date, Next Due Date, and Cost
- **Columns:** Animal Name, Breeding Date, Expected Due Date, Veterinarian Name, Cost, and Breeding Status
- **Columns:** Animal Name, Date Recorded, Age, and Weight (kg)
- **Columns:** Record Number, Animal, Birth Date, Gender, Birth Weight, and Health Status
- **Columns:** Sheet Number, Animal Name, Start Date, and End Date
- **Columns:** Product Name, Unit Name, Responsible Person, Quantity on Hand, Sale Price per Unit, and Production Cost per Unit
- **Columns:** View Milk Inventory Detail, Daily Milk Sheet, Date, and Product
- **Columns:** Invoice Number, Customer, Invoice Date, Due Date, Subtotal, Total Amount, Balance, and Status
- **Columns:** Payment Number, Customer, Payment Date, Amount, and Status
- **Columns:** Number, Name, and Description, with a popup view for additional details
- **Columns:** Number, Name, Purchase Date, Maintenance Schedule, and Description, with a popup view for additional details
- **Columns:** Name and Status
- **Columns:** Name, Species, and Status


### Documented Lifecycle & Status Transitions
- Status from the dropdown options (Ready for Breeding, Pregnant, or Not Ready) and set the Status accordingly
- Status from the available options (Pregnant, Not Pregnant, or Heat)
- Status from the available options (Healthy, Sick, or Under Observation) to monitor the newborn’s condition

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Dairy and Cattle Management Add-On is a comprehensive farm management solution designed to help dairy farmers efficiently manage all aspects of their livestock operations. This system enables you to maintain detailed records of your animals, including health status, breeding information, weight tracking, and milk production data. The software manages the complete milk production cycle from daily collection to product creation and sales distribution. You can track animal health through veterinary checkups and vaccination schedules, monitor breeding programs, manage feed schedules and consumption, record birth information, track expenses, and maintain equipment records. The integrated system connects animal data with milk production, inventory management, and sales tracking to provide complete farm operation oversight.

### How to Install the Add-On?

To Set Up the Dairy and Cattle Management Add-On, you can follow this link: Setup Add-On.

### How to Use The Dairy & Cattle Management Add-On?


#### Animal Management

- The Animal Management module allows you to create and manage detailed animal records efficiently. To create a new animal record, click the Create button on the Animal Management page. Enter the Animal Name, upload an Image, select the Species and appropriate Breed, and set the Date of Birth using the date picker. Choose the Gender of the animal to complete the basic profile information.
- Next, select the Health Status (Healthy, Sick, or Injured) and enter the animal’s Current Weight. Choose the Breeding Status from the dropdown options (Ready for Breeding, Pregnant, or Not Ready) and set the Status accordingly. You can also add any relevant Notes or Comments to maintain additional information about the animal.
- On the Animals List page, all animals are displayed in a table with columns such as Image, Name, Species, Breed, Date of Birth, Gender, Health Status, and Status. You can use the Search and Filter options to quickly find specific animal records. Available actions include View to see complete animal details, Edit to update information, and Delete to remove animal records.
- When you click View on an animal, you can access the detailed animal profile. From this profile, you can record Morning Milk and Evening Milk quantities organized by date. This feature helps track daily milk production for each animal over time, supporting better monitoring and farm management decisions.

- **UI Screenshot:** `dairy-and-cattle-management-dash1.webp` — Dairy and Cattle Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dairy-and-cattle-management-dash/dairy-and-cattle-management-dash1.webp))

#### Health Records Management

- The Health Records Management module allows you to record and track animal health checkups efficiently. To create a new health record, click the Create button on the Health Management page. Select the Animal Name from the dropdown list, which is fetched from the Animal Management module. Then select the Veterinarian from the dropdown, fetched from the Veterinarians module, who conducted the examination. Choose the Checkup Date, select the Duration Type (Monthly, Quarterly, Half-Yearly, or Yearly), and enter the Cost of the checkup.
- Next, set the Next Checkup Date for future scheduling. Record the Diagnosis findings and Treatment Recommendations provided by the veterinarian, and enter the prescribed Medication details. After completing all required fields, save the health record.
- On the Health Records List page, all health records are displayed in a table with columns such as Animal Name, Veterinarian Name, Checkup Date, Next Checkup Date, Cost, and Duration Type. You can use the Search and Filter options to manage records efficiently.
- Available actions include View to see complete health record details, Edit to update health information, and Delete to remove health records from the system.

- **UI Screenshot:** `dairy-and-cattle-management-dash2.webp` — Dairy and Cattle Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dairy-and-cattle-management-dash/dairy-and-cattle-management-dash2.webp))

#### Vaccinations Management

- The Vaccinations Management module allows you to record and track animal vaccination details efficiently. To create a new vaccination record, click the Create button on the Vaccinations page. Select the Animal from the dropdown list fetched from the Animal Management module. Then select the Veterinarian from the dropdown, loaded from the System Setup → Veterinarians module. Enter the Vaccine Name, Vaccination Date, Next Due Date, Cost, and any additional Notes.
- After completing all required fields, click the Create button to save the vaccination record.
- On the Vaccinations List page, all vaccination records are displayed in a table with columns such as Animal Name, Veterinarian Name, Vaccine Name, Vaccination Date, Next Due Date, and Cost. You can use the Search and Filter options to manage vaccination data efficiently.
- Available actions include View to see complete vaccination details, Edit to update vaccination information, and Delete to remove vaccination records from the system.

- **UI Screenshot:** `dairy-and-cattle-management-dash3.webp` — Dairy and Cattle Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dairy-and-cattle-management-dash/dairy-and-cattle-management-dash3.webp))

#### Breeding Management

- The Breeding Management module allows you to record and monitor breeding activities for animals efficiently. To create a new breeding record, click the Create button on the Breeding Management page. Select the Animal Name from the dropdown list connected to the Animal Management module. Enter the Breeding Date when the breeding activity occurred and specify the Gestation Period (in days).
- Based on the gestation period, the system calculates the Expected Due Date automatically. Select the Breeding Status from the available options (Pregnant, Not Pregnant, or Heat). Then select the Veterinarian from the dropdown list fetched from the System Setup → Veterinarians module. Enter the Cost and add Breeding Notes with any relevant observations or special instructions.
- On the Breeding Records List page, all breeding records are displayed in a table with columns such as Animal Name, Breeding Date, Expected Due Date, Veterinarian Name, Cost, and Breeding Status. You can use the Search and Filter options to manage records efficiently.
- Available actions include View to see complete breeding details, Edit to update breeding information, and Delete to remove breeding records from the system.

- **UI Screenshot:** `dairy-and-cattle-management-dash4.webp` — Dairy and Cattle Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dairy-and-cattle-management-dash/dairy-and-cattle-management-dash4.webp))

#### Weight Tracking

- The Weight Tracking module allows you to record and monitor animal weight data over time. To create a new weight record, click the Create button on the Weight Management page. Select the Animal Name from the dropdown list fetched from the Animal Management module.
- Enter the Date Recorded and specify the animal’s Age at the time of measurement. Record the Weight in kilograms in the designated field, then save the record.
- On the Weight Records List page, all weight entries are displayed in a table with columns such as Animal Name, Date Recorded, Age, and Weight (kg). You can use the Search and Filter options to manage weight data efficiently. Available actions include the Edit button to update weight information and the Delete button to remove weight records from the system.

- **UI Screenshot:** `dairy-and-cattle-management-dash5.webp` — Dairy and Cattle Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dairy-and-cattle-management-dash/dairy-and-cattle-management-dash5.webp))

#### Calving Birth Records Management

- The Calving / Birth Records Management module allows you to record and track animal birth details accurately. To create a new birth record, click the Create button on the Birth Records page. Select the Animal from the dropdown list, which displays only female animals from the Animal Management module. Enter the Birth Date when the offspring was born.
- Next, select the Gender of the newborn (Male or Female) and record the Birth Weight for health and growth tracking. Choose the Health Status from the available options (Healthy, Sick, or Under Observation) to monitor the newborn’s condition. After completing all required fields, save the birth record.
- On the Birth Records List page, all birth records are displayed in a table with columns such as Record Number, Animal, Birth Date, Gender, Birth Weight, and Health Status. You can use the Search and Filter options to manage birth records efficiently.
- Available actions include the View, Edit button to update birth information and the Delete button to remove birth records from the system.

- **UI Screenshot:** `dairy-and-cattle-management-dash6.webp` — Dairy and Cattle Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dairy-and-cattle-management-dash/dairy-and-cattle-management-dash6.webp))

#### Milk Production Sheet Management

- The Milk Production Sheet Management module allows you to create and manage milk production records for animals over a specific period. To create a new milk production sheet, click the Create button on the Milk Production Sheets page. Select the Animal from the dropdown list connected to the Animal Management module, then choose the Start Date and End Date for the production period.
- On the Milk Production Sheets List page, all milk production sheets are displayed in a table with columns such as Sheet Number, Animal Name, Start Date, and End Date. You can use the Search and Filter options to manage records efficiently.
- Available actions include View,Delete button to remove milk production sheet records from the system.

- **UI Screenshot:** `dairy-and-cattle-management-dash7.webp` — Dairy and Cattle Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dairy-and-cattle-management-dash/dairy-and-cattle-management-dash7.webp))

#### Milk Products Management

- The Milk Products Management module allows you to create and manage processed milk product records efficiently. To create a new milk product, click the Create button on the Milk Products page. Enter the Product Name, then select the Unit from the dropdown list fetched from the Units module in System Setup.
- Provide the Responsible Person Name and enter the Produced Quantity, Quantity on Hand, and Forecasted Quantity. Specify the Sale Price per Unit and Production Cost per Unit for financial tracking. Enter the Raw Milk Required per Unit (L) to calculate milk usage. The Total Raw Milk Used (L) is automatically calculated as: Produced Quantity × Raw Milk Required per Unit
- The Sold Quantity is also automatically calculated using the formula: Produced Quantity − Quantity on Hand
- On the Milk Products List page, all milk products are displayed in a table with columns such as Product Name, Unit Name, Responsible Person, Quantity on Hand, Sale Price per Unit, and Production Cost per Unit.
- You can use the Search and Filter options to manage product data efficiently. Available actions include View to see complete product details, Edit to update product information, and Delete to remove product records from the system.

- **UI Screenshot:** `dairy-and-cattle-management-dash8.webp` — Dairy and Cattle Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dairy-and-cattle-management-dash/dairy-and-cattle-management-dash8.webp))

#### Milk Inventory Management

- The Milk Inventory Management module helps you track and manage milk inventory records efficiently. To create a new milk inventory record, click the Create button on the Milk Inventory page. Select the Daily Milk Sheet from the dropdown list, which is connected to the Daily Milk Sheet section.
- Next, enter the Inventory Date and select the Product from the dropdown menu, which is fetched from the Products module. Once all required details are filled in, save the record to add it to the system.
- The Milk Inventory List page displays all inventory records in a table with columns such as View Milk Inventory Detail, Daily Milk Sheet, Date, and Product. You can use the Search and Filter options to manage records efficiently. The Milk Inventory List button allows quick access to the complete inventory listing.
- Available actions include View to see detailed inventory information, Edit to update inventory records, and Delete to remove inventory entries from the system.
- The Milk Inventory Product List page provides a summarized view of inventory data, displaying Product Name, Date, On-Hand Quantity, and Available Quantity, helping you monitor stock levels accurately.

- **UI Screenshot:** `dairy-and-cattle-management-dash9.webp` — Dairy and Cattle Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dairy-and-cattle-management-dash/dairy-and-cattle-management-dash9.webp))

#### Product Invoices Management

- The Product Invoices Management module allows you to create, manage, and track product invoices efficiently. To create a new product invoice, click the Create button on the Product Invoices page. Enter the Invoice Date and Due Date, then select the Customer from the dropdown list, which is fetched from the Users module. Add the Payment Terms and Notes as required.
- Below the invoice details, you can add multiple products using the Add Item button. For each invoice item, select the Product from the dropdown fetched from the Products module. Once selected, the Unit is filled automatically. Enter the Quantity (Qty), and the Unit Price will be applied. The Total amount is calculated automatically based on the quantity. The Invoice Summary section dynamically calculates the Subtotal and Total Amount, ensuring accurate billing.
- The Product Invoices List page displays all invoice records in a table with columns for Invoice Number, Customer, Invoice Date, Due Date, Subtotal, Total Amount, Balance, and Status. You can use the Search and Filter options, along with the Product Invoice List button, to manage and locate invoices easily.
- Available actions include Download PDF to export the invoice in PDF format, View to see complete invoice details, Edit to update invoice information, Delete to remove product invoice records from the system, and Post to finalize draft invoices. The Post button converts draft invoices to posted status, making them official and preventing further edits while enabling payment processing.

- **UI Screenshot:** `dairy-and-cattle-management-dash10.webp` — Dairy and Cattle Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dairy-and-cattle-management-dash/dairy-and-cattle-management-dash10.webp))

#### Payments Management

- The Payments Management module allows you to record and manage customer payments against outstanding invoices. To create a new payment, click the Create button on the Payments page. Enter the Payment Date and select the Customer from the dropdown list fetched from the Users module. Once a customer is selected, all related Outstanding Invoices for that customer will be displayed automatically.
- Next, select the Bank Account from the dropdown, which is fetched from the Accounting Add-On – Bank Accounts module. Enter the Reference Number for tracking purposes. From the list of outstanding invoices, choose the invoice(s) you want to pay and click the Add button. The selected invoice amount will be added automatically to the Total Payment Amount. You can then enter any additional Notes before saving the payment.
- The Payments List page displays all payment records in a table with columns for Payment Number, Customer, Payment Date, Amount, and Status. Use the Search and Filter options, along with the Payments List button, to easily manage and locate payment records.
- Available actions include Mark as Cleared to confirm that the payment has been successfully processed, Cancel Payment to void a payment, View to see complete payment details, and Delete to remove payment records from the system.

- **UI Screenshot:** `dairy-and-cattle-management-dash11.webp` — Dairy and Cattle Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dairy-and-cattle-management-dash/dairy-and-cattle-management-dash11.webp))

#### Feed Management

- The Feed Management section provides a complete system for managing animal feeding, covering feed types, scheduling, and consumption tracking. This section helps maintain accurate records, ensures proper nutrition, and streamlines daily feeding operations.
- Creating a new feed type is simple. On the Feed Type page, click the “Create” button, enter the name of the feed type, and provide a description that details its characteristics or nutritional information.
- The feed type list displays all existing feed types with columns for Number, Name, and Description, with a popup view for additional details. Users can quickly search for feed types, filter the list for reporting purposes, and use available actions to view,edit or delete feed types as needed.
- The Feed Schedule feature allows users to plan and organize feeding times efficiently. On the Feed Schedule page, click “Create”, then select the animal from the dropdown menu and choose the appropriate feed type. Enter the quantity to be fed and set the scheduled feeding time.
- The schedule list provides an overview of all planned feedings, including the animal, feed type, quantity, and scheduled time. Users can search schedules, export data, and manage entries with options to view,edit or delete as required.
- Recording actual feed consumption ensures accurate tracking of what each animal consumes. On the Feed Consumption page, click “Create”, select the animal and feed type, enter the quantity consumed, and specify the date of consumption.
- The consumption list displays all recorded entries, showing the Number, Animal, Feed Type, Quantity, and Consumption Date. Search and export functions help users manage and track consumption efficiently, while view, edit and delete actions allow for updates and corrections when necessary.
- Overall, the Feed Management section streamlines the process of creating feed types, scheduling feedings, and tracking consumption, providing a reliable and organized approach to animal nutrition management.

- **UI Screenshot:** `dairy-and-cattle-management-dash12.webp` — Dairy and Cattle Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dairy-and-cattle-management-dash/dairy-and-cattle-management-dash12.webp))

- **UI Screenshot:** `dairy-and-cattle-management-dash13.webp` — Dairy and Cattle Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dairy-and-cattle-management-dash/dairy-and-cattle-management-dash13.webp))

- **UI Screenshot:** `dairy-and-cattle-management-dash14.webp` — Dairy and Cattle Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dairy-and-cattle-management-dash/dairy-and-cattle-management-dash14.webp))

#### Expense Tracking Management

- To create a new expense record, click the Create button on the Expense Tracking page. Enter the Expense Date, select the Expense Type from the dropdown list fetched from the Expense Types module, and specify the Amount. Select the Bank Account from the dropdown for payment tracking, and add a Description for additional details.
- Available actions include Create to add new expense records, Mark as Cleared to confirm that the expense payment has been successfully processed, Cancel Expense to void an expense record, View to see complete expense details, Edit to update expense information, and Delete to remove expense records from the system.

- **UI Screenshot:** `dairy-and-cattle-management-dash15.webp` — Dairy and Cattle Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dairy-and-cattle-management-dash/dairy-and-cattle-management-dash15.webp))

#### Equipment Management

- To add new equipment, navigate to the Equipment page and click the “Create” button. Enter the equipment name and provide a description detailing its specifications or purpose. Set the purchase date to record when the equipment was acquired.
- Users can also select a maintenance schedule from the available options, including Monthly, Quarterly, or Annually. Tracking maintenance schedules helps ensure equipment longevity and supports consistent farm operations.
- The Equipment List page displays all recorded equipment with columns for Number, Name, Purchase Date, Maintenance Schedule, and Description, with a popup view for additional details. Users can efficiently search for equipment, export the list for reporting purposes, and manage records using available actions to view,edit or delete entries as needed.

- **UI Screenshot:** `dairy-and-cattle-management-dash16.webp` — Dairy and Cattle Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dairy-and-cattle-management-dash/dairy-and-cattle-management-dash16.webp))

### Cumulative Milk Report


#### General Report

- The General Report displays your dairy operation’s key performance indicators through five summary cards showing Total Production, Today’s Production, Weekly Production, Monthly Production, and Yearly Production. Each card presents production values in liters with color-coded icons and time period descriptions.
- The Top Milk Producer Animals section features an interactive pie chart displaying the top 10 producing animals with hover tooltips and percentage labels. The Production Metrics Panel shows your production rate as a circular progress indicator, along with key statistics including active animals count, milk-producing animals, average daily yield, and top performer details. A monthly production bar chart visualizes the entire year’s production data with morning and evening breakdowns.

#### Daily Milk Production Trend Details

- The Production Trends section offers advanced filtering capabilities through a date range picker and animal selection dropdown. You can analyze specific time periods or focus on individual animals using the Generate and Clear filter buttons.
- The daily production line chart displays three data lines: total production (blue solid line), morning production (green dashed line), and evening production (orange dashed line). Interactive tooltips show exact values when hovering over data points, while the responsive design adapts to your screen size. The system automatically handles empty data states and preserves your filter selections in the URL for easy sharing and bookmarking.

#### Animal Performance Details

- The Animal Performance section uses the same filtering system as Production Trends, allowing you to analyze performance data for specific date ranges and animals. The performance bar chart displays the top 15 animals ranked by total production, showing comprehensive metrics including total production, average daily production, production days, best day performance, and morning/evening breakdowns.
- Animal names are displayed at a 45-degree angle for easy reading, with purple gradient bars and detailed tooltips providing additional information on hover. The system processes data efficiently while maintaining security through permission checks and user isolation.

- **UI Screenshot:** `dairy-and-cattle-management-dash17.webp` — Dairy and Cattle Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dairy-and-cattle-management-dash/dairy-and-cattle-management-dash17.webp))

### System Setup


#### Species

- The Species module allows you to create and manage animal species records in the system. To add a new species, click the Create button on the Species page. Enter the Species Name and set the Status as Active or Inactive using the status option. Save the record to add the species to the system.
- On the Species List page, all species are displayed in a table with columns such as Name and Status. Available actions include the Edit button to update species details and the Delete button to remove species records from the system.

- **UI Screenshot:** `dairy-and-cattle-management-dash18.webp` — Dairy and Cattle Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dairy-and-cattle-management-dash/dairy-and-cattle-management-dash18.webp))

#### Breeds

- The Breeds module allows you to create and manage animal breed records in the system. To add a new breed, click the Create button on the Breeds page. Enter the Breed Name, select the Species from the dropdown list fetched from the Manage Species module, and use the Status toggle to set the breed as Active or Inactive. Save the record to add the breed to the system.
- On the Breeds List page, all breeds are displayed in a table with columns such as Name, Species, and Status. The Status toggle allows you to quickly activate or deactivate a breed directly from the list. Available actions include the Edit button to modify breed details and the Delete button to remove breed records from the system.

- **UI Screenshot:** `dairy-and-cattle-management-dash19.webp` — Dairy and Cattle Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dairy-and-cattle-management-dash/dairy-and-cattle-management-dash19.webp))

#### Veterinarians

- The Veterinarians module allows you to add and manage veterinarian records in the system. To add a new veterinarian, click the Create button on the Veterinarians page and enter the required details, including Name, Email, Phone Number, and License Number. Save the record to add the veterinarian to the system.
- On the Veterinarians List page, all veterinarians are displayed in a table with columns such as Name, Email, Phone, and License Number. Available actions include the Edit button to update veterinarian details and the Delete button to remove veterinarian records from the system.

- **UI Screenshot:** `dairy-and-cattle-management-dash20.webp` — Dairy and Cattle Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dairy-and-cattle-management-dash/dairy-and-cattle-management-dash20.webp))

#### Expense Types

- The Expense Types module allows you to define and manage different categories of expenses used in expense tracking. To add a new expense type, click the Create button on the Expense Types page and enter the Expense Type Name. Once created, these expense types can be selected when recording expenses in the Expense Tracking module.
- On the Expense Types List page, all expense types are displayed in a table with a Name column. Available actions include the Edit button to update expense type details and the Delete button to remove expense type records from the system.

- **UI Screenshot:** `dairy-and-cattle-management-dash21.webp` — Dairy and Cattle Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dairy-and-cattle-management-dash/dairy-and-cattle-management-dash21.webp))

#### Product Units

- The Product Units module allows you to define and manage measurement units used for products in the system. To add a new product unit, click the Create button on the Product Units page and enter the Product Unit Name. Save the record to add it to the system.
- On the Product Units List page, all product units are displayed in a table with a Name column. Available actions include the Edit button to modify product unit details and the Delete button to remove product unit records from the system.

- **UI Screenshot:** `dairy-and-cattle-management-dash22.webp` — Dairy and Cattle Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dairy-and-cattle-management-dash/dairy-and-cattle-management-dash22.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (22 screenshots)

> [!TIP]
> **Visual UX Review:** With 26 product images and 22 documentation screenshots, this is one of the richest domain ERPs in the catalog. Animal profiles function as tabbed or drill-down hubs hosting daily Morning/Evening yield entry, while reporting screens feature polished multi-series charts (color-coded dashed/solid diurnal trend lines, top-10 pie charts, and angled-label purple gradient bar graphs) alongside uniform CRUD tables for 16 operational sub-modules.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Animal Management | `dairy-and-cattle-management-dash1.webp` | Dairy and Cattle Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dairy-and-cattle-management-dash/dairy-and-cattle-management-dash1.webp) |
| 2 | Health Records Management | `dairy-and-cattle-management-dash2.webp` | Dairy and Cattle Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dairy-and-cattle-management-dash/dairy-and-cattle-management-dash2.webp) |
| 3 | Vaccinations Management | `dairy-and-cattle-management-dash3.webp` | Dairy and Cattle Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dairy-and-cattle-management-dash/dairy-and-cattle-management-dash3.webp) |
| 4 | Breeding Management | `dairy-and-cattle-management-dash4.webp` | Dairy and Cattle Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dairy-and-cattle-management-dash/dairy-and-cattle-management-dash4.webp) |
| 5 | Weight Tracking | `dairy-and-cattle-management-dash5.webp` | Dairy and Cattle Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dairy-and-cattle-management-dash/dairy-and-cattle-management-dash5.webp) |
| 6 | Calving Birth Records Management | `dairy-and-cattle-management-dash6.webp` | Dairy and Cattle Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dairy-and-cattle-management-dash/dairy-and-cattle-management-dash6.webp) |
| 7 | Milk Production Sheet Management | `dairy-and-cattle-management-dash7.webp` | Dairy and Cattle Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dairy-and-cattle-management-dash/dairy-and-cattle-management-dash7.webp) |
| 8 | Milk Products Management | `dairy-and-cattle-management-dash8.webp` | Dairy and Cattle Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dairy-and-cattle-management-dash/dairy-and-cattle-management-dash8.webp) |
| 9 | Milk Inventory Management | `dairy-and-cattle-management-dash9.webp` | Dairy and Cattle Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dairy-and-cattle-management-dash/dairy-and-cattle-management-dash9.webp) |
| 10 | Product Invoices Management | `dairy-and-cattle-management-dash10.webp` | Dairy and Cattle Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dairy-and-cattle-management-dash/dairy-and-cattle-management-dash10.webp) |
| 11 | Payments Management | `dairy-and-cattle-management-dash11.webp` | Dairy and Cattle Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dairy-and-cattle-management-dash/dairy-and-cattle-management-dash11.webp) |
| 12 | Feed Management | `dairy-and-cattle-management-dash12.webp` | Dairy and Cattle Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dairy-and-cattle-management-dash/dairy-and-cattle-management-dash12.webp) |
| 13 | Feed Management | `dairy-and-cattle-management-dash13.webp` | Dairy and Cattle Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dairy-and-cattle-management-dash/dairy-and-cattle-management-dash13.webp) |
| 14 | Feed Management | `dairy-and-cattle-management-dash14.webp` | Dairy and Cattle Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dairy-and-cattle-management-dash/dairy-and-cattle-management-dash14.webp) |
| 15 | Expense Tracking Management | `dairy-and-cattle-management-dash15.webp` | Dairy and Cattle Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dairy-and-cattle-management-dash/dairy-and-cattle-management-dash15.webp) |
| 16 | Equipment Management | `dairy-and-cattle-management-dash16.webp` | Dairy and Cattle Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dairy-and-cattle-management-dash/dairy-and-cattle-management-dash16.webp) |
| 17 | Animal Performance Details | `dairy-and-cattle-management-dash17.webp` | Dairy and Cattle Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dairy-and-cattle-management-dash/dairy-and-cattle-management-dash17.webp) |
| 18 | Species | `dairy-and-cattle-management-dash18.webp` | Dairy and Cattle Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dairy-and-cattle-management-dash/dairy-and-cattle-management-dash18.webp) |
| 19 | Breeds | `dairy-and-cattle-management-dash19.webp` | Dairy and Cattle Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dairy-and-cattle-management-dash/dairy-and-cattle-management-dash19.webp) |
| 20 | Veterinarians | `dairy-and-cattle-management-dash20.webp` | Dairy and Cattle Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dairy-and-cattle-management-dash/dairy-and-cattle-management-dash20.webp) |
| 21 | Expense Types | `dairy-and-cattle-management-dash21.webp` | Dairy and Cattle Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dairy-and-cattle-management-dash/dairy-and-cattle-management-dash21.webp) |
| 22 | Product Units | `dairy-and-cattle-management-dash22.webp` | Dairy and Cattle Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dairy-and-cattle-management-dash/dairy-and-cattle-management-dash22.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 28 February 2024 | **Last Update:** 11 February 2026
- **Tracked Releases in Master Changelog:** 1
- **v3.7** (March 15th 2024) [Added]: Add-on : Dairy and Cattle Management Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Automated Milk Withdrawal Locks After Antibiotic Treatments

Health Records track prescribed medications and diagnosis, but do not prevent milking yields from sick/medicated animals from entering saleable Milk Production Sheets. Add configurable medication withdrawal days that automatically flag an animal's milk as Quarantined/Discard until the clearance date passes.

### 6.2 [Architecture & API] RFID Ear-Tag & Milking Parlor IoT Meter Ingestion

Entering Morning and Evening yields manually per cow does not scale for herds over 50 animals. Expose an RFID ear-tag + parlor flow-meter CSV/API ingestion endpoint to bulk-record milk liters, fat/SNF quality percentages, and automatic weight-scale readings per milking session.

### 6.3 [Workflow & Automation] One-Click Calf Promotion to Animal Registry & Feed-to-Yield FCR Metric

Calving Birth Records currently live independently from Animal Management, requiring duplicate data entry to track a calf as a herd member. Add a Promote Calf to Herd button preserving sire/dam pedigree lineage, and compute Feed Conversion Ratio (liters of milk per kg of feed cost) on Animal Performance reports.

### 6.4 [Security & Compliance] Dairy Lot Cold-Chain Traceability & Vaccination Alert Enforcement

Add batch/lot numbers tying daily bulk tank Milk Inventory to specific Product Invoices for food-safety recall traceability, and auto-trigger SMS/email alerts 7 days before Vaccination Next Due Dates or overdue Equipment Maintenance schedules.

### 6.5 [Master HRMS Integration] Farmhand Shift Rosters, Milking Shift Attendance & Vet Retainer Sync

Integrate milking operators, Responsible Persons on dairy products, and farm staff with Master HRMS early-morning/evening split-shift attendance tracking, seasonal worker contracts, and veterinarian consulting fee approvals.
