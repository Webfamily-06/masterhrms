# PetCare — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/petcare-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | PetCare – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage pet appointments, services, and records in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/petcare-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=PetCare |
| **Documented Sections** | 27 |
| **Documentation Word Count** | 5048 words |
| **Embedded Workflow Screenshots** | 39 images |
| **Cross-Module References** | Account, System Setup, Workflow, Stripe, PayPal, Appointment |
| **Detected UI Actions** | Save Changes, Create, Edit, Delete, View, Approve, Reject, Send |

---

## 2. End-to-End Functional Flow Explanation

Setup begins in System Setup to brand the public pet center website (Brand, Banners, Mon-Sun Working Hours, About Us/Team, Testimonials, Policies cards displayed on Packages page, FAQs, Contact Map, Social Links, Custom Pages). Catalog configuration defines staff-linked services in Manage Services, clinical shots in Manage Vaccines, and bundled offers in Manage Grooming Packages (auto-calculating package Price from chosen services and vaccines), plus listing shelter animals in Pet Adoptions. Daily operations branch across three revenue/service streams: pet owners book grooming/care online or via Manage Bookings (auto-filled price, inline Approve/Reject, settled via Manage Payments `Mark as Cleared`); recurring clients purchase grooming packages in Manage Memberships (tracked via Membership Payments); and adopters apply for Available Now pets through Adoption Requests (inline Approve/Reject plus offline Add Payment that locks the adoption record against future edits/deletions). Both Admin and Staff Dashboards update weekly performance charts in real time.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Configure Storefront CMS, Hours, Services & Vaccines"] --> B["Build Auto-Priced Grooming Packages & Adoption Listings"]
  B --> C{"Customer Journey"}
  C -->|"Service Booking"| D["Submit Pet Booking -> Approve/Reject -> Clear Payment"]
  C -->|"Grooming Membership"| E["Enroll Pet in Package -> Clear Membership Payment"]
  C -->|"Pet Adoption"| F["Submit Adoption Request -> Approve & Record Payment"]
  F --> G["Lock Paid Adoption Record & Update Pet Availability"]
  D --> H["Update Admin & Staff Weekly Performance Dashboards"]
  E --> H
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Auto-Calculated Grooming Package Pricing | Admin creates a Grooming Package selecting multiple Services and Vaccines from Manage Services and Manage Vaccines | Sums configured base prices of all selected Services and Vaccines dynamically alongside package Features | Auto-populates the Grooming Package Price and publishes the package with associated Policies cards onto the storefront Packages page |
| Inline Pending Booking Approval | Center Admin clicks inline Approve or Reject on a Pending row in Manage Bookings | Validates selected service price, pet metadata, and staff assignment, transitioning Booking Status to Approved or Rejected without opening the detail modal | Updates Booking Status badge immediately and updates Assigned Services / Total Bookings on the assigned Staff Dashboard |
| Payment Clearance Verification | Cashier clicks Mark as Cleared on a Pending entry in Manage Payments or Membership Payments | Transitions payment status from Pending to Cleared against Reference Number and Payment Date | Confirms transaction clearance and increments Total Revenue KPIs on Admin and Staff Dashboards |
| Adoption Payment Recording & Immutability Lock | Admin clicks Payment on an offline Adoption Request and submits Add Payment | Records payment amount/date against the Request Number, updates Payment Status, and locks the request row against further mutation | Permanently disables Edit and Delete actions on the paid Adoption Request to protect adoption financial and custody records |
| Working Hours Storefront Synchronization | Admin toggles Monday-Sunday Working Hours open/closed switches and hours in System Setup and clicks Save Changes | Saves weekly operating schedule into site configuration | Automatically renders updated Opening Hours across the footer of every website page and on the Contact Us page |


### Documented Data Table Schemas
- **Columns:** Title, Slug, Footer Visibility, and Action buttons for managing each page
- **Columns:** Image, Name, Price, Time, Staff, Description, and Actions
- **Columns:** Customer, Service, Pet Info, Gender, Date & Time, Price, Payment Method, Payment Status, Booking Status, and Actions
- **Columns:** Customer, Pet, Service, Payment Amount, Reference Number, Payment Date, Payment Status, and Actions
- **Columns:** Name, Price, Description, and Actions
- **Columns:** Icon, Name, Price, Note, and Actions
- **Columns:** Membership ID, Name, Package, Pet Name, Breed & Species, Amount, Payment Method, Payment Status, Membership Status, and Actions
- **Columns:** Customer, Membership ID, Package, Payment Amount, Reference Number, Payment Date, Payment Status, and Actions
- **Columns:** Pet Image, Pet Name, Breed, Species, Adoption Amount, Health Status, Gender, Date of Birth, Availability, and Actions
- **Columns:** Request Number, First Name, Last Name, Email, Phone Number, Pet, Amount, Payment Date, Payment Status, Request Status, and Actions
- **Columns:** Name, Email, Rating, Service, Review, Date, and Actions
- **Columns:** Name, Email, Subject, Date, and Actions


### Documented Lifecycle & Status Transitions
- status from the dropdown (Available Now, Coming Soon, or Adopted, Not Available)

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The PetCare Management Add-On is a complete pet care center management solution that gives you full control over your business from a single, easy-to-use backend. From setting up your brand, working hours, and website content, to managing services, grooming packages, bookings, memberships, payments, pet adoptions, and customer contacts, everything is organized in one place. Every detail you configure in the backend is instantly reflected on your frontend website, ensuring your customers always see accurate, up-to-date information while you stay in full control of your operations and growth.

### How to Install the Add-On?

To Set Up the Pet Care Management Add-On, you can follow this link: Setup Add-On.

### How to use the Pet Care Management Add-On?


#### PetCare Dashboard

- The dashboard provides a complete overview of your pet care center’s operations and performance through various visual elements and quick access features.
- At the top, you will find a QR Code that customers can scan to directly access the booking page, along with a Copy Link button to share the booking website link easily.
- The dashboard displays important summary cards showing Total Bookings, Total Memberships, Pets for Adoption, and Total Revenue, giving you instant insights into your center’s key metrics at a glance.
- The Bookings & Memberships Trend chart displays a line graph showing the growth of bookings and memberships over a week’s dates, allowing you to track activity patterns and measure business performance over time.
- The Recent Bookings section on the right displays the latest appointments with the customer name, pet name, scheduled date, and payment status (Paid or Draft), allowing you to monitor and track the most recent client bookings directly from the dashboard.
- The Quick Actions panel gives you instant navigation to the most used management areas: Manage Bookings, Manage Memberships, Manage Services, and Pet Adoptions, so you can access key sections without browsing through menus.
- The Service Statistics section provides a snapshot of your total services, grooming packages, pending adoptions, and monthly revenue, giving you a quick operational summary in one place.
- The Top Services panel highlights the most booked services along with their prices, helping you identify which offerings are performing best.
- The Upcoming Bookings section at the bottom left lists scheduled appointments with the customer name, pet name, service type, date, and time slot, so you are always prepared for what is ahead.
- The Recent Payments section displays the latest transactions with a unique payment ID, customer name, service, amount, and payment status (Cleared or Pending), allowing you to monitor payment activity and follow up on outstanding dues directly from the dashboard.

- **UI Screenshot:** `petcare-dash1.webp` — PetCare ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash1.webp))

##### Staff Dashboard

- The Staff Dashboard provides a focused overview of your assigned work and booking performance through various visual elements and quick access features.
- At the top, you will find a QR Code that customers can scan to directly access the booking page, along with a Copy Link button to share the booking website link easily.
- The dashboard displays important summary cards showing Assigned Services, Total Bookings, Completed, and Total Revenue, giving you instant insights into your personal performance and workload at a glance.
- The Weekly Booking Performance chart displays a line graph showing the volume of bookings assigned to you over the current week, allowing you to track your activity and monitor busy periods at a glance.
- The Recent Bookings section on the right displays your latest assigned appointments with the service name, customer name, pet name, scheduled date and time slot, amount, and payment status (Paid or Draft), allowing you to stay on top of your upcoming and recent client bookings directly from the dashboard.

- **UI Screenshot:** `petcare-dash2.webp` — PetCare ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash2.webp))

#### System Setup


##### Brand Settings

- In the Brand Settings section, you will find fields for Logo, Favicon, Title Text, Footer Text, and Footer Description. You can upload your logo and favicon using the Browse button. Enter all the required details and click Save Changes.
- In the Dashboard Welcome Card Settings, you will find fields for Card Title, Description, Button Text, and Button Icon. Enter all the details and click Save Changes.
- Once saved, the Logo will appear in both the header and footer of your website. The Favicon will display as the small icon in the browser tab. The Title Text will represent your pet care center’s name across the site, the Footer Text will display as the copyright tagline at the bottom of every page, and the Footer Description will appear as the short call-to-action text in the footer section.
- The Dashboard Welcome Card title and description appear as a welcome banner on the backend dashboard. A QR code is provided that they can scan to directly access the booking page, along with a “Copy Link” button to easily share the booking website link.

- **UI Screenshot:** `petcare-dash3.webp` — PetCare ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash3.webp))

##### Banner Section

- In the Banner Section, you will find fields for Subtitle Text, Title Text, Description, and Main Banner Image. Upload your hero background image using the Browse button and enter all the required details.
- In the Banner Images section, you can upload multiple banner images by clicking the “Add Banner Image” button. Each item requires an image upload. Enter all the details and click Save Changes.

- **UI Screenshot:** `petcare-dash4.webp` — PetCare ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash4.webp))

- Once saved, the Subtitle Text, Title Text, and Description will appear in the hero section on your homepage, giving visitors an engaging first impression of your pet care center. The Main Banner Image will display as the background visual in the hero area. The additional Banner Images will rotate as slideshow images within the homepage banner, creating a dynamic and visually appealing introduction.

- **UI Screenshot:** `petcare-dash5.webp` — PetCare ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash5.webp))

##### Working Hours

- In the Working Hours section, you will find toggle switches for each day of the week, Monday through Sunday, allowing you to enable or disable specific working days. On the right side, you will find fields for Opening Time and Closing Time. Set your preferred times and click Save Changes.

- **UI Screenshot:** `petcare-dash6.webp` — PetCare ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash6.webp))

- Once saved, the working days and hours you have configured will appear in the footer section across all pages of the website, as well as on the Contact Us page under the Opening Hours panel, ensuring your customers always have accurate information about when your center is available.

- **UI Screenshot:** `petcare-dash7.webp` — PetCare ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash7.webp))

##### About Us Section

- In the About Us section, you will find fields for Title Text, Description, and an Image upload. Enter your center’s description and upload a relevant image using the Browse button.
- In the Milestones Section, you will find fields for Subtitle and Title, which appear as the heading for your achievement statistics.
- In the Team Members section, you can add multiple team members by clicking the “Add Team Member” button. Each team member requires a Name, Designation, and Photo. Enter all the details and click Save Changes.

- **UI Screenshot:** `petcare-dash8.webp` — PetCare ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash8.webp))

- Once saved, the Title Text, Description, and Image will appear on the About Us page, introducing your pet care center to visitors. The Milestones Section heading will display above the statistics counter cards showing total services, packages, adoptions, and appointments. Each Team Member’s name, designation, and photo will appear in the Meet Our Experts section on the About Us page.

- **UI Screenshot:** `petcare-dash9.webp` — PetCare ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash9.webp))

##### Testimonials Section

- In the Testimonials Section, you will find fields for Subtitle Text and Title Text, which serve as the heading for the reviews section. In the Testimonials list, you can add multiple reviews by clicking the “Add Testimonial” button. Each testimonial requires a Customer Name, Star Rating, and Comment. Enter all the details and click Save Changes.

- **UI Screenshot:** `petcare-dash10.webp` — PetCare ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash10.webp))

- Once saved, the Subtitle and Title Text will appear as the section heading on the homepage. Each testimonial’s customer name, star rating, and comment will display as individual review cards in the Happy Pet Owners section on the homepage, building trust and social proof for potential new clients.

- **UI Screenshot:** `petcare-dash11.webp` — PetCare ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash11.webp))

##### Policies Section

- In the Policies Section, you will find fields for Subtitle and Title, which serve as the heading for the policies area. In the Policies List, you can add multiple policies by clicking the “Add Policy” button. Each policy requires an Icon, Policy Title, Tag, and Description. Enter all the details and click Save Changes.

- **UI Screenshot:** `petcare-dash12.webp` — PetCare ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash12.webp))

- Once saved, the Subtitle and Title will appear as the section heading on the Packages page. Each policy’s icon, title, tag, and description will display as individual policy cards in the Pet Care Policies & Standards section, communicating your center’s commitment to safety, care, and professionalism to every visitor.

- **UI Screenshot:** `petcare-dash13.webp` — PetCare ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash13.webp))

##### FAQ Section

- In the FAQ Section, you can add multiple frequently asked questions by clicking the “Add FAQ” button. Each item requires a Question and an Answer. Enter all the details and click Save Changes.

- **UI Screenshot:** `petcare-dash14.webp` — PetCare ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash14.webp))

- Once saved, all FAQ items will appear on the dedicated FAQ page as accordion-style expandable cards. Visitors can click on any question to reveal the answer, making it easy for pet owners to quickly find information about your services, care standards, and policies.

- **UI Screenshot:** `petcare-dash15.webp` — PetCare ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash15.webp))

##### Contact Us Section

- In the Contact Us Section, you will find fields for the Contact Form subtitle and title. Under Phone Information, enter the Title, Icon, Phone Number, and a short Description. Under Email Information, enter the Title, Icon, Email Address, and Description.
- Under Address Information, enter the Title, Icon, and full Address. In the Map field, paste the Google Maps iframe embed code to display your location. Enter all the details and click Save Changes.

- **UI Screenshot:** `petcare-dash16.webp` — PetCare ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash16.webp))

- Once saved, the Contact Form title and subtitle will appear as the heading on the Contact Us page. The Phone, Email, and Address details will display as individual contact cards, each with its respective icon, label, and description. The Google Maps iframe will render as an interactive map on the Contact Us page, helping customers easily locate your pet care center.

- **UI Screenshot:** `petcare-dash17.webp` — PetCare ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash17.webp))

##### Social Links

- In the Social Links section, you can add multiple social media profiles by clicking the “Add Social Link” button. Each item requires an Icon (selected from the icon picker) and a Link (the full URL of your social media profile). Enter all the details and click Save Changes.
- Once saved, all added social media icons and links will appear in the header and footer across all pages of the website, allowing visitors to easily find and follow your pet care center on their preferred social media platforms.

- **UI Screenshot:** `petcare-dash18.webp` — PetCare ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash18.webp))

##### Custom Pages

- To create a new page, click the “Create” button in this section. Then, complete the custom page form by entering the Title, URL Slug, and Description, and add the full page Content using the rich text editor. You can also use the “Enable Page Footer” toggle to choose whether the page link appears in the website footer.
- On the list page, you can view all custom pages displayed in a table. The table includes columns for Title, Slug, Footer Visibility, and Action buttons for managing each page. You can use the available actions to manage each page: choose Edit to update its details, or Delete to remove it.
- Once saved, the custom page will be accessible on your website via its unique slug URL. If the Page Footer option is enabled, the page link will automatically appear in the footer navigation, making it easily accessible to visitors for pages such as privacy policies, terms and conditions, or any additional information pages your center requires.

- **UI Screenshot:** `petcare-dash19.webp` — PetCare ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash19.webp))

#### Manage Services

- To add a new service, click the “Create” button on the Manage Services page. In the Create Service form, fill in the Basic Information section by selecting a Service Icon, entering the Service Name, Service Price, and Service Duration, selecting an Assigned Staff member from the dropdown (which comes from the User Management), uploading a Service Image using the Browse button, and entering a Service Description.
- In the Service Features section, you can add multiple features by clicking the “Add Feature” button. Each feature requires a Feature Icon, Feature Name, and Feature Description. In the Service Process Steps section, you can add multiple steps by clicking the “Add Process Step” button. Each step requires a Step Name and Step Description. Once all details are filled in, click Create to save the service.
- The list page displays a table with columns for Image, Name, Price, Time, Staff, Description, and Actions. Use the search bar to find a specific service. You can also use the “Filters” button to filter services by Staff Member, then click “Apply” to filter the results or “Clear” to reset them. The page also allows you to toggle between list view and grid view.
- In the Actions column, you can use the view to open the full service details, the edit to update any service information, or the delete to permanently remove the service from the system.

- **UI Screenshot:** `petcare-dash20.webp` — PetCare ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash20.webp))

- Once saved, all created services will appear on the Services page of your website, displaying each service’s icon, name, description, price, and a “Book Now” button. The featured services will also appear on the Homepage under the Pamper Your Furry Friend section, giving visitors quick access to your most popular offerings.

- **UI Screenshot:** `petcare-dash21.webp` — PetCare ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash21.webp))

- When a visitor clicks “Book Now” on any service, the selected service will be pre-filled in the Service Appointment Booking form, along with the corresponding price, making it easy for customers to complete their reservation without any extra steps.
- When a user clicks on any service, they are taken to the Service Details page. This page displays the complete service information, including the full service name, description, image, duration, starting price, and customer rating. Below this, the “What’s Included” section highlights the features of the service you added, each presented with its icon, name, and description.
- The “Our Process” section outlines the step-by-step workflow you configured, displayed as numbered steps along with their respective names and descriptions.

- **UI Screenshot:** `petcare-dash22.webp` — PetCare ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash22.webp))

#### Manage Bookings

- To add a new booking manually, click the “Create” button at the top right of the Bookings page. Enter the Customer Name, Email, Phone Number, select a Service from the dropdown, enter the Address, select a Date, and based on the selected service or date, available Time Slots will be displayed accordingly, and you can choose a suitable time slot.
- The Price will be auto-filled based on the selected service. Enter the Pet Name, Breed/Species, Date of Birth, select the Pet Gender by choosing either the Male or Female radio button, and add any special Notes or requirements. Once all details are filled in, click Create to save the booking.
- The list page displays a table with columns for Customer, Service, Pet Info, Gender, Date & Time, Price, Payment Method, Payment Status, Booking Status, and Actions. Use the search bar to find a specific booking.

- **UI Screenshot:** `petcare-dash23.webp` — PetCare ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash23.webp))

- You can also use the “Filters” button to filter bookings by Service, Gender, Payment Status, and Booking Status, then click “Apply” to filter the results or “Clear” to reset them. The page also allows you to toggle between list view and grid view.
- In the Actions column, you can also use the View to see the full booking details, the Edit to update booking information, or the Delete to permanently remove the booking from the system.
- For bookings with a Pending status, the Actions column displays Approve and Reject, allowing you to quickly accept or decline a booking directly from the list without opening it.
- Once a booking is approved or rejected, its Booking Status will update accordingly, showing statuses such as Approved, Completed, Pending, or Rejected.
- For offline bookings where payment has not yet been recorded, a Payment will appear in the Actions column. Clicking it opens the Add Payment form, where the Service, Payment Amount, Customer Name, and Pet Name are pre-filled. You will need to enter the Reference Number, select the Payment Date, choose the Bank Account, and optionally add a Description. Once submitted by clicking Add Payment, the payment status will be updated. Please note that once a payment is recorded, the booking can no longer be edited or deleted.
- Once a booking is created, either from the backend or through the frontend Service Appointment form, it will appear in this list, allowing you to track every appointment with full visibility into the customer details, pet information, selected service, scheduled time, payment method, and current booking status.

- **UI Screenshot:** `petcare-dash24.webp` — PetCare ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash24.webp))

#### Manage Payments

- The Payments page gives you a complete overview of all payment transactions recorded across service bookings and package bookings.
- The list page displays a table with columns for Customer, Pet, Service, Payment Amount, Reference Number, Payment Date, Payment Status, and Actions. Use the search bar to find a specific payment by customer name. You can also use the “Filters” button to filter payments by Payment Status, then click “Apply” to filter the results or “Clear” to reset them.
- Payments can carry two statuses: Pending for transactions that are yet to be verified or cleared, and Cleared for transactions that have been successfully confirmed.
- For payments with a Pending status, the Actions column displays a Mark as Cleared. Clicking the Mark as Cleared will immediately update the payment status to Cleared, confirming that the payment has been received and verified.
- Once a payment is marked as Cleared, the mark as cleared and delete options will no longer be available; only the view will remain, as the transaction is considered final and cannot be modified.
- In the Actions column, you can use the view to open the full payment details or the delete to permanently remove a pending payment record from the system.
- Once a payment is recorded, either through the Add Payment form in Bookings or via an online transaction through Stripe or PayPal, it will appear here, allowing you to track every payment with full visibility into the customer, pet, service, amount, reference number, date, and current payment status. Cleared payments are also reflected in the Total Revenue and Recent Payments sections on the dashboard.

- **UI Screenshot:** `petcare-dash25.webp` — PetCare ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash25.webp))

#### Manage Vaccines

- To add a new vaccine, click the “Create” button at the top right of the Manage Vaccines page. In the Create Vaccine form, enter the vaccine Name, Price, Description, and Instructions.
- The list page displays a table with columns for Name, Price, Description, and Actions. Use the search bar to find a specific vaccine by name. You can also sort the results by Name, Price, or Description using the sort arrows on each column header.
- In the Actions column, you can use the View to open the full vaccine details, the Edit to modify the data, or the Delete to permanently remove the vaccine from the system.
- Once saved, the vaccines you have added will be available for selection when creating or managing Vaccination Package bookings, ensuring that every vaccination appointment is linked to the correct vaccine with accurate pricing and administration instructions.

- **UI Screenshot:** `petcare-dash26.webp` — PetCare ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash26.webp))

#### Manage Grooming Packages

- To add a new grooming package, click the “Create” button at the top right of the Manage Grooming Packages page. In the Create Grooming Package form, select an Icon from the icon picker, enter the package Name, and select a Service from the dropdown (which comes from the service section).
- Select Vaccines from the dropdown (which comes from the vaccines section), and add the package Features. The Price is calculated automatically based on the selected services and vaccines, so you do not need to enter it manually. Enter a Note to briefly describe what the package covers.
- The list page displays a table with columns for Icon, Name, Price, Note, and Actions. Use the search bar to find a specific package by name. You can also sort the results by Name, Price, or Note using the sort arrows on each column header.
- In the Actions column, you can use the View to open the full package details, the Edit to update the package information, or the Delete to permanently remove the package from the system.

- **UI Screenshot:** `petcare-dash27.webp` — PetCare ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash27.webp))

- Once saved, all created grooming packages will appear on the Packages & Policies page of your website, displaying each package’s icon, name, price, feature checklist, and a Choose Package button. Featured packages will also appear on the Homepage under the Tailored Grooming Packages section.
- When a visitor clicks Choose Package, the selected package will be pre-filled in the Package Booking form along with its price, making it easy for customers to complete their reservation without any extra steps.

- **UI Screenshot:** `petcare-dash28.webp` — PetCare ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash28.webp))

#### Manage Memberships

- To add a new membership manually, click the “Create” button at the top right of the Manage Memberships page. Enter the customer’s Name, Phone Number, Email, and select a Package from the dropdown. The Amount will be auto-filled based on the selected package.
- Enter the Pet Name, Breed & Species, Date of Birth, select the Pet Gender by choosing either the Male or Female radio button, only one option can be selected at a time, enter the Address, and optionally add any Special Requests.
- The list page displays a table with columns for Membership ID, Name, Package, Pet Name, Breed & Species, Amount, Payment Method, Payment Status, Membership Status, and Actions.
- Use the search bar to find a specific membership by customer name. You can also use the “Filters” button to filter memberships by Package, Payment Status, and Membership Status, then click “Apply” to filter the results or “Clear” to reset them. You can also toggle between list and grid view using the view button.
- In the Actions column, you can also use the View to see the full membership details, the Edit to update membership information, or the Delete to permanently remove the membership from the system.

- **UI Screenshot:** `petcare-dash29.webp` — PetCare ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash29.webp))

- For memberships with a Pending status, the Actions column displays Approve and Reject, allowing you to quickly accept or decline a membership directly from the list. Once actioned, the Membership Status will update accordingly, showing statuses such as Approved, Pending, or Rejected.
- For offline memberships where payment has not yet been recorded, a Payment will appear in the Actions column. Clicking it opens the Add Payment form, where the Package, Payment Amount, Customer Name, and Membership ID are pre-filled.
- You will need to enter the Reference Number, select the Payment Date, choose the Bank Account, and optionally add a Description. Once submitted by clicking Add Payment, the payment status will be updated. Please note that once a payment is recorded, the membership can no longer be edited or deleted.
- Once a membership is created, either from the backend or through the frontend Package Booking form, it will appear in this list with a unique Membership ID, allowing you to track every membership with full visibility into the customer details, pet information, selected package, payment method, and current membership status. Approved memberships are also reflected in the Total Memberships counter on the dashboard.

- **UI Screenshot:** `petcare-dash30.webp` — PetCare ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash30.webp))

#### Membership Payments

- The Membership Payments page gives you a complete overview of all payment transactions recorded specifically for grooming package memberships.
- The list page displays a table with columns for Customer, Membership ID, Package, Payment Amount, Reference Number, Payment Date, Payment Status, and Actions.
- Use the search bar to find a specific payment by customer name. You can also use the “Filters” button to filter membership payments by Payment Status, then click “Apply” to filter the results or “Clear” to reset them.
- Membership payments can carry two statuses: Pending for transactions that are yet to be verified or cleared, and Cleared for transactions that have been successfully confirmed.
- In the Actions column, you can use the view to open the full payment details or the delete to permanently remove a pending payment record from the system.
- For payments with a Pending status, the Actions column displays a Mark as Cleared, a view, and a delete. Clicking the Mark as Cleared will immediately update the payment status to Cleared, confirming that the membership payment has been received and verified.
- Once a payment is marked as Cleared, the mark as cleared and delete options will no longer be available; only the view will remain, as the transaction is considered final and cannot be modified.
- Once a membership payment is recorded, either through the Add Payment form in Memberships or via an online transaction such as Stripe or PayPal, it will appear here with a unique Membership ID, allowing you to track every transaction with full visibility into the customer, package, amount, reference number, date, and current payment status.

- **UI Screenshot:** `petcare-dash31.webp` — PetCare ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash31.webp))

#### Pet Adoptions

- To add a new pet for adoption, click the “Create” button at the top right of the Manage Pet Adoptions page. Enter the Pet Name, Species, and Breed. Select the Date of Birth, and select the Pet Gender by choosing either the Male or Female radio button; only one option can be selected at a time.
- Set the Availability status from the dropdown (Available Now, Coming Soon, or Adopted, Not Available). Enter the Health Status and optionally add Classification Tags to describe the pet’s personality or suitability. Upload a Pet Image using the Browse button and add a Description. You can also enable the “Free Pet Adoption” toggle if the pet is available for adoption at no cost.
- The list page displays a table with columns for Pet Image, Pet Name, Breed, Species, Adoption Amount, Health Status, Gender, Date of Birth, Availability, and Actions. Use the search bar to find a specific pet by name. You can also use the “Filters” button to filter pets by Gender and Availability, then click “Apply” to filter the results or “Clear” to reset them. You can also toggle between list and grid view using the view button.
- In the Actions column, you can use the View to open the full pet details, the Edit to update the pet’s information or availability status, or the Delete to permanently remove the pet from the system.
- Pets can carry three availability statuses: Available Now for pets that are ready for immediate adoption, Coming Soon for pets that will be available shortly, and Adopted for pets that have already found a home.

- **UI Screenshot:** `petcare-dash32.webp` — PetCare ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash32.webp))

- Once saved, all pets will appear in the Pets Available for Adoption section on the homepage of your website, displaying each pet’s photo, name, breed, age, adoption amount, availability status, health check badge, and an Adopt Now button, allowing visitors to browse and connect with pets they wish to adopt. The total number of pets listed for adoption is also reflected in the Pets for Adoption counter on the dashboard.

- **UI Screenshot:** `petcare-dash33.webp` — PetCare ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash33.webp))

#### Adoption Requests

- To add a new adoption request manually, click the “Create” button at the top right of the Manage Adoption Requests page. In the Create Adoption Request form, enter the applicant’s First Name, Last Name, Email, and Phone Number. Select the Pet Adoption from the dropdown, and the Amount will be auto-filled based on the selected pet’s adoption fee. Enter the Address and a Reason For Adoption.
- The list page displays a table with columns for Request Number, First Name, Last Name, Email, Phone Number, Pet, Amount, Payment Date, Payment Status, Request Status, and Actions.

- **UI Screenshot:** `petcare-dash34.webp` — PetCare ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash34.webp))

- Use the search bar to find a specific request by applicant name. You can also use the “Filters” button to filter adoption requests by Pet, Payment Status, and Request Status, then click “Apply” to filter the results or “Clear” to reset them. You can also toggle between list and grid view using the view button.
- For requests with a Pending status, the Actions column displays Approve and Reject, allowing you to quickly accept or decline an adoption request directly from the list. Once actioned, the Request Status will update accordingly, showing statuses such as Approve, Reject, or Pending.
- For offline adoption requests where payment has not yet been recorded, a Payment will appear in the Actions column. Clicking it opens the Add Payment form, where the Request Number, Pet, Applicant Name, and Amount are pre-filled. You will need to enter the Reference Number, select the Payment Date, choose the Bank Account, and optionally add a Description.
- Once submitted by clicking Add Payment, the payment status will be updated. Please note that once a payment is recorded, the adoption request can no longer be edited or deleted.
- In the Actions column, you can also use the View to see the full adoption request details, the Edit to update the request information, or the Delete to permanently remove the request from the system.
- Once an adoption request is created, either from the backend or when a visitor clicks the Adopt Now button on the frontend website, it will appear in this list with a unique Request Number, allowing you to manage every adoption inquiry with full visibility into the applicant details, selected pet, adoption amount, payment status, and current request status.

- **UI Screenshot:** `petcare-dash35.webp` — PetCare ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash35.webp))

#### Manage Reviews

- The Manage Reviews page gives you a complete overview of all service reviews submitted by customers after their appointments.
- The list page displays a table with columns for Name, Email, Rating, Service, Review, Date, and Actions. Use the search bar to find a specific review by customer name. You can also sort the results by Name, Email, Rating, or Date using the sort arrows on each column header. You can also toggle between list and grid view using the view icons at the top right.

- **UI Screenshot:** `petcare-dash36.webp` — PetCare ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash36.webp))

- In the Actions column, you can use the View to open the full review details or the Delete to permanently remove a review from the system.
- On the Service Details page, visitors can also submit a review directly using the Write a Review form by entering their Name, Email, Rating, and Review comment. Once submitted, the review will automatically appear in the Manage Reviews section on the backend, allowing you to monitor all customer feedback from one place. All previously submitted reviews are also displayed in the All Reviews section on the same Service Details page, giving potential customers confidence in your services.

- **UI Screenshot:** `petcare-dash37.webp` — PetCare ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash37.webp))

#### Manage Contacts

- The Manage Contacts page gives you a complete overview of all enquiries submitted by visitors through the Contact Us form on your website.
- The list page displays a table with columns for Name, Email, Subject, Date, and Actions. Use the search bar to find a specific contact by name. You can also use the “Filters” button to filter contacts by Email or Subject, then click “Apply” to filter the results or “Clear” to reset them. You can also sort the results by Name, Email, or Date using the sort arrows on each column header.
- In the Actions column, you can use the View to open the full message details or the Delete to permanently remove a contact entry from the system.

- **UI Screenshot:** `petcare-dash38.webp` — PetCare ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash38.webp))

- Once a visitor submits the Send Us a Message form on the Contact Us page, entering their name, email, subject, and message, it will automatically appear in this list, allowing you to track all incoming enquiries with full visibility into the sender’s name, email address, subject, and the date the message was received.

- **UI Screenshot:** `petcare-dash39.webp` — PetCare ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash39.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (39 screenshots)

> [!TIP]
> **Visual UX Review:** Backed by 15 product screenshots and 39 documentation images, PetCare pairs a warm, consumer-polished storefront (complete with Policies cards on the Packages page, accordion FAQs, multi-image hero banners, and pet adoption cards with classification tags) with dual Admin and Staff QR-enabled dashboards. Operational tables thoughtfully surface inline Approve/Reject and Mark as Cleared actions directly in list rows, reducing front-desk click depth.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | PetCare Dashboard | `petcare-dash1.webp` | PetCare | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash1.webp) |
| 2 | Staff Dashboard | `petcare-dash2.webp` | PetCare | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash2.webp) |
| 3 | Brand Settings | `petcare-dash3.webp` | PetCare | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash3.webp) |
| 4 | Banner Section | `petcare-dash4.webp` | PetCare | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash4.webp) |
| 5 | Banner Section | `petcare-dash5.webp` | PetCare | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash5.webp) |
| 6 | Working Hours | `petcare-dash6.webp` | PetCare | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash6.webp) |
| 7 | Working Hours | `petcare-dash7.webp` | PetCare | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash7.webp) |
| 8 | About Us Section | `petcare-dash8.webp` | PetCare | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash8.webp) |
| 9 | About Us Section | `petcare-dash9.webp` | PetCare | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash9.webp) |
| 10 | Testimonials Section | `petcare-dash10.webp` | PetCare | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash10.webp) |
| 11 | Testimonials Section | `petcare-dash11.webp` | PetCare | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash11.webp) |
| 12 | Policies Section | `petcare-dash12.webp` | PetCare | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash12.webp) |
| 13 | Policies Section | `petcare-dash13.webp` | PetCare | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash13.webp) |
| 14 | FAQ Section | `petcare-dash14.webp` | PetCare | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash14.webp) |
| 15 | FAQ Section | `petcare-dash15.webp` | PetCare | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash15.webp) |
| 16 | Contact Us Section | `petcare-dash16.webp` | PetCare | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash16.webp) |
| 17 | Contact Us Section | `petcare-dash17.webp` | PetCare | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash17.webp) |
| 18 | Social Links | `petcare-dash18.webp` | PetCare | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash18.webp) |
| 19 | Custom Pages | `petcare-dash19.webp` | PetCare | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash19.webp) |
| 20 | Manage Services | `petcare-dash20.webp` | PetCare | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash20.webp) |
| 21 | Manage Services | `petcare-dash21.webp` | PetCare | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash21.webp) |
| 22 | Manage Services | `petcare-dash22.webp` | PetCare | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash22.webp) |
| 23 | Manage Bookings | `petcare-dash23.webp` | PetCare | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash23.webp) |
| 24 | Manage Bookings | `petcare-dash24.webp` | PetCare | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash24.webp) |
| 25 | Manage Payments | `petcare-dash25.webp` | PetCare | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash25.webp) |
| 26 | Manage Vaccines | `petcare-dash26.webp` | PetCare | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash26.webp) |
| 27 | Manage Grooming Packages | `petcare-dash27.webp` | PetCare | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash27.webp) |
| 28 | Manage Grooming Packages | `petcare-dash28.webp` | PetCare | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash28.webp) |
| 29 | Manage Memberships | `petcare-dash29.webp` | PetCare | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash29.webp) |
| 30 | Manage Memberships | `petcare-dash30.webp` | PetCare | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash30.webp) |
| 31 | Membership Payments | `petcare-dash31.webp` | PetCare | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash31.webp) |
| 32 | Pet Adoptions | `petcare-dash32.webp` | PetCare | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash32.webp) |
| 33 | Pet Adoptions | `petcare-dash33.webp` | PetCare | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash33.webp) |
| 34 | Adoption Requests | `petcare-dash34.webp` | PetCare | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash34.webp) |
| 35 | Adoption Requests | `petcare-dash35.webp` | PetCare | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash35.webp) |
| 36 | Manage Reviews | `petcare-dash36.webp` | PetCare | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash36.webp) |
| 37 | Manage Reviews | `petcare-dash37.webp` | PetCare | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash37.webp) |
| 38 | Manage Contacts | `petcare-dash38.webp` | PetCare | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash38.webp) |
| 39 | Manage Contacts | `petcare-dash39.webp` | PetCare | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petcare-dash/petcare-dash39.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 28 July 2025 | **Last Update:** 02 July 2026
- **Tracked Releases in Master Changelog:** 2
- **v7.4** (April 21st 2026) [Updated]: Add-on : PetCare Updated
- **v6.6** (August 6th 2025) [Added]: Add-on : PetCare Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Persistent Pet Profile Registry & Automatic Vaccination Booster Reminders

Currently pet details (Pet Name, Breed/Species, DOB, Gender) must be re-typed manually on every Booking and Membership record. Introduce a centralized Pet Profile entity tied to each Customer storing vaccination dates, allergies, temperament/bite warnings, and grooming coat notes—and auto-send vaccination booster reminders 14 days before due dates.

### 6.2 [Workflow & Automation] Auto-Mark Pet Adopted Upon Paid Adoption & Groomer Slot Conflict Guard

Paid Adoption Requests lock against edits, yet Pet Adoptions availability (`Available Now` -> `Adopted`) must still be manually flipped, risking duplicate adoption requests for the same animal. Automatically flip Pet Availability to Adopted upon Adoption Request approval/payment, and enforce staff-level time-slot conflict checks against Working Hours in Manage Bookings.

### 6.3 [UX & UI] Membership Session Quota Redemption Tracker & Boarding Kennel Calendar

Memberships bundle grooming services and vaccines without tracking how many package sessions a pet has redeemed vs. remaining. Add a per-membership redemption punch-card (e.g., 2 of 6 washes used, Rabies vaccine administered) and an optional Kennel/Cage occupancy calendar for overnight pet boarding.

### 6.4 [Security & Compliance] Digital Veterinary Waiver, Microchip Registry & Adoption Screening Form

Pet grooming and adoption carry animal welfare and legal liability. Require signed grooming medical waivers (acknowledging matting/anesthesia risks), microchip ID fields on Pet Adoptions, and structured home-check/adopter screening questionnaires before approving Adoption Requests.

### 6.5 [Master HRMS Integration] Groomer Shift Schedules, Veterinary License Tracking & Service Commissions

Bind Manage Services staff assignments and the Staff Dashboard directly to Master HRMS employee rosters so Working Hours respect staff leave/shifts, vet-tech certifications stay current, and Completed booking revenue auto-calculates groomer commission tiers in Payroll.
