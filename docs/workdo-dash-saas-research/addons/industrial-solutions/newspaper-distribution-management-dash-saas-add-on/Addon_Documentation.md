# Newspaper Distribution Management — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/newspaper-distribution-management-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Newspaper Distribution Management – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage newspaper deliveries and subscriptions in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/newspaper-distribution-management-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Newspaper |
| **Documented Sections** | 26 |
| **Documentation Word Count** | 3795 words |
| **Embedded Workflow Screenshots** | 21 images |
| **Cross-Module References** | Account, Sales, System Setup, Workflow |
| **Detected UI Actions** | Create, Edit, Delete, Search, View, Publish, Approve, Reject |

---

## 2. End-to-End Functional Flow Explanation

Setup begins in System Setup by establishing Article Categories, Newspaper Variants, Newspaper Types, Journalist Types, Taxes, and priced millimeter Ad Sizes, followed by onboarding Distribution Centers, auto-coded Newspaper Agents, and auto-coded News Journalists. Daily publishing starts in Manage Newspapers (defining each dated edition's Type, Variant, Quantity, Cost/Sales Price, Pages, and Tax), while newsroom reporters draft and publish stories in Manage Articles and ad reps schedule placements in Manage Advertisements. Circulation control moves to Manage Allocations where choosing a Date dynamically loads that date's editions for controlled quantity assignment to Distribution Centers. Field revenue executes via Manage Newspaper Sales (selecting a Distribution Center filters allocated editions, surfaces real-time Available Qty, and calculates Totals automatically) and via Subscription Plans -> Manage Subscribers -> Manage Subscriptions (auto-calculating End Date and Price from Start Date). All activities roll up into the Company, Agent, and Journalist dashboards.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Setup Categories, Variants, Taxes & Millimeter Ad Sizes"] --> B["Register Centers, Agents, Journalists & Dated Newspapers"]
  B --> C["Author Draft/Published Articles & Book Advertisements"]
  B --> D["Allocate Dated Newspaper Stock to Distribution Centers"]
  D --> E["Record Agent Newspaper Sales (Live Available Qty Check)"]
  B --> F["Define Plans & Enroll Subscribers (Auto End Date & Price)"]
  E --> G["Track Payment Status (Pending/Cleared/Cancelled)"]
  F --> G
  G --> H["Refresh Company, Agent & Journalist Dashboards"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Date-Scoped Stock Allocation | Circulation Admin picks a Date first inside Manage Allocations and assigns edition Quantity to a Distribution Center | Filters the Newspaper dropdown strictly to editions published on the selected Date and validates allocated quantity against edition print stock | Creates the center allocation record (with inline Create Newspaper fallback link) and makes stock available for center-level sales |
| Center-Scoped Newspaper Sale & Stock Calculation | Agent or Admin selects a Distribution Center, Newspaper, Sales Date, and Quantity in Newspaper Sales | Restricts Newspaper dropdown to editions allocated to that center, queries remaining Available Qty, and calculates line Total automatically | Displays live Available Qty and computed Total, generates clickable Sales Number, and updates Agent & Company 7-day revenue charts |
| Subscription Duration & Price Auto-Population | Circulation Clerk selects a Subscriber, Subscription Plan, and Start Date in Manage Subscriptions | Fetches configured Plan Price and computes End Date by adding Plan Duration to Start Date | Auto-populates End Date and Price fields and records subscription with filterable Payment Status |
| Editorial Draft-to-Published Progression | Journalist or Editor creates/edits an Article choosing Journalist, Category, Newspaper, and Status (Draft or Published) | Associates content record with edition issue date and toggles publication visibility | Updates Journalist Dashboard Published vs. Draft counts and 7-day Articles Created chart |
| Role-Based Multi-Dashboard Adaptation | Company Admin, Newspaper Agent, or Staff Journalist opens the Dashboard | Detects authenticated role and aggregates either global 8-KPI metrics + Top 4 Agents, agent-only personal sales, or journalist-only article metrics | Renders role-scoped KPI cards, 7-day trend charts, and recent activity tables with list/grid toggle support across modules |


### Documented Data Table Schemas
- **Columns:** each entry provides three options: the View option to open the full center details in read-only mode, the Edit option to modify the center’s information, and the Delete option to permanently remove the center from the system
- **Columns:** Agent Code (automatically generated by the system upon creation), Name, Email, Phone, Status, and Actions
- **Columns:** Name, Date, Quantity, Cost Price, Sales Price, Pages, Type Name, Variant Name, and Tax Name
- **Columns:** each entry provides three options: the View option to open the full newspaper details in read-only mode, the Edit option to modify the newspaper’s information, and the Delete option to permanently remove the newspaper from the system
- **Columns:** Image, Title, Client Name, Phone, Publish Date, Newspaper, Price, Status, Payment Status, and Actions
- **Columns:** Journalist Code (automatically generated by the system upon creation), Name, Email, Phone, Type, Gender, Date of Birth, Status, and Actions
- **Columns:** each entry provides three options: the View option to open the journalist’s full details in read-only mode, the Edit option to modify the journalist’s information, and the Delete option to permanently remove the journalist from the system
- **Columns:** Image, Title, Journalist, Category, Newspaper, Publish Date, Status, and Actions
- **Columns:** each entry provides two options: the Edit option to modify the article’s information, and the Delete option to permanently remove the article from the system
- **Columns:** Newspaper, Distribution Center, Quantity, and Date
- **Columns:** each entry provides two options: the View option to open the full allocation details in read-only mode, and the Delete option to permanently remove the allocation from the system
- **Columns:** Plan Name, Newspaper, Price, Duration, Status, and Actions
- **Columns:** each entry provides two options: the Edit option to modify the plan’s information, and the Delete option to permanently remove the plan from the system
- **Columns:** Subscriber Code, Name, Email, Phone, and Actions
- **Columns:** each entry provides three options: the View option to open the subscriber’s full details in read-only mode, the Edit option to modify the subscriber’s information, and the Delete option to permanently remove the subscriber from the system


### Documented Lifecycle & Status Transitions
- Status from the dropdown as Draft or Published

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Newspaper Distribution Management Add-On is a comprehensive platform that streamlines every aspect of a newspaper business, from content creation to distribution and sales. It provides role-based dashboards tailored to Admins, Agents, and Staff, while the System Setup section allows administrators to configure the foundational reference data that drives the entire system. From managing Distribution Centers, Agents, Journalists, and Newspapers, to handling Advertisements, Allocations, Subscriptions, and Sales, the platform covers the full operational workflow in one place. All financial activity flows through a centralized payments system, giving the business complete visibility and control over its revenue at every stage.

### How to Install the Add-On?

To Set Up the Newspaper Distribution Management Add-On, you can follow this link: Setup Add-On.

### How to Use The Newspaper Distribution Management Add-On?


#### Company Dashboard

- The dashboard displays eight summary cards at the top, each showing a key operational metric such as Total Distribution Centers, Total Agents, Total Journalists, Total Subscribers, Total Newspapers, Active Subscription Plans, Total Subscriptions, and Total Sales, along with a supporting sub-label and current count or value.
- The Sales Revenue Trend chart plots daily revenue over the last seven days as a line graph, allowing the admin to identify peaks, drops, and overall sales momentum at a glance.
- The Payment Status Breakdown pie chart visualizes all transactions split across three statuses (Cancelled, Cleared, and Pending), giving the admin an instant read on the financial health of outstanding and completed payments.
- The Top Performing Agents panel ranks the four highest-grossing agents by their total revenue contribution. It helps the admin quickly identify standout performers and those who may need additional support.
- The Top Selling Newspapers panel ranks the five best-selling publications by units sold. It gives the admin a clear view of which titles are driving distribution volume across all outlets.
- The Recent Sales panel lists the latest sale entries with their sale ID, associated newspaper, responsible agent, total value, and current status, such as Draft, Paid, or Cancelled, so the admin can monitor new activity as it comes in.
- The Recent Payments panel displays the most recent payment records with their payment ID, linked publication, total amount, and clearance status, helping the admin track which payments have been settled and which remain outstanding.

- **UI Screenshot:** `newspaper-distribution-management-dash1.webp` — Newspaper Distribution ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/newspaper-distribution-management-dash/newspaper-distribution-management-dash1.webp))

##### Role-Based Dashboard

The Company Dashboard adapts its content based on the user’s role. An Agent sees a focused personal sales view, while a Staff member (journalist) sees a simplified content-tracking view relevant only to their own work.

##### Agent Dashboard

- The Agent dashboard shows four summary cards covering Total Sales, Paid Sales, Draft Sales, and Total Revenue, giving the agent a focused snapshot of their own sales pipeline and earnings at a glance.
- The Sales Revenue Trend chart displays the agent’s personal revenue performance plotted over the last seven days, making it easy to track individual sales activity and spot any gaps in recent performance.
- The Recent Sales panel lists only the agent’s own transactions, showing the sale ID, associated newspaper title, transaction date, total value, and current status, such as Draft or Paid, so the agent can monitor and follow up on their active deals.

- **UI Screenshot:** `newspaper-distribution-management-dash2.webp` — Newspaper Distribution ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/newspaper-distribution-management-dash/newspaper-distribution-management-dash2.webp))

##### Journalist Dashboard

- The dashboard displays three summary cards at the top, each showing a key content metric such as Total Articles, Published Articles, and Draft Articles, along with a supporting sub-label and the current count, focusing exclusively on the individual journalist’s content output.
- The Articles Created chart tracks the number of articles written by the staff member over the last seven days, providing a simple visual record of their recent publishing activity.
- The Recent Articles panel lists the staff member’s latest submissions with the article title, category, publication date, and current status, such as Draft or Published, helping them stay on top of their pending and live content.

- **UI Screenshot:** `newspaper-distribution-management-dash3.webp` — Newspaper Distribution ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/newspaper-distribution-management-dash/newspaper-distribution-management-dash3.webp))

#### System Setup

The System Setup section allows you to configure the core reference data used across the newspaper management system. The settings you define here, such as Article Categories, Newspaper Variants, Newspaper Types, Journalist Types, Taxes, and Ad Sizes, are applied throughout the platform and directly affect how newspapers, journalists, sales, and advertisements are structured and managed.

##### Article Categories

- To create a new Article Category, click the “Create” button, enter the Category Name, and optionally add a Description.
- The list page displays all existing categories along with their description, with Edit and Delete options available for each entry.

- **UI Screenshot:** `newspaper-distribution-management-dash4.webp` — Newspaper Distribution ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/newspaper-distribution-management-dash/newspaper-distribution-management-dash4.webp))

##### Newspaper Variants

- To create a new Newspaper Variant, click the “Create” button, enter the Variant Name, and optionally add a Description.
- The list page displays all existing variants along with their description, with Edit and Delete options available for each entry.

- **UI Screenshot:** `newspaper-distribution-management-dash5.webp` — Newspaper Distribution ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/newspaper-distribution-management-dash/newspaper-distribution-management-dash5.webp))

##### Newspaper Types

- To create a new Newspaper Type, click the “Create” button, enter the Type Name, and optionally add a Description.
- The list page displays all configured newspaper types along with their description, with Edit and Delete options available for each entry.

- **UI Screenshot:** `newspaper-distribution-management-dash6.webp` — Newspaper Distribution ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/newspaper-distribution-management-dash/newspaper-distribution-management-dash6.webp))

##### Journalist Types

- To create a new Journalist Type, click the “Create” button, enter the Type Name, and optionally add a Description that outlines the role.
- The list page displays all journalist types along with their description, with Edit and Delete options available for each entry.

- **UI Screenshot:** `newspaper-distribution-management-dash7.webp` — Newspaper Distribution ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/newspaper-distribution-management-dash/newspaper-distribution-management-dash7.webp))

##### Taxes

- To create a new Tax, click the “Create” button, enter the Tax Name, and provide the applicable Rate as a percentage.
- The list page displays all configured taxes along with their percentage rate, with Edit and Delete options available for each entry.

- **UI Screenshot:** `newspaper-distribution-management-dash8.webp` — Newspaper Distribution ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/newspaper-distribution-management-dash/newspaper-distribution-management-dash8.webp))

##### Ad Sizes

- To create a new Ad Size, click the “Create” button, enter the Size Title, set the Rate, and specify the Height and Width in millimetres.
- The list page displays all ad sizes along with their dimensions and pricing rate, with Edit and Delete options available for each entry.

- **UI Screenshot:** `newspaper-distribution-management-dash9.webp` — Newspaper Distribution ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/newspaper-distribution-management-dash/newspaper-distribution-management-dash9.webp))

#### Distribution Centers

- To create a new Distribution Center, click the “Create” button located on the top right of the Distribution Centers page. Enter the Center Name, Phone Number, Email Address, City, State, and full Address.
- The list page displays all distributions in a column format, including their Name, Phone, Email, and City. The page also allows you to toggle between list view and grid view using the view icons. Use the search bar to find a specific center by name and click Search to run the query.
- You can control how many records appear at once using the per-page selector in the top right corner. The Name column supports sorting in ascending or descending order to help you organize the list quickly.
- The Actions column for each entry provides three options: the View option to open the full center details in read-only mode, the Edit option to modify the center’s information, and the Delete option to permanently remove the center from the system.

- **UI Screenshot:** `newspaper-distribution-management-dash10.webp` — Newspaper Distribution ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/newspaper-distribution-management-dash/newspaper-distribution-management-dash10.webp))

#### Newspaper Agents

- To add a new newspaper agent, click the “Create” button on the Manage Newspaper Agents page. In the form that opens, start by selecting the User from the dropdown. If the user does not yet exist in the system, click the “Create user” link to create one first.
- Enter the agent’s Email Address and Full Name. Add the Phone Number. Set the Status using the toggle to mark the agent as Active or Inactive. Optionally, enter an Address for the agent’s location.
- The list page shows all newspaper agents in a table with columns for Agent Code (automatically generated by the system upon creation), Name, Email, Phone, Status, and Actions. The Agent Code is displayed as a clickable link for quick access to the agent’s details.
- Use the Search bar to find specific agents by name and click Search to run the query. Apply filters using the Status dropdown to filter agents by Active or Inactive. Click Apply to activate the filter or Clear to reset it. Toggle between list view and grid view using the view buttons.
- The Actions column provides three options: the View option to open the agent’s full details in read-only mode, the Edit option to modify the agent’s information, and the Delete option to permanently remove the agent from the system.

- **UI Screenshot:** `newspaper-distribution-management-dash11.webp` — Newspaper Distribution ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/newspaper-distribution-management-dash/newspaper-distribution-management-dash11.webp))

#### Manage Newspapers

- To create a new Newspaper, click the “Create” button located on the top right of the Manage Newspapers page. Enter the Newspaper Name, select the Type from the dropdown (configured from System Setup), and select the Variant from the dropdown (configured from System Setup).
- Set the Date using the date picker, enter the Quantity, and specify the Cost Price and Sales Price. Enter the number of Pages and optionally select a Tax from the dropdown (configured from System Setup).
- The list page displays all newspapers in a table with columns for Name, Date, Quantity, Cost Price, Sales Price, Pages, Type Name, Variant Name, and Tax Name. The page also allows you to toggle between list view and grid view using the view icons in the top right. Use the search bar to find a specific newspaper by name and click Search to run the query.
- You can control how many records appear at once using the per-page selector in the top right corner. The Name column supports sorting in ascending or descending order to help you organize the list quickly.
- The Filters panel lets you narrow results by Type, Variant, and Tax. Click Apply to run the filters or Clear to reset them.
- The Actions column for each entry provides three options: the View option to open the full newspaper details in read-only mode, the Edit option to modify the newspaper’s information, and the Delete option to permanently remove the newspaper from the system.

- **UI Screenshot:** `newspaper-distribution-management-dash12.webp` — Newspaper Distribution ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/newspaper-distribution-management-dash/newspaper-distribution-management-dash12.webp))

#### Manage Advertisements

- To create a new Advertisement, click the “Create” button located on the top right of the Manage Advertisements page. Under Basic Information, enter the Advertisement Title, Client Name, Phone Number, and Publish Date using the date picker.
- Under Advertisement Configuration, select the Newspaper from the dropdown, choose the Ad Size from the dropdown (configured from System Setup), and enter the Price. Under Media & Content, optionally upload an Image by clicking Browse, select the Bank Account from the dropdown, and enter the advertisement Content.
- The list page displays all advertisements in a table with columns for Image, Title, Client Name, Phone, Publish Date, Newspaper, Price, Status, Payment Status, and Actions. The page also allows you to toggle between list view and grid view using the view icons. Use the search bar to find a specific advertisement by title and click Search to run the query.
- You can control how many records appear at once using the per-page selector in the top right corner. The Title and Client Name columns support sorting in ascending or descending order. The Filters panel lets you narrow results by Status and Payment Status. Click Apply to run the filters or Clear to reset them.
- The Actions column provides options that vary depending on the advertisement’s current status. For Published advertisements, only the View option is available, as published entries cannot be edited or deleted.
- For Draft advertisements with a Paid payment status, the Publish option and the View option are available, allowing the admin to push the advertisement live once payment is confirmed.
- For Draft advertisements with a Pending payment status, four actions are available: the Post option to finalize the subscription record, the View option to open the full details in read-only mode, the Edit option to modify the advertisement, and the Delete option to permanently remove it from the system.

- **UI Screenshot:** `newspaper-distribution-management-dash13.webp` — Newspaper Distribution ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/newspaper-distribution-management-dash/newspaper-distribution-management-dash13.webp))

#### News Journalists

- To add a new journalist, click the “Create” button at the top right of the Manage News Journalists page. In the form that opens, select the User from the dropdown. Select the Journalist Type from the dropdown (configured from System Setup) and set the Status using the toggle to mark the journalist as Active or Inactive.
- Enter the journalist’s Full Name and Date of Birth using the date picker. Add the Phone Number and Email Address. Select the Gender by choosing Male or Female. Optionally, enter an Address for the journalist’s location.
- The list page displays all journalists in a table with columns for Journalist Code (automatically generated by the system upon creation), Name, Email, Phone, Type, Gender, Date of Birth, Status, and Actions.
- The Journalist Code is displayed as a clickable link for quick access to the journalist’s details. The page also allows you to toggle between list view and grid view using the view icons. Use the search bar to find a specific journalist by name and click Search to run the query.
- You can control how many records appear at once using the per-page selector in the top right corner. The Journalist Code, Name, and Email columns support sorting in ascending or descending order. The Filters panel lets you narrow results by Status, Type, and Gender. Click Apply to run the filters or Clear to reset them.
- The Actions column for each entry provides three options: the View option to open the journalist’s full details in read-only mode, the Edit option to modify the journalist’s information, and the Delete option to permanently remove the journalist from the system.

- **UI Screenshot:** `newspaper-distribution-management-dash14.webp` — Newspaper Distribution ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/newspaper-distribution-management-dash/newspaper-distribution-management-dash14.webp))

#### Manage Articles

- To create a new Article, click the “Create” button at the top right of the Manage Articles page. Enter the Article Title, select the Journalist from the dropdown, and choose the Category from the dropdown (configured from System Setup).
- Select the Newspaper from the dropdown and set the Publish Date using the date picker. Optionally, upload an Image by clicking Browse and set the Status from the dropdown as Draft or Published. Enter the article Content using the rich text editor, which supports formatting options such as bold, italic, underline, alignment, lists, and links.
- The list page displays all articles in a table with columns for Image, Title, Journalist, Category, Newspaper, Publish Date, Status, and Actions. The page also allows you to toggle between list view and grid view using the view icons. Use the search bar to find a specific article by title and click Search to run the query.
- You can control how many records appear at once using the per-page selector in the top right corner. The Title column supports sorting in ascending or descending order. The Filters panel lets you narrow results by Journalist, Category, Newspaper, and Status. Click Apply to run the filters or Clear to reset them.
- The Actions column for each entry provides two options: the Edit option to modify the article’s information, and the Delete option to permanently remove the article from the system.

- **UI Screenshot:** `newspaper-distribution-management-dash15.webp` — Newspaper Distribution ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/newspaper-distribution-management-dash/newspaper-distribution-management-dash15.webp))

#### Manage Allocations

- To create a new Allocation, click the “Create” button at the top right of the Manage Allocations page. Set the Date using the date picker first, as the Newspaper dropdown will only populate after a date is selected.
- Select the Newspaper from the dropdown. If the newspaper does not yet exist, click the “Create newspaper” link to add one. Select the Distribution Center from the dropdown and enter the Quantity to allocate. The Available Qty field displays the remaining stock available for the selected newspaper automatically.
- The list page displays all allocations in a table with columns for Newspaper, Distribution Center, Quantity, and Date. Use the search bar to find a specific allocation by newspaper name and click Search to run the query.
- You can control how many records appear at once using the per-page selector in the top right corner. The Quantity and Date columns support sorting in ascending or descending order. The Filters panel lets you narrow results by the Distribution Center. Click Apply to run the filter or Clear to reset it.
- The Actions column for each entry provides two options: the View option to open the full allocation details in read-only mode, and the Delete option to permanently remove the allocation from the system.

- **UI Screenshot:** `newspaper-distribution-management-dash16.webp` — Newspaper Distribution ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/newspaper-distribution-management-dash/newspaper-distribution-management-dash16.webp))

#### Subscription Plans

- To create a new Subscription Plan, click the “Create” button at the top right of the Manage Subscription Plans page. Enter the Plan Name, select the Newspaper from the dropdown, set the Price, and enter the Duration in days.
- The list page displays all subscription plans in a table with columns for Plan Name, Newspaper, Price, Duration, Status, and Actions. The page also allows you to toggle between list view and grid view using the view icons in the top right. Use the search bar to find a specific plan by name and click Search to run the query.
- You can control how many records appear at once using the per-page selector in the top right corner. The Plan Name column supports sorting in ascending or descending order. The Filters panel lets you narrow results by Newspaper and Status. Click Apply to run the filters or Clear to reset them.
- The Actions column for each entry provides two options: the Edit option to modify the plan’s information, and the Delete option to permanently remove the plan from the system.

- **UI Screenshot:** `newspaper-distribution-management-dash17.webp` — Newspaper Distribution ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/newspaper-distribution-management-dash/newspaper-distribution-management-dash17.webp))

#### Manage Subscribers

- To create a new Subscriber, click the “Create” button at the top right of the Manage Subscribers page. The Subscriber Code is automatically generated by the system and can be edited if needed. Enter the subscriber’s Full Name, Email Address, Phone Number, and full Address.
- The list page displays all subscribers in a table with columns for Subscriber Code, Name, Email, Phone, and Actions. The Subscriber Code is displayed as a clickable link for quick access to the subscriber’s full details. The page also allows you to toggle between list view and grid view using the view icons in the top right. Use the search bar to find a specific subscriber by code, name, or email, and click Search to run the query.
- You can control how many records appear at once using the per-page selector in the top right corner. The Name and Email columns support sorting in ascending or descending order to help you organize the list quickly.
- The Actions column for each entry provides three options: the View option to open the subscriber’s full details in read-only mode, the Edit option to modify the subscriber’s information, and the Delete option to permanently remove the subscriber from the system.

- **UI Screenshot:** `newspaper-distribution-management-dash18.webp` — Newspaper Distribution ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/newspaper-distribution-management-dash/newspaper-distribution-management-dash18.webp))

#### Manage Subscriptions

- To create a new Subscription, click the “Create” button at the top right of the Manage Subscriptions page. Select the Subscriber from the dropdown and choose the Plan from the dropdown (configured from Manage Subscription Plans).
- Set the Start Date using the date picker; the End Date will populate automatically based on the plan’s duration. The Price field is filled in automatically based on the selected plan. Select the Bank Account from the dropdown to link the payment details.
- The list page displays all subscriptions in a table with columns for Subscriber, Plan, Start Date, End Date, Price, Payment Status, and Actions. The page also allows you to toggle between list view and grid view using the view icons in the top right. Use the search bar to find a specific subscription by subscriber name and click Search to run the query.
- You can control how many records appear at once using the per-page selector in the top right corner. The Start Date and End Date columns support sorting in ascending or descending order. The Filters panel lets you narrow results by Plan and Payment Status. Click Apply to run the filters or Clear to reset them.
- The Actions column provides options that vary depending on the subscription’s Payment Status. For Paid subscriptions, only the View option is available, along with a Post option to finalize the subscription record.
- For Pending subscriptions, four actions are available: the Post option to finalize the subscription record, the View option to open the full details in read-only mode, the Edit option to modify the subscription, and the Delete option to permanently remove it from the system.

- **UI Screenshot:** `newspaper-distribution-management-dash19.webp` — Newspaper Distribution ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/newspaper-distribution-management-dash/newspaper-distribution-management-dash19.webp))

#### Newspaper Sales

- To create a new Newspaper Sale, click the “Create” button at the top right of the Manage Newspaper Sales page. Select the Distribution Center from the dropdown first, as the Newspaper dropdown will only populate after a distribution center is selected. Once a Newspaper is chosen, the Agent dropdown will populate automatically.
- Set the Sales Date using the date picker and enter the Quantity to sell; the Available Qty field will display the remaining stock automatically. The Total is calculated automatically based on the sales price and quantity entered.
- The list page displays all newspaper sales in a table with columns for Sales Number, Newspaper, Agent, Sales Price, Sales Date, Quantity, Total, Payment Status, and Actions.
- The Sales Number is displayed as a clickable link for quick access to the full sale details. The page also allows you to toggle between list view and grid view using the view icons in the top right. Use the search bar to find a specific sale by newspaper name and click Search to run the query.
- You can control how many records appear at once using the per-page selector in the top right corner. The Sales Number, Sales Date, and Payment Status columns support sorting in ascending or descending order. The Filters panel lets you narrow results by Agent and Status. Click Apply to run the filters or Clear to reset them.
- The Actions column provides options that vary depending on the sale’s current Payment Status. For Paid sales, only the View option is available as the record is finalized. For Cancelled sales, the Payment option and the View option are available.
- For Draft sales, the Payment option is available to open the Add Payment modal, where you can confirm the Sale Number, enter the Payment Amount, select the Bank Account, and set the Payment Date.
- Draft sales that have not yet been processed also provide the full set of actions: the Payment option, the View option, the Edit option to modify the sale, and the Delete option to permanently remove it from the system.

- **UI Screenshot:** `newspaper-distribution-management-dash20.webp` — Newspaper Distribution ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/newspaper-distribution-management-dash/newspaper-distribution-management-dash20.webp))

#### Manage Payments

- The Manage Payments section displays all payment records generated from newspaper sales. Payments are automatically created when a payment is submitted through the Manage Newspaper Sales section and do not need to be created manually from this page.
- The list page displays all payments in a table with columns for Sales Code, Payment Amount, Payment Date, Status, and Actions. Use the search bar to find a specific payment by sales code and click Search to run the query.
- You can control how many records appear at once using the per-page selector in the top right corner. The Filters panel lets you narrow results by Status. Click Apply to run the filter or Clear to reset it.
- The Actions column provides options that vary depending on the payment’s current Status. For Cleared and Cancelled payments, only the View option is available as those records are finalized.
- For Pending payments, four actions are available: the Approve option to confirm and clear the payment, the Reject option to cancel the payment, the View option to open the full payment details in read-only mode, and the Delete option to permanently remove the payment record from the system.

- **UI Screenshot:** `newspaper-distribution-management-dash21.webp` — Newspaper Distribution ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/newspaper-distribution-management-dash/newspaper-distribution-management-dash21.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (21 screenshots)

> [!TIP]
> **Visual UX Review:** Across 11 product screenshots and 21 documentation images, Newspaper Distribution exhibits highly consistent modern Dash SaaS ergonomics: every operational list supports ascending/descending column sorting, customizable per-page selectors, list/grid view toggles, and clickable auto-generated identifier links (Agent Code, Journalist Code, Subscriber Code, Sales Number). Role-scoped dashboards cleanly separate executive circulation analytics from focused agent sales and journalist output views.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Company Dashboard | `newspaper-distribution-management-dash1.webp` | Newspaper Distribution | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/newspaper-distribution-management-dash/newspaper-distribution-management-dash1.webp) |
| 2 | Agent Dashboard | `newspaper-distribution-management-dash2.webp` | Newspaper Distribution | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/newspaper-distribution-management-dash/newspaper-distribution-management-dash2.webp) |
| 3 | Journalist Dashboard | `newspaper-distribution-management-dash3.webp` | Newspaper Distribution | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/newspaper-distribution-management-dash/newspaper-distribution-management-dash3.webp) |
| 4 | Article Categories | `newspaper-distribution-management-dash4.webp` | Newspaper Distribution | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/newspaper-distribution-management-dash/newspaper-distribution-management-dash4.webp) |
| 5 | Newspaper Variants | `newspaper-distribution-management-dash5.webp` | Newspaper Distribution | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/newspaper-distribution-management-dash/newspaper-distribution-management-dash5.webp) |
| 6 | Newspaper Types | `newspaper-distribution-management-dash6.webp` | Newspaper Distribution | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/newspaper-distribution-management-dash/newspaper-distribution-management-dash6.webp) |
| 7 | Journalist Types | `newspaper-distribution-management-dash7.webp` | Newspaper Distribution | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/newspaper-distribution-management-dash/newspaper-distribution-management-dash7.webp) |
| 8 | Taxes | `newspaper-distribution-management-dash8.webp` | Newspaper Distribution | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/newspaper-distribution-management-dash/newspaper-distribution-management-dash8.webp) |
| 9 | Ad Sizes | `newspaper-distribution-management-dash9.webp` | Newspaper Distribution | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/newspaper-distribution-management-dash/newspaper-distribution-management-dash9.webp) |
| 10 | Distribution Centers | `newspaper-distribution-management-dash10.webp` | Newspaper Distribution | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/newspaper-distribution-management-dash/newspaper-distribution-management-dash10.webp) |
| 11 | Newspaper Agents | `newspaper-distribution-management-dash11.webp` | Newspaper Distribution | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/newspaper-distribution-management-dash/newspaper-distribution-management-dash11.webp) |
| 12 | Manage Newspapers | `newspaper-distribution-management-dash12.webp` | Newspaper Distribution | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/newspaper-distribution-management-dash/newspaper-distribution-management-dash12.webp) |
| 13 | Manage Advertisements | `newspaper-distribution-management-dash13.webp` | Newspaper Distribution | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/newspaper-distribution-management-dash/newspaper-distribution-management-dash13.webp) |
| 14 | News Journalists | `newspaper-distribution-management-dash14.webp` | Newspaper Distribution | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/newspaper-distribution-management-dash/newspaper-distribution-management-dash14.webp) |
| 15 | Manage Articles | `newspaper-distribution-management-dash15.webp` | Newspaper Distribution | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/newspaper-distribution-management-dash/newspaper-distribution-management-dash15.webp) |
| 16 | Manage Allocations | `newspaper-distribution-management-dash16.webp` | Newspaper Distribution | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/newspaper-distribution-management-dash/newspaper-distribution-management-dash16.webp) |
| 17 | Subscription Plans | `newspaper-distribution-management-dash17.webp` | Newspaper Distribution | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/newspaper-distribution-management-dash/newspaper-distribution-management-dash17.webp) |
| 18 | Manage Subscribers | `newspaper-distribution-management-dash18.webp` | Newspaper Distribution | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/newspaper-distribution-management-dash/newspaper-distribution-management-dash18.webp) |
| 19 | Manage Subscriptions | `newspaper-distribution-management-dash19.webp` | Newspaper Distribution | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/newspaper-distribution-management-dash/newspaper-distribution-management-dash19.webp) |
| 20 | Newspaper Sales | `newspaper-distribution-management-dash20.webp` | Newspaper Distribution | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/newspaper-distribution-management-dash/newspaper-distribution-management-dash20.webp) |
| 21 | Manage Payments | `newspaper-distribution-management-dash21.webp` | Newspaper Distribution | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/newspaper-distribution-management-dash/newspaper-distribution-management-dash21.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 07 February 2024 | **Last Update:** 02 July 2026
- **Tracked Releases in Master Changelog:** 3
- **v7.3** (April 3rd 2026) [Updated]: Add-on : Newspaper Distribution Management Updated
- **v6.4** (June 11th 2025) [Updated]: Add-on : Newspaper Distribution Management Updated
- **v3.5** (February 16th 2024) [Added]: Add-on : Newspaper Distribution Management Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Unsold Copy Returns (Remission) & Automatic Agent Commission Statements

Print newspaper distribution relies heavily on unsold copy returns from street agents and newsstands at end-of-day. Add an Unsold Return / Wastage reconciliation workflow tied to each Distribution Center allocation and automatically compute net-of-returns agent commissions and billing credits.

### 6.2 [Workflow & Automation] Vacation Hold Pauses & Daily Carrier Route Delivery Sheets

Manage Subscriptions calculates static Start-to-End dates without supporting subscriber vacation pauses or route-level doorstep delivery manifests. Add temporary Delivery Pause date ranges (automatically extending End Date) and printable/mobile daily route drop lists grouped by Distribution Center and neighborhood.

### 6.3 [Architecture & API] Print-Page Ad Inventory Slot Mapping & Editorial Approval Gate

Manage Advertisements captures millimeter Ad Sizes and Manage Articles allows setting Published status directly without an Editor-in-Chief sign-off or page-space capacity check. Add an editorial review state (Draft -> Submitted -> Approved -> Published) and page-level ad-slot allocation tracking so ad bookings never exceed a newspaper edition's configured Page count.

### 6.4 [UX & UI] Automated Daily Standing-Order Allocation Cloning

Re-entering daily allocations across dozens of Distribution Centers for every morning edition is tedious. Add Standing Order Templates that auto-clone weekday/weekend distribution quantities onto newly created daily editions with one click.

### 6.5 [Master HRMS Integration] Journalist Per-Article Freelance Payouts & Agent Commission Payroll Sync

Link News Journalists and Newspaper Agents directly to Master HRMS employee/contractor profiles so Published Articles and Paid Newspaper Sales automatically calculate reporter byline stipends, staff salaries, and field-agent commission payouts in HRMS Payroll.
