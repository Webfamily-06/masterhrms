# Resume Builder — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Resume Builder |
| **Full Marketplace Title** | Resume Builder – Dash SaaS Add-On |
| **SEO Positioning Headline** | Resume Builder Software for Professional CV Generation |
| **Slug / Product ID** | `resume-builder-dash-saas-add-on` (WP ID: `15809`) |
| **Primary Category** | Customization (`customization`) |
| **All Categories** | Customization |
| **Catalog Popularity Rank** | #137 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 31 sales · 5/5 (4 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 18 July 2024 |
| **Last Updated** | 26 November 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/resume-builder-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/resume-builder-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=ResumeBuilder |
| **Captured Media Assets** | 26 Product Images · 24 Documentation Screenshots |
| **Documentation Depth** | 24 Sections · 2050 Words |

---

## 2. Core Add-On Function

Delivers a complete, multi-tenant public Resume/CV Builder microsite and back-office management suite within WorkDo Dash SaaS, empowering staffing agencies, universities, recruitment portals, or SaaS companies to offer interactive CV creation under their own brand. It pairs a 6-section white-label landing page CMS (branding, hero, stats, FAQs, embedded YouTube tutorials, step-by-step guides, support channels) with a point-and-click live-preview editor across six resume templates, generating encrypted, print/PDF-ready public sharing links.

### Primary Roles & Actors
- **Platform / Recruitment Portal Admin**
- **Career Coach / Staffing Coordinator**
- **Job Seeker / Candidate (Frontend Creator)**
- **External Recruiter / Hiring Manager (Public Resume Viewer)**

### Key Functional Capabilities
- Multi-tenant 6-section System Setup CMS controlling Brand Settings (logo, favicon, footer), Hero Section (title, subtitle, CTA, live stats), Statistics Section, collapsible FAQ Section, auto-embedded YouTube Tutorials Section, icon-backed step-by-step Guides Section, and multi-channel Support Section (chat, email, phone)
- Template Gallery offering 6 professionally styled templates (including Professional Classic and Modern Minimalist) with dual preview/edit rendering modes and company-specific branded URLs
- Real-time point-and-click inline Resume Customization Engine with dedicated editor modals for Profile Image (upload/optimize/remove), Personal Info, Contact Info (phone, email, city/state, LinkedIn, portfolio), chronological Work Experience (dynamic responsibility reordering), Education (high school to doctorate + GPA), Skills (0–100% sliders with auto-categorized visual proficiency bars), Languages (0–100% sliders), and header-toggled optional Certifications & Awards sections
- Save Resume workflow collecting full name and email validation to mint a unique resume session ID and encrypted public viewing URL requiring no authentication, optimized for responsive viewing and browser PDF printing
- Centralized Manage Resumes administration table (Name, Email, Template, Created Date, Copy Public Resume Link, Copy Resume Builder Link, Delete) plus Manage Contacts inbox for website inquiries

### Cross-Module Ecosystem Touchpoints
`Projects` · `System Setup`

---

## 3. High-Level Add-On Flow

Administrators first configure the branded career/CV microsite in System Setup across Brand Settings, Hero, Statistics, FAQs, embedded YouTube Tutorials, Guides, and Support contact options. From Manage Resumes, admins copy the tenant's 'Resume Builder Link' to publish or share with candidates. On the public landing page, job seekers browse Home, Templates, Tutorials, FAQ, and Support, pick one of six templates (e.g., Professional Classic or Modern Minimalist), and enter the interactive Template View. Candidates click directly on any resume block—Profile Photo, Name, Contact Info, Work Experience, Education, Skills, Languages, Certifications, or Awards—to edit via specialized modals with live preview, using header toggles to show or hide optional Certification/Award sections. Clicking Save opens the Save Resume Dialog requiring validated Full Name and Email, generating a persistent resume session and an encrypted public URL that renders print-friendly PDFs without login. Back-office admins monitor all created CVs in Manage Resumes (copying individual public links or deleting entries) and review visitor questions in Manage Contacts.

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

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Multi-Section Storefront CMS Publishing | Admin updates Brand, Hero, Statistics, FAQ ('+ Add FAQ'), Tutorials (YouTube URL), Guides ('+ Add Guide' / '+ Add Item'), or Support settings and clicks Save Changes | Persists tenant-isolated CMS JSON/records and auto-converts YouTube links into embeddable players | Immediately updates the public Resume Builder landing page with collapsible FAQs, playable inline video tutorials, and branded header/footer |
| Inline Point-and-Click Section Editing | Candidate clicks a template element (e.g., Profile Image, Work Experience, Skills, or Languages) and edits via the opened modal | Optimizes uploaded photo, chronologically sorts Experience/Education items, auto-categorizes technical/soft Skills, and renders 0–100% slider proficiency bars in session state | Updates the live template canvas instantaneously while preserving layout typography and pagination structure |
| Optional Section Header Toggles | Candidate toggles the Award Section or Certification Section control in the Template View header | Updates template section visibility flags without deleting underlying award/certification entries | Immediately shows or hides the Awards/Certifications blocks while reflowing adjacent sections cleanly |
| Save Resume & Encrypted Link Generation | Candidate clicks Save, completes Full Name and Email validation in the Save Resume Dialog, and confirms | Validates contact fields, persists full serialized resume JSON, creates a unique resume ID, and generates an encrypted unauthenticated viewing URL | Returns a shareable print/PDF-optimized public resume link and appends the record to the admin Manage Resumes table |
| Public Contact Form Submission | Visitor submits a support message via the frontend contact form | Validates visitor contact details and stores inquiry linked to the tenant workspace | Displays entry in Manage Contacts (First Name, Last Name, Email, Phone, Subject, View/Delete actions) |


---

## 5. Changelog & Version History

- **Published:** 18 July 2024 | **Last Updated:** 26 November 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.7` | November 26th 2026 | Updated | Improved responsive UI & RTL in Resume Builder Add-on : Resume Builder Updated |
| `v8.0` | August 14th 2026 | Updated | UI Improvements in Resume Builder Add-on : Resume Builder Updated |
| `v4.4` | July 19th 2024 | Added | Add-on : Resume Builder Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Add Server-Side ATS-Friendly PDF/DOCX Rendering & Candidate Re-Edit Magic Links**
   Relying on browser print-to-PDF creates inconsistent page breaks across browsers, and candidates have no documented way to return later and edit a saved resume without recreating it. Add headless Chromium/LaTeX server-side ATS-parsable PDF & DOCX export plus time-limited signed email magic links allowing candidates to edit previously saved resumes.

2. **[Security & Compliance] Add PII Retention Expiry, Link Revocation & Opt-In Consent for Public Resume URLs**
   Generating permanently accessible, unauthenticated public URLs containing candidate phone numbers, emails, photos, and work history raises GDPR right-to-erasure and scraping concerns. Add `noindex, nofollow` robots headers by default, optional link expiration/password toggles, and a self-service candidate deletion link.

3. **[Workflow & Automation] Import Existing LinkedIn/PDF Resumes via AI Parsing & Provide ATS Keyword Scoring**
   Manually typing full work histories and education into 8 separate modals causes high candidate drop-off. Add PDF/DOCX resume upload with structured JSON auto-fill into the template editor and optional AI bullet-point phrasing improvement.

4. **[Master HRMS Integration] Bridge Candidate Resumes Directly into Recruitment ATS & Internal Talent Mobility Profiles**
   WorkDo's Resume Builder sits isolated from Recruitment and HRM. In Master HRMS, enable two high-value integrations: (1) allow external applicants to build/attach a structured CV directly inside a Job Application (auto-populating Recruitment Candidate Skills/Experience without PDF parsing errors), and (2) auto-generate standardized internal Employee Capability Profiles / Consulting Bios straight from verified HRM Employee records.
