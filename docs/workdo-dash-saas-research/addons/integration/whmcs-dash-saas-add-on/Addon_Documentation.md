# WHMCS — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/whmcs-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | WHMCS – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage WHMCS integration in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/whmcs-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=WHMCS |
| **Documented Sections** | 14 |
| **Documentation Word Count** | 2011 words |
| **Embedded Workflow Screenshots** | 18 images |
| **Cross-Module References** | Account, Invoice, Super Admin |
| **Detected UI Actions** | Create, Generate, Send, Delete, Edit |

---

## 2. End-to-End Functional Flow Explanation

Setup starts by generating API credentials in the external WHMCS installation (API Identifier Key and API Secret Key) and entering them alongside the WHMCS Base URL inside Settings > WHMCS Settings. Both Super Admin and Company workspaces immediately gain live synchronized visibility into WHMCS operations across 10 sections. Operators monitor system telemetry on the System Dashboard and Server Health cards, onboard Users/Clients/Contacts, review synced Products and Promotions, and process multi-item hosting/domain Orders with price overrides and fraud checks (Accept, Cancel, Fraud). Support staff triage incoming tickets across departments, block abusive unregistered senders, or merge duplicate threads, while publishing rich-text customer Announcements—with every mutation pushed back to WHMCS in real time.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Configure WHMCS API Identifier Secret and Base URL"] --> B["Establish Live Sync to External WHMCS Server"]
  B --> C["Monitor System Dashboard Staff Online and Server Health"]
  B --> D["Manage Clients Users Contacts and Synced Products"]
  D --> E["Create Order with Domain Cycle Promo and Price Override"]
  E --> F{"Run Fraud Check and Order Review"}
  F -->|"Verified"| G["Accept Order to Active Hosting Provisioning"]
  F -->|"High Risk"| H["Mark Fraud or Cancel Order and Manage Support Tickets"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| WHMCS API Handshake | Super Admin or Company Admin saves API Identifier Key, API Secret Key, and WHMCS Base URL in WHMCS Settings | Authenticates outbound API requests against the remote WHMCS endpoint and fetches dashboard counts, currencies, payment methods, and operational catalogs | Unlocks all 10 WHMCS operational screens populated with synchronized live hosting records |
| Multi-Item Hosting Order Processing | Billing specialist creates an order with client, payment method, promo code, product/service, domain name, billing cycle, quantity, and optional price override | Submits AddOrder API call to WHMCS and recalculates Pending/Active/Fraud/Cancelled summary counters | Logs the order in the Orders table and exposes Pending, Accept, Cancel, Fraud, and Check Fraud actions on the row |
| Fraud Verification & Status Mutation | Operator clicks Check Fraud or updates order status to Accept, Cancel, or Fraud | Invokes WHMCS fraud module verification or order status mutation endpoint in real time | Updates the order status badge and increments the corresponding summary KPI card (Active, Fraud, or Cancelled) |
| Client Account Closure | Admin invokes the Close action on a WHMCS client record | Calls WHMCS CloseClient API, cascading cancellation across associated unpaid invoices and transitioning client status to Closed | Updates the Clients table status column and suspends active billing without deleting historical audit details |
| Support Ticket Block or Merge | Support agent blocks an unregistered ticket sender (with optional delete) or merges multiple tickets under a New Subject | Executes irreversible WHMCS ticket deletion/sender blocklist rule or merges selected thread IDs into a single master ticket | Refreshes ticket status cards (In Progress, On Hold, Closed) and consolidates or purges the targeted rows permanently |


### Documented Data Table Schemas
- **Columns:** Code, Type, Value, Recurring status, Start Date, Expiration Date, Max Uses, and Used count
- **Columns:** Name, Email, Date Created, and Client Count
- **Columns:** Name, Email, Company Name, Created Date, and Status
- **Columns:** Name, Email, Address, City, State, Postcode, Country, and Phone
- **Columns:** Ticket No, Subject, Status, Last Reply, Department, Requestor Name, Requestor Email, and Requestor Type


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

WHMCS is a comprehensive business management system that helps you manage clients, process orders, handle support tickets, and monitor your business operations. The system includes modules for client management, order processing, user administration, support ticketing, and system monitoring. It connects with external WHMCS installations through API integration and provides real-time analytics, automated billing, and communication tools to streamline your business operations.

### How to Install the Add-On?

To Set Up the WHCMS Add-On, you can follow this link: Setup Add-On.

> [!NOTE]
> Note: Unlock the full potential, both the Super Admin and the Company gain complete access to all the powerful features included in the Add-On.

### How to Use The WHCMS Add-On?


#### WHMCS Configuration

- To configure WHMCS integration, navigate to Settings and find WHMCS Settings. Enter the API Identifier Key, API Secret Key, and WHMCS URL in the WHMCS Configuration section. These settings are required to connect your system with an external WHMCS installation for data synchronization and real-time communication.
- This is a third-party integration system, which means any products, clients, orders, or data you add to your WHMCS platform will be automatically synchronized and visible on our platform through real-time updates. Currently, you cannot create products or other data from our platform – all creation and modifications must be done on your WHMCS platform, and the changes will be reflected in this system through real-time synchronization.
- The system includes sections for client management, order processing, user administration, support ticketing, and system monitoring. It connects with external WHMCS installations through real-time integration, providing analytics, automated processes, and communication tools to streamline your business operations.
- To generate the credentials you can follow this link: https://docs.whmcs.com/8-13/system/authentication/api-credentials/

- **UI Screenshot:** `whmcs-dash1.webp` — whmcs ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whmcs-dash/whmcs-dash1.webp))

#### System Dashboard

The System Dashboard provides a comprehensive overview of your business operations through various information cards and statistics. You can view count cards showing Activity Log entries, Admin Users, and To-Do Items. Dashboard data comes from your WHMCS platform and is connected to our platform.

The Currencies card displays currency information, including name, prefix, suffix, format, and exchange rate. The Payment Method card shows the available payment method names.

The Staff Online section shows currently active staff members with their name, IP address, login time, and last visit information.

Activity Log displays recent system activities with date, user name, IP address, and description of actions performed.

- **UI Screenshot:** `whmcs-dash2.webp` — whmcs ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whmcs-dash/whmcs-dash2.webp))

The Admin Users section shows administrator information, including name, email, login attempts, language preference, and ticket notification counts.

Server Health monitoring displays the successful checks count, warning found count, and danger found count to help you monitor system performance.

Email Templates are displayed with their name and subject line. The Server Status section provides comprehensive business analytics and performance monitoring across multiple areas of your business operations.

The Income tracking section displays financial performance with four time-based metrics: Today shows current day revenue, Month displays the current month’s total income, Year shows the current year’s earnings, and All Time provides your complete historical revenue since system installation.

Order Statistics are organized by status and time periods. The system tracks Pending orders that require processing. Today’s metrics include cancelled orders, pending orders, fraud orders, active orders, and total orders processed. Yesterday’s section mirrors today’s structure, showing cancelled, pending, fraud, active, and total orders from the previous day. Monthly totals show this month’s Total orders, while yearly tracking displays this year’s Total orders processed.

Ticket Statistics provide detailed support metrics including All Active tickets currently in the system, Awaiting Reply tickets that need staff response, Flagged Tickets marked for special attention, Open tickets newly submitted, Answered tickets with staff responses, Customer Reply tickets where customers have responded, Closed tickets that are resolved, On Hold tickets temporarily suspended, and In Progress tickets currently being worked on.

The Others section includes additional operational metrics such as To-Do Due Items, showing overdue administrative tasks, Network Issues Open, displaying current infrastructure problems, Billable Items Uninvoiced, showing services that need billing, Quotes Valid, displaying active price quotes, and Staff Online count, showing currently logged-in administrators.

Support Department information displays department names with counts of tickets awaiting reply and total open tickets.

- **UI Screenshot:** `whmcs-dash3.webp` — whmcs ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whmcs-dash/whmcs-dash3.webp))

Enhance your system security with comprehensive IP address blocking capabilities that protect your platform from unauthorized access and malicious activities. Add IP addresses or IP ranges to your banned list through an intuitive interface that allows both single IP blocking and subnet range restrictions.

- **UI Screenshot:** `whmcs-dash4.webp` — whmcs ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whmcs-dash/whmcs-dash4.webp))

The To-Do Items Section helps you track administrative tasks within WHMCS through real-time synchronization. To-Do Items data comes from your WHMCS platform and is connected to our platform. The dashboard displays a counter card showing the total number of Pending to-do items, giving you a quick overview of your administrative workload.

- **UI Screenshot:** `whmcs-dash5.webp` — whmcs ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whmcs-dash/whmcs-dash5.webp))

#### Server Health

Navigate to the Server Health section on the dashboard to monitor system performance. Server Health data comes from your WHMCS platform and is connected to our platform. The section displays three summary cards showing counts for Successful Checks, Warning Found, and Danger Found, helping you track system status at a glance.

- **UI Screenshot:** `whmcs-dash6.webp` — whmcs ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whmcs-dash/whmcs-dash6.webp))

- **UI Screenshot:** `whmcs-dash7.webp` — whmcs ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whmcs-dash/whmcs-dash7.webp))

#### Orders Management

- To create a new order, click the “Create” button on the orders page. Select the client from the dropdown, choose a payment method, and enter a promotion code if applicable. Check the boxes for Order Confirmation, Generate Invoice, and Send Email as needed.
- Next, select the product or service from the dropdown, enter the domain name, choose the billing cycle, specify the quantity, and set a price override if required. You can add multiple products by clicking “Add Another Product/Service” or remove products using the “Remove Product/Service” option.
- The main page displays summary cards for Pending Orders, Active Orders, Fraud Orders, and Cancelled Orders with their respective counts. Order data comes from your WHMCS platform and is connected to our platform. The grid view shows detailed order information, including client name, order date, amount, payment method, payment status, and notes for each order.
- Line items display client name, amount, and domain information. Available actions include Pending, Accept, Cancel, and Fraud for status updates, Check Fraud for fraud verification if the module is available from the WHMCS platform, and Delete to remove orders. If you click one of those buttons dedicated to status, the status will be updated automatically.
- The orders that you create on our platform will be visible on the WHMCS platform, and the entry of orders done from the WHMCS platform will be visible on this platform.

- **UI Screenshot:** `whmcs-dash8.webp` — whmcs ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whmcs-dash/whmcs-dash8.webp))

- **UI Screenshot:** `whmcs-dash9.webp` — whmcs ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whmcs-dash/whmcs-dash9.webp))

#### Promotions Management

- The Promotions module displays a table showing all promotional codes with columns for Code, Type, Value, Recurring status, Start Date, Expiration Date, Max Uses, and Used count. Promotions data comes from your WHMCS platform and is connected to our platform. This allows you to monitor the effectiveness and usage of your promotional campaigns.
- The promotions that are created from the WHMCS will be visible on our platform through real-time updates.

- **UI Screenshot:** `whmcs-dash10.webp` — whmcs ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whmcs-dash/whmcs-dash10.webp))

#### Users Management

- To add a new user, click the “Create” button on the users page. Fill in the form with First Name, Last Name, Email, and Password information.
- The list page shows all users in a table with columns for Name, Email, Date Created, and Client Count. Users data comes from your WHMCS platform and is connected to our platform. You can use the Edit action to modify user information.
- By clicking the Edit button, you can update the user’s First Name, Last Name, and Email address. The password field is not available in the edit form for security purposes.

- **UI Screenshot:** `whmcs-dash11.webp` — whmcs ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whmcs-dash/whmcs-dash11.webp))

#### Clients Management

- To create a new client, click the “Create” button on the clients page. Fill in the required fields, including First Name, Last Name, Email, Password, City, State, Postcode, Country ISO Code, Phone Number, and Address. You can also enter optional information like Company Name and Client IP.
- The list page displays all clients in a table with columns for Name, Email, Company Name, Created Date, and Status. Client data comes from your WHMCS platform and is connected to our platform. Available actions include Contacts, Close, Show, Edit, and Delete.
- When clicking Edit, you can modify the client’s First Name, Last Name, Email, and Company Name. The Close action will close the client account, cancel any invoices, and set the status of all products to Cancelled or Terminated.
- When clicking Show, you can view comprehensive client information, including Client Details (Full Name, Company, Credit, Address, Email, Phone, Status, and Last Login Date, IP Address, and Host).
- The Users Details section shows all users associated with the client, displaying Full Name, Email, and Owner status if applicable.
- The Add-Ons section lists all client Add-Ons with Name, Status, Billing Cycle, Recurring amount, Setup Fee, Registration Date, Due Date, Invoice Date, and Payment Method.
- The Domains section displays client domains showing Name, Status, Billing Cycle, Register status, Recurring amount, Setup Fee, Registration Date, Due Date, Invoice Date, and Payment Method.
- The Products section shows client products with Name, Status, Order ID, Billing Cycle, Recurring amount, Registration Date, Due Date, Domain, and Payment Method.

- **UI Screenshot:** `whmcs-dash12.webp` — whmcs ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whmcs-dash/whmcs-dash12.webp))

- **UI Screenshot:** `whmcs-dash13.webp` — whmcs ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whmcs-dash/whmcs-dash13.webp))

#### Contacts Management

- To add a new contact, click the “Create” button on the contacts page. Fill in the required fields, including First Name, Last Name, and Email. You can also enter optional information like Address line 1, Address line 2, City, State, Postcode, Country, and Phone Number.
- The list page shows all contacts in a table with columns for Name, Email, Address, City, State, Postcode, Country, and Phone. Contact data comes from your WHMCS platform and is connected to our platform. Available actions include Edit and Delete.
- By clicking the Edit button, you can modify any of the contact information fields, including name, email, address details, and phone number.

- **UI Screenshot:** `whmcs-dash14.webp` — whmcs ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whmcs-dash/whmcs-dash14.webp))

#### Products Management

- The Products section displays product information in card format, showing Name and Description for each product. Product data comes from your WHMCS platform and is connected to our platform.
- The Product Details action allows you to view detailed product information that comes from real-time integration with your WHMCS system.

- **UI Screenshot:** `whmcs-dash15.webp` — whmcs ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whmcs-dash/whmcs-dash15.webp))

#### Announcements Management

- To create a new announcement, click the “Create” button. Fill in the required Title and Announcement content. Use the Published switch button to control whether the announcement is visible to users.
- The list page displays announcements in card format, showing the Title and Description for each announcement. Announcements data comes from your WHMCS platform and is connected to our platform. You can use the Delete action to remove announcements from the system.

- **UI Screenshot:** `whmcs-dash16.webp` — whmcs ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whmcs-dash/whmcs-dash16.webp))

##### Support Tickets Management

- The Support Tickets module starts with ticket status count cards showing different ticket statuses like In Progress, On Hold, Closed, and their respective counts.
- The list page displays all tickets in a table with columns for Ticket No, Subject, Status, Last Reply, Department, Requestor Name, Requestor Email, and Requestor Type. Support Tickets data comes from your WHMCS platform and is connected to our platform. Available actions include Block, Merge, Show, Edit, and Delete. You can also export the list of support tickets whenever you want.
- The Block action allows you to block an unregistered ticket sender with the option to delete the ticket. Note that deleting the ticket cannot be undone.
- The Merge action combines multiple tickets into a single ticket, which cannot be undone. By clicking the Merge button, enter a New Subject and select the tickets you want to merge from the multiple selection list.
- By clicking the edit button, you can modify the Subject, Department, Status, and Priority of the ticket.
- By clicking the view button, you can view the Ticket Basic Details card, displaying Subject, Status, Priority, Department, Requestor, Email, Date Opened, and Last Reply information.
- The Add Notes card allows you to add internal notes by entering a Message in the text area and clicking Add.
- Ticket Notes cards show existing notes with Name and Notes content, and you can delete individual notes.
- The Reply card lets you send responses by entering your message and clicking Send.
- The Ticket Communication card displays the conversation history showing Name, Time, and whether it’s a Reply or Answer, with options to Edit or Delete individual communications.
- The Support Tickets that you create on our platform will be visible on WHMCS platform, and the entry of Support Tickets done from WHMCS platform will be visible on this platform.

- **UI Screenshot:** `whmcs-dash17.webp` — whmcs ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whmcs-dash/whmcs-dash17.webp))

- **UI Screenshot:** `whmcs-dash18.webp` — whmcs ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whmcs-dash/whmcs-dash18.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (18 screenshots)

> [!TIP]
> **Visual UX Review:** As the most screenshot-rich integration in Batch 6 (15 product images and 18 documentation images), WHMCS presents a full mini-ERP workspace inside Dash SaaS: multi-card dashboards (Activity Log, Currencies, Payment Methods, Staff Online), 3-card Server Health strip, 4-status KPI header strips on Orders and Support Tickets, card grids for Products and Announcements, and dense operational tables for Promotions, Users, Clients, Contacts, and Tickets. Security hygiene is visible in the Users edit form omitting the password field, though high-impact actions like Client Close, Ticket Delete, and Ticket Merge execute irreversible mutations on live WHMCS data.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | WHMCS Configuration | `whmcs-dash1.webp` | whmcs | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whmcs-dash/whmcs-dash1.webp) |
| 2 | System Dashboard | `whmcs-dash2.webp` | whmcs | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whmcs-dash/whmcs-dash2.webp) |
| 3 | System Dashboard | `whmcs-dash3.webp` | whmcs | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whmcs-dash/whmcs-dash3.webp) |
| 4 | System Dashboard | `whmcs-dash4.webp` | whmcs | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whmcs-dash/whmcs-dash4.webp) |
| 5 | System Dashboard | `whmcs-dash5.webp` | whmcs | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whmcs-dash/whmcs-dash5.webp) |
| 6 | Server Health | `whmcs-dash6.webp` | whmcs | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whmcs-dash/whmcs-dash6.webp) |
| 7 | Server Health | `whmcs-dash7.webp` | whmcs | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whmcs-dash/whmcs-dash7.webp) |
| 8 | Orders Management | `whmcs-dash8.webp` | whmcs | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whmcs-dash/whmcs-dash8.webp) |
| 9 | Orders Management | `whmcs-dash9.webp` | whmcs | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whmcs-dash/whmcs-dash9.webp) |
| 10 | Promotions Management | `whmcs-dash10.webp` | whmcs | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whmcs-dash/whmcs-dash10.webp) |
| 11 | Users Management | `whmcs-dash11.webp` | whmcs | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whmcs-dash/whmcs-dash11.webp) |
| 12 | Clients Management | `whmcs-dash12.webp` | whmcs | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whmcs-dash/whmcs-dash12.webp) |
| 13 | Clients Management | `whmcs-dash13.webp` | whmcs | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whmcs-dash/whmcs-dash13.webp) |
| 14 | Contacts Management | `whmcs-dash14.webp` | whmcs | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whmcs-dash/whmcs-dash14.webp) |
| 15 | Products Management | `whmcs-dash15.webp` | whmcs | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whmcs-dash/whmcs-dash15.webp) |
| 16 | Announcements Management | `whmcs-dash16.webp` | whmcs | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whmcs-dash/whmcs-dash16.webp) |
| 17 | Support Tickets Management | `whmcs-dash17.webp` | whmcs | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whmcs-dash/whmcs-dash17.webp) |
| 18 | Support Tickets Management | `whmcs-dash18.webp` | whmcs | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whmcs-dash/whmcs-dash18.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 25 June 2025 | **Last Update:** 11 February 2026
- **Tracked Releases in Master Changelog:** 1
- **v6.5** (July 14th 2025) [Added]: Add-on : WHMCS Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Enforce Dual-Confirmation Safeguards and IP Allowlist Guidance for Irreversible WHMCS Actions

Close Client (which cancels invoices), Block+Delete Ticket, and Merge Ticket are documented as irreversible. Add typed confirmation modals, role-based permission gates separating Support Agents from Billing/Close rights, and surface the server's outbound static IP in WHMCS Settings for WHMCS API IP whitelisting.

### 6.2 [Architecture & API] Add Webhook-Backed Local Caching and Rate-Limit Resilience

Live pass-through API calls on every page load (Dashboard, Clients, Orders, Tickets) introduce high latency and can hit WHMCS API rate limits or fail completely during WHMCS maintenance. Introduce short-TTL caching plus WHMCS Hook webhooks to push order/ticket changes asynchronously.

### 6.3 [Workflow & Automation] Sync WHMCS Orders and Closed Invoices into Core Accounting & Double Entry

Currently WHMCS operates as a siloed proxy screen disconnected from WorkDo's Accounting/Invoice ledgers. Provide optional ledger posting rules so accepted WHMCS orders, currency exchange rates, and hosting renewals reconcile cleanly with company revenue accounts.

### 6.4 [Master HRMS Integration] Link WHMCS Staff Online Telemetry and Support Ticket Workload to HR Rosters & Performance

For hosting/IT companies running Master HRMS, correlate WHMCS Staff Online login logs and resolved Support Ticket counts with employee shift attendance, overtime approvals, and helpdesk KPI bonus calculations.
