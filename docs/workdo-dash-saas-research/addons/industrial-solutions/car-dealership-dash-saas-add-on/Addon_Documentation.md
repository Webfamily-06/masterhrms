# Car Dealership — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/car-dealership-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Car Dealership – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage vehicle inventory, sales, and customer records in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/car-dealership-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=CarDealership |
| **Documented Sections** | 16 |
| **Documentation Word Count** | 1969 words |
| **Embedded Workflow Screenshots** | 12 images |
| **Cross-Module References** | Sales, Inventory, System Setup, Procurement, Lead |
| **Detected UI Actions** | Create, Edit, Delete, View |

---

## 2. End-to-End Functional Flow Explanation

Dealership administrators configure System Setup with Brands, Brand-linked Models, Finance Partners (with interest rates), Service Types, tax rates, and color-coded categories. Inventory managers stock showroom vehicles through the 3-step Manage Car Items wizard—linking SKU, Purchase/Sale prices, multi-warehouse stock quantity, and Brand/Model taxonomy. As prospects inquire, sales reps log Manage Leads (capturing Lead Source, interested vehicle, priority, assigned Staff salesperson, and Next Follow-up Date) and schedule Manage Test Drives, monitoring conversion funnels on the Dealership Dashboard. Post-sale and F&I teams attach financing partner options, issue Manage Warranties, bind Manage Insurances across four statutory coverage types with Renewal Dates, and record ongoing after-sales Manage Service jobs with repair costs.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Setup Brands, Models, Finance Partners & Service Types"] --> B["Stock Showroom Cars via 3-Step Warehouse & Pricing Wizard"]
  B --> C["Capture Buyer Leads (Source, Salesperson, Priority & Follow-Up)"]
  C --> D["Schedule & Complete Customer Test Drives"]
  D --> E["Convert Lead & Arrange Finance Partner, Warranty & Insurance"]
  E --> F["Track After-Sales Car Services, Costs & Insurance Renewals"]
  C --> G["Monitor Lead Status Chart & Recent Leads on Dashboard"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| 3-Step Car Inventory Stocking | Inventory manager completes Basic/SKU, Pricing/Warehouse, and Brand/Model wizard steps on Manage Car Items | Links System Setup Brand/Model hierarchy with core Warehouse stock quantity, Purchase Price, Sale Price, and assigned tax rates | Displays the car with thumbnail, SKU, Sale Price, and Category in the Car Items list and populates Car dropdowns across Leads, Test Drives, Services, Warranties, and Insurances |
| Salesperson Lead Assignment & Follow-Up Tracking | Manager creates a Lead assigning a Staff User salesperson, Interested Car, Priority (High/Medium/Low), and Next Follow-up Date | Binds prospect user, vehicle interest, lead source, and salesperson accountability into the dealership pipeline | Updates the Dashboard Lead Status distribution chart and surfaces the prospect inside Recent Leads for timely follow-up |
| Test Drive Scheduling | Salesperson creates a Test Drive picking a Car Item, Scheduled Date, Scheduled Time, and Status | Records scheduled showroom demonstration slot against the target car item | Lists pending and completed test drives in Manage Test Drives with search and filter controls |
| After-Sales Service, Warranty & Insurance Binding | F&I or Service Advisor logs a Service cost, Warranty Period, or Insurance policy (Comprehensive/Third-Party/Collision/Personal Accident + Renewal Date) | Associates post-sale coverage terms, policy numbers, renewal dates, or workshop costs with the specific Car Item | Maintains searchable, filterable after-sales records protecting coverage continuity and vehicle service history |


### Documented Data Table Schemas
- **Columns:** Name, Interest Rate, and Contact Details, making it easy to review partner information at a glance
- **Columns:** Name and Description
- **Columns:** Image, Name, SKU, Sale Price, and Category
- **Columns:** Car Name, Scheduled Date, Scheduled Time, and Status
- **Columns:** User Name, Car Name, Lead Source, Assigned Salesperson, Next Follow-up Date, Priority, and Status
- **Columns:** Car Name, Service Date, Service Type Name, Cost, and Status
- **Columns:** Car Name, Warranty Type, and Warranty Period
- **Columns:** Car Name, Insurance Company, Policy Number, Premium Amount, Coverage Type, and Renewal Date


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Car Dealership Integration Add-On serves as a centralized platform for automotive business management, enabling dealerships to monitor and optimize core performance indicators effectively. The Add-On unified dashboard delivers crucial insights into customer demographics, supplier networks, car acquisition, and sales activity, equipping teams with data-driven clarity to enhance operational efficiency. By streamlining processes such as product procurement, purchase orders, and sales management, it simplifies complex workflows and ensures seamless coordination of inventory and transactions. Additionally, real-time data visualizations enable dealerships to detect trends, adjust inventory levels promptly, and fine-tune financial performance, fueling adaptability and success within the dynamic automotive marketplace.

### How to Install the Add-On?

To Set Up the Car Dealership Add-On, you can follow this link: Setup Add-On.

### How to Use The Car Dealership Add-On?


#### Dashboard

- The Car Dealership Dashboard provides a clear, centralized overview of lead management and sales activity, enabling teams to monitor performance at a glance. The top summary cards highlight key metrics such as Total Leads, Converted Leads, Contacted Leads, and New Leads, giving instant visibility into the current sales pipeline. Below this, the Last 7 Days Leads section shows daily lead activity, helping managers track short-term trends, while the Finance Applications chart visually breaks down applications by status—Applied, Approved, Disbursed, and Rejected—supporting quick financial performance assessment.
- Further down, the dashboard focuses on operational efficiency and follow-ups. The Lead Status chart and Recent Leads list help teams understand lead distribution and stay updated on the latest customer interactions. Quick Actions allow fast access to core tasks like managing leads, viewing finances, and handling test drives, while the Priority Breakdown and Alerts sections ensure urgent and high-priority leads are not missed. Finally, the bottom summary cards for Total Cars, Total Finances, Approved Finances, and Test Drives provide a concise snapshot of inventory and sales activities, making the dashboard a well-managed, all-in-one control panel for dealership operations.

- **UI Screenshot:** `car-dealership-dash1.webp` — Car Dealership ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/car-dealership-dash/car-dealership-dash1.webp))

#### System Setup


##### Brands Manage

- The Manage Brands module allows you to create and manage vehicle brands in the system. To add a new brand, click the Create button at the top of the Brands page and enter the Brand Name. Save the record to add the brand to the system.
- On the Brands List page, all brands are displayed for easy management and reference. In the Actions column, you can click the Edit button to update existing brand information or the Delete button to remove a brand from the system.

- **UI Screenshot:** `car-dealership-dash2.webp` — Car Dealership ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/car-dealership-dash/car-dealership-dash2.webp))

##### Models Manage

- To create a new car model, click the Create button at the top of the Models page. Enter the Model Name and select the Brand from the dropdown list, which is fetched from the Brands module. Save the record to add the model to the system.
- On the Models List page, all car models are displayed in a table for easy reference and management. In the Actions column, you can click the Edit button to update an existing car model or the Delete button to remove the car model from the system.

- **UI Screenshot:** `car-dealership-dash3.webp` — Car Dealership ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/car-dealership-dash/car-dealership-dash3.webp))

##### Finance Partners Manage

- To create a new finance partner, click the Create button at the top of the Finance Partners page. Enter the Name, Interest Rate, and Contact Details. After filling in all required fields, click the Create button to save the finance partner.
- On the Finance Partners List page, all finance partners are displayed in a table with columns such as Name, Interest Rate, and Contact Details, making it easy to review partner information at a glance.
- In the Actions column, you can click the Edit button to update an existing finance partner or the Delete button to remove the finance partner from the system.

- **UI Screenshot:** `car-dealership-dash4.webp` — Car Dealership ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/car-dealership-dash/car-dealership-dash4.webp))

##### Service Types Manage

- To create a new service type, click the Create button at the top of the Service Types page. Enter the Service Type Name and Description, then save the record.
- On the Service Types List page, all service types are displayed in a table with columns such as Name and Description. This makes it easy to view and manage available service categories.
- In the Actions column, you can click the Edit button to update an existing service type or the Delete button to remove the service type from the system.

- **UI Screenshot:** `car-dealership-dash5.webp` — Car Dealership ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/car-dealership-dash/car-dealership-dash5.webp))

#### Manage Car Items

- To create a new car item, click the Create button at the top of the Manage Car Items page. In the first step, enter the basic details such as the Car Name, SKU (you can enter it manually or generate it automatically), and select the Tax from the dropdown, which is fetched from System Setup → Product & Service → Taxes. Next, choose the Category from the dropdown loaded from System Setup → Product & Service → Categories, and enter the Description. After filling in all required fields, click the Next button.
- In the second step, enter the Sale Price, Purchase Price, and Quantity, then select the Warehouse from the dropdown, which is fetched from the Warehouse module. Once all required fields are completed, click Next to proceed. In the third step, upload the Car Image and click Next to continue.
- In the final step, select the Brand from the dropdown loaded from System Setup → Manage Brands, and select the Model from System Setup → Manage Models. Enter the remaining car details, including Year, Color, Fuel Type, Transmission, Engine Capacity, Mileage, Showroom Location, Parking Slot, and Features. After completing all required information, click the Create button to save the car item.
- On the Car Items List page, all car items are displayed in a table with columns such as Image, Name, SKU, Sale Price, and Category. You can easily search and filter records to find specific car items.
- In the Actions column, use the Edit button to update an existing car item or the Delete button to remove a car item from the system.

- **UI Screenshot:** `car-dealership-dash6.webp` — Car Dealership ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/car-dealership-dash/car-dealership-dash6.webp))

#### Manage Test Drives

- To create a new test drive, click the Create button at the top of the Manage Test Drives page. In the creation form, select the Car from the dropdown list, which is fetched from the Car Items module. Then choose the Scheduled Date and Scheduled Time, and select the Status (Pending or Completed). After filling in all required fields, click the Create button to save the test drive record.
- On the Test Drives List page, all test drive records are displayed in a table with columns such as Car Name, Scheduled Date, Scheduled Time, and Status. You can use the search and filter options to quickly find specific test drive records.
- In the Actions column, you can click the Edit button to modify an existing test drive record or the Delete button to remove the test drive from the system.

- **UI Screenshot:** `car-dealership-dash7.webp` — Car Dealership ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/car-dealership-dash/car-dealership-dash7.webp))

#### Manage Leads

- To create a new lead, click the Create button at the top of the Manage Leads page. In the creation form, select the User from the dropdown list, which is fetched from the Users module. Next, select the Interested Car from the dropdown, loaded from the Car Items module, and enter the Lead Source.
- Then, select the Assigned Salesperson from the dropdown, which is fetched from the Staff Users module. Choose the Next Follow-up Date, select the Priority (High, Medium, or Low), and choose the Status (New, Contacted, Qualified, Lost, or Converted). Finally, enter the Customer Requirements and Lead Notes. After completing all required fields, click the Create button to save the lead.
- On the Leads List page, all leads are displayed in a table with columns such as User Name, Car Name, Lead Source, Assigned Salesperson, Next Follow-up Date, Priority, and Status. You can use the search and filter options to quickly find specific lead records.
- In the Actions column, you can click the View button to see the complete details of a lead, use the Edit button to update the lead information, or click the Delete button to remove the lead from the system.

- **UI Screenshot:** `car-dealership-dash8.webp` — Car Dealership ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/car-dealership-dash/car-dealership-dash8.webp))

#### Manage Service

- To create a new service, click the Create button at the top of the Manage Services page. In the creation form, select the Car from the dropdown list, which is fetched from the Car Items module. Next, choose the Service Type from the dropdown, loaded from System Setup → Service Types. Then select the Service Date, enter the Service Cost, choose the Status (Scheduled, In Progress, or Completed), and provide the Service Description. After completing all required fields, click the Create button to save the service record.
- On the Services List page, all service records are displayed in a table with columns such as Car Name, Service Date, Service Type Name, Cost, and Status. You can use the search and filter options to quickly find specific service records.
- In the Actions column, you can click the View button to see complete service details, use the Edit button to update the service information, or click the Delete button to remove the service record from the system.

- **UI Screenshot:** `car-dealership-dash9.webp` — Car Dealership ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/car-dealership-dash/car-dealership-dash9.webp))

#### Manage Warranties

- The Manage Warranties module helps you record and manage warranty details for vehicles. To create a new warranty, click the Create button at the top of the Manage Warranties page. In the creation form, select the Car from the dropdown list, which is fetched from the Car Items module. Then select the Warranty Type (Manufacturer or Extended) and choose the Warranty Period dates. Enter the Terms & Conditions and Coverage Details. After completing all required fields, click the Create button to save the warranty.
- On the Warranties List page, all warranty records are displayed in a table with columns such as Car Name, Warranty Type, and Warranty Period. You can use the search and filter options to quickly find specific warranty records.
- In the Actions column, you can click the View button to see complete warranty details, use the Edit button to update the warranty information, or click the Delete button to remove the warranty record from the system.

- **UI Screenshot:** `car-dealership-dash10.webp` — Car Dealership ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/car-dealership-dash/car-dealership-dash10.webp))

#### Manage Insurances

- To create a new insurance, click the “Create” button on top of the Manage Insurances page. First fill the required details, such as select the car from the dropdown is fetched from the car items module, select date of Renewal Date, entering the Insurance Company, Policy Number, and premium amount, select the Coverage Type (Comprehensive, Third-Party Liability, Collision Coverage, Personal Accident Cover) and entering the Coverage Details. After all required details fill click on the create button and save the insurance.
- On the list page, insurances are shown in a table with columns, Car Name, Insurance Company, Policy Number, Premium Amount, Coverage Type, and Renewal Date. You can search and filter using find the records in the Insurances list.
- In this action column you can click the view button, see all details of that particular insurance, and edit the button to modify the insurance record or the delete button to remove data from the system.

- **UI Screenshot:** `car-dealership-dash11.webp` — Car Dealership ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/car-dealership-dash/car-dealership-dash11.webp))

#### Manage Finances

- The Manage Insurances module allows you to record and manage insurance details for vehicles. To create a new insurance record, click the Create button at the top of the Manage Insurances page. In the creation form, select the Car from the dropdown list, which is fetched from the Car Items module. Then select the Renewal Date, enter the Insurance Company name, Policy Number, and Premium Amount.
- Next, choose the Coverage Type (Comprehensive, Third-Party Liability, Collision Coverage, or Personal Accident Cover) and enter the Coverage Details. After completing all required fields, click the Create button to save the insurance record.
- On the Insurances List page, all insurance records are displayed in a table with columns such as Car Name, Insurance Company, Policy Number, Premium Amount, Coverage Type, and Renewal Date. You can use the search and filter options to quickly find specific insurance records.
- In the Actions column, you can click the View button to see complete insurance details, use the Edit button to update the insurance information, or click the Delete button to remove the insurance record from the system.

- **UI Screenshot:** `car-dealership-dash12.webp` — Car Dealership ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/car-dealership-dash/car-dealership-dash12.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (12 screenshots)

> [!TIP]
> **Visual UX Review:** Supported by 8 product visuals and 12 documentation screenshots (last updated in v6.4), the interface combines a lead-focused Dealership Dashboard (KPI cards, Lead Status chart, Recent Leads) with a guided 3-step vehicle creation wizard and clean filterable tables across Test Drives, Leads, Services, Warranties, Insurances, and Finances. Note that the Manage Finances documentation section currently mirrors Insurance coverage copy—signaling a gap where finance loan-contract UI depth lags behind Finance Partner setup.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Dashboard | `car-dealership-dash1.webp` | Car Dealership | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/car-dealership-dash/car-dealership-dash1.webp) |
| 2 | Brands Manage | `car-dealership-dash2.webp` | Car Dealership | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/car-dealership-dash/car-dealership-dash2.webp) |
| 3 | Models Manage | `car-dealership-dash3.webp` | Car Dealership | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/car-dealership-dash/car-dealership-dash3.webp) |
| 4 | Finance Partners Manage | `car-dealership-dash4.webp` | Car Dealership | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/car-dealership-dash/car-dealership-dash4.webp) |
| 5 | Service Types Manage | `car-dealership-dash5.webp` | Car Dealership | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/car-dealership-dash/car-dealership-dash5.webp) |
| 6 | Manage Car Items | `car-dealership-dash6.webp` | Car Dealership | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/car-dealership-dash/car-dealership-dash6.webp) |
| 7 | Manage Test Drives | `car-dealership-dash7.webp` | Car Dealership | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/car-dealership-dash/car-dealership-dash7.webp) |
| 8 | Manage Leads | `car-dealership-dash8.webp` | Car Dealership | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/car-dealership-dash/car-dealership-dash8.webp) |
| 9 | Manage Service | `car-dealership-dash9.webp` | Car Dealership | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/car-dealership-dash/car-dealership-dash9.webp) |
| 10 | Manage Warranties | `car-dealership-dash10.webp` | Car Dealership | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/car-dealership-dash/car-dealership-dash10.webp) |
| 11 | Manage Insurances | `car-dealership-dash11.webp` | Car Dealership | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/car-dealership-dash/car-dealership-dash11.webp) |
| 12 | Manage Finances | `car-dealership-dash12.webp` | Car Dealership | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/car-dealership-dash/car-dealership-dash12.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 20 February 2024 | **Last Update:** 11 February 2026
- **Tracked Releases in Master Changelog:** 2
- **v6.4** (June 11th 2025) [Updated]: Add-on : Car Dealership Updated
- **v3.6** (February 26th 2024) [Added]: Add-on : Car Dealership Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Implement Dedicated Deal/Loan Financing Calculator & Automated Trade-In Valuation

Replace the placeholder/duplicated Manage Finances flow with a true vehicle financing workbench linking System Setup Finance Partners' Interest Rates to down payments, EMI loan schedules, trade-in vehicle equity deductions, and automated Sales Invoice generation with stock deduction.

### 6.2 [Security & Compliance] Driver's License Verification & Conflict-Free Test-Drive Time-Slot Locking

Require uploaded driver's license capture and digital liability waiver sign-off before confirming a Test Drive, and prevent double-booking the same demo VIN/SKU in overlapping Scheduled Date/Time slots.

### 6.3 [UX & UI] VIN-Level Vehicle Unit Tracking, Public Showroom Catalog & v8.x RTL Upgrade

Track individual vehicles by unique VIN/Chassis Number (instead of generic SKU stock quantities) with multi-photo galleries and a public inventory website, while upgrading the module to the latest v8.x responsive/RTL baseline.

### 6.4 [Master HRMS Integration] Salesperson Front-End/F&I Gross Commission Sync & Service Tech Rostering

Connect Assigned Salespersons to Master HRMS employee profiles so vehicle front-end gross margin (Sale Price minus Purchase Price) plus F&I Insurance/Warranty penetration automatically calculate dealership sales commissions for payroll.
