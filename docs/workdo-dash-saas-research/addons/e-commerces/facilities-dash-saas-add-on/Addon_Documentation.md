# Facilities — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/facilities-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Facilities – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage facilities, bookings, and maintenance operations in Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/facilities-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Facilities |
| **Documented Sections** | 21 |
| **Documentation Word Count** | 3265 words |
| **Embedded Workflow Screenshots** | 24 images |
| **Cross-Module References** | System Setup, Workspace, Stripe, PayPal |
| **Detected UI Actions** | Create, Filter, View, Edit, Delete, Generate, Schedule, Send, Save Changes |

---

## 2. End-to-End Functional Flow Explanation

Setup starts across two tracks: first, configuring the public portal under System Setup (Brand logos/favicon/welcome card, Homepage Banner, Page Titles, Features & CTA, Footer contact icons, expandable FAQs, and rich-text Custom Pages with footer toggles); second, defining physical Facility Spaces (building, floor, capacity, amenities, specifications), setting per-space weekly open/Day Off Facility Working Hours, and authoring bookable Facility Services via the 4-tab wizard (Details, Pricing, Media). Customers visit the public Homepage or Facilities Page (scanning the Dashboard QR code or filtering by space categories like Conference Room A, Training Center, Auditorium, or Laboratory A), choose a service, date, and one or more open hourly slots (seeing live hourly-rate calculation), and pay via Stripe, PayPal, or Cash (staff can also create bookings directly in the backend). Bookings land on the Facility Booking Order Kanban board where coordinators drag cards from Pending -> Confirmed -> Completed (or Cancelled), while finance teams filter Payment Transactions, download PDF receipts, and answer Get Expert Assistance inquiries in Manage Contacts.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Configure 7-Section Facility CMS, FAQs and Custom Pages"] --> B["Create Facility Spaces, Amenities and Weekly Working Hours"]
  B --> C["Build Facility Services via 4-Tab Pricing and Media Wizard"]
  C --> D["Share Booking Portal URL or Dashboard QR Code"]
  D --> E["Book Service Date and Multiple Hourly Slots"]
  E --> F["Auto-Calculate Hourly Total and Process Stripe/PayPal/Cash"]
  F --> G["Manage Booking Lifecycle on 4-Column Kanban Board"]
  G --> H["Download PDF Payment Receipts and Track Dashboard Revenue"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Hourly Slot & Price Calculation | Customer or staff selects a Facility Service, Booking Date, and one or more available time slots | Cross-checks selected date against the Space's Facility Working Hours (blocking Day Off dates) and multiplies total selected hours by the service hourly rate | Displays live Booking Summary with Selected Time and computed Total Amount before confirmation |
| Kanban Lifecycle Drag-and-Drop | Coordinator drags a booking card between Pending, Confirmed, Completed, and Cancelled columns on Facility Booking Order | Persists the new booking status and recalculates column header badge counts | Moves the card cleanly into the target status lane and updates active booking metrics on the Dashboard |
| Payment Filtering & PDF Receipt | Finance clerk filters Payment Transactions by Stripe, PayPal, or Cash and clicks Download PDF or View | Queries matching transaction records by gateway method and renders a formatted PDF receipt with Transaction ID and booking metadata | Opens transaction details modal or downloads a customer-ready PDF payment receipt |
| Multi-Tab Service Creation & CMS Publish | Admin completes the 4-tab Facility Service wizard (clicking Generate SKU) or clicks Save Changes across System Setup CMS panels | Generates unique SKU, persists service pricing/gallery assets, and publishes custom pages/FAQs/banners to the storefront | Renders updated facility cards (with building location, capacity, amenity tags, hourly price, View Details, and Book buttons) on the live Facilities Page |
| Public Contact Inquiry Capture | Visitor submits the frontend Get Expert Assistance contact form | Validates Full Name, Email, Phone, Subject, and Message and stores inquiry in backend Manage Contacts | Displays the new inquiry row with View and Delete actions for front-desk follow-up |


### Documented Data Table Schemas
- **Columns:** Booking Number, Name, Email, Mobile, Service Name, Booking Date, Time Slots, Participants, Total Amount, Payment Status, and Actions
- **Columns:** Booking Number, Payment Method, Transaction ID, Amount, Payment Date, Customer Name, Customer Email, and Actions
- **Columns:** Name, Sale Price, Duration, Max People, Status, and Actions
- **Columns:** Name, Location, Capacity, Amenities, Status, and Actions
- **Columns:** Name, Email, Phone, Subject, and Actions
- **Columns:** Title, Slug, Footer, and Action


### Documented Lifecycle & Status Transitions
- Status from the dropdown (Active or Inactive)
- Status from the Filter by Status dropdown (Active or Inactive)
- Status from the dropdown menu (Active or Inactive)
- Status from the Filter by Status dropdown (Active or Inactive)

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Facilities Add-On is a comprehensive platform designed to streamline facility booking and management. It offers a user-friendly dashboard that provides an overview of key metrics such as total spaces, active services, bookings, and revenue. The system allows easy creation and management of facility bookings, services, and spaces, with flexible options for configuring working hours, payment methods, and customer inquiries. Users can customize branding, banners, and page titles, along with managing FAQs and custom pages for a tailored experience. Through intuitive tools, both admins and visitors can efficiently navigate through booking, payment, and service management, ensuring seamless operations for facility owners and a smooth booking experience for customers.

### How to Install the Add-On?

To install the Facilities Add-On you can follow this link: Setup Add-On.

### How to Use the Facilities Add-On?


#### Facilities Dashboard

- After logging into the system, access the Facilities Dashboard to get a complete overview of your facility booking operations.
- The Facilities Dashboard displays a welcome card with a QR code that users can scan to access the booking system. Click the “Copy Link” button to share your facility booking platform.
- The dashboard displays key metrics through summary cards. The Total Spaces card shows the total number of facility spaces in your system, along with how many are currently active. The Total Services card displays the total number of facility services available and how many are active.
- The Total Bookings card shows the total number of bookings made and indicates how many bookings were made today. The Total Revenue card displays your total revenue generated and shows the revenue earned this month.
- The Pending Bookings card shows the number of bookings awaiting confirmation. The Confirmed Bookings card displays the number of bookings that have been successfully confirmed. The Monthly Revenue card shows the earnings for the current month.
- At the bottom left, the Recent Bookings section displays your latest facility bookings with the booking number, status badge, customer name, booked facilities or services, booking date, and total amount.
- On the bottom right, the Recent Contacts section shows the latest contact inquiries submitted through your platform, displaying the contact name, email address, subject of the inquiry, and timestamp.

- **UI Screenshot:** `facilities-dash1.webp` — Facilities Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash1.webp))

#### Facility Bookings

- To create a new facility booking, click the “Create” button at the top right of the Manage Facility Bookings page. Enter the Customer Name, Customer Email, and Customer Mobile.
- Select the Service from the dropdown menu(which comes from the facility service section). Choose the Booking Date. Select your preferred time slot from the available Slots (note: you must select service and date first before slots become available).
- You can select multiple time slots for flexible booking. After selecting your slot, the Booking Summary section will automatically display the selected service, date, and calculation details.
- The calculation shows the total hours multiplied by the hourly rate, displaying the Total Amount for the booking. The Selected Time will also be shown to confirm your chosen slot. Enter the number of Participants. Add any additional information in the Notes.
- The list page displays all facility bookings in a table with columns for Booking Number, Name, Email, Mobile, Service Name, Booking Date, Time Slots, Participants, Total Amount, Payment Status, and Actions. Use the search bar at the top to find specific booking data.
- Click the Filters button to access filtering options. Select the Booking Date using the date picker or choose a Service from the Filter by Service dropdown (comes from the facility service section). Click the Apply button to filter the data or the Clear button to reset the filters.
- In the actions column, you can use options that include View (clicking on this will display the complete booking details), Edit (clicking on this allows you to modify the booking information), and Delete (clicking on this will remove the booking from the system).

- **UI Screenshot:** `facilities-dash2.webp` — Facilities Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash2.webp))

#### Facility Booking Order

- The Facility Booking Order page displays all bookings organized in a kanban board with four status columns: Pending, Confirmed, Completed, and Cancelled. The number next to each status shows the total count of bookings in that column.
- Each booking card displays the customer name, booking number, booking date, number of participants, service/facility name, time slot, and total amount.
- To change a booking’s status, click and drag the booking card from one column to another. For example, drag a card from the Pending column to the Confirmed column to confirm the booking. Drop the card in the desired column to update its status.
- The columns indicate the booking lifecycle: Pending (newly created bookings awaiting confirmation), Confirmed (bookings that have been approved and confirmed), Completed (bookings that have been successfully finished), and Cancelled (bookings that were cancelled).
- Click the three-dot menu icon on any booking card to access additional options for managing that specific booking.
- The menu includes View (clicking on this will display the complete booking details), Edit (clicking on this allows you to modify the booking information), and Delete (clicking on this will remove the booking from the system).
- On the website’s booking page, visitors can make reservations through the booking form. The header displays “Book Your Ideal Space” with the description “Complete the smart booking form to reserve your perfect workspace instantly.”
- In the Reservation Information section, visitors need to select a Service from the dropdown(comes from the service section in backed), choose a Date, and enter the Number of People. After selecting service and date, available time slots will appear.
- In the Personal Information section, visitors fill in their Full Name, Mobile Number, and Email Address. In the Payment Information section, visitors select their preferred Payment Option (Credit/Debit Card via Stripe or PayPal) and can add any Additional Notes.
- After completing all fields, visitors click “Complete Booking” to submit their reservation. All booking submissions from the website automatically appear in the backend Manage Facility Bookings page for easy management.
- Note frontend in all booking facilities are automatically shown booking order under the confirmed status & payment receipt are auto generated. when the facility bookings page in create booking status is pending and that payment receipts are not generated. payment receipt generated for need to update status to confirm.

- **UI Screenshot:** `facilities-dash3.webp` — Facilities Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash3.webp))

- **UI Screenshot:** `facilities-dash4.webp` — Facilities Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash4.webp))

#### Facility Payments

- The Payment Transactions page displays all payment records in a table with columns for Booking Number, Payment Method, Transaction ID, Amount, Payment Date, Customer Name, Customer Email, and Actions. Use the search bar at the top to find specific transactions by entering the booking number.
- Click the Filters button to access filtering options. Select the Payment Method from the dropdown menu (options include Stripe, Cash, or PayPal). Click the Apply button to filter the data or the Clear button to reset the filters.
- In the actions column, you can use the download pdf (clicking on this will download the payment receipt or transaction details pdf) and the view (clicking on this will display the complete payment transaction details).
- Each transaction record shows the payment method used (Stripe, Cash, or PayPal), the unique Transaction ID for reference, the amount paid with currency, and the exact payment date and time, along with customer information.

- **UI Screenshot:** `facilities-dash5.webp` — Facilities Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash5.webp))

#### Facility service

- To create a new facility service, click the “Create” button at the top right of the Manage Facility Services page. The creation process is organised into four tabs: Details, Pricing, Media, and Facility Config.
- In the Details tab, enter the Name of the facility service. Enter the SKU (Stock Keeping Unit) or click the Generate button to automatically create one. Select applicable Taxes from the dropdown menu. Enter a Short Description for the service. Click Next to proceed to the Pricing tab.
- In the Pricing tab, enter the Sale Price. Enter the Purchase Price. Click Next to proceed to the Media tab or Previous to go back.
- In the Media tab, click the Browse button under Main Image to upload a primary image for the service. Click the Browse button under Gallery Images to upload multiple additional images. Click Next to proceed to the Facility Config tab or Previous to go back.
- In the Facility Config tab, select the Facility Space from the dropdown menu (which comes from the facility space section). Enter the Duration (Hours) for the service. Enter the Max People. Check the Allow Flexible Duration checkbox if you want to permit variable booking lengths for this service. Select the Status from the dropdown (Active or Inactive).
- After filling in all the required details across all tabs, click the Create button to submit the facility service. Click Cancel at any time to discard the changes. Use Previous to navigate back through the tabs if you need to modify earlier information.
- The list page displays all facility services in a table with columns for Name, Sale Price, Duration, Max People, Status, and Actions. Use the search bar at the top to find specific facility services. Toggle between list view and grid view using the view buttons.
- Click the Filters button to access filtering options. Select the Status from the Filter by Status dropdown (Active or Inactive). Click the Apply button to filter the data or the Clear button to reset the filters.
- In the actions column, you can use options that include View (clicking on this will display the complete service details), Edit (clicking on this allows you to modify the service information), and Delete (clicking on this will remove the service from the system).

- **UI Screenshot:** `facilities-dash6.webp` — Facilities Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash6.webp))

- **UI Screenshot:** `facilities-dash7.webp` — Facilities Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash7.webp))

#### Facility Spaces

- To create a new facility space, click the “Create” button at the top right of the Manage Facility Spaces page. Enter the Name of the facility space. Select an Icon from the dropdown menu (optional).
- Enter the Location (building and floor details). Enter the Capacity. Add Amenities by typing them in the Amenities (such as Computers, Internet, Study Tables, etc.).
- Click the ” Add Specification” button to include additional specifications for the facility space (optional). Select the Status from the dropdown menu (Active or Inactive).
- The list page displays all facility spaces in a table with columns for Name, Location, Capacity, Amenities, Status, and Actions. Use the search bar at the top to find specific facility space record.
- Click the Filters button to access filtering options. Select the Status from the Filter by Status dropdown (Active or Inactive). Click the Apply button to filter the data or the Clear button to reset the filters.
- Each facility space entry shows the amenities as tags or labels, making it easy to quickly identify available features. The Status is displayed with color coding (green for Active, red for Inactive).
- The available action options include View (clicking on this will display the complete facility space details), Edit (clicking on this allows you to modify the space information), and Delete (clicking on this will remove the facility space from the system).

- **UI Screenshot:** `facilities-dash8.webp` — Facilities Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash8.webp))

#### Facility Working Hours

- To create working hours for a facility, click the “Create” button at the top right of the Manage Facility Working Hours page. Select the facility Space from the dropdown menu(comes from the facility space section).
- In the Weekly Schedule section, toggle the switch for each day you want the facility to be open. Days left toggled off will remain as “Day Off” (closed). For each day you enable, set the opening and closing times.
- After configuring all working days and hours, click the Create button to save the weekly working hours schedule. Click Cancel to discard the changes.
- The list page displays all facility working hours in a card-based layout. Each card shows the facility name with a location icon, along with the complete weekly schedule listing all seven days.
- Each day displays its status as either Open with the time range (e.g., 09:00 AM – 06:00 PM), or Closed for days when the facility is not available.
- Use the search bar at the top to find specific facility working hours by entering the facility name or keyword.
- Each facility card includes action at the top right: the copy (clicking on this duplicates the working hours to apply to another facility), the edit (clicking on this allows you to modify the working hours), and the delete (clicking on this removes the working hours configuration).

- **UI Screenshot:** `facilities-dash9.webp` — Facilities Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash9.webp))

#### Manage Contacts

- The Manage Contacts page displays all contact inquiries in a table with columns for Name, Email, Phone, Subject, and Actions. Use the search bar at the top to find specific contacts by entering a name, email, phone number, or subject keyword.
- Each contact entry shows the person’s name, email address, phone number, and the subject of their inquiry or request.
- In the actions column, you can use the view (clicking on this will display the complete contact details and message) and the delete (clicking on this will remove the contact from the system).
- On the website’s Contact page, visitors can submit inquiries through the “Get Expert Assistance” form. They need to fill in a Full Name, Email Address, Phone Number, Subject, and Message, then click “Send Message” to submit.
- The right side shows contact information including Phone, Email, and Address. All contact submissions from the website automatically appear in the backend Manage Contacts page for easy management.

- **UI Screenshot:** `facilities-dash10.webp` — Facilities Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash10.webp))

#### System Setup

- The System Setup section allows you to configure and customize various aspects of your facility booking platform. Access different settings through the left sidebar menu.

##### Brand Settings

- In the Brand Settings section, click the Browse button next to Logo to upload your main logo image. Click the Browse button next to Footer Logo to upload a logo that will display in the footer section. Click the Browse button next to Favicon to upload the small icon that appears in browser tabs.
- Enter the Site Title in the provided field. Enter the Footer Copyright Text. Write the Footer Description in the text area.
- In the Dashboard Welcome Card Settings section, enter the Card Title. Write the Card Description. Enter the Button Text. Select the Button Icon. Click Save Changes to update.
- Once saved, the Logo and Favicon will appear across your facility booking website, while the Footer Logo, Site Title, Footer Copyright Text, and Footer Description will display in the footer section on the frontend. The Dashboard Welcome Card will appear on the main dashboard for users.

- **UI Screenshot:** `facilities-dash11.webp` — Facilities Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash11.webp))

##### Banner Settings

- In the Banner Settings section, click the Browse button next to Banner Background Image to upload the background image.
- Enter the Banner Badge Text. Enter the Banner Title. Write the Banner Description in the text area. Click Save Changes to update.
- Once saved, the Banner Background Image, Banner Badge Text, Banner Title, and Banner Description will automatically appear in the banner area of your website’s homepage.

- **UI Screenshot:** `facilities-dash12.webp` — Facilities Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash12.webp))

- **UI Screenshot:** `facilities-dash13.webp` — Facilities Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash13.webp))

##### Page Titles

- In the Page Titles section under Title Section, configure the Home page Sections. In the Statistics Section, enter the Title and write the Description. In the Facility Types section, enter the Title and write the Description. In the Features Section, enter the Title and write the Description.
- Under Page Headers, configure the Facilities Page by entering the Header Title and writing the Header Description. Configure the Booking Page by entering the Header Title and writing the Header Description.
- Configure the Contact Page by entering the Header Title and writing the Header Description. Configure the FAQ Page by entering the Header Title and writing the Header Description.
- Under Form Sections, configure the Booking Form by entering the Section Title and writing the Section Description. Configure the Contact Form by entering the Section Title and writing the Section Description.
- Under Contact page Sections, configure Contact Information by entering the Section Title and writing the Section Description. Click Save Changes to update.
- Once saved, these titles and descriptions will display as section headings across different pages of your frontend website.

- **UI Screenshot:** `facilities-dash14.webp` — Facilities Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash14.webp))

- **UI Screenshot:** `facilities-dash15.webp` — Facilities Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash15.webp))

##### Features & CTA Settings

- In the Features Section, each feature item includes Feature Title, Feature Icon, and Feature Description fields. Enter the Feature Title. Select the Feature Icon. Write the Feature Description in the text area.
- Click the delete icon at the top right of any feature item to remove it. Click the ” Add Feature” button to add additional feature items.
- In the CTA Section, enter the CTA Title. Write the CTA Description in the text area. Click Save Changes to update.
- Once saved, the Features Section will display on your homepage showcasing your platform’s key capabilities, and the CTA Section will appear encouraging visitors to take action.

- **UI Screenshot:** `facilities-dash16.webp` — Facilities Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash16.webp))

- **UI Screenshot:** `facilities-dash17.webp` — Facilities Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash17.webp))

##### Footer Settings

- In the Footer Settings section under Phone Number, enter your Phone Number in the provided field. Select the Phone Icon. Under Email Address, enter your Email Address in the provided field. Select the Email Icon.
- Under Address, enter your full Address in the provided field. Select the Address Icon. Click Save Changes to update.
- Once saved, the Phone Number, Email Address, and Address will display in the footer section of your frontend website with their corresponding icons.

- **UI Screenshot:** `facilities-dash18.webp` — Facilities Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash18.webp))

##### FAQ Management

- In the FAQ section under Questions & Answers, each FAQ item includes Question and Answer fields. Enter the Question in the text field. Write the Answer in the text area.
- Click the delete icon at the top right of any FAQ item to remove it. Click the “Add FAQ” button at the bottom to add more frequently asked questions. Click Save Changes to update.
- Once saved, the FAQ section will display on the frontend website with questions and expandable answers.

- **UI Screenshot:** `facilities-dash19.webp` — Facilities Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash19.webp))

- **UI Screenshot:** `facilities-dash20.webp` — Facilities Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash20.webp))

##### Custom Pages

- The Custom Pages section displays all created custom pages in a table with columns for Title, Slug, Footer, and Action. The Slug column shows the URL path for each page. The Footer column indicates whether the page is Enabled or Disabled in the footer menu.
- To create a new custom page, click the “Create” button at the top right. Enter the Title in the provided field. Write the Description in the text area. Use the Content rich text editor to create your page content. Use the formatting toolbar to apply bold, italic, underline, strikethrough, alignment, lists, quotes, links, and other text formatting.
- Toggle the Enable Page Footer switch to include this page link in the website footer menu. Click Cancel to discard the changes or click Create to save the custom page.
- Available actions include the link icon (clicking on this opens the page in a new tab), Edit (clicking on this allows you to modify the custom page content), and Delete (clicking on this will remove the custom page from the system).
- Once created, the custom page will be accessible on the frontend website through its generated URL slug, and if the footer is enabled, it will appear in the footer navigation menu.

- **UI Screenshot:** `facilities-dash21.webp` — Facilities Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash21.webp))

- **UI Screenshot:** `facilities-dash22.webp` — Facilities Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash22.webp))

#### Homepage

- The homepage banner displays “Intelligent Facility Booking” with the description and a “Start Booking” button.
- The statistics section shows “Leading Organizations Choose Us” with three cards displaying Total Spaces, Active Bookings, and Total Services.
- The facilities section shows “Complete Workspace Solutions” with a carousel displaying facility cards including Cafeteria, Library, Laboratory A, and Reception Hall with their locations.
- The features section displays “Advanced Platform Features” with three cards: Real-Time Availability, Predictive Analytics, and Enterprise Integration, each with an icon and description.
- The CTA section shows “Transform Your Workspace Today” with two buttons: “Start Booking Now” and “Browse Facilities.”
- The footer displays the logo, Quick Links (Our Facilities, Privacy Policy, Terms & Conditions, Terms of Service), and Contact Info (phone, email, address).

- **UI Screenshot:** `facilities-dash23.webp` — Facilities Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash23.webp))

#### Facilities Page

- The facilities page header displays “Explore Our Facilities” with the description “Browse our comprehensive collection of premium workspaces and specialized facilities.”
- Filter buttons include All Facilities, Conference Room A, Training Center, Auditorium, Workshop Hall, Cafeteria, Library, and Laboratory A.
- Service cards display in a grid layout. Each card shows an image, category badge, title, building location, capacity, amenity tags, price per hour, and two buttons: “View Details” and “Book Now.” The footer displays the same information as the homepage.

- **UI Screenshot:** `facilities-dash24.webp` — Facilities Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash24.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (24 screenshots)

> [!TIP]
> **Visual UX Review:** With 19 product screenshots and 24 documentation screenshots, Facilities is one of the most visually polished dual-surface add-ons in Batch 2: its backend pairs a QR-enabled KPI dashboard, a 4-column drag-and-drop Booking Order Kanban board, weekly schedule cards, a 4-tab Service creation wizard, and a 7-panel website CMS; its frontend delivers a modern workspace-booking storefront featuring a facility carousel, category filter pills, rich amenity-tagged service cards, expandable FAQs, and interactive multi-slot booking forms.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Facilities Dashboard | `facilities-dash1.webp` | Facilities Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash1.webp) |
| 2 | Facility Bookings | `facilities-dash2.webp` | Facilities Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash2.webp) |
| 3 | Facility Booking Order | `facilities-dash3.webp` | Facilities Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash3.webp) |
| 4 | Facility Booking Order | `facilities-dash4.webp` | Facilities Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash4.webp) |
| 5 | Facility Payments | `facilities-dash5.webp` | Facilities Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash5.webp) |
| 6 | Facility service | `facilities-dash6.webp` | Facilities Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash6.webp) |
| 7 | Facility service | `facilities-dash7.webp` | Facilities Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash7.webp) |
| 8 | Facility Spaces | `facilities-dash8.webp` | Facilities Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash8.webp) |
| 9 | Facility Working Hours | `facilities-dash9.webp` | Facilities Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash9.webp) |
| 10 | Manage Contacts | `facilities-dash10.webp` | Facilities Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash10.webp) |
| 11 | Brand Settings | `facilities-dash11.webp` | Facilities Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash11.webp) |
| 12 | Banner Settings | `facilities-dash12.webp` | Facilities Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash12.webp) |
| 13 | Banner Settings | `facilities-dash13.webp` | Facilities Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash13.webp) |
| 14 | Page Titles | `facilities-dash14.webp` | Facilities Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash14.webp) |
| 15 | Page Titles | `facilities-dash15.webp` | Facilities Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash15.webp) |
| 16 | Features & CTA Settings | `facilities-dash16.webp` | Facilities Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash16.webp) |
| 17 | Features & CTA Settings | `facilities-dash17.webp` | Facilities Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash17.webp) |
| 18 | Footer Settings | `facilities-dash18.webp` | Facilities Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash18.webp) |
| 19 | FAQ Management | `facilities-dash19.webp` | Facilities Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash19.webp) |
| 20 | FAQ Management | `facilities-dash20.webp` | Facilities Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash20.webp) |
| 21 | Custom Pages | `facilities-dash21.webp` | Facilities Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash21.webp) |
| 22 | Custom Pages | `facilities-dash22.webp` | Facilities Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash22.webp) |
| 23 | Homepage | `facilities-dash23.webp` | Facilities Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash23.webp) |
| 24 | Facilities Page | `facilities-dash24.webp` | Facilities Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/facilities-dash/facilities-dash24.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 19 July 2024 | **Last Update:** 11 February 2026
- **Tracked Releases in Master Changelog:** 1
- **v4.4** (July 19th 2024) [Added]: Add-on : Facilities Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Buffer Cleanup Times, Recurring Room Bookings, and Cancellation Refund Policies

Support automatic turnaround/sanitization buffer gaps between back-to-back space slots, recurring weekly conference room reservations, and automated cancellation-window refund rules for Stripe/PayPal bookings.

### 6.2 [Architecture & API] Atomic Slot-Locking Concurrency Control and Accounting/Calendar Sync

Enforce database/Redis distributed locks on time slots during checkout to prevent double-booking race conditions, export confirmed bookings as ICS calendar invites, and auto-post settled facility revenues into Accounting and Double Entry.

### 6.3 [UX & UI] Unified Floorplan Timeline Calendar View Alongside Kanban Board

Add a day/week resource-timeline view (Spaces on Y-axis, Hours on X-axis) next to the Kanban board so front-desk staff can visually inspect room occupancy gaps, move bookings across rooms, and spot capacity overlaps immediately.

### 6.4 [Security & Compliance] Smart Access PIN/QR Check-In Codes and Deposit/Damage Waiver Agreements

Issue time-bound check-in QR passes or smart-lock PINs once a booking transitions to Confirmed, and require customers to accept terms/waivers before completing high-capacity auditorium or lab bookings.

### 6.5 [Master HRMS Integration] Internal Employee Desk/Meeting-Room Booking and Facilities Maintenance Dispatch

Allow Master HRMS employees to book internal conference rooms, hot-desks, and training centers via SSO at zero charge (charged to Department cost centers when needed) while automatically dispatching cleaning/AV setup tasks to facility staff rosters.
