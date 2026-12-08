# Hair & Care Studio — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/hair-and-care-studio-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Hair & Care Studio – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage salon bookings, staff, services, and customers in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/hair-and-care-studio-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=HairAndCareStudio |
| **Documented Sections** | 23 |
| **Documentation Word Count** | 3374 words |
| **Embedded Workflow Screenshots** | 28 images |
| **Cross-Module References** | Account, System Setup, Workflow, Stripe, PayPal, Appointment |
| **Detected UI Actions** | Save Changes, View, Create, Edit, Assign, Delete, Send |

---

## 2. End-to-End Functional Flow Explanation

Salon managers configure website branding, working hours (Monday through Sunday), gallery photos, categories, and custom pages under System Setup. They onboard stylists from Core Users as Junior or Senior levels in Manage Stylists, publish services with distinct Senior/Junior pricing in Manage Services, and launch date-bound percentage promotions in Manage Offers. Clients scan the studio QR code or visit the site, select a service, preferred stylist tier (auto-calculating charges and active tier offers), date/time, and pay via Stripe or PayPal. Admins assign specific stylists in Manage Appointments, clear offline/pending transactions in Manage Payments (automatically syncing appointment status), while stylists track their upcoming schedule from the Staff Dashboard.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["System Setup: Branding, Working Hours & Hair Care Categories"] --> B["Configure Tiered Services (Senior/Junior) & Stylists"]
  B --> C["Launch Targeted Offers (Junior/Senior/Both Discounts)"]
  C --> D["Client Books Online via QR/Web & Pays (Stripe/PayPal)"]
  D --> E["System Auto-Calculates Tier Price & Creates Appointment"]
  E --> F["Admin Assigns Stylist to Appears on Staff Dashboard"]
  F --> G["Complete Session & Mark Payment Cleared to Syncs Revenue"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Tiered Service & Offer Calculation | Client or admin selects a Service and Stylist Type (Junior or Senior) during booking creation | Looks up corresponding Junior Charge or Senior Charge and checks active Offers applicable to that service and tier within the booking date | Charges field auto-calculates the net payable amount immediately prior to booking submission or Stripe/PayPal checkout |
| Stylist Provisioning | Admin creates a Stylist linked to an unassigned Core User with Level (Junior/Senior) and Specialization | Binds user account to salon staff profile and excludes user from duplicate stylist assignment | Stylist appears on homepage/About showcase, becomes assignable in Manage Appointments, and unlocks personal Staff Dashboard |
| Online Booking & Gateway Payment | Client submits online booking form and completes Stripe or PayPal payment | Validates gateway confirmation, creates Appointment record, and logs Transaction ID in Manage Payments | Booking appears in Manage Appointments, increments 7-day Revenue Trend chart, and queues for stylist assignment |
| Payment Clearing Synchronization | Admin clicks Mark as Cleared on a Pending transaction in Manage Payments | Transitions payment status from Pending to Cleared and propagates update to the foreign-keyed Appointment record | Both Manage Payments and Manage Appointments immediately reflect Cleared payment status |
| Storefront Content & Inquiry Capture | Admin updates Working Hours or publishes a Hair Care Blog, or visitor submits Contact Us form | Refreshes footer/contact availability display or persists visitor inquiry payload | Live website updates instantly and client inquiries populate Manage Contacts for front-desk follow-up |


### Documented Data Table Schemas
- **Columns:** the service Image, Tag, Senior Charge, Junior Charge, Category Name, Features, and Description
- **Columns:** the stylist’s User, Name, Email, Mobile No, Experience, Specialization, and Level
- **Columns:** the offer Image, Name, Service, Discount (%), Start Date, End Date, and Applicable To
- **Columns:** the customer’s Full Name, Service, Preferred Date, Preferred Time, Stylist Type, Stylist, Charges, Status, and Payment Status
- **Columns:** the Transaction ID, Customer, Payment Date, Amount, Payment Method, and Payment Status
- **Columns:** the blog Image, Title, Category Name, and Created At date
- **Columns:** the First Name, Last Name, Email, Phone Number, and Subject of each inquiry


### Documented Lifecycle & Status Transitions
- status from Pending to Cleared in the payments list, reflects the same updated payment status for the related ap

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Hair Care Studio Management Add-On is a complete solution for managing your salon’s online presence and daily operations from one easy-to-use backend. From customizing your website’s branding, gallery, and working hours through System Setup, to managing Services, Stylists, Offers, and Appointments, everything is handled in one place. Clients can book directly through the website, while you process payments, publish blog posts, and review contact inquiries, all with a real-time Dashboard giving you an instant overview of your studio’s performance.

### How to Install the Add-On?

To Set Up the Hair & Care Studio Management Add-On, you can follow this link: Setup Add-On.

### How to use the Hair & Care Studio Management Add-On?


#### Hair Care Studio Dashboard

- The dashboard provides a complete overview of your Hair Care Studio’s operations and performance through various visual elements and quick access features.
- At the top, you will find a QR Code that customers can scan to directly access the booking page, along with a Book Appointment button to quickly navigate to the appointment booking section.
- The dashboard displays important summary cards showing Total Appointments, Total Stylists, Total Services, and Total Offers, giving you instant insights into your studio’s key metrics at a glance.
- The Revenue Trend (Last 7 Days) line chart displays a visual representation of your studio’s revenue performance over the past seven days, allowing you to track earning patterns and identify your busiest periods at a glance.
- The Appointment Status pie chart displays a breakdown of all appointments by their current status (Confirmed, Completed, Pending, and Cancelled), allowing you to quickly monitor the overall health of your appointment pipeline.
- The Recent Appointments section at the bottom displays the latest bookings with details such as client name, selected service, appointment date, and current status, allowing you to monitor and track the most recent client bookings directly from the dashboard.
- The Recent Payments section displays the latest transactions with details including client name, payment method (Stripe, PayPal, or Manually), amount charged, and payment status (Cleared or Pending), giving you a real-time snapshot of your studio’s financial activity.

- **UI Screenshot:** `hair-and-care-studio-dash1.webp` — Hair & Care Studio ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash1.webp))

##### Staff Dashboard

- The Staff Dashboard provides a focused overview of your assigned appointments and their current progress at a glance.
- You can view summary cards displaying Total Appointments, Pending Appointments, Confirmed Appointments, and Completed Appointments, giving you an instant count of where each booking currently stands in the workflow.
- The Appointments Created (Last 7 Days) line chart visualizes the volume of appointments logged over the past week, making it easy to spot busy periods and track day-to-day booking activity.
- The Recent Appointments section at the bottom lists the latest bookings assigned to you, so you can stay on top of upcoming client sessions without navigating away from the dashboard.

- **UI Screenshot:** `hair-and-care-studio-dash2.webp` — Hair & Care Studio ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash2.webp))

#### System Setup


##### Brand Settings

- In the Brand Settings section, you will find fields for Site Logo, Footer Logo, Favicon, Title, Footer Text, and Footer Description. You can upload your logos and favicon using the Browse button. Enter all the required details and click Save Changes.
- In the Dashboard Welcome Card Settings, you will find fields for Card Title, Card Description, Button Text, and Button Icon. Enter all the details and click Save Changes.
- Once saved, the Site Logo will appear in the header of your website, while the Footer Logo will display in the footer section. The Favicon will appear as the small icon in the browser tab. The Title will represent your studio’s name across the site. The Footer Text will display as the copyright tagline at the bottom of the footer, and the Footer Description will appear as the short introductory text below the logo in the footer section.

- **UI Screenshot:** `hair-and-care-studio-dash3.webp` — Hair & Care Studio ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash3.webp))

- **UI Screenshot:** `hair-and-care-studio-dash4.webp` — Hair & Care Studio ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash4.webp))

##### Banner Section

- In the Banner Section, you will find a Common Banner Image field that serves as the background image for the inner pages, such as Appointment, About, Blog, and Contact. Upload it using the Browse button. Below that, enter the Title, Subtitle, and Description for the homepage hero section. In the Banner Images area, you can upload multiple banner images by clicking the “Add Banner” button. Click Save Changes when done.
- Once saved, the Common Banner Image will appear as the background across all inner page headers. The Title and Subtitle will display as the two-line main heading in the hero section on the homepage, with the Description appearing as the supporting text beneath it. The uploaded Banner Images will display as the visual background slides in the homepage hero section.

- **UI Screenshot:** `hair-and-care-studio-dash5.webp` — Hair & Care Studio ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash5.webp))

##### Gallery Section

- In the Gallery Section, you will find individual gallery image items, each with an Image upload field. Upload your salon work photos using the Browse button for each item. To add more images, click the “Add Image” button. Click Save Changes when done.
- Once saved, all uploaded images will appear in the Our Gallery section on the homepage, showcasing your studio’s latest work to visitors. They will also be accessible via the View All button, which leads to the full gallery display.

- **UI Screenshot:** `hair-and-care-studio-dash6.webp` — Hair & Care Studio ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash6.webp))

- **UI Screenshot:** `hair-and-care-studio-dash7.webp` — Hair & Care Studio ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash7.webp))

##### Contact Us

- In the Contact Section, you will find three information blocks. Under Address Information, enter the Address Icon, Address Title, and full Address. Under Contact Information, enter the Contact Icon, Contact Title, and Phone Number. Under Email Information, enter the Email Icon, Email Title, and Email Address.
- In the Map Iframe Section, paste your Google Map Iframe embed code to display your salon’s location on the map. You can get the iframe code from Google Maps by going to Share → Embed a map. Click Save Changes when done.
- Once saved, the three contact cards, Visit Our Salon, Call Us, and Email Us, will appear at the top of the Contact page, each displaying their respective icon, title, and details. The embedded Google Map will display your studio’s exact location in the Find Us section on the Contact page, making it easy for clients to locate you.

- **UI Screenshot:** `hair-and-care-studio-dash8.webp` — Hair & Care Studio ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash8.webp))

- **UI Screenshot:** `hair-and-care-studio-dash9.webp` — Hair & Care Studio ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash9.webp))

##### About Us

- In the About Us Section, you will find an About Image upload field, a Title field, and a Story Description rich text editor. Upload your salon image using the Browse button and write your studio’s story using the text editor.
- Below that, in the Our Values Section, you will find three value items, Value 1, Value 2, and Value 3, each with an Icon, Title, and Description field. Enter the relevant details for each value. Click Save Changes when done.
- Once saved, the About Image will appear alongside the Our Story section on the About page. The Title and Story Description will display as the heading and narrative text next to the image. The three value items will appear as the Our Values cards on the About page, each showing their icon, title, and supporting description.

- **UI Screenshot:** `hair-and-care-studio-dash10.webp` — Hair & Care Studio ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash10.webp))

- **UI Screenshot:** `hair-and-care-studio-dash11.webp` — Hair & Care Studio ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash11.webp))

##### Social Links

- In the Social Links section, you will find individual items, each containing a Social Icon and a Social Link URL field. Select the platform icon from the dropdown and enter the full URL of your social media profile. To add more platforms, click the “Add Social Link” button. Click Save Changes when done.
- Once saved, the social media icons will appear in the footer of your website across all pages, as well as in the Follow Us section on the Contact page, allowing visitors to connect with your studio on social media directly.

- **UI Screenshot:** `hair-and-care-studio-dash12.webp` — Hair & Care Studio ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash12.webp))

##### Working Hours

- In the Working Hours section, you will find a table listing all seven days of the week, Monday through Sunday, each with an Is Open toggle, an Opening Hours field, and a Closing Hours field. Toggle a day on to mark it as open and set the opening and closing times. If a day is toggled off, such as Sunday, it will be marked as a holiday, and the time fields will be disabled. Click Save Changes when done.
- Once saved, the working hours will appear in the Opening Hours section in the footer across all pages of the website, as well as on the Contact page, showing clients exactly when your studio is open and when it is closed.

- **UI Screenshot:** `hair-and-care-studio-dash13.webp` — Hair & Care Studio ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash13.webp))

##### Testimonials

- In the Testimonials Section, you will find individual testimonial items, each with a Client Name, Client Designation, Client Image, Rating, and Testimonial Description field. Upload the client’s photo using the Browse button and select the star rating. To add more testimonials, click the “Add Testimonial” button. Click Save Changes when done.
- Once saved, each testimonial will display as a review card in the What Our Clients Say section on the homepage, showing the client’s photo, name, designation, star rating, and their feedback, helping build trust with potential clients visiting your website.

- **UI Screenshot:** `hair-and-care-studio-dash14.webp` — Hair & Care Studio ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash14.webp))

- **UI Screenshot:** `hair-and-care-studio-dash15.webp` — Hair & Care Studio ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash15.webp))

##### Hair Care Categories

- To add a new category, click the “Create” button at the top right. In the Create Hair Care Category form, enter the Name and Description.
- In the Hair Care Categories section, you will find a list of all existing categories, each displaying the category Name, Description, and an Action column with edit and delete options for modifying the data.
- Once saved, hair care categories will be used to organize your services and blog posts throughout the website. They appear as category labels on blog post cards in the Blog page and are used in the appointment booking flow to help clients filter and select the appropriate service type.

- **UI Screenshot:** `hair-and-care-studio-dash16.webp` — Hair & Care Studio ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash16.webp))

##### Custom Pages

- To create a new page, click the “Create” button at the top right. In the Create Custom Page form, enter the Title, URL Slug (lowercase letters and hyphens only), Description, and write the full page content using the rich text editor.
- In the Custom Pages section, you will see a list of all existing pages, including their Page Title, URL Slug, and available Actions. The primary action provided is Edit, which allows you to modify the page details.
- Once saved, each custom page will be accessible on your website via its unique URL slug. These pages are linked in the Information section of the footer, allowing visitors to read important pages such as Privacy Policy and Terms & Conditions directly from the website.

- **UI Screenshot:** `hair-and-care-studio-dash17.webp` — Hair & Care Studio ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash17.webp))

#### Manage Services

- To add a new service, click the “Create” button located on the Manage Services page. In the Create Service form, enter the service Tag (name), select the Category from the dropdown (configuration from the System setup).
- set the Senior Charge and Junior Charge pricing. Upload a service Image using the Browse button. In the Features field, type each feature and press Enter to add it as a tag. Finally, enter the Description for the service.
- The list page displays a table of columns including the service Image, Tag, Senior Charge, Junior Charge, Category Name, Features, and Description. Use the search bar to find a specific service by name.
- Click the Filters button to filter services by Category. Click Apply to filter the results or Clear to reset them. You can also toggle between list view and grid view using the view options.
- In the Actions column, you can use the view to see the full service details, the edit to update the service information, or the delete to permanently remove it from the system.
- Once saved, each service will appear as a service card in the Our Services section on the homepage. Each card displays the service image, name, senior and junior pricing, a short description, and a More Details button. The service will also become available as a selectable option in the Select Service dropdown on the Book Your Appointment page, allowing clients to choose it when booking.

- **UI Screenshot:** `hair-and-care-studio-dash18.webp` — Hair & Care Studio ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash18.webp))

- **UI Screenshot:** `hair-and-care-studio-dash19.webp` — Hair & Care Studio ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash19.webp))

#### Manage Stylists

- To add a new stylist, click the “Create” button located on the Manage Stylists page. In the Create Stylist form, select the User from the dropdown (only users not already assigned to another stylist will appear in this list).
- Enter the stylist’s Email, Name, and Mobile No in the format “Create”[country code][phone number]. Enter the number of Experience Years, select the Stylist Level as either Junior or Senior, and enter the stylist’s Specialization.
- The list page displays a table of columns including the stylist’s User, Name, Email, Mobile No, Experience, Specialization, and Level. Use the search bar to find a specific stylist by name. Click the Filters button to filter stylists by Stylist Level. Click Apply to filter the results or Clear to reset them. You can also toggle between list view and grid view using the view options button.
- In the Actions column, you can use the view to see the full stylist profile, the edit to update their information, or the delete to permanently remove them from the system.
- Once saved, each stylist will appear in the Our Expert Stylists section on the homepage, displaying their profile photo, name, and specializations. They will also appear on the About page under the Meet Our Team section.
- Additionally, the stylist’s level, Junior or Senior, will be available as a selectable option in the Stylist Type dropdown on the Book Your Appointment page, allowing clients to choose their preferred stylist level when booking.

- **UI Screenshot:** `hair-and-care-studio-dash20.webp` — Hair & Care Studio ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash20.webp))

- **UI Screenshot:** `hair-and-care-studio-dash21.webp` — Hair & Care Studio ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash21.webp))

#### Manage Offers

- To add a new offer, click the “Create” button located on the Manage Offers page. In the Create Offer form, upload an offer Image using the Browse button. Enter the offer Name, select the Service it applies to from the dropdown, and set the Start Date and End Date for the offer period.
- Enter the Discount (%) value and select who the offer is Applicable To: Both Charges, Senior Charges, or Junior Charges. Finally, enter the Description.
- The list page displays a table of columns including the offer Image, Name, Service, Discount (%), Start Date, End Date, and Applicable To. Use the search bar to find a specific offer by name.
- Click the Filters button to filter offers by Service or Applicable To. Click Apply to filter the results or Clear to reset them. You can also toggle between list view and grid view using the view options.
- In the Actions column, you can use the view to see the full offer details, the edit to update the offer information, or the delete to permanently remove it from the system.
- Once saved, the active offer will appear in the Season Sale section on the homepage, displaying the offer image, name, description, and a live countdown timer showing the remaining time until the offer expires.
- The discount will also be automatically applied to the relevant service pricing on the Our Services section of the homepage, showing clients the updated price based on the applicable charge type.

- **UI Screenshot:** `hair-and-care-studio-dash22.webp` — Hair & Care Studio ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash22.webp))

#### Manage Appointments

- To add a new appointment, click the “Create” button located on the Manage Appointments page. In the Create Appointment form, enter the customer’s Full Name, Mobile Number, and Email Address.
- Select the Service and Stylist Type from their respective dropdowns, then choose the Preferred Date and Preferred Time. The Charges field will be automatically calculated based on the selected service and stylist type. Select the Stylist from the dropdown, add any Special Request or notes if needed.
- The list page displays a table of columns including the customer’s Full Name, Service, Preferred Date, Preferred Time, Stylist Type, Stylist, Charges, Status, and Payment Status.
- Use the search bar to find a specific appointment by name. Click the Filters button to filter appointments by Status, Payment Status, and Stylist Type. Click Apply to filter the results or Clear to reset them.
- In the Actions column, you can use the Assign Stylist to assign a stylist to a pending appointment, the Payment to process a manual payment, the view icon to see full appointment details, the edit to update the appointment information, or the delete to permanently remove it from the system.
- To assign a stylist, click the Assign Stylist on the relevant appointment. The Assign Stylist form will open, displaying the full Appointment Details, including the customer name, mobile number, service, preferred date and time, stylist type, and charges. Select a stylist from the Assign Stylist dropdown and click Assign Stylist to confirm.
- To process a payment, click the Payment on the relevant appointment. The Add Payment form will open, displaying the pre-filled Customer Name, Service, and Amount. Confirm the Payment Date, select the Bank Account, enter the Transaction ID, add optional Notes, and click Add Payment to complete the transaction. Once processed, the Payment Status for that appointment will update from Pending to Paid in the appointments list.
- When the payment is created, the Delete button is disabled, and a corresponding payment entry is created in the Payment section.
- On clicking the “Mark as Completed” button, the appointment status is updated to completed in the database.
- Once an appointment is submitted through the website, it is automatically recorded and appears in the Manage Appointments section in the backend for the studio to review and manage. On the website, the Book Your Appointment page displays a booking form where visitors can fill in their Full Name, Phone Number, Email Address, Service, Stylist Type, Preferred Date, Preferred Time, Special Requests, and select their preferred Payment Method, Stripe or PayPal.

- **UI Screenshot:** `hair-and-care-studio-dash23.webp` — Hair & Care Studio ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash23.webp))

- **UI Screenshot:** `hair-and-care-studio-dash24.webp` — Hair & Care Studio ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash24.webp))

#### Manage Payments

- The Manage Payments section provides a complete overview of all payment transactions recorded in the system. The list page displays a table of columns including the Transaction ID, Customer, Payment Date, Amount, Payment Method, and Payment Status.
- Use the search bar to find a specific payment by Transaction ID. Click the Filters button to filter payments by Payment Status and Payment Date Range. Click Apply to filter the results or Clear to reset them.
- In the Actions column, you can use the Mark as Cleared to manually update a pending payment’s status to cleared, view to see the full payment details, or delete to permanently remove the transaction from the system. The Mark as Cleared and delete options are only available for payments with a Pending status.
- When the user clicks “Mark as Cleared” in the Payment section, the system updates the transaction status from Pending to Cleared in the payments list, reflects the same updated payment status for the related appointment in the Manage Appointments section, and makes the “Mark as Completed” action available in the Appointment section.

- **UI Screenshot:** `hair-and-care-studio-dash25.webp` — Hair & Care Studio ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash25.webp))

#### Manage Blogs

- To add a new blog post, click the “Create” button located on the Manage Blogs page. In the Create Blog form, enter the blog Title and the URL Slug (lowercase letters and hyphens only).
- Select the Category from the dropdown and upload a blog Image using the Browse button. Enter a short Description for the blog preview, then write the full blog Content using the rich text editor. In the Tips section, enter individual tips by filling in each Tip field. To add more tips, click the “Create” Add Tip button.
- The list page displays a table of columns including the blog Image, Title, Category Name, and Created At date. Use the search bar to find a specific blog by title. Click the Filters button to filter blogs by Category. Click Apply to filter the results or Clear to reset them. You can also toggle between list view and grid view using the view options at the top right.
- In the Actions column, you can use the view icon to see the full blog post, the edit icon to update the blog content, or the delete icon to permanently remove it from the system.
- Once saved, each blog post will appear as a blog card on the Blog page of the website, displaying the blog image, category label, title, short description, publication date, and a Read More button. The most recently added blog post will be featured as the large highlighted card at the top of the Blog page, giving it greater visibility to website visitors.

- **UI Screenshot:** `hair-and-care-studio-dash26.webp` — Hair & Care Studio ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash26.webp))

- **UI Screenshot:** `hair-and-care-studio-dash27.webp` — Hair & Care Studio ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash27.webp))

#### Manage Contacts

- The Manage Contacts section displays all messages submitted by visitors through the Contact Us page on the website. The list page shows a table of columns including the First Name, Last Name, Email, Phone Number, and Subject of each inquiry. Use the search bar to find a specific contact by name or details.
- In the Actions column, you can use the view icon to read the full message submitted by the visitor, or the delete icon to permanently remove the contact entry from the system.
- Every message submitted through the Send Us a Message form on the Contact page, including the visitor’s first name, last name, email address, phone number, subject, and message- is automatically recorded and appears here in the Manage Contacts section for the studio to review and respond to.

- **UI Screenshot:** `hair-and-care-studio-dash28.webp` — Hair & Care Studio ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash28.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (28 screenshots)

> [!TIP]
> **Visual UX Review:** Backed by 13 product and 28 documentation screenshots, the add-on delivers an attractive dual-dashboard salon workspace (list/grid views on Services and Offers, 7-day revenue and booking line charts, QR booking header widget) paired with a polished storefront showcasing tiered stylist cards, offer badges, gallery grids, and an integrated blog.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Hair Care Studio Dashboard | `hair-and-care-studio-dash1.webp` | Hair & Care Studio | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash1.webp) |
| 2 | Staff Dashboard | `hair-and-care-studio-dash2.webp` | Hair & Care Studio | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash2.webp) |
| 3 | Brand Settings | `hair-and-care-studio-dash3.webp` | Hair & Care Studio | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash3.webp) |
| 4 | Brand Settings | `hair-and-care-studio-dash4.webp` | Hair & Care Studio | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash4.webp) |
| 5 | Banner Section | `hair-and-care-studio-dash5.webp` | Hair & Care Studio | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash5.webp) |
| 6 | Gallery Section | `hair-and-care-studio-dash6.webp` | Hair & Care Studio | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash6.webp) |
| 7 | Gallery Section | `hair-and-care-studio-dash7.webp` | Hair & Care Studio | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash7.webp) |
| 8 | Contact Us | `hair-and-care-studio-dash8.webp` | Hair & Care Studio | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash8.webp) |
| 9 | Contact Us | `hair-and-care-studio-dash9.webp` | Hair & Care Studio | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash9.webp) |
| 10 | About Us | `hair-and-care-studio-dash10.webp` | Hair & Care Studio | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash10.webp) |
| 11 | About Us | `hair-and-care-studio-dash11.webp` | Hair & Care Studio | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash11.webp) |
| 12 | Social Links | `hair-and-care-studio-dash12.webp` | Hair & Care Studio | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash12.webp) |
| 13 | Working Hours | `hair-and-care-studio-dash13.webp` | Hair & Care Studio | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash13.webp) |
| 14 | Testimonials | `hair-and-care-studio-dash14.webp` | Hair & Care Studio | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash14.webp) |
| 15 | Testimonials | `hair-and-care-studio-dash15.webp` | Hair & Care Studio | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash15.webp) |
| 16 | Hair Care Categories | `hair-and-care-studio-dash16.webp` | Hair & Care Studio | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash16.webp) |
| 17 | Custom Pages | `hair-and-care-studio-dash17.webp` | Hair & Care Studio | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash17.webp) |
| 18 | Manage Services | `hair-and-care-studio-dash18.webp` | Hair & Care Studio | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash18.webp) |
| 19 | Manage Services | `hair-and-care-studio-dash19.webp` | Hair & Care Studio | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash19.webp) |
| 20 | Manage Stylists | `hair-and-care-studio-dash20.webp` | Hair & Care Studio | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash20.webp) |
| 21 | Manage Stylists | `hair-and-care-studio-dash21.webp` | Hair & Care Studio | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash21.webp) |
| 22 | Manage Offers | `hair-and-care-studio-dash22.webp` | Hair & Care Studio | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash22.webp) |
| 23 | Manage Appointments | `hair-and-care-studio-dash23.webp` | Hair & Care Studio | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash23.webp) |
| 24 | Manage Appointments | `hair-and-care-studio-dash24.webp` | Hair & Care Studio | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash24.webp) |
| 25 | Manage Payments | `hair-and-care-studio-dash25.webp` | Hair & Care Studio | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash25.webp) |
| 26 | Manage Blogs | `hair-and-care-studio-dash26.webp` | Hair & Care Studio | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash26.webp) |
| 27 | Manage Blogs | `hair-and-care-studio-dash27.webp` | Hair & Care Studio | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash27.webp) |
| 28 | Manage Contacts | `hair-and-care-studio-dash28.webp` | Hair & Care Studio | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hair-and-care-studio-dash/hair-and-care-studio-dash28.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 28 July 2025 | **Last Update:** 21 April 2026
- **Tracked Releases in Master Changelog:** 2
- **v7.4** (April 21st 2026) [Updated]: Add-on : Hair & Care Studio Updated
- **v6.6** (August 6th 2025) [Added]: Add-on : Hair & Care Studio Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Chair/Stylist Time-Slot Conflict Prevention & Service Duration Blocking

Add service duration minutes to Manage Services and validate Preferred Date/Time against Working Hours and existing Stylist assignments so clients can only book genuinely open chair slots without double-booking stylists.

### 6.2 [Master HRMS Integration] Stylist Tiered Commission Splits, Tips & Shift Roster Payroll Sync

Link Junior and Senior stylists to Master HRMS Employees so completed Cleared appointments automatically compute tiered service commissions, retail upsell bonuses, and shift attendance directly into payroll.

### 6.3 [UX & UI] Client Beauty Profile, Hair Color Formulas & Allergy/Patch-Test History

Introduce repeat customer profiles capturing past services, dye mixing formulas, scalp sensitivities, and before/after reference photos accessible directly from the Staff Dashboard prior to each appointment.

### 6.4 [Architecture & API] Automated SMS/WhatsApp Reminders & Salon Back-Bar/Retail POS Sync

Integrate transactional SMS/WhatsApp reminders (24h/2h before booking) to reduce no-shows, and connect chemical consumables and retail shampoo sales to Core Inventory & POS.

### 6.5 [Security & Compliance] Audit-Safe Payment Adjustments & Cancellation Deposit Policies

Replace hard Delete actions on Manage Payments with refund/void credit records linked to Stripe/PayPal APIs, and enforce configurable cancellation cutoff windows with partial deposit retention.
