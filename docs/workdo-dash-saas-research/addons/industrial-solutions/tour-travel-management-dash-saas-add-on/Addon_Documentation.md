# Tour & Travel Management — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/tour-travel-management-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Tour & Travel Management – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage tours, bookings, and traveler records in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/tour-travel-management-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=TourTravelManagement |
| **Documented Sections** | 32 |
| **Documentation Word Count** | 3561 words |
| **Embedded Workflow Screenshots** | 47 images |
| **Cross-Module References** | Inventory, System Setup |
| **Detected UI Actions** | Create, Edit, Delete, Save Changes, Publish, Search, Convert, View |

---

## 2. End-to-End Functional Flow Explanation

Travel agencies start in Settings by defining operational System Setup tables (Tour Seasons, icon-based Transport Types, Meal Types/Categories, Tips Categories) and crafting their public agency portal via the 12-section Theme Setup CMS. Operations managers then publish multi-date Tours linking Tour Guides, seasonal schedules, seat availability, galleries, meals, transport, gear assignments, emergency contacts, and travel insurance options. Prospective travelers browse the website or contact consultants, generating Tourist Inquiries that auto-compute Adult and Child pricing against selected tour schedules and budgets. Agents convert qualified inquiries into confirmed Tour Bookings, collect and upload payment receipts, issue travel documents and tips, and track assigned tour gear through Assigned, Returned, Missing, or Under Maintenance states.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Setup Tour Seasons, Transport, Meals & 12-Panel Website CMS"] --> B["Publish Multi-Date Tours, Guides, Insurance & Galleries"]
  B --> C["Capture Website or Manual Tourist Inquiry"]
  C --> D["Auto-Calculate Adult & Child Tour Cost Summary"]
  D --> E["Convert Inquiry to Confirmed Tour Booking"]
  E --> F["Process Payments, Receipts & Assign Trip Gear/Meals/Transport"]
  F --> G["Track Guide Execution, Equipment Return & Dashboard Revenue"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Tourist Inquiry Auto-Costing | Consultant or traveler selects a Tour Name, available schedule date, number of Adults, and number of Children on Tourist Inquiry | Fetches Per Adult and Per Child seasonal tour rates and multiplies headcounts against selected schedule pricing | Automatically displays itemized Total Adult Cost, Total Child Cost, and Total Amount in the Cost Summary panel prior to submission |
| Inquiry-to-Booking Conversion | Sales agent converts a qualified Tourist Inquiry into an active booking | Copies customer, tour, headcount, start/end dates, and duration days into the Bookings ledger and decrements available tour seat capacity | Creates a confirmed booking entry showing Paid/Unpaid status and increments Total Bookings on the Tour Dashboard |
| Theme & Slider CMS Update | Marketing admin edits Indicators, Tours Slider, Tour Dates Slider, or Booking Notes repeaters and clicks Save Changes | Persists structured repeater JSON, icons, and media library images into tenant storefront configuration | Dynamically updates homepage indicators, tour carousels, date sliders, and checkout booking instructions across the public travel site |
| Tour Equipment & Insurance Lifecycle Tracking | Operations staff assigns gear to a tour or logs a Travel Insurance policy with Valid From/Valid To dates | Links equipment custody state (Assigned, Returned, Missing, Under Maintenance) or binds policy number and provider validity to the tour | Updates operational readiness tables so guides verify active coverage and audit returned vs. missing gear post-trip |


### Documented Data Table Schemas
- **Columns:** Transportation Icon and Transportation Name
- **Columns:** Title, Slug, and Page Display in Footer status
- **Columns:** Image, Tour Name, From, To, Date Published, Duration, and Tour Guide
- **Columns:** Contact Type, Organization Name, Contact Number, Available Hours, Location, and Status
- **Columns:** Inquiry Number, Person Name, Tour Name, Inquiry Date, No of Days, Destination, Country, and Total Amount
- **Columns:** No, Tour Name fetched from tours, Status showing Paid or Unpaid payment status, Customer Name, No of people, Tour Start Date, Tour End Date, and Tour Days belonging to the person who created the original inquiry
- **Columns:** No, Name, Languages Spoken, Expertise, Availability Status, and Contact No
- **Columns:** Tour Name, Insurance Provider, Policy Number, Price, Valid From, and Valid To
- **Columns:** Tour Name, Equipment Name, Equipment Code, Quantity, Assigned Date, Return Date, Condition, and Status
- **Columns:** Tip Title, Category, Description, and Status
- **Columns:** Name, Email, Subject, Status, and options including New, In Progress, Replied, Closed, and Spam, and Newsletter, plus the complete Message content
- **Columns:** Tour Name from available tours, Reviewer Name, Reviewer Email, Rating, and Posted on date


### Documented Lifecycle & Status Transitions
- Status from Assigned, Returned, Missing, or Under Maintenance, and adding relevant Notes

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

Tour and Travel Management is a comprehensive software solution designed to manage all aspects of tour and travel operations. This Add-On helps travel agencies and tour operators streamline their business processes, including tour creation, booking management, customer inquiries, payment processing, and website content management. The software offers both administrative tools for managing tours, bookings, and customer data, as well as website integration features that enable customers to view tours, submit inquiries, and complete bookings online.

### How to Install the Add-On?

To Set Up the Tour and Travel Management Add-On, you can follow this link: Setup Add-On.

### How to Use The Tour and Travel Management Add-On?


#### Tour and Travel Management Dashboard

- Once you purchase and install the Add-On, the first step is to go to the sidebar and search for the Tour and Travel Management Add-On to access its features.
- The Booking Access section at the top allows you to easily share your tours with customers. You can copy the Booking Link using the Copy Link button or let customers scan the QR Code to view tour details and submit inquiries, making the booking process quick and convenient.
- The dashboard includes summary cards that provide a quick overview of your business performance. These cards display Total Revenue, Active Tours, Total Bookings, and Total Customers, helping you monitor key activities at a glance.
- The Inquiries Trend section shows a visual chart of inquiry activity over time. This helps you understand customer interest patterns and identify peak inquiry periods for better decision-making.
- The Tour Calendar displays a monthly view where customer inquiries appear on their selected dates. You can switch between Month, Week, and Day views to better manage inquiry schedules and plan upcoming tours efficiently.
- The Recent Inquiries table lists the latest inquiries with Customer Name, Tour Name, Date, and Status, allowing you to quickly review and respond to new inquiries.

- **UI Screenshot:** `tour-travel-management-dash1.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash1.webp))

#### Settings – System Setup


##### Tour Season

- To add a new tour season, click the “Create” button. Enter the Season Name in the provided field.
- The list page displays all seasons in a table with the Season Name column. You can perform actions like Edit to modify season details or Delete to remove seasons that are no longer needed.
- These tour seasons will be available for selection when creating tour dates in the Tour section.

- **UI Screenshot:** `tour-travel-management-dash2.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash2.webp))

##### Transport Type

- To create a new transport type, click the “Create” button. Choose an appropriate icon from the various transport type icons available, then enter the Transport Type name.
- The list page shows all transport types with columns for Transportation Icon and Transportation Name. You can easily identify transport options through their visual icons and perform actions like Edit to update details or Delete to remove transport types.
- Once saved, these transport types will be available for selection in the Tour section when setting up tour transportation options.

- **UI Screenshot:** `tour-travel-management-dash3.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash3.webp))

##### Meal Type

- To add a new meal type, click the “Create” button. You need to enter the Meal Type Name.
- The list page displays all meal types in a table showing the Meal Type Name column. You can search existing meal types and use actions like Edit to modify meal type details or Delete to remove them.
- These meal types will be available when setting up travel meals for specific tours, helping you categorize different meal options for travelers.

- **UI Screenshot:** `tour-travel-management-dash4.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash4.webp))

##### Meal Category

- To create a meal category, click the “Create” button. Fill in the Meal Category Name field.
- The list page shows all categories with the Meal Category Name column displayed. You can perform actions like Edit to update category information or Delete to remove unnecessary categories.
- Meal categories work together with meal types to provide detailed meal organization when planning travel meals for tours.

- **UI Screenshot:** `tour-travel-management-dash5.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash5.webp))

##### Tips Category

- To add a tips category, click the “Create” button. Enter the Tips Category Name in the form.
- The list page displays all tip categories in a table with the Tips Category Name column. Available actions include Edit for updating category details and Delete for removing categories.
- These tip categories will be used in the Travel Tips section to organize travel advice and recommendations by specific categories for better content management.

- **UI Screenshot:** `tour-travel-management-dash6.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash6.webp))

#### Setting – Theme Setup


##### Brand Setting

- In the Brand Setting section, you will find fields for Logo (header & footer), Favicon (website), Footer Description, Title Text, and Footer Text (for the last footer text copyright sentence). Enter all the relevant details for your brand.
- Once saved, your Logo will appear in both the header and footer sections across your booking website, while the Favicon will display in browser tabs. The Title Text, Footer Text, and Footer Description will automatically appear in their respective sections on your frontend booking page, creating a professional and branded experience for your customers.
- Below you can manage the Dashboard Welcome Card Settings section allows you to customize the welcome card displayed on the dashboard. In this section, you can enter the Card Title, Card Description, Button Text, and Button Icon to control how the welcome message appears to users. After filling in all the required details, click the Save Changes button to store the settings.
- Once saved, these details will automatically appear on the Dashboard page, ensuring the welcome card reflects the updated content and provides users with clear guidance and quick access to the frontend website or key actions.

- **UI Screenshot:** `tour-travel-management-dash7.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash7.webp))

##### Banner Setting

- In the Banner Setting section, you will find fields for Title, Short Description, and Banner Image. And at last, enter the details.
- Once saved, the entered Title, Short Description, and Banner Image will automatically appear in the banner section on your website’s homepage, giving visitors an attractive first impression and a clear understanding of your tour services.

- **UI Screenshot:** `tour-travel-management-dash8.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash8.webp))

- **UI Screenshot:** `tour-travel-management-dash9.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash9.webp))

##### Indicators

- To set up indicators for your homepage, enter the Tagline Label, Heading Title, and Sub Title in the main section. Then use the repeater feature to add multiple indicators by choosing appropriate icons from various indicator icons available and entering the Title and subtitle for each indicator.
- Once configured, all indicators will be displayed in the indicators section on your website’s homepage, showcasing key features or statistics about your tour services in a visually appealing format.

- **UI Screenshot:** `tour-travel-management-dash10.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash10.webp))

##### Features

- Start by entering the Tagline Label, Heading Title, and Heading Short Description for the features section. Then use the repeater to add multiple features by selecting icons from various feature icons available and entering the Title and Short Description for each feature.
- After saving, all configured features will be displayed in the features section on your website’s homepage, highlighting the key benefits and services you offer to potential customers.

- **UI Screenshot:** `tour-travel-management-dash11.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash11.webp))

- **UI Screenshot:** `tour-travel-management-dash12.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash12.webp))

##### Testimonials

- Enter the Tagline Label, Heading Title, and Heading Short Description for the testimonials section. Use the repeater feature to add multiple testimonials by entering the Client Name, Quote, Rating, and Profile Image for each testimonial.
- Once saved, all testimonials will be displayed in the testimonials section on your website’s homepage, building trust and credibility with potential customers through authentic client feedback.

- **UI Screenshot:** `tour-travel-management-dash13.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash13.webp))

- **UI Screenshot:** `tour-travel-management-dash14.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash14.webp))

##### Social Links

- Use this section to manage the social media links displayed in the website footer. Enter the Social Link URL and select the corresponding Social Icon for each platform. Click Add Social Link to add multiple social media links using the repeater option.
- Once saved, the configured social media icons will appear in the footer, allowing visitors to easily connect with your business across different social platforms.

- **UI Screenshot:** `tour-travel-management-dash15.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash15.webp))

##### FAQs

- Enter the FAQ Title, FAQ Description for the FAQs section. Use the Add FAQ button repeater feature to add multiple FAQs by choosing the Icon, Question and Answer.
- Once saved, the configured FAQs will be displayed on your website’s FAQ page, helping customers find answers to common questions about your tour services.

- **UI Screenshot:** `tour-travel-management-dash16.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash16.webp))

- **UI Screenshot:** `tour-travel-management-dash17.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash17.webp))

##### Contact Info

- In the Contact Information section, you will find comprehensive fields for your business contact details. Enter the Phone Title, Phone Sub Title, Phone Number, and Phone Icon, Email Title, Email Sub Title, Email Address, and Email Icon. Location Title, Location Sub Title, Location, Location Icon. Also, add your Google Map Iframe.
- Once saved, all this contact information will be displayed on your website’s contact us page, providing visitors with multiple ways to reach your business with proper visual icons and detailed descriptions.

- **UI Screenshot:** `tour-travel-management-dash18.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash18.webp))

- **UI Screenshot:** `tour-travel-management-dash19.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash19.webp))

##### Quick Links

- Start by entering the Quick Link Heading for the section title. Then use the repeater feature to add multiple quick links by entering the Title and Title Link for each link you want to include.
- After saving, all configured quick links will be displayed in your website’s footer, providing visitors with easy access to important pages and resources on your website.

- **UI Screenshot:** `tour-travel-management-dash20.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash20.webp))

##### Custom Pages

- To create a custom page, click the “Create” button and enter the page title, slug (auto-generated from the title but editable), description, and content. Use the “Page Display in Footer” toggle to control whether the page link appears in the website footer.
- The list page shows all custom pages with columns for Title, Slug, and Page Display in Footer status. You can perform actions like Edit to modify page content or Delete to remove pages.
- Custom pages allow you to add additional content to your website; links to these pages will automatically appear in your website’s footer navigation.

- **UI Screenshot:** `tour-travel-management-dash21.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash21.webp))

- **UI Screenshot:** `tour-travel-management-dash22.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash22.webp))

##### About Us

- In the Our Story section, upload an Image and enter a Description that tells your company’s story and background.
- In the Achievements section, enter the Tagline Label, Heading Title, and Heading Short Description to showcase your company’s accomplishments and milestones.
- Once configured, all this information will be displayed on your website’s about us page, helping visitors understand your company’s background, mission, and achievements in the travel industry.

- **UI Screenshot:** `tour-travel-management-dash23.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash23.webp))

- **UI Screenshot:** `tour-travel-management-dash24.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash24.webp))

##### Additional Setting

- This section allows you to configure content displayed across multiple pages of your website.
- In the Tours slider configuration for the homepage section, enter the Tagline Label, Heading Title, and Short Description that will appear above the tours display on your homepage.
- In the Tour dates slider configuration for the tour details page section, enter the Heading Title and Short Description that will be shown above the available tour dates on individual tour detail pages.
- In the Booking notes configuration for the tour booking page section, enter the Title and Short Description that will appear on the tour booking page to provide important booking information to customers.
- In the Opening & closing time configuration section, set your business hours by selecting the Start Day, End Day, Open Time, and Close Time to inform customers about your availability.

- **UI Screenshot:** `tour-travel-management-dash25.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash25.webp))

#### Tour Management

- To create a new tour, click the “Create” button at the top of the Tour management page. In the Tour Details section, enter the Tour Name, From location, To Location, Tour Days, Publish Date, select the Transport Type from available options, select the Tour Guide from available options, and set Adult Price and Child Price.
- In the Tour Description section, provide a detailed Description of the tour experience and highlights.
- In the Tour Dates & Availability section, use the repeater to add multiple tour schedules by entering Tour Start Date, Tour End Date, selecting Season Name from available options, setting Booking Start Date, Booking End Date, Total Seat capacity, Number of Days, Number of Nights, and Available Seat for each tour date.
- In the Tour Gallery section, use the repeater to upload multiple Tour Images that showcase the destinations and experiences.
- In the Tour Highlights section, use the repeater to add multiple highlights by choosing appropriate icons and entering compelling titles.
- In the What’s Included in the Tour section, use the repeater to list multiple inclusions by entering titles of services, meals, accommodations, or activities included in the tour package.
- The list page shows all tours with columns for Image, Tour Name, From, To, Date Published, Duration, and Tour Guide. Available buttons include Search and Filters for managing your tour inventory.
- In the Action column, a Delete button is displayed, allowing you to permanently remove the data.
- All tours you create will be displayed on your website’s Home page tours slider section & Tours page for customers to browse, and also shown in the home page slider tour section.
- In the Action column, the available button, you can use the “Convert to Tour Booking” button that displays all tour inquiries related to a specific tour and allows you to convert them into confirmed bookings. More “Tour Itinerary” after clicking opens a form where you can add detailed day-wise information with fields for Title, Date, Time, and Description that will be displayed on the tour details page.
- In the Action column, clicking the View action opens a detailed tour page with five tabs.
- Travel Documents: This tab manages required travel documents for the tour. Click the “Create” button to create new document requirements. Fill in the Document Type (such as passport, visa, etc.), Requirements (specific criteria needed), and Description (detailed information about the document). The list shows all documents with Document Type, Requirements, and Description columns. You can edit existing document details or delete documents that are no longer needed.
- Transport Bookings: This tab handles all transportation arrangements for the tour. Click “Create” to create new transport bookings. Select the Transport Type from the options you’ve set up in System Setup, enter Departure Location and Arrival Location, then specify Departure Date/Time and Arrival Date/Time. The list displays all bookings showing Transport Type, Departure Location, Arrival Location, Departure Time, and Arrival Time. You can edit booking details or delete Transport bookings.
- Travel Meals: This tab handles all travel meals for the tour. Click “Create” to create a new travel meal. Select the date, select the Meal Type fromthe dropdown, and fetch from the system setup in the Meal Types module. Select the Meal Category from the dropdown, which is fetched from the system setup in the Meal Categories module. And you can add multiple Meal Items using the Add Meal Item button. Click on that add enter the Meal Item. The list displays all travel meals showing Date, Meal Type, Meal Category, and Meal Items. You can edit booking details or delete Travel Meals.
- Emergency Contacts: This tab maintains important emergency contact information for the tour. Click “Create” to create emergency contacts. Enter Contact Type (hospital, police, etc.), Organization Name, Contact Number, Available Hours, Location, and Status (active/inactive). When a contact’s status is set to “active”, it will be displayed on the tour details page of the website. The list shows all contacts with columns for Contact Type, Organization Name, Contact Number, Available Hours, Location, and Status. You can view, edit contact information, or delete contacts when needed.
- The Travel Documents, Transport Bookings, Travel Meals, and Emergency Contacts you add in these tabs will appear on each tour’s individual details page on your website, providing comprehensive information to help customers make informed booking decisions.

- **UI Screenshot:** `tour-travel-management-dash26.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash26.webp))

- **UI Screenshot:** `tour-travel-management-dash27.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash27.webp))

- **UI Screenshot:** `tour-travel-management-dash28.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash28.webp))

- **UI Screenshot:** `tour-travel-management-dash29.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash29.webp))

- **UI Screenshot:** `tour-travel-management-dash30.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash30.webp))

- **UI Screenshot:** `tour-travel-management-dash31.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash31.webp))

- **UI Screenshot:** `tour-travel-management-dash32.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash32.webp))

- **UI Screenshot:** `tour-travel-management-dash33.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash33.webp))

- **UI Screenshot:** `tour-travel-management-dash34.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash34.webp))

- **UI Screenshot:** `tour-travel-management-dash35.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash35.webp))

#### Tourist Inquiry Management

- To create a new tourist inquiry, click the “Create” button at the top of the Tourist Inquiry page. Select the Tour Name from the dropdown available tours, then choose from the Available Tour Dates that are generated based on the selected tour. Enter the Person Name, Email ID, Mobile No, and Address of the inquirer.
- Fill in the Tour Inquiry Date, desired Tour Start Date, and Tour End Date, specify No of persons, No of adults, No of children, and set the Budget Minimum and Budget Maximum ranges. Enter the Tour Destination, Country, No of Days, and No of Nights for the inquiry.
- The Cost Summary section automatically displays Per Adult and Per Child costs generated from the selected tour, along with calculated Total Adult Cost, Total Child Cost, and Total Amount based on the entered number of persons, adults, and children.
- On the list page, you’ll get to see all inquiries with columns for Inquiry Number, Person Name, Tour Name, Inquiry Date, No of Days, Destination, Country, and Total Amount. You can use the search and Filters button to manage the Tourist inquiries list page.
- Actions include View to see complete Tourist Inquiry Details, Edit to modify inquiry information, and Delete to remove inquiries.
- Tour inquiries are also created directly from the website’s tour booking page by visitors.

- **UI Screenshot:** `tour-travel-management-dash36.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash36.webp))

- **UI Screenshot:** `tour-travel-management-dash37.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash37.webp))

#### Tour Bookings Management

- The Tour Bookings list page displays all confirmed bookings with columns for No, Tour Name fetched from tours, Status showing Paid or Unpaid payment status, Customer Name, No of people, Tour Start Date, Tour End Date, and Tour Days belonging to the person who created the original inquiry.
- Available buttons include Search and Filters for managing the bookings list page. Available Actions include Delete to remove bookings and Click “view” to open the Tour Booking Details page.
- Tour Information: displays complete tour details, including Tour Name, Tour Days, Date of Publish, Transport Type, From, To, Adult Price, Child Price, Tour Description, and Tour Images.
- The Person Details section allows you to add multiple person details related to the specific tour using fields for Person Name, Email ID, and Mobile No, with Add, Edit, and Delete actions available.
- The More Tour Itinerary shows day-wise tour information with Title, Date, Time, and Description fields.
- Tour Inquiry List displays related inquiries with Person Name, Destination, No of Persons, Adult Amount, Child Amount, Total Amount, and Status. The Add Payment action appears when the payment status is Unpaid, opening a form with Date, Amount, Description, and Payment Receipt fields.
- Payment Details shows all payment records with Person Name, Destination, Payment Date, Amount, Reference, Description, Order ID, and Receipt download and preview options, with Delete action available.

- **UI Screenshot:** `tour-travel-management-dash38.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash38.webp))

- **UI Screenshot:** `tour-travel-management-dash39.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash39.webp))

#### Tour Guides Management

- To add a new tour guide, click the “Create” button at the top of the Tour Guides page. You need to enter the guide’s Name, Languages Spoken, Expertise, Status, and Mobile No for contact purposes.
- The list page displays all guides with columns for No, Name, Languages Spoken, Expertise, Availability Status, and Contact No. Use the search and Filters buttons to manage the tour guide database. With the help of the action column, you can use the edit to modify guide information or delete it whenever you need.

- **UI Screenshot:** `tour-travel-management-dash40.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash40.webp))

#### Travel Insurance Management

- To add travel insurance, click the “Create” button at the top of the Travel Insurance page. Select the Tour Name from available tours, enter the Insurance Provider, Policy Number, Price, Valid From, Valid To, and provide detailed Coverage Details.
- The list page displays all insurance policies with columns for Tour Name, Insurance Provider, Policy Number, Price, Valid From, and Valid To. Use the search and Filters to manage this page list.
- In the Actions column, include View to insurance information, Edit to update insurance information, and Delete to remove policies. Travel insurance details will be displayed on the website’s tour details page, providing customers with complete coverage information.

- **UI Screenshot:** `tour-travel-management-dash41.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash41.webp))

#### Travel Equipment Management

- To add travel equipment, click the “Create” button given at the top of the Travel Equipment page.
- Fill the required details, such as selecting the Tour from available tours, Equipment Name, Equipment Code, Quantity, Assigned Date, and Return Date, selecting Condition from New, Good, Used, Damaged, or Lost options, choosing Status from Assigned, Returned, Missing, or Under Maintenance, and adding relevant Notes.
- The list page shows all equipment with columns for Tour Name, Equipment Name, Equipment Code, Quantity, Assigned Date, Return Date, Condition, and Status. You can use the search and Filters buttons to manage this list page data.
- Additionally, available Actions include View to see the equipment details, Edit to update equipment details, and Delete to remove equipment records. Travel equipment information will be displayed on the website’s tour details page when its status is set to “assigned”, helping customers understand what equipment is provided or required.

- **UI Screenshot:** `tour-travel-management-dash42.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash42.webp))

#### Travel Tips Management

- To create travel tips, click the “Create” button given at the top of the Travel Tips page. First, enter the Tip Title, select Category from available tip categories in System Setup, select multiple Tour Names from available tours, select Season from tour seasons in System Setup, set Status to Active or Inactive, and provide a comprehensive Tip Description.
- The list page displays all tips with columns for Tip Title, Category, Description, and Status. Available buttons include Search and Filters for managing travel advice content.
- Available actions include Edit to update tip information and Delete to remove tips. Travel tips will be displayed on the website’s tour details page only when their status is set to “active”, providing valuable advice and recommendations to travelers based on seasons and destinations.

- **UI Screenshot:** `tour-travel-management-dash43.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash43.webp))

#### Contacts Management

- The contacts list page shows all customer queries submitted through your website’s contact us page. The table displays columns for Name, Email, Subject, Status, and options including New, In Progress, Replied, Closed, and Spam, and Newsletter, plus the complete Message content.
- You can use the Search and Filters to manage the contact management page list data. Available Actions include Edit to update contact status and responses, and Delete to remove contact records.
- This section helps you efficiently manage and respond to visitor inquiries, maintaining good customer service and tracking communication status with potential customers.

- **UI Screenshot:** `tour-travel-management-dash44.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash44.webp))

- **UI Screenshot:** `tour-travel-management-dash45.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash45.webp))

#### Tour Reviews Management

- The tour reviews list page displays all customer reviews submitted through your website’s tour details pages. The table shows columns for Tour Name from available tours, Reviewer Name, Reviewer Email, Rating, and Posted on date.
- Available buttons include Search and Filters for managing customer feedback. With the help of the Actions, you can View to see the Tour Review and Delete to remove them.
- This section allows you to manage customer feedback effectively, helping maintain quality control over displayed reviews and building credibility through authentic customer experiences on your website.

- **UI Screenshot:** `tour-travel-management-dash46.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash46.webp))

- **UI Screenshot:** `tour-travel-management-dash47.webp` — tour and travel management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash47.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (47 screenshots)

> [!TIP]
> **Visual UX Review:** Backed by 9 product screenshots and an expansive 47-image documentation guide (refreshed in v8.5 with responsive and RTL styling), the interface spans a high-impact public travel portal and an exhaustive operations backend. Visual highlights include the Dashboard QR booking bar and Inquiries Trend chart, repeater-driven CMS builders, icon-enriched Transport Type catalogs, and auto-calculating Adult/Child inquiry cost summaries.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Tour and Travel Management Dashboard | `tour-travel-management-dash1.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash1.webp) |
| 2 | Tour Season | `tour-travel-management-dash2.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash2.webp) |
| 3 | Transport Type | `tour-travel-management-dash3.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash3.webp) |
| 4 | Meal Type | `tour-travel-management-dash4.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash4.webp) |
| 5 | Meal Category | `tour-travel-management-dash5.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash5.webp) |
| 6 | Tips Category | `tour-travel-management-dash6.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash6.webp) |
| 7 | Brand Setting | `tour-travel-management-dash7.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash7.webp) |
| 8 | Banner Setting | `tour-travel-management-dash8.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash8.webp) |
| 9 | Banner Setting | `tour-travel-management-dash9.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash9.webp) |
| 10 | Indicators | `tour-travel-management-dash10.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash10.webp) |
| 11 | Features | `tour-travel-management-dash11.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash11.webp) |
| 12 | Features | `tour-travel-management-dash12.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash12.webp) |
| 13 | Testimonials | `tour-travel-management-dash13.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash13.webp) |
| 14 | Testimonials | `tour-travel-management-dash14.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash14.webp) |
| 15 | Social Links | `tour-travel-management-dash15.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash15.webp) |
| 16 | FAQs | `tour-travel-management-dash16.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash16.webp) |
| 17 | FAQs | `tour-travel-management-dash17.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash17.webp) |
| 18 | Contact Info | `tour-travel-management-dash18.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash18.webp) |
| 19 | Contact Info | `tour-travel-management-dash19.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash19.webp) |
| 20 | Quick Links | `tour-travel-management-dash20.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash20.webp) |
| 21 | Custom Pages | `tour-travel-management-dash21.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash21.webp) |
| 22 | Custom Pages | `tour-travel-management-dash22.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash22.webp) |
| 23 | About Us | `tour-travel-management-dash23.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash23.webp) |
| 24 | About Us | `tour-travel-management-dash24.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash24.webp) |
| 25 | Additional Setting | `tour-travel-management-dash25.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash25.webp) |
| 26 | Tour Management | `tour-travel-management-dash26.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash26.webp) |
| 27 | Tour Management | `tour-travel-management-dash27.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash27.webp) |
| 28 | Tour Management | `tour-travel-management-dash28.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash28.webp) |
| 29 | Tour Management | `tour-travel-management-dash29.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash29.webp) |
| 30 | Tour Management | `tour-travel-management-dash30.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash30.webp) |
| 31 | Tour Management | `tour-travel-management-dash31.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash31.webp) |
| 32 | Tour Management | `tour-travel-management-dash32.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash32.webp) |
| 33 | Tour Management | `tour-travel-management-dash33.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash33.webp) |
| 34 | Tour Management | `tour-travel-management-dash34.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash34.webp) |
| 35 | Tour Management | `tour-travel-management-dash35.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash35.webp) |
| 36 | Tourist Inquiry Management | `tour-travel-management-dash36.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash36.webp) |
| 37 | Tourist Inquiry Management | `tour-travel-management-dash37.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash37.webp) |
| 38 | Tour Bookings Management | `tour-travel-management-dash38.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash38.webp) |
| 39 | Tour Bookings Management | `tour-travel-management-dash39.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash39.webp) |
| 40 | Tour Guides Management | `tour-travel-management-dash40.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash40.webp) |
| 41 | Travel Insurance Management | `tour-travel-management-dash41.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash41.webp) |
| 42 | Travel Equipment Management | `tour-travel-management-dash42.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash42.webp) |
| 43 | Travel Tips Management | `tour-travel-management-dash43.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash43.webp) |
| 44 | Contacts Management | `tour-travel-management-dash44.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash44.webp) |
| 45 | Contacts Management | `tour-travel-management-dash45.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash45.webp) |
| 46 | Tour Reviews Management | `tour-travel-management-dash46.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash46.webp) |
| 47 | Tour Reviews Management | `tour-travel-management-dash47.webp` | tour and travel management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/tour-travel-management-dash/tour-travel-management-dash47.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 02 February 2024 | **Last Update:** 22 October 2026
- **Tracked Releases in Master Changelog:** 2
- **v8.5** (October 22nd 2026) [Updated]: Improved responsive UI & RTL in Tour & Travel Management Add-on : Tour & Travel Management Updated
- **v3.5** (February 16th 2024) [Added]: Add-on : Tour & Travel Management Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Dynamic Seat Capacity Hold, Waitlists & Automated Balance Payment Reminders

Support split deposit + final-balance payment schedules with automated payment reminders ahead of departure dates, and activate real-time waitlist queues when a tour date reaches maximum seat capacity.

### 6.2 [UX & UI] Day-by-Day Visual Itinerary Builder & Printable Traveler Voucher Packet

Combine linked Transport, Meals, Hotels, Tour Guide contact, Emergency Contacts, Insurance policy, and Tips into an interactive Day-1-to-Day-N itinerary builder that exports as a single branded PDF traveler e-voucher.

### 6.3 [Architecture & API] Multi-Currency Pricing & Live Supplier/Hotel Availability Integration

Add multi-currency display with live FX conversion for international travelers and direct integration with the Hotel Room Management add-on or external GDS/flight APIs to eliminate manual room-block sync.

### 6.4 [Master HRMS Integration] Tour Guide Roster Conflict Prevention, Per-Diem Allowances & Language Matching

Sync Tour Guides with Master HRMS employee/freelancer profiles to block overlapping multi-day tour assignments, track guide certifications/languages, and push trip per-diems and tour fees into payroll.
