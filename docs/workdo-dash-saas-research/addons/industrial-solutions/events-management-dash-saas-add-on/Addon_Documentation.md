# Events Management — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/events-management-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Events Management – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage events, registrations, and attendee records in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/events-management-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=EventsManagement |
| **Documented Sections** | 29 |
| **Documentation Word Count** | 3287 words |
| **Embedded Workflow Screenshots** | 36 images |
| **Cross-Module References** | Accounting, Account, System Setup, Stripe, PayPal, Appointment |
| **Detected UI Actions** | View, Create, Edit, Delete, Submit, Filter, Download, Export |

---

## 2. End-to-End Functional Flow Explanation

Event teams begin in System Setup by branding their multi-tenant storefront, embedding venue transit/parking maps and business hours, and defining color-coded Event Categories and Ticket Types. Next, they create Events using repeatable rows for multiple Dates/Time Slots and multiple Ticket Type price tiers, immediately publishing them to the searchable public Events portal. Attendees browse filters, select an available date/slot and attendee count (or staff enter bookings manually), verify live calculated totals, and pay via Stripe, PayPal, or offline methods—automatically creating a read-only Event Payment record and rendering a barcoded downloadable PDF Ticket. Organizers monitor booking/category trends on the dashboard and export newsletter subscribers or review contact submissions for follow-up campaigns.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Configure Brand CMS, Venue Hours, Categories & Ticket Types"] --> B["Publish Multi-Slot Event with Tiered Ticket Pricing"]
  B --> C["Attendee Filters Events & Selects Date, Slot & Headcount"]
  C --> D["Calculate Total Price & Complete Stripe/PayPal Checkout"]
  D --> E["Auto-Generate Booking Number & Read-Only Payment Record"]
  E --> F["Issue Downloadable Barcoded PDF Admission Ticket"]
  F --> G["Analyze Dashboard Revenue Charts & Export Subscribers"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Multi-Slot Event Publishing | Organizer uses Add Timing and Add Ticket Type repeaters on Create Event and clicks Submit | Validates date/start/end time rows and ticket tier prices, binds Category poster/color metadata, and generates a direct event URL | Publishes the event immediately to the tenant's public storefront Latest Events and searchable Events Listing pages |
| Dynamic Slot Availability Lookup | Attendee or box-office agent selects an Event and clicks Choose Ticket on Event Booking | Evaluates configured event timing rows and remaining seat availability for each date/time slot | Displays selectable Available Dates and Available Slots—or surfaces a clear 'No Dates Available' prompt if unscheduled or sold out |
| Online Checkout & Ticket Barcode Issuance | Visitor enters attendee details and person count and clicks Complete Purchase via Stripe or PayPal | Processes gateway authorization, generates sequential Booking Number and Ticket ID, renders entry barcode, and writes an immutable Event Payments record | Displays the branded Event Ticket page with downloadable PDF barcode ticket and updates Dashboard Total Bookings and Total Revenue |
| Public Subscriber & Contact Capture | Website visitor submits the newsletter subscription or contact page form | Validates email/phone inputs and persists timestamped records into backend view-only Subscriber or Contact tables | Makes records immediately searchable and exportable (Export/Reset/Reload toolbar) in the backend marketing menus |


### Documented Data Table Schemas
- **Columns:** Name, Poster, and Color
- **Columns:** Name, Description, and Color and Status in the status column that have toggle buttons active and inactive
- **Columns:** Poster, Title, Sub Title, Venue Category and status
- **Columns:** Booking Number, Name, Email, Event, Ticket Type, Persons, Total Price, Date and Status
- **Columns:** Booking Number, Event, Customer Name, Payment Date, Amount, Payment Status, and Payment Type
- **Columns:** Number, Email, and Subscribed Date
- **Columns:** Full Name, Email, Phone Number, Message Received Date, Subject, and Message
- **Columns:** Blog Image, Title, Category, Created Date, Description, and Content


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

Events Management is a comprehensive software solution designed for organizing and managing events efficiently. This system allows you to create and manage events, handle bookings, track orders, manage customer testimonials, maintain blogs, and configure your event website’s frontend appearance. The software includes a complete dashboard for monitoring event performance, booking management, customer communication through contact forms and newsletters, and FAQ management. It also provides a full frontend website where customers can view events, make bookings, read blogs, and contact your organization.

### How to Install the Add-On?

To Set Up the Events Management Add-On, you can follow this link: Setup Add-On.

### How to Use the Event Management Add-On?


#### Event Management Dashboard

- The Event Management Dashboard provides a centralized view of your entire event system. From here, you can easily manage and share your event booking site using a copyable link or QR code, allowing customers to quickly access events and make bookings.
- The dashboard includes key summary cards showing Total Events, Total Bookings, Confirmed Bookings, and Total Revenue, giving you an instant overview of platform performance. The Daily Activity chart highlights bookings made and events created over the last 7 days, while the Booking Status section helps you track confirmed, pending, and cancelled bookings to analyze conversion trends.
- Additionally, the Category Distribution section shows how events are spread across different categories, helping you identify popular event types. The Upcoming Events list displays scheduled events with essential details, making it easy to review and manage what’s coming next.

- **UI Screenshot:** `events-management-dash1.webp` — event management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash1.webp))

#### System Setup


##### Brand Settings

- To configure your brand settings, access the Brand Settings section from the System Setup menu. Upload your main logo that will appear on your website header, upload a footer logo for the bottom section of your website, and add a favicon that will appear in browser tabs.
- Enter header text that will be displayed prominently on your site, write a footer description that describes your organization, and add footer text for additional information you want to display at the bottom of every page.
- These brand settings will be automatically applied across your entire frontend website to maintain consistent branding and professional appearance.

- **UI Screenshot:** `events-management-dash2.webp` — event management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash2.webp))

##### Banner Section

- To set up your website banner, go to the Banner Section in System Setup. In the Banner Section, you can set the Title, Description, Total Events, Booking Text, and Support Text. These fields help highlight your services, display event details, encourage bookings, and provide support information on the homepage.
- The Frontend Page represents the customer-facing website that connects to all your backend configurations and displays your events, content, and booking functionality to visitors.
- In the header section, your logo from Brand Settings is displayed along with a “Find Event” button that directs visitors to the events page.
- Navigation links for Home, Events, Blog, FAQ, and Contact allow visitors to reach different sections directly. Additional pages include appointment, about, blog, and contact sections.

- **UI Screenshot:** `events-management-dash3.webp` — event management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash3.webp))

- **UI Screenshot:** `events-management-dash4.webp` — event management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash4.webp))

##### Feature Section

- The Feature Section lets you configure and display the key features of your event management website. From System Setup → Feature Section, you can add a title and description, then create multiple feature items In the Value Section, you can configure Ticket Management, Event Discovery, and Social Experience by setting the feature title, icon, and description. Use the Add Feature option to manage multiple features, which will be displayed on the homepage to highlight the main benefits of your platform.
- The banner section displays the title, description, total events, booking text, and support text configured in your backend Banner Section setup. The latest upcoming event poster, name, venue, and category are prominently featured.
- The feature section shows the title and description from your Feature Section setup, along with feature icons, titles, and descriptions that highlight your service capabilities.

- **UI Screenshot:** `events-management-dash5.webp` — event management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash5.webp))

- **UI Screenshot:** `events-management-dash6.webp` — event management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash6.webp))

##### Event Section

- To set up your website event section, go to the Event Section in System Setup. In this section, you can add the Category Title, Event Title, and Event Description to introduce your events, as well as set the Event Payment Title and Event Payment Description to explain payment options. You can also add the Event Ticket Title and Event Ticket Description to guide customers on ticket usage after booking.
- The latest events section shows the event title from your Event Section setup, with events from your Events menu. Each event has a “View Details” button that redirects to the specific event details page for booking.

- **UI Screenshot:** `events-management-dash7.webp` — event management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash7.webp))

- **UI Screenshot:** `events-management-dash8.webp` — event management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash8.webp))

##### Blog Section

- To set up your blog section, go to the Blog Section in System Setup. Here you can set the Latest Blog Title, Blog Title, Blog Description, Article Title, and Article Description. These fields help introduce your blog, highlight recent updates, and provide context for individual articles.
- The blog section displays the latest blog title from your Blog Section setup, with blog posts from your Blog menu. Each blog has a “Read More” button that redirects to the detailed article page.

- **UI Screenshot:** `events-management-dash9.webp` — event management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash9.webp))

- **UI Screenshot:** `events-management-dash10.webp` — event management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash10.webp))

##### Title Section

- Newsletter Section: Add a Newsletter Title, Newsletter Sub Text, and Newsletter Description to encourage visitors to subscribe and stay updated.
- The newsletter subscription area allows visitors to subscribe, with data saved to your Subscriber menu.

- **UI Screenshot:** `events-management-dash11.webp` — event management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash11.webp))

##### Contact Section

- To set up your website contact page, go to the Contact Section in System Setup. In this section, you can add a title, description, visit address, call details, support email, and set titles for location, contact, and email along with their icons. These fields organize your contact information and make it easy for customers to reach you.
- In the Business Hours Section, you can add an hours title, set opening and closing hours for each day from Monday to Sunday, mark holidays with the on/off switch, and choose an icon for operating hours. This ensures customers know your exact working schedule.
- In the Find Us Section, you can add subway, public transport, and parking facility titles with details, choose icons for each, and embed a Google Map iframe. These options help customers easily locate and access your business.
- The contact page shows the title and description from your Contact Section setup, along with location title, visit address, contact title, call details, email title, support email, and chosen icons.
- Business hours display the hours title, days, opening and closing hours, holiday status, and opening hours icon from your Business Hours Section setup.
- The message form allows visitors to send messages by filling full name, email address, phone number, subject, and message fields. This data appears in your backend Contact menu.
- The Find Us section displays subway transport details, public transport details, parking facility details with their respective icons, and a Google Map iframe from your Find Us Section setup.

- **UI Screenshot:** `events-management-dash12.webp` — event management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash12.webp))

- **UI Screenshot:** `events-management-dash13.webp` — event management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash13.webp))

##### Custom Pages

- To manage your custom pages, navigate to the Custom Pages section, where you can create and configure additional pages for your website. When creating a new page, enter a title that will serve as the page heading, write a description that provides an overview of the page content, and add the main content that will be displayed to visitors.
- Use the Page Footer Display toggle switch to control whether your custom page appears in the website footer navigation – when enabled, the page link will be automatically added to your frontend footer menu for easy visitor access.
- The system automatically generates a unique Page Slug (URL) for each custom page based on your title, creating SEO-friendly web addresses that visitors can use to access your pages directly.
- In the Custom Pages list view, you can see all your pages displayed in a table format showing the Title, automatically generated Page Slug, and Footer Display status. Use the Create button to add new custom pages to expand your website content.
- Each custom page includes Edit and Delete action options, allowing you to modify content or remove pages as needed. Note that default system pages, such as Privacy Policy, About Us, and Terms and Conditions, cannot be deleted to ensure your website maintains essential legal and informational pages.

- **UI Screenshot:** `events-management-dash14.webp` — event management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash14.webp))

- **UI Screenshot:** `events-management-dash15.webp` — event management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash15.webp))

##### Footer Section

- To set up your website footer, go to the Footer Section in System Setup. In the Information Section, you can add your Location, Phone Number, Email, and select icons for each. In the Social Link Section, you can enter multiple Social Media Links and choose icons to display them in your footer.
- The footer displays your footer logo, description, and text from Brand Settings. Social links come from your Footer Section Social Link setup.
- The flicker stream section shows category posters, useful links include Home, Events, Blog, FAQ, and Contact Us. Contact information comes from your Footer Section Information setup, including location, phone number, email, and their respective icons.

- **UI Screenshot:** `events-management-dash16.webp` — event management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash16.webp))

##### Testimonial

- The Testimonial Section allows you to manage and display customer feedback on your website. From System Setup → Testimonial, you can set the Testimonial Title and Description that appear on the frontend.
- You can add multiple testimonials using the Add Testimonial button by entering the Customer Name, Designation, Profile Image, Rating, and Comment. Saved testimonials are automatically displayed on the website, and you can edit or delete them anytime to keep your testimonials updated.

- **UI Screenshot:** `events-management-dash17.webp` — event management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash17.webp))

- **UI Screenshot:** `events-management-dash18.webp` — event management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash18.webp))

##### FAQs

- The FAQs Section allows you to manage frequently asked questions displayed on your website. From System Setup → FAQ, you can set the FAQ Title and FAQ Description, along with a Contact Title and Contact Description for users who need additional support.
- You can add multiple FAQ items by entering a Question and its Answer using the Add FAQ button. Once saved, all FAQs are automatically displayed on the website’s FAQ page in an expandable format, helping users quickly find answers to common questions.

- **UI Screenshot:** `events-management-dash19.webp` — event management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash19.webp))

- **UI Screenshot:** `events-management-dash20.webp` — event management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash20.webp))

- To create a new category, click the “Create” button at the top of the categories page. Enter the category name, upload a poster image to represent the category, and select a color theme for the category.
- After filling in all required information, click “Submit” to create the category. The list page shows all categories in a table with columns for Name, Poster, and Color.
- Actions like Edit to modify existing categories or Delete to remove categories that are no longer needed.
- Categories are used throughout the system to organize your events and help customers find relevant events more easily.
- The category section displays the category title from your Event Section setup, with a “View All Categories” button that redirects to the events page for filtering. The category list comes from your Categories setup.

- **UI Screenshot:** `events-management-dash21.webp` — event management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash21.webp))

- **UI Screenshot:** `events-management-dash22.webp` — event management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash22.webp))

##### Ticket Types

- To create a new ticket type, click the “Create” button at the top of the Ticket Types page. Enter the name, Description, and select a color theme for the Ticket Type manage the toggle button active or inactive.
- After filling in all required information, click “Submit” to create the ticket type. The list page shows all ticket types in a table with columns for Name, Description, and Color and Status in the status column that have toggle buttons active and inactive.
- Actions like Edit to modify existing ticket types or Delete to remove ticket types that are no longer needed.

- **UI Screenshot:** `events-management-dash23.webp` — event management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash23.webp))

#### Events Management

- To create a new event, click the “Create” button at the top of the events page. Event Details section in Enter the event title and sub title to describe your event, specify the venue where the event will take place, and select a category from the dropdown menu that contains categories you created in the setup section.
- upload a poster image to promote the event visually. Write an event description that provides detailed information about what attendees can expect.
- In the Timing & Ticket Details section, click the “Add Timing” button to add multiple dates and time slots for your event. For each timing, select the date, start time, and end time. You can add multiple timing options to give customers flexibility in choosing when to attend.
- In the Ticket Types & Pricing section, click the “Add Ticket Type” button to add multiple types of tickets and pricing for your event. For each Ticket Types & Pricing, Select the Ticket Type from the dropdown it fetches from the system setup in the Ticket Types module, Enter the Capacity and Price.
- The list page displays all events in a table with columns for Poster, Title, Sub Title, Venue Category and status. You can use the search and filter input to manage your events list.
- Available actions include Copy to get the booking link for a specific event, View to see event details, Edit to modify event information, and Delete to remove events.

- **UI Screenshot:** `events-management-dash24.webp` — event management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash24.webp))

- **UI Screenshot:** `events-management-dash25.webp` — event management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash25.webp))

##### Events Page Features

- The Events Page displays all available events in an organized and easy-to-browse layout. The page header shows the event title and description configured in the Event Section, giving users a clear introduction to the events listing. Events are presented in a grid or list view, with pagination support, and each event includes a “View Details” button that directs users to the individual event detail page.
- The Filter Events panel helps users quickly find relevant events. It includes a search bar, event category filters, and date-based options such as Any Date, Today, Tomorrow, This Week, This Weekend, This Month, or a custom date range. Users can apply filters or reset them at any time to update the event list instantly.
- The Sort By dropdown allows events to be ordered by Date (Earliest or Latest) or Price (Low to High or High to Low). Additionally, users can filter events by Ticket Types (such as VIP, General, Early Bird, etc.), allowing them to see events with available tickets for the selected type. This makes event discovery faster and more personalized.

- **UI Screenshot:** `events-management-dash26.webp` — event management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash26.webp))

##### Event Details Page Features

- The Event Details page displays all essential information about an event, including the event banner, category, name, venue, and available ticket types such as General or Premium. Ticket prices update automatically based on the selected ticket type, ensuring clear and transparent pricing.
- Users can select an available date and time slot from the Select Date & Time section and then click Buy Ticket to proceed to checkout. The final price is shown before purchase for confirmation. A Similar Events section may also appear, allowing users to explore related events easily.

- **UI Screenshot:** `events-management-dash27.webp` — event management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash27.webp))

##### Event Booking Management

- To create a new booking, click the “Create” button at the top of the event booking page. Enter the Name, Email, Mobile No, Number of Persons who will attend, Select an event from the dropdown it fetches from Events Module, select the event Ticket Type from the dropdown and after selecting ticket type auto get that Ticket price and show it in Price and calculator with number of persons multiply by price and show the Total Price booking user can not edit price and total price is auto manage.
- Click the “Choose Ticket” button to proceed with the booking details. If no dates and slots are available for the selected event, you will see a message stating “No Dates Available For This Event!” If dates are available, you will see date tabs to choose your preferred date and available slots under that particular date.
- After selecting the Available Dates and Available Slots, click on the book event to create the booking.
- The list page shows all bookings in a table with columns for Booking Number, Name, Email, Event, Ticket Type, Persons, Total Price, Date and Status. You can use the search and filter input to manage bookings. Available actions are Edit to modify booking details and Delete to cancel bookings.
- When you click on the Payment button open the form in this fill Booking Number, event, Customer Name, Amount this fields auto fill select the date, select the Bank Account from dropdown is fetch from the Accounting in Bank Accounts module and enter the Description.

- **UI Screenshot:** `events-management-dash28.webp` — event management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash28.webp))

##### Event Checkout Page Features

- The payment details page shows titles and descriptions from your Event Section payment fields. Visitors enter their full name, email address, phone number, number of persons, and select payment options between online payment.
- For online payments, available payment gateways like Stripe, PayPal are displayed based on your backend setup.
- The order summary shows event name, date, time, price, person count, and total price. Clicking “Complete Purchase” processes while online payments go through the selected gateway before redirecting to tickets.

- **UI Screenshot:** `events-management-dash29.webp` — event management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash29.webp))

##### Event Payments

- The Event payments section automatically generates payment records when event bookings are created. This section provides a comprehensive view of all booking orders without the ability to create new orders manually.
- The list page displays all payments in a table with columns for Booking Number, Event, Customer Name, Payment Date, Amount, Payment Status, and Payment Type. You can use the search and input to filter and manage the payments list.
- Available actions include View to see complete order details and Delete to remove order records. This section helps you track all booking transactions and monitor payment status for better financial management.

- **UI Screenshot:** `events-management-dash30.webp` — event management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash30.webp))

##### Event Ticket Page Features

- The ticket page displays the title and description from your Event Section ticket fields. The ticket view shows event name, date, time, venue, category, ticket ID, attendee name, email, phone, booking date, total persons, amount, and entry barcode. A “Download Ticket” button allows PDF download.

- **UI Screenshot:** `events-management-dash31.webp` — event management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash31.webp))

#### Subscriber

- The Subscriber section displays email addresses of visitors who subscribed to your newsletter through the frontend website. This section is view-only and does not allow manual addition of subscribers, as they are automatically added when visitors subscribe through the website.
- The list page shows all subscribers in a table with columns for Number, Email, and Subscribed Date. You can use the Export, Reset, Reload buttons, and search input to manage your subscriber list.
- The only available action is Delete to remove subscribers who have unsubscribed or email addresses that are no longer valid. This helps you maintain an accurate mailing list for your newsletter campaigns.

- **UI Screenshot:** `events-management-dash32.webp` — event management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash32.webp))

#### Contact Management

- The Contact section displays messages received from visitors who filled out the contact form on your frontend website. This section is view-only and does not allow creating new contact entries, as they come automatically from the frontend contact form.
- The list page shows all contact messages in a table with columns for Full Name, Email, Phone Number, Message Received Date, Subject, and Message.
- You can use the Export, Reset, Reload buttons, and search input to filter and find specific contact messages.
- The only available action is Delete to remove contact messages after you have responded to them or if they are no longer needed. This helps you manage customer inquiries and maintain organized communication records.

- **UI Screenshot:** `events-management-dash33.webp` — event management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash33.webp))

#### Blog Management

- To create a new blog post, click the “Create” button at the top of the blog page. Enter the blog title and select a category from the dropdown menu that contains categories you created in the setup section.
- Write a brief description that summarizes the blog post content and upload a blog image to make the post visually appealing. Create the main blog content with detailed information and add helpful tips related to the blog topic.
- The list page displays all blog posts in a table with columns for Blog Image, Title, Category, Created Date, Description, and Content. You can use the Export, Reset, Reload buttons, and search input to manage your blog posts.
- Available actions include Edit to modify blog post content and Delete to remove blog posts that are outdated or no longer relevant. Regular blog updates help engage your audience and improve your website’s search engine visibility.

- **UI Screenshot:** `events-management-dash34.webp` — event management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash34.webp))

#### Blog Page Features:

- The blog page shows the blog title and description from your Blog Section setup, with blog posts from your Blog menu. Features include blog search, category-wise blog counts, recent posts, and popular category tags. “Read More” buttons redirect to detailed article pages.

- **UI Screenshot:** `events-management-dash35.webp` — event management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash35.webp))

#### Article Page Features:

- Individual article pages display the article title and description from your Blog Section setup. Article content includes blog image, created date, author name, description, category, content, and tips. Additional features show category-wise blog counts and recent posts.

- **UI Screenshot:** `events-management-dash36.webp` — event management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash36.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (36 screenshots)

> [!TIP]
> **Visual UX Review:** Documented across 43 product screenshots and 36 guide images (updated in v8.5 with responsive and RTL refinements), the platform features vibrant gradient KPI cards, three interactive analytics charts (pie, bar, donut), and an engaging consumer ticketing storefront. Backend forms rely heavily on clean repeater blocks for multi-slot timings, ticket tiers, FAQs, and testimonials, while public pages support date-preset filtering and clean barcoded ticket layouts.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Event Management Dashboard | `events-management-dash1.webp` | event management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash1.webp) |
| 2 | Brand Settings | `events-management-dash2.webp` | event management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash2.webp) |
| 3 | Banner Section | `events-management-dash3.webp` | event management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash3.webp) |
| 4 | Banner Section | `events-management-dash4.webp` | event management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash4.webp) |
| 5 | Feature Section | `events-management-dash5.webp` | event management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash5.webp) |
| 6 | Feature Section | `events-management-dash6.webp` | event management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash6.webp) |
| 7 | Event Section | `events-management-dash7.webp` | event management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash7.webp) |
| 8 | Event Section | `events-management-dash8.webp` | event management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash8.webp) |
| 9 | Blog Section | `events-management-dash9.webp` | event management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash9.webp) |
| 10 | Blog Section | `events-management-dash10.webp` | event management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash10.webp) |
| 11 | Title Section | `events-management-dash11.webp` | event management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash11.webp) |
| 12 | Contact Section | `events-management-dash12.webp` | event management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash12.webp) |
| 13 | Contact Section | `events-management-dash13.webp` | event management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash13.webp) |
| 14 | Custom Pages | `events-management-dash14.webp` | event management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash14.webp) |
| 15 | Custom Pages | `events-management-dash15.webp` | event management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash15.webp) |
| 16 | Footer Section | `events-management-dash16.webp` | event management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash16.webp) |
| 17 | Testimonial | `events-management-dash17.webp` | event management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash17.webp) |
| 18 | Testimonial | `events-management-dash18.webp` | event management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash18.webp) |
| 19 | FAQs | `events-management-dash19.webp` | event management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash19.webp) |
| 20 | FAQs | `events-management-dash20.webp` | event management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash20.webp) |
| 21 | FAQs | `events-management-dash21.webp` | event management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash21.webp) |
| 22 | FAQs | `events-management-dash22.webp` | event management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash22.webp) |
| 23 | Ticket Types | `events-management-dash23.webp` | event management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash23.webp) |
| 24 | Events Management | `events-management-dash24.webp` | event management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash24.webp) |
| 25 | Events Management | `events-management-dash25.webp` | event management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash25.webp) |
| 26 | Events Page Features | `events-management-dash26.webp` | event management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash26.webp) |
| 27 | Event Details Page Features | `events-management-dash27.webp` | event management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash27.webp) |
| 28 | Event Booking Management | `events-management-dash28.webp` | event management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash28.webp) |
| 29 | Event Checkout Page Features | `events-management-dash29.webp` | event management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash29.webp) |
| 30 | Event Payments | `events-management-dash30.webp` | event management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash30.webp) |
| 31 | Event Ticket Page Features | `events-management-dash31.webp` | event management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash31.webp) |
| 32 | Subscriber | `events-management-dash32.webp` | event management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash32.webp) |
| 33 | Contact Management | `events-management-dash33.webp` | event management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash33.webp) |
| 34 | Blog Management | `events-management-dash34.webp` | event management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash34.webp) |
| 35 | Blog Page Features: | `events-management-dash35.webp` | event management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash35.webp) |
| 36 | Article Page Features: | `events-management-dash36.webp` | event management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/events-management-dash/events-management-dash36.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 24 June 2024 | **Last Update:** 22 October 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.5** (October 22nd 2026) [Updated]: Improved responsive UI & RTL in Events Managemen Add-on : Events Managemen Updated
- **v8.2** (September 9th 2026) [Updated]: UI Improvements in Events Management Add-on : Events Management Updated
- **v4.4** (July 19th 2024) [Added]: Add-on : Events Management Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Mobile Barcode Gate Scanner with Real-Time Check-In & Duplicate Prevention

Build a camera-based gate check-in mode that scans generated ticket barcodes to mark attendees Checked-In, blocks duplicate/fraudulent re-entry, and streams live venue occupancy counts to the dashboard.

### 6.2 [Architecture & API] Per-Ticket Capacity Quotas, Cart Lock Timers & Early-Bird Promo Codes

Enforce strict seat/ticket inventory caps per time slot and ticket tier using short-lived checkout seat holds (preventing overselling during peak launches) alongside promo/early-bird discount coupons.

### 6.3 [Security & Compliance] Cryptographically Signed QR Tickets & Automated Refund/Cancellation Ledger

Sign barcode payloads with HMAC tokens to prevent ticket forgery, and replace hard Delete on Event Payments with structured partial/full refund workflows synced to Stripe/PayPal.

### 6.4 [Master HRMS Integration] Internal Corporate Events Registration & Event-Crew Shift Rostering

Allow HR teams to publish internal town halls, offsites, and workshops with SSO employee registration while syncing ushers, AV technicians, and booth staff hours directly into Master HRMS timesheets.
