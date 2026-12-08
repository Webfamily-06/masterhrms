# Laundry Management — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/laundry-management-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Laundry Management – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage laundry orders, services, and customer records in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/laundry-management-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=LaundryManagement |
| **Documented Sections** | 32 |
| **Documentation Word Count** | 3599 words |
| **Embedded Workflow Screenshots** | 35 images |
| **Cross-Module References** | Account, Inventory, Invoice, System Setup, Stripe, PayPal |
| **Detected UI Actions** | Save Changes, Create, Refund, Edit, Delete, Schedule, Search, Approve, Reject, View, Filter |

---

## 2. End-to-End Functional Flow Explanation

Setup begins in System Setup by branding the storefront (Brand Settings, Banners, About Us milestones, How It Works, FAQs, Testimonials, Contact/Business Hours, Custom Pages) and establishing operational masters for Services (image, description, cost, processing time), Locations (branch/zone pickup surcharge), and Expense Types (utilities, supplies, maintenance, salaries), plus registering washing/drying equipment. Core operations start when customers scan the QR code or visit the storefront to submit a Laundry Request with services, cloth counts, pickup location, and delivery window (or staff enter walk-in orders). When an admin approves a request, its status transitions to Accepted, notifying the assigned staff member and automatically generating an invoice payable via Stripe, PayPal, or cash. Ongoing shop control tracks machine maintenance dates, logs categorized operating expenses, and moderates frontend reviews, contact inquiries, and Visit Us email leads.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Configure Storefront CMS, Services & Zone Surcharges"] --> B["Customer Books Pickup via Web / QR Code"]
  B --> C{"Admin Reviews Laundry Request"}
  C -->|"Approved"| D["Notify Assigned Staff & Auto-Generate Invoice"]
  C -->|"Rejected"| E["Close Request & Notify Customer"]
  D --> F["Collect Payment (Stripe, PayPal or Manual)"]
  D --> G["Process Cleaning & Track Machine Maintenance"]
  F --> H["Update Dashboard Payments & Log Shop Expenses"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Service & Location Pricing Calculation | Customer selects multiple laundry services, cloth quantities, and a pickup Location on the booking form | Sums configured per-service costs and automatically adds the selected Location's additional pickup surcharge | Displays itemized total amount on the booking summary and persists a numbered Request entry in Laundry Requests |
| Request Approval & Automated Billing | Admin clicks Approve on a pending laundry service request | Transitions request status to Accepted, dispatches notification to the assigned staff member, and triggers automatic invoice creation | Shows Accepted status badge, creates a corresponding Pending invoice record with pickup/delivery schedule, and updates Recent Requests |
| Payment Settlement | Customer completes Stripe/PayPal checkout or cashier applies manual payment update on an invoice | Records payment amount, payment method, payment date, and flips invoice payment status from Pending to Paid | Appends transaction to Payment records and Dashboard Recent Payments while enabling Pending/Paid invoice filtering |
| Equipment & Expense Administration | Admin logs a washing machine's Last Maintenance Date/Status or records an operational expense under an Expense Type | Persists machine status/location metadata or categorized expense amount and date in operational ledger | Updates Machine Tracking and Expense Management tables for preventative servicing and cost-control visibility |
| Customer Feedback & Inquiry Capture | Visitor submits a service star review, Contact Us message, or Visit Us email on the public site | Captures structured payload (1-5 star rating, message, service name, or email) into backend moderation tables | Lists entries in Review, Contacts, and Manage Visit Us tables where admins can inspect inquiries or delete spam |


### Documented Data Table Schemas
- **Columns:** Title, Slug, and Footer
- **Columns:** Image, Name, Description, Cost, and Action
- **Columns:** Name, Cost, and Action
- **Columns:** Request Number, Name, Email, Phone, Pickup Date & Time, Location, Status, Total, and Action
- **Columns:** Name, Pickup Date & Time, Delivery Date & Time, Number of Cloth, Payment Method, Total, and Status
- **Columns:** Customer Name, Payment Amount, Payment Date, Status, and Action
- **Columns:** Machine Name, Machine Type, Location, Last Maintenance Date, and Status
- **Columns:** Title, Featured Image, Description, and Action


### Documented Lifecycle & Status Transitions
- status changes to “Accepted” and the assigned staff member receives a notification

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Laundry Management software is a comprehensive platform designed to help laundry businesses and service providers manage their entire laundry operations efficiently. This system provides complete control over laundry services from initial customer requests to final delivery and payment processing. The software supports service configuration, location management, request processing, invoice generation, expense tracking, machine maintenance, and customer-facing web forms. Users can manage laundry services with customizable pricing, track requests through various status stages, process payments, monitor operational expenses, maintain equipment records, and provide customers with an easy-to-use online request form. Whether you’re running a small laundry shop or a large commercial laundry service, this software provides all the tools needed to streamline operations, track customer requests, manage resources, monitor financial performance, and ensure efficient service delivery while maintaining detailed records of all laundry activities.

### How to Install the Add-On?

To Set Up the Laundry Management Add-On, you can follow this link: Setup Add-On.

### How to Use The Laundry Management Add-On?


#### Laundry Management Dashboard

- The dashboard is your main control center that provides a quick overview of your laundry business’s performance and current status.
- When you access the dashboard, you will see a booking link button at the top that allows you to copy the website URL and generate QR codes for frontend booking access. Beside this, you’ll find cards displaying important statistics, including Total Requests, Total Invoices,Total Machines, and Total Services.
- The dashboard also includes a requested trend chart that shows booking data from the last week, giving you a visual representation of your recent business activity.
- At the bottom of the page, the Recent Requests table provides a summary of recently submitted laundry service requests, including their current status. Below it, the Recent Payments table presents the most recent payment records associated with completed services.

- **UI Screenshot:** `laundry-management-dash1.webp` — Laundry Management Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash1.webp))

#### System Setup


##### Brand Settings

- In the Brand Setting section, you can add and update important details such as logo, favicon, footer text, footer imager, footer description. From the backend, you can easily manage these settings as per your brand identity.
- Once the details are added from the backend, they will automatically display on the frontend across all pages — the logo in the header and footer, along with the footer text and description at the bottom of the site.
- Below you can manage the Dashboard Welcome Card Settings section allows you to customize the welcome card displayed on the dashboard. In this section, you can enter the Card Title and Card Description to control how the welcome message appears to users. After filling in all the required details, click the Save Changes button to store the settings.
- Once saved, these details will automatically appear on the Dashboard page, ensuring the welcome card reflects the updated content and provides users with clear guidance and quick access to the frontend website or key actions.

- **UI Screenshot:** `laundry-management-dash2.webp` — Laundry Management Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash2.webp))

- **UI Screenshot:** `laundry-management-dash3.webp` — Laundry Management Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash3.webp))

##### Banner Section

- In the Banner Section, you can create and manage promotional banners that appear on your website’s homepage. This section helps you highlight services, promotions, or important messages and create a strong first impression for visitors.
- From the backend, you can upload a Common Banner image that will be prominently displayed on the homepage. You can also add multiple Banner Images to showcase different services or offers. For each banner item, you can upload an image, enter a title, and add a short description to explain the featured service or promotion. Additional banners can be added using the Add Banner option.
- Once the banner details are saved, they will automatically appear on the frontend homepage, creating an engaging and visually appealing experience for customers.

- **UI Screenshot:** `laundry-management-dash4.webp` — Laundry Management Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash4.webp))

##### About Us

- In the About Us section, you can manage and display key information about your laundry business on the frontend. From this section, you can upload an About Image and add titles and descriptions to introduce your brand, explain your business background or mission, and highlight why customers should choose your services.
- You can also showcase your business achievements through the Milestone Section, including happy customers, completed orders, years of experience, and satisfaction rate. Once all details are added or updated from the backend, they will automatically appear on the frontend About Us page, helping visitors understand your business values, expertise, and credibility.

- **UI Screenshot:** `laundry-management-dash5.webp` — Laundry Management Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash5.webp))

- **UI Screenshot:** `laundry-management-dash6.webp` — Laundry Management Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash6.webp))

##### Title Sections

- The Title Sections module allows you to manage headings and subtitles for key sections of your website from a single place. This helps maintain consistent content across the homepage, service pages, and other frontend sections without editing the code.
- From the backend, you can update titles and subtitles for multiple sections such as Services, Customer Reviews, Blogs, Team, and Testimonials. Each section has clearly defined fields to control how the text appears on different pages of the website.

##### Service Section

- In the Service Section, you can define the main title and subtitle displayed on the homepage and service details section. You can also configure the Related Service Title and Related Service Subtitle, which are shown when related services are displayed. This helps guide users to explore more service options.

##### Customer Review Section

- The Customer Review Section allows you to customize the title and subtitle shown on the service details page for customer feedback. You can also set a Review Form Title and Review Display Title, which control how the review submission form and testimonials heading appear on the frontend.

##### Blog Section

- In the Blog Section, you can manage the title and subtitle that appear on the homepage blog area. This section is useful for highlighting recent articles, tips, and updates related to laundry care or services.

##### Team Section

- The Team Section lets you update the title and subtitle displayed on the About page. This section helps introduce your professional staff and build trust with customers by presenting your team clearly.

##### Testimonial Section

- The Testimonial Section is used to manage the title and subtitle for customer testimonials shown on the homepage. This allows you to highlight customer satisfaction and positive experiences effectively.
- Once all title and subtitle details are updated and saved, the changes are automatically reflected on the corresponding frontend pages, ensuring consistent and up-to-date content across your website.

- **UI Screenshot:** `laundry-management-dash7.webp` — Laundry Management Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash7.webp))

##### FAQ

- The FAQ section allows you to manage and display frequently asked questions on your website, helping customers quickly find answers and better understand your laundry services. This section improves customer experience by reducing confusion and support inquiries.
- From the backend, you can upload an FAQ Image, add a title, and provide a short description that introduces the FAQ section. You can then create multiple FAQ items by entering a question and its corresponding answer. Common topics may include pricing, pickup and delivery timings, service turnaround time, special garment care, and accepted payment methods. Additional FAQ items can be added using the Add FAQ option.
- Once all details are saved, the FAQs will automatically appear on the frontend FAQ page in a clean, accordion-style layout. This allows visitors to easily expand and collapse questions to view answers, making the information clear, organized, and easy to navigate.

- **UI Screenshot:** `laundry-management-dash8.webp` — Laundry Management Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash8.webp))

- **UI Screenshot:** `laundry-management-dash9.webp` — Laundry Management Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash9.webp))

##### Testimonials

- The Testimonials section allows you to manage and display customer feedback on your website, helping build trust and credibility with potential customers. This section highlights real experiences and reviews from satisfied clients.
- From the backend, you can upload a testimonial image and add multiple testimonial entries. For each testimonial, you can enter the customer’s name, designation, and a short review description sharing their experience with your laundry service. Additional testimonials can be added using the Add Testimonial option, allowing you to showcase multiple customer reviews.
- Once the testimonials are saved, they will automatically appear on the frontend in the Testimonials section of the homepage. The reviews are displayed in an interactive slider or carousel format, showing the customer’s feedback along with their name and designation, creating a visually engaging and trustworthy presentation for visitors.

- **UI Screenshot:** `laundry-management-dash10.webp` — Laundry Management Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash10.webp))

- **UI Screenshot:** `laundry-management-dash11.webp` — Laundry Management Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash11.webp))

##### Contact Settings

- The Contact Settings section allows you to manage and display all essential contact information for your laundry business on the frontend Contact Us page. From this section, you can upload a Contact Form Background Image that enhances the visual appearance of the contact section and creates a welcoming experience for visitors.
- You can configure key contact details such as phone number, email address, and office address, along with their respective icons. These details are displayed prominently on the frontend, making it easy for customers to reach your business. You can also set the Contact Title and Contact Description, which appear above the contact form to guide users and encourage them to get in touch.
- You can configure key contact details such as phone number, email address, and office address, along with their respective icons. These details are displayed prominently on the frontend, making it easy for customers to reach your business. You can also set the Contact Title and Contact Description, which appear above the contact form to guide users and encourage them to get in touch.
- Additionally, the Business Hours section lets you define opening and closing times for each day of the week, ensuring customers know when your services are available. The Social Links section allows you to add multiple social media profiles with icons and links, enabling customers to connect with your business across different platforms.
- Once all details are updated, click Save Changes to apply the settings. All saved information will automatically reflect on the frontend Contact Us page, providing customers with accurate contact details, location information, and an easy way to communicate with your business.

- **UI Screenshot:** `laundry-management-dash12.webp` — Laundry Management Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash12.webp))

- **UI Screenshot:** `laundry-management-dash13.webp` — Laundry Management Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash13.webp))

##### How It Works Section

- The How It Works section helps you clearly explain the step-by-step process customers follow when using your laundry service. From the backend, you can add a main heading and short description, then create multiple steps with a title, brief description, and image for each stage of the service.
- These steps typically include scheduling a pickup, collecting laundry, professional cleaning, and doorstep delivery. Once saved, the section automatically appears on the frontend homepage in a clean and structured layout, making it easy for customers to understand the service flow and confidently place an order.

- **UI Screenshot:** `laundry-management-dash14.webp` — Laundry Management Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash14.webp))

- **UI Screenshot:** `laundry-management-dash15.webp` — Laundry Management Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash15.webp))

##### Custom Pages

- To create a new custom page, click the “Create” button at the top of the custom page section. Enter the Page Title, Description ,URL Slug, write the Content for the custom page you want to display on your website (e.g., “Privacy Policy”, “Terms of Service”, “Refund Policy”) and use the toggle button to manage the Enable Page Footer.
- The list page displays all custom pages in a table with columns for Title, Slug, and Footer. You can Edit or Delete custom pages using the action buttons. These custom pages will be displayed in the footer section of your website and accessible via their unique URLs.

- **UI Screenshot:** `laundry-management-dash16.webp` — Laundry Management Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash16.webp))

- **UI Screenshot:** `laundry-management-dash17.webp` — Laundry Management Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash17.webp))

##### Review

- All reviews submitted by customers from the frontend side of the website for any service will automatically appear here in the Review section for easy tracking and management.
- The list page displays all customer reviews. The table shows Reviewer Name, Email, Star Rating, Review and Action columns.
- You can see detailed customer feedback, including the reviewer’s name and email, which service they reviewed, their star rating (1-5 stars), and their written review comments. Customer reviews are displayed on service detail pages to help build trust with potential customers.
- Use the Delete action to remove inappropriate, spam, or outdated reviews from the system. Positive reviews can be featured in the testimonials section to showcase customer satisfaction.

- **UI Screenshot:** `laundry-management-dash18.webp` — Laundry Management Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash18.webp))

- **UI Screenshot:** `laundry-management-dash19.webp` — Laundry Management Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash19.webp))

##### Contacts

- Customers can reach out from the frontend side of the website by submitting the contact form on the Contact Us page, and all such submissions will automatically appear here in the Contacts section for easy management.
- The list page shows all customer contact submissions for message management. The table displays First Name, Last Name, Email, Phone Number, Service Name, and Action columns.
- You can view complete customer messages, including their contact information, inquiry subject, and detailed message content. This helps you respond to customer questions, handle complaints, process special requests, and provide excellent customer service.
- Use the Delete action to remove old or resolved contact inquiries from the system. Make sure to respond to all customer inquiries promptly to maintain good customer relationships and satisfaction.

- **UI Screenshot:** `laundry-management-dash20.webp` — Laundry Management Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash20.webp))

##### Visit Us Settings

- The Visit Us section allows you to manage the content and visitor requests submitted from the frontend Visit Us page. This section helps customers express their interest in visiting your store or location for personalized service, inquiries, or special offers.
- From the backend, you can configure the Visit Us Settings by adding a title and description that will be displayed on the frontend Visit Us page. This content guides customers and encourages them to submit their visit request.
- The Manage Visit Us list displays all visitor email submissions received from the website. The table shows the Email and Action columns, making it easy to track and manage customer visit requests. Use the Delete action to remove old or processed visit requests from the system.

- **UI Screenshot:** `laundry-management-dash21.webp` — Laundry Management Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash21.webp))

##### Service

- To create a new Service, click the “Create” button at the top of the service page. Enter the service Name, and write a detailed Description of the service. Upload a Service Image that represents your laundry service.
- Set the Cost per service, which will be used to calculate the total when customers book multiple items. You can also specify any special requirements or processing time for the service.
- The list page shows all services with columns for Image, Name, Description, Cost, and Action.Actions available include Edit and Delete for each service entry.
- All the services you add from the backend will automatically be displayed on the frontend side of the website for customers to select during booking.

- **UI Screenshot:** `laundry-management-dash22.webp` — Laundry Management Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash22.webp))

- **UI Screenshot:** `laundry-management-dash23.webp` — Laundry Management Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash23.webp))

##### Location

- To create a new Location, click the “Create” button at the top of the location page. Enter the Location Name (e.g., “Downtown Branch”, “City Center”) and specify the Additional Cost for pickup/delivery from this location.
- The additional location cost will be automatically added to the total booking amount when customers select this location during booking.
- The list page displays all locations in a table with columns for Name, Cost, and Action. You can Edit or Delete locations using the action buttons to modify pickup zones or adjust location-based pricing.

- **UI Screenshot:** `laundry-management-dash24.webp` — Laundry Management Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash24.webp))

##### Expense Type

- To create a new Expense Type, click the “Create” button at the top of the expense type page. Enter the Expense Type Name (e.g., “Utilities”, “Supplies”, “Maintenance”, “Salaries”, “Rent”).
- The list page displays all expense types in a table with the Expense Type Name column. You can Edit or Delete expense types using the action buttons. These expense types will be used for categorizing and tracking your business expenses.

- **UI Screenshot:** `laundry-management-dash25.webp` — Laundry Management Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash25.webp))

##### Machine Type

- To create a new Machine Type, click the “Create” button at the top of the machine type page. Enter the Machine Type Name (e.g., “Washer”, “Dryer”, “Pressing Machine”, “Dry Cleaning Machine”).
- The list page shows all machine types in a table with the Machine Type Name column. You can perform actions like Edit or Delete on each entry using the action buttons. These machine types will be used when adding individual machines to your inventory.

- **UI Screenshot:** `laundry-management-dash26.webp` — Laundry Management Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash26.webp))

#### Laundry Request

- The Laundry Request section displays all customer booking requests received through your website or created manually from the backend.
- To create a new Request manually, click the “Create” button. Enter customer details including Name, Email, Phone, and Address. Select the Pickup Date and Time when you will collect the laundry. Choose the Delivery Date and Time for returning the cleaned items. Select the Location for pickup, choose multiple Services from the available options, and specify the Number of Cloth (cloth_no).
- Add any Special Instructions from the customer and the system will automatically calculate the Total Amount based on: (selected services × number of items) + location cost.
- Each request is automatically assigned a unique Request Number in the format REQ-YYYY-MM-001. Users can create bookings directly from the frontend of the website, and all submitted bookings will automatically appear on the Booking Requests page in the backend for management and processing.
- To create a booking, users first select the required service(s) on the booking page. The total amount is calculated and displayed automatically. After reviewing the amount, users click the Continue button to proceed.
- In the next step, users enter their personal details, including Full Name, Email, Phone Number, and Address. They also select the Location from the dropdown, enter the Number of Items, and add any Special Instructions if needed. Clicking Continue takes them to the Pickup & Delivery Schedule section.
- In the Pickup & Delivery Schedule step, users select the Pickup Date and Pickup Time, followed by the Delivery Date and Delivery Time. After confirming the schedule, they click Continue to move to the Payment Method section.
- On the Payment Method page, users can review the Total Amount and pay with Online Payment. For online payments, the system supports Stripe and PayPal, which are configured in the system settings. Once the payment method is selected, users click the Confirm & Book button. The booking request is then successfully created and sent to the backend for further processing.
- The list page displays all requests with columns for Request Number, Name, Email, Phone, Pickup Date & Time, Location, Status, Total, and Action. You can use Search, and Filters buttons for easy management.You can perform actions like Approve or Reject, View, Edit, and Delete on each request using the action buttons.
- When you approve a request, the system automatically creates an invoice in the Invoice section and allows you to assign the work to a staff member. The request status changes to “Accepted” and the assigned staff member receives a notification.

- **UI Screenshot:** `laundry-management-dash27.webp` — Laundry Management Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash27.webp))

- **UI Screenshot:** `laundry-management-dash28.webp` — Laundry Management Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash28.webp))

#### Laundry Invoice

- The Laundry Invoice section automatically manages invoice records for all approved laundry requests. Invoices are created automatically when you approve a request in the Laundry Request section.
- Each invoice is linked to its corresponding laundry request and contains the customer information, services provided, total amount, and payment status.
- The list page displays all invoices with columns for Name, Pickup Date & Time, Delivery Date & Time, Number of Cloth, Payment Method, Total, and Status. You can use Search, and Filters buttons for managing invoice data.
- You can perform actions such as View detailed invoice information (with linked request details), Collect Payment for unpaid invoices, and Delete invoices using the action buttons.
- The View option shows complete invoice details including customer information, itemized services, amounts, and payment history.

- **UI Screenshot:** `laundry-management-dash29.webp` — Laundry Management Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash29.webp))

- **UI Screenshot:** `laundry-management-dash30.webp` — Laundry Management Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash30.webp))

#### Expense

- The Expense section helps you track all business expenses to maintain accurate financial records and monitor profitability.
- To create a new Expense, click the “Create” button at the top of the expense page. Select the Expense Type from the dropdown (e.g., Utilities, Supplies, Maintenance) and enter the Expense Amount.
- Choose the Expense Date when the expense occurred and select the Bank Account from which the payment was made. Set the Payment Status to indicate whether the expense is pending or paid. Write a detailed Description explaining the expense purpose.
- The list page provides Search and Filter for expense management. The table displays Expense Type, Amount, Expense Date, Status, and Action columns.
- You can use the action buttons to view detailed expense information, update or make payments, edit expense details, and delete expense records when they are no longer required. Regular expense tracking helps you understand your cost structure, identify areas for savings, and maintain healthy profit margins.

- **UI Screenshot:** `laundry-management-dash31.webp` — Laundry Management Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash31.webp))

#### Laundry Payment

The Laundry Payment section tracks all payments collected for laundry services. Payments are linked to invoices and help you manage your business revenue.

To record a new Payment, select the invoice that needs payment processing and select the Bank Account where the payment will be deposited (this connects to your system bank accounts).

Payment Status Options:

- Pending: Payment recorded but not yet confirmed or deposited
- Cleared: Payment confirmed and successfully deposited to bank account
- Cancelled: Payment cancelled, failed, or refunded

The list page displays all payments with columns for Customer Name, Payment Amount, Payment Date, Status, and Action. You can use Search and Filter for payment management. When a payment status is updated to “Cleared”, the linked invoice status automatically updates to “Paid”. This ensures accurate financial tracking and prevents double payments.

- **UI Screenshot:** `laundry-management-dash32.webp` — Laundry Management Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash32.webp))

#### Machines

To create a new machine, click the Create button at the top of the machines page, Enter the Name, Select the Type from dropdown is fetched from system setup in Machines Types Module, choose the Status (Out of Service, Available, In Use, Maintenance), Select the Location from dropdown is fetched from system setup in Location module, add the Last Maintenance Date, and Description.

The list page shows all Machines with columns for Machine Name, Machine Type, Location, Last Maintenance Date, and Status. You can use Search and filter for Machines Manage.

Available actions include View, Edit, and Delete, allowing you to view and manage Machines, update existing Machine details, or remove Machine from the system as needed.

- **UI Screenshot:** `laundry-management-dash33.webp` — Laundry Management Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash33.webp))

#### Blog

To create a new Blog post, click the “Create” button at the top of the blog page. Enter the Blog Title and write engaging Content for your article. Upload a Featured Image that represents your blog post topic.

The list page shows all blog posts with columns for Title, Featured Image, Description, and Action. You can use Search and Filter for blog management.

Available actions include Article, Edit, and Delete, allowing you to view and manage blog articles, update existing article details, or remove articles from the system as needed.

Selecting Article opens the article page, where you can enter the Author Name and Author Designation, select an Author Image, upload an Article Image, add tags, and write the article content.

Blog posts appear on the frontend blog page and homepage (recent posts section), helping you engage customers with helpful laundry tips, company news, and industry insights.

- **UI Screenshot:** `laundry-management-dash34.webp` — Laundry Management Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash34.webp))

- **UI Screenshot:** `laundry-management-dash35.webp` — Laundry Management Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash35.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (35 screenshots)

> [!TIP]
> **Visual UX Review:** Spanning 11 product images and 35 documentation screenshots, the add-on leans heavily into its 20-subtab System Setup CMS (allowing full storefront customization including accordion FAQs, milestone counters, and testimonial carousels) paired with crisp operational tables. The Dashboard highlights a copyable booking link + QR widget next to weekly trend charts, while Request, Invoice, Payment, and Machine tables follow standard Dash SaaS search/filter/action layouts.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Laundry Management Dashboard | `laundry-management-dash1.webp` | Laundry Management Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash1.webp) |
| 2 | Brand Settings | `laundry-management-dash2.webp` | Laundry Management Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash2.webp) |
| 3 | Brand Settings | `laundry-management-dash3.webp` | Laundry Management Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash3.webp) |
| 4 | Banner Section | `laundry-management-dash4.webp` | Laundry Management Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash4.webp) |
| 5 | About Us | `laundry-management-dash5.webp` | Laundry Management Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash5.webp) |
| 6 | About Us | `laundry-management-dash6.webp` | Laundry Management Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash6.webp) |
| 7 | Testimonial Section | `laundry-management-dash7.webp` | Laundry Management Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash7.webp) |
| 8 | FAQ | `laundry-management-dash8.webp` | Laundry Management Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash8.webp) |
| 9 | FAQ | `laundry-management-dash9.webp` | Laundry Management Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash9.webp) |
| 10 | Testimonials | `laundry-management-dash10.webp` | Laundry Management Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash10.webp) |
| 11 | Testimonials | `laundry-management-dash11.webp` | Laundry Management Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash11.webp) |
| 12 | Contact Settings | `laundry-management-dash12.webp` | Laundry Management Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash12.webp) |
| 13 | Contact Settings | `laundry-management-dash13.webp` | Laundry Management Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash13.webp) |
| 14 | How It Works Section | `laundry-management-dash14.webp` | Laundry Management Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash14.webp) |
| 15 | How It Works Section | `laundry-management-dash15.webp` | Laundry Management Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash15.webp) |
| 16 | Custom Pages | `laundry-management-dash16.webp` | Laundry Management Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash16.webp) |
| 17 | Custom Pages | `laundry-management-dash17.webp` | Laundry Management Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash17.webp) |
| 18 | Review | `laundry-management-dash18.webp` | Laundry Management Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash18.webp) |
| 19 | Review | `laundry-management-dash19.webp` | Laundry Management Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash19.webp) |
| 20 | Contacts | `laundry-management-dash20.webp` | Laundry Management Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash20.webp) |
| 21 | Visit Us Settings | `laundry-management-dash21.webp` | Laundry Management Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash21.webp) |
| 22 | Service | `laundry-management-dash22.webp` | Laundry Management Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash22.webp) |
| 23 | Service | `laundry-management-dash23.webp` | Laundry Management Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash23.webp) |
| 24 | Location | `laundry-management-dash24.webp` | Laundry Management Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash24.webp) |
| 25 | Expense Type | `laundry-management-dash25.webp` | Laundry Management Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash25.webp) |
| 26 | Machine Type | `laundry-management-dash26.webp` | Laundry Management Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash26.webp) |
| 27 | Laundry Request | `laundry-management-dash27.webp` | Laundry Management Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash27.webp) |
| 28 | Laundry Request | `laundry-management-dash28.webp` | Laundry Management Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash28.webp) |
| 29 | Laundry Invoice | `laundry-management-dash29.webp` | Laundry Management Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash29.webp) |
| 30 | Laundry Invoice | `laundry-management-dash30.webp` | Laundry Management Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash30.webp) |
| 31 | Expense | `laundry-management-dash31.webp` | Laundry Management Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash31.webp) |
| 32 | Laundry Payment | `laundry-management-dash32.webp` | Laundry Management Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash32.webp) |
| 33 | Machines | `laundry-management-dash33.webp` | Laundry Management Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash33.webp) |
| 34 | Blog | `laundry-management-dash34.webp` | Laundry Management Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash34.webp) |
| 35 | Blog | `laundry-management-dash35.webp` | Laundry Management Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/laundry-management-dash/laundry-management-dash35.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 09 February 2024 | **Last Update:** 02 July 2026
- **Tracked Releases in Master Changelog:** 2
- **v6.5** (July 14th 2025) [Updated]: Add-on : Laundry Management Updated
- **v3.5** (February 16th 2024) [Added]: Add-on : Laundry Management Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Granular Garment-Tagging & Multi-Stage Wash Pipeline

Requests currently jump from Pending to Accepted without tracking physical garment processing stages. Add barcode/QR garment bag tags and a granular status pipeline (Picked Up -> Tagging/Stain Inspection -> Washing/Dry Cleaning -> Ironing -> Quality Check -> Out for Delivery -> Delivered) with automated WhatsApp/SMS customer milestones.

### 6.2 [Architecture & API] Weight-Based Pricing, Promo Coupons & Machine Utilization Logs

Services currently price strictly by fixed per-service cost and flat cloth count. Support wash-and-fold per-kilogram pricing entered at weigh-in, promo/subscription wash-bundle packages, and linking batches to specific machines to auto-increment machine cycle counts toward maintenance thresholds.

### 6.3 [UX & UI] Inline Review Moderation & One-Click Testimonial Promotion

Docs note admins can feature positive customer reviews as testimonials, yet Testimonials and Reviews are maintained separately without an Approve/Publish or Promote button. Add explicit approval toggles on incoming Reviews (preventing unmoderated spam on the storefront) and a one-click Promote to Testimonial action.

### 6.4 [Security & Compliance] Damage Claim Photos & Automated Refund Audit Trail

Although Refund is referenced in action signals, garment damage/loss disputes require pre-wash intake photos and controlled refund approvals. Add mandatory intake-defect photo attachments on orders and dual-approval audit logs for Stripe/PayPal/cash refunds.

### 6.5 [Master HRMS Integration] Driver Route Shifts, Presser Piece-Rate & Store Payroll

Bind assigned pickup/delivery staff and shop attendants to Master HRMS employee rosters so accepted requests respect active driver shifts and completed cloth counts feed piece-rate incentives or overtime calculations in Payroll.
