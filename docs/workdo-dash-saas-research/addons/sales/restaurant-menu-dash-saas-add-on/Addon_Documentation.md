# Restaurant Menu — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/restaurant-menu-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Restaurant Menu – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to create and manage digital restaurant menus in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/restaurant-menu-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=RestaurantMenu |
| **Documented Sections** | 41 |
| **Documentation Word Count** | 4114 words |
| **Embedded Workflow Screenshots** | 40 images |
| **Cross-Module References** | Sales, Inventory, System Setup |
| **Detected UI Actions** | Create, Edit, Delete, Save Changes, View, Search, Download |

---

## 2. End-to-End Functional Flow Explanation

Restaurant admins first configure their storefront identity under System Setup across 12 panels—creating color-coded Categories, uploading Logos/Banners/Galleries/Testimonials, defining Reservation operating hours, holiday toggles, and special occasions, and setting Item Attributes. Next, they populate Manage Items with SKUs, taxes, prices, quantities, images, and variants; register physical Dining Tables to download/print unique table QR codes; and optionally configure time-bound percentage Offers and Blog articles. On the live storefront (shared via the Dashboard Copy Link or scanned at tables via QR code), customers browse menus, customize item variants/toppings, place orders with online checkout, submit table reservations (with date, time, party size, occasion, and dietary notes), or send Contact Us / footer Visit Us inquiries. Incoming orders, reservations, and inquiries flow automatically into read-only-creation backend queues where kitchen/floor staff view details and advance Table Order statuses, broadcasting real-time status updates back to customers while the Dashboard tracks 7-day order volume.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Configure 12-Section Restaurant CMS, Hours and Categories"] --> B["Build Menu Items, Variants, Offers and Culinary Blog"]
  B --> C["Register Dining Tables and Print Table QR Codes"]
  C --> D["Customers Scan Table QR or Visit Branded Storefront"]
  D --> E{"Customer Action"}
  E -->|"Order Food"| F["Auto-Create Table Order and Sync Live Status Updates"]
  E -->|"Book Table"| G["Auto-Log Reservation with Party Size and Occasion"]
  F --> H["Monitor 7-Day Order Chart and Customer Profiles"]
  G --> H
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Brand & Operating Hours Configuration | Admin updates Brand Settings, Welcome Card, or toggles open/closed weekday switches in Reservation Settings | Persists CMS assets and marks toggled-off weekdays as holidays for frontend reservation slot validation | Updates the Dashboard Welcome Card and live storefront header/footer/reservation availability immediately |
| Table QR Code Generation | Admin creates a Dining Table (Name, Size, Active status) and clicks QR Code action | Generates a table-bound storefront ordering URL and encodes it as a downloadable QR code | Outputs a printable QR code that automatically tags scanned dine-in orders to that physical table |
| Live Order Fulfillment & Frontend Sync | Customer submits an order on the website/QR menu, and staff updates its Status dropdown on Table Orders View | Auto-creates an order record with applied active Offer discounts and taxes, then persists staff status transitions | Reflects the updated fulfillment stage on the customer's live frontend tracker and updates the 7-day Dashboard Order Chart |
| Automated Reservation & Contact Intake | Guest submits the frontend reservation form, Contact Us form, or footer Visit Us email field | Validates open operating hours and creates inbound records in Reservations, Contact Us, or Visit Us queues (which intentionally omit backend Create buttons) | Dispatches confirmation email and lists the booking/inquiry for staff review and deletion management |
| Promotional Offer Discounting | Admin activates an Offer with Discount %, Start/End Dates, and selected menu Items | Checks active date bounds when customers browse or add mapped items to cart | Automatically calculates discounted item pricing at checkout during the active promotion window |


### Documented Data Table Schemas
- **Columns:** Image, Item Name, SKU, Sale Price, Quantity, and Category
- **Columns:** First Name, Last Name, Email, Mobile Number, State and Zipcode
- **Columns:** Table Name, Size, and Status
- **Columns:** Order ID, Customer Name, Total, and Status
- **Columns:** Offer Name, Discount, Start Date, End Date, Status, and Items
- **Columns:** Image, Blog Title, and Description
- **Columns:** Customer Name, Phone Number, Date, Time, Number of Persons, Occasion, and Message
- **Columns:** Name, Email, Phone No, and Message


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Restaurant Menu Add-On is a comprehensive tool designed to streamline the management and presentation of your restaurant’s menu. This Add-On enables you to easily create, update, and organize your menu items, ensuring your offerings are always current and appealing to your customers. With features such as customizable categories, detailed item descriptions, pricing options, and visual enhancements, the Restaurant Menu Add-On helps you provide a seamless and engaging dining experience. This documentation will guide you through the setup, configuration, and utilization of the Add-On, ensuring you can fully harness its capabilities to enhance your restaurant’s operations and customer satisfaction.

### How to Install the Add-On?

To Set Up the Restaurant Menu Add-On, you can follow this link: Setup Add-On.

### How to Use the Restaurant Menu Add-On?


#### Restaurant Menu Dashboard

- The Restaurant Menu dashboard is your main control center that provides an overview of your restaurant’s current status and performance.
- When you access the dashboard, you will see several key components displayed prominently. At the top, there is a “Copy Link” button that allows you to copy your restaurant’s website link for sharing with customers or on social media platforms. When you go to the frontend, you cannot book the items from there; you can just see them. To book the items or the dining table, you need to scan the QR Code.
- On the side, four key information cards are displayed: Total Tables, Total Orders, Total Customers, and Menu Items. These cards offer instant insights into essential business metrics.
- The dashboard also displays an Order Chart that shows order trends for the last 7 days, helping you track your daily performance and identify patterns in customer ordering behavior.
- In the bottom section, you can view your Dining Tables data, which shows the current status and information about all your restaurant tables.

- **UI Screenshot:** `restaurant-menu-dash1.webp` — restaurant-menu ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash1.webp))

#### System Setup

The System Setup section is the foundation of your restaurant management system, where you configure all the basic settings and information that will appear on your website and throughout the system.

##### Restaurant Category

- To create a new restaurant category, click the “Create” button at the top of the page. Fill in the Category Name field with the name you want to display, select a Category Color that represents this category, and upload an Image that will be associated with this category.
- The list page displays all your categories in a table format with columns showing the Image, Category Name, and Category Color. You can search through categories and perform actions like Edit or Delete on existing categories.

- **UI Screenshot:** `restaurant-menu-dash2.webp` — restaurant-menu ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash2.webp))

##### Brand Setting

- In the Brand Setting section, you configure your restaurant’s basic branding elements. Upload your Logo for both the header and footer sections of your website, add a Favicon that will appear in browser tabs, and enter your Footer Text, which typically includes copyright information.
- You also need to set your Header Title Text, Restaurant Email, Restaurant Address, and Phone Number. These details will be displayed throughout your website and used for customer communications.
- Below you can manage the Dashboard Welcome Card Settings section allows you to customize the welcome card displayed on the dashboard. In this section, you can enter the Card Title and Card Description to control how the welcome message appears to users. After filling in all the required details, click the Save Changes button to store the settings.
- Once saved, these details will automatically appear on the Dashboard page, ensuring the welcome card reflects the updated content and provides users with clear guidance and quick access to the frontend website or key actions.

- **UI Screenshot:** `restaurant-menu-dash3.webp` — restaurant-menu ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash3.webp))

##### Banner Section

- To customize your website’s banner area, enter a compelling Tagline and Heading Title that will grab visitors’ attention. Upload a Banner Background Image that sets the visual tone for your site.
- In the Banner Images section, you can add multiple images using the repeater function. This allows you to create a rotating banner with several appealing photos of your restaurant or food items.

- **UI Screenshot:** `restaurant-menu-dash4.webp` — restaurant-menu ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash4.webp))

##### Reservation Settings

- Set up your reservation system by entering a Reservation Title and uploading a Background Image that will appear in the reservation section. Add a Reservation Description that explains your reservation process to customers.
- Configure your restaurant’s operating hours by using the toggle switch to mark days as open or closed. Disabled days are treated as holidays, while the same opening and closing hours apply to all enabled days.
- For special occasions, click “Create” to add new occasions. Enter the Name of each occasion in the form. The list page shows all occasions and you can edit or delete existing occasions as needed.

- **UI Screenshot:** `restaurant-menu-dash5.webp` — restaurant-menu ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash5.webp))

##### Gallery

- Set up your gallery section by entering the Title and Description for display on the website. Use the Gallery Images repeater to add multiple images for the gallery section of your website.

- **UI Screenshot:** `restaurant-menu-dash6.webp` — restaurant-menu ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash6.webp))

##### About Us

- Configure the About Us page by entering Tagline, Heading Title, About Us Description, and Long Description. Upload an About Us Image and add Hours Note and Hours Description for complete information display.

- **UI Screenshot:** `restaurant-menu-dash7.webp` — restaurant-menu ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash7.webp))

##### Testimonials

- Set up testimonials by entering the Title and Description. Use the Testimonials Details repeater to add multiple testimonials, including Client Name, Rating, Message, and Client Image for the testimonial section of your website.

- **UI Screenshot:** `restaurant-menu-dash8.webp` — restaurant-menu ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash8.webp))

##### Social Link

- Configure social media links by using the Social Media Details repeater. Add multiple social media entries by clicking Add Social Link and providing the Social Media Icon, Social Media Name, and Social Media Link. Click Save Changes to apply the updates.

- **UI Screenshot:** `restaurant-menu-dash9.webp` — restaurant-menu ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash9.webp))

##### Contact Us

- Configure the contact section by entering Title, Description, Note, and Google Map Iframe. Use the Contact Us Details repeater to add multiple contacts by choosing an icon, entering Name and Address for display in the Contact Us section of the website.

- **UI Screenshot:** `restaurant-menu-dash10.webp` — restaurant-menu ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash10.webp))

##### Additional Setting

- Configure various page sections through five different sections:
- Section 1, Home Page Title: Enter Category Title for home page display.
- Section 2 Order page: Enter Order Title and Order Note for menu page.
- Section 3 Contact Us page: Add Contact Us Title and Contact Us Description for home page.
- Section 4 Blog page: Enter Blog Title twice for blog page configuration.
- Section 5 Service setting for visit us page: Add Visit Us Title, Visit Us Text, Left side Image, and Right side Image.

- **UI Screenshot:** `restaurant-menu-dash11.webp` — restaurant-menu ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash11.webp))

##### Items Attributes

- To create item attributes, click the “Create” button. Enter the Name and select Status as Active or Inactive. The list page shows all attributes with Name and Status columns. You can edit or delete attributes using the available actions.

- **UI Screenshot:** `restaurant-menu-dash12.webp` — restaurant-menu ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash12.webp))

##### Visit Us

- This section displays emails submitted from the footer section on the frontend. The list page shows the Email column with the Delete action available for managing submissions.

- **UI Screenshot:** `restaurant-menu-dash13.webp` — restaurant-menu ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash13.webp))

#### Manage Items

- The Items section is where you manage your complete restaurant menu and all food items available to customers.
- To add a new menu item, click the “Create” button. Fill in the Item Name and SKU (Stock Keeping Unit) for accurate inventory tracking. Set the Tax rate that applies to this item and select the appropriate Category from your previously created Restaurant Categories.
- Enter Short Description and detailed Description of the item that will help customers understand what they’re ordering. Set both the Sale Price (what customers pay) and Purchase Price (your cost) for profit tracking.
- Specify the Unit of measurement and the Quantity available. Upload an appealing Image of the item that will be displayed to customers. If the item has variants, enter the Variant Name and any Additional Price for that variant.
- Select relevant Item Attributes from those you’ve set up in System Setup, and set the Status to either Active or Inactive depending on current availability.
- The list page displays all items in a table with columns for Image, Item Name, SKU, Sale Price, Quantity, and Category. You can search and filter through items and perform Edit or Delete actions on individual items. Note that editing and deleting can only be performed on base items.

- **UI Screenshot:** `restaurant-menu-dash14.webp` — restaurant-menu ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash14.webp))

#### Customer

- The Customer section helps you maintain a database of all your restaurant customers, whether they order through your website or are added manually from the backend.
- To create a new customer record, click the “Create” button. Enter the customer’s Name, Email, and Mobile Number as primary contact information. Fill in their Address details, including City, State, and ZIP Code, for delivery or contact purposes.
- You can also add any special Instructions related to the customer, such as dietary preferences or delivery notes that will help your staff provide better service.
- The list page shows all customers in a table format with columns for First Name, Last Name, Email, Mobile Number, State and Zipcode. You can search and filter through customer records and perform Edit or delete actions on customer profiles.
- This section automatically captures customer information when they place orders through your website checkout process, ensuring you build a comprehensive customer database over time.

- **UI Screenshot:** `restaurant-menu-dash15.webp` — restaurant-menu ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash15.webp))

#### Dining Tables

- The Dining Tables section allows you to set up and manage all the physical tables in your restaurant, complete with QR code functionality for contactless ordering.
- To add a new dining table, click the “Create” button. Enter a unique Table Name that helps staff identify the table (such as “Table 1” or “Window Booth”). Specify the Size of the table, indicating how many people it can accommodate.
- Set the Status to either Active or Inactive depending on whether the table is currently available for use.
- The list page displays all tables with columns for Table Name, Size, and Status. You can search and filter through tables and perform various actions, including QR Code, Edit, or Delete.

- **UI Screenshot:** `restaurant-menu-dash16.webp` — restaurant-menu ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash16.webp))

- When you click the QR Code action, the system generates a scannable QR code for that specific table. Customers can scan this code to access your menu directly and place orders from their table. You can also copy the link associated with the QR code and download a printable QR code banner to place on the physical table.
- This feature enables contactless ordering where customers can browse your menu and place orders directly from their smartphones without needing to interact with staff for menu viewing or initial ordering.

- **UI Screenshot:** `restaurant-menu-dash17.webp` — restaurant-menu ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash17.webp))

#### Table Orders

- The Table Orders section displays all orders that customers have submitted through your restaurant website, allowing you to track and manage the entire order fulfillment process.
- This section does not have a create function since orders are automatically generated when customers place them through your website. All orders appear on the list page for you to manage.
- The list page shows all customer orders in a table format with columns for Order ID, Customer Name, Total, and Status. The Status column displays the current stage of each order: Placed, Accepted, Processing, or Delivered. You can search and filter through orders.

- **UI Screenshot:** `restaurant-menu-dash18.webp` — restaurant-menu ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash18.webp))

- When you click the “View” button for any order, a detailed view opens, displaying the order status in a drop-down menu where you can update the current status. This view also shows all ordered items and their total cost.
- When you change the status in this backend system, customers can see the updated status on the frontend, allowing them to track their order progress in real-time.

- **UI Screenshot:** `restaurant-menu-dash19.webp` — restaurant-menu ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash19.webp))

#### Offers

- The Offers section allows you to create and manage promotional discounts that can be applied to specific menu items, helping you boost sales and attract customers.
- To create a new offer, click the “Create” button. Enter an attractive Offer Name that customers will see, and set the Discount Percentage you want to apply. Define the promotion period by selecting Start Date and End Date for when the offer will be active.
- Set the Status to either Active or Inactive, depending on whether you want the offer to be currently available to customers. Select the specific Items from your menu that this offer will apply to, giving you control over which products are discounted.
- The list page displays all your offers in a table with columns for Offer Name, Discount, Start Date, End Date, Status, and Items. You can Search and filter through offers and perform Edit or Delete actions on existing promotions.
- The system automatically handles offer management by defining validity periods, applying discounts to specific menu items, and performing automatic price calculations with discounts applied when customers add eligible items to their cart.

- **UI Screenshot:** `restaurant-menu-dash20.webp` — restaurant-menu ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash20.webp))

#### Blog

- The Blog section enables you to create engaging content for your restaurant website, sharing recipes, cooking tips, restaurant news, and other interesting articles that keep customers engaged with your brand.
- To create a new blog post, click the “Create” button. Enter a compelling Blog Title that will attract readers, write a brief Description that summarizes the blog content, and upload an appealing Image that represents the blog topic.
- The list page shows all your blog posts in a table format with columns for Image, Blog Title, and Description. You can search and filter through blog posts.perform actions, including Article, Edit, or Delete.

- **UI Screenshot:** `restaurant-menu-dash21.webp` — restaurant-menu ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash21.webp))

- When you click the “Article” button for any blog post, you can add detailed content, including a full Description and Long Description for comprehensive article content. Use the Ingredients repeater to list ingredients if writing about recipes, and add Nutrition Facts Per Serving using the nutrition repeater for detailed nutritional information.
- You can also include Serving Suggestions and Pairings to help readers enjoy the food better, and add interesting trivia in the “Did You Know?” text section to make your articles more engaging and informative.

- **UI Screenshot:** `restaurant-menu-dash22.webp` — restaurant-menu ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash22.webp))

#### Reservations

- The Reservations section displays all table reservation requests that customers have submitted through your restaurant website, allowing you to manage your seating and plan for busy periods.
- This section does not have a create function since reservations are automatically generated when customers book tables through your website reservation system. All reservation requests appear here for your review and management.
- The list page shows all customer reservations in a table format with columns for Customer Name, Phone Number, Date, Time, Number of Persons, Occasion, and Message. You can search and filter through reservations.
- The only available action is Delete, which allows you to remove reservations that are no longer valid or have been canceled. Customers submit their reservation details through the frontend website, and you can use this information to prepare tables and plan staffing accordingly.

- **UI Screenshot:** `restaurant-menu-dash23.webp` — restaurant-menu ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash23.webp))

#### Contact Us

- The Contact Us section displays all inquiries and messages that customers have sent through the contact forms on your restaurant website, helping you maintain good customer communication and address their questions or concerns.
- This section does not have a create function since contact submissions are automatically generated when customers fill out contact forms on your website. All customer inquiries appear here for your response and follow-up.
- The list page shows all contact submissions in a table format with columns for Name, Email, Phone No, and Message. You can search through contact submissions.
- The only available action is Delete, which allows you to remove contact submissions that have been resolved or are no longer relevant. Use the displayed contact information to reach out to customers and address their questions, complaints, or feedback promptly to maintain good customer relationships.

- **UI Screenshot:** `restaurant-menu-dash24.webp` — restaurant-menu ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash24.webp))

### Restaurant Menu Website Management Guide

Important Note: Only the sections set through System Setup will be displayed on the website. Please ensure the desired sections are properly configured.

#### Favicon & Header

This section includes the small icon shown on the browser tab (favicon) and the main navigation header seen at the top of every page. The header displays the restaurant logo and a menu linking to key sections like Home, Menu, Gallery, Testimonials, About Us, Contact, and Reservation.

- Go to System Setup → Brand Setting to upload the favicon and restaurant logo.
- The menu items are auto-linked to their respective page sections. No manual configuration is needed for these links.
- The logo file is retrieved dynamically and shown across all pages.

#### Banner Section

This is the top visual section of the homepage, usually showing a large image or background with a title, subtitle, and a call-to-action button. It introduces visitors to the restaurant and encourages interaction.

- Go to System Setup → Banner Section.
- You can set the following values: Banner Title, Subtitle / Tagline, Banner Button Text, and Background Image.
- These fields are dynamically displayed on the homepage banner.

- **UI Screenshot:** `restaurant-menu-dash25.webp` — restaurant-menu ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash25.webp))

#### Menu Categories Section

This section showcases the types of food categories your restaurant offers. Each category is shown as a card or block with an icon, title, and description. It helps users understand what menu categories are available at a glance.

- Go to System Setup → Restaurant Category.
- You can add or edit: Category Title, Icon (visual identifier), Description.
- The frontend dynamically loops through all category records and displays them on the homepage.

- **UI Screenshot:** `restaurant-menu-dash26.webp` — restaurant-menu ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash26.webp))

#### Items Showcase Section

This section features a short introduction to your menu items and a visual preview of your dishes. It includes a title, description, and button (e.g., “View Menu”) and showcases menu items pulled from the Items module.

- Menu item images and descriptions are pulled dynamically from the Items module.
- Ensure menu items are added in the Items module for this section to populate correctly.

- **UI Screenshot:** `restaurant-menu-dash27.webp` — restaurant-menu ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash27.webp))

#### Testimonial Section

This section displays customer reviews and feedback about your restaurant experience. It features testimonials with customer names, reviews, and ratings that demonstrate your restaurant’s quality and service excellence.

- Customer testimonials are managed through System Setup → Testimonials.
- These values will render dynamically within the homepage testimonial block.

- **UI Screenshot:** `restaurant-menu-dash28.webp` — restaurant-menu ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash28.webp))

#### Contact Section

This section allows users to send inquiries and see your restaurant’s contact information. It includes a form (Name, Email, Subject, Message) and displays restaurant contact details and social media icons.

- Contact Info (Phone, Address, Email) is managed in System Setup → Brand Setting.
- Social media links (Facebook, Instagram, etc.) are pulled from System Setup → Social Links.
- The form sends messages that are stored and managed under the Contacts module.

- **UI Screenshot:** `restaurant-menu-dash29.webp` — restaurant-menu ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash29.webp))

#### Menu Page

This full-page view displays categorized menu items to showcase your restaurant’s offerings. Visitors can browse dishes by category, with filters and item previews.

- Title & Description: System Setup → Additional Settings → Section 2: Setting for Menu Page
- Restaurant Categories: System Setup → Restaurant Category
- Menu Items & Info: Automatically pulled from the Items module
- Each menu item is displayed along with its assigned category, pricing, and details.

#### Gallery Page

This page showcases your restaurant’s ambiance, dishes, and events through images organized in a visually appealing layout.

- Title & Description: System Setup → Gallery Page
- Gallery Images: System Setup → Gallery
- Images are displayed with titles and descriptions configured in the gallery settings.

- **UI Screenshot:** `restaurant-menu-dash30.webp` — restaurant-menu ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash30.webp))

#### Reservation Page (Booking Form)

This page contains a detailed reservation booking form. Visitors can submit their preferences for date, time, party size, occasion, and special requests.

- Page Title & Description: System Setup → Additional Settings → Section 4: Setting for Reservation Page
- Time slots depend on: System Setup → Contact Info → Open & Close Time
- Available tables shown in the booking form come from the Dining Tables module
- Occasion options are configured in system setup
- Fields like Table Selection auto-populate based on availability
- After form submission, the success message footer shows:
  - Contact info (from Section 4 of Reservation Page settings)
  - Phone Number (from Contact Info)
  - Social Media links (from Social Links)

- **UI Screenshot:** `restaurant-menu-dash31.webp` — restaurant-menu ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash31.webp))

#### About Us Page

This page provides detailed information about your restaurant’s story, mission, and values. It helps customers understand your restaurant’s background and philosophy.

- Page Title & Description: System Setup → About Us Settings
- Restaurant Information: Including history, mission, and values
- Operating Hours: From System Setup → Reservation Setting
- Content is dynamically pulled from your About Us configuration.

- **UI Screenshot:** `restaurant-menu-dash32.webp` — restaurant-menu ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash32.webp))

#### Blog Page

This section displays restaurant-related articles, news, and updates. Visitors can read about new menu items, events, and restaurant stories.

- Blog Articles: System Setup → Blog Section
- Article Titles and Descriptions: Automatically displayed from blog entries
- When visitors click “read more,” they access the full article page with complete content.

- **UI Screenshot:** `restaurant-menu-dash33.webp` — restaurant-menu ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash33.webp))

#### Map Section

This section shows your restaurant location using an interactive map and displays branch information for multiple locations.

- Google Map: System Setup → Contact Us → Google Map iframe
- Branch Information: Contact details and addresses for different locations
- Location details are pulled from your contact and branch settings.

- **UI Screenshot:** `restaurant-menu-dash34.webp` — restaurant-menu ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash34.webp))

#### Footer

This is the bottom section of all pages, displaying your logo, contact info, quick navigation links, and copyright notice.

- Logo: System Setup → Brand Setting
- Contact Info: System Setup → Contact Info
- Social Links: System Setup → Social Links
- Copyright Text: System Setup → Brand Setting

- **UI Screenshot:** `restaurant-menu-dash35.webp` — restaurant-menu ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash35.webp))

### Cart Management

- When customers browse the menu and find items they want to order, they click the “Add” button on any menu item. This action opens a detailed item page where customers can view the complete item information, including description, price, and available options.
- On the item detail page, customers can select from available variants such as size options (small, medium, large), spice levels, or other customizations configured for that specific item. They can also adjust the quantity using the plus and minus buttons to select how many portions they want to order.
- After making their selections for variants and quantity, customers click the “Add to Cart” button. This action immediately adds to the cart page, where customers can see all their selected items displayed in an organized list format.

- **UI Screenshot:** `restaurant-menu-dash36.webp` — restaurant-menu ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash36.webp))

- The cart page shows each added item with its name, selected variant details, individual price, chosen quantity, and line total. Customers can modify quantities directly from the cart page using quantity controls, remove unwanted items by clicking the remove buttons, and see real-time calculation updates.
- The cart displays the subtotal for all items, applicable taxes, any discounts from active offers, and the final total amount. Customers can continue shopping by going back to the menu or proceed when ready to place their order.
- Cart features include session-based storage that maintains items even if customers navigate away, full variant support for all item customizations, automatic offer and discount application based on eligible items, precise tax calculation according to configured rates, and comprehensive quantity management for a smooth customer experience.

- **UI Screenshot:** `restaurant-menu-dash37.webp` — restaurant-menu ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash37.webp))

### Checkout Process

- From the cart page, after reviewing all selected items and confirming their order details, customers click the “Proceed to Checkout” button. This action redirects them to the checkout page, where they must provide their personal and delivery information to complete the order.
- On the checkout page, customers see an order summary section displaying all cart items with quantities and prices for final review. Below this, they find a comprehensive customer information form that requires essential details for order processing.
- The customer information form includes mandatory fields such as full name for order identification, mobile phone number for order updates and delivery coordination, email address for order confirmation and receipts, and complete delivery address including street address, city, state, and ZIP code. Additional optional fields may include special delivery instructions or dietary preferences.
- Customers must fill in all required fields with accurate information before proceeding. The system validates each field in real-time, showing error messages for incorrect formats like invalid phone numbers or email addresses. Once all information is correctly entered and validated, the “Checkout” button becomes active.

- **UI Screenshot:** `restaurant-menu-dash38.webp` — restaurant-menu ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash38.webp))

- When customers click the “Place Order” button, the system processes their order through multiple steps, including order validation, inventory checking, and order confirmation generation. The entire process typically takes a few seconds with a loading indicator showing progress.
- Upon successful order completion, the system automatically generates a detailed receipt containing complete order information, including order number, date and time, customer details, itemized list with quantities and prices, applicable taxes and discounts, and final total amount. This receipt appears on screen and is also automatically available for download as a PDF file.
- The generated receipt includes restaurant branding, order tracking number, estimated delivery time, and contact information for customer support. Customers can immediately download this receipt by clicking the “Download Receipt” button, and they also receive a copy via email to the address provided during checkout.

- **UI Screenshot:** `restaurant-menu-dash39.webp` — restaurant-menu ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash39.webp))

- After successful checkout, customers see an order confirmation page with their order number prominently displayed. On this page, they find an “Order Tracking” button that allows them to monitor their order status in real-time.
- When customers click “Order Tracking,” they access a dedicated tracking page showing their order progress through different stages such as Order Placed, Accepted by Restaurant, Food Preparation Started, Ready for Pickup/Delivery, and Completed. Each status update includes a timestamp and relevant details.
- The tracking system provides live updates, so customers can refresh the page or receive notifications when their order status changes. This keeps customers informed throughout the entire fulfillment process, from order placement to final delivery or pickup completion.
- Checkout features include comprehensive customer data validation with real-time error checking, secure information collection for address and contact details, detailed order summary display with item breakdown, precise final price calculation including taxes and discounts, professional receipt generation with download capability, automated email confirmation sending, and complete order tracking functionality that keeps customers informed throughout the entire order fulfillment process.

- **UI Screenshot:** `restaurant-menu-dash40.webp` — restaurant-menu ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash40.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (40 screenshots)

> [!TIP]
> **Visual UX Review:** With 13 product screenshots and a massive 40 documentation screenshots across 21 documented sections, Restaurant Menu is a full dual-surface application combining a rich public hospitality website (rotating hero banners, category color tiles, variant cart, interactive reservation picker, blog articles, Google Maps embed) with an extensive backend workspace featuring a 4-KPI + 7-day chart dashboard, repeater-based CMS builders, QR code modal generators, and structured operational tables updated through v8.4 for responsive and RTL support.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Restaurant Menu Dashboard | `restaurant-menu-dash1.webp` | restaurant-menu | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash1.webp) |
| 2 | Restaurant Category | `restaurant-menu-dash2.webp` | restaurant-menu | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash2.webp) |
| 3 | Brand Setting | `restaurant-menu-dash3.webp` | restaurant-menu | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash3.webp) |
| 4 | Banner Section | `restaurant-menu-dash4.webp` | restaurant-menu | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash4.webp) |
| 5 | Reservation Settings | `restaurant-menu-dash5.webp` | restaurant-menu | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash5.webp) |
| 6 | Gallery | `restaurant-menu-dash6.webp` | restaurant-menu | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash6.webp) |
| 7 | About Us | `restaurant-menu-dash7.webp` | restaurant-menu | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash7.webp) |
| 8 | Testimonials | `restaurant-menu-dash8.webp` | restaurant-menu | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash8.webp) |
| 9 | Social Link | `restaurant-menu-dash9.webp` | restaurant-menu | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash9.webp) |
| 10 | Contact Us | `restaurant-menu-dash10.webp` | restaurant-menu | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash10.webp) |
| 11 | Additional Setting | `restaurant-menu-dash11.webp` | restaurant-menu | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash11.webp) |
| 12 | Items Attributes | `restaurant-menu-dash12.webp` | restaurant-menu | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash12.webp) |
| 13 | Visit Us | `restaurant-menu-dash13.webp` | restaurant-menu | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash13.webp) |
| 14 | Manage Items | `restaurant-menu-dash14.webp` | restaurant-menu | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash14.webp) |
| 15 | Customer | `restaurant-menu-dash15.webp` | restaurant-menu | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash15.webp) |
| 16 | Dining Tables | `restaurant-menu-dash16.webp` | restaurant-menu | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash16.webp) |
| 17 | Dining Tables | `restaurant-menu-dash17.webp` | restaurant-menu | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash17.webp) |
| 18 | Table Orders | `restaurant-menu-dash18.webp` | restaurant-menu | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash18.webp) |
| 19 | Table Orders | `restaurant-menu-dash19.webp` | restaurant-menu | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash19.webp) |
| 20 | Offers | `restaurant-menu-dash20.webp` | restaurant-menu | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash20.webp) |
| 21 | Blog | `restaurant-menu-dash21.webp` | restaurant-menu | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash21.webp) |
| 22 | Blog | `restaurant-menu-dash22.webp` | restaurant-menu | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash22.webp) |
| 23 | Reservations | `restaurant-menu-dash23.webp` | restaurant-menu | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash23.webp) |
| 24 | Contact Us | `restaurant-menu-dash24.webp` | restaurant-menu | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash24.webp) |
| 25 | Banner Section | `restaurant-menu-dash25.webp` | restaurant-menu | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash25.webp) |
| 26 | Menu Categories Section | `restaurant-menu-dash26.webp` | restaurant-menu | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash26.webp) |
| 27 | Items Showcase Section | `restaurant-menu-dash27.webp` | restaurant-menu | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash27.webp) |
| 28 | Testimonial Section | `restaurant-menu-dash28.webp` | restaurant-menu | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash28.webp) |
| 29 | Contact Section | `restaurant-menu-dash29.webp` | restaurant-menu | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash29.webp) |
| 30 | Gallery Page | `restaurant-menu-dash30.webp` | restaurant-menu | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash30.webp) |
| 31 | Reservation Page (Booking Form) | `restaurant-menu-dash31.webp` | restaurant-menu | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash31.webp) |
| 32 | About Us Page | `restaurant-menu-dash32.webp` | restaurant-menu | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash32.webp) |
| 33 | Blog Page | `restaurant-menu-dash33.webp` | restaurant-menu | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash33.webp) |
| 34 | Map Section | `restaurant-menu-dash34.webp` | restaurant-menu | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash34.webp) |
| 35 | Footer | `restaurant-menu-dash35.webp` | restaurant-menu | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash35.webp) |
| 36 | Cart Management | `restaurant-menu-dash36.webp` | restaurant-menu | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash36.webp) |
| 37 | Cart Management | `restaurant-menu-dash37.webp` | restaurant-menu | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash37.webp) |
| 38 | Checkout Process | `restaurant-menu-dash38.webp` | restaurant-menu | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash38.webp) |
| 39 | Checkout Process | `restaurant-menu-dash39.webp` | restaurant-menu | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash39.webp) |
| 40 | Checkout Process | `restaurant-menu-dash40.webp` | restaurant-menu | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/restaurant-menu-dash/restaurant-menu-dash40.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 24 April 2024 | **Last Update:** 06 October 2026
- **Tracked Releases in Master Changelog:** 5
- **v8.4** (October 6th 2026) [Updated]: Improved responsive UI & RTL in Restaurant Menu Add-on : Restaurant Menu Updated
- **v8.1** (August 26th 2026) [Updated]: UI Improvements in Restaurant Menu Add-on : Restaurant Menu Updated
- **v6.4** (June 11th 2025) [Updated]: Add-on : Restaurant Menu Updated
- **v6.3** (May 14th 2025) [Updated]: Add-on : Restaurant Menu Updated
- **v4.0** (April 26th 2024) [Added]: Add-on : Restaurant Menu Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Kitchen Display System (KDS), Thermal KOT Printing, and Reservation Confirmation States

Add a dedicated real-time Kitchen Display System (KDS) board with sound alerts and thermal Kitchen Order Ticket (KOT) printing, and upgrade Reservations beyond Delete-only management with Confirm, Seat, Complete, Waitlist, and Table-Assignment workflows.

### 6.2 [Architecture & API] Real-Time WebSocket Order Push, Table Capacity Collision Checks, and POS/Accounting Sync

Stream incoming QR orders via WebSockets instead of page refreshes, enforce real-time table seating capacity checks to prevent reservation overbooking, and automatically post settled Table Orders into WorkDo POS/Accounting and Double Entry.

### 6.3 [UX & UI] Per-Day Split Operating Hours, Modifier Groups, and Allergen Badges

Lift the limitation that applies identical opening/closing hours across all open days (supporting lunch/dinner split shifts and weekend hours), and add structured required/optional modifier groups (e.g., cooking temp, extra toppings) plus allergen icons.

### 6.4 [Security & Compliance] QR Table Session Anti-Tampering and Tax-Compliant Split Billing

Sign table QR URLs with short-lived rotating/geofenced session tokens to prevent prank orders placed outside the restaurant, and support table check-splitting with itemized hospitality VAT/service-charge receipts.

### 6.5 [Master HRMS Integration] Front-of-House / Kitchen Shift Scheduling and Tip-Pool Payroll Distribution

Link peak-hour order volume analytics and reservation cover forecasts to Master HRMS Shift Rostering for chefs and servers, and route digital order tips directly into Payroll tip-pooling disbursements.
