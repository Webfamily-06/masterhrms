# Agriculture Management — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/agriculture-managemet-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Agriculture Management – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage crops, farm activities, and harvest records in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/agriculture-managemet-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=AgricultureManagement |
| **Documented Sections** | 32 |
| **Documentation Word Count** | 3912 words |
| **Embedded Workflow Screenshots** | 25 images |
| **Cross-Module References** | Account, Project, Projects, Sales, Inventory, Invoice, Contract, System Setup, Workflow |
| **Detected UI Actions** | Create, Edit, Delete, Search, Export, View, List View, Kanban, Schedule |

---

## 2. End-to-End Functional Flow Explanation

Agribusiness admins configure the 9 System Setup tables (Cycles, Season Types, Claim Types, Contract Types), build the organizational hierarchy (Departments, Offices, coded Canals), and register Fleet vehicles, Equipment, reusable Agricultural Processes, and Service Products. Managers onboard Farmers (recording Total vs. Cultivated Area tied to an Office) and define seasonal Crops bound to fleets and equipment. Active field work launches as Cultivation projects moving along a status progress bar (`Draft -> Confirm -> Process -> Invoice -> Cancel`), drilling down into Processes and drag-and-drop Kanban Tasks (`Draft`, `Open`, `Process`, `Finish`, `Hold`) that log labor hours and completion percentages. Field Activities attach priced Services, completed cultivations record graded Harvest yields, warehouses monitor seed/fertilizer Inventory against Reorder Levels, and cooperative agreements are governed under Contract Management.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Setup Cycles, Seasons, Departments, Offices, Canals & Fleets"] --> B["Register Farmers (Land Area) & Seasonal Crops"]
  B --> C["Create Cultivation Project (Draft, Confirm, Process, Invoice)"]
  C --> D["Execute Process Tasks on 5-Stage Kanban Board (Hours & % Progress)"]
  D --> E["Log Crop Activities, Priced Services & Weather/Pest Compliance"]
  E --> F["Record Graded Harvest Yields & Monitor Inventory Reorder Levels"]
  F --> G["Manage Farmer Contracts, Invoices & Exportable Operational Data"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Cultivation Lifecycle Progression | Farm manager opens Cultivation Detail Page and advances status across Draft, Confirm, Process, Invoice, or Cancel | Updates cultivation workflow progress bar state and maintains linked count badges for child Processes | Reflects active stage visually along the progress bar and enables direct drill-down into associated Processes and billing |
| Kanban Task Drag-and-Drop & Progress Tracking | Agronomist toggles Cultivation Process Tasks to Kanban View and drags a task card across Draft, Open, Process, Finish, or Hold | Updates task workflow stage while preserving hours spent and 0-100% progress bar metrics | Re-renders the 5-column Kanban board instantaneously and rolls up completed task counts to the parent Process Detail view |
| Crop-to-Resource & Activity Service Binding | Planner creates a Crop selecting Season, Cycle, Fleet, and Equipment, or adds priced Services inside an Activity Detail page | Validates relational links across System Setup and Resources tables and computes Service Total Price from QTY, UOM, and Unit Price | Populates exportable Crops, Activities, and Services tables with full seasonal and cost traceability |
| Harvest Grading & Inventory Reorder Tracking | Supervisor logs a Harvest Record tied to a Cultivation or updates Inventory stock quantities | Stores harvested Quantity and Quality Grade per cultivation or compares available inventory quantity against configured Reorder Level | Records traceable seasonal yields in Harvest Records and surfaces restock needs via Last Restocked Date and Reorder Level columns |


### Documented Data Table Schemas
- **Columns:** No, Name, Capacity, Status, Price, and Quantity
- **Columns:** No, Name, Hours, and Description
- **Columns:** No, Name, Quantity, and Price
- **Columns:** No, Name, and Description
- **Columns:** No, Name, and Department
- **Columns:** No, Name, Code, and Office Name
- **Columns:** No, Name, Sales Price, and Purchase Price
- **Columns:** No, Name, Agriculture Date, Harvest Date, Quantity, Price, and Unit
- **Columns:** No, Name, and Email
- **Columns:** No, Name, Farmer Name, Department, and Office
- **Columns:** Name, Crop, Agriculture Date, Harvest Date, and Agri Season, with options to add, delete, search, or paginate through activities
- **Columns:** No, Title, Process Name, Hours Spent, Progress (with progress bar), and Stage (with colored badges)
- **Columns:** No, Name, Crop, Agriculture Date, Harvest Date, and Agri Season Name
- **Columns:** No, Name, QTY, UOM, Unit Price, and Total Price
- **Columns:** No, Name, Cultivation, Harvest Date, Quantity, and Quality Grade


### Documented Lifecycle & Status Transitions
- Status from the available options: Functioning or Nonfunctional to indicate the current operational state
- Status from the available options: Active or Inactive to indicate the current state of the contract
- Status from the available options: Active or Inactive to indicate the current state of the loan
- Status from the available options: Active or Inactive to indicate whether the irrigation system is currently ope
- Status from the available options: Active or Inactive to indicate the current state of the compliance requiremen

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Agriculture Management software is a comprehensive platform designed to help agricultural organizations, farms, and farming cooperatives manage their entire agricultural operations efficiently. This system provides complete control over farming activities from initial setup to final harvest, including crop management, resource allocation, equipment tracking, and financial planning. The software supports multiple aspects of agricultural management, including fleet and equipment management, cultivation planning, activity tracking, inventory control, contract management, loan processing, pest control, weather monitoring, soil analysis, irrigation systems, research projects, and compliance reporting. Whether you’re managing a small farm or a large agricultural cooperative, this software provides all the tools needed to optimize productivity, track resources, monitor crop health, and ensure regulatory compliance while maintaining detailed records of all agricultural activities.

### How To Install The Add-On?

To Set Up the Agriculture Management Add-On, you can follow this link: Setup Add-On.

### How to Use The Agriculture Management Add-On?


#### System Setup

- The System Setup section contains nine foundational configuration menus that must be established before using other parts of the agriculture management system. These setup menus provide the basic data categories and types that will be used throughout the system.
- To create a new Claim Type, click the “Create” button at the top of the Claim Type page. Enter the Claim Type Name that will be used to categorize different types of claims in the system. The list page shows all claim types in a table with the Claim Type Name column. Available actions include Edit to modify existing claim types and Delete to remove claim types that are no longer needed.
- To add a new Cycle, click the “Create” button on the cycles page. Enter the Cycle’s Name that represents different agricultural cycles used in your operations. The list page displays all cycles with the Cycles Name column. You can edit existing cycles or delete cycles that are no longer applicable.
- To create a new Season Type, click the “Create” button on the season type page. Enter the Season Type Name to define different seasonal periods for agricultural activities. The list page shows all season types with the Season Type Name column. Available actions are Edit to modify season types and Delete to remove unused season types.
- To add a new Contract Type, click the “Create” button on the Contract Type page. Enter the Contract Type Name to categorize different types of contracts used in agricultural operations. The list page displays all contract types with the Contract Type Name column. You can edit existing contract types or delete contract types that are no longer needed.
- To create a new Loan Type, click the “Create” button on the loan type page. Enter the Loan Type Name to define different categories of agricultural loans. The list page shows all loan types with the Loan Type Name column. Available actions include Edit to modify loan types and Delete to remove loan types that are no longer used.
- To create a new Category, click the “Create” button on the category page. Enter the Category Name to define various classifications used within the system. The list page displays all categories with the Category Name column. Available actions include Edit to modify existing categories and Delete to remove categories that are no longer required.
- To add a new Nutrient Content, click the “Create” button on the nutrient content page. Enter the Nutrient Content Name to represent different nutrient compositions used in agricultural practices. The list page shows all nutrient contents with the Nutrient Content Name column. You can edit existing nutrient contents or delete those that are no longer needed.
- To create a new Pest Type, click the “Create” button on the Pest Type page. Enter the Pest Type Name to categorize different types of pests affecting crops. The list page displays all pest types with the Pest Type Name column. Available actions are Edit to update existing pest types and Delete to remove unused ones.
- To add a new Irrigation Systems Type, click the “Create” button on the Irrigation Systems Type page. Enter the Irrigation Systems Type Name to define different irrigation methods used in farming operations. The list page shows all irrigation system types with the Irrigation Systems Type Name column. You can edit existing irrigation system types or delete those that are no longer applicable.

- **UI Screenshot:** `agriculture-management-dash1.webp` — agriculture management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash1.webp))

#### Resources


##### Fleet Management

- To create a new fleet entry, click the “Create” button at the top of the fleet page. Enter the Fleet Name to identify the specific vehicle or machinery.
- Fill in the Capacity to specify the operational capacity of the fleet item. Select the Status from the available options: Functioning or Nonfunctional to indicate the current operational state. Enter the Price for the fleet item and specify the Quantity of items available.
- The list page shows all fleet items with columns for No, Name, Capacity, Status, Price, and Quantity. Use the Search button to find specific fleet items and the Export button to download fleet data. Available actions include Show to view detailed fleet information, Edit to modify fleet details, and Delete to remove fleet items from the system.

- **UI Screenshot:** `agriculture-management-dash2.webp` — agriculture management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash2.webp))

##### Process Management

- To add a new process, click the “Create” button on the process page. Enter the Name of the agricultural process you want to define. Fill in the Hours required to complete this process. Add a Description that explains the details and steps involved in this process.
- The list page displays all processes with columns for No, Name, Hours, and Description. Use the Search button to locate specific processes and the Export button to download process information.
- Available actions include View to see complete process details, Edit to modify process information, and Delete to remove processes that are no longer used.

- **UI Screenshot:** `agriculture-management-dash3.webp` — agriculture management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash3.webp))

##### Equipment Management

- To create a new equipment entry, click the “Create” button at the top of the equipment page. Enter the Name of the equipment to clearly identify the item. Specify the Quantity of equipment units available. Enter the Price for the equipment.
- The list page shows all equipment with columns for No, Name, Quantity, and Price. Use the Search button to find specific equipment and the Export button to download equipment data. Available actions include View to see detailed equipment information, Edit to modify equipment details, and Delete to remove equipment entries from the system.

- **UI Screenshot:** `agriculture-management-dash4.webp` — agriculture management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash4.webp))

#### Organization


##### Department Management

- To add a new department, click the “Create” button on the department page. Enter the Name of the department to identify the organizational unit. Add a Description that explains the department’s role and responsibilities within the agricultural organization.
- The list page displays all departments with columns for No, Name, and Description. Use the Search button to locate specific departments and the Export button to download department information. Available actions include Edit to modify department details and Delete to remove departments that are no longer needed.

- **UI Screenshot:** `agriculture-management-dash5.webp` — agriculture management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash5.webp))

##### Office Management

- To create a new office, click the “Create” button at the top of the office page. Enter the Name of the office to identify the specific location or branch. Select the Department from the dropdown menu that corresponds to the Department menu you previously set up. This connection ensures that each office is properly assigned to an organizational department.
- The list page displays all offices with columns for No, Name, and Department. Use the Search button to locate specific offices and the Export button to download office information. Available actions include Edit to modify office details and Delete to remove offices that are no longer needed.

- **UI Screenshot:** `agriculture-management-dash6.webp` — agriculture management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash6.webp))

##### Canal Management

- To add a new canal, click the “Create” button on the canal page. Enter the Name of the canal for identification purposes. Fill in the Code that represents the canal’s unique identifier or reference number. Select the Office from the dropdown menu that connects to the Office menu, linking each canal to a specific office location.
- The list page shows all canals with columns for No, Name, Code, and Office Name. Use the Search button to find specific canals and the Export button to download canal data. Available actions include Edit to modify canal information and Delete to remove canals from the system.

- **UI Screenshot:** `agriculture-management-dash7.webp` — agriculture management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash7.webp))

#### Service Product Management

- To create a new service product, click the “Create” button at the top of the service product page. Enter the Name of the service product to clearly identify what service or product is being offered.
- Fill in the Sales Price which represents the price at which the product or service is sold to customers. Enter the Purchase Price which is the cost at which the product or service is acquired.
- The list page displays all service products with columns for No, Name, Sales Price, and Purchase Price. Use the Search button to locate specific service products and the Export button to download service product information. Available actions include Edit to modify service product details and Delete to remove service products that are no longer offered.

- **UI Screenshot:** `agriculture-management-dash8.webp` — agriculture management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash8.webp))

#### Operations


##### Crop Management

- To add a new crop, click the “Create” button on the crop page. Enter the Name of the crop you want to manage. Specify the Quantity of the crop and enter the Price per unit. Fill in the Unit of measurement for the crop. Set the Agriculture Date when the crop was planted and the Harvest Date when it was or will be harvested.
- Select the Season type from the dropdown menu which connects to the Season Type menu from System Setup. Choose the Cycles from the dropdown that connects to the Cycles menu from System Setup.
- Select the Fleets from the dropdown connecting to the Fleet menu to assign machinery or vehicles to this crop. Choose Equipment from the dropdown connecting to the Equipment menu to assign the necessary tools. Select Processes from the dropdown connecting to the Process menu to define the agricultural processes involved.
- The list page shows all crops with columns for No, Name, Agriculture Date, Harvest Date, Quantity, Price, and Unit. Use the Search button to find specific crops and the Export button to download crop data. Available actions include View to see complete crop details, Edit to modify crop information, and Delete to remove crops from the system.

- **UI Screenshot:** `agriculture-management-dash9.webp` — agriculture management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash9.webp))

##### Farmer Management

- To create a new user, click the “Create” button at the top of the farmer page. Enter the Name of the farmer and their Email address. Set a Password for the farmer’s account and fill in their Phone number.
- Select the Department from the dropdown menu that connects to the Department menu. Choose the Office from the dropdown connecting to the Office menu to assign the farmer to a specific location.
- Enter the Total Area that the farmer is responsible for managing and specify the Cultivated Area that represents the area currently under cultivation. Note that this menu displays all records where the user type is “farmer”, focusing specifically on agricultural farmers within the system.
- The list page displays all farmer users with columns for No, Name, and Email. Use the Search button to locate a specific farmer.
- Available actions include View to see complete farmer details, Edit to modify user information, and Delete to remove users from the system.

- **UI Screenshot:** `agriculture-management-dash10.webp` — agriculture management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash10.webp))

##### Cultivation Management

- To create a new cultivation record, click the “Create” button at the top of the cultivation page. Enter the Name of the cultivation project to identify the specific farming activity. Select the Farmer from the dropdown menu which connects to the User menu and shows only users where the user type is “farmer”. Choose the Agriculture Cycle from the dropdown connecting to the Cycles menu from System Setup.
- Select the Department from the dropdown which connects to the Department menu and choose the Office from the dropdown connecting to the Office menu to specify the organizational structure. Enter the Area measurement for the cultivation project.
- The list page displays all cultivation records with columns for No, Name, Farmer Name, Department, and Office. Use the Search button to find specific cultivation projects and the Export button to download cultivation data.
- Available actions include Edit to modify cultivation information, and Delete to remove cultivation records from the system and View which opens the Cultivation Detail page.

- **UI Screenshot:** `agriculture-management-dash11.webp` — agriculture management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash11.webp))

##### Cultivation Detail Page

- The cultivation detail page provides comprehensive information and workflow management through status transitions shown in the progress bar: Draft , Confirm, Process, Invoice, Cancelled.
- The page displays cultivation details, including name, agriculture cycle, farmer, department, office, and area. The “Processes” button shows the count of associated processes—click to view and manage them. The activities table lists all cultivation activities with columns for Name, Crop, Agriculture Date, Harvest Date, and Agri Season, with options to add, delete, search, or paginate through activities.

- **UI Screenshot:** `agriculture-management-dash12.webp` — agriculture management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash12.webp))

##### Process Detail Page

- The process detail page displays process information including name, farmer, cultivation, start date, and end date. The “Tasks” button shows the task count—click to view and manage tasks in List View or Kanban View.

- **UI Screenshot:** `agriculture-management-dash13.webp` — agriculture management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash13.webp))

##### Cultivation Process Tasks

- Tasks can be managed in two view modes toggle between List View and Kanban View using the view mode button. Tasks progress through five stages: Draft , Open , Process , Finish , Hold.
- List View: Click “Add” to create a task. Enter the title, select the process, specify hours spent, set progress (0-100%), and choose the stage. The task list shows columns for No, Title, Process Name, Hours Spent, Progress (with progress bar), and Stage (with colored badges). Search for tasks or use Edit and Delete actions as needed.
- Kanban View: The board displays five columns: Draft, Open, Process, Finish, and Hold. Each task card shows title, process name, hours spent, and a progress bar. Drag and drop cards between columns to update stage status, or click cards to Edit or Delete tasks.

- **UI Screenshot:** `agriculture-management-dash14.webp` — agriculture management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash14.webp))

##### Activities Management

- To add a new activity, click the “Create” button on the activities page. Enter the Name of the agricultural activity you want to track. Select the Crop from the dropdown menu which connects to the Crop menu to link the activity to a specific crop. Select the season type from the system setup to specify the seasonal timing for the activity.
- The list page shows all activities with columns for No, Name, Crop, Agriculture Date, Harvest Date, and Agri Season Name. Use the Search button to locate specific activities and the Export button to download activity information.
- Available actions include View which opens the Activities Detail page where you can see a Services list table. This table includes an Add button to add new services related to the activity and a delete button to remove services from the list. Other available actions are Edit to modify activity details and Delete to remove activities from the system.

- **UI Screenshot:** `agriculture-management-dash15.webp` — agriculture management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash15.webp))

##### Services Management

- To create a new service, click the “Create” button at the top of the services page. Enter the Name of the service being provided. Select the Activity from the dropdown menu that connects to the Activities menu to link the service to a specific agricultural activity. Fill in the QTY (quantity) of the service and specify the UOM (Unit of Measure).
- Enter the Unit Price for the service and the Total Price which represents the complete cost for the service quantity provided.
- The list page displays all services with columns for No, Name, QTY, UOM, Unit Price, and Total Price. Use the Search button to find specific services and the Export button to download service data. Available actions include Edit to modify service information and Delete to remove services from the system.

- **UI Screenshot:** `agriculture-management-dash16.webp` — agriculture management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash16.webp))

##### Harvest Records

- Click the “Add” button to create a new harvest record. Enter the harvest name and select the cultivation from the dropdown (populated from Cultivation module). Set the harvest date using the date picker, specify the quantity harvested, and select the quality grade. Enter the storage location and add any relevant notes.
- The harvest records list page shows all records with columns for No, Name, Cultivation, Harvest Date, Quantity, and Quality Grade. You can search for specific harvest records using the search button at the top. For each record, use Edit to update information or Delete to remove the record as needed.

- **UI Screenshot:** `agriculture-management-dash17.webp` — agriculture management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash17.webp))

#### Inventory Management

- To add a new inventory item, click the “Create” button on the inventory management page. Enter the Name of the inventory item to clearly identify what is being tracked. Select the Category from the dropdown menu that connects to the Category menu from System Setup to properly categorize the inventory item.
- Fill in the Quantity currently available in inventory and specify the Unit of measurement. Enter the Reorder Level, which indicates when new stock should be ordered. Set the Last Restocked Date to track when inventory was last replenished.
- The list page shows all inventory items with columns for No, Name, Category, Quantity, Unit, Reorder Level, and Last Restocked Date.
- Use the Search button to locate specific inventory items and the Export button to download inventory information. Available actions include Edit to modify inventory details and Delete to remove inventory items from the system.

- **UI Screenshot:** `agriculture-management-dash18.webp` — agriculture management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash18.webp))

#### Contract Management

- To create a new contract, click the “Create” button at the top of the contract page. Select the Contract Type from the dropdown menu which connects to the Contract Type menu from System Setup to categorize the agreement. Set the Start Date when the contract begins and the End Date when it expires.
- Choose the Status from the available options: Active or Inactive to indicate the current state of the contract. Fill in the Parties Involved to identify who is participating in the contract. Add the Terms that outline the specific conditions and agreements of the contract.
- The list page displays all contracts with columns for No, Contract Type, Start Date, End Date, and Status. Use the Search button to find specific contracts and the Export button to download contract data.
- Available actions include Show to view complete contract details, Edit to modify contract information, and Delete to remove contracts from the system.

- **UI Screenshot:** `agriculture-management-dash19.webp` — agriculture management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash19.webp))

#### Loan Management

- To create a new loan record, click the “Create” button at the top of the loan page. Select the Loan Type from the dropdown menu, which connects to the Loan Type menu from System Setup to categorize the loan appropriately.
- Enter the Amount of the loan being processed and fill in the Interest Rate that applies to this loan.
- Add the Repayment Schedule details that outline how the loan will be repaid. Select the Status from the available options: Active or Inactive to indicate the current state of the loan.
- The list page displays all loans with columns for No, Loan Type, Amount, Interest Rate, Repayment Schedule, and Status.
- Use the Search button to find specific loans and the Export button to download loan information. Available actions include Edit to modify loan details and Delete to remove loan records from the system.

- **UI Screenshot:** `agriculture-management-dash20.webp` — agriculture management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash20.webp))

#### Monitoring


##### Pests and Diseases Management

- To add a new pest or disease record, click the “Create” button on the pests and diseases page. Enter the Name of the pest or disease to clearly identify the threat.
- Select the Pest Type from the dropdown menu which connects to the Pests Type menu from System Setup to categorize the pest or disease properly.
- Fill in the Affected Crops to specify which crops are impacted by this pest or disease. Add the Symptoms that help identify the presence of this pest or disease. Enter the Control Measures that describe how to treat or prevent this pest or disease.
- The list page shows all pest and disease records with columns for No, Name, Pest Type, and Control Measures. Use the Search button to locate specific pests or diseases and the Export button to download pest and disease information.
- Available actions include Show to view complete pest or disease details, Edit to modify the information, and Delete to remove records from the system.

- **UI Screenshot:** `agriculture-management-dash21.webp` — agriculture management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash21.webp))

##### Weather Data Management

- To create a new weather data entry, click the “Create” button at the top of the weather data page. Set the Date for the weather record you want to add. Enter the Temperature in degrees Celsius to record the daily temperature. Select Rainfall from the Yes or No options to indicate whether there was precipitation.
- Fill in the Humidity percentage to record the moisture level in the air. Enter the Wind Speed measurement and add the Forecast information that provides weather predictions or additional observations.
- The list page displays all weather data with columns for No, Date, Temperature, Rainfall, Humidity, and Wind Speed. Use the Search button to find specific weather records and the Export button to download weather information.
- Available actions include Show to view complete weather details, Edit to modify weather data, and Delete to remove weather records from the system.

- **UI Screenshot:** `agriculture-management-dash22.webp` — agriculture management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash22.webp))

##### Soil Analysis Management

- To add a new soil analysis record, click the “Create” button on the soil analysis page. Set the Sample Date when the soil sample was taken for analysis. Enter the PH Level measurement that indicates the acidity or alkalinity of the soil.
- Select the Nutrient Content from the dropdown menu which connects to the Nutrient Content menu from System Setup to specify the nutrients found in the soil.
- Fill in the Location where the soil sample was collected. Add the Recommendations that provide guidance based on the soil analysis results for improving soil quality or crop production.
- The list page shows all soil analysis records with columns for No, Sample Date, PH Level, and Nutrient Content. Use the Search button to locate specific soil analysis records and the Export button to download soil analysis information.
- Available actions include Show to view complete soil analysis details, Edit to modify the analysis data, and Delete to remove soil analysis records from the system.

- **UI Screenshot:** `agriculture-management-dash23.webp` — agriculture management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash23.webp))

##### Irrigation Systems Management

- To create a new irrigation system record, click the “Create” button at the top of the irrigation systems page. Select the System Type from the dropdown menu which connects to the Irrigation Systems Type menu from System Setup to categorize the irrigation system properly. Enter the Capacity of the irrigation system to specify its operational capability.
- Choose the Status from the available options: Active or Inactive to indicate whether the irrigation system is currently operational. Fill in the Water Source that supplies water to the irrigation system. Add the Location where the irrigation system is installed or operates.
- The list page displays all irrigation systems with columns for No, System Type, Capacity, and Status. Use the Search button to find specific irrigation systems and the Export button to download irrigation system information.
- Available actions include Show to view complete irrigation system details, Edit to modify system information, and Delete to remove irrigation system records from the system.

- **UI Screenshot:** `agriculture-management-dash24.webp` — agriculture management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash24.webp))

#### Compliance and Reporting Management

- To add a new compliance record, click the “Create” button on the compliance and reporting page. Enter the Compliance Type to specify what type of regulatory or compliance requirement is being tracked. Set the Due Date when the compliance requirement must be completed or reviewed.
- Select the Related Department from the dropdown menu which connects to the Department menu to assign responsibility for the compliance activity.
- Choose the Status from the available options: Active or Inactive to indicate the current state of the compliance requirement. Add a Description that provides detailed information about the compliance requirement, its purpose, and any specific instructions or guidelines.
- The list page shows all compliance and reporting records with columns for No, Compliance Type, Related Department, Status, and Due Date.
- Use the Search button to locate specific compliance records and the Export button to download compliance and reporting information. Available actions include Show to view complete compliance details, Edit to modify compliance information, and Delete to remove compliance records from the system.

- **UI Screenshot:** `agriculture-management-dash25.webp` — agriculture management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash25.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (25 screenshots)

> [!TIP]
> **Visual UX Review:** Documented across 8 product visuals and 25 detailed guide screenshots (note: has not yet received the late-2026 v8.x RTL refresh seen on peer modules), the Agriculture UI organizes vast cooperative data into clean sidebar groups: System Setup, Resources, Organization, Operations, Inventory, and Contracts. Visually, the standout screens are the Cultivation Detail workflow progress bar and the 5-column Kanban board with inline task progress bars and universal Export buttons on every list table.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | System Setup | `agriculture-management-dash1.webp` | agriculture management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash1.webp) |
| 2 | Fleet Management | `agriculture-management-dash2.webp` | agriculture management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash2.webp) |
| 3 | Process Management | `agriculture-management-dash3.webp` | agriculture management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash3.webp) |
| 4 | Equipment Management | `agriculture-management-dash4.webp` | agriculture management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash4.webp) |
| 5 | Department Management | `agriculture-management-dash5.webp` | agriculture management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash5.webp) |
| 6 | Office Management | `agriculture-management-dash6.webp` | agriculture management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash6.webp) |
| 7 | Canal Management | `agriculture-management-dash7.webp` | agriculture management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash7.webp) |
| 8 | Service Product Management | `agriculture-management-dash8.webp` | agriculture management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash8.webp) |
| 9 | Crop Management | `agriculture-management-dash9.webp` | agriculture management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash9.webp) |
| 10 | Farmer Management | `agriculture-management-dash10.webp` | agriculture management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash10.webp) |
| 11 | Cultivation Management | `agriculture-management-dash11.webp` | agriculture management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash11.webp) |
| 12 | Cultivation Detail Page | `agriculture-management-dash12.webp` | agriculture management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash12.webp) |
| 13 | Process Detail Page | `agriculture-management-dash13.webp` | agriculture management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash13.webp) |
| 14 | Cultivation Process Tasks | `agriculture-management-dash14.webp` | agriculture management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash14.webp) |
| 15 | Activities Management | `agriculture-management-dash15.webp` | agriculture management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash15.webp) |
| 16 | Services Management | `agriculture-management-dash16.webp` | agriculture management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash16.webp) |
| 17 | Harvest Records | `agriculture-management-dash17.webp` | agriculture management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash17.webp) |
| 18 | Inventory Management | `agriculture-management-dash18.webp` | agriculture management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash18.webp) |
| 19 | Contract Management | `agriculture-management-dash19.webp` | agriculture management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash19.webp) |
| 20 | Loan Management | `agriculture-management-dash20.webp` | agriculture management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash20.webp) |
| 21 | Pests and Diseases Management | `agriculture-management-dash21.webp` | agriculture management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash21.webp) |
| 22 | Weather Data Management | `agriculture-management-dash22.webp` | agriculture management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash22.webp) |
| 23 | Soil Analysis Management | `agriculture-management-dash23.webp` | agriculture management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash23.webp) |
| 24 | Irrigation Systems Management | `agriculture-management-dash24.webp` | agriculture management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash24.webp) |
| 25 | Compliance and Reporting Management | `agriculture-management-dash25.webp` | agriculture management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/agriculture-management-dash/agriculture-management-dash25.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 01 February 2024 | **Last Update:** 16 February 2026
- **Tracked Releases in Master Changelog:** 2
- **v6.5** (July 14th 2025) [Updated]: Add-on : Agriculture Management Updated
- **v3.4** (January 31st 2024) [Added]: Add-on : Agriculture Management Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [UX & UI] Executive Agribusiness Dashboard, GIS Field Boundary Maps & v8.x Responsive/RTL Parity

Add a missing Agriculture Executive Dashboard summarizing total cultivated acreage, yield-per-hectare by crop/season, and active harvest forecasts, embed GeoJSON/GIS parcel maps for Farmer Cultivated Areas, and upgrade the module to the latest v8.x responsive/RTL standard.

### 6.2 [Workflow & Automation] Automated Seed/Fertilizer Inventory Deduction & Harvest-to-Sales Stock Receipt

Automatically deduct agricultural inputs (seeds, fertilizers, pesticides) from Inventory when linked Cultivation Tasks or Services execute, emit low-stock Reorder Level alerts, and push graded Harvest quantities directly into sellable Inventory lots.

### 6.3 [Architecture & API] IoT Weather Station, Soil Moisture Telemetry & Irrigation Canal Automation

Integrate external weather-forecast and IoT soil-sensor APIs to auto-populate weather/soil reports and trigger automated irrigation scheduling across Active Irrigation Canals.

### 6.4 [Master HRMS Integration] Seasonal Farmhand Onboarding, Piece-Rate Harvest Payroll & Task Hour Sync

Connect Farmers and field crews to Master HRMS seasonal worker profiles so hours logged on Cultivation Process Tasks and graded Harvest output quantities flow seamlessly into piece-rate or hourly farm payroll.
