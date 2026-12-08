# Childcare Management — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/childcare-management-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Childcare Management – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage children, attendance, and caregiver records in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/childcare-management-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=ChildcareManagement |
| **Documented Sections** | 36 |
| **Documentation Word Count** | 4151 words |
| **Embedded Workflow Screenshots** | 31 images |
| **Cross-Module References** | System Setup |
| **Detected UI Actions** | Save Changes, Create, Edit, Delete, View, Search, Approve, Reject, Submit, Filter |

---

## 2. End-to-End Functional Flow Explanation

Nursery directors begin by configuring System Setup—entering Childcare Information (defining daily Start and End Times that govern valid attendance clock-ins), Nutritions, timed Activities, and capacity-tracked Classes—alongside crafting the 13-panel public preschool website in Theme Setup. Prospective families explore programs online and submit Inquiries that arrive in the backend for Pending -> Approved/Rejected review; approved inquiries automatically generate Parent accounts linked to Child Profiles assigned to classrooms, nutrition plans, and activities. Each day, teachers record individual or Bulk Attendance within configured operating hours (instantly reflecting check-in times on the Parent Dashboard), publish Daily Reports, Learning Outcomes, and Behavioral Records from the Staff Dashboard, and maintain direct child-linked Parent Communications.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Setup Center Hours, Nutritions, Activities, Classes & 13-Panel Website CMS"] --> B["Prospective Parent Submits Public Childcare Inquiry"]
  B --> C["Approve Inquiry & Auto-Create Parent Account"]
  C --> D["Create Child Profile (Assign Class, Nutrition & Activities)"]
  D --> E["Record Daily or Bulk Check-In/Out Within Center Hours"]
  E --> F["Staff Logs Daily Care Reports, Learning Outcomes & Behavior"]
  F --> G["Parent Monitors Live Attendance & Care Updates on Parent Dashboard"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Center Hours Attendance Boundary Enforcement | Admin saves center Start Time and End Time in System Setup > Childcare Information | Stores operational check-in/check-out time bounds referenced globally by single and bulk attendance forms | Constrains valid attendance timestamps across Child Attendance and Bulk Attendance modules and publishes Mon-Sun Working Hours in the site footer |
| Website Inquiry Approval & Parent Auto-Creation | Prospective family submits the public inquiry form and Center Director sets Inquiry Status to Approved | Persists confirmation date, provisions a Parent record automatically from inquiry contact data, and triggers email notifications | Adds the family to Manage Parents ready for child enrollment and activates their Parent Dashboard login |
| Live Attendance Sync to Parent & Company Dashboards | Educator marks individual or Bulk Attendance check-in/check-out for enrolled children | Records timestamped present/absent states bound to each Child and Parent ID and recalculates 7-day presence trends | Immediately displays live check-in times under Today's Attendance on the Parent Dashboard and updates the 7-day Present vs. Absent trend chart on the Company Dashboard |
| Educator Care & Behavioral Documentation | Childcare staff submits a Daily Report, Learning Outcome, or Behavioral Record for a child | Links the observation to the child, class, and authoring staff account | Increments personal stat counters and updates Recent Reports (latest 10) on the Staff Dashboard while archiving exportable records for parent sharing |


### Documented Data Table Schemas
- **Columns:** Name, Food Names, and Actions
- **Columns:** Name, Start Time, End Time, and Actions
- **Columns:** Room Number, Capacity, Class Level, Date, and Actions


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

Childcare Management is designed to help manage all important details related to childcare centers. This software covers everything from Inquiries and Parents to Children, Attendance, Communications, Daily Reports, Behavior, and Learning Outcomes. It also includes a system setup area to Manage Activities, Nutrition, Classes, and Childcare Information. The core functionality focuses on organizing data for Children, Parents, Staff, and Daily Operations to make Childcare Administration easier.

### How To Install the Add-On?

To Set Up the Childcare Management Add-On, you can follow this link: Setup Add-On.

### How to Use the Childcare Management Add-On?


#### Company Dashboard

- The Childcare Management Dashboard provides administrators with a comprehensive overview of their childcare center’s operations. This centralized hub allows you to monitor all aspects of your facility without navigating between multiple screens.
- The Welcome Section features a customizable welcome card with a Copy Link button that provides instant access to your public childcare website, making it easy to share your center’s information with prospective parents. The summary cards at the top display critical metrics including total children enrolled, registered parents, active classes, total inquiries received, and pending inquiries awaiting your review.
- For daily operations, the dashboard includes an Attendance Trend chart showing 7-day attendance patterns (present vs absent), helping you identify attendance patterns. Today’s Attendance section lists all present children with their class assignments and check-in times. The Recent Learning Outcomes display shows the latest 12 learning activities with progress levels color-coded for quick assessment, while the Recent Inquiries section allows you to review and respond to the latest 10 parent inquiries directly from the dashboard.

- **UI Screenshot:** `childcare-management-dash1.webp` — childcare management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash1.webp))

#### Parent Dashboard

- The Parent Dashboard gives you a personalized view of your children’s childcare experience. This focused interface displays information relevant to your family’s enrollment and activities.
- The summary section shows your total inquiries submitted, number of enrolled children, and combined attendance records across all your children. The My Children section lists each of your enrolled children with their assigned class information, making it easy to track which room and activities they’re participating in.
- Today’s Attendance provides real-time status updates for each of your children, showing whether they’re present and their check-in times. This helps you stay informed about your children’s daily attendance and participation in childcare activities.

- **UI Screenshot:** `childcare-management-dash2.webp` — childcare management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash2.webp))

#### Staff Dashboard

- The Staff Dashboard is designed for childcare employees to track their daily responsibilities and contributions. This streamlined interface focuses on the records and reports you create as part of your role.
- The summary cards display your personal statistics including total daily reports you’ve created, learning outcomes you’ve recorded, and behavioral records you’ve documented. This helps you track your productivity and contributions to the children’s development.
- The Recent Reports section shows your latest 10 daily reports with child and class details, allowing you to quickly reference previous entries. The Learning Outcomes section displays recent learning activities you’ve recorded with progress tracking, helping you monitor the development of children under your care and maintain continuity in their educational journey.

- **UI Screenshot:** `childcare-management-dash3.webp` — childcare management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash3.webp))

#### System Setup


##### Childcare Information

- The Childcare Information section allows you to configure the basic details of your childcare center. In this section, you can enter important information such as the childcare Name, Grade Level, Contact Number, Start Time, End Time, Address, and any additional Notes. After filling in all the required fields, click the Save Changes button to store the information successfully.
- The Start Time and End Time defined here are used across the system, especially in the Child Attendance and Bulk Attendance modules. These times determine the valid check-in and check-out period for children, ensuring attendance records are accurate and consistent throughout daily operations.

- **UI Screenshot:** `childcare-management-dash4.webp` — childcare management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash4.webp))

##### Nutritions

- The Nutritions section allows you to create and manage nutrition for children. To add a new nutrition record, click the Create button at the top of the Nutritions page and enter the Nutrition Name. You can add multiple food items by clicking the Add Food Item button, which allows you to list all food names included in the nutrition. After adding the required food items, click the Create button to save the nutrition details.
- The list page displays all nutrition records in a table with columns for Name, Food Names, and Actions. Using the action buttons, you can Edit an existing nutrition record to update food items or Delete a nutrition record when it is no longer required.

- **UI Screenshot:** `childcare-management-dash5.webp` — childcare management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash5.webp))

##### Activities

- The Activities section allows you to create and manage daily or scheduled activities for children. To add a new activity, click the Create button at the top of the Activities page and enter the Activity Name, Start Time, End Time, and a brief Description. Once all required details are filled in, click the Create button to save the activity.
- The list page displays all activity records in a table with columns for Name, Start Time, End Time, and Actions. From the action column, you can Edit an activity to update its details or Delete an activity when it is no longer needed.

- **UI Screenshot:** `childcare-management-dash6.webp` — childcare management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash6.webp))

##### Classes

- The Classes section allows you to create and manage classroom records within the childcare center. To add a new class, click the Create button at the top of the Classes page and enter the Room Number, Capacity, Class Level, and Date. You can assign multiple activities by selecting them from the Activities dropdown that comes from the System Setup Activities section, and assign a teacher by selecting a teacher from the Teacher dropdown that comes from the Users section. After completing all required fields, click the Create button to save the class details.
- The list page displays all class records in a table with columns for Room Number, Capacity, Class Level, Date, and Actions. From the action column, you can View a class to see its complete details, Edit a class to update information, or Delete a class when it is no longer required.

- **UI Screenshot:** `childcare-management-dash7.webp` — childcare management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash7.webp))

#### Theme Setup


##### Brand Setting

- The Brand Setting section allows you to manage and customize your childcare center’s branding and contact details. In this section, you can upload the Logo and Favicon, and enter the Header Title, Footer Title, Email, Mobile Number, Footer Description, and Address. After entering all required information, click the Save Changes button to apply the updates.
- Once saved, these details will automatically appear on the frontend website. The Logo will be displayed in the website header, the Favicon will appear in the browser tab, and the Header Title will be shown at the top of the site. The Footer Title and Footer Description will appear in the footer section, along with the Address, Mobile Number, and Email displayed under the contact information. This ensures your website branding is consistent and professionally presented to customers.
- Below you can manage the Dashboard Welcome Card Settings section allows you to customize the welcome card displayed on the dashboard. In this section, you can enter the Card Title, Card Description, Button Text, and Button Icon to control how the welcome message appears to users. After filling in all the required details, click the Save Changes button to store the settings.
- Once saved, these details will automatically appear on the Dashboard page, ensuring the welcome card reflects the updated content and provides users with clear guidance and quick access to the frontend website or key actions.

- **UI Screenshot:** `childcare-management-dash8.webp` — childcare management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash8.webp))

##### Banner Section

- The Banner Section allows you to manage the main hero area displayed on the homepage of your childcare website. In this section, you can enter the Heading, Title, upload a Banner Image, and add a short Description that introduces your childcare center. You can also set key highlight values such as Happy Families and Parent Satisfaction, which help build trust and credibility for visitors.
- After entering all the required details, click the Save Changes button to apply the updates. Once saved, this information will automatically appear on the homepage banner section of your website, displaying the welcome message, descriptive text, banner image, and key statistics exactly as shown on the frontend. This section creates a strong first impression and helps parents quickly understand the quality and values of your childcare center.

- **UI Screenshot:** `childcare-management-dash9.webp` — childcare management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash9.webp))

##### Social Links

- The Social Links section allows you to add and manage multiple social media links for your childcare website. To add a new social link, click the Add Social Link button, which will create a new entry section. In each section, enter the Social Media Icon, Social Media Name, and Social Media Link.
- After entering all required details, click the Save Changes button to apply the updates. Once saved, these social media links will automatically appear in the footer of the frontend website under the Follow Us section, allowing visitors to easily connect with your childcare center on social platforms.

- **UI Screenshot:** `childcare-management-dash10.webp` — childcare management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash10.webp))

##### Feature Section

- The Feature Section allows you to manage the content displayed in the “Why Choose Us?” section of the homepage. In this section, you can enter the main Why Choose Us Description to introduce the key strengths of your childcare center. You can also add multiple features by clicking the Add Feature button, which creates individual feature entries.
- For each feature, enter the Feature Title, select a Feature Icon, and add a short Feature Description. After completing all required fields, click the Save Changes button to apply the updates. Once saved, these feature details will automatically appear on the homepage under the “Why Choose Us?” section, helping parents understand the unique benefits of your childcare center.

- **UI Screenshot:** `childcare-management-dash11.webp` — childcare management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash11.webp))

##### Programs Section

- The Programs Section allows you to manage the content displayed in the “Our Programs” section of the homepage. In this section, you can enter the main description to introduce your programs. You can also add multiple programs by clicking the Add Program button, which creates individual program entries. For each program, upload the Program Image, enter the Program Title, provide a short Program Description, and add multiple Program Points by typing each feature and pressing Enter.
- After completing all required fields, click the Save Changes button to apply the updates. Once saved, these program details will automatically appear on the homepage under the “Our Programs” section, helping visitors understand the offerings clearly.

- **UI Screenshot:** `childcare-management-dash12.webp` — childcare management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash12.webp))

##### Benefits Section

- The Benefits Section allows you to manage the content displayed in the “What Makes Us Special” section of the homepage. In this section, you can upload an image and add multiple benefits by clicking the Add Facility button, which creates individual benefit entries. For each benefit, enter the Benefit Title and select an appropriate Icon.
- After completing all required fields, click the Save Changes button to apply the updates. Once saved, these benefit details will automatically appear on the homepage, helping visitors understand the unique advantages of your childcare center.

- **UI Screenshot:** `childcare-management-dash13.webp` — childcare management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash13.webp))

##### Testimonials Section

- The Testimonials Section allows you to manage the content displayed on the homepage to showcase customer feedback. In this section, enter the Main Description to introduce the testimonials. You can add multiple testimonials by clicking the Add Testimonial button. For each testimonial, select the Parent Name from the dropdown that is loaded from manage parents module, provide a Rating, and add a Message Description.
- After completing all required fields, click the Save Changes button to apply the updates. Once saved, these testimonials will automatically appear on the homepage, displayed in a slider format, allowing visitors to view each testimonial clearly.

- **UI Screenshot:** `childcare-management-dash14.webp` — childcare management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash14.webp))

##### CTA Section

- The CTA (Call to Action) Section allows you to manage the content displayed in the final section of the homepage. In this section, enter the Title and Description for the CTA. After completing all required fields, click the Save Changes button to apply the updates.
- Once saved, these CTA details will automatically appear on the homepage, showing the title, description, and relevant content prominently to encourage visitor action.

- **UI Screenshot:** `childcare-management-dash15.webp` — childcare management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash15.webp))

##### Working Hours

- The Working Hours section allows you to manage the operating days and hours of your childcare center. You can view all days of the week, Monday to Sunday, and use the toggle buttons to mark which days the center will be closed. Enter the Opening Time and Closing Time for each working day.
- After completing all required fields, click the Save Changes button to apply the updates. Once saved, these working hours will automatically appear in the footer section of every page, helping visitors see the center’s operating schedule clearly.

- **UI Screenshot:** `childcare-management-dash16.webp` — childcare management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash16.webp))

##### Mission & Vision Section

- The Mission & Vision Section allows you to highlight your childcare center’s core values and goals. You can add multiple items by clicking the Add Item button. For each item, select an Icon, enter a Title, and provide a short Description.
- After completing all required fields, click the Save Changes button to apply the updates. Once saved, these mission and vision items will automatically appear on the About page in a card format, helping visitors understand the center’s mission and vision clearly.

- **UI Screenshot:** `childcare-management-dash17.webp` — childcare management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash17.webp))

##### Values Section

- The Values Section allows you to manage and display the core values of your childcare center. In this section, enter the Main Description to introduce your values. You can add multiple value items by clicking the Add Values button. For each value, select an Icon, enter the Title, and provide a short Description.
- After completing all required fields, click the Save Changes button to apply the updates. Once saved, the main description will appear at the top of the Values section on the About page, and each value will be displayed in a card format, helping visitors clearly understand the center’s guiding principles.

- **UI Screenshot:** `childcare-management-dash18.webp` — childcare management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash18.webp))

##### Facilities Section

- The Facilities Section allows you to manage and display the facilities available at your childcare center. In this section, upload an image and enter the Main Description to introduce the facilities. You can add multiple facilities by clicking the Add Facility button. For each facility, enter the Facility Title and select an appropriate Icon.
- After completing all required fields, click the Save Changes button to apply the updates. Once saved, these facilities details will automatically appear on the About page under the Facilities section, helping visitors understand the available amenities clearly.

- **UI Screenshot:** `childcare-management-dash19.webp` — childcare management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash19.webp))

##### About Us Section

- The About Us Section allows you to manage the introductory content displayed on the About page. In this section, enter the Heading Title, Title, and Description to describe your childcare center.
- After completing all required fields, click the Save Changes button to apply the updates. Once saved, these About Us details will automatically appear in the header section of the About page, providing visitors with a clear overview of your center.

- **UI Screenshot:** `childcare-management-dash20.webp` — childcare management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash20.webp))

##### Custom Pages

- The Custom Pages section allows you to create and manage additional pages for your website. To add a new custom page, click the Create button and enter the Title and Content using the editor to properly format the page content. You can also manage the Enable Page Footer toggle to control whether the page appears in the website footer. After completing all required fields, click the Create button to save the custom page.
- All custom pages are listed in a table showing the Title, Slug, and Footer status. From the action options, you can Edit a custom page to update its details or Delete it when it is no longer required. Once created, enabled custom pages will automatically appear in the footer section of your website.

- **UI Screenshot:** `childcare-management-dash21.webp` — childcare management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash21.webp))

#### Manage Inquiries

- To add a new inquiry, click the Create button and fill in the required details, including Child First Name, Child Last Name, Child Age, Date of Birth, Gender, Parent First Name, Parent Last Name, Contact Number, Email, Inquiry Date, Address, and Inquiry Message. After entering all required information, click the Create button to save the inquiry.
- The list shows details such as Child First Name, Child Last Name, Parent First Name, Email, Contact Number, Inquiry Date, Status, and available Actions. You can use the Search bar to quickly find specific inquiries and apply Filters to narrow results based on inquiry data. Pagination and result controls help manage large numbers of inquiries efficiently.
- Each inquiry is created with a default Pending status. Once reviewed, the status can be updated to Approved or Rejected. When an inquiry’s status is changed from Pending to Approved or Rejected, the Confirmation Date is automatically recorded and displayed, indicating when the inquiry was reviewed.
- The Actions column provides complete control over inquiry management. You can Approve or Reject an inquiry using the status action, which opens a confirmation popup before updating the status. The View action allows you to see complete inquiry details in read-only mode. The Edit action enables you to update inquiry information if corrections are required, and the Delete action permanently removes the inquiry from the system when it is no longer needed.
- This structured inquiry management process helps childcare administrators review requests efficiently, maintain accurate records, and ensure timely communication with parents.

- **UI Screenshot:** `childcare-management-dash22.webp` — childcare management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash22.webp))

##### Inquiry Form (Frontend)

- The Inquiry Form on the frontend allows parents or guardians to submit admission or general information requests for their child. At the top of the page, users can see the Inquiry Form heading with a short description guiding them to complete the form. Parents are required to enter their basic details, including Parent First Name, Parent Last Name, child information such as Child First Name, Child Last Name, date of birth, age, and gender, along with contact details like Contact Number, email address, and full address. An Inquiry Message field is also provided so parents can clearly describe their questions or requirements.
- After completing all required fields, parents can submit the form by clicking the Submit Inquiry button. Once submitted, the inquiry is saved in the system with a Pending status and automatically appears in the backend Inquiry Management section. Administrators can review the inquiry details, update the status to Approved or Rejected, and track the confirmation date. This structured flow ensures smooth communication between parents and the childcare center while keeping all inquiries properly managed in one place.

- **UI Screenshot:** `childcare-management-dash23.webp` — childcare management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash23.webp))

#### Manage Parents

- The Manage Parents section allows administrators to create and manage parent records within the system. To add a new parent, click the Create button at the top of the Manage Parents page. While creating a parent, select a user from the User dropdown, which is automatically loaded from the Users module. Once a user is selected, the parent’s Name, Email, and Contact Number are auto-filled. You can then enter the Address and review the details before clicking the Create button to save the parent record.
- All parent records are displayed in a list view showing Name, Email, Contact Number, Address, and available actions. The Search bar helps you quickly find specific parents.
- From the Actions column, you can Edit a parent’s information if updates are required or Delete a parent record when it is no longer needed. This section ensures parent information is well-organized and easily manageable for childcare administrators.

- **UI Screenshot:** `childcare-management-dash24.webp` — childcare management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash24.webp))

#### Manage Children

- The Manage Children section allows administrators to create and manage child records linked to their parents. To add a new child, click the Create button at the top of the Manage Children page and enter the required details, including First Name, Last Name, Date of Birth, Gender, and Age. Select the Parent from the dropdown list, which is automatically loaded from the Manage Parents module. After reviewing all information, click the Create button to save the child record.
- All children records are displayed in a list view showing First Name, Last Name, Date of Birth, Gender, Age, Parent Name, and available actions. The Search bar helps you quickly locate specific children, and filters can be used to narrow results based on Date of Birth and Gender, making record management easier.
- The Actions column provides full control over child management. Using the View action, you can see complete child details, including personal information, parent contact details, assigned class, and activity records with start and end times. Within the child view, the Nutrition section allows you to add multiple nutrition plans by clicking the Add Item button, selecting the Nutrition Name and Food Name from dropdowns, and entering the quantity. You can remove nutrition entries if needed and save the changes. The Edit action allows you to update child information, while the Delete action permanently removes the child record from the system when it is no longer required.

- **UI Screenshot:** `childcare-management-dash25.webp` — childcare management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash25.webp))

#### Manage Child Attendances

- The Manage Child Attendances section allows administrators to record and manage daily attendance for children. To add a new attendance entry, click the Create button and select the Child from the dropdown that comes from the children section list. Then enter the Date, Clock In time, and Clock Out time. After reviewing the details, save the record to successfully log the child’s attendance.
- All attendance records are displayed in a list view showing Child Name, Date, Clock In, Clock Out, and Status. Administrators can easily search attendance records by child name and use filters to narrow results by Class, Date, and Status. The Class filter is automatically populated from the classes created in the System Setup module.
- From the Actions column, administrators can Edit attendance details if updates are required or Delete records that are no longer needed. This structured attendance management system ensures accurate tracking of child presence and provides clear visibility for daily attendance monitoring.

- **UI Screenshot:** `childcare-management-dash26.webp` — childcare management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash26.webp))

#### Bulk Attendance

- The Bulk Attendance section allows administrators to record and update attendance for multiple children at once. This feature helps save time by managing attendance for an entire class on a specific date in a single action.
- To manage attendance in bulk, select the Date and Class from the dropdown menus and click the Apply button. The system will display attendance records for all children enrolled in the selected class on the chosen date. The list view shows details such as Child Name, Class, and Attendance Status.
- You can update the attendance status for each child as required and then click the Update button to save the changes. This bulk management process ensures efficient and accurate attendance tracking for multiple children at the same time.

- **UI Screenshot:** `childcare-management-dash27.webp` — childcare management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash27.webp))

#### Manage Parent Communications

- The Manage Parent Communications section allows administrators and staff to create and manage communication records between parents and the childcare center. To add a new communication, click the Create button and select the Parent and Child from the dropdown that comes from the parent and children section lists. Enter the Message Date, choose the Message Type, and add the message Content. After reviewing the details, save the communication record.
- All parent communications are displayed in a list view showing Parent Name, Child Name, Message Date, and Message Type. The Search and Filter options help you quickly find specific communication records.
- From the Actions column, you can View communication details, Edit existing messages, or Delete records that are no longer required. This section ensures clear and organized communication tracking between parents and the childcare center.

- **UI Screenshot:** `childcare-management-dash28.webp` — childcare management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash28.webp))

#### Manage Daily Reports

- The Manage Daily Reports section allows staff and administrators to record and manage daily activity reports for children. To add a new daily report, click the Create button and select the Date, Child, and Staff Name from the dropdown that comes from the parent and children section lists. Enter the Report Content to describe the child’s daily activities, behavior, or observations, then save the report.
- All daily reports are displayed in a list view showing Date, Child Name, Staff Name, Class, and Report Content. The Search and Filter options help you quickly locate specific reports.
- From the Actions column, you can View detailed report information, Edit existing reports, or Delete reports that are no longer needed. This feature ensures daily child activities are properly documented and easy to review.

- **UI Screenshot:** `childcare-management-dash29.webp` — childcare management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash29.webp))

#### Manage Behavioral Records

- The Manage Behavioral Records section is used to document and track behavioral observations or issues related to children. To create a new behavioral record, click the Create button, then select the Date, Child and Staff Name from the dropdown that comes from the parent and children section lists. Enter the Behavior Issue and add any additional Notes to provide clear context before saving the record.
- All behavioral records are displayed in a list view showing Child Name, Staff Name, Class, and Date. The Search and Filter options help you quickly find specific records. From the Actions column, you can View complete behavioral details, Edit records when updates are required, or Delete records that are no longer needed. This ensures consistent monitoring and proper documentation of child behavior within the system.

- **UI Screenshot:** `childcare-management-dash30.webp` — childcare management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash30.webp))

#### Manage Learning Outcomes

- The Manage Learning Outcomes section allows staff to record and monitor each child’s educational progress and development activities. To add a new learning outcome, click the Create button, then select the Child dropdown that comes from the children section lists, and Date. Enter the Learning Activity, Outcome Description, and Progress Level, and select the Staff Name from the dropdown list before saving the record.
- All learning outcome records are displayed in a list view showing Child Name, Staff Name, Class, Progress Level, and Date. The Search and Filter options help you quickly locate specific records.
- From the Actions column, you can View complete learning outcome details, Edit records to update progress information, or Delete records when they are no longer required. This structured process ensures accurate tracking of each child’s learning and development over time.

- **UI Screenshot:** `childcare-management-dash31.webp` — childcare management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash31.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (31 screenshots)

> [!TIP]
> **Visual UX Review:** Represented by 9 product screenshots and 31 detailed documentation visuals (last updated in v6.4 without the late-2026 v8.x RTL sweep), the interface delivers warm, clear triple-role dashboards tailored to Directors, Parents, and Educators. The 13-panel Theme Setup CMS gives daycare operators turnkey marketing polish, while operational tables cleanly structure Nutritions, Activities, Class capacities, and daily care logs.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Company Dashboard | `childcare-management-dash1.webp` | childcare management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash1.webp) |
| 2 | Parent Dashboard | `childcare-management-dash2.webp` | childcare management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash2.webp) |
| 3 | Staff Dashboard | `childcare-management-dash3.webp` | childcare management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash3.webp) |
| 4 | Childcare Information | `childcare-management-dash4.webp` | childcare management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash4.webp) |
| 5 | Nutritions | `childcare-management-dash5.webp` | childcare management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash5.webp) |
| 6 | Activities | `childcare-management-dash6.webp` | childcare management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash6.webp) |
| 7 | Classes | `childcare-management-dash7.webp` | childcare management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash7.webp) |
| 8 | Brand Setting | `childcare-management-dash8.webp` | childcare management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash8.webp) |
| 9 | Banner Section | `childcare-management-dash9.webp` | childcare management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash9.webp) |
| 10 | Social Links | `childcare-management-dash10.webp` | childcare management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash10.webp) |
| 11 | Feature Section | `childcare-management-dash11.webp` | childcare management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash11.webp) |
| 12 | Programs Section | `childcare-management-dash12.webp` | childcare management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash12.webp) |
| 13 | Benefits Section | `childcare-management-dash13.webp` | childcare management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash13.webp) |
| 14 | Testimonials Section | `childcare-management-dash14.webp` | childcare management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash14.webp) |
| 15 | CTA Section | `childcare-management-dash15.webp` | childcare management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash15.webp) |
| 16 | Working Hours | `childcare-management-dash16.webp` | childcare management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash16.webp) |
| 17 | Mission & Vision Section | `childcare-management-dash17.webp` | childcare management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash17.webp) |
| 18 | Values Section | `childcare-management-dash18.webp` | childcare management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash18.webp) |
| 19 | Facilities Section | `childcare-management-dash19.webp` | childcare management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash19.webp) |
| 20 | About Us Section | `childcare-management-dash20.webp` | childcare management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash20.webp) |
| 21 | Custom Pages | `childcare-management-dash21.webp` | childcare management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash21.webp) |
| 22 | Manage Inquiries | `childcare-management-dash22.webp` | childcare management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash22.webp) |
| 23 | Inquiry Form (Frontend) | `childcare-management-dash23.webp` | childcare management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash23.webp) |
| 24 | Manage Parents | `childcare-management-dash24.webp` | childcare management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash24.webp) |
| 25 | Manage Children | `childcare-management-dash25.webp` | childcare management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash25.webp) |
| 26 | Manage Child Attendances | `childcare-management-dash26.webp` | childcare management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash26.webp) |
| 27 | Bulk Attendance | `childcare-management-dash27.webp` | childcare management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash27.webp) |
| 28 | Manage Parent Communications | `childcare-management-dash28.webp` | childcare management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash28.webp) |
| 29 | Manage Daily Reports | `childcare-management-dash29.webp` | childcare management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash29.webp) |
| 30 | Manage Behavioral Records | `childcare-management-dash30.webp` | childcare management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash30.webp) |
| 31 | Manage Learning Outcomes | `childcare-management-dash31.webp` | childcare management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/childcare-management-dash/childcare-management-dash31.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 14 February 2024 | **Last Update:** 11 February 2026
- **Tracked Releases in Master Changelog:** 2
- **v6.4** (June 11th 2025) [Updated]: Add-on : Childcare Management Updated
- **v3.5** (February 16th 2024) [Added]: Add-on : Childcare Management Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Authorized Pickup PIN/QR Verification, Allergy Alerts & Mandatory Staff-to-Child Ratios

Add verified Authorized Pickup Guardian rosters with photo/PIN checkout confirmation, pin high-visibility allergy/medication banners on every Child Profile and Nutrition table, and alert directors in real time whenever checked-in children exceed statutory educator-to-child classroom ratios.

### 6.2 [Workflow & Automation] Automated Childcare Tuition Billing, Subsidy Tracking & Photo-Rich Daily Activity Feeds

Introduce recurring weekly/monthly daycare tuition invoicing (supporting sibling discounts, late-pickup fees, and government childcare subsidies) plus photo/milestone attachments inside Staff Daily Reports.

### 6.3 [UX & UI] Upgrade to v8.x Responsive/RTL UI & Add Interactive Nap/Diaper/Meal Quick-Tap Logger

Bring Childcare Management up to the v8.x responsive/RTL standard and add a tablet-optimized classroom quick-tap board allowing teachers to log meals eaten, naps, and diaper changes for an entire class in seconds.

### 6.4 [Master HRMS Integration] Educator Background-Check, Pediatric CPR Expiry & Classroom Shift Compliance

Link Childcare Staff directly to Master HRMS employee profiles to enforce valid criminal background checks, pediatric First-Aid/CPR renewals, and ratio-compliant shift scheduling across classroom rooms.
