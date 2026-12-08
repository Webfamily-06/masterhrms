# Coworking Space Management — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/coworking-space-management-detail-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Coworking Space Management – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage workspace bookings, memberships, and tenant records in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/coworking-space-management-detail-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=CoworkingSpaceManagement |
| **Documented Sections** | 24 |
| **Documentation Word Count** | 3034 words |
| **Embedded Workflow Screenshots** | 37 images |
| **Cross-Module References** | Account, System Setup, Workspace, Stripe, PayPal |
| **Detected UI Actions** | Edit, Create, Filter, Approve, Reject, View, Delete, Pay, Send |

---

## 2. End-to-End Functional Flow Explanation

Space operators configure their branded website, contact map, custom legal pages, and global hourly rate (Price Per Hour in Booking Section) under System Setup. They define billable Amenities in Manage Amenities and publish tiered Weekly/Monthly/Yearly packages in Manage Membership Plans. Prospective members scan the QR code or visit the site to either subscribe to a membership plan or complete a multi-step workspace booking (choosing amenities and start/end date-times with live cost summary) via Stripe or PayPal. Admins also log manual bookings/memberships in the backend, approve Pending memberships (activating workspace access and expiry dates), and execute Post Booking on Draft bookings to mark them Paid and update dashboard totals.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["System Setup: CMS, Hourly Rate & Active Amenities"] --> B["Publish Weekly/Monthly/Yearly Membership Plans"]
  B --> C{"Visitor Action via QR/Web"}
  C -->|"Workspace Booking"| D["Select Amenities & Date/Time to Live Cost Summary"]
  C -->|"Membership"| E["Select Plan & Subscribe (Stripe/PayPal or Draft)"]
  D --> F["Pay Online or Admin Clicks Post Booking (Draft to Paid)"]
  E --> G["Admin Approves Membership (Active + Paid + Expiry)"]
  F --> H["Update Dual-Line Bookings & Memberships Dashboard"]
  G --> H
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Hourly & Amenity Price Calculation | Visitor selects Amenities and Start/End Date-Time on the Book Your Workspace page | Multiplies duration by System Setup Booking Price Per Hour and sums selected Amenity Prices in real time | Booking Summary sidebar updates live total cost before proceeding to Stripe or PayPal payment |
| Membership Plan Activation | Admin saves an Active plan in Manage Membership Plans with Duration, Price, and Included Amenities | Registers plan record and publishes its card metadata to the storefront Purchase page | Plan appears on the public Purchase page and inside the backend Manage Memberships dropdown |
| Membership Approval Gate | Admin approves a submitted membership request in Manage Memberships | Sets Plan Expiry Date based on Weekly/Monthly/Yearly duration and transitions plan and payment states | Plan Status updates to Active, Payment Status changes to Paid, confirming member workspace access and updating dashboard metrics |
| Draft Booking Posting | Admin clicks Post Booking on a Draft row in Manage Bookings | Confirms booking settlement against the selected Bank Account and locks booking from Draft edits | Payment Status transitions from Draft to Paid and booking increments Total Bookings and Revenue figures on the dashboard |
| Lead & Newsletter Capture | Website visitor submits Send a Message on Contact page or enters email in Stay Connected footer | Stores inquiry subject/message or subscriber email with timestamp | Records appear automatically in Manage Contacts and Manage Newsletters for community outreach |



### Documented Lifecycle & Status Transitions
- Status updates to Active and the Payment Status changes to Paid, confirming the member’s access to the workspace
- Status updates to Paid, and the booking is counted in the Total Bookings and Revenue figures on the dashboard, giving

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Coworking Space Management Add-On is a complete solution designed to help you efficiently manage and grow your coworking business from a single, centralized dashboard. It provides powerful tools to handle bookings, memberships, membership plans, amenities, customer inquiries, newsletters, and website content with ease. From tracking real-time performance metrics and revenue insights to customizing your brand settings, homepage sections, and pricing plans, the system ensures a seamless experience for both administrators and customers. With automated calculations, status tracking, and an integrated booking flow, the Add-On streamlines daily operations while enhancing your workspace’s online presence and overall business performance.

### How to Install the Add-On?

To Set Up the Coworking Space Management Add-On, you can follow this link: Setup Add-On.

### How to use the Coworking Space Management Add-On?


#### Coworking Space Dashboard

- The dashboard provides a complete overview of your coworking space’s performance through various visual elements and quick access features.
- At the top, you’ll find a QR code that customers can scan to directly access the booking page, along with a “Copy Link” button to easily share your booking website link with anyone.
- The dashboard displays important summary cards showing Total Amenities, Total Membership Plans, Total Memberships, and Total Bookings, giving you instant insights into your business metrics at a glance.
- The dashboard includes a Bookings & Memberships Trend chart that displays recent activity as a dual line graph, one line for Bookings and one for Memberships, allowing you to track both trends over time and identify your busiest periods at a glance.
- The Recent Bookings panel on the right side shows the latest booking records, with each entry displaying the Customer Name, Booking ID, Booking Date, and Payment Status (Paid or Draft), giving you a quick view of your most recent transactions and their current state.
- The Quick Actions panel at the bottom left gives you one-click shortcuts to the most commonly used sections: Manage Bookings, Manage Memberships, Membership Plans, and Manage Amenities, so you can navigate to any key area of your dashboard instantly without searching through menus.
- The Space Statistics panel displays a live summary of your workspace activity, including Total Bookings, Paid Bookings, Draft Bookings, and Total Members, giving you a clear picture of how your space is being used at any point in time.
- The Performance Metrics panel on the bottom right shows key business indicators, including your Success Rate, This Month’s bookings count, Today’s Bookings, and total Revenue earned, helping you measure and monitor your workspace’s overall performance and growth.

- **UI Screenshot:** `coworking-space-management-dash1.webp` — Coworking Space Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash1.webp))

#### System setup


##### Brand Settings

- In the Brand Settings section, you will find fields for Logo, Favicon, Title Text, Footer Text, and Footer Description. Upload your logo and favicon images, enter your brand name and footer details, then click Save.
- Once saved, your Logo will appear in the top navigation bar across all pages of your website and footer, the Favicon will show as the small icon on the browser tab, and your Title Text, Footer Text, and Footer Description will automatically display in the footer area of your website, giving your visitors a professional and consistent brand experience.

- **UI Screenshot:** `coworking-space-management-dash2.webp` — Coworking Space Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash2.webp))

##### Banner Section

- In the Banner Section, you will find fields for Heading, Title, Banner Image, and Description. Enter your heading label, main title, a short description, and upload your banner image, then click Save.

- **UI Screenshot:** `coworking-space-management-dash3.webp` — Coworking Space Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash3.webp))

- Once saved, the Heading will appear as a small label above the main title, the Title will display as the bold hero heading, the Description will show as the supporting text below it, and the Banner Image will appear on the right side of your homepage hero section, creating a strong and welcoming first impression for your visitors.

- **UI Screenshot:** `coworking-space-management-dash4.webp` — Coworking Space Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash4.webp))

##### Resources Section

- In the Resources Section, you will find fields for Title, Description, Image, and individual Resource Items (each with an Icon, Title, and Description). Fill in the section title and description, upload the section image, and add as many resource items as you need using the “Add Resource” button, then click Save.

- **UI Screenshot:** `coworking-space-management-dash5.webp` — Coworking Space Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash5.webp))

- Once saved, the Title and Description will appear as the heading of the Resources section on your homepage, the image will display alongside it, and each resource item will be listed with its icon and details, showing visitors exactly what your workspace has to offer.

- **UI Screenshot:** `coworking-space-management-dash6.webp` — Coworking Space Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash6.webp))

##### Testimonials

- In the Testimonials Section, you will find fields for Subtitle, Title, and individual Testimonial Items (each with a Name, Image, Email, Star Rating, and Quote). Enter the section title and subtitle, then add your client reviews one by one using the ” Add Testimonial” button, then click Save.

- **UI Screenshot:** `coworking-space-management-dash7.webp` — Coworking Space Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash7.webp))

- Once saved, the Title and Subtitle will appear as the heading of the reviews section on your homepage, and each testimonial will display with the reviewer’s photo, name, star rating, and quote in a scrollable carousel, building trust and credibility with new visitors.

- **UI Screenshot:** `coworking-space-management-dash8.webp` — Coworking Space Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash8.webp))

##### Service Section

- In the Service Section, you will find fields for Subtitle, Title, Image, and individual Service Items (each with an Icon, Title, and Description). Enter your section subtitle and title, upload a section image, and add your service features one by one using the ” Add Service” button, then click Save.

- **UI Screenshot:** `coworking-space-management-dash9.webp` — Coworking Space Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash9.webp))

- Once saved, the Subtitle and Title will appear as the heading of the “Why Choose Us” section on your homepage, the image will display on the left side, and each service item will appear as a feature card with its icon and description, helping visitors understand the key benefits of your workspace.

- **UI Screenshot:** `coworking-space-management-dash10.webp` — Coworking Space Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash10.webp))

##### About Section

- In the About Section, you will find fields for the Hero Title and Description, Our Story Title and Description with an Image, Core Values items (each with Icon, Title, and Description), and Team Members (each with Photo, Name, Department, and Designation). Fill in all the details and add as many values and team members as needed using the ” Add” buttons, then click Save.

- **UI Screenshot:** `coworking-space-management-dash11.webp` — Coworking Space Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash11.webp))

- Once saved, the Hero Title and Description will appear at the top of the About page, the Our Story content and image will display in the story section, the Core Values will show as feature cards, and each team member will appear with their photo, name, role, and department badge in the Meet Our Team section, giving visitors a warm and personal introduction to your business.

- **UI Screenshot:** `coworking-space-management-dash12.webp` — Coworking Space Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash12.webp))

##### FAQ Section

- In the FAQ Section, you will find fields for a Title, Description, and individual FAQ Items (each with a Question and Answer). Enter the section title and description, then add your frequently asked questions one by one using the ” Add FAQ” button, then click Save.

- **UI Screenshot:** `coworking-space-management-dash13.webp` — Coworking Space Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash13.webp))

- Once saved, the Title and Description will appear as the heading of the FAQ section on your Purchase page, and each question will be displayed as a clickable accordion. Visitors can tap any question to expand and read the answer, making it easy for them to find information without contacting you directly.

- **UI Screenshot:** `coworking-space-management-dash14.webp` — Coworking Space Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash14.webp))

##### Contact Section

- In the Contact Section, you will find fields for Heading Title, Sub Text, Location, Phone Number, Email Address, and a Google Map Iframe. Fill in all your contact details and paste your Google Maps embed code into the iframe field, then click Save.

- **UI Screenshot:** `coworking-space-management-dash15.webp` — Coworking Space Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash15.webp))

- Once saved, the Heading Title and Sub Text will appear at the top of the Contact page, your Location, Phone Number, and Email will display with their respective icons in the footer and contact page, and the Google Map will be embedded on the page, showing your exact business location, making it easy for visitors to find and reach you.

- **UI Screenshot:** `coworking-space-management-dash16.webp` — Coworking Space Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash16.webp))

##### Social Links

- In the Social Links section, you will find fields for adding your social media platforms. Each item has a Social Icon and a Social Link. Select the platform icon and paste the full URL of your social media page, then add as many platforms as needed using the “Add Social Link” button and click Save.

- **UI Screenshot:** `coworking-space-management-dash17.webp` — Coworking Space Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash17.webp))

- Once saved, all your social media icons will automatically appear in the footer of your website, allowing visitors to click and visit your social profiles directly from any page.

- **UI Screenshot:** `coworking-space-management-dash18.webp` — Coworking Space Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash18.webp))

##### Custom Pages

- In the Custom Pages section, you will see a list of your static pages, such as Privacy Policy and Terms & Conditions, each with a Title, Slug, and an Edit option. You can add new pages using the “Create” button in the top right, or edit existing ones by clicking the edit icon.

- **UI Screenshot:** `coworking-space-management-dash19.webp` — Coworking Space Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash19.webp))

- Once saved, each custom page becomes accessible via its unique URL slug, and the page links automatically appear in the footer of your website under “Our Services,” keeping your site legally compliant and professional.

- **UI Screenshot:** `coworking-space-management-dash20.webp` — Coworking Space Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash20.webp))

##### Newsletter Section

- In the Newsletter Section, you will find fields for Newsletter Title and Newsletter Description. Enter a catchy title like “Stay Connected” and a short description encouraging visitors to subscribe, then click Save.

- **UI Screenshot:** `coworking-space-management-dash21.webp` — Coworking Space Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash21.webp))

- Once saved, the Title and Description will appear in the “Stay Connected” block in the footer of your website, displayed alongside an email input field and a Subscribe button, helping you grow your audience and keep members updated with your latest news and offers.

- **UI Screenshot:** `coworking-space-management-dash22.webp` — Coworking Space Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash22.webp))

##### Plan Section

- In the Plan Section, you will find fields for the Plan Section Title and Description.

- **UI Screenshot:** `coworking-space-management-dash23.webp` — Coworking Space Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash23.webp))

- Once saved, the Plan Section Title and Description will appear as the heading of the Purchase page, making it easy for visitors to enhance their membership.

- **UI Screenshot:** `coworking-space-management-dash24.webp` — Coworking Space Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash24.webp))

##### Booking Section

- In the Booking Section, you will find fields for the Page Title, Price Per Hour, and Description. Enter the booking page title, set your hourly rate, and add a short description, then click Save.

- **UI Screenshot:** `coworking-space-management-dash25.webp` — Coworking Space Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash25.webp))

- Once saved, the Title and Description will appear at the top of the Book Your Workspace page, and the Price Per Hour will be used automatically in the Booking Summary to calculate the total cost whenever a visitor selects amenities and a time duration, ensuring accurate and transparent pricing throughout the entire booking process.

- **UI Screenshot:** `coworking-space-management-dash26.webp` — Coworking Space Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash26.webp))

#### Manage Memberships

- To add a new membership, click the “Create” button and fill in the form. Enter the Member Name, Email, and Phone Number. Select the Duration from the dropdown (Weekly, Monthly, or Yearly).
- Choose the Membership Plan from the available plans created under your system, enter the Price, and select the Bank Account to associate the payment with. Click “Create” to save the membership.
- The list page displays a table of columns, including the Membership ID, Member Name, Membership Plan, Duration, Price, Plan Expiry Date, Plan Status, Payment Status, and Payment Method. You can search for a specific membership using the search bar. The page also allows you to toggle between list view and grid view.
- Click the Filter button to apply filtering data, including selecting the Duration (Weekly, Monthly, or Yearly) and the Payment Status (Paid, Rejected, or Draft) from the dropdowns, then click the Apply button to filter the data or the Clear button to reset it.
- In the Action column, for memberships with a Pending status, you can use Approve to activate the membership, Reject to decline it, View to see the full membership details, Edit to update the membership information, or Delete to permanently remove it from the system. For memberships that are already paid, only the View action is available.
- Once a membership is approved, the Plan Status updates to Active and the Payment Status changes to Paid, confirming the member’s access to the workspace. The Plan Expiry Date is automatically calculated based on the selected Duration and reflects the date the member’s current plan will end, helping you track renewals easily.
- Approved memberships are also counted in the Total Memberships card on the dashboard, giving you complete visibility over all active and pending members in your coworking space.

- **UI Screenshot:** `coworking-space-management-dash27.webp` — Coworking Space Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash27.webp))

- The website displays the Dedicated plan at Weekly/Monthly/Yearly with its included features. The user clicks Subscribe Now to open the checkout form, where they enter their Full Name, Email Address, and Contact Number, then select a payment method like Stripe or PayPal etc, and click Subscribe Now to complete the purchase. Once submitted, the membership entry is automatically created and instantly visible on the backend side in the membership management table.

- **UI Screenshot:** `coworking-space-management-dash28.webp` — Coworking Space Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash28.webp))

#### Manage Membership Plans

- To add a new membership plan, click the “Create” button and fill in the form. Enter the Plan Name, select the Duration from the dropdown (Weekly, Monthly, or Yearly), enter the Plan Price, select the Amenities to be included in the plan from the dropdown, choose the Plan Status (Active or Inactive), and enter a short Description of the plan. Click “Create” to save the membership plan.
- The list page displays all membership plans in a grid card view. Each card shows the Plan Name, Description, Price, Duration, Plan Status (Active or Inactive), and a list of Included Amenities with a note showing how many additional amenities are included if the list is longer.
- In each plan card, click the three-dot menu icon to access the available actions. You can use Edit to update the plan’s information or Delete to permanently remove the plan from the system.

- **UI Screenshot:** `coworking-space-management-dash29.webp` — Coworking Space Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash29.webp))

- Once a membership plan is created and set to Active, it will automatically appear in the Membership Plan dropdown when creating a new membership, and it will also display on the Purchase page of your website as a subscription option for visitors to choose from. Setting a plan to Inactive will hide it from the frontend website while keeping it saved in your system.

- **UI Screenshot:** `coworking-space-management-dash30.webp` — Coworking Space Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash30.webp))

#### Manage Bookings

- To add a new booking, click the “Create” button on the manage booking page. Enter the First Name, Last Name, Email, and Phone Number. Select the Amenities from the dropdown, choose the Start Date & Time and End Date & Time using the date picker, select the Bank Account to associate the payment with, and optionally enter any Special Requests. Click “Create” to save the booking.
- The list page displays a table of columns, including the Booking Number, First Name, Last Name, Email, Start Date Time, End Date Time, Amount, Payment Status, and Payment Method. You can search for a specific booking using the search bar. The page also allows you to toggle between list view and grid view.
- Click the Filter button to apply filtering data, including selecting the Payment Status (Paid or Draft) from the dropdown, then click the Apply button to filter the data or the Clear button to reset it.
- In the Action column, for bookings with a Draft payment status, you can use View to see the full booking details, Post Booking to confirm and post the booking, Edit to update the booking information, or Delete to permanently remove it from the system. For bookings that are already marked as Paid, only the View action is available.
- Once a booking is created and posted, the Payment Status updates to Paid, and the booking is counted in the Total Bookings and Revenue figures on the dashboard, giving you complete visibility over all active and pending workspace bookings in your coworking space.

- **UI Screenshot:** `coworking-space-management-dash31.webp` — Coworking Space Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash31.webp))

- The website displays a Book Your Workspace page where the user completes a 4-step booking process. In the first step, the user selects a workspace type and chooses from available amenities, such as High-Speed WiFi, Meeting Rooms, Premium Coffee Bar, Printing Services, Phone Booths, and Kitchen Facilities, each listed with individual pricing, while the Booking Summary updates in real time.
- The user clicks Continue to move to the second step, where they select the Start Date & Time and End Date & Time for their booking. In the third step, the user fills in their First Name, Last Name, Email, Phone Number, and any Special Requests, with the Booking Summary now showing the calculated Duration, Amenities Total, and Total Amount.
- In the final step, the user reviews the complete Booking Summary and selects a payment method like Credit/Debit Card via Stripe or PayPal, then clicks Pay Now to confirm the booking.

- **UI Screenshot:** `coworking-space-management-dash32.webp` — Coworking Space Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash32.webp))

#### Manage Amenities

- To add a new amenity, click the “Create” button on the manage amenities page. Enter the Name, select the Amenity Icon from the icon picker, enter the Amenity Price, choose the Availability Status (Available or Unavailable), and optionally enter a short Description of the amenity. Click “Create” to save the amenity.
- The list page displays a table of columns, including the Amenity Icon, Name, Amenity Price, Description, and Availability Status. You can search for a specific amenity using the search bar.
- Click the Filter button to apply filtering data, including selecting the Availability Status (Available or Unavailable) from the dropdown, then click the Apply button to filter the data or the Clear button to reset it.
- In the Action column, you can use Edit to update the amenity’s information or Delete to permanently remove the amenity from the system.
- Once an amenity is created and set to Available, it will automatically appear in the Amenities dropdown when creating a new booking or membership plan, and it will also display as a selectable workspace option on the Book the Workspace page of your website. Setting an amenity to Unavailable will hide it from the booking flow while keeping it saved in your system for future use.

- **UI Screenshot:** `coworking-space-management-dash33.webp` — Coworking Space Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash33.webp))

#### Manage Contacts

- The list page displays a table of columns, including the Name, Email, Subject, Date, and Actions. You can search for a specific contact using the search bar.
- In the Action column, you can use View to read the full message submitted by the visitor or Delete to permanently remove the contact entry from the system.

- **UI Screenshot:** `coworking-space-management-dash34.webp` — Coworking Space Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash34.webp))

- All contact entries in this section are automatically created whenever a visitor submits the “Send a Message” form on the Contact page of your website. Each entry captures the visitor’s Name, Email, Subject, and Message, along with the Date it was submitted, giving you a complete record of all incoming inquiries in one place.

- **UI Screenshot:** `coworking-space-management-dash35.webp` — Coworking Space Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash35.webp))

#### Manage Newsletters

- The list page displays a table of columns, including the Email and Subscribed At date. You can search for a specific subscriber using the search bar. In the Action column, you can use Delete to permanently remove a subscriber from the list.

- **UI Screenshot:** `coworking-space-management-dash36.webp` — Coworking Space Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash36.webp))

- All newsletter entries in this section are automatically created whenever a visitor enters their email and clicks the Subscribe button in the “Stay Connected” section of your website’s footer. Each entry records the subscriber’s Email address and the date they subscribed, giving you a growing list of interested visitors and members that you can use to share updates, news, and exclusive offers.

- **UI Screenshot:** `coworking-space-management-dash37.webp` — Coworking Space Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash37.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (37 screenshots)

> [!TIP]
> **Visual UX Review:** Spanning 13 product and 37 documentation screenshots, the add-on pairs a modern multi-page shared-office storefront (including an interactive step-by-step workspace booking summary and card-based pricing tiers) with clean admin tables, card-grid membership plan views, and a dual-series trend dashboard. However, space inventory itself is abstracted into generic amenities and a single hourly rate rather than physical desks or conference rooms.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Coworking Space Dashboard | `coworking-space-management-dash1.webp` | Coworking Space Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash1.webp) |
| 2 | Brand Settings | `coworking-space-management-dash2.webp` | Coworking Space Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash2.webp) |
| 3 | Banner Section | `coworking-space-management-dash3.webp` | Coworking Space Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash3.webp) |
| 4 | Banner Section | `coworking-space-management-dash4.webp` | Coworking Space Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash4.webp) |
| 5 | Resources Section | `coworking-space-management-dash5.webp` | Coworking Space Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash5.webp) |
| 6 | Resources Section | `coworking-space-management-dash6.webp` | Coworking Space Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash6.webp) |
| 7 | Testimonials | `coworking-space-management-dash7.webp` | Coworking Space Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash7.webp) |
| 8 | Testimonials | `coworking-space-management-dash8.webp` | Coworking Space Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash8.webp) |
| 9 | Service Section | `coworking-space-management-dash9.webp` | Coworking Space Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash9.webp) |
| 10 | Service Section | `coworking-space-management-dash10.webp` | Coworking Space Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash10.webp) |
| 11 | About Section | `coworking-space-management-dash11.webp` | Coworking Space Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash11.webp) |
| 12 | About Section | `coworking-space-management-dash12.webp` | Coworking Space Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash12.webp) |
| 13 | FAQ Section | `coworking-space-management-dash13.webp` | Coworking Space Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash13.webp) |
| 14 | FAQ Section | `coworking-space-management-dash14.webp` | Coworking Space Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash14.webp) |
| 15 | Contact Section | `coworking-space-management-dash15.webp` | Coworking Space Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash15.webp) |
| 16 | Contact Section | `coworking-space-management-dash16.webp` | Coworking Space Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash16.webp) |
| 17 | Social Links | `coworking-space-management-dash17.webp` | Coworking Space Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash17.webp) |
| 18 | Social Links | `coworking-space-management-dash18.webp` | Coworking Space Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash18.webp) |
| 19 | Custom Pages | `coworking-space-management-dash19.webp` | Coworking Space Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash19.webp) |
| 20 | Custom Pages | `coworking-space-management-dash20.webp` | Coworking Space Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash20.webp) |
| 21 | Newsletter Section | `coworking-space-management-dash21.webp` | Coworking Space Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash21.webp) |
| 22 | Newsletter Section | `coworking-space-management-dash22.webp` | Coworking Space Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash22.webp) |
| 23 | Plan Section | `coworking-space-management-dash23.webp` | Coworking Space Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash23.webp) |
| 24 | Plan Section | `coworking-space-management-dash24.webp` | Coworking Space Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash24.webp) |
| 25 | Booking Section | `coworking-space-management-dash25.webp` | Coworking Space Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash25.webp) |
| 26 | Booking Section | `coworking-space-management-dash26.webp` | Coworking Space Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash26.webp) |
| 27 | Manage Memberships | `coworking-space-management-dash27.webp` | Coworking Space Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash27.webp) |
| 28 | Manage Memberships | `coworking-space-management-dash28.webp` | Coworking Space Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash28.webp) |
| 29 | Manage Membership Plans | `coworking-space-management-dash29.webp` | Coworking Space Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash29.webp) |
| 30 | Manage Membership Plans | `coworking-space-management-dash30.webp` | Coworking Space Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash30.webp) |
| 31 | Manage Bookings | `coworking-space-management-dash31.webp` | Coworking Space Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash31.webp) |
| 32 | Manage Bookings | `coworking-space-management-dash32.webp` | Coworking Space Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash32.webp) |
| 33 | Manage Amenities | `coworking-space-management-dash33.webp` | Coworking Space Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash33.webp) |
| 34 | Manage Contacts | `coworking-space-management-dash34.webp` | Coworking Space Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash34.webp) |
| 35 | Manage Contacts | `coworking-space-management-dash35.webp` | Coworking Space Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash35.webp) |
| 36 | Manage Newsletters | `coworking-space-management-dash36.webp` | Coworking Space Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash36.webp) |
| 37 | Manage Newsletters | `coworking-space-management-dash37.webp` | Coworking Space Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/coworking-space-management-dash/coworking-space-management-dash37.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 03 April 2025 | **Last Update:** 19 March 2026
- **Tracked Releases in Master Changelog:** 3
- **v7.1** (March 3rd 2026) [Updated]: Add-on : Coworking Space Management Updated
- **v6.8** (October 9th 2025) [Updated]: Add-on : Coworking Space Management Updated
- **v6.2** (April 16th 2025) [Added]: Add-on : Coworking Space Management Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Physical Room/Desk Inventory, Capacity Limits & Conflict-Free Calendar

Replace the single global Price Per Hour rate with discrete bookable resources (Hot Desks, Dedicated Desks, Conference Rooms, Private Offices) featuring individual hourly/daily rates, seat capacities, and real-time slot conflict blocking.

### 6.2 [Architecture & API] Smart Access Control (QR/RFID Door Lock) & Wi-Fi Provisioning Webhooks

Emit lifecycle webhooks when a Membership becomes Active or reaches Plan Expiry Date (and during Paid booking windows) to auto-provision and revoke smart-door credentials (Kisi/Salto/Brivo) and captive-portal Wi-Fi codes.

### 6.3 [Workflow & Automation] Included Meeting-Room Credit Allowances & Automated Subscription Renewals

Allow Membership Plans to bundle monthly complimentary meeting-room hours/print credits with overage billing, and enable recurring Stripe/PayPal auto-renewal with automated pre-expiry reminders.

### 6.4 [UX & UI] Interactive Coworking Floorplan Picker & Member Self-Service Portal

Give visitors a clickable interactive floorplan to pick specific desks/rooms during online booking, and add an authenticated Member Portal to download GST/VAT invoices, view remaining credits, and book add-on rooms.

### 6.5 [Master HRMS Integration] Hybrid Workforce Desk Allocation & Community Staff Shift Sync

Integrate with Master HRMS so enterprises can use the module internally for hybrid-employee hot-desking tied to employee attendance/departments, while coworking operators sync front-desk community staff rosters and facility shifts.
