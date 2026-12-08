# Influencer Marketing — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/influence-marketing-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Influence Marketing – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage influencer campaigns and marketing activities in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/influence-marketing-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=InfluencerMarketing |
| **Documented Sections** | 45 |
| **Documentation Word Count** | 5425 words |
| **Embedded Workflow Screenshots** | 57 images |
| **Cross-Module References** | Account, System Setup, Stripe, PayPal, Assets |
| **Detected UI Actions** | View, Save Changes, Create, Edit, Delete, Search, Send, Submit |

---

## 2. End-to-End Functional Flow Explanation

Admins first configure marketplace storefront themes, social platforms, categories (with colors/icons), and tags under Theme Setup and System Setup. Brands and influencers self-register on the public frontend, auto-populating Manage Brands and Manage Influencers. Brands deposit funds via Stripe or PayPal (recorded in Brand Transactions) and submit marketing campaigns; admins approve Pending campaigns to make them live on the marketplace. Influencers submit rate and platform proposals tracked in Manage Participants, brands approve collaborations and leave reviews upon completion, creator earnings post to Influencer Transactions, and influencers submit payout requests processed by admins in Manage Withdrawal Requests.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Theme & System Setup: Categories, Tags, CMS"] --> B["Self-Service Brand & Influencer Registration"]
  B --> C["Brand Wallet Deposit via Stripe/PayPal"]
  C --> D["Brand Creates Campaign to Admin Approves Live"]
  D --> E["Influencer Applies with Platform & Rate Proposal"]
  E --> F["Brand/Admin Approves Participant & Runs Campaign"]
  F --> G["Campaign Completed to Earnings Credited to Influencer"]
  G --> H["Influencer Requests Withdrawal to Admin Confirms Payout"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Marketplace Onboarding | Brand or Influencer completes public frontend signup and profile configuration | Creates marketplace account, binds selected category/tags, and initializes zero-balance wallet | Account automatically appears in Manage Brands or Manage Influencers list/grid views with an admin Status toggle |
| Brand Funding & Campaign Moderation | Brand deposits funds via Stripe/PayPal and submits a new campaign; Admin clicks Accept or Reject | Records gateway Trx ID credit to brand balance and transitions campaign from Pending to Active or Rejected | Approved campaign publishes immediately to the public marketplace and trending homepage carousel; Rejected campaigns remain hidden |
| Creator Application & Participation | Influencer submits a proposal with platform and rate; Brand approves or rejects application | Generates Participant No linking Campaign, Influencer, Brand, and agreed Amount | Participant row updates to green Approved or red Rejected badge in Manage Participants and updates creator dashboard status |
| Campaign Completion & Earnings Credit | Admin clicks Complete on an Active campaign after deliverables conclude | Finalizes campaign lifecycle and posts earned credit entry to Influencer Transactions | Creator wallet balance increments and green Earned transaction row becomes visible in Influencer Transactions |
| Creator Payout Processing | Influencer submits withdrawal request and Admin verifies bank details and marks request Accepted | Logs payment date, internal processing notes, and debit withdrawal transaction against influencer wallet | Withdrawal badge transitions from yellow Pending to blue Accepted and red Withdrawn entry posts to Influencer Transactions |


### Documented Data Table Schemas
- **Columns:** Name, Color, Icon, Status, and Actions
- **Columns:** Name, Status, and Actions
- **Columns:** Avatar, Name, Email, Phone, Category, Balance, Joined date, Status, and Actions
- **Columns:** Influencer, Campaign, Earned, Withdrawn, Status, Date, and Actions
- **Columns:** Brand Name, Contact Person, Email, Balance, Phone, Joined date, Status, and Actions
- **Columns:** Trx ID, Brand, Amount, Detail, Date, and Actions
- **Columns:** Image, Campaign, Brand, Category, Budget, Duration, Status, and Actions
- **Columns:** Participant No, Campaign, Influencer, Brand, Amount, Status, Created At, and Actions
- **Columns:** Influencer, Amount, Request Date, Payment Date, Status, and Actions
- **Columns:** Influencer, Payment Amount, Notes, and Actions
- **Columns:** Image, Title, Slug, Status, and Actions
- **Columns:** First Name, Last Name, Email, Phone Number, Subject, Created At, and Actions
- **Columns:** Date, Payment Date, Amount, Status, and Actions
- **Columns:** Participant No, Campaign, Brand, Amount, Status, and Actions
- **Columns:** Trx, Transacted date, Earned, Withdrawn, Balance, and Detail


### Documented Lifecycle & Status Transitions
- Status from the respective dropdowns, then click Apply to filter the data or Clear to reset it
- Status from the dropdown, then click Apply to filter the data or Clear to reset it
- Status from the dropdown, then click Apply to filter the data or Clear to reset it
- Status from the dropdown, then click Apply to filter the data or Clear to reset it

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Influence Marketing Add-On is a platform that connects brands with influencers and helps manage influencer marketing activities efficiently. It allows administrators to oversee influencers, brands, campaigns, transactions, and website content from a centralized dashboard. Influencers can register, apply for campaigns, track earnings, and request withdrawals, while brands can create campaigns, deposit funds, and collaborate with influencers. The system also includes customizable frontend sections and analytics tools to support smooth campaign management and platform operation.

### How to Install the Add-On?

To Set Up the Influence Marketing Add-On, you can follow this link: Setup Add-On.

### How to Use the Influence Marketing Add-On?


#### Influencer Marketing Dashboard

- The dashboard provides a complete overview of your influencer marketing platform’s performance through various visual elements and quick access features.
- At the top, you will find a QR code that visitors can scan to directly access the platform’s website, along with a Copy Link button to easily share the website link with others.
- The dashboard displays important summary cards showing Total Blogs, Active Blogs, Total Contacts, and Categories, giving you instant insights into your platform’s key metrics at a glance.
- The Blog Status panel on the left displays a donut chart showing the distribution of blog posts by status, broken down into Active, Inactive, and Featured counts, allowing you to quickly understand the overall health and visibility of your content library.
- The Recent Blogs panel displays the latest blog posts added to the platform, with each entry showing the blog thumbnail, title, publication date, featured status marked with a star icon, and current active status, giving you a quick view of your most recently published content.
- The Quick Actions panel provides shortcut buttons to directly navigate to Manage Blogs, Manage Categories, Manage Tags, and View Contacts, allowing administrators to reach the most frequently used sections of the platform in a single click.
- The Module Statistics panel gives a consolidated numerical summary of all key data points across the platform, including Total Blogs, Categories, Tags, Contacts, Featured Blogs, and This Month’s Contacts, providing a complete snapshot of platform activity in one place.
- The Recent Contacts panel on the right displays the latest enquiries received through the website’s Contact Us form, with each entry showing the contact’s initials, avatar, full name, email address, and submission date, allowing administrators to stay on top of incoming messages without leaving the dashboard.

- **UI Screenshot:** `influencer-marketing1.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing1.webp))

#### Theme Setup


##### Brand Setting

- In the Brand Setting section, you will find fields for Header Logo, Footer Logo, Favicon, Footer Text, and Footer Description. Upload your logo images using the Browse button, enter the footer text and description, and click Save Changes.
- Once saved, the Header Logo will appear as a clickable brand link in the top navigation bar across all pages, the Footer Logo will display in the website footer area, the Favicon will appear as a small icon in the browser tab, and the Footer Text and Footer Description will consistently show at the bottom of every page, creating a complete branded experience throughout the website.

- **UI Screenshot:** `influencer-marketing2.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing2.webp))

##### Banner Section

- In the Banner Section, you will find fields for Banner Title, Banner Description, Banner Image, Buttons, and Statistics Cards. Enter the banner title and description, upload the banner image using the Browse button, add buttons by entering the Button Title and Button Link, and fill in the Statistics Card titles and subtitles. Click Save Changes when done.
- Once saved, the Banner Title and Description will appear as the main headline and supporting text in the homepage hero section, the Banner Image will display as the visual alongside the text, the Buttons will appear as clickable call-to-action buttons beneath the description, and the Statistics Cards will show as highlight numbers below the hero area, giving visitors an immediate snapshot of platform achievements.

- **UI Screenshot:** `influencer-marketing3.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing3.webp))

##### Platform Section

- In the Platform Section, you will find a Title field and a Platforms List. Enter the section title, then add each platform by entering the Platform Name and selecting the corresponding Icon. Use the Add Platform button to include additional platforms and click Save Changes when done.
- Once saved, the section title will appear as the heading of the platform area on the homepage, and each platform you added will display with its name and icon below the hero section, showing visitors all the major social media platforms your service supports.

- **UI Screenshot:** `influencer-marketing4.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing4.webp))

##### How Does It Work?

- In the How Does It Work? Settings, you will find fields for Section Title, a Show Button toggle, Button Title, Button URL, and Steps. Enter the section title, toggle the button on or off as needed, fill in the button title and URL, then add each step by entering the Step Title, selecting an Icon, and writing a Description. Use the Add Step button to include additional steps and click Save Changes when done.
- Once saved, the Section Title will appear as the heading of this area on the homepage, each step will display as a numbered process card with its icon, title, and description, and the action button will appear below the steps if the toggle is enabled, guiding visitors through the platform’s onboarding process in a clear and visual flow.

- **UI Screenshot:** `influencer-marketing5.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing5.webp))

##### CTA Section

- In the CTA Section, you will find fields for CTA Title, CTA Description, a Show Button toggle, Button Text, and Button Link. Enter the title and description for your call-to-action, toggle the button on or off, fill in the button text and its destination link, and click Save Changes.
- Once saved, the CTA Title and Description will appear inside the full-width purple banner section displayed across multiple pages of the website, and the action button will show within the banner if the toggle is enabled, prompting visitors to take the next step, such as starting a free trial or signing up.

- **UI Screenshot:** `influencer-marketing6.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing6.webp))

##### About Us

- In the About Us Settings, you will find fields for Heading, Title, Description, and an Image upload. You can also add About Us Details by entering an Icon, Detail Title, and Description for each point. Below that, the Key Milestone Settings include a Heading, Title, and Description, along with individual Milestones where you enter the Year, Title, and Description for each. Click Save Changes after completing each section.
- Once saved, the About Us Heading, Title, Description, and Image will appear in the story section of the About page, each About Us Detail will display as an icon-based bullet point beside the image, and the Key Milestones section will render as a vertical timeline below, showing visitors your company’s journey and growth year by year.

- **UI Screenshot:** `influencer-marketing7.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing7.webp))

##### Social Links

- In the Social Links section, you will find fields for Platform Icon, Platform Name, and Profile URL for each social channel. Select the platform icon, enter the platform name, and paste the full profile URL. Use the Add Link button to include additional platforms and click Save Changes when done.
- Once saved, each social platform you added will appear as a clickable icon in the website footer across all pages, allowing visitors to easily navigate to your official social media profiles directly from the website.

- **UI Screenshot:** `influencer-marketing8.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing8.webp))

##### FAQ Section

- In the FAQ Section, you will find fields for Title, Subtitle, and Description at the top. Below that, in the FAQs area, add each question by selecting an Icon, entering the Question, and writing the Answer. Use the Add FAQ button to include more questions and click Save Changes when done.
- Once saved, the Title, Subtitle, and Description will appear as the heading area of the FAQ page, and each question and answer pair will display as an expandable accordion item, allowing visitors to quickly find answers to common questions about the platform.

- **UI Screenshot:** `influencer-marketing9.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing9.webp))

##### Testimonial Section

- In the Testimonial Section, you will find fields for Title, Subtitle, and Description at the top. In the Testimonials area, add each testimonial by entering the Client Name, Designation, selecting a Star Rating, uploading a Profile Image, and writing the Comment. Use the Add Testimonial button to include more entries and click Save Changes when done.
- Once saved, the Title, Subtitle, and Description will appear as the heading of the Success Stories section on the homepage, and each testimonial will display as a sliding card showing the client’s photo, name, designation, star rating, and comment, building trust and social proof for new visitors.

- **UI Screenshot:** `influencer-marketing10.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing10.webp))

##### Contact Us Section

- In the Contact Us Section, you will find a Title field along with three information blocks. In Phone Information, enter the title, select a phone icon, enter the phone number, and add a description. In Email Information, enter the title, select a mail icon, enter the email address, and add a description. In Address Information, enter the title, select a map icon, fill in the street address, city, and country, and paste your Google Maps embed iframe code in the Map field. Click Save Changes when done.
- Once saved, the section title will appear as the page heading of the Contact page, and the phone, email, and address blocks will each display as individual contact cards. The Google Maps embed will render as an interactive map beside the contact form, giving visitors all the information they need to get in touch or find your location.

- **UI Screenshot:** `influencer-marketing11.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing11.webp))

##### Custom Page

- To create a new custom page, click the “Create” button on the Custom Pages screen. Enter the page title, provide a URL-friendly slug using only lowercase letters and hyphens, add a short description, and write the full page content using the built-in rich text editor. Toggle the Enable Page Footer option on if you want this page to appear in the footer.
- In the list page, display the list of custom pages, including title, slug, footer, and action. In the action column, you can use the edit option to update the details or the delete option to remove them.
- Once a custom page is created, it will be accessible via its unique URL slug. If the footer option is enabled, it will automatically appear as a clickable link in the Support section of the website footer, allowing visitors to access important legal and policy pages such as Cookie Policy, Terms & Conditions, and Privacy Policy from anywhere on the website.

- **UI Screenshot:** `influencer-marketing12.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing12.webp))

#### System Setup

- The System Setup section allows administrators to configure foundational data used across the platform. It currently includes Categories and Tags, both of which are referenced when creating and filtering influencer profiles and campaigns throughout the website

- To add a new category, click the “Create” button on the Categories page. In the form that opens, enter the Name of the category, select a Color to visually distinguish it, choose an Icon that represents the category type, and optionally add a Description to explain its purpose. Toggle the Status switch to enable or disable the category upon creation, then click Create to save it.
- The Categories list displays all configured categories in a table with columns for Name, Color, Icon, Status, and Actions. The Status toggle allows administrators to quickly activate or deactivate a category directly from the list without opening the edit form.
- Available Actions: use the Edit to update or modify existing data, and Delete to permanently remove the category from the system. Note that categories actively in use should be managed carefully, as changes may affect influencer profiles and campaigns that reference them.
- Once a category is active, it will appear as a selectable filter and a labeled badge across the Influencers page, Campaigns page, and the influencer category section on the homepage, helping visitors browse and discover content creators by niche.

- **UI Screenshot:** `influencer-marketing13.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing13.webp))

##### Tags

- To add a new tag, click the “Create” button on the Tags page. In the form that opens, enter the Name of the tag in the provided field. Toggle the Status switch to enable or disable the tag upon creation, then click Create to save it.
- The Tags list displays all configured tags in a table with columns for Name, Status, and Actions. The Status toggle allows administrators to quickly activate or deactivate a tag directly from the list without opening the edit form.
- Available Actions: use Edit to update or modify existing data, and Delete to permanently remove the tag from the system. Note that tags actively in use should be managed carefully, as changes may affect existing campaign and influencer records that reference them.
- Once a tag is active, it becomes available as a selectable option when creating or editing campaigns and influencer profiles, allowing brands and administrators to organize and filter content more effectively across the platform.

- **UI Screenshot:** `influencer-marketing14.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing14.webp))

#### Manage Influencers

- Influencers register themselves by signing up through the frontend website. Once they complete their registration and set up their profile, their account automatically appears in the Manage Influencers list in the backend for the administrator to review and manage.
- The list displays a table with columns for Avatar, Name, Email, Phone, Category, Balance, Joined date, Status, and Actions. You can search for a specific influencer using the search bar and click Search to find results.
- Click the Filters button to filter by Category or Status from the respective dropdowns, then click Apply to filter the data or Clear to reset it. You can also switch between list and grid view using the view toggle buttons.

- **UI Screenshot:** `influencer-marketing15.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing15.webp))

- In the Actions column, click the View to see the full influencer profile and details. Click Delete to permanently remove the influencer from the system. The Status toggle allows administrators to quickly activate or deactivate an influencer directly from the list without opening the edit form.

- **UI Screenshot:** `influencer-marketing16.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing16.webp))

##### Influencer Transactions

- The Influencer Transactions page provides administrators with a complete overview of all financial activity associated with influencers across the platform. The list displays a table with columns for Influencer, Campaign, Earned, Withdrawn, Status, Date, and Actions.
- You can search for a specific transaction using the search bar and click Search to find results. Click the Filters button to filter transactions by Influencer, Campaign, Type, or Date Range from the respective dropdowns and date picker, then click Apply to filter the data or Clear to reset it.
- In the Actions column, click Delete to permanently remove a transaction record from the system. Each transaction row clearly shows the amount earned in green and the amount withdrawn in red, giving administrators a quick visual summary of each influencer’s financial activity per campaign.
- Note: The Transactions page is accessible directly from the Manage Influencers screen via the Transactions button in the top right corner, allowing administrators to navigate between influencer management and their financial records seamlessly.

- **UI Screenshot:** `influencer-marketing17.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing17.webp))

#### Manage Brands

- Brands register themselves by signing up through the frontend website. Once they complete their registration and set up their brand profile, their account automatically appears in the Manage Brands list in the backend for the administrator to review and manage.
- The list displays a table with columns for Brand Name, Contact Person, Email, Balance, Phone, Joined date, Status, and Actions. You can search for a specific brand using the search bar and click Search to find results.
- Click the Filters button to filter by Status from the dropdown, then click Apply to filter the data or Clear to reset it. You can also switch between list and grid view using the view toggle buttons.

- **UI Screenshot:** `influencer-marketing18.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing18.webp))

- In the Actions column, click the View to see the full brand profile and details. Click Delete to permanently remove the brand from the system. The Status toggle allows administrators to quickly activate or deactivate a brand account directly from the list without opening the edit form.

- **UI Screenshot:** `influencer-marketing19.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing19.webp))

##### Brand Transactions

- The Brand Transactions page provides administrators with a complete overview of all financial activity associated with brands across the platform. The list displays a table with columns for Trx ID, Brand, Amount, Detail, Date, and Actions.
- You can search for a specific transaction using the search bar and click Search to find results. Click the Filters button to filter transactions by Brand, Type, or Date Range from the respective dropdowns and date picker, then click Apply to filter the data or Clear to reset it.
- Each transaction row displays a unique transaction ID, the associated brand name, the deposited amount shown in green, the payment method detail, such as Deposit via Stripe, and the transaction date, giving administrators a clear and organized record of all brand financial activity. In the Actions column, click Delete to permanently remove a transaction record from the system.

- **UI Screenshot:** `influencer-marketing20.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing20.webp))

#### Manage Campaigns

- The Manage Campaigns page gives administrators a complete overview of all campaigns created by brands across the platform. The list displays a table with columns for Image, Campaign, Brand, Category, Budget, Duration, Status, and Actions.
- You can search for a specific campaign using the search bar and click Search to find results. Click the Filters button to filter campaigns by Category, Status, or Payment Type from the respective dropdowns, then click Apply to filter the data or Clear to reset it. You can also switch between list and grid view using the view toggle buttons.
- Each campaign row displays the campaign thumbnail image, name, short description, associated brand, category, total budget, campaign duration dates, and current status. Campaigns can carry one of three statuses (Active, Pending, or Completed), giving administrators a clear picture of where each campaign currently stands.
- In the Actions column, for Pending campaigns, click the checkmark to accept the campaign and make it live, or click the reject to rejected. For Active campaigns, click the Complete icon to manually mark a campaign as completed once the collaboration period has ended.

- **UI Screenshot:** `influencer-marketing21.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing21.webp))

- Click the view to see the full campaign details. Click Delete to permanently remove the campaign from the system.

- **UI Screenshot:** `influencer-marketing22.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing22.webp))

- Once a campaign is accepted and set to Active, it will appear publicly on the Campaigns page of the website, showing the campaign image, title, category badge, supported platforms, date, short description, and budget.

- **UI Screenshot:** `influencer-marketing23.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing23.webp))

- Active campaigns are also featured in the Trending Brand Campaigns slider on the homepage, allowing influencers to browse, discover, and apply for collaboration opportunities directly from the website. Completed campaigns are removed from the active listings, ensuring visitors always see only currently available opportunities.

- **UI Screenshot:** `influencer-marketing24.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing24.webp))

#### Manage Participants

- The Manage Participants page gives administrators a complete overview of all influencer applications and participation records across every campaign on the platform. The list displays a table with columns for Participant No, Campaign, Influencer, Brand, Amount, Status, Created At, and Actions.
- You can search for a specific participant using the search bar and click Search to find results. Click the Filters button to filter participants by Status from the dropdown, then click Apply to filter the data or Clear to reset it.
- Each participant row displays a unique participant number, the campaign the influencer applied to, the influencer’s name, the associated brand, the participation amount, and the current approval status.
- Participants can carry one of two statuses, Approved, shown in green, or Rejected, shown in red, giving administrators a clear and immediate view of each application’s outcome.
- In the Actions column, click Delete to permanently remove a participant record from the system.
- Note: The approval and rejection of participants is managed at the brand level. The admin view provides full visibility across all campaigns and brands, making it easy to monitor participation activity, track amounts, and maintain oversight of the entire influencer-brand collaboration process from a single centralized page.

- **UI Screenshot:** `influencer-marketing25.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing25.webp))

#### Manage Withdrawal Requests

- The Manage Withdrawal Requests page gives administrators a complete overview of all payout requests submitted by influencers across the platform. The list displays a table with columns for Influencer, Amount, Request Date, Payment Date, Status, and Actions.
- You can search for a specific withdrawal request by influencer name using the search bar and clicking Search to find results. Click the Filters button to filter requests by Status from the dropdown, then click Apply to filter the data or Clear to reset it. You can also control how many records appear per page using the per page dropdown.
- Each row displays the influencer’s name and email, the requested withdrawal amount, the date the request was submitted, the payment date once processed, and the current status.
- Withdrawal requests can carry one of two statuses: Pending, shown in yellow for requests awaiting action, and Accepted, shown in blue for requests that have been approved.
- For Pending requests, a Payment icon appears in the Actions column. Click it to open the Add Payment form, where you can review the influencer’s bank details, confirm the Payment Amount, select the Bank Account to process the payout from, and optionally add Notes for record-keeping. Click Add Payment to complete the transaction and update the request status.
- Note: If an influencer has not provided their bank details, the Add Payment form will display a notice saying “No bank details provided.” In this case, the administrator should advise the influencer to update their banking information before the withdrawal can be processed.

- **UI Screenshot:** `influencer-marketing26.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing26.webp))

#### Payout Payments

- The Manage Payout Payments page gives administrators a centralized view of all processed payout payments issued to influencers across the platform. The list displays a table with columns for Influencer, Payment Amount, Notes, and Actions.
- You can search for a specific payout record using the search bar and click Search to find results. Each row displays the influencer’s name and email, the payment amount that was processed, and a notes field referencing the corresponding withdrawal request number, making it easy to trace each payout back to its original withdrawal request.
- In the Actions column, click the Mark Paid to confirm that the payment has been successfully sent to the influencer, updating the payout record accordingly. Click Delete to permanently remove a payout record from the system.
- Note: The Manage Payout Payments page works in direct connection with the Manage Withdrawal Requests page. Once an administrator processes a payment from a withdrawal request, it appears here as a payout record, allowing the team to track the full payment lifecycle, from the influencer’s initial withdrawal request through to the final confirmed payout.

- **UI Screenshot:** `influencer-marketing27.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing27.webp))

#### Manage Blogs

- To create a new blog post, click the “Create” button on the Manage Blogs page. In the form that opens, start by entering the Title of the blog post and a URL Slug using only lowercase letters and hyphens, which becomes the blog post’s unique web address.
- Add an Excerpt as a brief description of the blog post that appears as a preview summary. Enter relevant Tags to help categorize the post for better discoverability. Fill in the SEO fields by entering the Meta Title and Meta Description to improve search engine visibility.
- Write the full blog post content in the Content field using the built-in rich text editor, which supports formatting options such as bold, italic, alignment, lists, blockquotes, and links.
- Upload a Featured Image for the blog post using the Browse button. Toggle Active on to publish the blog post immediately after creation, and toggle Featured on to mark the post as featured, which highlights it with a star icon in the list and gives it priority visibility on the website.

- **UI Screenshot:** `influencer-marketing28.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing28.webp))

- The list page displays all blog posts in a table with columns for Image, Title, Slug, Status, and Actions. Featured blog posts are marked with a star icon next to the title, making them easy to identify at a glance.
- Use the Search bar to find specific blog posts. Click Apply to activate filters or Clear to remove them. Toggle between list and grid view using the view buttons.

- **UI Screenshot:** `influencer-marketing29.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing29.webp))

- In the Actions column, click View to preview the full blog post, Edit to modify the blog’s content or settings, and Delete to permanently remove the blog post from the system. The Status toggle allows administrators to quickly publish or unpublish a blog post directly from the list without opening the edit form.

- **UI Screenshot:** `influencer-marketing30.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing30.webp))

- Once a blog post is published and its status is active, it will appear on the public Blog page of the website, displaying the post thumbnail, publication date, and title with a Read More link. Featured blog posts are also highlighted in the From Our Blog section on the homepage as a scrollable slider, keeping visitors informed with the latest trends, insights, and best practices in influencer marketing.

- **UI Screenshot:** `influencer-marketing31.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing31.webp))

#### Manage Contacts

- The Manage Contacts page gives administrators a complete record of all enquiries and messages submitted through the Contact Us form on the website. The list displays a table with columns for First Name, Last Name, Email, Phone Number, Subject, Created At, and Actions.
- You can search for a specific contact using the search bar and click Search to find results. Click the Filters button to filter contacts by date range using the Start Date and End Date pickers, then click Apply to filter the data or Clear to reset it.
- Each row displays the sender’s first name, last name, email address, phone number, the subject of their message, and the date the enquiry was submitted, giving administrators a clear and organized view of all incoming contact requests.

- **UI Screenshot:** `influencer-marketing32.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing32.webp))

- In the Actions column, click the eye icon to view the full message details submitted by the contact. Click Delete to permanently remove a contact record from the system

- **UI Screenshot:** `influencer-marketing33.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing33.webp))

- Every time a visitor fills in the Contact Us form on the website, entering their first name, last name, email, phone number, subject, and message, and clicks Send Message, their submission is automatically captured and recorded here in the Manage Contacts list, allowing the team to review, respond to, and manage all incoming enquiries from a single centralized location.

- **UI Screenshot:** `influencer-marketing34.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing34.webp))

#### Login & Sign Up


##### Sign In

- To log in to the platform, navigate to the Sign In page and enter your registered Email Address and Password. Click the Sign In button to access your account.

- **UI Screenshot:** `influencer-marketing35.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing35.webp))

- If you have forgotten your password, click the Forgot Password? link to reset it. If you do not have an account yet, click the Sign Up link at the bottom to create a new one.

- **UI Screenshot:** `influencer-marketing36.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing36.webp))

##### Sign Up

- To create a new account, navigate to the Sign Up page and first select your account type by choosing either Influencer or Brand under the “I Am A…” section. Your selection determines the type of profile and dashboard you will have access to after logging in.
- Enter your First Name, Last Name, Email Address, and optionally your Phone number. Create a strong Password of at least 8 characters. The password must include an uppercase letter, a number, and a special character. Re-enter your password in the Confirm Password field to verify it, then click Create Account to complete your registration.
- Once registered, you will be directed to your profile dashboard based on your selected account type. Influencers will see their influencer panel, and brands will see their brand panel.

- **UI Screenshot:** `influencer-marketing37.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing37.webp))

#### Profile Management

- After logging in, each user is taken to their own personalized profile panel based on their account type. The profile header displays the user’s name, account type badge, email address, and a settings icon to manage profile details.

##### What an Influencer Sees After Login

- When an influencer logs in, they can manage their account through five tabs: Dashboard, Withdrawal, Campaigns, Reviews, and Transactions.

##### Dashboard

- The influencer dashboard provides a complete overview of their account performance. The top summary cards display Total Earned, Current Balance, Pending Withdrawal, and Completed Campaigns.
- The Campaign Status panel shows a breakdown of all campaigns by status: All, Pending, Active, Rejected, and Completed, with counts for each. The Recent Activity panel on the right displays the latest notifications, such as new reviews received from brands.

- **UI Screenshot:** `influencer-marketing38.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing38.webp))

##### Withdrawal

- The Withdrawal tab allows influencers to manage their payout requests and view their withdrawal history. The page displays the influencer’s Available Balance at the top, along with a table showing all previous withdrawal requests with columns for Date, Payment Date, Amount, Status, and Actions.
- Withdrawal statuses appear as Accepted in blue or Pending in yellow. For pending requests, the influencer can click the Delete icon to cancel the request.

- **UI Screenshot:** `influencer-marketing39.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing39.webp))

- To submit a new withdrawal request, click the Request Withdrawal button. A pop-up will appear showing the available balance, total earned, and pending withdrawal amounts. Enter the desired Amount and click Submit Request to send the request to the administrator for processing.

- **UI Screenshot:** `influencer-marketing40.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing40.webp))

##### Campaigns

- The Campaigns tab shows all of the influencer’s campaign applications under My Applications. The list displays columns for Participant No, Campaign, Brand, Amount, Status, and Actions. Each application shows its approval status as Approved in green or Rejected in red.

- **UI Screenshot:** `influencer-marketing41.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing41.webp))

- In the Actions column, click the eye icon to view the full Campaign Details, including the campaign name, brand name, visibility, payment type, product type, duration, languages, location, description, review process, approval process, and Do’s & Don’ts. For rejected applications, the influencer can also click Delete to remove the record.

- **UI Screenshot:** `influencer-marketing42.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing42.webp))

- To apply for a new campaign, browse the public Campaigns page, open a campaign, and click Apply for This Campaign. A pop-up will appear where the influencer selects the Platform, enters their proposed Amount, and writes a Message / Proposal. Click Submit Application to send the application to the brand for review.

- **UI Screenshot:** `influencer-marketing43.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing43.webp))

##### Reviews

- The Reviews tab displays all feedback received from brands the influencer has collaborated with. Each entry shows the brand’s avatar, name, star Rating, written Review comment, and submission Date, helping influencers track their reputation and understand how brands perceive their work.

- **UI Screenshot:** `influencer-marketing44.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing44.webp))

##### Transactions

- The Transactions tab gives influencers a full record of all their earnings and withdrawals. The list displays columns for Trx, Transacted date, Earned, Withdrawn, Balance, and Detail.
- Each row shows the transaction ID, date, amount earned in green, amount withdrawn in red, resulting balance, and a detail note such as “Campaign job completed.”

- **UI Screenshot:** `influencer-marketing45.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing45.webp))

##### What a Brand Sees After Login

- When a brand logs in, they can manage their account through six tabs: Dashboard, Deposit, Campaigns, Reviews, Favorites, and Transactions.

##### Dashboard

- The brand dashboard provides a complete overview of their marketing activity. The top summary cards display Total Deposit, Current Balance, Total Spending, and Total Hired. The Campaign Status panel shows a breakdown of all campaigns by status (All, Pending, Running, Rejected, and Completed). The Recent Activity panel displays the latest notifications, such as confirmed deposits and influencers added to favorites.

- **UI Screenshot:** `influencer-marketing46.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing46.webp))

##### Deposit

- The Deposit tab allows brands to add funds to their account to finance campaigns. Select a Payment Method, either Stripe or PayPal, enter the desired Amount, and click Deposit to complete the transaction. The deposited amount will be reflected in the brand’s current balance.

- **UI Screenshot:** `influencer-marketing47.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing47.webp))

##### Campaigns

- The Campaigns tab shows all campaigns created by the brand, displaying the campaign name, short description, budget, duration dates, current status, and action options. Campaigns carry statuses of Active, Pending, or Completed.

- **UI Screenshot:** `influencer-marketing48.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing48.webp))

- In the Actions column, click the participants icon with a count badge to view all influencer applications for that campaign. Click Edit to modify campaign details. Click Delete to permanently remove the campaign.

- **UI Screenshot:** `influencer-marketing49.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing49.webp))

- To create a new campaign, click the “Create” button. The process is divided into five steps:
- Step 1 — Basic: Select Campaign Visibility as Public or Invite-Only and Payment Type as Paid or Free Giveaway. Enter the Campaign Name, Target Audience, select Target Platforms, choose Product Type, whether you will Send Product, and enter the Product Value.

- **UI Screenshot:** `influencer-marketing50.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing50.webp))

- Step 2 — Content: Define deliverables for each selected platform. For Facebook and Instagram, select the Media Format, Placement, and Quantity. For YouTube, select the Video Type and Quantity. Click Next to proceed.

- **UI Screenshot:** `influencer-marketing51.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing51.webp))

- Step 3 — Overview: Write a Campaign Overview describing the vision and goals. Fill in the Review Process and Approval Criteria. Select whether the Influencer or Brand / Self will create the content. Add Do’s & Don’ts guidelines, paste Reference Links, select Deliverable Tags, and upload a Campaign Thumbnail. Click Next to proceed.

- **UI Screenshot:** `influencer-marketing52.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing52.webp))

- Step 4 — Targeting: Select the Category, set the number of Influencers Needed, choose Influencer Gender preference, define Follower Range Targets per platform, add Required Languages, Target Locations, and describe the Preferred Content Type / Experience. Click Next to proceed

- **UI Screenshot:** `influencer-marketing53.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing53.webp))

- Step 5 — Budget: Enter the Total Campaign Budget and set the Per Influencer Range with minimum and maximum amounts. Set the Start Date and Expiry Date. Optionally upload Attachments such as briefs or extra assets. Click Create to submit the campaign for admin review and approval.

- **UI Screenshot:** `influencer-marketing54.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing54.webp))

##### Reviews

- The Reviews tab allows brands to view all feedback they have given to influencers they have collaborated with, providing a record of past ratings and comments organized by influencer name, rating, and date.

- **UI Screenshot:** `influencer-marketing55.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing55.webp))

##### Favorites

- The Favorites tab allows brands to save and manage a list of preferred influencers they have bookmarked for future campaigns, making it easy to quickly identify and reach out to top creators they wish to collaborate with.

- **UI Screenshot:** `influencer-marketing56.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing56.webp))

##### Transactions

- The Transactions tab gives brands a full record of all their financial activity on the platform, including deposit history, campaign spending, and balance changes, allowing the brand to track how their budget is being allocated across all influencer collaborations.

- **UI Screenshot:** `influencer-marketing57.webp` — Influence Marketing ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing57.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (57 screenshots)

> [!TIP]
> **Visual UX Review:** With 21 product screenshots and 57 documentation screenshots, this is one of the largest dual-portal modules in the batch, featuring a polished modern SaaS marketplace frontend (purple CTA banners, icon-driven category badges, list/grid view toggles, green earned vs. red withdrawn ledger highlights, and RTL support added in v8.3). Notably, the admin dashboard documentation still contains mismatched blog-template copy ('Total Blogs, Active Blogs, Blog Status donut chart'), signaling a UI/documentation template leakage that must be verified and aligned with real campaign/wallet KPIs.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Influencer Marketing Dashboard | `influencer-marketing1.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing1.webp) |
| 2 | Brand Setting | `influencer-marketing2.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing2.webp) |
| 3 | Banner Section | `influencer-marketing3.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing3.webp) |
| 4 | Platform Section | `influencer-marketing4.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing4.webp) |
| 5 | How Does It Work? | `influencer-marketing5.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing5.webp) |
| 6 | CTA Section | `influencer-marketing6.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing6.webp) |
| 7 | About Us | `influencer-marketing7.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing7.webp) |
| 8 | Social Links | `influencer-marketing8.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing8.webp) |
| 9 | FAQ Section | `influencer-marketing9.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing9.webp) |
| 10 | Testimonial Section | `influencer-marketing10.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing10.webp) |
| 11 | Contact Us Section | `influencer-marketing11.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing11.webp) |
| 12 | Custom Page | `influencer-marketing12.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing12.webp) |
| 13 | System Setup | `influencer-marketing13.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing13.webp) |
| 14 | Tags | `influencer-marketing14.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing14.webp) |
| 15 | Manage Influencers | `influencer-marketing15.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing15.webp) |
| 16 | Manage Influencers | `influencer-marketing16.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing16.webp) |
| 17 | Influencer Transactions | `influencer-marketing17.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing17.webp) |
| 18 | Manage Brands | `influencer-marketing18.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing18.webp) |
| 19 | Manage Brands | `influencer-marketing19.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing19.webp) |
| 20 | Brand Transactions | `influencer-marketing20.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing20.webp) |
| 21 | Manage Campaigns | `influencer-marketing21.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing21.webp) |
| 22 | Manage Campaigns | `influencer-marketing22.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing22.webp) |
| 23 | Manage Campaigns | `influencer-marketing23.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing23.webp) |
| 24 | Manage Campaigns | `influencer-marketing24.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing24.webp) |
| 25 | Manage Participants | `influencer-marketing25.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing25.webp) |
| 26 | Manage Withdrawal Requests | `influencer-marketing26.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing26.webp) |
| 27 | Payout Payments | `influencer-marketing27.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing27.webp) |
| 28 | Manage Blogs | `influencer-marketing28.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing28.webp) |
| 29 | Manage Blogs | `influencer-marketing29.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing29.webp) |
| 30 | Manage Blogs | `influencer-marketing30.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing30.webp) |
| 31 | Manage Blogs | `influencer-marketing31.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing31.webp) |
| 32 | Manage Contacts | `influencer-marketing32.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing32.webp) |
| 33 | Manage Contacts | `influencer-marketing33.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing33.webp) |
| 34 | Manage Contacts | `influencer-marketing34.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing34.webp) |
| 35 | Sign In | `influencer-marketing35.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing35.webp) |
| 36 | Sign In | `influencer-marketing36.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing36.webp) |
| 37 | Sign Up | `influencer-marketing37.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing37.webp) |
| 38 | Dashboard | `influencer-marketing38.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing38.webp) |
| 39 | Withdrawal | `influencer-marketing39.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing39.webp) |
| 40 | Withdrawal | `influencer-marketing40.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing40.webp) |
| 41 | Campaigns | `influencer-marketing41.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing41.webp) |
| 42 | Campaigns | `influencer-marketing42.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing42.webp) |
| 43 | Campaigns | `influencer-marketing43.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing43.webp) |
| 44 | Reviews | `influencer-marketing44.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing44.webp) |
| 45 | Transactions | `influencer-marketing45.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing45.webp) |
| 46 | Dashboard | `influencer-marketing46.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing46.webp) |
| 47 | Deposit | `influencer-marketing47.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing47.webp) |
| 48 | Campaigns | `influencer-marketing48.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing48.webp) |
| 49 | Campaigns | `influencer-marketing49.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing49.webp) |
| 50 | Campaigns | `influencer-marketing50.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing50.webp) |
| 51 | Campaigns | `influencer-marketing51.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing51.webp) |
| 52 | Campaigns | `influencer-marketing52.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing52.webp) |
| 53 | Campaigns | `influencer-marketing53.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing53.webp) |
| 54 | Campaigns | `influencer-marketing54.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing54.webp) |
| 55 | Reviews | `influencer-marketing55.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing55.webp) |
| 56 | Favorites | `influencer-marketing56.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing56.webp) |
| 57 | Transactions | `influencer-marketing57.webp` | Influence Marketing | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/influencer-marketing/influencer-marketing57.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 10 July 2025 | **Last Update:** 24 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.3** (September 23rd 2026) [Updated]: Improved responsive UI & RTL in Influencer Marketing Add-on : Influencer Marketing Updated
- **v7.2** (March 19th 2026) [Updated]: Add-on : Influencer Marketing Center Updated
- **v6.5** (July 14th 2025) [Added]: Add-on : Influencer Marketing Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Deliverable Proof Submission & Escrow Milestone Release

Add a campaign deliverable submission step (draft URL, live post link, engagement screenshots) where Brand approval automatically releases escrowed funds from Brand balance to Influencer wallet instead of relying on manual admin Complete clicks.

### 6.2 [Security & Compliance] Immutable Double-Entry Wallet Ledger (Remove Transaction Delete)

Remove the Delete action on Influencer Transactions and Brand Transactions, replacing it with immutable reversal/adjustment journal entries, plus collect creator tax compliance data (W-9/1099/VAT/TDS) before enabling withdrawals.

### 6.3 [Architecture & API] Automated Social Graph & Campaign ROI Verification APIs

Integrate Instagram Graph, TikTok Creator, and YouTube Data APIs to verify authentic follower counts, audience demographics, and real-time post views/CTR during influencer vetting and post-campaign ROI reporting.

### 6.4 [UX & UI] Marketplace KPI Dashboard Replacement & In-App Negotiation Chat

Replace the mismatched blog-metric widgets documented on the admin dashboard with real GMV, active escrow balance, pending payout liability, and campaign fill-rate KPIs, and add threaded brand-influencer brief negotiation messaging.

### 6.5 [Master HRMS Integration] External Creator Vendor Onboarding & Marketing Budget Cost-Center Sync

Synchronize approved influencers as external contractors/vendors in Master HRMS & Accounting so campaign payouts map to Marketing department cost centers and automated compliance withholding schedules.
