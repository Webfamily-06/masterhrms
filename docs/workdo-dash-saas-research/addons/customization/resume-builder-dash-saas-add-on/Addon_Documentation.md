# Resume Builder — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/resume-builder-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Resume Builder – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to create and manage professional resumes in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/resume-builder-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=ResumeBuilder |
| **Documented Sections** | 24 |
| **Documentation Word Count** | 2050 words |
| **Embedded Workflow Screenshots** | 24 images |
| **Cross-Module References** | Projects, System Setup |
| **Detected UI Actions** | Save Changes, Search, View, Delete |

---

## 2. End-to-End Functional Flow Explanation

Administrators first configure the branded career/CV microsite in System Setup across Brand Settings, Hero, Statistics, FAQs, embedded YouTube Tutorials, Guides, and Support contact options. From Manage Resumes, admins copy the tenant's 'Resume Builder Link' to publish or share with candidates. On the public landing page, job seekers browse Home, Templates, Tutorials, FAQ, and Support, pick one of six templates (e.g., Professional Classic or Modern Minimalist), and enter the interactive Template View. Candidates click directly on any resume block—Profile Photo, Name, Contact Info, Work Experience, Education, Skills, Languages, Certifications, or Awards—to edit via specialized modals with live preview, using header toggles to show or hide optional Certification/Award sections. Clicking Save opens the Save Resume Dialog requiring validated Full Name and Email, generating a persistent resume session and an encrypted public URL that renders print-friendly PDFs without login. Back-office admins monitor all created CVs in Manage Resumes (copying individual public links or deleting entries) and review visitor questions in Manage Contacts.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Configure 6-Section Brand, Hero, FAQ, Tutorials & Guides CMS"] --> B["Share Company-Specific Resume Builder Link"]
  B --> C["Candidate Selects 1 of 6 Templates in Public Gallery"]
  C --> D["Point-and-Click Live Editing Across 8 Section Modals"]
  D --> E["Toggle Optional Certifications & Awards Visibility"]
  E --> F["Submit Save Dialog with Validated Name & Email"]
  F --> G["Generate Unique Session & Encrypted Public Print-Ready URL"]
  G --> H["Admin Tracks Resumes & Website Inquiries in Backend Tables"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Multi-Section Storefront CMS Publishing | Admin updates Brand, Hero, Statistics, FAQ ('+ Add FAQ'), Tutorials (YouTube URL), Guides ('+ Add Guide' / '+ Add Item'), or Support settings and clicks Save Changes | Persists tenant-isolated CMS JSON/records and auto-converts YouTube links into embeddable players | Immediately updates the public Resume Builder landing page with collapsible FAQs, playable inline video tutorials, and branded header/footer |
| Inline Point-and-Click Section Editing | Candidate clicks a template element (e.g., Profile Image, Work Experience, Skills, or Languages) and edits via the opened modal | Optimizes uploaded photo, chronologically sorts Experience/Education items, auto-categorizes technical/soft Skills, and renders 0–100% slider proficiency bars in session state | Updates the live template canvas instantaneously while preserving layout typography and pagination structure |
| Optional Section Header Toggles | Candidate toggles the Award Section or Certification Section control in the Template View header | Updates template section visibility flags without deleting underlying award/certification entries | Immediately shows or hides the Awards/Certifications blocks while reflowing adjacent sections cleanly |
| Save Resume & Encrypted Link Generation | Candidate clicks Save, completes Full Name and Email validation in the Save Resume Dialog, and confirms | Validates contact fields, persists full serialized resume JSON, creates a unique resume ID, and generates an encrypted unauthenticated viewing URL | Returns a shareable print/PDF-optimized public resume link and appends the record to the admin Manage Resumes table |
| Public Contact Form Submission | Visitor submits a support message via the frontend contact form | Validates visitor contact details and stores inquiry linked to the tenant workspace | Displays entry in Manage Contacts (First Name, Last Name, Email, Phone, Subject, View/Delete actions) |


### Documented Data Table Schemas
- **Columns:** First Name, Last Name, Email, Phone, Subject, and Actions, so you can quickly see who reached out and what they’re asking about
- **Columns:** Name, Email, Template, Created Date, and Actions


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Resume Builder Add-On is a comprehensive solution designed to help users create professional resumes using modern, interactive templates. This powerful tool combines an intuitive frontend interface with robust backend management capabilities, allowing users to build, customize, and manage resumes effortlessly. The system features six professional templates with interactive click-to-edit functionality, real-time preview capabilities, multi-section support including experience, education, skills, projects, languages, certifications, and awards, along with media upload capabilities for profile images. The responsive design is optimized for all devices while providing comprehensive admin panel functionality for system configuration and resume management, public sharing with secure encrypted links, and multi-tenant support with company-specific branding.

### How To Install the Add-On?

To Set Up the Resume Builder Add-On, you can follow this link: Setup Add-On.

### How to Use the Resume Builder Add-On?


#### System Setup


##### Brand Settings

The Brand Settings section allows you to configure the basic branding of your resume builder platform. In this section, you can upload the Logo and Favicon, and enter the Footer Text. After entering all required information, click the Save Changes button to apply the updates.

- **UI Screenshot:** `resume-builder-dash1.webp` — resume builder ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash1.webp))

Once saved, these details will automatically appear on the frontend website. The Logo will be displayed in the website header, the Favicon will appear in the browser tab, and the Footer Text will be shown at the bottom of all pages.

#### Hero Section

The Hero Section allows you to manage the main banner area displayed on the homepage. In this section, you can enter the Title, Subtitle, Button Text, and set statistics such as Templates Count, Resumes Created, and Success Rate. After entering all required details, click the Save Changes button to apply the updates.

- **UI Screenshot:** `resume-builder-dash2.webp` — resume builder ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash2.webp))

Once saved, this information will automatically appear on the homepage hero section, displaying the welcome message, call-to-action button, and key statistics to encourage user engagement.

- **UI Screenshot:** `resume-builder-dash3.webp` — resume builder ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash3.webp))

#### Statistics Section:

- The Statistics Section allows you to manage the key numbers displayed on the homepage. In this section, you can enter the Professional Templates count, Resumes Created count, and Success Rate. After entering all required details, click the Save Changes button to apply the updates.
- Once saved, these numbers will automatically appear on the homepage statistics section, showcasing your platform’s credibility to visitors.

#### FAQ Section

- The FAQ Section allows you to manage the frequently asked questions displayed on the website. In this section, you can enter the FAQ Title and FAQ Description shown above the questions.
- To add a new question, click “+ Add FAQ”, then enter the Question and Answer for that item, and use the delete icon to remove an item if no longer needed. After entering all required details, click the Save Changes button to apply the updates.
- Once saved, this information will automatically appear on your website’s FAQ page in a collapsible format, meaning visitors can click each question to expand and read the answer, keeping the page clean and easy to scan.

- **UI Screenshot:** `resume-builder-dash4.webp` — resume builder ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash4.webp))

- **UI Screenshot:** `resume-builder-dash5.webp` — resume builder ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash5.webp))

#### Tutorials Section

- The Tutorials Section allows you to manage the video tutorials displayed on the website. In this section, you can enter the Tutorial Title and Tutorial Description shown above the videos.
- To add a new tutorial, click “+ Add Tutorial,” then enter the Title, Description, and Video URL for that item. After entering all required details, click the Save Changes button to apply the updates.
- Once saved, this information will automatically appear on your website’s tutorials section, with each video embedded and playable right on the page, so visitors don’t need to leave your site to watch and learn.

- **UI Screenshot:** `resume-builder-dash6.webp` — resume builder ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash6.webp))

- **UI Screenshot:** `resume-builder-dash7.webp` — resume builder ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash7.webp))

#### Guides Section

- The Guides Section allows you to manage the step-by-step guides displayed on the website. In this section, you can enter the Guide Title and Guide Description shown above the guides.
- To add a new guide, click “+ Add Guide,” then enter the Title, Description, and Icon for that item. Within each guide, click “+ Add Item” to add individual guide points. After entering all required details, click the Save Changes button to apply the updates.
- Once saved, this information will automatically appear on your website’s guides section, displaying each guide with its icon and a bulleted list of steps, making it easy for visitors to follow along.

- **UI Screenshot:** `resume-builder-dash8.webp` — resume builder ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash8.webp))

- **UI Screenshot:** `resume-builder-dash9.webp` — resume builder ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash9.webp))

#### Support Section

- The Support Section allows you to manage the contact and support information displayed on the website. In this section, you can enter the Support Title and Support Description, along with details for each support channel — Chat Title and Chat Description, Email Title and Email Description with the Support Email, and Phone Title and Phone Description with the Support Phone and Support Hours. After entering all required details, click the Save Changes button to apply the updates.
- Once saved, these details will automatically appear on your website’s support section, giving visitors multiple clear options — chat, email, or phone — to get help whenever they need it.

- **UI Screenshot:** `resume-builder-dash10.webp` — resume builder ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash10.webp))

- **UI Screenshot:** `resume-builder-dash11.webp` — resume builder ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash11.webp))

#### Manage Contacts

- The Manage Contacts page displays all the messages visitors have submitted through your website’s contact form, giving you a central place to track and respond to inquiries.
- The page shows a table with columns for First Name, Last Name, Email, Phone, Subject, and Actions, so you can quickly see who reached out and what they’re asking about. Use the Search bar to find a specific contact.
- In the Actions column, click View to read the full message a visitor submitted, or click Delete to remove a contact entry once it’s no longer needed.

#### Resume Management

The Manage Resumes section allows administrators to view and manage all created resumes. The list displays all resumes with columns for Name, Email, Template, Created Date, and Actions. You can use the Search bar to quickly find specific resumes.

The Actions column provides complete control over resume management. You can Copy Link to generate a public resume URL that can be shared, Copy Resume Builder Link to provide users with a direct link to create resumes, or Delete a resume when it is no longer needed.

- **UI Screenshot:** `resume-builder-dash12.webp` — resume builder ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash12.webp))

#### Template Gallery

The public landing page serves as the main entry point for users. The page features a header with the company logo and navigation menu including Home, Templates, Tutorials, FAQ, and Support sections. The hero section displays customizable headlines, call-to-action buttons, and success statistics.

The template gallery presents six professional resume templates available in the system:

1. Professional Classic – Clean, traditional design perfect for corporate environments

2. Modern Minimalist – Geometric design with emerald accents and contemporary styling

3. Creative Bold – Industrial design with dark header and high-contrast blue elements

4. Executive Professional – Left sidebar layout with teal accents suitable for senior positions

5. Modern Grid – Card-based layout with rose accents and modern grid system

6. Compact Professional – Space-efficient design with indigo accents for concise resumes

Each template includes hover animations that provide full preview capabilities with template preview, hover animations, template ratings and download counts, and direct template selection. Click on any template to open the resume editor view at.

- **UI Screenshot:** `resume-builder-dash13.webp` — resume builder ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash13.webp))

#### Template Customization Overview

The template customization interface provides a comprehensive, interactive environment where users can modify every aspect of their resume in real-time. The interface features a professional header with company logo, navigation menu, section toggle controls, and save functionality, while the main area displays a live preview of the resume that updates instantly as users make changes.

Inside the Template View, the header includes a logo, Menu, Award Section Toggle, and Save button. Use the Award Section Toggle to show or hide the Awards part of the resume. Section control toggles allow users to show or hide optional sections like certifications and awards, while all resume sections remain clickable for immediate editing access.

- **UI Screenshot:** `resume-builder-dash14.webp` — resume builder ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash14.webp))

#### Personal Information Management

Click on the Profile Image to open a popup where you can change the image. The Personal Info Editor modal provides profile image upload functionality where users can click on profile image to open upload dialog, upload images with preview and remove image options, plus basic info editing for full name and professional title customization.

Users can upload new images from their device with automatic optimization and preview capabilities, remove existing images when needed, and see changes reflected immediately in the template preview. Click on the Name section to add or edit the name in the resume with real-time updates and validation to ensure required fields are completed.

- **UI Screenshot:** `resume-builder-dash15.webp` — resume builder ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash15.webp))

#### Contact Information Management

Similar click-and-edit actions are available for Contact information. The Contact Info Editor modal manages phone number, email address, location (City, State), LinkedIn profile URL, and portfolio website (template-dependent). Users can edit phone numbers with format validation, email addresses with real-time validation, physical location information, LinkedIn profile URLs, and portfolio websites where supported by the template design. The system includes intelligent validation that checks email formats and URL structures.

- **UI Screenshot:** `resume-builder-dash16.webp` — resume builder ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash16.webp))

#### Work Experience Management

Similar click-and-edit actions are available for Work Experience. The Experience Manager modal handles add/edit experience entries with company name, job title, start and end dates, location, dynamic responsibilities list (add/remove items), and dynamic achievements list (add/remove items). Experience management includes viewing all existing entries, editing individual entries, deleting entries with confirmation, and reordering entries by date.

The dynamic list management allows users to add, remove, and reorder responsibilities and achievements using intuitive controls, while the system maintains chronological ordering of experience entries with editing and deletion capabilities to prevent accidental data loss.

- **UI Screenshot:** `resume-builder-dash17.webp` — resume builder ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash17.webp))

#### Education Management

Similar click-and-edit actions are available for Education. The Education Manager modal handles add/edit education entries with institution name, degree type, field of study, graduation year, and GPA (optional). Education management provides multiple education entries support, edit/delete existing entries, and chronological ordering.

The system supports various degree levels from high school through doctoral programs, with automatic chronological ordering by graduation date. Management features include editing and deletion capabilities for existing entries, with validation to ensure complete information for each educational achievement.

- **UI Screenshot:** `resume-builder-dash18.webp` — resume builder ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash18.webp))

#### Skills Management

Similar click-and-edit actions are available for Skills. The Skills Manager modal provides skill entry with skill name, proficiency level (0-100% slider), and visual proficiency bars. Skills management includes adding multiple skills, editing skill levels, deleting skills, and automatic categorization.

The system automatically generates visual proficiency bars in the template preview, with automatic categorization into technical skills, soft skills, and other relevant categories. The management interface allows for editing skill levels, deleting skills, and reordering based on importance or relevance.

- **UI Screenshot:** `resume-builder-dash19.webp` — resume builder ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash19.webp))

#### Languages Management

Similar click-and-edit actions are available for Languages. The Languages Manager modal handles language entry with language name, proficiency level (0-100% slider), and visual proficiency indicators. Language management supports multiple languages, proficiency level editing, and removing languages.

Users can add unlimited languages with proficiency levels set using percentage sliders, with descriptions ranging from basic to native proficiency. The system generates visual proficiency indicators in the template that clearly communicate language abilities to potential employers.

- **UI Screenshot:** `resume-builder-dash20.webp` — resume builder ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash20.webp))

#### Certifications and Awards Management

Similar click-and-edit actions are available for Certifications and Awards. The Certifications Manager modal (optional) handles certification details with certification name, issuing organization, and date obtained. Management features include show/hide section toggle, add/edit/delete certifications, and chronological ordering.

- **UI Screenshot:** `resume-builder-dash21.webp` — resume builder ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash21.webp))

The Awards Manager modal (optional) manages award details with award name, issuing organization, and date received. Management features include show/hide section toggle, add/edit/delete awards, and chronological ordering.

Both systems operate with optional section control through header toggles, supporting unlimited entries with comprehensive management capabilities while template integration ensures appropriate visual prominence when sections are enabled.

- **UI Screenshot:** `resume-builder-dash22.webp` — resume builder ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash22.webp))

#### Resume Saving Process

The resume saving process uses the Save Resume Dialog modal with user information collection requiring full name and email address with form validation. The system creates new resume sessions, generates unique resume IDs, collects all section data, validates required fields, and prepares JSON structure before saving.

Users access the save functionality through a prominent Save button in the template header, which opens a modal requiring identification and contact information. The system validates all required information before compiling all section data into a structured format.

- **UI Screenshot:** `resume-builder-dash23.webp` — resume builder ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash23.webp))

#### Resume Sharing and Access

The Public Resume Viewing system provides public access with no authentication required, template rendering that displays resumes using original templates, print-friendly optimization for PDF generation, responsive design for mobile and desktop compatibility, and security through encrypted IDs that prevent enumeration attacks.

The resume sharing system generates secure, encrypted URLs for each saved resume, enabling public access without requiring user authentication. The public viewing interface preserves the original template formatting and design, ensuring that shared resumes appear exactly as intended with optimization for both screen viewing and print/PDF generation.

- **UI Screenshot:** `resume-builder-dash24.webp` — resume builder ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash24.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (24 screenshots)

> [!TIP]
> **Visual UX Review:** Represented by an extraordinary 26 product images and 24 documentation screenshots, Resume Builder is visually the richest public-facing tool in Batch 3. It encompasses a full marketing-grade public microsite (hero counters, template showcase cards, collapsible FAQs, embedded YouTube cards, icon guides), a WYSIWYG interactive document canvas with click-triggered section modals and percentage sliders for skills/languages, and clean backend tables for Manage Resumes and Manage Contacts.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Brand Settings | `resume-builder-dash1.webp` | resume builder | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash1.webp) |
| 2 | Hero Section | `resume-builder-dash2.webp` | resume builder | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash2.webp) |
| 3 | Hero Section | `resume-builder-dash3.webp` | resume builder | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash3.webp) |
| 4 | FAQ Section | `resume-builder-dash4.webp` | resume builder | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash4.webp) |
| 5 | FAQ Section | `resume-builder-dash5.webp` | resume builder | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash5.webp) |
| 6 | Tutorials Section | `resume-builder-dash6.webp` | resume builder | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash6.webp) |
| 7 | Tutorials Section | `resume-builder-dash7.webp` | resume builder | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash7.webp) |
| 8 | Guides Section | `resume-builder-dash8.webp` | resume builder | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash8.webp) |
| 9 | Guides Section | `resume-builder-dash9.webp` | resume builder | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash9.webp) |
| 10 | Support Section | `resume-builder-dash10.webp` | resume builder | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash10.webp) |
| 11 | Support Section | `resume-builder-dash11.webp` | resume builder | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash11.webp) |
| 12 | Resume Management | `resume-builder-dash12.webp` | resume builder | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash12.webp) |
| 13 | Template Gallery | `resume-builder-dash13.webp` | resume builder | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash13.webp) |
| 14 | Template Customization Overview | `resume-builder-dash14.webp` | resume builder | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash14.webp) |
| 15 | Personal Information Management | `resume-builder-dash15.webp` | resume builder | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash15.webp) |
| 16 | Contact Information Management | `resume-builder-dash16.webp` | resume builder | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash16.webp) |
| 17 | Work Experience Management | `resume-builder-dash17.webp` | resume builder | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash17.webp) |
| 18 | Education Management | `resume-builder-dash18.webp` | resume builder | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash18.webp) |
| 19 | Skills Management | `resume-builder-dash19.webp` | resume builder | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash19.webp) |
| 20 | Languages Management | `resume-builder-dash20.webp` | resume builder | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash20.webp) |
| 21 | Certifications and Awards Management | `resume-builder-dash21.webp` | resume builder | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash21.webp) |
| 22 | Certifications and Awards Management | `resume-builder-dash22.webp` | resume builder | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash22.webp) |
| 23 | Resume Saving Process | `resume-builder-dash23.webp` | resume builder | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash23.webp) |
| 24 | Resume Sharing and Access | `resume-builder-dash24.webp` | resume builder | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/resume-builder-dash/resume-builder-dash24.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 18 July 2024 | **Last Update:** 26 November 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.7** (November 26th 2026) [Updated]: Improved responsive UI & RTL in Resume Builder Add-on : Resume Builder Updated
- **v8.0** (August 14th 2026) [Updated]: UI Improvements in Resume Builder Add-on : Resume Builder Updated
- **v4.4** (July 19th 2024) [Added]: Add-on : Resume Builder Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Add Server-Side ATS-Friendly PDF/DOCX Rendering & Candidate Re-Edit Magic Links

Relying on browser print-to-PDF creates inconsistent page breaks across browsers, and candidates have no documented way to return later and edit a saved resume without recreating it. Add headless Chromium/LaTeX server-side ATS-parsable PDF & DOCX export plus time-limited signed email magic links allowing candidates to edit previously saved resumes.

### 6.2 [Security & Compliance] Add PII Retention Expiry, Link Revocation & Opt-In Consent for Public Resume URLs

Generating permanently accessible, unauthenticated public URLs containing candidate phone numbers, emails, photos, and work history raises GDPR right-to-erasure and scraping concerns. Add `noindex, nofollow` robots headers by default, optional link expiration/password toggles, and a self-service candidate deletion link.

### 6.3 [Workflow & Automation] Import Existing LinkedIn/PDF Resumes via AI Parsing & Provide ATS Keyword Scoring

Manually typing full work histories and education into 8 separate modals causes high candidate drop-off. Add PDF/DOCX resume upload with structured JSON auto-fill into the template editor and optional AI bullet-point phrasing improvement.

### 6.4 [Master HRMS Integration] Bridge Candidate Resumes Directly into Recruitment ATS & Internal Talent Mobility Profiles

WorkDo's Resume Builder sits isolated from Recruitment and HRM. In Master HRMS, enable two high-value integrations: (1) allow external applicants to build/attach a structured CV directly inside a Job Application (auto-populating Recruitment Candidate Skills/Experience without PDF parsing errors), and (2) auto-generate standardized internal Employee Capability Profiles / Consulting Bios straight from verified HRM Employee records.
