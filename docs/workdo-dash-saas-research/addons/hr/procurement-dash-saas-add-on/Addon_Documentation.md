# Procurement — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/procurement-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Procurement – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage procurement processes, vendors, and purchasing operations in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/procurement-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Procurement |
| **Documented Sections** | 25 |
| **Documentation Word Count** | 3270 words |
| **Embedded Workflow Screenshots** | 27 images |
| **Cross-Module References** | Contract, System Setup, Workflow, Procurement |
| **Detected UI Actions** | Schedule, Convert, View, Create, Edit, Delete, Search, Filter, Kanban, Submit, Track, Save Changes |

---

## 2. End-to-End Functional Flow Explanation

Administrators first configure System Setup taxonomies (RFx Categories, RFx Stages, Budget Types, RFx Locations, RFx Contract Types, Custom Questions) and customize the public vendor portal (Brand, Organization profile, Need Help, Proposal Tips, What Happens Next, FAQ). Buyers then create RFx opportunities specifying Item-repeater or RFX billing details, timelines, and status (Active/Inactive), publishing them to the portal. Vendors apply online (or staff add RFx Applicants/Applications manually), receiving a Tracking ID and progressing across List/Kanban stages with optional Archiving. Evaluators schedule interviews via Manage Interview Schedules and advance winning bidders into Manage Vendor On-Boardings; once onboarding status reaches Confirmed, clicking Convert to Vendor writes the formal supplier record into RFx Vendors.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Configure RFx Taxonomies, Custom Questions & Portal CMS"] --> B["Publish RFx Opportunity with Item or RFX Billing"]
  B --> C["Collect Vendor Proposals & Assign Tracking IDs"]
  C --> D["Screen Bids via List/Kanban & Archive Non-Viable Entries"]
  D --> E["Schedule & Complete Vendor Evaluation Interviews"]
  E --> F["Create Vendor On-Boarding with Joining Date & Budget"]
  F --> G{"Onboarding Confirmed?"}
  G -->|"Yes"| H["Convert to Official RFx Vendor Record"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| RFx Creation & Portal Publication | Buyer chooses Billing Type (Item repeater or RFX), selects Category/Location/Contract Type, sets Active status, and submits Manage RFx. | Validates start/end dates, binds selected custom questions and line-item repeaters, generates RFx Code, and indexes active solicitation. | RFx appears in Manage RFx table (Code, Title, Category, Location, Contract Type, End Date, Status, Featured) and goes live on the filterable vendor portal. |
| Bid Intake & Archival Management | Vendor submits proposal via portal or buyer clicks Archive/Unarchive on an application in Manage RFx Applications. | Generates Tracking ID and stores proposal uploads/ratings; Archive moves the record out of active pipeline queries without destructive deletion. | Application displays in List and Kanban views by stage; archived records transfer to Archive RFx Applications and can be restored anytime via Unarchive. |
| Vendor Interview Coordination | Procurement staff schedules an interview from Manage Interview Schedules selecting an RFx Application, Interviewer, Date, and Time. | Links applicant and internal interviewer, initializes status to Scheduled, and populates calendar feeds. | Interview renders on the Company Dashboard calendar (month/week/day) and the assigned evaluator's Staff Dashboard under 'My Interviews'. |
| Vendor Onboarding & Conversion | Procurement manager confirms a Vendor On-Boarding record and clicks Convert to Vendor in the Action column. | Verifies Confirmed onboarding status, generates a unique Vendor Code, maps contact/company/tax metadata, and persists a formal RFx Vendor entity. | Supplier appears exclusively after conversion inside the RFx Vendors directory (User, Vendor Code, Company Name, Contact Person, Email, Tax Number) and updates funnel conversion stats. |


### Documented Data Table Schemas
- **Columns:** Tracking ID, Profile, Name, Email, Phone, RFX Title, Rating, and Application Type
- **Columns:** Application Name, Interviewer, Date, Time, and Status dropdown (Scheduled, Completed, Cancelled) managed
- **Columns:** Name, Email, Phone, Joining Date, Budget, Rfx Type, Status and Budget Duration
- **Columns:** User, Vendor Code, Company Name, Contact Person, Email and Tax Number
- **Columns:** Category Name and Actions
- **Columns:** Name and Actions
- **Columns:** Budget Type Name and Actions
- **Columns:** RFx Locations and Actions
- **Columns:** RFx Contract Types and Actions
- **Columns:** Question Text, Question Type, Required Status (displayed as Yes/No), and Actions


### Documented Lifecycle & Status Transitions
- Status from the dropdown (Active or Inactive)
- status from the dropdown (Pending

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Procurement Add-On helps organizations manage the entire Procurement process from creating RFxs (Request for Information, Quotation, Proposal) to handling Applications, Scheduling Interviews, and Onboarding Vendors. It allows users to publish RFxs, track Applications, Schedule Interviews, and Convert successful Applicants into Vendors efficiently. The system connects multiple sections such as Dashboard, Manage RFx, Manage RFx Application, Manage RFx Applicant, Manage Archive RFx Application, Manage Vendor On-Boarding, and Manage Vendor to provide a complete Procurement workflow.

### How To Install the Add-On?

To Set Up the Procurement Add-On, you can follow this link: Setup Add-On.

### How to Use the Procurement Add-On?


#### Company & HR Dashboard

- The Procurement Management Dashboard provides administrators with a comprehensive overview of their organization’s procurement operations. This centralized hub allows you to monitor all aspects of your procurement process without navigating between multiple screens.
- The dashboard includes a Copy Portal Link button to quickly copy the vendor portal URL and a View Portal button to preview the vendor portal in a new tab. Key metrics are displayed at the top, including total RFXs, Total RFx Applications, Total RFx Active, Total Interviews, and Total Onboarded, giving instant insight into procurement activity.
- A visual calendar shows all scheduled interviews with month, week, and day views, allowing users to easily track appointments and view interview details with color-coded status indicators for scheduled, completed, and cancelled interviews. Donut charts summarize the status of applications (Applied, Phone Screen, Interview, Hired, Rejected) and RFXs (Active, Closed, Draft) for quick progress tracking with interactive click-to-filter functionality.
- A funnel chart displays the full procurement journey from RFX creation, applications, interviews, to vendor onboarding, helping identify process strengths and gaps with conversion rates and drop-off analysis. The Urgent Tasks section highlights pending or rescheduled interviews with Review buttons to directly open related pages, new RFx publications, completed interviews, and successful vendor onboardings. The Welcome Card provides customizable welcome messages and portal sharing functionality with QR code generation for mobile access.

#### Staff Dashboard

- The Staff Dashboard is designed for procurement team members to track their assigned responsibilities and contributions. This focused interface displays information relevant to your specific role in the procurement process with limited permissions based on staff role.
- The summary cards display your personal statistics including interviews you’ve been assigned to conduct, applications you’re reviewing, and procurement activities under your management. This helps you track your workload and contributions to the organization’s procurement goals with personal productivity metrics.
- The My Interviews section shows your assigned interview schedule with applicant details, RFx information, and interview status with direct access to interview management functions. The calendar view focuses on your personal schedule, showing only interviews where you’re the assigned interviewer with status update capabilities.

- **UI Screenshot:** `procurement-dash1.webp` — procurement ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash1.webp))

#### Manage RFx

- To create a new RFx, click the “Create” button at the top of the page. Fill in the RFx Title, select the Start Date and End Date, and choose the Status from the dropdown (Active or Inactive). Select Category from the Category dropdown, which comes from RFx Category in System Setup. Next, select Location from the Location dropdown, which comes from RFx Location in System Setup. Select Contract Types from the Contract Types dropdown, which comes from RFx Contract Types in System Setup. Choose the RFx Type, and enter the required Skills. You may add multiple skills. Then enter the Position, Budget From, and Budget To. You can also select Custom Questions, which are pulled from the Custom Questions module in System Setup. Finally, enter the Description, Requirements, and Terms & Conditions, and choose whether to display the Terms & Conditions on the application form. You may also mark the RFx as Featured.
- In the Purchase Details section, select the Billing Type. You can choose Item, which allows you to add multiple items using the repeater, or choose RFX, which allows you to add multiple RFx items using the repeater. All items are fetched from the base items, ensuring consistency and accuracy in item selection across the system.
- The RFx listing table displays important information, including Code, Title, Category Name, Location Name, Contract Type, End Date, RFx Type, Status, and Featured. You can manage each RFx using the actions provided in the table.
- In the Actions column, Clicking the View button displays the RFx details, including options to edit the record. The Edit button lets you modify the existing RFx, while the Delete button allows you to remove it from the system.

- **UI Screenshot:** `procurement-dash2.webp` — procurement ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash2.webp))

- All Active RFx entries are displayed on the frontend site. Users can click the “View Details” button to see the complete RFx requirements and descriptions. To apply for an RFx, users can click the “Apply Now” button. All submitted application data will be visible under the “Applied” stage in the RFx Application section.

- **UI Screenshot:** `procurement-dash3.webp` — procurement ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash3.webp))

#### Manage RFx Applicant

- To add a new applicant, click the “Create” button. At the top of the RFx Applicant page. Enter Name, Email, Phone, Date of Birth, select Gender, enter Country, City, State, and Profile Document and Proposal Document.
- The list page shows all RFx Applicants with columns displaying Profile, Name, Email, Phone, Gender and Country. You can use the Search and Filters buttons to find Applicants information.
- In the Actions column, click on the “View” button you can see the Applicant Details,click on the “Edit” button you can modify the existing applicant record. click on the “Delete” button and you can remove the applicant record.

- **UI Screenshot:** `procurement-dash4.webp` — procurement ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash4.webp))

#### Manage Rfx Applications

- To create a new RFx Application, click the “Create” button and select the RFx from the dropdown. Choose the Application Type—either New or RFx Applicant. If you select New, you must manually enter all applicant details such as Name, Email, Phone Number, Date of Birth, Gender, Country, City, State, Profile Document, and Proposal Document. If you select RFx Applicant, the form will automatically populate with the applicant’s saved information, making the process faster and more accurate. After that, enter the Cover Letter, select the Bid Type (Competitive or Non-Competitive), enter the Bid Total, and provide answers to all Application Questions. Once all details are completed, click the “Create” button to add the application to the list.
- The list page displays all RFX Applications with columns such as Tracking ID, Profile, Name, Email, Phone, RFX Title, Rating, and Application Type. You can use the Search and Filter options to quickly locate specific application records.
- In the Actions column, clicking the “Archive” button will move the selected application to the Archive RFX Applications section. Clicking the “Unarchive” button will restore the application back to the main RFX Applications list. This helps manage active and archived applications efficiently.

- **UI Screenshot:** `procurement-dash5.webp` — procurement ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash5.webp))

- When you click the “View” button, you will be redirected to the View RFX Application page. This page displays complete applicant details, including Name, Email, Phone Number, Date of Birth, Gender, and Address under Personal Information. Under RFX Information, you can view the RFX Title, Application Type, Stage, Bid Type, Billing Type, Bid Total, Application Date, and Rating. You can also update the Rating and edit the Skills if needed. Additionally, the page includes the Applicant Notes section, where you can add, edit, or delete notes, as well as the Cover Letter and Attachments sections, where you can view and delete uploaded files.

- **UI Screenshot:** `procurement-dash6.webp` — procurement ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash6.webp))

- To modify an existing application, click the “Edit” button in the Actions column. To remove an application entirely, click the “Delete” button.
- In the Kanban View, you can click the “Kanban View” button to display all applications as cards organized under their respective stages. This view allows you to drag and drop the cards between stages to easily update the application status.
- Each application card displays key details such as the applicant’s image, name, rating, title, and created date, making it easy to identify and manage applications at a glance.
- The number of applications in each stage is shown next to the stage name, helping you quickly understand the workload and progress in every stage.

- **UI Screenshot:** `procurement-dash7.webp` — procurement ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash7.webp))

- You can also apply for an RFx opportunity directly from the frontend homepage. Multiple RFx opportunities are listed under the Available Opportunities section. Click the “Apply Now” button on any opportunity to open the Apply for Opportunity page. This page displays the Opportunity Summary along with the application form.
- In the application form, enter your Personal Information, including Name, Email Address, Phone Number, Date of Birth, and Gender. Select the Bid Type (Competitive or Non-Competitive), and enter the Bid Amount, Country, State, and City. Upload the required documents such as your Profile and Proposal. Next, answer the Application Questions provided for the RFx.
- Below this section, you will see the Billing Information, which includes the Billing Type and an Items table showing Item Name, Unit Price, Quantity, Discount (%), Tax (%), and Item Total. The total Bid Amount is also displayed. You can click the “Edit” button to modify the Billing Information if needed.
- After completing all fields, click the “Submit Your Application” button to save and submit the application.
- You can track the status of your submitted application by clicking the “Track Application” button at the top of the page. This opens the Check Your Proposal Status page. Enter your Tracking ID and Email Address, then click the “Track Proposal” button to view your proposal details and current status.

- **UI Screenshot:** `procurement-dash8.webp` — procurement ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash8.webp))

#### Archive RFx Applications

- The Archive RFX Applications page allows you to manage all applications that have been archived. When an application is archived, its details appear on this page for review and management.
- The listing page displays all archived RFX applications with key details such as Tracking ID, Profile, Name, Email, Phone, Application Type, RFX Title, and Rating. You can also use the Search and Filter options to quickly find specific archived application records.
- In the Actions column, clicking on “Unarchive” will restore the record. Once unarchived, the application is removed from the Archive RFX Applications page and becomes visible again on the main RFX Applications page. Additionally, clicking on the “View” button allows you to see the complete details of the archived RFX application.

- **UI Screenshot:** `procurement-dash9.webp` — procurement ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash9.webp))

#### Manage Interview Schedules

- To schedule interviews, click the “Create” button. at the top of the interview schedules page. Selecting the Application from the dropdown is fetched from the RFX Application Module. Selecting the Interviewer from the dropdown is fetched from the Users Module. Select the date and time, and enter the Comment.
- Once all details are completed, click the “Create” button for the interview schedule.
- The list page displays all interview schedules with columns such as Application Name, Interviewer, Date, Time, and Status dropdown (Scheduled, Completed, Cancelled) managed. You can also use the Search and Filter options to quickly find specific interview schedule records.
- In the Actions column, click on the “View” button and you can see the Interview Schedule Details. Click on the “Edit” button and you can modify the Interview Schedule record details. And click on the “Delete” button you can remove the Interview Schedule record.

- **UI Screenshot:** `procurement-dash10.webp` — procurement ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash10.webp))

- When you click the “Calendar View” button, you will be taken to the Interview Calendar page. The calendar displays each interview on its scheduled date, allowing you to clearly view all upcoming interviews. Below the calendar, you can also see a detailed list of all interview schedules. If you need to remove an interview, simply click the Delete button to delete the schedule.`

- **UI Screenshot:** `procurement-dash11.webp` — procurement ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash11.webp))

- You can track the status of your submitted application from the frontend by clicking the “Track Application” button at the top of the page. This opens the Check Your Proposal Status page, where you can enter your Tracking ID and Email Address. After clicking the “Track Proposal” button, you can view all proposal details, including the current status and interview schedule information. This feature allows you to easily monitor the progress of your application at any time.

- **UI Screenshot:** `procurement-dash12.webp` — procurement ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash12.webp))

- **UI Screenshot:** `procurement-dash13.webp` — procurement ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash13.webp))

#### Manage Vendor On-Boardings

- To create vendor onboarding, click the “Create” button. at the top of the vendor on boardings page. Selecting the Application from the dropdown is fetched from the RFX Application Module, Select the Joining Date, Days Of Week, Budget, Select the Budget Type from the dropdown is fetch from system setup Budget Types module, Select the Budget Duration from the dropdown (Monthly or Weekly), select the Rfx Type from the dropdown (RFI, RFQ, RFP) and Select the status from the dropdown (Pending. Cancel, Confirm).
- Once all details are completed, click the “Create” button for the vendor on boarding.
- The list page displays all vendors on boarding with columns such as Name, Email, Phone, Joining Date, Budget, Rfx Type, Status and Budget Duration. You can also use the Search and Filter options to quickly find specific vendors on boarding records.
- Click Convert to Vendor in the action column when status is confirmed to convert the applicant into a vendor – data will only be visible in the vendor list after conversion. Click the Edit button in the action column to modify vendor onboarding details. Click the Delete button in the action column to remove the record.

- **UI Screenshot:** `procurement-dash14.webp` — procurement ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash14.webp))

#### RFx Vendors

- When the vendor on boardings in the action column clicks on the “Convert to Vendor” button and that record converts into a vendor and that vendor details are added in this RFX Vendors page list.
- The list page displays all RFX Vendors with columns such as User, Vendor Code, Company Name, Contact Person, Email and Tax Number.

- **UI Screenshot:** `procurement-dash15.webp` — procurement ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash15.webp))

### System Setup


#### Manage RFx Category

- To add a new category, click the “Create” button at the top of the page and enter the Category Name which will be displayed as a dropdown option when creating RFxs. Once the category name is filled in, click the Create button to save the category.
- The list page displays all category records in a table with columns for Category Name and Actions. From the action column, you can Edit a category to update its name or Delete a category when it is no longer needed.

- **UI Screenshot:** `procurement-dash16.webp` — procurement ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash16.webp))

#### Manage RFx Stage

- To add a new stage, click the “Create” button at the top of the page and enter the Stage Title which will be displayed in the Interview Schedule Calendar View, RFx Application List, and Kanban Grid Views. Once the stage title is filled in, click the Create button to save the stage.
- The list page displays all stage records in a table with columns for Name and Actions. From the action column, you can Edit a stage to update its title or Delete a stage when it is no longer needed. These stages are crucial for application workflow management and provide visual tracking in the Kanban view where applications can be moved between stages using drag-and-drop functionality.

- **UI Screenshot:** `procurement-dash17.webp` — procurement ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash17.webp))

#### Manage Budget Type

- To add a new budget type, click the “Create” button at the top of the page and enter the Budget Type Name which will be available as a selection option when creating vendor onboarding records. Once the budget type name is filled in, click the Create button to save the budget type.
- The list page displays all budget type records in a table with columns for Budget Type Name and Actions. From the action column, you can Edit a budget type to update its name or Delete a budget type when it is no longer needed. These budget types help categorize and manage different financial arrangements with vendors during the onboarding process.

- **UI Screenshot:** `procurement-dash18.webp` — procurement ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash18.webp))

#### RFx Locations

- To add a new location, click the “Create” button at the top of the page and enter the Location Name which will be displayed as a dropdown option during RFx creation and used for location-based filtering. Once the location name is filled in, click the Create button to save the location.
- The list page displays all location records in a table with columns for RFx Locations and Actions. From the action column, you can Edit a location to update its name or Delete a location when it is no longer needed.

- **UI Screenshot:** `procurement-dash19.webp` — procurement ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash19.webp))

#### RFx Contract Types

- To add a new contract type, click the “Create” button at the top of the page and enter the Contract Type Name which will be displayed as a dropdown option during RFx creation and used for contract-based classification. Once the contract type name is filled in, click the Create button to save the contract type.
- The list page displays all contract type records in a table with columns for RFx Contract Types and Actions. From the action column, you can Edit a contract type to update its name or Delete a contract type when it is no longer needed.

- **UI Screenshot:** `procurement-dash20.webp` — procurement ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash20.webp))

#### Custom Questions

- To add a new custom question, click the “Create” button at the top of the page and enter the Question Text, select the Question Type from available options, toggle the Required Field setting to make the question mandatory or optional, and set the Active Status to control question availability. Once all question details are configured, click the Create button to save the custom question.
- The list page displays all custom question records in a table with columns for Question Text, Question Type, Required Status (displayed as Yes/No), and Actions. From the action column, you can Edit a custom question to update its configuration or Delete a custom question when it is no longer needed.

- **UI Screenshot:** `procurement-dash21.webp` — procurement ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash21.webp))

#### Brand Settings

- In the Brand Settings section, you can configure your basic website identity elements. Enter your Title Text, Footer Text, to establish your brand presence. Upload your Site Logo, and Favicon to ensure consistent branding across your website.
- Below you can manage the Dashboard Welcome Card Settings section allows you to customize the welcome card displayed on the dashboard. In this section, you can enter the Card Title, Card Description, Button Text, and Button Icon to control how the welcome message appears to users. After filling in all the required details, click the Save Changes button to store the settings.
- Once saved, these details will automatically appear on the Dashboard page, ensuring the welcome card reflects the updated content and provides users with clear guidance and quick access to the frontend website or key actions.

- **UI Screenshot:** `procurement-dash22.webp` — procurement ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash22.webp))

#### About the Organization

- In the About the Organization section, enter details such as Our Mission, Organization Size, and Industry to enhance the company’s profile and visual appeal. On the frontend homepage, the Available Opportunities section displays all active opportunities. When a user clicks the “View Details” button on any opportunity, they are redirected to the opportunity details page. On this page, the About the Company section shows all the organization information you have added.

- **UI Screenshot:** `procurement-dash23.webp` — procurement ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash23.webp))

#### Need Help?

- In the Need Help section, enter details such as the Description, Email, and Phone Number to provide clear support information and improve the visual appeal. On the frontend, these details appear on the Application Tracking Details page, where users can easily view the Need Help? section for assistance.

- **UI Screenshot:** `procurement-dash24.webp` — procurement ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash24.webp))

#### Proposal Tips Section

- In the Proposal Tips section, enter each Proposal Tip, and click the Add Tip button to include multiple tips for better guidance and improved visual appeal. On the frontend, these tips are displayed on the Apply for Opportunity page under the Proposal Tips section, helping applicants submit stronger and more effective proposals.

- **UI Screenshot:** `procurement-dash25.webp` — procurement ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash25.webp))

#### What Happens Next Section

- In the What Happens Next section, enter the details for each step, including the Step Title, Icon, and Description. Click the Add Step button to add multiple steps, providing clearer guidance and an enhanced visual experience. On the frontend, these steps appear on the success page after an application is submitted, allowing applicants to clearly understand what will happen next in the process.

- **UI Screenshot:** `procurement-dash26.webp` — procurement ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash26.webp))

#### FAQ

- In the FAQ section, enter the Question and Answer, then click the Add FAQ button to add multiple FAQ items for better guidance and improved visual appeal. On the frontend, these FAQs appear on the Check Your Proposal Status page, where users can view all the Frequently Asked Questions listed below the proposal tracking details.

- **UI Screenshot:** `procurement-dash27.webp` — procurement ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash27.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (27 screenshots)

> [!TIP]
> **Visual UX Review:** Documented across 27 screenshots and 9 product images, Procurement closely mirrors Recruitment's polished visual architecture: an executive Company & HR Dashboard with a full procurement conversion funnel chart, color-coded interview calendar, and portal quick-links, complemented by List/Kanban/Archive views and a multi-section public portal CMS. However, its HR-derived lineage shows subtly in applicant fields like Gender and Date of Birth, which feel awkward for corporate B2B vendor procurement.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Staff Dashboard | `procurement-dash1.webp` | procurement | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash1.webp) |
| 2 | Manage RFx | `procurement-dash2.webp` | procurement | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash2.webp) |
| 3 | Manage RFx | `procurement-dash3.webp` | procurement | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash3.webp) |
| 4 | Manage RFx Applicant | `procurement-dash4.webp` | procurement | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash4.webp) |
| 5 | Manage Rfx Applications | `procurement-dash5.webp` | procurement | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash5.webp) |
| 6 | Manage Rfx Applications | `procurement-dash6.webp` | procurement | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash6.webp) |
| 7 | Manage Rfx Applications | `procurement-dash7.webp` | procurement | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash7.webp) |
| 8 | Manage Rfx Applications | `procurement-dash8.webp` | procurement | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash8.webp) |
| 9 | Archive RFx Applications | `procurement-dash9.webp` | procurement | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash9.webp) |
| 10 | Manage Interview Schedules | `procurement-dash10.webp` | procurement | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash10.webp) |
| 11 | Manage Interview Schedules | `procurement-dash11.webp` | procurement | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash11.webp) |
| 12 | Manage Interview Schedules | `procurement-dash12.webp` | procurement | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash12.webp) |
| 13 | Manage Interview Schedules | `procurement-dash13.webp` | procurement | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash13.webp) |
| 14 | Manage Vendor On-Boardings | `procurement-dash14.webp` | procurement | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash14.webp) |
| 15 | RFx Vendors | `procurement-dash15.webp` | procurement | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash15.webp) |
| 16 | Manage RFx Category | `procurement-dash16.webp` | procurement | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash16.webp) |
| 17 | Manage RFx Stage | `procurement-dash17.webp` | procurement | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash17.webp) |
| 18 | Manage Budget Type | `procurement-dash18.webp` | procurement | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash18.webp) |
| 19 | RFx Locations | `procurement-dash19.webp` | procurement | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash19.webp) |
| 20 | RFx Contract Types | `procurement-dash20.webp` | procurement | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash20.webp) |
| 21 | Custom Questions | `procurement-dash21.webp` | procurement | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash21.webp) |
| 22 | Brand Settings | `procurement-dash22.webp` | procurement | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash22.webp) |
| 23 | About the Organization | `procurement-dash23.webp` | procurement | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash23.webp) |
| 24 | Need Help? | `procurement-dash24.webp` | procurement | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash24.webp) |
| 25 | Proposal Tips Section | `procurement-dash25.webp` | procurement | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash25.webp) |
| 26 | What Happens Next Section | `procurement-dash26.webp` | procurement | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash26.webp) |
| 27 | FAQ | `procurement-dash27.webp` | procurement | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/procurement-dash/procurement-dash27.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 23 July 2024 | **Last Update:** 06 October 2026
- **Tracked Releases in Master Changelog:** 5
- **v8.4** (October 6th 2026) [Updated]: Improved responsive UI & RTL in Procurement Add-on : Procurement Updated
- **v8.2** (September 9th 2026) [Updated]: UI Improvements in Procurement Add-on : Procurement Updated
- **v8.1** (August 26th 2026) [Updated]: UI Improvements in Procurement Add-on : Procurement Updated
- **v5.1** (September 25th 2024) [Added]: Add-on : Procurement Added
- **v4.5** (August 7th 2024) [Added]: Add-on : Procurement Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [UX & UI] Side-by-Side Bid Comparison Matrix & B2B Supplier Schema Cleanup

Replace HR-centric applicant fields (Gender, DOB) with B2B vendor qualification attributes (DUNS/Tax ID, ISO certifications, insurance expiry, payment terms) and add a weighted multi-vendor side-by-side price/compliance comparison table per RFx.

### 6.2 [Workflow & Automation] Sealed-Bid Vaulting, Multi-Tier PO Approvals & Reverse Auctions

Enforce sealed-bid encryption until the RFx closing timestamp to guarantee fair tendering, route winning RFx awards through threshold-based budget approvals, and auto-generate Purchase Orders directly from awarded Item lines.

### 6.3 [Architecture & API] Unified Accounting/Inventory Vendor Master Sync

Automatically synchronize converted RFx Vendors with Accounting AP Vendor ledgers, Contract Management, and Inventory Purchase modules via shared Vendor Master IDs instead of siloing suppliers in an isolated 'RFx Vendors' table.

### 6.4 [Security & Compliance] Conflict-of-Interest Declarations, KYB Verification & Audit Trails

Require evaluators to sign digital Conflict-of-Interest attestations before viewing bids, validate vendor tax/sanctions registries (KYB), and preserve immutable versioned audit logs of every bid revision and scoring decision.

### 6.5 [Master HRMS Integration] HR Staffing Agency & Contractor Vendor Sourcing Alignment

Allow Master HRMS to use the RFx workflow specifically for contingent workforce staffing agencies, training vendors, and benefits brokers—linking approved vendor rate cards directly to Recruitment agencies and Contractor Payroll.
