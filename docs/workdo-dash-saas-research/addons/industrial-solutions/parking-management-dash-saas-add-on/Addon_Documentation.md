# Parking Management — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/parking-management-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Parking Management – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage parking spaces, vehicles, and parking records in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/parking-management-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=ParkingManagement |
| **Documented Sections** | 23 |
| **Documentation Word Count** | 2752 words |
| **Embedded Workflow Screenshots** | 29 images |
| **Cross-Module References** | System Setup |
| **Detected UI Actions** | Send, Create, Edit, Delete, Pay, Search |

---

## 2. End-to-End Functional Flow Explanation

Setup starts inside System Setup where administrators brand the public parking website (logo, banner video, showcase, FAQs, custom pages) and define physical hierarchy via Parking Zones, Slot Types, and individual Slots (A-Z naming, Public/Private type, availability windows, hourly rates). Core operations branch into two paths: drivers self-book through the four-step frontend wizard (choosing slot type, date/time window, green available slot, vehicle info, and payment) or gate clerks create company-side bookings that immediately stamp a timezone-based Check In time. When walk-in vehicles exit, clerks click Check Out to auto-calculate duration and settle cash or gateway fees. Outputs populate the read-only Payment Management ledger, update dashboard KPIs and payment distribution charts, issue downloadable PDF receipts, and capture visitor inquiries in Contact Management.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Configure Brand CMS, Zones & Slot Types"] --> B["Create Public/Private Parking Slots (A-Z)"]
  B --> C{"Booking Channel"}
  C -->|"Self-Service Portal"| D["4-Step Slot Availability & Time Selection"]
  C -->|"Gate Clerk Admin"| E["Walk-In Booking with Auto Check-In Time"]
  D --> F["Gateway Payment (Stripe/PayPal) or Free Confirm"]
  E --> G["Click Check-Out & Auto-Calculate Duration"]
  F --> H["Log Payment Ledger & Issue PDF Receipt"]
  G --> H
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Frontend Slot Availability Lookup | Customer selects Slot Type, Date, Start Time, and End Time and clicks Search Available Slots | Queries active slots matching the selected Slot Type against overlapping reservation intervals and computes total parking duration and fee | Renders interactive slot grid highlighting available slots in green and occupied slots in red along with location and calculated amount |
| Company-Side Walk-In Check-In | Gate Attendant creates a booking from Parking Bookings Management for an arriving vehicle | Assigns available slot capacity, locks reservation, and records current server timezone timestamp as Check In | Sets booking status to Check In and exposes only the Check Out action button in the bookings table |
| Check-Out & Duration Settlement | Gate Attendant clicks Check Out on an active parked vehicle record | Captures exit timestamp, computes elapsed parking duration, and transitions booking and payment settlement states | Updates booking status to Check Out with calculated duration; once paid, flips Payment Status to Paid and restricts row actions to View only |
| Payment Transaction Logging | Customer completes Stripe/PayPal checkout or clerk logs manual cash payment | Validates payment callback/reference number, links customer and vehicle metadata, and triggers receipt rendering | Appends an immutable transaction entry in Payment Management, updates dashboard revenue KPIs, and generates a PDF receipt |
| CMS & Contact Inquiry Sync | Admin saves System Setup CMS sections or visitor submits the public Contact Us form | Persists repeater content/media assets to public storefront configuration or ingests visitor inquiry payload | Immediately reflects updated branding/banners/FAQs on the frontend site or inserts a new read-only row in Contact Management |


### Documented Data Table Schemas
- **Columns:** Title, slug, and Header Display
- **Columns:** Zone Name, Location Address, and Status
- **Columns:** Slot Type, Zone Name, and Actions
- **Columns:** No, Slot Type, Slot, Name, Vehicle Number, Check In, Start Time, End Time, Amount, Payment Status, Status, and Actions
- **Columns:** Reference Number, Slot, Customer, Vehicle Number, Payment Date, Amount, Payment Status and Notes
- **Columns:** No, Name, Email, Subject, and Date
- **Columns:** No, Slot Type, Name, No Of Slot, Type (Public/Private), Start Time, End Time, Amount and Actions


### Documented Lifecycle & Status Transitions
- Status from the dropdown (Active or Inactive), then save the record
- status updates to “Check Out,” and the duration is calculated automatically
- status updates to “Paid” and only the “VIew” button remains visible

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

A Parking Management System is a smart tool made to help manage parking spaces better in places like malls, offices, homes, and public areas. It uses modern technology to make parking easier for both the people who use the parking and those who manage it. One of the main features of this system is that it can organize parking spaces by different types, such as for cars, bikes, bicycles, and even big vehicles like trucks or buses. This helps make sure every vehicle is parked in the right spot without confusion or delay. The system is also designed to be simple for users. It has filters that let people quickly find parking spaces that match their vehicle type. Because of this, the system makes parking faster, easier, and more organized. Overall, the Parking Management System helps improve how parking works and makes the whole experience smoother and more convenient for everyone.

### How to Install the Add-On?

To Set Up the Parking Management System Add-On, you can follow this link: Setup Add-On.

### How to use the Parking Management System Add-On?


#### Dashboard Overview

- The Parking Management Dashboard is designed to simplify and centralize parking operations by providing quick access to online booking and monitoring tools. At the top of the dashboard, the Copy Link and QR Code options allow administrators to easily share the parking website with customers. Users can access the parking system instantly by scanning the QR code or using the copied link, enabling smooth online parking bookings without manual intervention.
- Just below this, the Key Performance Indicators display important metrics such as Total Bookings, Active Slots, Public Slots, and Total Revenue, giving a real-time snapshot of parking availability and overall performance.
- Further down, the dashboard provides detailed operational insights. The Recent Bookings section lists the latest parking reservations along with customer details, vehicle information, booking duration, and check-in status. The Booking Amounts chart visually represents booking values over time, helping track revenue trends and booking activity.
- The Payment Status Overview clearly shows the distribution of paid and pending payments, supporting better financial tracking, while the Recent Payments section displays the latest transaction history for quick reference. Together, these sections ensure efficient monitoring, financial control, and seamless management of parking operations from a single dashboard.

- **UI Screenshot:** `parking-management-dash1.webp` — Parking Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash1.webp))

#### System Setup


##### Brand Setting

- The Brand Settings section allows you to configure the visual identity of your parking management website. In this section, you can upload the Logo, Footer Logo, and Favicon used across the website. You can also define the Title Text and Footer Text, which is typically used for the copyright message displayed at the bottom of frontend pages. Once saved, the logo will appear in the website header and footer, while the favicon will be visible in browser tabs, ensuring a consistent and professional brand presence.
- These brand settings are directly connected to the frontend parking booking website. Any updates made here are automatically reflected across all customer-facing pages, helping maintain uniform branding throughout the user’s booking experience. The Title Text and Footer Text are displayed in their respective sections on the booking interface, creating a polished and trustworthy appearance for customers.
- In the Dashboard Welcome Card Settings, you can customize the content displayed on the parking management dashboard. This section includes fields for the Card Title, Card Subtitle, and Card Description. Once saved, these details will appear on the dashboard welcome card, allowing you to display a personalized message or brief overview for administrators and staff. This helps create a clear, informative, and branded dashboard experience aligned with your parking management system.

- **UI Screenshot:** `parking-management-dash2.webp` — Parking Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash2.webp))

##### Banner Section

- In the Banner Section, you will find fields for Title, Subtitle and Banner Background Video. Enter the details for each field and upload your background video file.

- **UI Screenshot:** `parking-management-dash3.webp` — Parking Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash3.webp))

- Once saved, the Title, Subtitle, and Banner Background Video will automatically appear in the banner section of your website’s homepage, creating an engaging first impression for visitors. This customizable banner section allows you to showcase your parking management services with dynamic visual content.
- The banner content is directly connected to your website’s frontend and will be displayed prominently at the top of your homepage to attract and inform potential customers.

- **UI Screenshot:** `parking-management-dash4.webp` — Parking Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash4.webp))

##### Features Section

- In the Features section, you will find fields for Title, and Description for the main features section. Below that, you can add multiple features using the repeater fields.
- For each feature, enter the Icon, Title, Image, and Description. Additionally, you can add feature details using the repeater fields within each feature by entering Text and Description for more detailed information.

- **UI Screenshot:** `parking-management-dash5.webp` — Parking Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash5.webp))

- Once saved, the Label, Heading, and Description will appear in the Features section on both your Home and Feature pages. On the Home page, the icon, title, text, and description will be displayed, while on the Feature page, the title, image, text, description, and short description will be presented in a clean, organized layout. The additional feature details will provide visitors with comprehensive information about your parking management services.

- **UI Screenshot:** `parking-management-dash6.webp` — Parking Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash6.webp))

##### Testimonial Section

- In the Testimonial section, you will find fields for Title and Description for the main testimonial section. Below that, you can add multiple testimonials using the repeater fields.
- For each testimonial, enter the Customer Name, Designation, Rating, Comment, and upload the Profile Image. You can add as many testimonials as needed to showcase customer feedback.

- **UI Screenshot:** `parking-management-dash7.webp` — Parking Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash7.webp))

- Once saved, the Title and Description will appear in the testimonial section of your website homepage, while each individual testimonial with Customer Name, Designation, Rating, Comment, and Profile Image will be displayed in a slider format, allowing visitors to see multiple customer reviews and build trust in your parking management services.

- **UI Screenshot:** `parking-management-dash8.webp` — Parking Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash8.webp))

##### Contact Us

- The Contact Us page allows you to manage and display your business contact information on the website. In this section, you can enter the Title, Description, and Google Map Iframe for the main contact page. Below these fields, you can add multiple contact entries using the repeater fields, making it easy to showcase different contact methods.
- For each Contact Detail, select an Icon, enter the Contact Name, and provide the Contact Information (such as phone number or email). You can add multiple contact details as needed.
- Once saved, the Header Title and Description will appear at the top of the Contact Us page. All contact information will be displayed in a clean, organized layout along with the Google Map showing your exact location and a Send Us a Message form, helping customers reach you easily and efficiently.

- **UI Screenshot:** `parking-management-dash9.webp` — Parking Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash9.webp))

- **UI Screenshot:** `parking-management-dash10.webp` — Parking Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash10.webp))

##### Social Links

- The Social Links section allows you to add and manage multiple social media links for your website. Using the repeater fields, you can add multiple social links by entering the Social Media URL and selecting the appropriate Icon for each platform. You can add as many social links as needed to showcase your social media presence to users.

- **UI Screenshot:** `parking-management-dash11.webp` — Parking Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash11.webp))

- Once saved, all configured social media icons and links will automatically appear in the footer section of your website. This enables visitors to easily connect with your parking management business across various social media platforms, helping improve engagement and brand visibility.

- **UI Screenshot:** `parking-management-dash12.webp` — Parking Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash12.webp))

##### Custom Page

- To create a new Custom Page, click the “Create” button at the top of the Custom Pages section. Enter the Name, Title, URL Slug, page display in header(toggle on/off), and Description for the custom page you want to create.
- The list page displays all custom pages in a table with columns for Title, slug, and Header Display. You can use the Edit button to modify existing custom pages or the Delete button to remove them from the system.

- **UI Screenshot:** `parking-management-dash13.webp` — Parking Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash13.webp))

- Once saved, these custom pages will be available in the header menu section of your website, allowing visitors to access additional information pages that you’ve created for your parking management services.

- **UI Screenshot:** `parking-management-dash14.webp` — Parking Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash14.webp))

##### Booking Settings

- In the Booking Settings section, you will find fields for Title, Description, Parking Image, Slot Image, and Payment Image. Enter the title and description text, then upload the respective images for each booking step.

- **UI Screenshot:** `parking-management-dash15.webp` — Parking Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash15.webp))

- Once saved, the Title and Description will appear in the demo page of your website, while the Parking Image will be displayed during the “Find Parking” step, the Slot Image during the “Select Slot” step, and the Payment Image during the “Book & Pay” step. These images help guide users through the booking process on your frontend demo page.

- **UI Screenshot:** `parking-management-dash16.webp` — Parking Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash16.webp))

##### Additional Settings

Showcase Section

- In the Showcase Section, you will find fields for Title, Description, and showcase Image for the main showcase area. Below that, you can add multiple showcase items using the repeater fields.
- For each showcase item, enter the Title, Icon, and Short Description to highlight different aspects of your parking services.
- Once saved, the Title, Description, and Image will appear in the showcase section of your website homepage. Each individual showcase item with its Title, Icon, and Short Description will be displayed alongside the main image, and an “Interactive Demo” button will be included that opens the demo page where visitors can book parking.

- **UI Screenshot:** `parking-management-dash17.webp` — Parking Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash17.webp))

- **UI Screenshot:** `parking-management-dash18.webp` — Parking Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash18.webp))

##### Newsletter & Additional Features

- In the Newsletter Section, you will find fields for Title and Description. Enter the content you want to display in your newsletter area.
- In the Additional Features Setting section, enter the Heading and Description for the additional features area. Below that, you can add multiple additional features using the repeater fields by entering Icon, Heading, and Description for each feature.

- **UI Screenshot:** `parking-management-dash19.webp` — Parking Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash19.webp))

- Once saved, the Newsletter Title and Description will appear in the newsletter section of your website with “Get Started Today” and “Need help?” buttons. The Additional Features will be displayed on the Features page of your website, showing visitors comprehensive information about all the advanced capabilities of your parking management system.

- **UI Screenshot:** `parking-management-dash20.webp` — Parking Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash20.webp))

##### FAQs

- The FAQs section allows you to manage frequently asked questions displayed on your website. In this section, you can enter the FAQ Title and FAQ Description for the main FAQs page. Below these fields, you can add multiple FAQs using the repeater fields.
- For each FAQ item, enter the Question and Answer to address common queries and highlight important aspects of your parking management services. You can add as many FAQs as needed to provide clear and helpful information to visitors.

- **UI Screenshot:** `parking-management-dash21.webp` — Parking Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash21.webp))

- Once saved, all FAQs will automatically appear on the FAQs page of your website. Visitors can click on any question to expand and view the answer, helping them quickly find solutions to common questions related to your parking services.

- **UI Screenshot:** `parking-management-dash22.webp` — Parking Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash22.webp))

##### Parking Zones

- To create a new parking zone, click the Create button at the top of the page and enter the required details, including the Zone Name and Location Address where the zone is available. Select the Status from the dropdown (Active or Inactive), then save the record.
- On the Parking Zones List page, all parking zones are displayed in a table with columns such as Zone Name, Location Address, and Status. In the Actions column, you can use the Edit button to update an existing parking zone or the Delete button to remove a parking zone from the system.
- Parking zones act as categories for organizing parking slots and are used when creating individual slots in the Slots section.

- **UI Screenshot:** `parking-management-dash23.webp` — Parking Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash23.webp))

##### Slot Type

- The Slot Types module helps you define different types of parking slots. To create a new slot type, click the Create button at the top of the page and enter the Slot Type Name. Then select the Parking Zone from the dropdown list, which is fetched from the Parking Zones module, and save the record.
- On the Slot Types List page, all slot types are displayed in a table with columns such as Slot Type, Zone Name, and Actions. You can use the Edit button to modify an existing slot type or the Delete button to remove it from the system.
- Slot types serve as categories for parking slots and are used when creating individual slots in the Slots section.

- **UI Screenshot:** `parking-management-dash24.webp` — Parking Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash24.webp))

#### Frontend Parking Booking Process

- When users book parking from your website frontend, they follow a streamlined process. First, users select the Slot Type, Date and input their desired Start Time and End Time for parking duration.
- After clicking the Search available slots button, Users can then select an available slot, after which the system shows the location, time duration, slot details, and the total amount based on the chosen slot. Once they review this information, they proceed by clicking the Process to booking.
- On the next step, users fill out the booking form on the side, which includes fields for Full Name, Email, Phone Number, Vehicle Name, Vehicle Number and payment methods.
- Unlike company-side bookings, frontend bookings automatically store Check In and Check Out times along with duration calculation since users specify their parking timeframe during booking. The system provides various online payment options, and once payment is completed, the booking status automatically updates to “Paid” with only the view option available in the actions column.

- **UI Screenshot:** `parking-management-dash25.webp` — Parking Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash25.webp))

#### Parking Bookings Management

- To create a new parking booking, click the “Create” button at the top of the Manage Bookings page. Start by selecting the Slot Type from the dropdown menu, which fetches available types from your System Setup slot types.
- Based on your slot type selection, select the Booking Date, Start Time, End Time, the Slot dropdown will load with available options. Then select the Number of Slots based on your chosen slot. As per the start and end time calculate the hours with multiple the hourly price of parking and show total in Payable Amount, Fill in the customer details, including Name, Email, Mobile No, Vehicle Name, and Vehicle Number. After filling all required details click on the create button to save the booking details.
- The list page displays all parking bookings in a table with columns for No, Slot Type, Slot, Name, Vehicle Number, Check In, Start Time, End Time, Amount, Payment Status, Status, and Actions. The Actions column shows different buttons based on the booking status: Check Out, Process Payment, or Delete.
- When you book parking from the company side, the check-in time is automatically set to the current time based on your timezone, and the status shows as “Check In” with only the “Check Out” button available in actions.
- Once you click Check Out, the current time is stored in the checkout column, status updates to “Check Out,” and the duration is calculated automatically. After checkout, only the “Payment” button appears in actions. Once payment is completed through the pop-up, the status updates to “Paid” and only the “VIew” button remains visible.

- **UI Screenshot:** `parking-management-dash26.webp` — Parking Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash26.webp))

#### Payment Management

- The Payment section displays all payment transactions related to parking bookings in a comprehensive list format. You can view payment records through the main payment page without needing to create new entries, as payments are automatically generated when bookings are processed.
- The list page shows all payment records in a table with columns for Reference Number, Slot, Customer, Vehicle Number, Payment Date, Amount, Payment Status and Notes. This gives you a complete overview of all financial transactions.
- Once a user or company makes a payment while booking parking for a vehicle, the payment record automatically appears in this section. You can track whether payments were made manually by helping you maintain accurate financial records and monitor payment processing across different channels.

- **UI Screenshot:** `parking-management-dash27.webp` — Parking Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash27.webp))

#### Contact Management

- The Contact section manages all inquiries submitted through your website’s contact form. You cannot create contacts manually as they are automatically generated when visitors submit the contact form on your website.
- The list page displays all contact submissions in a table with columns for No, Name, Email, Subject, and Date.
- The only action available is Delete, which allows you to remove contact entries from the system. All contact information comes directly from your website’s contact form, ensuring you receive and can manage all customer inquiries in one centralized location.

- **UI Screenshot:** `parking-management-dash28.webp` — Parking Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash28.webp))

#### Slots Management

- To create a new Slot, click the “Create” button at the top of the slots page. Begin by selecting the Slot Type from the dropdown menu, which fetches available types from your Slot Types setup.
- Select the Slot Name from the dropdown (which will be assigned from A to Z), specify the No Of Slot, and choose the Type as either Public or Private. Public slots are free for users, while Private slots charge fees on an hourly basis.
- Set the Start Time and End Time for slot availability, then select the Status as either Active or Inactive to control slot availability.
- The list page shows all slots in a table with columns for No, Slot Type, Name, No Of Slot, Type (Public/Private), Start Time, End Time, Amount and Actions. You can edit existing slots or delete them using the action buttons.

- **UI Screenshot:** `parking-management-dash29.webp` — Parking Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash29.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (29 screenshots)

> [!TIP]
> **Visual UX Review:** Supported by 7 product images and an extensive 29 documentation screenshots, the add-on combines a rich 14-tab System Setup CMS editor (heavy use of icon pickers, media uploaders, and dynamic repeaters) with an operations dashboard and tabular management screens. Customer booking uses a visual color-coded green/red parking bay map alongside a split-pane summary form, while admin tables present 12-column booking grids with contextual state-gated buttons (Check In -> Check Out -> View).

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Dashboard Overview | `parking-management-dash1.webp` | Parking Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash1.webp) |
| 2 | Brand Setting | `parking-management-dash2.webp` | Parking Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash2.webp) |
| 3 | Banner Section | `parking-management-dash3.webp` | Parking Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash3.webp) |
| 4 | Banner Section | `parking-management-dash4.webp` | Parking Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash4.webp) |
| 5 | Features Section | `parking-management-dash5.webp` | Parking Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash5.webp) |
| 6 | Features Section | `parking-management-dash6.webp` | Parking Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash6.webp) |
| 7 | Testimonial Section | `parking-management-dash7.webp` | Parking Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash7.webp) |
| 8 | Testimonial Section | `parking-management-dash8.webp` | Parking Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash8.webp) |
| 9 | Contact Us | `parking-management-dash9.webp` | Parking Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash9.webp) |
| 10 | Contact Us | `parking-management-dash10.webp` | Parking Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash10.webp) |
| 11 | Social Links | `parking-management-dash11.webp` | Parking Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash11.webp) |
| 12 | Social Links | `parking-management-dash12.webp` | Parking Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash12.webp) |
| 13 | Custom Page | `parking-management-dash13.webp` | Parking Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash13.webp) |
| 14 | Custom Page | `parking-management-dash14.webp` | Parking Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash14.webp) |
| 15 | Booking Settings | `parking-management-dash15.webp` | Parking Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash15.webp) |
| 16 | Booking Settings | `parking-management-dash16.webp` | Parking Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash16.webp) |
| 17 | Additional Settings | `parking-management-dash17.webp` | Parking Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash17.webp) |
| 18 | Additional Settings | `parking-management-dash18.webp` | Parking Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash18.webp) |
| 19 | Newsletter & Additional Features | `parking-management-dash19.webp` | Parking Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash19.webp) |
| 20 | Newsletter & Additional Features | `parking-management-dash20.webp` | Parking Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash20.webp) |
| 21 | FAQs | `parking-management-dash21.webp` | Parking Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash21.webp) |
| 22 | FAQs | `parking-management-dash22.webp` | Parking Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash22.webp) |
| 23 | Parking Zones | `parking-management-dash23.webp` | Parking Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash23.webp) |
| 24 | Slot Type | `parking-management-dash24.webp` | Parking Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash24.webp) |
| 25 | Frontend Parking Booking Process | `parking-management-dash25.webp` | Parking Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash25.webp) |
| 26 | Parking Bookings Management | `parking-management-dash26.webp` | Parking Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash26.webp) |
| 27 | Payment Management | `parking-management-dash27.webp` | Parking Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash27.webp) |
| 28 | Contact Management | `parking-management-dash28.webp` | Parking Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash28.webp) |
| 29 | Slots Management | `parking-management-dash29.webp` | Parking Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/parking-management-dash/parking-management-dash29.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 23 January 2024 | **Last Update:** 02 July 2026
- **Tracked Releases in Master Changelog:** 2
- **v6.8** (October 9th 2025) [Updated]: Add-on : Parking Management Updated
- **v3.4** (January 31st 2024) [Added]: Add-on : Parking Management Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] ANPR Camera, QR Barrier Gate & Concurrency Slot Locking

Replace manual vehicle plate typing and race-prone slot selection with webhook/MQTT endpoints for license-plate recognition (ANPR) or QR barrier scanners plus distributed short-lived Redis slot holds during the 4-step checkout timer.

### 6.2 [Workflow & Automation] Overstay Grace Periods, Dynamic Surge & Subscription Passes

Current pricing relies on flat hourly slot amounts and binary Public/Private toggles. Add tiered pricing rules (first-hour base + fractional increments, overnight caps, grace periods), overstay penalty alerts, and monthly commuter season passes.

### 6.3 [UX & UI] Separate Website CMS Builder from Operational Parking Setup

System Setup currently mixes 12 marketing CMS sub-pages (Testimonials, Banners, Newsletter) with core operational masters (Zones, Slot Types). Split marketing portal configuration into its own Site Builder drawer so parking managers reach Zone/Rate configuration in one click.

### 6.4 [Security & Compliance] PCI-Safe Webhook Verification & Cash Drawer Reconciliation

Enforce signed Stripe/PayPal webhook verification with idempotency keys to prevent duplicate payment rows, and add shift-end cash handover reconciliation reports for gate attendants recording manual cash receipts.

### 6.5 [Master HRMS Integration] Employee Commuter Permit Allocation & Payroll Deduction

Connect Private/Reserved parking zones with Master HRMS employee directories so HR can allocate staff parking bays, sync shift schedules to gate attendants, and optionally deduct monthly employee parking fees through Payroll.
