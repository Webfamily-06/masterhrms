# Mobile Service Management — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/mobile-service-management-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Mobile Service Management – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage mobile device services, repairs, and customer records in Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/mobile-service-management-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=MobileServiceManagement |
| **Documented Sections** | 30 |
| **Documentation Word Count** | 2549 words |
| **Embedded Workflow Screenshots** | 41 images |
| **Cross-Module References** | Account, Invoice, Contract, System Setup, Workflow |
| **Detected UI Actions** | Create, Search, Approve, Reject, Delete, View, Assign, Edit, Filter, Download |

---

## 2. End-to-End Functional Flow Explanation

Repair shop owners configure System Setup by registering supported Device Brands, defining custom color/icon Tracking Statuses (reordered via drag-and-drop), publishing core Product & Service items (`Type = Service`), and customizing their multi-language public website (including Google Maps repair center location and weekday Service Hours). Customers submit repair requests online with issue descriptions and attachments—or staff create tickets manually—entering `Pending Requests`. Managers review and click `Approve` (automatically moving the ticket into active `Service Requests` and emailing the customer) or `Reject`. Inside `Service Requests`, dispatchers set priority (Standard, Priority, Emergency), click `Assign Technician` (pushing the ticket onto the technician's Staff Dashboard), advance custom tracking statuses, and click `End Repair` to archive the finished job into `Service History` with linked invoice and cleared payment receipts.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Setup Device Brands, Drag-Drop Tracking Statuses, Services & Website CMS"] --> B["Customer Books Online or Counter Creates Service Request"]
  B --> C["Review in Pending Requests (Approve + Email or Reject)"]
  C --> D["Move to Active Service Requests & Assign Technician"]
  D --> E["Update Custom Tracking Statuses on Staff Dashboard"]
  E --> F["Click End Repair and Archive to Service History"]
  F --> G["Generate Invoice, Clear Payment & Print Customer Receipt"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Pending Request Approval & Customer Alert | Shop manager clicks Approve or Reject on a customer submission in Pending Requests | Moves approved tickets to the Service Requests table and dispatches an automated status email—or flags rejected tickets in place | Updates Dashboard Pending Requests count, notifies the customer by email, and opens technician assignment actions |
| Technician Assignment & Staff Dashboard Sync | Coordinator clicks Assign Technician on an active Service Request and sets Priority (Standard, Priority, Emergency) | Binds the technician user ID and priority tier to the clickable Service ID record | Surfaces the job in My Recent Requests and increments Assigned Requests on that technician's Staff Dashboard |
| Custom Drag-and-Drop Tracking Status Progression | Company admin orders icon/color Tracking Statuses and technician advances the active repair stage | Persists custom stage order and current device tracking status for public lookup | Displays live color/icon repair progress to the customer via the storefront Service Tracking portal |
| End Repair Archiving & Payment Clearing | Technician clicks End Repair on an active Service Request and finance clears the linked invoice payment | Transitions the ticket out of active Service Requests into Service History and updates payment status from Pending to Cleared | Increments Total Completed and Total Income KPIs, shifts the Payment Status pie chart, and exposes invoice/receipt View inside Service History |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

Mobile Service Management is a comprehensive Add-On solution designed to streamline mobile device repair and service operations. The system enables businesses to manage service requests, track repairs, handle invoices, and provide customers with a complete online booking and tracking experience. The Add-On includes both backend management tools for staff and a customer-facing website where clients can book services, track repair progress, and make payments. Key features include request management, technician assignment, status tracking, invoice generation, and a fully customizable frontend website.

### How to Install the Add-On?

To Set Up the Mobile Service Management Add-On, you can follow this link: Setup Add-On.

### How to Use The Mobile Service Management Add-On?


#### Company Dashboard

- The Dashboard provides a complete overview of your mobile service business operations and quick access to important information.
- When you open the Dashboard, you’ll see Statistics Cards showing Total Requests, Pending Requests, Total Completed (repairs finished), and Total Income. These cards help you understand your business performance instantly.
- Below that, a Payment Status Pie chart shows Paid versus Pending payments. Helps track financial transactions at a glance.
- The Recent Payments section lists your latest payments with Service ID, Customer details, Device information, Payment amount, Status (like Pending, Cleared or Cancelled), and Date. This gives you quick access to recent payment records.
- Below the statistics, you’ll find the Recent Approved Requests Table displaying the latest 5 approved service requests. Each row shows the Service ID (click to see full details), Customer Name, Device, Priority level (Standard, Priority, Emergency), and Status information.
- The Dashboard also includes a frontend link copy feature that allows you to send the booking website link directly to clients for service requests. This makes it easy for customers to book and track their mobile service needs online.

- **UI Screenshot:** `mobile-service-management-dash1.webp` — Mobile Service Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash1.webp))

#### Staff Dashboard

- When you open the dashboard, you will see Statistics Cards displaying Assigned Requests, Completed, Pending, and Total Earnings. These cards provide a quick overview of your work performance.
- Below the statistics, the My Recent Requests table displays the latest five approved service requests. Each row shows the Service ID (clickable to view full details), Customer Name, Device, Priority Level (Standard, Priority, Emergency), and Status information.

- **UI Screenshot:** `mobile-service-management-dash2.webp` — Mobile Service Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash2.webp))

#### System Setup

- The system setup section allows you to configure how your frontend website appears to customers. This comprehensive customisation system is organised into several sub-sections, each with individual toggle switches that control visibility on the frontend.
- The system setup section also provides the foundational configuration for your mobile service operations, organising services into categories, device brands, and tracking statuses.

##### Device Brands

- To add a new device brand, click the “Create” button and enter the brand Name. This allows customers to specify their device manufacturer when booking services, such as Apple, Samsung, or Google.
- The list page shows all brands with the Name column, and you can edit or delete brands to keep your options current with market trends.

- **UI Screenshot:** `mobile-service-management-dash3.webp` — Mobile Service Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash3.webp))

##### Tracking Status

- To create a tracking status, click the “Create” button and configure the Icon, Tracking Status name, and Status colour. These statuses help customers understand their repair progress, such as “Received,” “Diagnosed,” “In Progress,”, “Awaiting Parts”, ”Testing” or “Completed”.
- The list displays the Icon with the Status colour and the Tracking Status name. Only Company administrators can drag and drop statuses to reorder and align them according to your repair workflow process.

- **UI Screenshot:** `mobile-service-management-dash4.webp` — Mobile Service Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash4.webp))

##### Site Settings

- In the Site Settings section, you can configure your basic website identity elements. Enter your Title, Subtitle, Footer Text, and Footer Description to establish your brand presence. Upload your Site Logo, Footer Logo, and Favicon to ensure consistent branding across your website.
- Once saved, these elements will appear throughout your frontend booking website, creating a professional brand experience. The Site Logo and Title display in the website header section along with the navigation menu containing Home, Services, FAQ (if enabled), About (if enabled), and Contact (if enabled) pages.
- The header also includes a Language Translate Dropdown and a Book Service Button. The Footer Logo, Text, and Description appear in the website footer section along with social media links and contact details.

- **UI Screenshot:** `mobile-service-management-dash5.webp` — Mobile Service Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash5.webp))

- **UI Screenshot:** `mobile-service-management-dash6.webp` — Mobile Service Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash6.webp))

##### Banner Section

- Enter your main Banner Title, Banner Subtitle, along a compelling Banner Image. You can also add an Image Icon and Image Text, and Description to enhance the visual appeal.

- **UI Screenshot:** `mobile-service-management-dash7.webp` — Mobile Service Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash7.webp))

- **UI Screenshot:** `mobile-service-management-dash8.webp` — Mobile Service Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash8.webp))

##### Home Section

- The Home Page Setup controls the main sections, like the Service Tracking Section, Our Expertise Section, CTA Section, and Testimonial Section that customers see when they visit your website. For each section, you can set a Title and Description that will be visible to customers when they visit your website.

- **UI Screenshot:** `mobile-service-management-dash9.webp` — Mobile Service Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash9.webp))

- **UI Screenshot:** `mobile-service-management-dash10.webp` — Mobile Service Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash10.webp))

- **UI Screenshot:** `mobile-service-management-dash11.webp` — Mobile Service Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash11.webp))

##### About Section

- Create your company story by entering a Title, Image Text, Description, and uploading an About Image. You can add multiple Facility & Features entries, each with its own title, to highlight what makes your service special.

- **UI Screenshot:** `mobile-service-management-dash12.webp` — Mobile Service Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash12.webp))

- **UI Screenshot:** `mobile-service-management-dash13.webp` — Mobile Service Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash13.webp))

##### About Title Section

- The About Title Section includes Our Story, CTA, Our Mission, and Our Team sections. For each section, you can set a Title and Description that will be visible to customers when they visit your website. This content helps communicate your brand identity, values, and goals in a clear and engaging way.

- **UI Screenshot:** `mobile-service-management-dash14.webp` — Mobile Service Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash14.webp))

- **UI Screenshot:** `mobile-service-management-dash15.webp` — Mobile Service Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash15.webp))

##### Contact Us

- The Contact Us page appears in the website navigation bar, making it easy for customers to reach you.

##### Contact Details

Configure your Contact Title, Phone, Email Address, and Emergency/Support contact information. This contact information displays throughout your website header, footer, and contact page.

##### Our Location

- Enter a Location Title and Complete Address to help customers find your repair centre.

##### Our Repair Centre

- Create a welcoming description with a Title and Description, then add Google Maps iframe code to help customers locate your physical repair centre. This information appears on the Contact page when customers need directions to your location.

##### Service Hours

- Set up your Hours Title, then select which weekdays you’re open or closed and enter specific start and end times for each day.

- **UI Screenshot:** `mobile-service-management-dash16.webp` — Mobile Service Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash16.webp))

- **UI Screenshot:** `mobile-service-management-dash17.webp` — Mobile Service Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash17.webp))

- **UI Screenshot:** `mobile-service-management-dash18.webp` — Mobile Service Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash18.webp))

##### Social Links

- This social media data also appears in your website footer. Add Social Media Icons and URLs for multiple platforms to connect with customers across different channels. These social links display in both the Contact page and inside the Follow Us section and the footer section of your website.

- **UI Screenshot:** `mobile-service-management-dash19.webp` — Mobile Service Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash19.webp))

- **UI Screenshot:** `mobile-service-management-dash20.webp` — Mobile Service Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash20.webp))

##### FAQs

- Add frequently asked Questions and Answers using the repeater function to address common customer concerns and reduce support inquiries.
- You can add multiple Frequently Asked Questions (FAQs) by entering a Question and Answer for each item. All added FAQs will be displayed on the FAQs page for customers to view.

- **UI Screenshot:** `mobile-service-management-dash21.webp` — Mobile Service Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash21.webp))

- **UI Screenshot:** `mobile-service-management-dash22.webp` — Mobile Service Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash22.webp))

##### Custom Pages

- Create additional pages by entering the page Name, Title, URL Slug and Content. When “Enable Page Footer” is ON, the page menu appears in the footer quick links for easy access.
- The list page displays all custom pages with “Create” button functionality, showing Name, Title, Slug, and Footer. You can edit or delete custom pages as needed, though default pages cannot be removed.

- **UI Screenshot:** `mobile-service-management-dash23.webp` — Mobile Service Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash23.webp))

- **UI Screenshot:** `mobile-service-management-dash24.webp` — Mobile Service Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash24.webp))

#### Services

- For the Book Service feature, services are fetched from the Items section under Product & Service, where the item type is set to Service.

- **UI Screenshot:** `mobile-service-management-dash25.webp` — Mobile Service Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash25.webp))

#### Pending Requests

- The Pending Requests section displays all service requests that have been submitted but are awaiting approval, including both frontend customer submissions requests, as well as any rejected requests.
- The list page provides a complete view with Search and Filters functionality. The table displays Service ID (clickable to show complete details), Customer Name, E-mail, Service(pulled from the Product & Service Items section), Priority level (Standard, Priority, or Emergency), current Request Status, Created Date, and available Actions.
- In the Actions column, you can click Approve to move the request to the Service Requests section. Click Reject to reject the request, which keeps it in this section but changes the status to rejected. Use Delete to permanently remove requests that are no longer needed. Click the View button to see the details.
- Once you approve a request, it automatically moves from Pending Requests to Service Requests, and customers receive email notifications about the status change.

- **UI Screenshot:** `mobile-service-management-dash26.webp` — Mobile Service Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash26.webp))

- Frontend customers can submit service requests through the Book Service Request form by entering their select the Service Type from the dropdown its load from the Product & Service Items Module, Select the Device Brand from the dropdown is load from the System setup in Device Brands, enter Device Model, choosing Urgency Priority level (Standard, Priority, Emergency), describing the issue, and uploading multiple Attachments
- Click on the Continue button to open the next Contact Information form in enter the Full Name, Email, Phone and Address.
- Click on the Continue button to open the Review Your Booking form. In this, you can see your Service Summary and Contact Info, Pricing section, you can also add Special Requests and check the Terms and Conditions & Privacy Policy.

- **UI Screenshot:** `mobile-service-management-dash27.webp` — Mobile Service Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash27.webp))

- **UI Screenshot:** `mobile-service-management-dash28.webp` — Mobile Service Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash28.webp))

- **UI Screenshot:** `mobile-service-management-dash29.webp` — Mobile Service Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash29.webp))

- Once submitted, requests appear in this Pending Requests section awaiting your approval, and customers receive email confirmation.

#### Service Requests

- The Service Requests section manages all approved service requests that are currently active and have not yet been completed. This is where you handle ongoing repair work and track progress.
- To create a new service request directly, click the “Create” button and fill in the customer details, including Customer Name, Mobile Number, Email Address, and Address. Select the appropriate Service from your Services section, choose the Device Brand from your Device Brands section, and enter the specific Device Model.
- Set the Priority level (Standard, Priority, or Emergency), add a description in the issue description field, include any Special Requests, and upload multiple Attachments if needed.

- **UI Screenshot:** `mobile-service-management-dash30.webp` — Mobile Service Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash30.webp))

- The list page displays all active requests with Search options. The table shows Request Service ID (clickable for complete details), Customer Name, E-mail, Service, Device Model, assigned Technician (comes from the User section), Priority, Tracking Status (comes from the Tracking Status section) and Created Date.
- In the Actions column, you have several options. Use “End Repair” to mark the service as completed, which moves it from Service Requests to Service History. Click “Assign Technician” to open a pop-up where you can select an available staff user and set the Estimated Completion Date.
- The “Show” action displays the complete service details, including Service Request Information, Customer Information, Issue Description, and Special Requests. It also shows Service Tracking, where you can update or change the tracking status as needed. Use “Edit” to modify the service information, and “Delete” to remove the request entirely.

- **UI Screenshot:** `mobile-service-management-dash31.webp` — Mobile Service Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash31.webp))

- This section connects directly to the frontend Service Tracking system, where customers can monitor their repair progress using their Service ID and Email Address.

- **UI Screenshot:** `mobile-service-management-dash32.webp` — Mobile Service Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash32.webp))

- **UI Screenshot:** `mobile-service-management-dash33.webp` — Mobile Service Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash33.webp))

#### Service History

- The Service History section contains all service requests for which the repair has been completed. This serves as an archive of finished work and helps track business performance over time. Only services with a completed repair will be displayed in this section.
- The list page provides Search and Filters functionality to help you manage completed services. The table displays Service ID (clickable to show complete details), Customer Name, E-mail, Service, Priority, Payment Status, assigned Technician (from User section), Created Date, and Completed At.
- In the Actions column, you can click “View” to view invoice details and payment status if an invoice was created for the completed service. You can also click “View” to see the full service history, including Service Request Information, Customer Information, Issue Description, Special Requests, and Service Tracking details.
- The “Delete” action allows you to remove completed requests from your history if needed.

- **UI Screenshot:** `mobile-service-management-dash34.webp` — Mobile Service Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash34.webp))

#### Payments

- To create a new payment, click the “Create” button at the top of the Payments page. Select the Service Request from the dropdown (only showing services that are approved or whose repair has been completed).
- Choose the Payment Date and select the Bank Account from the dropdown (loads from the Bank Account section). The Service Amount fills in automatically based on the selected service request. Enter the Repair Charge, and you’ll also see the Service Request Details displayed.
- You want to add Extra Charges, then click on the “Add Extra Charge” button you can add multiple extra charge sections, where you can enter the Description and Amount.
- The list page displays all invoices with Search and Filter options for easy organisation. The table shows Payment Number, Customer, Total Amount, Status, Payment Date, and Created At information.
- In the Actions column, you have multiple options. Click on the “Mark as Cleared” button, and your payment status update is “Cleared”. And the edit and delete buttons are hidden.
- Click on the “Cancel Payment” button, the payment status update is “Cancelled”, and the edit and delete buttons are hidden.
- Click on the “Download PDF” button, and you can download the invoice in PDF format. The “View” action displays the Payment Detail can also be seen. Use “Edit” to modify any Payment Detail, and “Delete” to remove the Payment Detail.

- **UI Screenshot:** `mobile-service-management-dash35.webp` — Mobile Service Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash35.webp))

#### Service Policies

- To create a new Service Policy, click the “Create” button at the top of the policies page. Enter a Policy Name, set the Response Time indicating how quickly you’ll acknowledge service requests, and define the Resolution Time showing your commitment to complete repairs. Add a detailed Description explaining what this policy covers and any specific terms or conditions.
- The list page provides Search functionality to manage all your service level agreements. The table displays Policy Name, Response Time, Resolution Time, and available Actions.
- In the Actions column, click “View” to see the policy details, “Edit” to modify the data, and “Delete” to remove the record. Service Policies help set clear customer expectations and ensure consistent service standards across your repair operations.

- **UI Screenshot:** `mobile-service-management-dash36.webp` — Mobile Service Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash36.webp))

#### Service Contracts

- To create a new service contract, click the “Create” button at the top of the contracts page. You need to enter the Customer Name who will be covered under this agreement, select the Contract Type that defines the service level, and set the Start Date and End Date to establish the contract duration. In the Contract Details field, specify the terms, conditions, and services covered under this agreement.
- The list page provides Search functionality to manage all your service agreements. The table displays Customer Name, Contract Type, Start Date, End Date, and available Actions.
- In the Actions column, click “View” to see the contract details, “Edit” to modify any terms, dates, or other information, and “Delete” to remove the record. Service contracts help establish ongoing relationships with customers and provide predictable service arrangements for regular maintenance or priority support.

- **UI Screenshot:** `mobile-service-management-dash37.webp` — Mobile Service Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash37.webp))

#### Contacts

- In the Contacts section, data submitted by customers from the frontend Contact Us form will be displayed automatically.
- The list page provides Search and Filter functionality to efficiently manage customer inquiries. The table displays First Name, Last Name, Email, Phone, Subject, Date, and available Actions.
- In the Actions column, click “Delete” to remove the selected record.

- **UI Screenshot:** `mobile-service-management-dash38.webp` — Mobile Service Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash38.webp))

- **UI Screenshot:** `mobile-service-management-dash39.webp` — Mobile Service Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash39.webp))

#### Reviews

- The Customer Reviews section displays all reviews submitted by customers through the frontend website after their service completion. This section is view-only, as reviews are Created by customers on the frontend.
- The list page provides Search functionality to review customer feedback efficiently. The table displays Name, Email, Rating, Service, Review, Date, and available Actions.
- Use the View button to see the complete review details. In the Actions column, click “Delete” to remove the selected record.
- Reviews can only be submitted by customers who have completed a service through the Service Details page review form, and each customer can submit only one review per completed service. Reviews display on the frontend only when available; otherwise, the Testimonials section remains hidden.

- **UI Screenshot:** `mobile-service-management-dash40.webp` — Mobile Service Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash40.webp))

- **UI Screenshot:** `mobile-service-management-dash41.webp` — Mobile Service Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash41.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (41 screenshots)

> [!TIP]
> **Visual UX Review:** Showcased across 9 product screenshots and an extensive 41-image documentation guide (refreshed in v8.7 with RTL and responsive UI), the platform combines a sleek multi-language repair storefront (complete with embedded service tracker and map) with dual Company and Staff dashboards. Clean drag-and-drop status badges and a strict three-bucket sidebar pipeline (`Pending Requests`, `Service Requests`, `Service History`) make high-volume bench throughput effortless to monitor.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Company Dashboard | `mobile-service-management-dash1.webp` | Mobile Service Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash1.webp) |
| 2 | Staff Dashboard | `mobile-service-management-dash2.webp` | Mobile Service Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash2.webp) |
| 3 | Device Brands | `mobile-service-management-dash3.webp` | Mobile Service Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash3.webp) |
| 4 | Tracking Status | `mobile-service-management-dash4.webp` | Mobile Service Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash4.webp) |
| 5 | Site Settings | `mobile-service-management-dash5.webp` | Mobile Service Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash5.webp) |
| 6 | Site Settings | `mobile-service-management-dash6.webp` | Mobile Service Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash6.webp) |
| 7 | Banner Section | `mobile-service-management-dash7.webp` | Mobile Service Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash7.webp) |
| 8 | Banner Section | `mobile-service-management-dash8.webp` | Mobile Service Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash8.webp) |
| 9 | Home Section | `mobile-service-management-dash9.webp` | Mobile Service Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash9.webp) |
| 10 | Home Section | `mobile-service-management-dash10.webp` | Mobile Service Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash10.webp) |
| 11 | Home Section | `mobile-service-management-dash11.webp` | Mobile Service Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash11.webp) |
| 12 | About Section | `mobile-service-management-dash12.webp` | Mobile Service Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash12.webp) |
| 13 | About Section | `mobile-service-management-dash13.webp` | Mobile Service Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash13.webp) |
| 14 | About Title Section | `mobile-service-management-dash14.webp` | Mobile Service Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash14.webp) |
| 15 | About Title Section | `mobile-service-management-dash15.webp` | Mobile Service Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash15.webp) |
| 16 | Service Hours | `mobile-service-management-dash16.webp` | Mobile Service Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash16.webp) |
| 17 | Service Hours | `mobile-service-management-dash17.webp` | Mobile Service Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash17.webp) |
| 18 | Service Hours | `mobile-service-management-dash18.webp` | Mobile Service Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash18.webp) |
| 19 | Social Links | `mobile-service-management-dash19.webp` | Mobile Service Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash19.webp) |
| 20 | Social Links | `mobile-service-management-dash20.webp` | Mobile Service Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash20.webp) |
| 21 | FAQs | `mobile-service-management-dash21.webp` | Mobile Service Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash21.webp) |
| 22 | FAQs | `mobile-service-management-dash22.webp` | Mobile Service Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash22.webp) |
| 23 | Custom Pages | `mobile-service-management-dash23.webp` | Mobile Service Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash23.webp) |
| 24 | Custom Pages | `mobile-service-management-dash24.webp` | Mobile Service Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash24.webp) |
| 25 | Services | `mobile-service-management-dash25.webp` | Mobile Service Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash25.webp) |
| 26 | Pending Requests | `mobile-service-management-dash26.webp` | Mobile Service Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash26.webp) |
| 27 | Pending Requests | `mobile-service-management-dash27.webp` | Mobile Service Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash27.webp) |
| 28 | Pending Requests | `mobile-service-management-dash28.webp` | Mobile Service Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash28.webp) |
| 29 | Pending Requests | `mobile-service-management-dash29.webp` | Mobile Service Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash29.webp) |
| 30 | Service Requests | `mobile-service-management-dash30.webp` | Mobile Service Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash30.webp) |
| 31 | Service Requests | `mobile-service-management-dash31.webp` | Mobile Service Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash31.webp) |
| 32 | Service Requests | `mobile-service-management-dash32.webp` | Mobile Service Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash32.webp) |
| 33 | Service Requests | `mobile-service-management-dash33.webp` | Mobile Service Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash33.webp) |
| 34 | Service History | `mobile-service-management-dash34.webp` | Mobile Service Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash34.webp) |
| 35 | Payments | `mobile-service-management-dash35.webp` | Mobile Service Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash35.webp) |
| 36 | Service Policies | `mobile-service-management-dash36.webp` | Mobile Service Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash36.webp) |
| 37 | Service Contracts | `mobile-service-management-dash37.webp` | Mobile Service Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash37.webp) |
| 38 | Contacts | `mobile-service-management-dash38.webp` | Mobile Service Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash38.webp) |
| 39 | Contacts | `mobile-service-management-dash39.webp` | Mobile Service Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash39.webp) |
| 40 | Reviews | `mobile-service-management-dash40.webp` | Mobile Service Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash40.webp) |
| 41 | Reviews | `mobile-service-management-dash41.webp` | Mobile Service Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/mobile-service-management-dash/mobile-service-management-dash41.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 27 February 2024 | **Last Update:** 26 November 2026
- **Tracked Releases in Master Changelog:** 4
- **v8.7** (November 26th 2026) [Updated]: Improved responsive UI & RTL in Mobile Service Management Add-on : Mobile Service Management Updated
- **v6.8** (October 9th 2025) [Updated]: Add-on : Mobile Service Management Updated
- **v6.4** (June 11th 2025) [Updated]: Add-on : Mobile Service Management Updated
- **v3.7** (March 15th 2024) [Added]: Add-on : Mobile Service Management Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] IMEI/Serial Check-In Verification, Passcode Privacy Vault & Device Handover Signature

Add dedicated IMEI/Serial validation and carrier-lock check fields during intake, isolate temporary test passcodes in an auto-purged encrypted vault wiped upon `End Repair`, and capture customer digital signatures at drop-off and pickup.

### 6.2 [Workflow & Automation] Spare Screen/Battery Inventory Deduction & Diagnostic Quote Re-Approval

Link replacement parts (screens, batteries, charging ports) from warehouse stock directly to active Service Requests with automatic deduction upon `End Repair`, and add an automated mid-repair customer approval link when technicians discover additional water/board damage.

### 6.3 [Architecture & API] WhatsApp/SMS Live Status Webhooks & Thermal Intake Ticket Sticker Printing

Broadcast Tracking Status changes over WhatsApp/SMS in addition to email for mobile-first customers, and print compact QR repair-bag stickers to physically tag customer handsets on technician benches.

### 6.4 [Master HRMS Integration] Technician Earnings Commission Automation & Micro-Soldering Skill Routing

Synchronize the Staff Dashboard Total Earnings figure with Master HRMS payroll based on completed Service History repair complexity, and auto-route Emergency or board-level jobs to certified Level-3 technicians.
