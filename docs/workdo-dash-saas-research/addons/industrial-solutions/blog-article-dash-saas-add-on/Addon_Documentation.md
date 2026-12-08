# Blog & Article — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/blog-article-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Blog & Article – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to create and manage blogs and articles in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/blog-article-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=BlogAndArticle |
| **Documented Sections** | 29 |
| **Documentation Word Count** | 3632 words |
| **Embedded Workflow Screenshots** | 36 images |
| **Cross-Module References** | Account, System Setup |
| **Detected UI Actions** | View, Save Changes, Create, Edit, Delete, Approve, Reject, Send, Submit |

---

## 2. End-to-End Functional Flow Explanation

Setup begins in Theme Setup to configure website branding, rotating hero banners, page descriptions, About Us story/team/values, Contact Us details, social links, and custom pages, followed by System Setup to activate Topics, Categories, and Content Types and onboarding active writers in Manage Authors. Editorial workflows operate in Manage Blogs & Articles through a two-step Basic Details and SEO Meta Details builder (choosing Blog or Article, Topic, Category, Content Type, tags, image/video, Post Status, and Approval Status) and in Manage Questions for curated Q&A discussions. On the live portal, anonymous visitors browse topic/category filters, read Q&A threads, submit Contact Us messages (captured in Manage Contact Us), or subscribe to the Stay in Touch newsletter (captured in Manage Subscribers), while authenticated members sign in via the built-in Authentication System to publish posts, post threaded answers, like, and bookmark content—all monitored via the Dashboard and backend User tracking.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Configure Theme Setup, Taxonomies & Active Authors"] --> B["Author Blog/Article (Basic + SEO Meta Steps)"]
  B --> C{"Approval & Display Review"}
  C -->|"Approved & Published"| D["Publish Live to Branded Content Portal"]
  C -->|"Draft / Rejected"| E["Return to Editorial Queue"]
  D --> F["Visitors Browse, Subscribe & Submit Contact Forms"]
  D --> G["Signed-In Users Post Q&A Answers, Likes & Saves"]
  G --> H["Track Top Likes/Views & Moderate via Dashboard"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Taxonomy & Author Visibility Filtering | Admin toggles Is Active on Topics, Categories, Content Types, or Authors in System Setup / Manage Authors | Evaluates active status flags when hydrating public sidebar widgets, filter dropdowns, and post attribution cards | Displays only active topics in the Popular Topics sidebar, active categories/content types in filter menus, and active authors on published post cards |
| Two-Step Editorial Publishing & Curation | Editor completes Basic Details and Meta Details for a Blog/Article, sets Post Status/Approval Status, or toggles Show on Display | Saves rich text, tags, SEO meta tags, social links, and approval/display visibility states | Publishes approved posts to the live Blog or Article listings and highlights Show on Display items in featured/popular portal slots |
| Authenticated Reader Engagement | Registered user signs in (or completes Forgot Password reset) and submits a Question, threaded Answer reply, Like, or Save | Authenticates session credentials, stores threaded reply hierarchy or engagement counter increment, and logs activity against the backend User profile | Updates real-time Likes and Views counters on the post/question and refreshes Dashboard Highest Liked Blogs & Articles rankings |
| Lead & Newsletter Audience Capture | Visitor submits the Contact Us form or enters an email in the site-wide Stay in Touch newsletter bar | Validates contact payload or email address and inserts a read-only audit row into backend tables | Displays incoming records in view-only Manage Contact Us (View/Delete) and Manage Subscribers (Email, Subscribed At, Delete) lists |
| Multi-Facet Content Filtering | Administrator applies Topic, Category, Status, or Approval Status filters and clicks Apply or Clear | Executes compound query predicates across content records | Narrows Blogs & Articles, Questions, or Authors lists accurately with instant reset via Clear |


### Documented Data Table Schemas
- **Columns:** Title, Type (Blog or Article), Author, Topic, Likes, Views, and Date, allowing you to quickly identify which content is resonating most with your audience
- **Columns:** Question, Author, Topic, Likes, Views, and Date, giving you a quick view of the most engaging discussions happening in your community
- **Columns:** Name, Is Active, and Action
- **Columns:** Name, Is Active, and Action
- **Columns:** Name, Is Active, and Action
- **Columns:** Image, Title, Topic, Category, Type, Post Status, Approval Status, Show on Display, and Actions
- **Columns:** Name, Topic Name, Show on Display, and Actions
- **Columns:** Image, Name, Email, Phone Number, Is Active, and Actions
- **Columns:** First Name, Last Name, Email, Subject, Date, and Actions
- **Columns:** Email, Subscribed At, and Actions


### Documented Lifecycle & Status Transitions
- Status from the respective dropdowns, then click Apply to filter the data or Clear to reset it
- status from the respective dropdowns, then click Apply to filter the data or Clear to reset it
- status from the dropdown, then click Apply to filter the data or Clear to reset it

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

This Add-On provides essential tools to manage and customize your website, including branding, content, and user engagement. You can upload logos, set footer text, and personalize the admin dashboard. It allows for easy creation and management of blogs, articles, and questions, along with organizing content by Topics, Categories, and Content Types. The About Us section highlights your team and values, while the Contact page displays contact details and integrates a Google map. Social media links are easily added, and the dashboard provides insights into content performance and engagement, ensuring a fully customized and efficient website experience.

### How To Install The Add-On?

To Set Up the Blog and Article Management Add-On, you can follow this link: Setup Add-On.

### How To Use The BlogAndArticle Management Add-On?


#### Blog & Article Dashboard

- The dashboard provides a complete overview of your Blog & Article platform’s performance through various summary cards, content insights, and quick access features.
- At the top, you’ll find a Welcome Card displaying your dashboard title and description, along with a QR Code that visitors can scan to directly access your website, and a Copy Link button to quickly share your website link.
- The dashboard displays important summary cards showing Total Blogs, Total Articles, Total Questions, and Total Authors, giving you instant insights into your platform’s content and contributor metrics at a glance.
- The Highest Liked Blogs & Articles table displays the top-performing blog posts and articles with columns for Title, Type (Blog or Article), Author, Topic, Likes, Views, and Date, allowing you to quickly identify which content is resonating most with your audience. Click View All to see the complete list.
- The Highest Liked Questions table displays the most popular questions on the platform with columns for Question, Author, Topic, Likes, Views, and Date, giving you a quick view of the most engaging discussions happening in your community. Click View All to see the complete list.
- At the bottom, the dashboard displays four additional summary cards showing Total Views (all content views across the platform), Active Authors (currently active contributors), Total Subscribers (newsletter subscribers), and Contact Messages (total messages received), giving you a full picture of your platform’s reach and engagement at a glance.

- **UI Screenshot:** `blog-article-dash1.webp` — Blog And Article ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash1.webp))

#### Theme Setup


##### Brand Settings

- In the Brand Settings section, click the Browse button to upload your Header Logo. Click the next Browse button to upload your Footer Logo. Click the third Browse button to upload your Favicon.
- Enter your Title Text, your website’s name, or brand name. Enter your Footer Text, the copyright line shown at the bottom of every page. Enter your Footer Heading, a short heading for the footer area. Enter your Footer Description, a brief line describing your platform.
- In the Dashboard Welcome Card section, enter the Card Title and Card Description; these are the welcome message and description shown inside your admin dashboard. Enter the Button Text and select the Button Icon for the dashboard button. Click Save Changes.
- The website displays the Header Logo in the top navigation bar on every page. The Footer Logo, Footer Heading, and Footer Description are displayed in the footer section at the bottom of every page. The Favicon is displayed on the browser tab. The Footer Text is displayed as the copyright line at the very bottom of the footer. The Card Title, Card Description, and Button are displayed inside the admin dashboard welcome area.

- **UI Screenshot:** `blog-article-dash2.webp` — Blog And Article ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash2.webp))

##### Banner Section

- In the Banner Section, click “Add Banner” to create a new banner item. Each banner includes enter the Title, Description, and Click Browse to upload the Banner Image for that slide. You can add multiple banners and remove any existing ones using the delete icon. Once all details are filled in, click Save Changes.

- **UI Screenshot:** `blog-article-dash3.webp` — Blog And Article ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash3.webp))

- The website displays all banners as a rotating hero slider at the top of the homepage. Each slide displays the Banner Image as the visual, the Title as the main heading, and the Description as the supporting text below it.

- **UI Screenshot:** `blog-article-dash4.webp` — Blog And Article ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash4.webp))

##### Home Page Setting

- In the Home Page Setting section, enter the Latest Blog Section Description. Enter the Counter Section Description. Enter the Featured Article Section Description. Enter the Popular Question Section Description. Enter the Newsletter Section Description. Click Save Changes.
- Once saved, each description will appear as the supporting subtitle text directly below the section heading on your website’s homepage. The Latest Blog Section description appears under “Latest Blog Posts,” the Counter Section description displays under “By the Numbers,” the Featured Article Section description shows under “Expert Articles & Insights,” the Popular Question Section description appears under “Popular Questions,” and the Newsletter Section description displays in the “Stay in Touch” area.

- **UI Screenshot:** `blog-article-dash5.webp` — Blog And Article ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash5.webp))

##### Social Links

- In the Social Links section, for each item, select the Social Media Icon from the icon search field. Enter the Social Media Name. Enter the Social Media Link. Click ” Add Social Link” to add more platforms and the delete to remove any. Click Save Changes.
- Once saved, all your social media icons will appear as clickable icon buttons in the website footer, on the Contact page, and anywhere social links are displayed, allowing visitors to reach your social profiles directly from your website.

- **UI Screenshot:** `blog-article-dash6.webp` — Blog And Article ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash6.webp))

##### Page Setting

- In the Page Setting section, you will find description fields for three pages: Blog Page Setting (Heading Description and Related Blog Description), Article Page Setting (Heading Description and Related Articles Description), and Question Page Setting (Heading Description and Popular Questions Description). Enter the relevant text for each field and click Save Changes.
- Once saved, the Heading Descriptions will appear as the subtitle text below the main heading banner on each respective page (Blogs, Articles, and Questions). The Related Blog Description will display in the “Related Blog Posts” section at the bottom of the Blogs page, the Related Articles Description will appear in the “Related Article Posts” section, and the Popular Questions Description will show under the “Popular Questions” section on the Questions page.

- **UI Screenshot:** `blog-article-dash7.webp` — Blog And Article ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash7.webp))

##### About Us

- In the About Us section, enter the Description. Click Browse to upload the About Us Image. In Our Story, for each item select an Icon, enter a Title, and enter a Description. Click “Add Story” to add more items.
- In Our Team, enter the Team Description. For each member, enter their Name, Designation, Location, upload their Image, and enter a short Description. Click “Add Team Member” for more.
- In Mission & Vision, enter the section Description. For each item, select an Icon, enter a Title and Description. Click “Add Item” for more. In Values, enter the section Description. For each value, select an Icon, enter a Title and Description. Click “Add Value” for more. Click Save Changes.

- **UI Screenshot:** `blog-article-dash8.webp` — Blog And Article ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash8.webp))

- Once saved, the About Us Description and Image will appear in the “Our Journey” section at the top of the About page. Your Story items will display as a timeline of milestones below it. Team members will appear in the “Meet Our Team” section with their photo, name, designation, and location. Mission & Vision items will show in the “What This Means for You” block, and your Values will display in the “Our Core Values” section, building a complete and professional About page for your platform.

- **UI Screenshot:** `blog-article-dash9.webp` — Blog And Article ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash9.webp))

##### Contact Us

- In the Contact Us section, under Phone Information, enter the Title, select the Icon, and enter your Phone Number with country code. Under Email Information, enter the Title, select the Icon, and enter your Email Address.
- Under Address Information, enter the Title, select the Icon, enter your Street Address, City, Country, and Pincode. In the Map field, paste your Google Maps iframe embed code. Click Save Changes.
- Once saved, your phone number, email address, and physical address will appear in the “Quick Contact” sidebar on the Contact page, each accompanied by its respective icon and title. The embedded Google Map will display directly below the contact form, helping visitors easily locate and reach you.

- **UI Screenshot:** `blog-article-dash10.webp` — Blog And Article ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash10.webp))

##### Custom Pages

- In the Custom Pages section, click the “create” button to create a new page. Enter the Title, the page name. Enter the URL Slug, the page web address, using only lowercase letters and hyphens. Enter the Description, a short subtitle for the page. Write the full Contents using the rich text editor. Toggle “Enable Page Footer” on if you want the footer to show on this page. Click Create. To edit an existing page, click the edit in the Action column.

- **UI Screenshot:** `blog-article-dash11.webp` — Blog And Article ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash11.webp))

- Once saved, your custom page will be accessible via its unique URL slug and will appear as a link in the website footer if “Show in Footer” is enabled. The page title displays as a banner heading, the description shows as a subtitle, and the full content renders in a clean, styled layout, just like the Privacy Policy and Terms & Conditions pages visible on the frontend.

- **UI Screenshot:** `blog-article-dash12.webp` — Blog And Article ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash12.webp))

#### System Setup

- The System Setup section allows administrators to configure foundational data used across the platform. It includes Topics, Categories, and Content Type, which are referenced when creating and filtering blog posts, articles, and questions throughout the website.

##### Topics

- To add a new topic, click the “Create” button on the Topics page. In the form that opens, enter the Name of the topic in the provided field. Toggle the Is Active switch to enable or disable the topic upon creation. Click Create to save.
- The Topics list displays all configured topics in a table with columns for Name, Is Active, and Action. The Is Active status shows whether the topic is currently active (Yes) or inactive (No). Available Actions: use Edit to update or modify an existing topic, and Delete to permanently remove the topic from the system.
- The website displays all active topics in the Popular Topics sidebar on the Blogs, Articles, and Questions pages. Visitors can click any topic to filter and browse content under that specific topic.

- **UI Screenshot:** `blog-article-dash13.webp` — Blog And Article ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash13.webp))

- To add a new category, click the “Create” button on the Categories page. In the form that opens, enter the Name of the category in the provided field. Toggle the Is Active switch to enable or disable the category upon creation. Click Create to save.
- The Categories list displays all configured categories in a table with columns for Name, Is Active, and Action. The Is Active status shows whether the category is currently active (Yes) or inactive (No). Available Actions: use Edit to update or modify an existing category, and Delete to permanently remove the category from the system.
- The website displays all active categories in the Category filter dropdown on the Blogs, Articles, and Questions pages. Visitors can use this filter to narrow down content by a specific category.

- **UI Screenshot:** `blog-article-dash14.webp` — Blog And Article ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash14.webp))

##### Content Type

- To add a new content type, click the “Create” button on the Content Type page. In the form that opens, enter the Name of the content type in the provided field. Toggle the Is Active switch to enable or disable the content type upon creation. Click Create to save.
- The Content Type list displays all configured content types in a table with columns for Name, Is Active, and Action. The Is Active status shows whether the content type is currently active (Yes) or inactive (No). Available Actions: use Edit to update or modify an existing content type, and Delete to permanently remove the content type from the system.
- The website displays all active content types in the Content Type filter dropdown on the Blogs and Articles pages. Visitors can use this filter to find specific types of content, such as How-To, E-book, Podcast, Video, and more.

- **UI Screenshot:** `blog-article-dash15.webp` — Blog And Article ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash15.webp))

#### Blogs & Articles

- To create a new blog or article, click the “Create” button on the Manage Blogs & Articles page. The creation form is divided into two steps, Basic Details and Meta Details, shown as tabs at the top of the page.
- In Step 1 (Basic Details), select the Type from the dropdown, either Blog or Article. Enter the Title of your post. Select the Topic and Category from their respective dropdowns. Enter a Video URL if the post includes a video.
- Select the Content Type from the dropdown. Enter Tags by typing each tag and pressing Enter. Set the Post Status, either Draft or Published. Check the Show on Display toggle to control whether the post is visible on the website. Write the full post content in the Description rich text editor.
- Click Browse to upload the Image for the post. In the Social Links section, select the Icon, enter the Name, and paste the Link URL for each social link. Click “+ Add Social Link” to add more. Click Next to proceed.

- **UI Screenshot:** `blog-article-dash16.webp` — Blog And Article ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash16.webp))

- In Step 2 (Meta Details), enter the Meta Title, the SEO title for the post. Enter the Meta Keyword, the keywords used for search engine optimization. Enter the Meta Description, a short summary of the post for search engines. Click Create to publish the post or Previous to go back and make changes

- **UI Screenshot:** `blog-article-dash17.webp` — Blog And Article ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash17.webp))

- The list page displays a table with columns for Image, Title, Topic, Category, Type, Post Status, Approval Status, Show on Display, and Actions. You can search for a specific post using the search bar. You can also switch between list view and grid view using the view toggle buttons.
- Click the Filters button to filter by Type, Topic, Category, Post Status, or Approval Status from the respective dropdowns, then click Apply to filter the data or Clear to reset it.
- In the Action column, click the Approve to approve a pending post and make it live on the website. Click the Reject to reject a post that does not meet your content standards. Click View to see the full post details.
- Click Edit to modify the post content. Click Delete to permanently remove the post. The Show on Display dropdown can also be toggled directly from the list to quickly show or hide a post on the website without opening the edit form.

- **UI Screenshot:** `blog-article-dash18.webp` — Blog And Article ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash18.webp))

- The website displays all Published and Approved posts on the Blogs or Articles page, depending on the Type selected. Each post is displayed with its Image, Title, Description preview, Author name, Views count, and Date. Posts with Show on Display set to Yes are also featured in the Related Blog Posts or Related Article Posts sections across the website.

- **UI Screenshot:** `blog-article-dash19.webp` — Blog And Article ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash19.webp))

- **UI Screenshot:** `blog-article-dash20.webp` — Blog And Article ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash20.webp))

#### Manage Questions

- To create a new question, click the “Create” button on the Manage Questions page. In the form that opens, select the Topic from the dropdown. Enter the Name. Write the full question details in the Description rich text editor.
- Optionally enter the Meta Title, Meta Keyword, and Meta Description for SEO purposes. Toggle Show on Display on if you want the question to appear in the Popular Questions section on the website. Click Create to save.

- **UI Screenshot:** `blog-article-dash21.webp` — Blog And Article ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash21.webp))

- The list page displays a table with columns for Name, Topic Name, Show on Display, and Actions. You can search for a specific question using the search bar. Click the Filters button to filter by Topic or Show on Display status from the respective dropdowns, then click Apply to filter the data or Clear to reset it.
- Click View to see the full question details. Click Edit to modify the question. Click Delete to permanently remove the question. The Show on Display dropdown can also be toggled directly from the list to quickly show or hide a question on the website without opening the edit form.

- **UI Screenshot:** `blog-article-dash22.webp` — Blog And Article ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash22.webp))

- In the Action column, click the Answers to open the Question Answers page, where you can view all answers submitted for that question, add a new answer using the “Add an answer…” field, and click Post Answer to submit it. Each existing answer can be replied to, edited, or deleted using the Reply, Edit, and Delete options.

- **UI Screenshot:** `blog-article-dash23.webp` — Blog And Article ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash23.webp))

- The website displays all questions on the Questions page, showing the question title, a short description preview, answer count, and date. Questions with Show on Display set to Yes are also featured in the Popular Questions section on the homepage and at the bottom of the Questions page.

- **UI Screenshot:** `blog-article-dash24.webp` — Blog And Article ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash24.webp))

- When a visitor clicks on any question, the website displays the Question Detail page showing the full question title, topic tag, author name, date, full description, Like, Unlike, Save buttons, and total views count. Below the question, all existing answers are displayed with each answer showing the author name, date, Like, Unlike, Reply, and Save options. Replies to each answer are displayed in a nested thread below it. At the bottom of the page, visitors can write their own answer in the “Your Answer” field and click Post Answer to submit — visitors must be signed in to post an answer.

- **UI Screenshot:** `blog-article-dash25.webp` — Blog And Article ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash25.webp))

#### Manage Authors

- To create a new author, click the “Create” button on the Manage Authors page. In the form that opens, enter the Name and Email of the author. Enter the Phone Number with the country code. Enter the Password for the author’s account. Click Browse to upload the Profile Image.
- Toggle the Is Active switch to set the author as Active or Inactive upon creation. In the Social Links section, select the Icon, enter the Name, and paste the Link URL for each social link. Click “Add Social Link” to add more. Click Create to save.

- **UI Screenshot:** `blog-article-dash26.webp` — Blog And Article ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash26.webp))

- The list page displays a table with columns for Image, Name, Email, Phone Number, Is Active, and Actions. You can search for a specific author using the search bar. You can also switch between list view and grid view using the view toggle buttons.
- Click the Filters button to filter by Is Active status from the dropdown, then click Apply to filter the data or Clear to reset it.
- In the Action column, click View to see the full author profile details. Click Edit to modify the author’s information. Click Delete to permanently remove the author from the system.

- **UI Screenshot:** `blog-article-dash27.webp` — Blog And Article ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash27.webp))

- The website displays all active authors on their published blog posts and articles. Each post displays the author’s name and profile image at the bottom of the blog or article card, allowing visitors to identify who wrote the content.

#### Manage Contact Us

- The Manage Contact Us page displays all messages submitted by visitors through the contact form on your website. This section is view-only; no manual creation of contact messages is required from the backend.
- The list page displays a table with columns for First Name, Last Name, Email, Subject, Date, and Actions. You can search for a specific message using the search bar.
- In the Action column, click View to open and read the full message details submitted by the visitor. Click Delete to permanently remove the message from the system.

- **UI Screenshot:** `blog-article-dash28.webp` — Blog And Article ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash28.webp))

- The website displays the Contact Form on the Contact page where visitors can fill in their First Name, Last Name, Email Address, Subject, and Message and click Send Message to submit. Every submitted message is automatically recorded and displayed in this Manage Contact Us list in the backend, allowing you to review and respond to visitor inquiries.

- **UI Screenshot:** `blog-article-dash29.webp` — Blog And Article ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash29.webp))

#### Manage Subscribers

- The Manage Subscribers page displays all email addresses collected from visitors who subscribed through the newsletter form on your website. This section is view-only — no manual creation of subscribers is required from the backend.
- The list page displays a table with columns for Email, Subscribed At, and Actions. You can search for a specific subscriber using the search bar. In the Action column, click Delete to permanently remove a subscriber from the list.

- **UI Screenshot:** `blog-article-dash30.webp` — Blog And Article ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash30.webp))

- The website displays the Newsletter subscription form in the “Stay in Touch” section at the bottom of every page, including the homepage, Blogs page, Articles page, and Questions page. Visitors can enter their email address and click Subscribe to join the newsletter. Every submitted email is automatically recorded and displayed in this Manage Subscribers list in the backend.

- **UI Screenshot:** `blog-article-dash31.webp` — Blog And Article ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash31.webp))

#### Authentication System

- The website provides a complete authentication system that manages user access and account security.

##### Login and Registration Forms

- In the Authentication section, users will find separate Login and Registration forms accessible through the Sign In and Sign Up tabs. The registration form includes Full Name, Email, Password, and Confirm Password fields with clear password requirements displayed.
- The login form includes Email, Password, Remember Me checkbox, and Forgot Password link. Complete the required fields and click the respective button.

- **UI Screenshot:** `blog-article-dash32.webp` — Blog And Article ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash32.webp))

##### Password Recovery

- In the Forgot Password section, users will find an email field to request a password reset. Enter the registered email address and click Submit.
- Once submitted, a password reset link is sent to the user’s email, allowing them to securely create a new password and regain access to their account.

- **UI Screenshot:** `blog-article-dash33.webp` — Blog And Article ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash33.webp))

#### Post-Login Features

- After successful login, users gain access to enhanced website functionality, including content creation (blogs, articles, questions), content interaction (saving, liking, commenting), and profile management.
- Users can create new content through their profile dashboard and interact with existing content throughout the website.
- Once logged in, all user activities are tracked and managed through the backend User section, where administrators can monitor user engagement and manage account permissions.

- **UI Screenshot:** `blog-article-dash34.webp` — Blog And Article ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash34.webp))

#### User Profile System

- The website includes a comprehensive user profile system that allows logged-in users to manage their content and account settings.

##### Profile Access

- When users are logged in, they see a profile dropdown in the top right corner of the website with “My Profile” and “Logout” options. The My Profile section includes six main areas: Edit Profile, Password, My Blogs, My Articles, My Questions, Saved Blogs & Articles, and Saved Questions.

##### Edit Profile

- In the Edit Profile section, users will find fields for Full Name, Email Address, Bio, Contact Number, State, Country, City, Profession, and Social Links. Enter the details and click Save.

- **UI Screenshot:** `blog-article-dash35.webp` — Blog And Article ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash35.webp))

- Once saved, this information automatically appears on the user’s author detail page when other visitors click on their profile, creating a complete author biography.

##### Password Management

- In the Password section, users will find fields for Current Password, New Password, and Confirm New Password. Enter the details and click Update.
- Once the current password is verified as correct, the new password will be saved, and the user can log in with their updated credentials.

- **UI Screenshot:** `blog-article-dash36.webp` — Blog And Article ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash36.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (36 screenshots)

> [!TIP]
> **Visual UX Review:** Across 11 product images and 36 documentation screenshots, the add-on separates visual brand customization (8-tab Theme Setup) from taxonomy configuration (3-tab System Setup) and operational content grids. Authoring uses a clean 2-step Basic Details / Meta Details tabbed wizard with rich-text formatting and tag chips, while the Dashboard prominently highlights dual performance leaderboards (Highest Liked Blogs & Articles and Top Community Questions) beneath KPI summary tiles and a QR Code Welcome Card.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Blog & Article Dashboard | `blog-article-dash1.webp` | Blog And Article | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash1.webp) |
| 2 | Brand Settings | `blog-article-dash2.webp` | Blog And Article | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash2.webp) |
| 3 | Banner Section | `blog-article-dash3.webp` | Blog And Article | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash3.webp) |
| 4 | Banner Section | `blog-article-dash4.webp` | Blog And Article | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash4.webp) |
| 5 | Home Page Setting | `blog-article-dash5.webp` | Blog And Article | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash5.webp) |
| 6 | Social Links | `blog-article-dash6.webp` | Blog And Article | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash6.webp) |
| 7 | Page Setting | `blog-article-dash7.webp` | Blog And Article | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash7.webp) |
| 8 | About Us | `blog-article-dash8.webp` | Blog And Article | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash8.webp) |
| 9 | About Us | `blog-article-dash9.webp` | Blog And Article | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash9.webp) |
| 10 | Contact Us | `blog-article-dash10.webp` | Blog And Article | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash10.webp) |
| 11 | Custom Pages | `blog-article-dash11.webp` | Blog And Article | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash11.webp) |
| 12 | Custom Pages | `blog-article-dash12.webp` | Blog And Article | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash12.webp) |
| 13 | Topics | `blog-article-dash13.webp` | Blog And Article | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash13.webp) |
| 14 | Topics | `blog-article-dash14.webp` | Blog And Article | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash14.webp) |
| 15 | Content Type | `blog-article-dash15.webp` | Blog And Article | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash15.webp) |
| 16 | Blogs & Articles | `blog-article-dash16.webp` | Blog And Article | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash16.webp) |
| 17 | Blogs & Articles | `blog-article-dash17.webp` | Blog And Article | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash17.webp) |
| 18 | Blogs & Articles | `blog-article-dash18.webp` | Blog And Article | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash18.webp) |
| 19 | Blogs & Articles | `blog-article-dash19.webp` | Blog And Article | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash19.webp) |
| 20 | Blogs & Articles | `blog-article-dash20.webp` | Blog And Article | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash20.webp) |
| 21 | Manage Questions | `blog-article-dash21.webp` | Blog And Article | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash21.webp) |
| 22 | Manage Questions | `blog-article-dash22.webp` | Blog And Article | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash22.webp) |
| 23 | Manage Questions | `blog-article-dash23.webp` | Blog And Article | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash23.webp) |
| 24 | Manage Questions | `blog-article-dash24.webp` | Blog And Article | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash24.webp) |
| 25 | Manage Questions | `blog-article-dash25.webp` | Blog And Article | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash25.webp) |
| 26 | Manage Authors | `blog-article-dash26.webp` | Blog And Article | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash26.webp) |
| 27 | Manage Authors | `blog-article-dash27.webp` | Blog And Article | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash27.webp) |
| 28 | Manage Contact Us | `blog-article-dash28.webp` | Blog And Article | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash28.webp) |
| 29 | Manage Contact Us | `blog-article-dash29.webp` | Blog And Article | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash29.webp) |
| 30 | Manage Subscribers | `blog-article-dash30.webp` | Blog And Article | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash30.webp) |
| 31 | Manage Subscribers | `blog-article-dash31.webp` | Blog And Article | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash31.webp) |
| 32 | Login and Registration Forms | `blog-article-dash32.webp` | Blog And Article | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash32.webp) |
| 33 | Password Recovery | `blog-article-dash33.webp` | Blog And Article | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash33.webp) |
| 34 | Post-Login Features | `blog-article-dash34.webp` | Blog And Article | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash34.webp) |
| 35 | Edit Profile | `blog-article-dash35.webp` | Blog And Article | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash35.webp) |
| 36 | Password Management | `blog-article-dash36.webp` | Blog And Article | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blog-article-dash/blog-article-dash36.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 26 September 2025 | **Last Update:** 02 July 2026
- **Tracked Releases in Master Changelog:** 2
- **v7.1** (March 3rd 2026) [Updated]: Add-on : Blog & Article Updated
- **v6.8** (October 9th 2025) [Added]: Add-on : Blog & Article Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Scheduled Publishing, Revision History & Newsletter Campaign Dispatch

Posts currently support only immediate Draft/Published toggles and Manage Subscribers merely lists emails without an outbound mailer. Add scheduled future publish timestamps, editorial version diffs, and automated weekly digest broadcasts to active Subscribers when new Featured Articles go live.

### 6.2 [Security & Compliance] Rich-Text XSS Sanitization, Q&A Spam Moderation & Double Opt-In

Because logged-in community users can author content, answers, and threaded comments directly on the public portal, enforce strict HTML sanitization against stored XSS, add Akismet/rate-limit spam queues for user-submitted Q&A replies, and implement GDPR-compliant double opt-in with one-click unsubscribe links for Manage Subscribers.

### 6.3 [Architecture & API] Dynamic XML Sitemap, OpenGraph Cards & Full-Text Search Index

Step 2 collects SEO Meta Title/Keywords/Description per post and question, but lacks automated sitemap.xml, RSS feeds, and JSON-LD Article/QAPage schema markup. Auto-emit structured SEO markup and expose a fast full-text search API across posts and threaded answers.

### 6.4 [UX & UI] Accepted-Answer Pinning & Inline Editorial Approval Notes

In the Q&A hub, allow question authors or moderators to mark one community answer as Accepted/Verified and pin it to the top of the thread; in Manage Blogs & Articles, add a reviewer feedback comment field when rejecting a contributor's draft.

### 6.5 [Master HRMS Integration] Internal Employee Knowledge Base & Subject-Matter Expert (SME) Attribution

Support an optional Private/Internal visibility toggle turning Blog & Article + Q&A into a company intranet wiki inside Master HRMS, auto-syncing employee designations/departments as verified Authors and awarding L&D contribution recognition for answered internal questions.
