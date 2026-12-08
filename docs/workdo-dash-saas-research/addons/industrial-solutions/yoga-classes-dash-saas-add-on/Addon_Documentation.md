# Yoga Classes — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/yoga-classes-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Yoga Classes – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage yoga classes, schedules, and memberships in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/yoga-classes-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=YogaClasses |
| **Documented Sections** | 40 |
| **Documentation Word Count** | 5970 words |
| **Embedded Workflow Screenshots** | 58 images |
| **Cross-Module References** | Account, Invoice, System Setup, Stripe, PayPal |
| **Detected UI Actions** | Save Changes, Create, Search, View, Edit, Delete, Submit, Download, Send |

---

## 2. End-to-End Functional Flow Explanation

Administrators configure the public yoga website via Theme Setup and define active Categories (levels) and Yoga Styles under System Setup. Admins onboard instructors under Manage Instructors and build (or approve instructor-created) multi-chapter courses under Manage Courses with pricing, access duration, curriculum sections, and media assets. Visitors discover courses through the QR link or style/level filters, add courses to wishlist/cart, and complete checkout via Stripe or PayPal. Orders and receipts record automatically, enrolled members consume lessons with progress bar tracking to earn completion certificates, and submitted reviews pass through backend moderation before appearing publicly.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Theme Setup & System Setup: Styles & Categories"] --> B["Onboard Yoga Instructors & Member Portals"]
  B --> C["Author Multi-Chapter Course, Pricing & Access Window"]
  C --> D["Admin Approves & Publishes Course to Storefront"]
  D --> E["Member Filters Courses, Adds to Cart & Pays (Stripe/PayPal)"]
  E --> F["Track Curriculum Progress & Issue Completion Certificate"]
  F --> G["Member Submits Review to Admin Moderates & Publishes"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Taxonomy & Storefront Configuration | Admin activates new Categories or Yoga Styles and saves Theme Setup blocks | Persists CMS JSON/records and enables active catalog filter facets | Active categories and yoga styles immediately appear as filter options on the All Courses page alongside updated homepage sections |
| Course Publishing & Approval | Admin or instructor saves a course with lessons, pricing, access time, and toggles Status/Approval | Validates curriculum hierarchy, discount price delta, and approval flags | Approved Active course publishes to the storefront catalog with Overview, Curriculum, Instructor, and Reviews tabs |
| Course Enrollment Checkout | Member purchases courses from cart using Stripe or PayPal | Processes gateway payment, creates Order Number record, computes expiry from Access Time, and unlocks course chapters | Generates instant order receipt, records transaction in Orders table, and increments Enrollment Trends chart and Top Courses revenue |
| Learning Progress & Certification | Enrolled member completes video/text/file lessons in the Curriculum tab | Calculates lesson completion percentage against total lessons and checks 100% completion threshold | Progress bar advances in real time and unlocks downloadable completion certificate upon finishing all lessons |
| Review Moderation | Member submits a star rating and comment on a course detail page; Admin moderates in Review Management | Queues review for approval/deletion and recalculates aggregate course star rating upon approval | Approved reviews publish on the Course Detail Reviews tab and update Top Courses average rating |


### Documented Data Table Schemas
- **Columns:** Course, Instructor, Rating, Enrollments, Revenue, and Price, allowing you to track which courses are driving the most engagement and income
- **Columns:** Image, Title, Latest Price, Yoga Style, Category, Level, Status, Approval, and Actions
- **Columns:** Image, Name, Email, Phone Number, Position, Is Active, and Actions
- **Columns:** Image, Name, Email, Phone Number, Is Active, and Actions
- **Columns:** Image, Title, Instructor Name, Created At, and Actions
- **Columns:** Order Number, Customer Name, Total Amount, Payment Method, Payment Status, Order Date, and Actions
- **Columns:** Email, Subscribed At, and Actions
- **Columns:** Name, Email, Rating, Posted On, and Actions
- **Columns:** Name, Email, Phone, Subject, Date, and Actions
- **Columns:** Course, Price, and Action
- **Columns:** Course, Price, and Actions


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Yoga Classes Management Add-On is a complete solution for managing and running your yoga studio’s online presence from a single admin panel. It allows you to set up and customize your website’s appearance through the Theme Setup, manage your course catalog, instructors, and members, track orders and payments, handle blog content, and monitor subscriber and contact inquiries, all from one place. The Add-On is designed with two user roles in mind: the Admin, who has full control over the backend, and the Member, who can browse, purchase, and engage with courses on the frontend website. Every change made in the backend reflects directly on the website, ensuring your content is always up to date and your members always have the best experience.

### How To Install The Add-On?

To Set Up the Yoga Classes Management Add-On, you can follow this link: Setup Add-On.

### How To Use The Yoga Classes Management Add-On?


#### Yoga Classes Dashboard

- The dashboard provides a complete overview of your yoga studio’s operations and performance through various visual elements and quick access features.
- At the top, you will find a QR Code that visitors can scan to directly access the yoga classes website, along with a Copy Link button to easily share the website link.
- The dashboard displays important summary cards showing Total Courses, Total Blogs, Total Members, and Total Instructors, giving you instant insights into your studio’s key metrics at a glance.
- The Enrollment Trends chart displays a line graph showing the day-by-day enrollment activity over a selected date range, allowing you to monitor enrollment patterns and identify peak registration periods.
- The Recent Activity feed displays the latest actions happening across the platform, including new member enrollments into courses and star ratings given by members, so you can stay updated on studio activity in real time.
- The Top Performing Courses table displays your best courses with columns for Course, Instructor, Rating, Enrollments, Revenue, and Price, allowing you to track which courses are driving the most engagement and income.
- The Recent Reviews section displays the latest member and instructor feedback submitted for courses, showing the course name, reviewer name, star rating, and a preview of the review comment.
- The Recent Contact Messages section displays the latest inquiries submitted through the contact form, showing the subject, sender name, email, phone number, date, and a preview of their message.
- At the bottom, the dashboard shows four additional performance metrics: Monthly Revenue, Average Order Value, Active Members, and Active Instructors, giving you a quick financial and engagement summary of your studio.

- **UI Screenshot:** `yoga-classes-dash1.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash1.webp))

#### Theme Setup


##### Brand Settings

- In the Brand Settings section, you will find fields for Header Logo, Footer Logo, Favicon, Title Text, Footer Text, and Footer Description. You can upload your header logo, footer logo, and favicon separately using the Browse button. Enter all the details and click Save Changes.
- Once saved, the Header Logo will appear in the navigation bar at the top of your website, and the Footer Logo will appear in the footer section. The Favicon will display as the small option in the browser tab. The Title Text will represent your studio’s name across the site, the Footer Text will display as the copyright tagline at the bottom of the footer, and the Footer Description will appear as the short introductory text in the footer section.
- In the Dashboard Welcome Card Settings, you will find fields for Card Title, Card Description, Button Text, and Button option. Enter all the details and click Save Changes.
- The Dashboard Welcome Card Title and Description will appear on the welcome card in the admin dashboard, along with the button label you have set.

- **UI Screenshot:** `yoga-classes-dash2.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash2.webp))

##### Banner Section

- In the Banner Section, you will find fields for Title, Description, and Banner Image. Upload your hero image using the Browse button and enter all the required details. Click Save Changes.

- **UI Screenshot:** `yoga-classes-dash3.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash3.webp))

- Once saved, the Banner Title and Description will appear as the main headline and supporting text in the hero section on your homepage. The Banner Image will display as the full background image behind the hero text, giving visitors an engaging first impression of your yoga studio.

- **UI Screenshot:** `yoga-classes-dash4.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash4.webp))

##### Contact Us Section

- In the Contact Us Section, you will find three sub-sections: Phone Information, Email Information, and Address Information, along with a Map field.
- In the Phone Information sub-section, enter the Title, select an option, and enter the Phone Number. In the Email Information sub-section, enter the Title, select an option, and enter the Email Address. In the Address Information sub-section, enter the Title, select an option, and fill in the Street Address, City, Country, and Pincode. In the Map field, paste your Google Maps embed iframe code. Click Save Changes.
- Once saved, the Phone Information, Email Information, and Address Information will appear as three separate contact cards on the Contact Us page. The map iframe will display as an interactive Google Map on the same page, alongside the contact inquiry form.

- **UI Screenshot:** `yoga-classes-dash5.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash5.webp))

##### About Us Section

- In the About Us Section, you will find two sub-sections, About Us and Our Team.
- In the About Us sub-section, each item contains an option, Name, Image, and Description. Upload your image using the Browse button and fill in all the required fields. You can add more items using the Add Section button. In the Our Team sub-section, each team member item contains a Name, Position, Image, and Description. Upload the member’s photo using the Browse button and fill in all the details. You can add more team members using the Add Team Member button. Click Save Changes.

- **UI Screenshot:** `yoga-classes-dash6.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash6.webp))

- Once saved, the About Us items will appear as alternating content blocks on the About Us page, each displaying the option, name, image, and description you have entered. The Our Team items will appear as a carousel of team member cards on the About Us page, showing each member’s photo, name, position, and short description.

- **UI Screenshot:** `yoga-classes-dash7.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash7.webp))

##### Testimonial Section

- In the Testimonial Section, each item contains fields for Name, Position, Rating, Image, and Description. Upload the reviewer’s photo using the Browse button, select the star rating, and fill in all the required details. You can add more testimonials using the Add Testimonial button. Click Save Changes.

- **UI Screenshot:** `yoga-classes-dash8.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash8.webp))

- Once saved, all testimonials will appear in the Real Stories, Real Transformations section on the homepage, displaying each reviewer’s photo, name, position, star rating, and review text.

- **UI Screenshot:** `yoga-classes-dash9.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash9.webp))

##### Featured Tip Section

- In the Featured Tip Section, each item contains fields for option, Name, and Description. Select an option, enter the tip name, and its description. You can add more tips using the Add Tip button. Click Save Changes.

- **UI Screenshot:** `yoga-classes-dash10.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash10.webp))

- Once saved, all featured tips will appear in the Featured Yoga Tips section on the Blog page, displaying each tip’s option, name, and description.

- **UI Screenshot:** `yoga-classes-dash11.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash11.webp))

##### Yoga Style Section

- In the Yoga Style Section, each item contains fields for Name, Rating, Image, and Tagline. Upload the yoga style image using the Browse button, set the star rating, and fill in the name and tagline. You can add more yoga styles using the Add Yoga Style button. Click Save Changes.

- **UI Screenshot:** `yoga-classes-dash12.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash12.webp))

- Once saved, all yoga style items will appear in the Explore Different Yoga Styles section on the homepage, displaying each style’s image, name, rating, and tagline.

- **UI Screenshot:** `yoga-classes-dash13.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash13.webp))

##### Yoga Bliss Section

- In the Yoga Bliss Section, each item contains fields for option, Name, and Description. Select an option, enter the bliss item name, and its description. You can add more items using the Add Bliss Item button. Click Save Changes.

- **UI Screenshot:** `yoga-classes-dash14.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash14.webp))

- Once saved, all items will appear in the Discover the Yoga Bliss section on the homepage, displaying each item’s option, name, and description.

- **UI Screenshot:** `yoga-classes-dash15.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash15.webp))

##### Social Link Section

- In the Social Link Section, each item contains fields for option, Name, and Link. Select the social media option, enter the platform name, and paste the full URL of your social media profile. You can add more social links using the Add Social Link button. Click Save Changes.
- Once saved, all social media links will appear as clickable options in the footer section of your website.

- **UI Screenshot:** `yoga-classes-dash16.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash16.webp))

##### Quick Link Section

- In the Quick Link Section, each item contains fields for Title and Link. Enter the link label in the Title field and paste the corresponding URL in the Link field. You can add more quick links using the Add Quick Link button. Click Save Changes.
- Once saved, all quick links will appear under the Quick Links column in the footer section of your website, allowing visitors to navigate to important pages directly from the footer.

- **UI Screenshot:** `yoga-classes-dash17.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash17.webp))

##### Community Section

- In the Community Section, you will find fields for Title, Community Image, and Description. Enter the section title, upload your community image using the Browse button, and write the description. Click Save Changes.

- **UI Screenshot:** `yoga-classes-dash18.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash18.webp))

- Once saved, the Community Section title, image, and description will appear in the Join Our Yoga Community section at the bottom of the homepage, encouraging visitors to subscribe and connect with your studio’s community.

- **UI Screenshot:** `yoga-classes-dash19.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash19.webp))

##### FAQ Section

- In the FAQ Section, each item contains fields for Question and Answer. Enter the frequently asked question and its corresponding answer. You can add more FAQs using the Add FAQ button. Click Save Changes.

- **UI Screenshot:** `yoga-classes-dash20.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash20.webp))

- Once saved, all FAQs will appear on the FAQs page as an accordion-style list, where visitors can click on any question to expand and read the answer.

- **UI Screenshot:** `yoga-classes-dash21.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash21.webp))

##### Instructor Team Section

- In the Instructor Team Section, you will find fields for Our Teaching Team Description and Philosophy Description. Enter the overall description of your teaching team and your studio’s teaching philosophy in the respective fields.
- In the Our Teaching Philosophy sub-section, each item contains a Short Description field. Enter each individual philosophy point as a separate item. You can add more philosophy points using the Add Philosophy Point button. Click Save Changes.

- **UI Screenshot:** `yoga-classes-dash22.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash22.webp))

- Once saved, the Teaching Team Description will appear as the introductory paragraph in the Our Teaching Team section on the Instructors page. The Philosophy Description will appear as the introductory text in the Our Teaching Philosophy section, and each short description point will appear as a separate bullet point beneath it.

- **UI Screenshot:** `yoga-classes-dash23.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash23.webp))

##### Course Benefit Section

- In the Course Benefit Section, each item contains a Benefit Title field. Enter the title of each course benefit. You can add more benefits using the Add Benefit button. Click Save Changes.
- Once saved, all benefit titles will appear as a list of course benefits on the individual course detail pages, helping members and instructors understand the value of enrolling in a course.

- **UI Screenshot:** `yoga-classes-dash24.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash24.webp))

##### Custom Pages

- To create a new custom page, click the “Create” button at the top right. In the Create Custom Page form, enter the Title, set the URL Slug using only lowercase letters and hyphens, add an optional Description, and write the full page content using the rich text editor, which supports formatting options such as bold, italic, underline, strikethrough, alignment, lists, blockquote, and links. Use the Enable Page Footer toggle to control whether this page appears in the website footer. Click Save to publish the page.
- The Custom Pages section displays a list of all existing custom pages with their Title, Slug, Show in Footer status, and an edit Action button. Currently, Privacy Policy and Terms & Conditions pages are listed with their respective slugs and are both enabled to show in the footer.

- **UI Screenshot:** `yoga-classes-dash25.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash25.webp))

- Once saved, the custom page will become accessible on your website via its URL slug, and if the footer option is enabled, a link to the page will appear in the footer’s Resources section.

- **UI Screenshot:** `yoga-classes-dash26.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash26.webp))

#### System Setup

- To add a new category, click the “Create” button at the top right. In the Create Category form, enter the Name and toggle the Is Active switch to activate it. Click Create to save.
- In the Categories section, you will find a list of all existing categories with their Name, Is Active status, and Actions. In the Actions column, you can use the edit option to update the category name or status, or the delete option to remove it.
- Once saved, all active categories will appear as filter options under the Level filter on the All Courses page, allowing visitors to browse and find courses by their preferred class level such as Beginner Classes, Intermediate Classes, or Advanced Classes.

- **UI Screenshot:** `yoga-classes-dash27.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash27.webp))

##### Yoga Styles

- To add a new yoga style, click the “Create” button at the top right. In the Create Yoga Style form, enter the Name and toggle the Is Active switch to activate it. Click Create to save.
- In the Yoga Styles section, you will find a list of all existing yoga styles with their Name, Is Active status, and Actions. In the Actions column, you can use the edit option to update the yoga style name or status, or the delete option to remove it.
- Once saved, all active yoga styles will appear as filter options under the Yoga Styles filter on the All Courses page, allowing visitors to browse and find courses by their preferred style such as Hatha Yoga, Vinyasa Flow, Ashtanga Yoga, and more.

- **UI Screenshot:** `yoga-classes-dash28.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash28.webp))

#### Manage Courses

- To add a new course, click the “Create” button on the Manage Courses page. In the Create Course form, enter the Title and Number of Lessons. Enter the Latest Price and Regular Price, and toggle Show Latest Price on if you want the discounted price to be visible on the website. Toggle Certificate Included on if the course offers a certificate upon completion.
- Enter the Duration in hours and select the Access Time from the dropdown; the available options are Lifetime, Three Months, Six Months, and One Year. Select the Level from the dropdown (Beginner, Intermediate, and Expert). Select the Yoga Style, Category, from their respective dropdowns (which are configured in the System setup), and choose Instructor from the dropdowns (populated from the Instructor section).
- Upload the Course Thumbnail using the Browse button and enter a Short Description. In the Overview field, write the full course description using the rich text editor. In the Requirements field, enter the prerequisites or conditions a member should meet before taking the course. Enter the Learning Objectives to describe what members will achieve, and fill in the Suitable For field to describe who this course is best suited for. Click Create to save.

- **UI Screenshot:** `yoga-classes-dash29.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash29.webp))

- The Manage Courses list page displays a table with columns for Image, Title, Latest Price, Yoga Style, Category, Level, Status, Approval, and Actions. You can switch between list view and grid view using the toggle buttons. Use the search bar to find a specific course by title and click Search.
- Click the Filters button to apply filtering options, including Yoga Style, Category, Level, Access Time, Status, and Approval. Click Apply to filter the results or Clear to reset them.
- In the Actions column, you can use the View Option to see the full course details, including the Overview, Learning Objectives, Requirements, Suitable For, and Course Curriculum. Use the Edit Option to update the course information, or the Delete Option to permanently remove it from the system.

- **UI Screenshot:** `yoga-classes-dash30.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash30.webp))

- When you click the Edit option open the Edit Course form has two tabs: Basic Information and Course Content.
- You can update any information for your course that was created at the time of setup. Changes can be made at any time, and all updates will be saved once you click Update. This allows you to keep your course details accurate, current, and relevant for learners.
- In the Course Content tab, you can manage the course curriculum structure. Click the Add Header button to add a new section to the course. Each existing header displays its title and chapter count. You can click the edit icon next to any header to rename it, or click the delete icon to remove it. Click the arrow next to any header to expand it and manage the chapters inside it.
- Once a header is expanded, you will see the Chapters section with an Add Chapter button. Each existing chapter displays the chapter title, Content Type (Video URL or Text Content), and duration. You can click the edit icon next to any chapter to update it, or click the delete icon to remove it.
- To add a new chapter, click the Add Chapter button. In the chapter form, enter the Chapter Title and select the Content Type from the dropdown; you can choose either Video URL or Text Content. If you select Video URL, enter the Video URL and the Duration in hours. You can also write an optional Description for the chapter using the rich text editor. The chapter will be saved under the header it was added to.

- **UI Screenshot:** `yoga-classes-dash31.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash31.webp))

- All updates made in the Course Content tab will reflect immediately on the course detail page on the website once saved, where members can see the full curriculum structure with all headers and their chapters listed in order.
- On the website, the All Courses page is visible once courses are published and approved. Each course will appear on this page, and every course card will display the details exactly as entered in the backend.
- The Course Thumbnail you uploaded appears as the main card image. The Title appears as the course heading on the card. The Short Description appears as the supporting text below the title. The instructor’s name appears with their profile photo below the description.
- The Number of Lessons and Duration in hours appear as small info tags on the card. The star rating appears based on member and instructor reviews. The Latest Price appears as the current price, and if the Regular Price is entered and Show Latest Price is toggled on, the original price appears as a crossed-out amount beside it. Visitors can click the Add to Cart button or the wishlist option directly from the course card.

- **UI Screenshot:** `yoga-classes-dash32.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash32.webp))

##### Course Detail Page

- When a visitor clicks on a course, they are taken to the full Course Detail page. At the top of the page, the course thumbnail, title, short description, level badge, overall star rating, total number of reviews, and member count are displayed. Below that, the number of lessons, total hours, certificate status, and access duration are shown as quick info tags. The latest price and regular price are displayed side by side, with the discount percentage shown in between. Visitors can click the Add button to add the course to their cart or click the Wishlist button to save it for later.

- **UI Screenshot:** `yoga-classes-dash33.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash33.webp))

- The Course Detail page has four tabs: Overview, Curriculum, Instructor, and Reviews.
- The Overview tab displays the full course description, learning objectives, requirements, and suitable for sections exactly as entered in the backend. On the right side, the Course Details panel shows the Level, Duration, Lessons, Access period, Certificate status, and total Views.

- **UI Screenshot:** `yoga-classes-dash34.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash34.webp))

- The Curriculum tab displays the complete Course Curriculum with a Progress bar showing the member’s completion percentage. All headers added in the backend are listed as expandable sections, each showing the header title and the number of lessons inside it. Members can click any header to expand it and view the individual chapters. On the right side, the Course Details panel remains visible along with a 30-Day Money Back 100% Guarantee badge.

- **UI Screenshot:** `yoga-classes-dash35.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash35.webp))

- The Instructor tab displays the Meet Your Instructor section, showing the instructor’s profile photo, name, position, bio, overall rating, and number of courses they have created. On the right side, the Course Details panel remains visible.

- **UI Screenshot:** `yoga-classes-dash36.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash36.webp))

- The Reviews tab displays the Member Reviews section, showing the overall average rating, total number of reviews, and a Rating Breakdown chart with percentage bars for each star level from 5 to 1. Below the breakdown, all individual member reviews are listed, each showing the reviewer’s profile photo, name, Member badge, star rating out of 5, review text, and how long ago it was posted.
- To submit a review, click the Add Review button at the top right of the Reviews tab. In the Write a Review popup, the course name and instructor are shown at the top. Select Your Rating by clicking the stars, write your review in the Your Review field, and optionally enter Your Name. Click Submit Review to post it, or Cancel to close the popup without saving.

- **UI Screenshot:** `yoga-classes-dash37.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash37.webp))

- At the bottom of the Course Detail page, the Explore More Courses section displays other recommended courses that visitors may be interested in.

#### Manage Instructors

- To add a new instructor, click the “Create” button on the Manage Instructors page. In the Create Instructor form, enter the Name, Email, and Phone Number. Enter a Password for the instructor’s login account. Enter the Position and write the instructor’s details. Upload a Profile Image using the Browse button, and toggle Is Active on to make the instructor active. Click Create to save.
- The Manage Instructors list page displays a table with columns for Image, Name, Email, Phone Number, Position, Is Active, and Actions. You can directly change an instructor’s status to Active or Inactive using the inline dropdown without opening the edit form.
- You can switch between list view and grid view using the toggle buttons. Use the search bar to find a specific instructor by name and click Search.
- Click the Filters button to apply filtering options, including filtering by Is Active status. Click Apply to filter the results or Clear to reset them.
- In the Actions column, you can use the View option to see the full instructor details, the Edit option to update the instructor’s information, or the Delete option to permanently remove the instructor from the system.
- Once an instructor is created and set to Active, their profile will appear on the Instructors page of the website, displaying their Profile Image, Name, and Position. Their name and profile photo will also appear on course cards and course detail pages for any courses they are assigned to as the instructor.

- **UI Screenshot:** `yoga-classes-dash38.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash38.webp))

#### Manage Members

- To add a new member, click the “Create” button on the Manage Members page. In the Create Member form, enter the Name, Email, and Phone Number. Upload a Profile Image using the Browse button and enter a Password for the member’s login account. Toggle Is Active on to make the member active. Click Create to save.
- The Manage Members list page displays a table with columns for Image, Name, Email, Phone Number, Is Active, and Actions. You can directly change a member’s status to Active or Inactive using the inline dropdown without opening the edit form.
- Use the search bar to find a specific member by name and click Search. You can control how many members appear per page using the per page dropdown.
- Click the Filters button to apply filtering options, including filtering by Is Active status. Click Apply to filter the results or Clear to reset them.
- In the Actions column, you can use the Edit option to update the member’s information, or the Delete option to permanently remove the member from the system.
- Once a member is created and set to Active, they can log in to the website using their email and password, browse and purchase courses, add courses to their wishlist, leave reviews, and manage their profile and enrolled courses from their member dashboard.

- **UI Screenshot:** `yoga-classes-dash39.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash39.webp))

#### Manage Blogs

- To add a new blog, click the “Create” button on the Manage Blogs page. In the Create Blog form, enter the Title and select the Instructor from the dropdown (populated from the Instructor Section). Add Tags by typing each tag and pressing Enter. Upload a blog Image using the Browse button and write the full blog content in the Detail field using the rich text editor. Click Create to save.
- The Manage Blogs list page displays a table with columns for Image, Title, Instructor Name, Created At, and Actions.
- You can switch between list view and grid view using the toggle buttons. Use the search bar to find a specific blog by title and click Search. Click the Filters button to apply filtering options, including filtering by Instructor and Date. Click Apply to filter the results or Clear to reset them.
- In the Actions column, you can use the Articles option to add article content to the blog, the View option to preview the full blog details, the Edit option to update the blog information, or the Delete option to permanently remove the blog from the system.

- **UI Screenshot:** `yoga-classes-dash40.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash40.webp))

- When you click the Articles option in the Actions column. Open the Create Articles form, enter the Routine Title. In the Routine Items section, each item contains a Routine Item Name, Duration, and Description.
- You can add more routine items using the Add Routine Item button. In the Tips section, enter the Tips Title and add individual tip points using the Tip Item Name field. You can add more tip items using the Add Tip Item button. Click Save Articles to save.

- **UI Screenshot:** `yoga-classes-dash41.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash41.webp))

- Once a blog is created, it will appear on the Blogs page of the website, displaying the blog image, category tag, title, author name, date, and view count. Visitors can click Read More to open the full blog detail page, where the complete blog content, tags, and article details are displayed.

- **UI Screenshot:** `yoga-classes-dash42.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash42.webp))

- **UI Screenshot:** `yoga-classes-dash43.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash43.webp))

#### Manage Orders

- The Manage Orders page displays a list of all orders placed by members and instructors on the website. The list displays a table with columns for Order Number, Customer Name, Total Amount, Payment Method, Payment Status, Order Date, and Actions. You can switch between list view and grid view using the toggle buttons. Use the search bar to find a specific order and click Search. You can control how many orders appear per page using the per page dropdown.
- Click the Filters button to apply filtering options, including filtering by Payment Status, Instructor, Member, Date From, and Date To. Click Apply to filter the results or Clear to reset them.
- The Payment Status column displays the current status of each order: Paid, Pending, Failed, or Refunded, allowing you to quickly monitor the payment health of all orders at a glance.
- In the Actions column, you can use the Download PDF icon to download the order invoice as a PDF file, the View icon to see the full order details, or the Delete icon to permanently remove the order from the system. You can also click the Order Number link directly to open the full order details.
- Once a member and instructor completes a purchase on the website, the order is automatically recorded in the Manage Orders section, showing the order number, member or instructor name, total amount, payment method, payment status, and order date.

- **UI Screenshot:** `yoga-classes-dash44.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash44.webp))

- **UI Screenshot:** `yoga-classes-dash45.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash45.webp))

#### Manage Subscribers

- The Manage Subscribers page displays a list of all visitors who have subscribed to the yoga studio’s newsletter through the website.
- The list displays a table with columns for Email, Subscribed At, and Actions. Use the search bar to find a specific subscriber by email and click Search. You can control how many subscribers appear per page using the per page dropdown. You can navigate between pages using the Previous and Next buttons at the bottom of the list.
- In the Actions column, you can use the Delete icon to permanently remove a subscriber from the system.
- Once a visitor enters their email address and clicks the Subscribe button in the Join Our Yoga Community section on the homepage of the website, their email address is automatically recorded in the Manage Subscribers section along with the date they subscribed.

- **UI Screenshot:** `yoga-classes-dash46.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash46.webp))

#### Course Reviews

- The Manage Course Reviews page displays a list of all reviews submitted by members and instructors for courses on the website.
- The list displays a table with columns for Name, Email, Rating, Posted On, and Actions. Use the search bar to find a specific review and click Search. You can control how many reviews appear per page using the per page dropdown. You can navigate between pages using the Previous and Next buttons at the bottom of the list.
- In the Actions column, you can use the View icon to see the full review details or the Delete icon to permanently remove the review from the system.
- Once a member and instructor submits a review for a course on the website, it is automatically recorded in the Manage Course Reviews section, showing the member’s and instructor’s name, email, star rating out of 5, and the date it was posted. The submitted reviews also appear on the course cards and course detail pages on the website, contributing to the overall star rating displayed for each course.

- **UI Screenshot:** `yoga-classes-dash47.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash47.webp))

#### Manage Contacts

- The Manage Contacts page displays a list of all inquiries submitted by visitors through the Contact Us form on the website. The list displays a table with columns for Name, Email, Phone, Subject, Date, and Actions. Use the search bar to find a specific contact by name and click Search. You can control how many contacts appear per page using the per page dropdown. You can navigate between pages using the Previous and Next buttons at the bottom of the list.
- In the Actions column, you can use the View icon to read the full message details or the Delete icon to permanently remove the contact inquiry from the system.

- **UI Screenshot:** `yoga-classes-dash48.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash48.webp))

- Once a visitor fills out and submits the contact form on the Contact Us page of the website, entering their Full Name, Email Address, Phone Number, Subject, and Message, their inquiry is automatically recorded in the Manage Contacts section, showing their name, email, phone number, selected subject, and the date the message was submitted.

- **UI Screenshot:** `yoga-classes-dash49.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash49.webp))

#### User Authentication


##### Sign In

- To sign in to your account, click the Login button in the website header. On the Sign In page, select your account type from the “I am a” dropdown; you can choose either Member or Instructor. Enter your Email Address and Password, then click the Sign In button to access your account.
- You can check the Remember Me box to stay logged in on your device. If you forget your password, click Forgot Password.
- On the Forgot Password page, select your account type from the “I am a” dropdown, enter your Email Address, and click Send Reset Link. The system will send a password reset link to your email. Click Back to Login to return to the Sign In page.

- **UI Screenshot:** `yoga-classes-dash50.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash50.webp))

##### Sign Up

- To create a new account, click Sign Up on the login page. On the Create Account page, select your account type from the “I want to join as” dropdown; you can choose either Member or Instructor.
- Enter your Full Name, Email Address, and Phone Number. Create a Password and enter it again in the Confirm Password field to confirm it matches. Click Create Account to register.

- **UI Screenshot:** `yoga-classes-dash51.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash51.webp))

#### Member Account

- Once a member logs in, they can access their account by clicking their profile photo in the header, which opens a dropdown showing their name, email, and three options: My Profile, My Courses, and Logout.

##### My Profile

- The My Profile page displays the member’s profile photo, name, position, Member Since year, Active status, email, and phone number at the top. Summary counters for total Courses, Certificates, and Wishlist items are shown on the right side. The profile has four tabs, Overview, Courses, Certificates, and Settings.
- The Overview tab displays the Profile Overview section showing the member’s Name, Email, Phone, Member Since year, Status, and User Type. The Progress section on the right shows all enrolled courses with their completion progress.
- The Courses tab displays the Enrolled Courses section, showing all courses the member has purchased. If no courses have been purchased yet, a Browse Courses button is shown to encourage the member to start their learning journey.

- **UI Screenshot:** `yoga-classes-dash52.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash52.webp))

- The Certificates tab is where you manage all your course certificates. You can see how many certificates you can earn from all your courses.
- Completed certificates can be downloaded right away as PDF files. You can see when you earned each certificate and preview them before downloading. The PDFs are ready for printing if you want to hang them on your wall.
- In-progress certificates show you how close you are to earning them and what you still need to do. Not-started certificates show you which courses offer certificates that you haven’t begun working toward yet.

- **UI Screenshot:** `yoga-classes-dash53.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash53.webp))

- The Settings tab displays the Account Settings page with two sections. In the Personal Information section, the member can update their Full Name, Email Address, and Phone Number. In the Security Settings section, the member can set a New Password and Confirm New Password to update their login credentials. Click Save Changes to apply all updates.

- **UI Screenshot:** `yoga-classes-dash54.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash54.webp))

#### Instructor Account

- The Instructor account works exactly the same as the Member account, with one additional option. When an instructor clicks their profile photo in the header, the dropdown shows four options: My Profile, Create Course, My Courses, and Logout.
- The Create Course option takes the instructor to the Add New Course page on the website, where they can fill in the Course Title, Number of Lessons, Latest Price, Regular Price, Access Time, Level, Yoga Style, Category, Course Thumbnail, Short Description, Overview, Requirements, Learning Objectives, and Suitable For fields, then click Add Course to submit. Once submitted, the course will remain in Pending status until the Admin reviews and approves it from the backend. Only after Admin approval will the course appear on the website for members to browse and purchase.

- **UI Screenshot:** `yoga-classes-dash55.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash55.webp))

#### Cart Details

- The Cart Details page is where you can review all the courses you have added before making a purchase. To access your cart, click the cart icon in the website header.
- The cart displays a table with columns for Course, Price, and Action. Each course row shows the course image, course title, number of lessons, total hours, instructor name, star rating, and price. If a course has a discounted price, the original price appears as a crossed-out amount beside the latest price.
- The Order Summary section on the right side shows the Subtotal of all courses in your cart, any Discount applied, and the final Total amount you will be charged. Click the Proceed to Checkout button to move forward with your purchase. If you want to remove a course from your cart, click the delete icon in the Action column next to that course. If you want to continue browsing and add more courses, click the Continue Shopping link at the bottom of the page.

- **UI Screenshot:** `yoga-classes-dash56.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash56.webp))

#### Manage Wishlist

- The Wishlist page is where you can save courses you are interested in and add them to your cart when you are ready to buy. To access your wishlist, click the heart icon in the website header.
- The wishlist displays a table with columns for Course, Price, and Actions. Each course row shows the course image, title, number of lessons, total hours, instructor name, star rating, and price. If a course has a discounted price, the original price appears as a crossed-out amount beside the latest price.
- In the Actions column, you will find two buttons for each course. Click the Added button to add the course directly to your cart, or click Remove to delete the course from your wishlist. If you want to browse and add more courses to your wishlist, click the Browse More Courses link at the bottom of the page.

- **UI Screenshot:** `yoga-classes-dash57.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash57.webp))

#### Checkout Process

- The Checkout page is where you complete your purchase. It is divided into two sections: Course Details on the left and Order Summary on the right.
- The Course Details section displays all the courses you are purchasing, showing the course image, title, number of lessons, total hours, instructor name, star rating, and price for each course. If a course has a discounted price, the original price appears as a crossed-out amount beside the latest price.
- The Order Summary section on the right shows the Subtotal, any Discount applied, and the final Total amount. Below the order summary, the Course Benefits section displays the benefits you will receive from your purchase.
- In the Choose Payment Method section, you can select either Credit/Debit Card via Stripe or PayPal as your preferred payment method. Select your payment method and complete the payment to finish your purchase. Once payment is successful, your purchased courses will be immediately available in your account under My Courses.

- **UI Screenshot:** `yoga-classes-dash58.webp` — Yoga Classes ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash58.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (58 screenshots)

> [!TIP]
> **Visual UX Review:** Spanning 8 product and 58 documentation screenshots, the add-on is heavily storefront-centric—mirroring a dedicated e-learning marketplace with 15 CMS tabs, list/grid toggles on Courses and Instructors, four-tab course detail layouts, and an Enrollment Trends chart. However, the product's SEO headline mentions 'Studio Scheduling' while the actual documented screens contain zero physical class timetables or live session calendars.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Yoga Classes Dashboard | `yoga-classes-dash1.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash1.webp) |
| 2 | Brand Settings | `yoga-classes-dash2.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash2.webp) |
| 3 | Banner Section | `yoga-classes-dash3.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash3.webp) |
| 4 | Banner Section | `yoga-classes-dash4.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash4.webp) |
| 5 | Contact Us Section | `yoga-classes-dash5.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash5.webp) |
| 6 | About Us Section | `yoga-classes-dash6.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash6.webp) |
| 7 | About Us Section | `yoga-classes-dash7.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash7.webp) |
| 8 | Testimonial Section | `yoga-classes-dash8.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash8.webp) |
| 9 | Testimonial Section | `yoga-classes-dash9.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash9.webp) |
| 10 | Featured Tip Section | `yoga-classes-dash10.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash10.webp) |
| 11 | Featured Tip Section | `yoga-classes-dash11.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash11.webp) |
| 12 | Yoga Style Section | `yoga-classes-dash12.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash12.webp) |
| 13 | Yoga Style Section | `yoga-classes-dash13.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash13.webp) |
| 14 | Yoga Bliss Section | `yoga-classes-dash14.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash14.webp) |
| 15 | Yoga Bliss Section | `yoga-classes-dash15.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash15.webp) |
| 16 | Social Link Section | `yoga-classes-dash16.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash16.webp) |
| 17 | Quick Link Section | `yoga-classes-dash17.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash17.webp) |
| 18 | Community Section | `yoga-classes-dash18.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash18.webp) |
| 19 | Community Section | `yoga-classes-dash19.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash19.webp) |
| 20 | FAQ Section | `yoga-classes-dash20.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash20.webp) |
| 21 | FAQ Section | `yoga-classes-dash21.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash21.webp) |
| 22 | Instructor Team Section | `yoga-classes-dash22.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash22.webp) |
| 23 | Instructor Team Section | `yoga-classes-dash23.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash23.webp) |
| 24 | Course Benefit Section | `yoga-classes-dash24.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash24.webp) |
| 25 | Custom Pages | `yoga-classes-dash25.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash25.webp) |
| 26 | Custom Pages | `yoga-classes-dash26.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash26.webp) |
| 27 | System Setup | `yoga-classes-dash27.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash27.webp) |
| 28 | Yoga Styles | `yoga-classes-dash28.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash28.webp) |
| 29 | Manage Courses | `yoga-classes-dash29.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash29.webp) |
| 30 | Manage Courses | `yoga-classes-dash30.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash30.webp) |
| 31 | Manage Courses | `yoga-classes-dash31.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash31.webp) |
| 32 | Manage Courses | `yoga-classes-dash32.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash32.webp) |
| 33 | Course Detail Page | `yoga-classes-dash33.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash33.webp) |
| 34 | Course Detail Page | `yoga-classes-dash34.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash34.webp) |
| 35 | Course Detail Page | `yoga-classes-dash35.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash35.webp) |
| 36 | Course Detail Page | `yoga-classes-dash36.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash36.webp) |
| 37 | Course Detail Page | `yoga-classes-dash37.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash37.webp) |
| 38 | Manage Instructors | `yoga-classes-dash38.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash38.webp) |
| 39 | Manage Members | `yoga-classes-dash39.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash39.webp) |
| 40 | Manage Blogs | `yoga-classes-dash40.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash40.webp) |
| 41 | Manage Blogs | `yoga-classes-dash41.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash41.webp) |
| 42 | Manage Blogs | `yoga-classes-dash42.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash42.webp) |
| 43 | Manage Blogs | `yoga-classes-dash43.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash43.webp) |
| 44 | Manage Orders | `yoga-classes-dash44.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash44.webp) |
| 45 | Manage Orders | `yoga-classes-dash45.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash45.webp) |
| 46 | Manage Subscribers | `yoga-classes-dash46.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash46.webp) |
| 47 | Course Reviews | `yoga-classes-dash47.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash47.webp) |
| 48 | Manage Contacts | `yoga-classes-dash48.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash48.webp) |
| 49 | Manage Contacts | `yoga-classes-dash49.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash49.webp) |
| 50 | Sign In | `yoga-classes-dash50.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash50.webp) |
| 51 | Sign Up | `yoga-classes-dash51.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash51.webp) |
| 52 | My Profile | `yoga-classes-dash52.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash52.webp) |
| 53 | My Profile | `yoga-classes-dash53.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash53.webp) |
| 54 | My Profile | `yoga-classes-dash54.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash54.webp) |
| 55 | Instructor Account | `yoga-classes-dash55.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash55.webp) |
| 56 | Cart Details | `yoga-classes-dash56.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash56.webp) |
| 57 | Manage Wishlist | `yoga-classes-dash57.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash57.webp) |
| 58 | Checkout Process | `yoga-classes-dash58.webp` | Yoga Classes | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/yoga-classes-dash/yoga-classes-dash58.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 27 August 2025 | **Last Update:** 03 April 2026
- **Tracked Releases in Master Changelog:** 2
- **v7.3** (April 3rd 2026) [Updated]: Add-on : Yoga Classes Updated
- **v6.7** (August 27th 2025) [Added]: Add-on : Yoga Classes Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Live Studio Timetable, Mat Capacity & Hybrid Zoom Scheduling

Close the functional gap between 'Studio Scheduling' positioning and the current recorded-LMS implementation by adding recurring in-studio class schedules, room/mat capacity waitlists, attendance check-in QR codes, and Zoom/Google Meet links for live classes.

### 6.2 [Master HRMS Integration] Instructor Class Compensation & Revenue-Share Payroll Rules

Link Manage Instructors to Master HRMS Employee/Contractor profiles to automate per-class stipends, enrollment royalty percentages, and substitute-teacher pay directly into payroll runs.

### 6.3 [Architecture & API] Recurring Membership Subscriptions & Protected HLS Video Streaming

Add recurring monthly/quarterly all-access studio memberships (Stripe/PayPal Subscriptions with automatic dunning) and signed HLS/DRM video streaming so paid yoga videos cannot be shared via raw public URLs.

### 6.4 [UX & UI] Guided Multi-Step Course Builder & Visual CMS Live Preview

Replace the 15-tab flat Theme Setup form and single-page course modal with a split-screen live storefront preview and drag-and-drop curriculum chapter/lesson reorderer.

### 6.5 [Security & Compliance] Digital Health Liability Waiver & PAR-Q Intake Screening

Require new yoga members to acknowledge physical health questionnaires (PAR-Q) and liability waivers during signup/first enrollment with timestamped consent audit records.
