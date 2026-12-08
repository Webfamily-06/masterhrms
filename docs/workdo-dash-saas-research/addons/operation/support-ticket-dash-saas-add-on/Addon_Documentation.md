# Support Ticket — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/support-ticket-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Support Ticket – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage support tickets, customer issues, and resolutions in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/support-ticket-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=SupportTicket |
| **Documented Sections** | 21 |
| **Documentation Word Count** | 1636 words |
| **Embedded Workflow Screenshots** | 18 images |
| **Cross-Module References** | Account, System Setup, Support Ticket |
| **Detected UI Actions** | Create, Search, View, Delete, List View, Grid View, Edit, Import |

---

## 2. End-to-End Functional Flow Explanation

Setup begins in System Setup where administrators configure Support Categories, Knowledge Base Categories, Brand Settings (logo, favicon, header/footer text), homepage Title/CTA blocks, Quick Links, Support Availability hours, Contact Information, and legal Custom Pages, followed by Ticket Fields Settings to define required custom inputs and enable or disable FAQ/KB visibility. Admins populate self-service Knowledge Base articles and FAQs individually or via bulk Import. During core operations, requesters either browse FAQs/KB articles or submit a ticket through the copied public portal URL (or admins create tickets linked to Staff, Client, Vendor, or Custom accounts), generating a unique Ticket ID and queuing the case on the Tickets list and Dashboard charts. Support agents filter tickets by status (Open, In Progress, Resolved, Closed), exchange threaded attachment-backed replies visible on both admin and frontend views, and review inbound Contact Us submissions. Cross-module outputs include directory lookups against Account/Staff/Vendor records, dashboard volume telemetry (Opened, Closed, Created This Year, Tickets by Category), and API sync to the companion Support Ticket Mobile App.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Configure Brand, Categories & Custom Ticket Fields"] --> B["Publish KB Articles, FAQs & Portal Copy Link"]
  B --> C{"Requester Self-Serves or Submits Ticket?"}
  C -->|"Self-Service"| D["Browse Categorized KB & FAQ Articles"]
  C -->|"New Issue"| E["Submit Ticket Form with Custom Fields & Files"]
  E --> F["Generate Unique Ticket ID & Route to Admin Queue"]
  F --> G["Exchange Threaded Replies & Update Status"]
  G --> H["Resolve/Close Ticket & Update Dashboard Analytics"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Ticket Creation Account Type Binding | Admin selects Account Type (Custom, Staff, Client, or Vendor) in the Create Ticket form | Dynamically toggles form inputs between manual Name/Email text entry (Custom) and directory entity lookup dropdowns (Staff, Client, or Vendor) | Renders contextual identity fields and binds the resulting ticket record to either an existing ERP account or an ad-hoc external contact |
| Frontend Ticket Submission | Visitor opens the copyable portal URL, enters title, description, category, dynamic fields, and attachments, and clicks Submit | Validates required dynamic Ticket Fields, stores uploaded attachments, generates a unique ticket reference ID, and initializes status as Open | Displays confirmation with the generated Ticket ID for email/ID search tracking and immediately surfaces the ticket in the admin Tickets table and Dashboard KPI counters |
| Threaded Reply Exchange | Support staff or frontend requester submits a reply message with optional file attachments on an existing ticket | Appends a timestamped reply record linked to the ticket ID, tags sender identity (staff vs user), and persists attachment files | Updates the chronological conversation thread in both admin and frontend views so all stakeholders see real-time resolution context |
| Knowledge Base & FAQ Visibility Toggle | Admin enables or disables the FAQ or Knowledge Base toggle buttons on the Ticket Field Settings page | Updates tenant portal feature flags controlling self-service navigation and homepage CTA rendering | Immediately shows or hides the FAQ and Knowledge Base pages and links across the live frontend support portal |
| Bulk Self-Service Content Import | Admin clicks Import on the Knowledge Base or FAQ page and uploads a structured file | Parses batch article/FAQ records, validates titles, descriptions, and category mappings, and inserts entries into the database | Populates multiple KB articles or FAQ entries at once and refreshes the searchable list and public portal help center |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

Support Ticket is your all-in-one solution for managing client inquiries efficiently. It is designed to simplify the handling of support tickets for both your team and your clients. It streamlines the entire process, enabling quick ticket creation, easy access, and prompt responses—ultimately leading to faster issue resolution and improved customer satisfaction. With Support Ticket, you can build a structured and versatile ticketing system where tickets can be categorized, assigned statuses, detailed with descriptions, and include multiple file attachments. A centralized dashboard allows your team to monitor and manage all client interactions effectively, with access available to multiple admins for collaborative support. Clients can easily submit tickets by selecting from FAQs, filling out a simple form, attaching files, and instantly receiving a unique ticket ID. This powerful feature ensures that customer concerns are handled smoothly, helping you build trust and deliver a more effective support experience.

### How to Install the Add-On?

To Set Up the Support Ticket Add-On, you can follow this link: Setup Add-On.

### How To Use The Support Ticket Add-On?

Once you purchase and install the Support Ticket Add-On, go to the sidebar and search for it. You will see many pages there.

#### Dashboard

- When you open the Support Ticket Add-On, the first page you land on is the Dashboard.At the top, you’ll find a quick link to the Tickets page for direct access.
- You’ll also see the ticket categories listed, which clearly show how support queries are grouped.
- Stats like Opened Tickets, Closed Tickets, and Tickets Created This Year are displayed to help you track support performance.
- A section called Tickets by Category gives a visual or list-based view of how tickets are distributed among different categories.

- **UI Screenshot:** `supportticket-dash1.webp` — support ticket dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/supportticket-dash/supportticket-dash1.webp))

#### System Setup


##### Support Categories

- In the System Setup page, you can create two types of categories: Support Categories and Knowledge Base Categories.
- Support Categories are used while creating tickets to classify issues by type or department (e.g., Technical, Billing).

- **UI Screenshot:** `supportticket-dash2.webp` — support ticket dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/supportticket-dash/supportticket-dash2.webp))

##### Knowledge Base Categories

- Knowledge Base Categories are used to organize your articles under suitable sections like Troubleshooting, Guides, etc.
- To create a new category, click the “Create” button at the top of the page. Enter the required details like name and select a color for the category, and save.

- **UI Screenshot:** `supportticket-dash3.webp` — support ticket dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/supportticket-dash/supportticket-dash3.webp))

##### Brand Settings

- Configure your support portal’s brand identity by accessing the Brand Settings page. Upload your logo for the header display and favicon for the browser tab. Enter the title text that will appear as your site title, and add footer text to be displayed at the bottom of the frontend support portal.
- The logo appears in the header of the frontend support portal, the favicon shows in browser tabs, and the title text and footer text are displayed across the site to maintain consistent branding.

- **UI Screenshot:** `supportticket-dash4.webp` — support ticket dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/supportticket-dash/supportticket-dash4.webp))

##### Title Sections

- Customize the main section headings on your support portal homepage by configuring each service area. For the Create Ticket Section, enter the title and description. Configure the Search Ticket Section with its title and description. Set up the Knowledge Base Section title and description. Add title and description for the FAQ Section. Complete the Contact Section with its title and description.
- Each configured title and description appears in its respective section on the frontend support portal homepage, providing clear guidance to users about available services and features.

- **UI Screenshot:** `supportticket-dash5.webp` — support ticket dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/supportticket-dash/supportticket-dash5.webp))

##### CTA Sections

- Create compelling call-to-action sections to promote key features. Configure the Knowledge Base CTA by entering its title and description. Set up the FAQ CTA with its title and description to encourage users to explore self-service options.
- These call-to-action sections are strategically displayed on the frontend support portal to guide users toward the Knowledge Base and FAQ sections for quick problem resolution.

- **UI Screenshot:** `supportticket-dash6.webp` — support ticket dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/supportticket-dash/supportticket-dash6.webp))

##### Quick Links

- Add navigation shortcuts by clicking the “Create” button on the quick links page. Enter the link title, select an icon for visual identification, provide the destination link URL, and set the display order to control positioning.
- Quick links appear as easily accessible navigation shortcuts on the frontend support portal, allowing users to quickly access frequently used pages and features.

- **UI Screenshot:** `supportticket-dash7.webp` — support ticket dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/supportticket-dash/supportticket-dash7.webp))

##### Support Information

- Define your support availability by entering response time expectations and setting opening and closing hours. Add phone support contact information and configure business hours for each day of the week (Monday through Sunday) using the Open/Closed toggle switches to indicate availability.
- Support availability information is displayed in the contact section of the frontend support portal, helping users understand when they can expect assistance and how to reach your team.

- **UI Screenshot:** `supportticket-dash8.webp` — support ticket dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/supportticket-dash/supportticket-dash8.webp))

##### Contact Information

- Enter your company’s complete contact details and business information to help users reach your support team. Include essential contact information such as email addresses, phone numbers, and physical addresses.
- Contact information is prominently displayed on the contact page of the frontend support portal, making it easy for users to get in touch with your support team through their preferred communication channel.

- **UI Screenshot:** `supportticket-dash9.webp` — support ticket dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/supportticket-dash/supportticket-dash9.webp))

##### Custom Pages

- Create additional pages by clicking the “Create” button on the custom pages section. Enter the page title and add content using the content editor. Set the page status to control whether it’s visible on the frontend support portal.
- Custom pages are accessible from the frontend support portal, allowing you to add important information such as Privacy Policy, Terms & Conditions, About Us, or any other custom content your users may need to access.

- **UI Screenshot:** `supportticket-dash10.webp` — support ticket dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/supportticket-dash/supportticket-dash10.webp))

#### Create Tickets Using Copy Link

- On the front end, users can submit a new support ticket through a simple form.
- TThey need to enter the ticket title, describe the issue, select a category, and submit.
- Once submitted, the ticket is created and visible on the admin side under the Tickets page for further action by the support team.
- Also, you can search for a ticket using the email or ticket number by clicking on the copy link.

- **UI Screenshot:** `supportticket-dash11.webp` — support ticket dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/supportticket-dash/supportticket-dash11.webp))

#### Tickets

- TThe Tickets page is used to create, view, edit, and manage all support tickets.
- Click the Create button to raise a new ticket. Add the required details like select account type, Name, email, select category, select status, subject, attachments, and description.
- When you choose the account type custom, you can enter a name and email. When you choose account type staff, client, or vendor, you can get a selection dropdown of staff, client, or vendor, and according to this, you can get an email automatically.
- You can filter tickets by status, such as Open, In Progress, Resolved, or Closed. This helps in narrowing down the list for better management.
- Use the View button to open a ticket and see all the submitted details and previous interactions.
- The Delete button allows you to permanently remove any ticket from the system if it’s no longer needed.
- You’ll also see a Zendesk button on top. If you’ve purchased the Zendesk Add-On, you can sync tickets directly with your Zendesk account.
- Switch between List View and Grid View depending on how you prefer to see the tickets.
- The Edit button opens the ticket in edit mode, where you can not only change ticket details but also find two important options:

- **UI Screenshot:** `supportticket-dash12.webp` — support ticket dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/supportticket-dash/supportticket-dash12.webp))

- **UI Screenshot:** `supportticket-dash13.webp` — support ticket dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/supportticket-dash/supportticket-dash13.webp))

- **UI Screenshot:** `supportticket-dash14.webp` — support ticket dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/supportticket-dash/supportticket-dash14.webp))

#### Knowledge Base

- The Knowledge Base section helps you create helpful articles for your users.
- Click the Create button to add a new article by entering a title, writing the content, and selecting a category.
- Use the Knowledge Category button to quickly access or manage article categories, ensuring everything stays organized.
- The Import button lets you upload multiple articles at once, saving time if you’re moving from another platform or have pre-written content.
- The Delete button allows you to remove any outdated or incorrect articles.
- These articles appear on the front-end, helping users solve their issues without raising a ticket.
- Zendesk Add-On users can also sync knowledge base content with their Zendesk account for unified access.

- **UI Screenshot:** `supportticket-dash15.webp` — support ticket dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/supportticket-dash/supportticket-dash15.webp))

#### FAQ

- FFAQs are used to answer commonly asked questions for your customers.
- Click the Create button to add a new FAQ by entering a title and writing the answer in the description.
- The Import button allows you to bulk upload FAQs if you already have them documented.
- Use the Delete button to remove FAQs that are no longer relevant.
- FAQs are visible on the front end for users to view directly.
- If you are using the Zendesk Add-On, FAQs can also be synced with your Zendesk account for consistent help content across platforms.

- **UI Screenshot:** `supportticket-dash16.webp` — support ticket dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/supportticket-dash/supportticket-dash16.webp))

#### Contacts

- The Contact Us section displays data from users who have sent messages using the contact us form on your website. This helps you manage customer enquiries and communication effectively.
- The list page shows all contact messages with columns like Name, Email, Phone, Subject, and Message You can use ‘delete’ to remove messages from the System.
- These contact messages come from the contact form on your Website Contact Page, where visitors can fill out First Name,Last Name, Email, Subject, and Message fields to send enquiries directly to your backend system.

- **UI Screenshot:** `supportticket-dash17.webp` — support ticket dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/supportticket-dash/supportticket-dash17.webp))

#### Support Ticket Settings

Ticket Fields Settings

- The Ticket Fields Settings allow you to create and manage additional form fields tailored to your specific requirements. These fields help you collect extra information from users beyond the default system fields.
- In this Ticket Field Page, you can see 2 buttons, like FAQ and Knowledge Base. You can enable or disable these buttons as you need. When the FAQ and Knowledge Base button is enabled at the time you copy the link from the dashboard, you can see the FAQ and Knowledge Base otherwise, you can not see the FAQ and Knowledge Base.
- The Ticket Field page displays a tabular list of all existing custom fields along with the following details:

#### Creating a New Ticket Field

To create a new ticket custom field, follow these steps:

- Click the Create button located at the top of the page.
- In this tabular field that appears:

Once all details are entered, submit the form to add the ticket field. It will instantly appear in the list and become available for use in relevant forms.

- **UI Screenshot:** `supportticket-dash18.webp` — support ticket dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/supportticket-dash/supportticket-dash18.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (18 screenshots)

> [!TIP]
> **Visual UX Review:** With 7 product screenshots and 18 documentation screenshots, the module presents a dual-surface UI: a rich back-office console and a standalone branded customer help portal. The admin Dashboard pairs top KPI stat cards (Opened, Closed, Yearly Tickets) with a Tickets by Category breakdown and quick-jump link, while Tickets supports List/Grid views, colored category badges, status filters, and threaded detail pages. System Setup uses tabbed configuration screens for branding, hero titles, CTAs, opening hours, and custom HTML pages, and Ticket Fields uses a tabular custom-field builder with inline width and required controls.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Dashboard | `supportticket-dash1.webp` | support ticket dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/supportticket-dash/supportticket-dash1.webp) |
| 2 | Support Categories | `supportticket-dash2.webp` | support ticket dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/supportticket-dash/supportticket-dash2.webp) |
| 3 | Knowledge Base Categories | `supportticket-dash3.webp` | support ticket dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/supportticket-dash/supportticket-dash3.webp) |
| 4 | Brand Settings | `supportticket-dash4.webp` | support ticket dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/supportticket-dash/supportticket-dash4.webp) |
| 5 | Title Sections | `supportticket-dash5.webp` | support ticket dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/supportticket-dash/supportticket-dash5.webp) |
| 6 | CTA Sections | `supportticket-dash6.webp` | support ticket dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/supportticket-dash/supportticket-dash6.webp) |
| 7 | Quick Links | `supportticket-dash7.webp` | support ticket dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/supportticket-dash/supportticket-dash7.webp) |
| 8 | Support Information | `supportticket-dash8.webp` | support ticket dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/supportticket-dash/supportticket-dash8.webp) |
| 9 | Contact Information | `supportticket-dash9.webp` | support ticket dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/supportticket-dash/supportticket-dash9.webp) |
| 10 | Custom Pages | `supportticket-dash10.webp` | support ticket dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/supportticket-dash/supportticket-dash10.webp) |
| 11 | Create Tickets Using Copy Link | `supportticket-dash11.webp` | support ticket dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/supportticket-dash/supportticket-dash11.webp) |
| 12 | Tickets | `supportticket-dash12.webp` | support ticket dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/supportticket-dash/supportticket-dash12.webp) |
| 13 | Tickets | `supportticket-dash13.webp` | support ticket dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/supportticket-dash/supportticket-dash13.webp) |
| 14 | Tickets | `supportticket-dash14.webp` | support ticket dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/supportticket-dash/supportticket-dash14.webp) |
| 15 | Knowledge Base | `supportticket-dash15.webp` | support ticket dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/supportticket-dash/supportticket-dash15.webp) |
| 16 | FAQ | `supportticket-dash16.webp` | support ticket dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/supportticket-dash/supportticket-dash16.webp) |
| 17 | Contacts | `supportticket-dash17.webp` | support ticket dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/supportticket-dash/supportticket-dash17.webp) |
| 18 | Creating a New Ticket Field | `supportticket-dash18.webp` | support ticket dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/supportticket-dash/supportticket-dash18.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 25 May 2023 | **Last Update:** 06 October 2026
- **Tracked Releases in Master Changelog:** 4
- **v8.3** (September 23rd 2026) [Updated]: Improved responsive UI & RTL in Support Ticket Add-on : Support Ticket Updated
- **v8.2** (September 9th 2026) [Updated]: Improvements in Support Ticket Mobile App : Support Ticket Updated
- **v5.4** (November 20th 2024) [Updated]: Add-on : Support Ticket Updated
- **v1.2** (Jun 23th 2023) [Added]: Add-on : SupportTicket Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Enforce SLA Timers, Priority Tiers, and Auto-Routing Rules

The current flow tracks statuses (Open, In Progress, Resolved, Closed) and displays static Support Information hours, but lacks SLA countdown clocks, business-hours pause logic, and automatic agent assignment by Support Category. Introduce SLA policies tied to the configured opening/closing hours with automated escalation before breach.

### 6.2 [UX & UI] Inline KB/FAQ Deflection Suggestions During Ticket Typing

Although Knowledge Base and FAQ CTAs sit on the portal homepage, users who jump directly to the Create Ticket form via the copyable link bypass self-help. Add real-time keyword search on the ticket Subject input that surfaces matching KB articles and FAQs prior to submission to deflect repetitive queries.

### 6.3 [Security & Compliance] Replace Email+ID Public Lookup with Signed Magic Links and Upload Scanning

Allowing unauthenticated ticket search via email and ticket number risks enumeration or exposure of sensitive attachments if IDs are predictable. Enforce non-sequential UUID/HMAC tokens with short-lived email magic links, strict MIME/size validation, and malware scanning for ticket and reply attachments.

### 6.4 [Architecture & API] Add Bidirectional Email Piping (IMAP/Webhook) and Canned Response Macros

Currently replies happen only via the admin panel or frontend portal link. Implement inbound email-to-ticket parsing with RFC Message-ID threading so replying to a notification email appends directly to the ticket thread, alongside parameterized macro templates for common agent responses.

### 6.5 [Master HRMS Integration] Unify HR Helpdesk Cases with Employee Profiles and Confidential Queue ACLs

When adapting Support Ticket into Master HRMS for internal HR/IT service delivery, bind Staff-type tickets directly to employee department, location, and manager hierarchy, and add restricted confidential queues (e.g., payroll disputes, grievances) hidden from general support agents.
